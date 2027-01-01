import { describe, it, expect } from 'vitest'
import {
  easterSunday,
  getObservancesForYear,
  getObservancesInRange,
} from '../observances'
import { DEFAULT_OBSERVANCES } from '@/lib/data/observances'
import { timeToMinutes, zonedNow, buildingTimeZone } from '../timezone'
import { toISODate, weekdayName, formatDateWithWeekday } from '../dates'
import { buildWeekdayReference } from '@/lib/ai/prompts/eventPlanner'

function dateOf(year: number, id: string, province?: string): string | undefined {
  const obs = getObservancesForYear(year, { province }).find((o) => o.id === id)
  return obs?.day ? `${obs.month}/${obs.day}` : undefined
}

describe('observance dates', () => {
  it('calculates Easter Sunday', () => {
    expect(easterSunday(2025)).toEqual({ month: 4, day: 20 })
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 })
    expect(easterSunday(2027)).toEqual({ month: 3, day: 28 })
  })

  it('moves statutory holidays to the right day each year', () => {
    // 2026
    expect(dateOf(2026, 'family_day', 'AB')).toBe('2/16')
    expect(dateOf(2026, 'good_friday')).toBe('4/3')
    expect(dateOf(2026, 'victoria_day')).toBe('5/18')
    expect(dateOf(2026, 'civic_holiday', 'AB')).toBe('8/3')
    expect(dateOf(2026, 'labour_day')).toBe('9/7')
    expect(dateOf(2026, 'thanksgiving')).toBe('10/12')
    // 2027
    expect(dateOf(2027, 'family_day', 'ON')).toBe('2/15')
    expect(dateOf(2027, 'victoria_day')).toBe('5/24')
    expect(dateOf(2027, 'labour_day')).toBe('9/6')
    expect(dateOf(2027, 'thanksgiving')).toBe('10/11')
    // 2025 still matches the dates the app used to hard-code
    expect(dateOf(2025, 'victoria_day')).toBe('5/19')
    expect(dateOf(2025, 'thanksgiving')).toBe('10/13')
  })

  it('keeps fixed-date holidays fixed', () => {
    expect(dateOf(2026, 'canada_day')).toBe('7/1')
    expect(dateOf(2031, 'remembrance_day')).toBe('11/11')
  })

  it('uses published dates for lunar and religious observances', () => {
    expect(dateOf(2026, 'lunar_new_year')).toBe('2/17')
    expect(dateOf(2027, 'lunar_new_year')).toBe('2/6')
    expect(dateOf(2026, 'eid_al_fitr')).toBe('3/20')
    expect(dateOf(2026, 'diwali')).toBe('11/8')
    expect(dateOf(2027, 'diwali')).toBe('10/29')
    expect(dateOf(2026, 'hanukkah')).toBe('12/4')
    expect(dateOf(2028, 'hanukkah')).toBe('12/12')
  })

  it('has a published date for every lunar and religious observance, 2026 to 2028', () => {
    for (const obs of DEFAULT_OBSERVANCES.filter((o) => o.datesByYear)) {
      for (const year of [2026, 2027, 2028]) {
        expect(obs.datesByYear?.[year], `${obs.id} ${year}`).toBeDefined()
      }
    }
  })

  it('hides a lunar observance rather than guess when the year is not published', () => {
    const ids = getObservancesForYear(2040).map((o) => o.id)
    expect(ids).not.toContain('diwali')
    expect(ids).toContain('thanksgiving')
  })

  it('filters by province', () => {
    expect(dateOf(2026, 'family_day', 'QC')).toBeUndefined()
    expect(dateOf(2026, 'civic_holiday', 'QC')).toBeUndefined()
    expect(dateOf(2026, 'saint_jean_baptiste', 'QC')).toBe('6/24')
    expect(dateOf(2026, 'saint_jean_baptiste', 'AB')).toBeUndefined()
    // No province known: show everything
    expect(dateOf(2026, 'family_day')).toBe('2/16')
  })

  it('returns observances inside a date range with weekday, across a year boundary', () => {
    const range = getObservancesInRange('2026-12-01', '2027-02-28', { province: 'AB' })
    const byId = Object.fromEntries(range.map((o) => [o.id, o]))
    expect(byId.christmas.date).toBe('2026-12-25')
    expect(byId.christmas.weekday).toBe('Friday')
    expect(byId.family_day.date).toBe('2027-02-15')
    expect(byId.family_day.weekday).toBe('Monday')
    expect(byId.lunar_new_year.date).toBe('2027-02-06')
    // Outside the window
    expect(byId.thanksgiving).toBeUndefined()
    // Sorted by date
    const dated = range.filter((o) => o.date).map((o) => o.date!)
    expect([...dated].sort()).toEqual(dated)
  })

  it('excludes observances outside a partial-month range', () => {
    const range = getObservancesInRange('2026-10-13', '2026-10-31')
    expect(range.find((o) => o.id === 'thanksgiving')).toBeUndefined()
    expect(range.find((o) => o.id === 'halloween')?.date).toBe('2026-10-31')
  })
})

describe('fun days that move each year', () => {
  const on = (id: string, year: number) => {
    const o = getObservancesForYear(year).find((x) => x.id === id)
    return o && `${o.month}-${o.day}`
  }
  it('lists every observance once', () => {
    const ids = DEFAULT_OBSERVANCES.map((o) => o.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('works out the 2026 and 2027 dates', () => {
    expect(on('national_donut_day', 2026)).toBe('6-5')
    expect(on('national_ice_cream_day', 2026)).toBe('7-19')
    expect(on('national_hot_dog_day', 2026)).toBe('7-15')
    expect(on('national_pancake_day', 2026)).toBe('2-17')
    expect(on('national_pancake_day', 2027)).toBe('2-9')
    expect(on('world_sleep_day', 2026)).toBe('3-13')
    expect(on('national_fitness_day', 2027)).toBe('5-1')
  })
})

describe('timezone helpers', () => {
  it('reads the date and time in the building timezone', () => {
    // 2026-11-13 02:30 UTC is the evening of the 12th in Alberta and Ontario.
    // Alberta has stayed on UTC-6 all year since 2026.
    const at = new Date('2026-11-13T02:30:00Z')
    expect(zonedNow('America/Edmonton', at)).toEqual({ date: '2026-11-12', minutes: 20 * 60 + 30 })
    expect(zonedNow('America/Toronto', at)).toEqual({ date: '2026-11-12', minutes: 21 * 60 + 30 })
    expect(zonedNow('America/St_Johns', at).minutes).toBe(23 * 60)
  })

  it('keeps BC, Alberta, NWT and Manitoba on daylight time in winter', () => {
    const at = new Date('2027-01-15T19:00:00Z')
    expect(zonedNow('America/Vancouver', at).minutes).toBe(12 * 60)
    expect(zonedNow('America/Edmonton', at).minutes).toBe(13 * 60)
    expect(zonedNow('America/Yellowknife', at).minutes).toBe(13 * 60)
    expect(zonedNow('America/Winnipeg', at).minutes).toBe(14 * 60)
    // Before the change, the old winter time still applies
    expect(zonedNow('America/Edmonton', new Date('2026-01-15T19:00:00Z')).minutes).toBe(12 * 60)
  })

  it('maps provinces to timezones and honours an explicit setting', () => {
    expect(buildingTimeZone({ province: 'AB' })).toBe('America/Edmonton')
    expect(buildingTimeZone({ province: 'on' })).toBe('America/Toronto')
    expect(buildingTimeZone({ province: 'BC', timezone: 'America/Edmonton' })).toBe('America/Edmonton')
    expect(buildingTimeZone(undefined)).toBeUndefined()
  })

  it('parses times', () => {
    expect(timeToMinutes('18:30')).toBe(1110)
    expect(timeToMinutes('9:05')).toBe(545)
    expect(timeToMinutes('')).toBeNull()
    expect(timeToMinutes('25:00')).toBeNull()
  })
})

describe('date helpers', () => {
  it('formats a local calendar day without shifting to UTC', () => {
    expect(toISODate(new Date(2026, 10, 12, 23, 30))).toBe('2026-11-12')
  })

  it('names weekdays', () => {
    expect(weekdayName('2026-12-12')).toBe('Saturday')
    expect(formatDateWithWeekday('2026-12-12')).toBe('Saturday, December 12, 2026')
    expect(formatDateWithWeekday('')).toBe('')
  })

  it('builds a weekday reference for the planner', () => {
    const ref = buildWeekdayReference('2026-12-01', '2027-01-31')
    expect(ref).toContain('December 2026: the 1st is a Tuesday; Saturdays fall on 5, 12, 19, 26')
    expect(ref).toContain('January 2027: the 1st is a Friday; Saturdays fall on 2, 9, 16, 23, 30')
  })
})
