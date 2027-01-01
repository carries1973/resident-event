import { useAppStore } from '@/lib/store/appStore'
import { useBuildingStore } from '@/lib/store/buildingStore'

/**
 * Province whose holidays the calendar should show: the building the calendar
 * is filtered to, otherwise the building selected in the top bar.
 * Undefined when no building is known, in which case every observance shows.
 */
export function useObservanceProvince(): string | undefined {
  const buildingFilter = useAppStore((s) => s.calendar.buildingFilter)
  const currentBuildingId = useAppStore((s) => s.currentBuildingId)
  const id = buildingFilter ?? currentBuildingId
  return useBuildingStore((s) => s.buildings.find((b) => b.id === id)?.province) || undefined
}
