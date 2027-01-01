/**
 * Poster Templates Page
 *
 * A gallery of every poster template. Choosing a template for an event saves
 * that choice on the event and opens the event's Poster tab, where the poster
 * is edited and downloaded. There is one poster editor in the app, not two.
 */

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useBuildingStore, useBuildingStoreHydrated } from '@/lib/store/buildingStore'
import { useEventStore, useEventStoreHydrated } from '@/lib/store/eventStore'
import { useAppStore } from '@/lib/store/appStore'
import { formatDate } from '@/lib/utils/dates'
import {
  POSTER_CATEGORIES,
  searchPosterTemplates,
  type PosterCategory,
  type PosterTemplate,
} from '@/lib/data/posterTemplates'
import { TemplateThumb } from '@/features/events/tabs/TemplateThumb'

export function PosterTemplatesPage() {
  const navigate = useNavigate()
  const buildings = useBuildingStore((s) => s.buildings)
  const events = useEventStore((s) => s.events)
  const updateEvent = useEventStore((s) => s.updateEvent)
  const currentBuildingId = useAppStore((s) => s.currentBuildingId)
  const buildingsHydrated = useBuildingStoreHydrated()
  const eventsHydrated = useEventStoreHydrated()
  const hydrated = buildingsHydrated && eventsHydrated

  const [buildingId, setBuildingId] = useState('')
  const [eventId, setEventId] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<PosterCategory | 'all'>('all')

  // Default to the building selected in the top bar once data has loaded
  const resolvedBuildingId =
    buildingId || (hydrated ? (currentBuildingId ?? buildings[0]?.id ?? '') : '')
  const building = buildings.find((b) => b.id === resolvedBuildingId)

  const buildingEvents = events
    .filter(
      (e) =>
        e.buildingId === resolvedBuildingId && e.status !== 'archived' && e.status !== 'cancelled',
    )
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))

  const selectedEvent = buildingEvents.find((e) => e.id === eventId)

  const templates = searchPosterTemplates(search).filter(
    (t) => category === 'all' || t.category === category,
  )

  function applyTemplate(template: PosterTemplate) {
    if (!selectedEvent) {
      toast.info('Choose an event first, then pick a template.')
      return
    }
    updateEvent(selectedEvent.id, {
      poster: { ...selectedEvent.poster, templateId: template.id },
    })
    navigate(`/events/${selectedEvent.id}?tab=poster`)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Poster Templates</h1>
        <p className="mt-1 text-sm text-text-secondary">
          Choose an event, pick a template, and finish the poster on the event's Poster tab.
        </p>
      </div>

      {/* Building and event */}
      <div className="flex flex-wrap items-center gap-3">
        {!hydrated ? (
          <div className="h-9 w-[260px] animate-pulse rounded-md bg-muted" />
        ) : buildings.length === 0 ? (
          <p className="text-sm text-text-muted">
            No buildings yet.{' '}
            <Link to="/buildings/new" className="text-accent-primary underline underline-offset-2">
              Add one
            </Link>
          </p>
        ) : (
          <>
            <Select
              value={resolvedBuildingId}
              onValueChange={(id) => {
                setBuildingId(id)
                setEventId('')
              }}
            >
              <SelectTrigger className="w-[240px]" aria-label="Building">
                <SelectValue placeholder="Select building" />
              </SelectTrigger>
              <SelectContent>
                {buildings.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {buildingEvents.length === 0 ? (
              <p className="text-sm text-text-muted">
                No events for this building yet.{' '}
                <Link to="/events/new" className="text-accent-primary underline underline-offset-2">
                  Create one
                </Link>
              </p>
            ) : (
              <Select value={selectedEvent ? eventId : ''} onValueChange={setEventId}>
                <SelectTrigger className="w-[320px]" aria-label="Event">
                  <SelectValue placeholder="Choose an event" />
                </SelectTrigger>
                <SelectContent>
                  {buildingEvents.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name}
                      {e.date ? ` · ${formatDate(e.date)}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates"
            aria-label="Search templates"
            className="pl-9"
          />
        </div>
        <Select value={category} onValueChange={(c) => setCategory(c as PosterCategory | 'all')}>
          <SelectTrigger className="w-[190px]" aria-label="Category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {POSTER_CATEGORIES.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.emoji} {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Gallery */}
      {templates.length === 0 ? (
        <p className="py-12 text-center text-sm text-text-muted">No templates match that search.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {templates.map((t) => (
            <div
              key={t.id}
              className="flex flex-col overflow-hidden rounded-xl border border-border-default bg-surface"
            >
              <TemplateThumb template={t} brandColor={building?.brandColor ?? '#8F1D23'} />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <div>
                  <p className="text-sm font-semibold text-text-primary">{t.name}</p>
                  <p className="mt-0.5 text-xs text-text-muted">{t.description}</p>
                </div>
                <Button size="sm" className="mt-auto w-full" onClick={() => applyTemplate(t)}>
                  <Wand2 className="h-4 w-4" />
                  Use template
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
