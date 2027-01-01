/**
 * Observance dates
 *
 * Works out the real calendar date of every observance for a given year,
 * and which observances apply in a building's province.
 */

import { DEFAULT_OBSERVANCES } from '@/lib/data/observances'
import type { Observance, ObservanceRule } from '@/lib/types/observance'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

/** Easter Sunday for a year (Gregorian calendar, anonymous algorithm). */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return { month, day }
}

function applyRule(rule: ObservanceRule, year: number): { month: number; day: number } {
  switch (rule.kind) {
    case 'nthWeekday': {
      const firstWeekday = new Date(year, rule.month - 1, 1).getDay()
      const day = 1 + ((rule.weekday - firstWeekday + 7) % 7) + 7 * (rule.n - 1)
      return { month: rule.month, day }
    }
    case 'mondayOnOrBefore': {
      const date = new Date(year, rule.month - 1, rule.day)
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
      return { month: date.getMonth() + 1, day: date.getDate() }
    }
    case 'easter': {
      const easter = easterSunday(year)
      const date = new Date(year, easter.month - 1, easter.day + rule.offsetDays)
      return { month: date.getMonth() + 1, day: date.getDate() }
    }
  }
}

/**
 * The observance with its real month and day for `year`.
 * Returns null when the date for that year is not known (a lunar or religious
 * date outside the published table), so a wrong date is never shown.
 */
export function resolveObservance(obs: Observance, year: number): Observance | null {
  if (obs.rule) return { ...obs, ...applyRule(obs.rule, year) }
  if (obs.datesByYear) {
    const known = obs.datesByYear[year]
    return known ? { ...obs, ...known } : null
  }
  return obs
}

/** Whether an observance is observed in a province. With no province, everything applies. */
export function appliesToProvince(obs: Observance, province?: string | null): boolean {
  if (!province) return true
  const code = province.toUpperCase()
  if (obs.provinces && !obs.provinces.includes(code)) return false
  if (obs.excludeProvinces?.includes(code)) return false
  return true
}

interface ObservanceOptions {
  /** Two-letter province code of the building, e.g. "AB" */
  province?: string | null
  /** User-added observances to include */
  custom?: Observance[]
}

/** Every observance with its correct date for `year`, for the given province. */
export function getObservancesForYear(year: number, opts: ObservanceOptions = {}): Observance[] {
  const result: Observance[] = []
  for (const obs of [...DEFAULT_OBSERVANCES, ...(opts.custom ?? [])]) {
    if (!appliesToProvince(obs, opts.province)) continue
    const resolved = resolveObservance(obs, year)
    if (resolved) result.push(resolved)
  }
  return result
}

export interface DatedObservance extends Observance {
  /** YYYY-MM-DD for day-specific observances; undefined for month-long ones */
  date?: string
  /** e.g. "Monday" for day-specific observances */
  weekday?: string
  year: number
}

/**
 * Observances that fall inside a date range (inclusive), with full dates.
 * Month-long observances are included when their month overlaps the range.
 */
export function getObservancesInRange(
  startISO: string,
  endISO: string,
  opts: ObservanceOptions = {},
): DatedObservance[] {
  const startYear = Number(startISO.slice(0, 4))
  const endYear = Number(endISO.slice(0, 4))
  if (!startYear || !endYear || endISO < startISO) return []

  const result: DatedObservance[] = []
  for (let year = startYear; year <= endYear; year++) {
    for (const obs of getObservancesForYear(year, opts)) {
      if (obs.day != null) {
        const date = `${year}-${pad(obs.month)}-${pad(obs.day)}`
        if (date < startISO || date > endISO) continue
        const weekday = WEEKDAYS[new Date(year, obs.month - 1, obs.day).getDay()]
        result.push({ ...obs, date, weekday, year })
      } else {
        const monthStart = `${year}-${pad(obs.month)}-01`
        const monthEnd = `${year}-${pad(obs.month)}-31`
        if (monthEnd < startISO || monthStart > endISO) continue
        result.push({ ...obs, year })
      }
    }
  }
  return result.sort((a, b) =>
    (a.date ?? `${a.year}-${pad(a.month)}-00`).localeCompare(b.date ?? `${b.year}-${pad(b.month)}-00`),
  )
}

/** Short note for observances whose date needs a caveat, or '' when none applies. */
export function observanceDateNote(obs: Observance): string {
  if (obs.startsAtSundown) return 'begins at sundown'
  if (obs.approximate) return 'date may shift by a day'
  return ''
}
