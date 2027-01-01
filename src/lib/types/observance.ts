import type { UUID, ObservanceType } from './common'

/** How a holiday that moves each year is worked out. */
export type ObservanceRule =
  /** The nth given weekday of a month, e.g. second Monday of October. weekday: 0 = Sunday. */
  | { kind: 'nthWeekday'; month: number; weekday: number; n: number }
  /** The last Monday on or before a date, e.g. Victoria Day (Monday on or before May 24). */
  | { kind: 'mondayOnOrBefore'; month: number; day: number }
  /** A number of days before or after Easter Sunday. */
  | { kind: 'easter'; offsetDays: number }

export interface Observance {
  id: UUID
  name: string
  /**
   * Month (1-12). For observances with a `rule` or `datesByYear` this is only a
   * placeholder: use `getObservancesForYear` to get the real date for a year.
   */
  month: number
  day?: number                     // If specific date; undefined = month-long
  type: ObservanceType
  emoji: string
  description?: string
  eventIdeas?: string[]            // Suggested event tie-ins
  enabled: boolean                 // User can toggle on/off

  /** Calculates the date for any year (statutory holidays, Easter). */
  rule?: ObservanceRule
  /**
   * Published dates for observances set by lunar or religious calendars,
   * which cannot be calculated simply. Years not listed are not shown.
   */
  datesByYear?: Record<number, { month: number; day: number }>
  /** Only observed in these provinces (two-letter codes). */
  provinces?: string[]
  /** Observed everywhere except these provinces. */
  excludeProvinces?: string[]
  /** The date depends on a moon sighting and can shift by a day. */
  approximate?: boolean
  /** Begins at sundown on the evening of the date shown. */
  startsAtSundown?: boolean
}
