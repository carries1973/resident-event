import { CalendarPlus, Wand2, X, MapPin, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useEventStore } from '@/lib/store/eventStore'
import type { AiQuickIdea } from '@/lib/ai/schemas'
import type { Building } from '@/lib/types/building'

interface QuickIdeaCardProps {
  idea: AiQuickIdea
  building: Building
  onDismiss: () => void
  onExpandToFullPlan?: (idea: AiQuickIdea) => void
}

export function QuickIdeaCard({ idea, building, onDismiss, onExpandToFullPlan }: QuickIdeaCardProps) {
  const createEvent = useEventStore((s) => s.createEvent)

  // Derive saved state reactively from the store — this ensures that saving
  // from one instance of this card (e.g. in live results) immediately reflects
  // as "Saved" in any other instance of the same idea (e.g. in a resumed session
  // panel), preventing visual confusion and duplicate save attempts.
  const saved = useEventStore((s) =>
    s.events.some(
      (e) => e.name === idea.name && e.buildingId === building.id && e.source === 'brainstorm',
    ),
  )

  const handleSaveAsDraft = () => {
    if (saved) return
    createEvent({
      name: idea.name,
      buildingId: building.id,
      description: idea.description,
      location: idea.suggestedLocation || '',
      category: idea.category || '',
      source: 'brainstorm',
      aiGenerated: true,
    })
  }

  const handleExpandToFullPlan = () => {
    if (onExpandToFullPlan) {
      onExpandToFullPlan(idea)
    }
  }

  return (
    <Card className="group hover:border-primary/30 transition-colors flex flex-col">
      <CardContent className="p-4 flex flex-col gap-3 flex-1">
        {/* Name */}
        <h3 className="text-base font-semibold text-text-primary leading-snug">
          {idea.name}
        </h3>

        {/* Description */}
        <p className="text-sm text-text-secondary leading-relaxed flex-1">
          {idea.description}
        </p>

        {/* Meta */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          {idea.suggestedLocation && (
            <Badge variant="secondary" className="gap-1">
              <MapPin className="h-3 w-3" />
              {idea.suggestedLocation}
            </Badge>
          )}
          {idea.category && (
            <Badge variant="outline">{idea.category}</Badge>
          )}
          <span className="text-text-muted italic">Date & time added after saving</span>
        </div>

        {/* Actions */}
        <div className="pt-1 border-t border-border-default mt-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {saved ? (
                <span className="inline-flex items-center gap-1.5 text-sm text-green-600 font-medium">
                  <Check className="h-4 w-4" />
                  Saved to Events
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-primary text-primary hover:bg-primary/10"
                  onClick={handleSaveAsDraft}
                  title="Save this idea as a draft event — add dates and details later in Events"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Save to Events
                </Button>
              )}
              <Button
                size="sm"
                variant="default"
                className="gap-1.5"
                onClick={handleExpandToFullPlan}
                title="Use this as the starting point for a full AI-generated event plan with dates, budget, and logistics"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Build Full Plan
              </Button>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={onDismiss}
              className="shrink-0 text-text-muted hover:text-danger h-7 w-7 p-0"
              aria-label="Dismiss idea"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
