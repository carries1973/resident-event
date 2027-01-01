import type { Event } from '@/lib/types/event'
import type { Building } from '@/lib/types/building'
import { formatDateWithWeekday, formatTime } from '@/lib/utils/dates'
import { getObservancesInRange, observanceDateNote } from '@/lib/utils/observances'

/** Sections of the marketing package that can be regenerated on their own. */
export type MarketingSection =
  | 'emailSubjectLines'
  | 'emailBody'
  | 'sms'
  | 'campaignSequence'
  | 'posterCopy'
  | 'socialCaptions'
  | 'visualPrompt'
  | 'colorPalette'
  | 'iconSuggestions'
  | 'designSpecs'

interface MarketingPromptOptions {
  /**
   * Regenerate just this section. The existing copy is passed in so the new
   * section keeps the same voice, and only this key is returned.
   */
  onlySection?: MarketingSection
  existing?: Event['marketing']
}

/** One line per fact, skipping anything the event does not have. */
function factLines(pairs: [string, string | undefined | null][]): string {
  return pairs
    .filter(([, value]) => value && value.trim())
    .map(([label, value]) => `- ${label}: ${value!.trim()}`)
    .join('\n')
}

/**
 * Builds system + user prompts for marketing materials generation.
 *
 * Campaign sequence: invitation → reminder → thank you, plus poster copy,
 * social captions and design notes.
 *
 * Kept in step with the rest of the app:
 *  - Poster copy matches the poster engine's fields (headline, details, CTA).
 *    The poster prints date, time and location itself, so copy must not repeat them.
 *  - {RSVP_LINK} is replaced with the event's real RSVP link when the copy is
 *    shown (see lib/utils/marketing). When RSVP is off, no link is requested.
 *  - The date is given with its day of the week, and any observance on the day
 *    is passed in with its real date, so the AI never has to work either out.
 *  - Design specs list the sizes the Poster tab actually produces.
 */
export function buildMarketingPrompt(
  event: Event,
  building: Building,
  options: MarketingPromptOptions = {},
): { system: string; user: string } {
  const tone =
    (building.brandTones ?? []).length > 0
      ? (building.brandTones ?? []).join(', ')
      : 'Professional and welcoming'
  const brandColor = building.brandColor ?? '#8F1D23'

  const rsvpRules = event.rsvpEnabled
    ? `RSVP is ON for this event.
- Wherever residents should register, write the token {RSVP_LINK} exactly. The app replaces it with the real link.
- Never write a made-up web address, and never write "[link]" or "insert link here".
${event.rsvpLimit ? `- Space is limited to ${event.rsvpLimit} people. You may say spots are limited, but do not claim it is "almost full".` : '- There is no attendance limit. Do not claim spots are limited or filling up.'}`
    : `RSVP is OFF for this event. Residents simply drop in.
- Do not mention RSVPs, registration, sign-up links or QR codes anywhere.
- Do not use the {RSVP_LINK} token.
- Calls to action must be drop-in style, such as "Join Us", "Drop By" or "Mark Your Calendar".
- Do not claim spots are limited.`

  const ctaList = event.rsvpEnabled
    ? 'Reserve Your Spot | RSVP Now | Save Your Seat | Sign Up Today | Join Us'
    : 'Join Us | Drop By | Mark Your Calendar | See You There'

  const system = `You are a Canadian residential property marketing specialist writing a complete event campaign for one multifamily building. The audience is the people who live there.

═══════════════════════════════════════════════════════════════
BUILDING BRAND
═══════════════════════════════════════════════════════════════
- Building: ${building.name}
- City: ${building.city}, ${building.province}
- Tone: ${tone}
- Brand Colour: ${brandColor}
${(building.wordsToUse ?? []).length > 0 ? `- Words to use: ${(building.wordsToUse ?? []).join(', ')}` : ''}
${(building.wordsToAvoid ?? []).length > 0 ? `- Words to avoid: ${(building.wordsToAvoid ?? []).join(', ')}` : ''}
- Primary Residents: ${building.primaryResidentGroup || 'General residents'}${building.secondaryResidentGroup ? `\n- Secondary Residents: ${building.secondaryResidentGroup}` : ''}

Write for these residents specifically: choose the benefit, the vocabulary and the energy that fits them.

═══════════════════════════════════════════════════════════════
ACCURACY RULES (these override everything else)
═══════════════════════════════════════════════════════════════
- Use only facts given in the event details. Do not invent food, drinks, prizes, giveaways, performers, prices, sponsors or activities that are not listed.
- If cost is not stated, do not say the event is free and do not name a price.
- The day of the week given with the date is correct. Use it exactly, and never state a different weekday.
- Write times as given, in 12-hour form (for example 6:30 p.m.).
- Use the real building name, event name, date and time in the copy. Never output tokens such as {BUILDING_NAME}, {EVENT_NAME}, {DATE} or {TIME}.
- No personal information: never include resident names or unit numbers.

═══════════════════════════════════════════════════════════════
RSVP
═══════════════════════════════════════════════════════════════
${rsvpRules}

═══════════════════════════════════════════════════════════════
OUTPUT: ONE JSON OBJECT WITH THESE KEYS
═══════════════════════════════════════════════════════════════

──── RESIDENT COMMS KIT ────

1. "emailSubjectLines": array of 5 subject lines, each under 60 characters, each a different angle:
   direct and informational; curiosity; benefit to the resident; timeliness; warm neighbour-to-neighbour.

2. "emailBody": string, 150 words maximum.
   Structure: greeting → what the event is and why it is worth coming → 2 or 3 short bullet points of what to expect → date, time and location on their own line → call to action.

3. "sms": string. One text message that names the event, the day and date, the time and the location, and ends with the building name so residents know who sent it.${event.rsvpEnabled ? ' Keep the wording to 110 characters or fewer, then add {RSVP_LINK} at the end.' : ' 160 characters maximum.'}

──── CAMPAIGN EMAIL SEQUENCE ────

4. "campaignSequence": object with three emails that share one voice:

   a) "invitation": sent 7 to 10 days before.
      - "subject": string
      - "body": string, 150 words maximum, clear reason to come, date, time and location, call to action

   b) "reminder": sent 1 or 2 days before.
      - "subject": string
      - "body": string, 100 words maximum. Confirm day, time and location, and say what to bring or expect using only the details provided. Do not mention an "add to calendar" button: there is not one.

   c) "thankYou": sent 24 to 48 hours after.
      - "subject": string
      - "body": string, 100 words maximum. Thank residents for coming and invite them to reply with feedback or ideas for the next event. Do not link to a survey, do not promise photos, and do not describe what happened at the event, since it has not happened yet.

──── POSTER COPY ────
The poster is built by the app. It already prints the event name, the date and time, the location and the building name, each on its own line. Your copy fills the three remaining slots, so it must NOT repeat any of those.

5. "posterCopy": object with:
   - "hook": a short headline printed above the event name. 8 words maximum. It must not contain the event name, the date or the location.
   - "cta": one of: ${ctaList}
   - "supportingText": one or two sentences, 30 words maximum, on what residents will do or enjoy. No date, time or location.

──── SOCIAL ────

6. "socialCaptions": array of 3 captions for Instagram or Facebook, each including day, date, time and location:
   - casual and friendly
   - informative, all details clearly stated
   - enthusiastic, with a few emojis

7. "visualPrompt": string describing an image to pair with the social post (mood, colours, setting). Describe a scene without identifiable real people and without any text in the image.

8. "colorPalette": array of 3 or 4 hex colour codes that complement ${brandColor}

9. "iconSuggestions": array of 3 or 4 simple icon names (for example "coffee-cup", "music-note")

──── DESIGN NOTES ────

10. "designSpecs": array with one entry for each size the app's Poster tab produces:
    a) "Poster" — "1080x1400px" (lobby, elevator, Instagram portrait; prints on letter paper)
    b) "Square" — "1080x1080px" (Instagram and Facebook feed)
    c) "Story" — "1080x1920px" (Instagram and Facebook stories)
    d) "Email Header" — "1200x400px"
    e) "Lobby Screen" — "1920x1080px" (landscape display)
    Each entry has:
    - "format": the name above
    - "dimensions": the size above
    - "headline": headline suited to that size
    - "supportingText": short supporting line or call to action for that size
    - "layoutNotes": one sentence on where and how to use it
    - "exportFormat": "PNG" for all, plus "PDF for print" for the Poster

═══════════════════════════════════════════════════════════════
STYLE
═══════════════════════════════════════════════════════════════
- Canadian English spelling throughout (colour, centre, neighbourhood, favourite, honour)
- Tone must match: ${tone}
- Plain, accessible, inclusive language. No jargon, no hype the event cannot deliver.
- If an observance is listed in the event details, you may acknowledge it respectfully. Do not treat a solemn observance as a party theme.
- Return valid JSON only. No markdown fences, no explanation, no extra text.`

  // ── Event facts ───────────────────────────────────────────────────────
  const time = event.startTime
    ? `${formatTime(event.startTime)}${event.endTime ? ` to ${formatTime(event.endTime)}` : ''}`
    : 'TBD'

  const observances = event.date
    ? getObservancesInRange(event.date, event.date, { province: building.province }).filter(
        (o) => o.type !== 'theme' && o.date,
      )
    : []

  const facts = factLines([
    ['Event Name', event.name],
    ['Date', event.date ? `${formatDateWithWeekday(event.date)} (${event.date})` : 'TBD'],
    ['Time', time],
    ['Location', event.location || 'TBD'],
    ['Description', event.description || 'No description provided'],
    ['Category', event.category || 'Community'],
    ['Tags', (event.tags ?? []).join(', ')],
    ['What is provided or set up', event.setupAndSupplies],
    ['Accessibility', event.accessibilityNotes],
    ['Weather or backup plan', event.weatherPlan],
    ['Attendance', event.rsvpEnabled && event.rsvpLimit ? `Up to ${event.rsvpLimit} residents` : 'Open to all residents'],
    [
      'Observance on this date',
      observances
        .map((o) => `${o.name}${observanceDateNote(o) ? ` (${observanceDateNote(o)})` : ''}`)
        .join('; '),
    ],
  ])

  const internal = event.whyItWorks?.trim()
    ? `\n\nINTERNAL NOTE for your understanding only. Use it to choose the angle, but do not quote it or mention it to residents:\n${event.whyItWorks.trim()}`
    : ''

  let user = `Write the marketing campaign for this resident event.\n\nEVENT DETAILS\n${facts}${internal}`

  if (options.onlySection) {
    const { existing, onlySection } = options
    const context = existing
      ? `\n\nThe rest of the campaign already exists. Match its voice:\n- Email subject in use: ${existing.emailSubjectLines?.[0] ?? '(none)'}\n- Poster headline: ${existing.posterCopy?.hook ?? '(none)'}\n- A social caption: ${existing.socialCaptions?.[0] ?? '(none)'}`
      : ''
    user += `${context}\n\nWrite a fresh version of ONLY the "${onlySection}" section, different from what exists now. Return a JSON object containing only the key "${onlySection}", in the format described for that key.`
  } else {
    user += `\n\nGenerate every key: emailSubjectLines, emailBody, sms, campaignSequence, posterCopy, socialCaptions, visualPrompt, colorPalette, iconSuggestions and designSpecs.`
  }

  return { system, user }
}
