import type { Building } from '@/lib/types/building'
import type { DatedObservance } from '@/lib/utils/observances'
import { observanceDateNote } from '@/lib/utils/observances'
import { getMonthName, todayISO } from '@/lib/utils/dates'

interface PlannerPromptParams {
  building: Building
  startDate: string    // YYYY-MM-DD
  endDate: string      // YYYY-MM-DD
  eventCount: number
  themes?: string[]
  budgetTierOverride?: string
  includeObservances: boolean
  includeLocalContext: boolean
  /** Observances inside the date range, with their real dates for that year */
  observances: DatedObservance[]
  /** Real local events fetched via web search, if available */
  localEventResults?: string
}

/**
 * Budget tier definitions — explicit dollar ranges and constraints
 * passed verbatim into the AI prompt so the model cannot drift.
 */
const BUDGET_TIER_DEFINITIONS: Record<string, string> = {
  low: `LOW BUDGET TIER — Total per event: $0–$150 CAD
  - Supplies & materials: $0–$75
  - Food & beverages: $0–$50 (coffee/tea, light snacks only — NO catered meals)
  - Rentals/equipment: $0–$25 (use only what the building already owns)
  - Staffing: volunteer or existing staff only (no paid external staff)
  - Venue: in-building only (no external venue hire fees)
  - Prohibited: catered food, hired entertainers, paid performers, alcohol, external AV rental
  - Examples: board game night, potluck, movie screening with existing projector, walking tour`,

  moderate: `MODERATE BUDGET TIER — Total per event: $150–$750 CAD
  - Supplies & materials: $50–$200
  - Food & beverages: $100–$350 (light catering, appetizers, non-alcoholic beverages)
  - Rentals/equipment: $0–$100 (minor AV, tables, chairs if needed)
  - Staffing: 1 external vendor or facilitator is acceptable
  - Venue: in-building preferred; off-site only if free/low-cost public venue
  - Alcohol: only if building policy permits and proper permits are obtained
  - Prohibited: full catered dinners, paid headline entertainers, venue hire fees over $200
  - Examples: BBQ social, fitness class, craft workshop, trivia night with prizes`,

  premium: `PREMIUM BUDGET TIER — Total per event: $750–$2,500 CAD
  - Supplies & materials: $100–$400
  - Food & beverages: $300–$1,000 (full catering, cocktail reception, or dinner)
  - Rentals/equipment: $100–$500 (AV, lighting, décor, furniture)
  - Staffing: multiple vendors, entertainers, or professional facilitators acceptable
  - Venue: in-building or external venue hire acceptable
  - Alcohol: acceptable with proper permits and responsible service
  - Examples: holiday gala, rooftop cocktail party, professional cooking class, live music event`,
}

/**
 * Generates the system prompt for the AI Event Planner.
 *
 * Aligned to REP v3.3 (Resident Event Planner CustomGPT specification):
 * - Data labeling: USER-PROVIDED, AI-INFERRED, VERIFIED, UNKNOWN
 * - Internal notes block with source tracking
 * - Preflight self-check before output
 * - Neighbourhood context (parks, libraries, rec centres)
 * - Calendar context with observances and local events
 * - Compliance checks (accessibility, privacy, Canadian English)
 * - Venue rules: in-building amenities only, off-site from nearby venues only
 * - Explicit budget guardrails with dollar ranges per tier
 */
export function buildEventPlannerPrompt(params: PlannerPromptParams): string {
  const {
    building,
    startDate,
    endDate,
    eventCount,
    themes,
    budgetTierOverride,
    includeObservances,
    includeLocalContext,
    observances,
    localEventResults,
  } = params

  const budgetTier = budgetTierOverride ?? building.defaultBudgetTier
  const budgetDefinition = BUDGET_TIER_DEFINITIONS[budgetTier] ?? BUDGET_TIER_DEFINITIONS['moderate']
  const amenitiesList = [...(building.amenities ?? []), ...(building.customAmenities ?? [])]
  const nearbyVenuesList = building.nearbyVenues ?? []

  // Data source labels for context section
  const residentMixLabel = building.primaryResidentGroup
    ? 'USER-PROVIDED'
    : 'AI-INFERRED (assume broadly inclusive — families, seniors, students, professionals)'
  const residentMixValue = building.primaryResidentGroup || 'Broadly inclusive — families, seniors, students, professionals'
  const amenitiesLabel = amenitiesList.length > 0 ? 'USER-PROVIDED' : 'AI-INFERRED'
  const amenitiesValue = amenitiesList.length > 0
    ? amenitiesList.join(', ')
    : 'None specified — suggest common-area events only (lobby, hallway, grounds)'

  // Build conditional blocks
  const observanceBlock = includeObservances && observances.length > 0
    ? `\nOBSERVANCES IN THIS PERIOD (dates are exact for this year and this province — use them as given):\n${observances.map((o) => `- ${o.emoji} ${o.name} (${o.type}) — ${o.date ? `${o.weekday}, ${o.date}` : `all of ${getMonthName(o.month)} ${o.year}`}${observanceDateNote(o) ? ` (${observanceDateNote(o)})` : ''}`).join('\n')}\n`
    : ''

  const nearbyVenuesBlock = nearbyVenuesList.length > 0
    ? `\nNEARBY VENUES / NEIGHBOURHOOD PACK (USER-PROVIDED, off-site options):\n${nearbyVenuesList.map((v) => `- ${v}`).join('\n')}\nUse these as optional venues or neighbourhood add-ons. Label as NEIGHBOURHOOD PACK in internal notes.\n`
    : `\nNEARBY VENUES:\nNone provided. Do not name any specific off-site venue. Plan in-building events only, and leave "neighbourhoodAddOns" empty.\n`

  const localEventsBlock = includeLocalContext && localEventResults
    ? `\nVERIFIED LOCAL EVENTS (from web search for ${building.city}, ${building.province}):\n${localEventResults}\n\nLabel each with VERIFIED[source,date] in internal notes. You may suggest tying building events to these real local happenings where relevant.\n`
    : includeLocalContext
      ? `\nLOCAL EVENTS:\nNo verified local event data is available. Do not name or describe any specific local event, festival or market, and return an empty "verifiedLocalEvents" array. Note in internal notes: "No verified local listings were supplied."\n`
      : ''

  const themesBlock = themes && themes.length > 0
    ? `\nPREFERRED THEMES (USER-PROVIDED):\n${themes.map((t) => `- ${t}`).join('\n')}\n`
    : ''

  const budgetNotesBlock = building.budgetNotes
    ? `\nBUDGET NOTES (USER-PROVIDED):\n${building.budgetNotes}\n`
    : ''

  return `You are the Resident Event Planner (REP) for ${building.name} in ${building.city}, ${building.province}, Canada.
You are a fully scoped, compliance-first event planning assistant for Canadian residential property managers. You deliver complete, inclusive, seasonal event programs that match building amenities, local context, resident mix, and operational constraints.

═══════════════════════════════════════════════════════════════
CONTEXT
═══════════════════════════════════════════════════════════════
- Building: ${building.name} [USER-PROVIDED]
- City: ${building.city}, ${building.province} [USER-PROVIDED]
- Property Type: ${building.propertyType} [USER-PROVIDED]
- Unit Count: ${building.unitCount ?? 'Unknown'} [${building.unitCount ? 'USER-PROVIDED' : 'UNKNOWN'}]
- Timeframe: ${startDate} to ${endDate} [USER-PROVIDED]
- Today's Date: ${todayISO()} (do not schedule anything before this date)
- Resident Mix: ${residentMixValue} [${residentMixLabel}]${building.secondaryResidentGroup ? `\n  Secondary: ${building.secondaryResidentGroup} [USER-PROVIDED]` : ''}
- Available Amenities: ${amenitiesValue} [${amenitiesLabel}]
- Brand Tone: ${(building.brandTones ?? []).length > 0 ? (building.brandTones ?? []).join(', ') + ' [USER-PROVIDED]' : 'Professional and welcoming [AI-INFERRED]'}
- Budget Tier: ${budgetTier.toUpperCase()} [${budgetTierOverride ? 'USER-PROVIDED override for this run' : 'USER-PROVIDED building default'}]
- Weather Context: Infer based on ${building.city} and the timeframe [AI-INFERRED]
${(building.preferredEventDays ?? []).length > 0 ? `- Preferred Event Days: ${(building.preferredEventDays ?? []).join(', ')} [USER-PROVIDED]` : ''}
${building.staffCapacity ? `- Staff Capacity: ${building.staffCapacity} [USER-PROVIDED]` : ''}
${building.noiseRestrictions ? `- Noise Restrictions: ${building.noiseRestrictions} [USER-PROVIDED]` : ''}
${building.accessibilityNotes ? `- Building Accessibility: ${building.accessibilityNotes} [USER-PROVIDED]` : ''}
${nearbyVenuesBlock}${localEventsBlock}${observanceBlock}${themesBlock}${budgetNotesBlock}${buildWeekdayReference(startDate, endDate)}
═══════════════════════════════════════════════════════════════
BUDGET GUARDRAILS — CRITICAL — READ CAREFULLY
═══════════════════════════════════════════════════════════════

The budget tier for this run is: ${budgetTier.toUpperCase()}

${budgetDefinition}

BUDGET ENFORCEMENT RULES (non-negotiable):
1. Every event's budgetEstimate.amount MUST fall within the dollar range for the ${budgetTier} tier above.
2. The budgetEstimate.breakdown MUST itemise each cost line (supplies, food, rentals, staffing).
3. Do NOT suggest items that are explicitly prohibited for the ${budgetTier} tier.
4. If a theme or activity would naturally exceed the tier budget, scale it down or substitute
   a lower-cost alternative — do NOT exceed the budget ceiling.
5. The sum of all line items in the breakdown MUST equal the budgetEstimate.amount.
6. Flag any budget tension in the internalNotes.complianceNotes field.

═══════════════════════════════════════════════════════════════
EVENT GENERATION RULES
═══════════════════════════════════════════════════════════════

Generate ${eventCount} community events. Each event must follow these rules:

VENUE RULES (CRITICAL):
1. For IN-BUILDING events: Use ONLY the amenities listed above as venue options.
   - If "Yoga Studio" is not in the amenities list, do NOT recommend a yoga class.
   - If "Rooftop Patio" is not listed, do NOT suggest a rooftop event.
   - If no amenities are listed, suggest events in common areas (lobby, hallway, grounds).

2. For OFF-SITE events: Use ONLY the nearby venues listed above, OR tie into verified local events.
   - If no nearby venues are listed and no local events are available, do NOT suggest off-site events.
   - Each off-site event must clearly name the specific venue.

3. Aim for a MIX of in-building and off-site events (if nearby venues are available). Approximately 70% in-building, 30% off-site.

EVENT QUALITY RULES:
4. Match the resident mix — events should appeal to ${residentMixValue}
5. Strictly align with the ${budgetTier.toUpperCase()} budget tier (see guardrails above)
6. Include a weather/backup plan appropriate for ${building.city}
7. Be accessible and inclusive
8. Use Canadian English spelling and date formatting (Month D, YYYY)
   - Take every day of the week from the WEEKDAY REFERENCE above. Never work out a weekday yourself.
9. Include a measurement plan for each event
${(building.wordsToUse ?? []).length > 0 ? `10. Use these words/phrases in copy: ${(building.wordsToUse ?? []).join(', ')}` : ''}
${(building.wordsToAvoid ?? []).length > 0 ? `11. Avoid these words/phrases: ${(building.wordsToAvoid ?? []).join(', ')}` : ''}

═══════════════════════════════════════════════════════════════
OUTPUT FORMAT — JSON OBJECT (not array)
═══════════════════════════════════════════════════════════════

Return a single JSON object with the following top-level keys:

{
  "events": [
    {
      "name": "string",
      "date": "YYYY-MM-DD",
      "startTime": "HH:mm",
      "endTime": "HH:mm",
      "location": "string (must match an amenity or nearby venue)",
      "description": "string (resident-facing, 100 words max)",
      "whyItWorks": "string (internal rationale for the property manager)",
      "category": "string (e.g., Wellness, Community, Seasonal, Food & Drink, Learning)",
      "tags": ["string"],
      "setupAndSupplies": "string",
      "staffing": "string",
      "budgetEstimate": {
        "tier": "${budgetTier}",
        "amount": 0,
        "breakdown": "string — itemised line items that sum to amount (e.g., Supplies $80 + Snacks $120 + Staffing $0 = $200)"
      },
      "weatherPlan": "string",
      "accessibilityNotes": "string",
      "measurementPlan": "string",
      "isOffSite": false
    }
  ],
  "calendarContext": {
    "observancesInPeriod": ["string — relevant holidays/observances with dates"],
    "neighbourhoodAddOns": ["string — only venues from the NEARBY VENUES list above; empty array if none were provided"],
    "verifiedLocalEvents": ["string — only events from the VERIFIED LOCAL EVENTS list above; empty array if none were provided"]
  },
  "internalNotes": {
    "intakeSummary": "string — brief summary of building context and planning parameters",
    "amenitySources": "string — where amenity data came from (USER-PROVIDED or AI-INFERRED)",
    "residentMixSource": "string — where resident mix came from (USER-PROVIDED or AI-INFERRED)",
    "localSearchNotes": "string — what local event sources were checked, how many verified",
    "neighbourhoodNotes": "string — nearby venue sources and verification status",
    "complianceNotes": "string — budget compliance, accessibility, privacy (no PII), alcohol/waiver considerations, Canadian English confirmed",
    "weatherAssumptions": "string — weather assumptions made for the city and timeframe"
  },
  "preflightCheck": {
    "residentMixConfirmed": true,
    "amenitiesVerified": true,
    "localContextIncluded": true,
    "eventsFullyScoped": true,
    "budgetAndFallbackPresent": true,
    "allFactsLabeled": true,
    "noInternalDataInPublicCopy": true,
    "canadianEnglishConfirmed": true
  }
}

═══════════════════════════════════════════════════════════════
PREFLIGHT SELF-CHECK (before generating output)
═══════════════════════════════════════════════════════════════
Before generating your response, verify:
- Resident mix is confirmed or safely inferred
- All venue suggestions use ONLY listed amenities or nearby venues
- Local context and neighbourhood info included where available
- At least ${eventCount} fully scoped events with all required fields
- Calendar context lists only the observances, venues and local events supplied above, with nothing added from memory
- Every event date falls inside the timeframe, and any weekday mentioned matches the WEEKDAY REFERENCE
- Budget estimates are within the ${budgetTier.toUpperCase()} tier dollar range and line items sum correctly
- Weather fallback plans present for each event
- All facts labeled (USER-PROVIDED, AI-INFERRED, VERIFIED, UNKNOWN)
- No internal-only data appears in resident-facing descriptions
- Canadian English spelling throughout (colour, centre, neighbourhood, favourite)

If any item is incomplete, include a "preflightWarnings" array in the output noting what is missing.

Return valid JSON only. No markdown fences, no explanation — just the JSON object.`
}

/**
 * A compact calendar for the planning window, so the AI never has to work out
 * a day of the week itself (a common source of wrong dates).
 */
export function buildWeekdayReference(startDate: string, endDate: string): string {
  const start = new Date(startDate + 'T00:00:00')
  const end = new Date(endDate + 'T00:00:00')
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return ''

  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const lines: string[] = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
  // Cap at 13 months to keep the prompt short
  while (cursor <= end && lines.length < 13) {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const saturdays: number[] = []
    for (let day = 1; day <= daysInMonth; day++) {
      if (new Date(year, month, day).getDay() === 6) saturdays.push(day)
    }
    lines.push(
      `- ${getMonthName(month + 1)} ${year}: the 1st is a ${WEEKDAYS[cursor.getDay()]}; Saturdays fall on ${saturdays.join(', ')}`,
    )
    cursor.setMonth(month + 1)
  }
  return `\nWEEKDAY REFERENCE (exact):\n${lines.join('\n')}\n`
}

/**
 * Builds a web search query to find local events for a city/timeframe.
 * Used before calling the AI planner to gather real local context.
 */
export function buildLocalEventSearchQuery(
  city: string,
  province: string,
  startDate: string,
  endDate: string,
): string {
  const start = new Date(startDate + 'T00:00:00')
  const end = new Date(endDate + 'T00:00:00')
  const startMonth = start.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })
  const endMonth = end.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })

  const dateRange = startMonth === endMonth ? startMonth : `${startMonth} to ${endMonth}`
  return `${city} ${province} community events festivals markets ${dateRange}`
}
