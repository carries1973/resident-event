import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileImage, Loader2, QrCode, RotateCcw, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { useBuildingStore } from '@/lib/store/buildingStore'
import { useEventStore } from '@/lib/store/eventStore'
import { formatDate, formatTime } from '@/lib/utils/dates'
import { cn } from '@/lib/utils'
import { getObservancesInRange } from '@/lib/utils/observances'
import { eventRsvpUrl } from '@/lib/utils/marketing'
import type { Event, EventPosterSettings } from '@/lib/types/event'
import {
  POSTER_TEMPLATES,
  getPosterTemplateById,
  suggestPosterTemplate,
  type PosterTemplate,
} from '@/lib/data/posterTemplates'
import {
  POSTER_FORMATS,
  downloadPosterPdf,
  downloadPosterPng,
  renderPoster,
  type PosterContent,
  type PosterFormatKey,
} from '@/lib/poster/engine'
import { TemplateThumb } from './TemplateThumb'

type TextKey = keyof NonNullable<EventPosterSettings['text']>

const FIELDS: { key: TextKey; label: string; multiline?: boolean; optional?: boolean; hint?: string }[] = [
  { key: 'name', label: 'Event name' },
  { key: 'headline', label: 'Headline', optional: true, hint: 'Short line above the event name' },
  { key: 'dateTime', label: 'Date and time' },
  { key: 'location', label: 'Location', optional: true },
  { key: 'details', label: 'Details', multiline: true, optional: true, hint: 'Up to four lines. Left off the square size.' },
  { key: 'cta', label: 'Call to action' },
]

const FORMAT_ORDER: PosterFormatKey[] = ['poster', 'square', 'story', 'email', 'screen']

interface EventPosterTabProps {
  event: Event
}

function defaultDateTime(event: Event): string {
  const parts: string[] = []
  if (event.date) parts.push(formatDate(event.date))
  if (event.startTime) {
    const start = formatTime(event.startTime)
    parts.push(event.endTime ? `${start} – ${formatTime(event.endTime)}` : start)
  }
  return parts.join('  ·  ')
}

/**
 * Poster tab: pick a template, adjust the text, and download every size.
 * All rendering goes through the shared poster engine, and choices are saved
 * on the event.
 */
export function EventPosterTab({ event }: EventPosterTabProps) {
  const building = useBuildingStore((s) => s.getBuildingById(event.buildingId))
  const updateEvent = useEventStore((s) => s.updateEvent)

  const [format, setFormat] = useState<PosterFormatKey>('poster')
  const [rendering, setRendering] = useState(true)
  const [busy, setBusy] = useState<'pdf' | 'png' | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)

  const settings = event.poster
  const suggested = useMemo(
    () => suggestPosterTemplate(event),
    // Only the fields used for matching
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [event.name, event.category, event.description, event.tags],
  )
  const template: PosterTemplate =
    (settings?.templateId && getPosterTemplateById(settings.templateId)) || suggested

  // An observance on the event's date fills the headline until marketing copy exists
  const observanceLabel = useMemo(() => {
    if (!event.date) return ''
    const match = getObservancesInRange(event.date, event.date, { province: building?.province }).find(
      (o) => o.type !== 'theme' && o.date,
    )
    return match?.name ?? ''
  }, [event.date, building?.province])

  const defaults: Record<TextKey, string> = useMemo(
    () => ({
      name: event.name,
      headline: event.marketing?.posterCopy?.hook ?? observanceLabel,
      dateTime: defaultDateTime(event),
      location: event.location ?? '',
      details: event.marketing?.posterCopy?.supportingText ?? event.description ?? '',
      cta: event.marketing?.posterCopy?.cta ?? 'Join Us',
    }),
    [event, observanceLabel],
  )

  const value = (key: TextKey): string => settings?.text?.[key] ?? defaults[key]

  // Off by default: events are stored only in the manager's browser, so a
  // resident who scans the code would see "Event not found".
  const showQr = settings?.showQr ?? false
  const showLogo = settings?.showLogo ?? true
  const rsvpUrl = eventRsvpUrl(event) ?? ''

  const content: PosterContent = {
    name: value('name') || event.name,
    headline: value('headline'),
    dateTime: value('dateTime'),
    location: value('location'),
    details: value('details'),
    cta: value('cta'),
    buildingName: building?.name,
    brandColor: building?.brandColor ?? '#8F1D23',
    logoDataUrl: showLogo ? building?.logoUrl : undefined,
    qrUrl: showQr ? rsvpUrl : '',
  }
  const contentKey = JSON.stringify(content)

  /** Latest saved settings, read from the store so quick successive edits never overwrite each other. */
  function currentPoster(): EventPosterSettings {
    return useEventStore.getState().events.find((e) => e.id === event.id)?.poster ?? {}
  }

  function savePoster(patch: Partial<EventPosterSettings>) {
    updateEvent(event.id, { poster: { ...currentPoster(), ...patch } })
  }

  function setText(key: TextKey, next: string) {
    savePoster({ text: { ...currentPoster().text, [key]: next } })
  }

  function resetText(key: TextKey) {
    const text = { ...currentPoster().text }
    delete text[key]
    savePoster({ text })
  }

  // Re-render the preview shortly after anything changes
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(async () => {
      setRendering(true)
      try {
        const canvas = await renderPoster({ template, content: JSON.parse(contentKey), format })
        if (cancelled || !previewRef.current) return
        canvas.style.width = '100%'
        canvas.style.height = 'auto'
        canvas.style.display = 'block'
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', `Poster preview for ${event.name}`)
        previewRef.current.replaceChildren(canvas)
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Could not draw the poster preview.')
        }
      } finally {
        if (!cancelled) setRendering(false)
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [template, contentKey, format, event.name])

  async function handlePdf() {
    setBusy('pdf')
    try {
      await downloadPosterPdf({ template, content }, event.name)
      toast.success('Print PDF downloaded')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the PDF.')
    } finally {
      setBusy(null)
    }
  }

  async function handlePng() {
    setBusy('png')
    try {
      await downloadPosterPng({ template, content, format }, event.name)
      toast.success(`${POSTER_FORMATS[format].label} image downloaded`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the image.')
    } finally {
      setBusy(null)
    }
  }

  const fmt = POSTER_FORMATS[format]
  const hasEdits = !!settings?.text && Object.keys(settings.text).length > 0

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      {/* ── Preview ── */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Poster size">
          {FORMAT_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={format === key}
              onClick={() => setFormat(key)}
              className={cn(
                'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                format === key
                  ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                  : 'border-border-default text-text-muted hover:text-text-primary',
              )}
            >
              {POSTER_FORMATS[key].label}
            </button>
          ))}
        </div>

        <div className="relative overflow-hidden rounded-xl border border-border-default bg-surface shadow-elevated">
          <div
            ref={previewRef}
            style={{ aspectRatio: `${fmt.w} / ${fmt.h}` }}
            className="w-full"
          />
          {rendering && (
            <div className="absolute right-2 top-2 rounded-full bg-black/55 p-1.5 text-white">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </div>
          )}
        </div>

        <p className="text-xs text-text-muted">
          {fmt.hint} · {fmt.w} × {fmt.h}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={handlePdf} disabled={busy !== null}>
            {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Print PDF (letter)
          </Button>
          <Button size="sm" variant="outline" onClick={handlePng} disabled={busy !== null}>
            {busy === 'png' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileImage className="h-4 w-4" />}
            Download {fmt.label.toLowerCase()} PNG
          </Button>
        </div>
      </div>

      {/* ── Controls ── */}
      <div className="space-y-6">
        {/* Template */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-text-primary">Template</h3>
            {settings?.templateId && settings.templateId !== suggested.id && (
              <button
                type="button"
                onClick={() => savePoster({ templateId: undefined })}
                className="flex items-center gap-1 text-xs text-accent-primary hover:underline"
              >
                <Sparkles className="h-3 w-3" />
                Use suggested ({suggested.name})
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 xl:grid-cols-6">
            {POSTER_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => savePoster({ templateId: t.id })}
                aria-pressed={t.id === template.id}
                title={t.description}
                className={cn(
                  'group overflow-hidden rounded-lg border text-left transition-all',
                  t.id === template.id
                    ? 'border-accent-primary ring-2 ring-accent-primary/40'
                    : 'border-border-default hover:border-accent-primary/50',
                )}
              >
                <TemplateThumb template={t} brandColor={content.brandColor} />
                <span className="block truncate px-1.5 py-1 text-[11px] font-medium text-text-secondary">
                  {t.name}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Text */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-text-primary">Poster text</h3>
            {hasEdits && (
              <button
                type="button"
                onClick={() => savePoster({ text: {} })}
                className="flex items-center gap-1 text-xs text-text-muted hover:text-text-primary"
              >
                <RotateCcw className="h-3 w-3" />
                Reset all text
              </button>
            )}
          </div>
          <p className="text-xs text-text-muted">
            Text shrinks to fit the template. Changes here are saved with the poster and do not
            change the event itself.
          </p>

          <div className="space-y-3">
            {FIELDS.map((field) => {
              const id = `poster-${field.key}`
              const edited = settings?.text?.[field.key] !== undefined
              return (
                <div key={field.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={id} className="text-xs font-medium text-text-secondary">
                      {field.label}
                      {field.optional && <span className="ml-1 font-normal text-text-muted">(optional)</span>}
                    </label>
                    {edited && (
                      <button
                        type="button"
                        onClick={() => resetText(field.key)}
                        className="text-[11px] text-text-muted underline underline-offset-2 hover:text-text-primary"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {field.multiline ? (
                    <Textarea
                      id={id}
                      rows={3}
                      value={value(field.key)}
                      onChange={(e) => setText(field.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      id={id}
                      value={value(field.key)}
                      onChange={(e) => setText(field.key, e.target.value)}
                    />
                  )}
                  {field.hint && <p className="text-[11px] text-text-muted">{field.hint}</p>}
                </div>
              )
            })}
          </div>
        </section>

        {/* Options */}
        <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-text-primary">
                <QrCode className="h-4 w-4" />
                RSVP QR code
              </p>
              <p className="mt-0.5 text-xs text-text-muted">
                {event.rsvpEnabled
                  ? 'Not ready for residents yet: events are saved only in this browser, so the code will not open on other phones.'
                  : 'Turn on RSVP for this event to add a scannable code.'}
              </p>
            </div>
            {event.rsvpEnabled ? (
              <Switch
                checked={showQr}
                onCheckedChange={(checked) => savePoster({ showQr: checked })}
                aria-label="Show RSVP QR code"
              />
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => updateEvent(event.id, { rsvpEnabled: true })}
              >
                Turn on RSVP
              </Button>
            )}
          </div>

          {building?.logoUrl && (
            <div className="flex items-center justify-between gap-4 border-t border-border-default pt-3">
              <p className="text-sm font-medium text-text-primary">Building logo</p>
              <Switch
                checked={showLogo}
                onCheckedChange={(checked) => savePoster({ showLogo: checked })}
                aria-label="Show building logo"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
