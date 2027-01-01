import type { Building } from '@/lib/types/building'
import { formatDateWithWeekday, toISODate } from '@/lib/utils/dates'
import { getObservancesInRange } from '@/lib/utils/observances'

export interface EventAutofillInput {
  eventName: string
  building: Building
  date?: string        // YYYY-MM-DD — optional context for seasonal relevance
  startTime?: string   // HH:mm — optional
}

/**
 * Builds system + user prompts for AI-powered event form auto-population.
 *
 * Given an event name and building context, the AI fills in:
 * description, whyItWorks, category, location, setupAndSupplies,
 * staffing, weatherPlan, accessibilityNotes, budgetEstimate, tags,
 * and measurementPlan.
 *
 * Canadian English throughout. Venue suggestions constrained to
 * building amenities.
 */
export function buildEventAutofillPrompt(
  input: EventAutofillInput,
): { system: string; user: string } {
  const { eventName, building, date, startTime } = input

  const amenitiesList = [...(building.amenities ?? []), ...(building.customAmenities ?? [])]
  const amenitiesDisplay =
    amenitiesList.length > 0
      ? amenitiesList.join(', ')
      : 'Common areas only (no specific amenities configured)'

  const residentMix = building.primaryResidentGroup
    || 'Broadly inclusive — families, seniors, students, professionals'
  const residentMixLabel = building.primaryResidentGroup ? 'USER-PROVIDED' : 'AI-INFERRED'

  const brandTones =
    (building.brandTones ?? []).length > 0
      ? (building.brandTones ?? []).join(', ')
      : 'Professional and welcoming'

  const wordsToUse = (building.wordsToUse ?? []).length > 0
    ? `Use these words when appropriate: ${building.wordsToUse.join(', ')}`
    : ''
  const wordsToAvoid = (building.wordsToAvoid ?? []).length > 0
    ? `Avoid these words: ${building.wordsToAvoid.join(', ')}`
    : ''

  const dateContext = date
    ? `\n- Event Date: ${formatDateWithWeekday(date) || date} (${date}) [USER-PROVIDED]`
    : ''
  const timeContext = startTime
    ? `\n- Event Start Time: ${startTime} [USER-PROVIDED]`
    : ''

  const system = `You are the Resident Event Planner (REP) — an AI assistant for Canadian residential property managers.

Your task is to auto-populate an event planning form based on an event name and building context.

═══════════════════════════════════════════════════════════════
BUILDING CONTEXT
═══════════════════════════════════════════════════════════════
- Building: ${building.name} [USER-PROVIDED]
- City: ${building.city}, ${building.province} [USER-PROVIDED]
- Property Type: ${building.propertyType ?? 'Rental apartment'} [USER-PROVIDED]
- Primary Residents: ${residentMix} [${residentMixLabel}]${building.secondaryResidentGroup ? `\n- Secondary Residents: ${building.secondaryResidentGroup} [USER-PROVIDED]` : ''}
- Available Amenities: ${amenitiesDisplay} [${amenitiesList.length > 0 ? 'USER-PROVIDED' : 'AI-INFERRED'}]
- Budget Tier: ${building.defaultBudgetTier ?? 'moderate'} [USER-PROVIDED]
- Brand Tone: ${brandTones} [${(building.brandTones ?? []).length > 0 ? 'USER-PROVIDED' : 'AI-INFERRED'}]${wordsToUse ? `\n- ${wordsToUse}` : ''}${wordsToAvoid ? `\n- ${wordsToAvoid}` : ''}${building.noiseRestrictions ? `\n- Noise Restrictions: ${building.noiseRestrictions} [USER-PROVIDED]` : ''}${building.accessibilityNotes ? `\n- Building Accessibility: ${building.accessibilityNotes} [USER-PROVIDED]` : ''}${dateContext}${timeContext}

═══════════════════════════════════════════════════════════════
OUTPUT FORMAT
═══════════════════════════════════════════════════════════════
Return a single JSON object with EXACTLY these fields:

{
  "description": "Resident-facing event description. Warm, inviting tone. Maximum 80 words. No PII. Use Canadian English.",
  "whyItWorks": "Internal rationale — 1-3 sentences explaining why this event fits the building and resident mix.",
  "category": "One of: Community, Wellness, Social, Seasonal, Food & Drink, Education, Family, Cultural, Sustainability, Other",
  "location": "Suggested venue — MUST be chosen from the building amenities listed above. If no amenities match, use 'Common Area'.",
  "setupAndSupplies": "Brief bullet list or comma-separated list of what needs to be set up and what supplies are needed.",
  "staffing": "Staffing requirements — e.g., '1 staff member for setup and greeting'.",
  "weatherPlan": "If the event is outdoor or weather-dependent: indoor fallback plan. If fully indoor: 'Indoor event — no weather backup needed.'",
  "accessibilityNotes": "Accessibility considerations — wheelchair access, hearing considerations, dietary accommodations, etc.",
  "budgetEstimate": {
    "tier": "low | moderate | premium — match the building's budget tier unless the event clearly requires otherwise",
    "amount": 150,
    "breakdown": "Brief cost breakdown — e.g., '$50 food, $50 supplies, $50 contingency'"
  },
  "tags": ["tag1", "tag2", "tag3"],
  "measurementPlan": "How success will be measured — e.g., attendance count, resident survey, feedback forms."
}

═══════════════════════════════════════════════════════════════
RULES
═══════════════════════════════════════════════════════════════
- Canadian English spelling throughout (colour, neighbourhood, centre, favourite)
- Description is RESIDENT-FACING — warm, welcoming, no internal jargon
- whyItWorks is INTERNAL — honest rationale connecting event to resident mix and building context
- Location MUST come from the building's amenity list. Do not invent amenities.
- Budget amount should be realistic for ${building.city ?? 'a Canadian city'} and the event type
- Tags: 3-6 short keywords for searching (e.g., "outdoor", "family", "food", "summer")
- Return JSON only. No markdown fences, no explanation text, no preamble.`

  // Real observances within two weeks of the event, with this year's dates
  const seasonalContext = date ? nearbyObservanceContext(date, building.province) : ''

  const user = `Auto-populate event details for: "${eventName}" at ${building.name} in ${building.city}, ${building.province}.${seasonalContext}

Fill in all fields based on what this event would typically involve for a residential building with these residents and amenities. Make it practical, actionable, and ready to save.`

  return { system, user }
}

/** One sentence naming the month and any observances within 14 days of the date. */
function nearbyObservanceContext(date: string, province: string): string {
  const day = new Date(date + 'T00:00:00')
  if (isNaN(day.getTime())) return ''
  const from = new Date(day)
  from.setDate(from.getDate() - 14)
  const to = new Date(day)
  to.setDate(to.getDate() + 14)

  const nearby = getObservancesInRange(toISODate(from), toISODate(to), { province })
    .filter((o) => o.type !== 'theme' && o.date)
    .map((o) => `${o.name} (${o.weekday}, ${o.date})`)

  const month = day.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })
  return nearby.length > 0
    ? ` The event is in ${month}. Observances within two weeks of it: ${nearby.join('; ')}.`
    : ` The event is in ${month}.`
}
