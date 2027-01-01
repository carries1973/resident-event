import { useMemo } from 'react'
import { useAppStore } from '@/lib/store/appStore'
import { useEventStore, computeEventStatus } from '@/lib/store/eventStore'
import { useLocalEventStore } from '@/lib/store/localEventStore'
import { generateCalendarGrid, getShortDayNames } from '@/lib/utils/dates'
import { getObservancesForYear } from '@/lib/utils/observances'
import { useObservanceProvince } from './useObservanceProvince'
import { CalendarCell } from '@/features/calendar/CalendarCell'
import type { Event } from '@/lib/types/event'
import type { LocalEvent } from '@/lib/types/localEvent'
import type { Observance } from '@/lib/types/observance'

/**
 * CalendarGrid — renders the monthly calendar grid.
 * Reads the current month/year and filter state from useAppStore.
 * Filters events by status and building, filters observances by
 * disabled IDs and type filters, then distributes them across days.
 * Local (community) events are also shown per day in amber.
 */
export function CalendarGrid({
  onDayClick,
}: {
  onDayClick: (day: number) => void
}) {
  const calendar = useAppStore((s) => s.calendar)
  const disabledObservanceIds = useAppStore((s) => s.disabledObservanceIds)
  const events = useEventStore((s) => s.events)
  const localEvents = useLocalEventStore((s) => s.localEvents)

  const { year, month, statusFilters, buildingFilter, observanceTypeFilters } =
    calendar
  const province = useObservanceProvince()

  const grid = useMemo(
    () => generateCalendarGrid(year, month),
    [year, month],
  )

  const dayNames = getShortDayNames()

  // Filter in-building events for this month
  const monthEvents = useMemo(() => {
    const monthStr = String(month).padStart(2, '0')
    const prefix = `${year}-${monthStr}`

    return events.filter((event: Event) => {
      // Must be in this month
      if (!event.date.startsWith(prefix)) return false

      // Status filter — when empty, show all
      if (statusFilters.length > 0) {
        const computedStatus = computeEventStatus(event)
        if (!statusFilters.includes(computedStatus)) return false
      }

      // Building filter
      if (buildingFilter && event.buildingId !== buildingFilter) return false

      return true
    })
  }, [events, year, month, statusFilters, buildingFilter])

  // Filter local (community) events for this month
  const monthLocalEvents = useMemo(() => {
    const monthStr = String(month).padStart(2, '0')
    const prefix = `${year}-${monthStr}`
    return localEvents.filter((e: LocalEvent) => e.date.startsWith(prefix))
  }, [localEvents, year, month])

  // Index in-building events by day number for fast lookup
  const eventsByDay = useMemo(() => {
    const map = new Map<number, Event[]>()
    for (const event of monthEvents) {
      const dayNum = parseInt(event.date.split('-')[2], 10)
      const existing = map.get(dayNum) ?? []
      existing.push(event)
      map.set(dayNum, existing)
    }
    return map
  }, [monthEvents])

  // Index local events by day number
  const localEventsByDay = useMemo(() => {
    const map = new Map<number, LocalEvent[]>()
    for (const event of monthLocalEvents) {
      const dayNum = parseInt(event.date.split('-')[2], 10)
      const existing = map.get(dayNum) ?? []
      existing.push(event)
      map.set(dayNum, existing)
    }
    return map
  }, [monthLocalEvents])

  // Filter observances for this month.
  // Themes are internal planning context — excluded from the calendar grid.
  const monthObservances = useMemo(() => {
    return getObservancesForYear(year, { province }).filter((obs: Observance) => {
      // Must be in this month
      if (obs.month !== month) return false

      // Themes are internal planning prompts — don't show in calendar cells
      if (obs.type === 'theme') return false

      // Not disabled by user
      if (disabledObservanceIds.includes(obs.id)) return false

      // Observance type filter — when empty, show all
      if (observanceTypeFilters.length > 0) {
        if (!observanceTypeFilters.includes(obs.type)) return false
      }

      return true
    })
  }, [year, month, province, disabledObservanceIds, observanceTypeFilters])

  // Index observances by day.
  // Month-long observances (no `day`) appear only on day 1 of the month —
  // showing them on every cell (e.g. 30 days of "Ramadan") clutters the grid.
  // The full month indicator is still visible in the day drawer on any day.
  const getObservancesForDay = useMemo(() => {
    const daySpecific = new Map<number, Observance[]>()
    const monthLong: Observance[] = []

    for (const obs of monthObservances) {
      if (obs.day != null) {
        const existing = daySpecific.get(obs.day) ?? []
        existing.push(obs)
        daySpecific.set(obs.day, existing)
      } else {
        monthLong.push(obs)
      }
    }

    return (day: number): Observance[] => {
      const specific = daySpecific.get(day) ?? []
      // Month-long observances only appear on day 1 to avoid repeating
      // them across every cell for the whole month
      const long = day === 1 ? monthLong : []
      return [...specific, ...long]
    }
  }, [monthObservances])

  // Check if a day is today
  const today = new Date()
  const isTodayInMonth =
    today.getFullYear() === year && today.getMonth() + 1 === month
  const todayDay = today.getDate()

  return (
    <div className="border-l border-t border-border-default rounded-lg overflow-hidden bg-surface">
      {/* Day-of-week headers */}
      <div className="grid grid-cols-7">
        {dayNames.map((name) => (
          <div
            key={name}
            className="text-xs font-semibold text-text-secondary text-center py-2 border-r border-b border-border-default bg-surface-hover/50"
          >
            {name}
          </div>
        ))}
      </div>

      {/* Calendar rows */}
      {grid.map((week, rowIdx) => (
        <div key={rowIdx} className="grid grid-cols-7">
          {week.map((day, colIdx) => (
            <CalendarCell
              key={`${rowIdx}-${colIdx}`}
              day={day}
              month={month}
              year={year}
              events={day != null ? eventsByDay.get(day) ?? [] : []}
              localEvents={day != null ? localEventsByDay.get(day) ?? [] : []}
              observances={day != null ? getObservancesForDay(day) : []}
              isToday={isTodayInMonth && day === todayDay}
              onClick={() => {
                if (day != null) onDayClick(day)
              }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
