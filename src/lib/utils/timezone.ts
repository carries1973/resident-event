/**
 * Building timezones
 *
 * Event dates and times are wall-clock values at the building. To decide
 * whether an event is happening now, "now" must be read in the building's
 * timezone, not the timezone of whoever is looking at the screen.
 */

import type { Building } from '@/lib/types/building'

/** Main timezone for each province and territory. */
export const PROVINCE_TIMEZONES: Record<string, string> = {
  BC: 'America/Vancouver',
  AB: 'America/Edmonton',
  SK: 'America/Regina',
  MB: 'America/Winnipeg',
  ON: 'America/Toronto',
  QC: 'America/Toronto',
  NB: 'America/Moncton',
  NS: 'America/Halifax',
  PE: 'America/Halifax',
  NL: 'America/St_Johns',
  YT: 'America/Whitehorse',
  NT: 'America/Yellowknife',
  NU: 'America/Iqaluit',
}

/**
 * The building's timezone: its own setting if it has one, otherwise the main
 * timezone of its province. Undefined when neither is known.
 */
export function buildingTimeZone(
  building: Pick<Building, 'province' | 'timezone'> | undefined,
): string | undefined {
  if (!building) return undefined
  return building.timezone || PROVINCE_TIMEZONES[building.province?.toUpperCase() ?? '']
}

/**
 * Zones that stopped changing their clocks in 2026 and stay on daylight time.
 * A device that has not had a timezone update would still fall back an hour in
 * winter, so their fixed offset is used from November 1, 2026 onward.
 * (In "Etc/GMT+6" the sign is reversed by convention: it means UTC-6.)
 */
const FIXED_SINCE = Date.UTC(2026, 10, 1)
const FIXED_ZONES: Record<string, string> = {
  'America/Vancouver': 'Etc/GMT+7',
  'America/Edmonton': 'Etc/GMT+6',
  'America/Yellowknife': 'Etc/GMT+6',
  'America/Winnipeg': 'Etc/GMT+5',
}

export interface ZonedNow {
  /** YYYY-MM-DD */
  date: string
  /** Minutes since midnight */
  minutes: number
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The current date and time of day in a timezone (the device's own when none is given). */
export function zonedNow(timeZone?: string, at: Date = new Date()): ZonedNow {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: (at.getTime() >= FIXED_SINCE && FIXED_ZONES[timeZone]) || timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(at)
      const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
      return {
        date: `${get('year')}-${pad(get('month'))}-${pad(get('day'))}`,
        minutes: get('hour') * 60 + get('minute'),
      }
    } catch {
      // Unknown timezone name: fall through to the device's clock
    }
  }
  return {
    date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    minutes: at.getHours() * 60 + at.getMinutes(),
  }
}

/** "18:30" or "6:30" to minutes since midnight; null when not a valid time. */
export function timeToMinutes(time: string | undefined): number | null {
  if (!time) return null
  const match = /^(\d{1,2}):(\d{2})/.exec(time.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}
