import { describe, it, expect } from 'vitest'
import { buildMarketingPrompt } from '../marketing'
import { buildEventPlannerPrompt } from '../eventPlanner'
import { buildLocalEventsPrompt } from '../localEvents'
import { buildEventAutofillPrompt } from '../eventAutofill'
import { createDefaultBuilding } from '@/lib/types/building'
import { createDefaultEvent } from '@/lib/types/event'
import { getObservancesInRange } from '@/lib/utils/observances'
import { aiMarketingSchema, parseAiResponse } from '@/lib/ai/schemas'

const building = createDefaultBuilding({
  name: 'Maple Court',
  city: 'Calgary',
  province: 'AB',
  amenities: ['Party Room'],
  primaryResidentGroup: 'Young professionals',
})

const event = createDefaultEvent({
  name: 'Thanksgiving Potluck',
  buildingId: building.id,
  date: '2026-10-12',
  startTime: '18:30',
  endTime: '20:30',
  location: 'Party Room',
  description: 'Bring a dish and meet your neighbours.',
  whyItWorks: 'Low cost and suits renters far from family.',
  accessibilityNotes: 'Step-free access from the lobby.',
})

describe('marketing prompt', () => {
  it('gives the exact weekday, 12-hour times and the real observance', () => {
    const { user } = buildMarketingPrompt(event, building)
    expect(user).toContain('Monday, October 12, 2026 (2026-10-12)')
    expect(user).toContain('6:30 PM to 8:30 PM')
    expect(user).toContain('Observance on this date: Thanksgiving')
    expect(user).toContain('Step-free access from the lobby.')
  })

  it('passes the internal rationale but marks it as not for residents', () => {
    const { user } = buildMarketingPrompt(event, building)
    expect(user).toContain('Low cost and suits renters far from family.')
    expect(user).toMatch(/INTERNAL NOTE[^\n]*do not quote/i)
  })

  it('asks for the RSVP token only when RSVP is on', () => {
    const on = buildMarketingPrompt({ ...event, rsvpEnabled: true, rsvpLimit: 40 }, building)
    expect(on.system).toContain('RSVP is ON')
    expect(on.system).toContain('{RSVP_LINK}')
    expect(on.system).toContain('limited to 40 people')

    const off = buildMarketingPrompt({ ...event, rsvpEnabled: false }, building)
    expect(off.system).toContain('RSVP is OFF')
    expect(off.system).toContain('Do not use the {RSVP_LINK} token')
    expect(off.system).not.toContain('Reserve Your Spot')
  })

  it('matches the poster engine: copy must not repeat date or location, and sizes are the real ones', () => {
    const { system } = buildMarketingPrompt(event, building)
    expect(system).toContain('must NOT repeat')
    for (const size of ['1080x1400px', '1080x1080px', '1080x1920px', '1200x400px', '1920x1080px']) {
      expect(system).toContain(size)
    }
  })

  it('never tells the AI to invent details', () => {
    const { system } = buildMarketingPrompt(event, building)
    expect(system).toContain('Do not invent')
    expect(system).not.toContain('"Add to Calendar" CTA')
  })

  it('asks for a single section when regenerating', () => {
    const { user } = buildMarketingPrompt(event, building, { onlySection: 'sms' })
    expect(user).toContain('only the key "sms"')
    expect(user).not.toContain('Generate every key')
  })

  it('accepts a response holding only the regenerated section', () => {
    const parsed = parseAiResponse('{"sms":"See you there"}', aiMarketingSchema.partial())
    expect(parsed.success && parsed.data.sms).toBe('See you there')
  })
})

describe('planner prompt', () => {
  const base = {
    building,
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    eventCount: 4,
    includeObservances: true,
    includeLocalContext: true,
  }

  it('sends the real observance dates for the year, with weekdays', () => {
    const observances = getObservancesInRange(base.startDate, base.endDate, { province: 'AB' })
    const prompt = buildEventPlannerPrompt({ ...base, observances })
    expect(prompt).toContain('Thanksgiving (national) — Monday, 2026-10-12')
    expect(prompt).toContain('Halloween (cultural) — Saturday, 2026-10-31')
    expect(prompt).not.toContain('10/13')
    expect(prompt).toContain('October 2026: the 1st is a Thursday')
  })

  it('forbids invented venues and local events when none are supplied', () => {
    const prompt = buildEventPlannerPrompt({ ...base, observances: [] })
    expect(prompt).toContain('Do not name any specific off-site venue')
    expect(prompt).toContain('Do not name or describe any specific local event')
    expect(prompt).not.toContain('AI-infer 3-5')
  })
})

describe('other prompts', () => {
  it('local events prompt admits dates are estimates and supplies weekdays', () => {
    const { systemPrompt } = buildLocalEventsPrompt({
      building,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    })
    expect(systemPrompt).toContain('Confirm the date with the organizer before promoting.')
    expect(systemPrompt).toContain('December 2026: the 1st is a Tuesday')
  })

  it('autofill prompt names real nearby observances for the year of the event', () => {
    const { system, user } = buildEventAutofillPrompt({
      eventName: 'Harvest Social',
      building,
      date: '2026-10-08',
    })
    expect(system).toContain('Thursday, October 8, 2026')
    expect(user).toContain('Thanksgiving (Monday, 2026-10-12)')
  })
})
