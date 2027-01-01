import type { PosterTemplate } from '@/lib/data/posterTemplates'

/** Small preview of a poster template for pickers and galleries. */
export function TemplateThumb({
  template,
  brandColor,
}: {
  template: PosterTemplate
  brandColor: string
}) {
  if (template.kind === 'image' && template.imagePath) {
    return (
      <img
        src={template.imagePath}
        alt=""
        loading="lazy"
        className="aspect-[1080/1400] w-full object-cover"
      />
    )
  }

  const style: React.CSSProperties =
    template.brandStyle === 'clean'
      ? { background: '#FBFAF7', borderTop: `6px solid ${brandColor}`, borderBottom: `6px solid ${brandColor}` }
      : template.brandStyle === 'night'
        ? { background: `radial-gradient(circle at 50% 0%, ${brandColor}, #12141F 70%)` }
        : { background: `linear-gradient(135deg, ${brandColor}, color-mix(in srgb, ${brandColor} 70%, black))` }
  const dark = template.brandStyle === 'clean'

  return (
    <div className="flex aspect-[1080/1400] w-full flex-col items-center justify-center gap-1.5" style={style}>
      <span className="h-1.5 w-3/5 rounded-full" style={{ background: dark ? brandColor : '#FFFFFF' }} />
      <span className="h-1 w-2/5 rounded-full" style={{ background: dark ? '#1A1D2E55' : '#FFFFFF99' }} />
      <span className="h-1 w-1/3 rounded-full" style={{ background: dark ? '#1A1D2E55' : '#FFFFFF99' }} />
    </div>
  )
}
