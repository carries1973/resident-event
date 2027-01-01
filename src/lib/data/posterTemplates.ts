/**
 * Poster Template Registry
 *
 * Illustrated templates are PNGs in /public/poster-templates (1080 x 1400).
 * Each one declares the clear `area` of its artwork; the poster engine
 * (src/lib/poster/engine.ts) lays all text out inside that area.
 * Brand templates have no artwork and are drawn from the building's colour.
 */

/** A rectangle in template pixels (1080 x 1400 artboard). */
export interface PosterRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PosterTemplate {
  id: string
  name: string
  category: PosterCategory
  /**
   * 'image' templates are illustrated PNGs in /public/poster-templates.
   * 'brand' templates are drawn in code from the building's brand colour,
   * so they suit any event theme.
   */
  kind: 'image' | 'brand'
  /** Path relative to /public (image templates only) */
  imagePath?: string
  /** Brand background style (brand templates only) */
  brandStyle?: 'bold' | 'clean' | 'night'
  /**
   * The part of the artwork that is clear of illustration, measured on the
   * 1080 x 1400 artboard. All poster text is laid out inside this rectangle
   * and shrinks to fit it, so text never lands on the artwork.
   */
  area: PosterRect
  /**
   * Optional solid card drawn behind the text, for artwork that has no clear
   * space of its own.
   */
  panel?: { color: string; opacity: number; /** Square, shadowless card that blends into matching artwork */ flush?: boolean }
  tags: string[]
  description: string
}

export type PosterCategory =
  | 'movie-night'
  | 'bbq-outdoor'
  | 'wellness'
  | 'game-night'
  | 'community'
  | 'seasonal'
  | 'social'
  | 'food-drink'
  | 'family'

export interface PosterCategoryMeta {
  id: PosterCategory
  label: string
  emoji: string
}

export const POSTER_CATEGORIES: PosterCategoryMeta[] = [
  { id: 'movie-night',  label: 'Movie Night',    emoji: '🎬' },
  { id: 'bbq-outdoor',  label: 'BBQ & Outdoor',  emoji: '🔥' },
  { id: 'wellness',     label: 'Wellness',        emoji: '🧘' },
  { id: 'game-night',   label: 'Game Night',      emoji: '🎮' },
  { id: 'community',    label: 'Community',       emoji: '🏠' },
  { id: 'seasonal',     label: 'Seasonal',        emoji: '🌸' },
  { id: 'social',       label: 'Social',          emoji: '🥂' },
  { id: 'food-drink',   label: 'Food & Drink',    emoji: '🍕' },
  { id: 'family',       label: 'Family',          emoji: '🌿' },
]

/** Illustrated templates, with the clear area of each artwork. */
const IMAGE_TEMPLATES: PosterTemplate[] = [
  {
    id: 'movie-night',
    name: 'Movie Night',
    kind: 'image',
    category: 'movie-night',
    imagePath: '/poster-templates/Movei Night.png',
    area: { x: 90, y: 80, w: 900, h: 740 },
    tags: ['movie', 'cinema', 'movies', 'film', 'screening', 'entertainment', 'evening', 'popcorn'],
    description: 'Perfect for rooftop or lounge film screenings.',
  },
  {
    id: 'bbq',
    name: 'BBQ',
    kind: 'image',
    category: 'bbq-outdoor',
    imagePath: '/poster-templates/BBQ.png',
    // The artwork's cream card is extended downward over the grill illustration,
    // keeping the "BBQ Party" lettering and making room for the event details.
    area: { x: 93, y: 586, w: 893, h: 748 },
    panel: { color: '#F3EAC0', opacity: 1, flush: true },
    tags: ['bbq', 'barbecue', 'barbeque', 'cookout', 'grill', 'outdoor', 'summer', 'patio', 'food'],
    description: 'Summer cookout energy. Ideal for patio, rooftop, or courtyard events.',
  },
  {
    id: 'book-club',
    name: 'Book Club',
    kind: 'image',
    category: 'community',
    imagePath: '/poster-templates/Book Club.png',
    area: { x: 80, y: 250, w: 920, h: 900 },
    tags: ['book', 'book club', 'reading', 'learning', 'discussion', 'community', 'social'],
    description: 'Cozy and inviting. Great for book clubs and discussion groups.',
  },
  {
    id: 'cinco-de-mayo',
    name: 'Cinco de Mayo Party',
    kind: 'image',
    category: 'seasonal',
    imagePath: '/poster-templates/Cinco De Mayo Party.png',
    area: { x: 110, y: 70, w: 860, h: 560 },
    tags: ['cinco de mayo', 'fiesta', 'taco', 'party', 'seasonal', 'celebration', 'cultural'],
    description: 'Festive and vibrant. Perfect for cultural celebrations and themed parties.',
  },
  {
    id: 'coffee-event',
    name: 'Coffee Event',
    kind: 'image',
    category: 'social',
    imagePath: '/poster-templates/Coffee Event.png',
    // A card in the artwork's own beige hides a thin decorative rule that would
    // otherwise run through the text.
    area: { x: 180, y: 290, w: 720, h: 610 },
    panel: { color: '#D6C4B4', opacity: 1, flush: true },
    tags: ['coffee', 'café', 'latte', 'morning', 'social', 'meet and greet', 'neighbours', 'casual'],
    description: 'Warm and welcoming. Great for morning coffee socials and meet-and-greets.',
  },
  {
    id: 'food-truck',
    name: 'Food Truck',
    kind: 'image',
    category: 'food-drink',
    imagePath: '/poster-templates/Food Truck.png',
    area: { x: 90, y: 70, w: 900, h: 660 },
    tags: ['food truck', 'food', 'outdoor', 'vendors', 'community', 'lunch'],
    description: 'Fun and casual. Perfect for food truck pop-ups and outdoor dining events.',
  },
  {
    id: 'game-night',
    name: 'Game Night',
    kind: 'image',
    category: 'game-night',
    imagePath: '/poster-templates/Game Night.png',
    area: { x: 110, y: 260, w: 860, h: 780 },
    tags: ['game', 'games', 'trivia', 'bingo', 'board games', 'social', 'evening', 'fun', 'tournament'],
    description: 'Bold and playful. Perfect for trivia, board game nights, or tournaments.',
  },
  {
    id: 'garden-club',
    name: 'Garden Club',
    kind: 'image',
    category: 'family',
    imagePath: '/poster-templates/Garden Club.png',
    area: { x: 265, y: 70, w: 580, h: 920 },
    tags: ['garden', 'plant', 'plants', 'nature', 'outdoor', 'wellness', 'family', 'spring'],
    description: 'Fresh and natural. Ideal for gardening, plant swaps, and outdoor events.',
  },
  {
    id: 'mothers-day',
    name: "Mother's Day",
    kind: 'image',
    category: 'seasonal',
    imagePath: '/poster-templates/Mothers Day.png',
    area: { x: 180, y: 270, w: 720, h: 900 },
    tags: ["mother's day", 'mothers', 'spring', 'celebration', 'family', 'appreciation'],
    description: "Elegant and heartfelt. Perfect for Mother's Day and appreciation events.",
  },
  {
    id: 'pet-appreciation',
    name: 'Pet Appreciation',
    kind: 'image',
    category: 'community',
    imagePath: '/poster-templates/Pet Appreciation.png',
    area: { x: 100, y: 90, w: 690, h: 640 },
    tags: ['pet', 'pets', 'dog', 'dogs', 'cat', 'cats', 'puppy', 'community', 'fun', 'family', 'social'],
    description: 'Fun and friendly. Great for pet meetups and animal appreciation events.',
  },
  {
    id: 'pizza-party',
    name: 'Pizza Party',
    kind: 'image',
    category: 'food-drink',
    imagePath: '/poster-templates/Pizza Party.png',
    area: { x: 130, y: 90, w: 820, h: 920 },
    tags: ['pizza', 'party', 'food', 'social', 'casual', 'fun', 'neighbours'],
    description: 'Casual and fun. Perfect for resident pizza nights and casual socials.',
  },
  {
    id: 'pool-party',
    name: 'Pool Party',
    kind: 'image',
    category: 'bbq-outdoor',
    imagePath: '/poster-templates/Pool Party.png',
    area: { x: 250, y: 400, w: 580, h: 920 },
    tags: ['pool', 'swim', 'summer', 'outdoor', 'party', 'swimming', 'social', 'hot weather'],
    description: 'Cool and vibrant. Ideal for summer pool parties and outdoor water events.',
  },
]


/** Brand templates: no artwork, drawn from the building's brand colour. */
const BRAND_TEMPLATES: PosterTemplate[] = [
  {
    id: 'brand-bold',
    name: 'Brand Bold',
    kind: 'brand',
    brandStyle: 'bold',
    category: 'community',
    area: { x: 90, y: 90, w: 900, h: 1220 },
    tags: ['any', 'brand', 'bold', 'general', 'announcement'],
    description: 'Your brand colour, edge to edge. Works for any event.',
  },
  {
    id: 'brand-clean',
    name: 'Brand Clean',
    kind: 'brand',
    brandStyle: 'clean',
    category: 'community',
    area: { x: 100, y: 130, w: 880, h: 1140 },
    tags: ['any', 'brand', 'clean', 'minimal', 'general', 'wellness', 'learning'],
    description: 'Light and minimal with brand accents. Easy to read in a lobby.',
  },
  {
    id: 'brand-night',
    name: 'Brand Night',
    kind: 'brand',
    brandStyle: 'night',
    category: 'social',
    area: { x: 90, y: 90, w: 900, h: 1220 },
    tags: ['any', 'brand', 'evening', 'night', 'social', 'holiday', 'winter'],
    description: 'Dark background with a brand glow. Good for evening and seasonal events.',
  },
]

export const POSTER_TEMPLATES: PosterTemplate[] = [...BRAND_TEMPLATES, ...IMAGE_TEMPLATES]

/** Template used when nothing matches the event. */
export const DEFAULT_POSTER_TEMPLATE_ID = 'brand-bold'

const GENERIC_TAGS = new Set([
  'social', 'community', 'fun', 'party', 'food', 'family', 'evening', 'morning', 'outdoor',
  'casual', 'celebration', 'seasonal', 'summer', 'spring', 'learning', 'discussion',
  'entertainment', 'neighbours', 'appreciation', 'wellness', 'lunch', 'cultural', 'nature',
])

/**
 * Pick the template that best matches an event, by counting template tags
 * that appear in the event's name, category, tags and description.
 * Falls back to a brand template when no illustrated template fits.
 */
export function suggestPosterTemplate(event: {
  name: string
  category?: string
  tags?: string[]
  description?: string
}): PosterTemplate {
  const haystack = [event.name, event.category, ...(event.tags ?? []), event.description]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  const name = event.name.toLowerCase()
  let best: PosterTemplate | undefined
  let bestScore = 0
  for (const t of IMAGE_TEMPLATES) {
    let score = 0
    for (const tag of t.tags) {
      if (!haystack.includes(tag)) continue
      // Broad words such as "social" or "party" fit almost any event, so they
      // only nudge the score. A distinctive word in the event name decides it.
      if (GENERIC_TAGS.has(tag)) score += 1
      else score += name.includes(tag) ? 3 : 1
    }
    if (score > bestScore) {
      best = t
      bestScore = score
    }
  }
  // Require a distinctive name match or several weaker matches before choosing artwork
  if (best && bestScore >= 3) return best
  return BRAND_TEMPLATES[0]
}

/** Find a template by ID */
export function getPosterTemplateById(id: string): PosterTemplate | undefined {
  return POSTER_TEMPLATES.find((t) => t.id === id)
}

/** Search templates by name, description, or tags */
export function searchPosterTemplates(query: string): PosterTemplate[] {
  const q = query.toLowerCase().trim()
  if (!q) return POSTER_TEMPLATES
  return POSTER_TEMPLATES.filter(
    (t) =>
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.includes(q)),
  )
}
