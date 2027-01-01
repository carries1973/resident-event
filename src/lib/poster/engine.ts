/**
 * Poster Engine
 *
 * One canvas renderer for every poster the app produces.
 *
 *  - Text is laid out inside the template's clear `area` and shrinks to fit,
 *    so it never overlaps the artwork or itself.
 *  - Text colour is chosen from the artwork actually under the text; a solid
 *    card is added when the artwork is too busy to read on.
 *  - The QR code is a real, scannable code for the event's RSVP link.
 *  - Every format (poster, square, story, email header, lobby screen) is laid
 *    out for its own shape rather than cropped from the portrait poster.
 *  - Print output is rendered at 300 dpi for a letter page.
 */

import QRCode from 'qrcode'
import { jsPDF } from 'jspdf'
import type { PosterRect, PosterTemplate } from '@/lib/data/posterTemplates'

// ── Formats ───────────────────────────────────────────────────────

/** Artboard the illustrated templates are drawn on. */
const ART_W = 1080
const ART_H = 1400

export type PosterFormatKey = 'poster' | 'square' | 'story' | 'email' | 'screen'

export interface PosterFormat {
  key: PosterFormatKey
  label: string
  hint: string
  w: number
  h: number
}

export const POSTER_FORMATS: Record<PosterFormatKey, PosterFormat> = {
  poster: { key: 'poster', label: 'Poster', hint: 'Lobby, elevator, Instagram portrait', w: 1080, h: 1400 },
  square: { key: 'square', label: 'Square', hint: 'Instagram and Facebook feed', w: 1080, h: 1080 },
  story: { key: 'story', label: 'Story', hint: 'Instagram and Facebook stories', w: 1080, h: 1920 },
  email: { key: 'email', label: 'Email header', hint: 'Top of an email', w: 1200, h: 400 },
  screen: { key: 'screen', label: 'Lobby screen', hint: 'Landscape TV or digital display', w: 1920, h: 1080 },
}

/** Pixel ratio that makes the portrait poster 300 dpi across a letter page. */
const PRINT_PIXEL_RATIO = 2.4

// ── Content ───────────────────────────────────────────────────────

export interface PosterContent {
  /** Event name: the hero text */
  name: string
  /** Short line above the name (optional) */
  headline?: string
  dateTime?: string
  location?: string
  /** One or two sentences of supporting detail (optional) */
  details?: string
  /** Call to action, e.g. "Reserve Your Spot" */
  cta?: string
  buildingName?: string
  /** Building brand colour (hex) */
  brandColor: string
  /** Building logo as a data URL (optional) */
  logoDataUrl?: string
  /** Link encoded in the QR code. No QR is drawn when this is empty. */
  qrUrl?: string
}

export interface RenderPosterOptions {
  template: PosterTemplate
  content: PosterContent
  format?: PosterFormatKey
  /** Output pixels per layout unit. 1 = screen size, 2.4 = 300 dpi print. */
  pixelRatio?: number
}

// ── Colour helpers ────────────────────────────────────────────────

type RGB = [number, number, number]

const INK: RGB = [26, 29, 46]
const WHITE: RGB = [255, 255, 255]

function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return [143, 29, 35]
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function css([r, g, b]: RGB, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`
    : `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha})`
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio between two colours, 1 to 21. */
function contrast(a: RGB, b: RGB): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** Black or white, whichever reads better on the given background. */
function readableOn(bg: RGB): RGB {
  return contrast(INK, bg) >= contrast(WHITE, bg) ? INK : WHITE
}

// ── Asset loading ─────────────────────────────────────────────────

const imageCache = new Map<string, Promise<HTMLImageElement>>()

function loadImage(src: string): Promise<HTMLImageElement> {
  let cached = imageCache.get(src)
  if (!cached) {
    cached = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error(`Could not load image: ${src}`))
      img.src = src
    })
    // Do not keep failed loads in the cache
    cached.catch(() => imageCache.delete(src))
    imageCache.set(src, cached)
  }
  return cached
}

const FONT_FAMILY = '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'

/** Canvas text silently falls back to a system font unless the web font is loaded first. */
async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    await Promise.all(
      ['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 32px "DM Sans"`)),
    )
  } catch {
    // Fall back to the system font
  }
}

async function makeQrCanvas(url: string, sizePx: number): Promise<HTMLCanvasElement | null> {
  try {
    const canvas = document.createElement('canvas')
    await QRCode.toCanvas(canvas, url, {
      width: Math.max(120, Math.round(sizePx)),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
    return canvas
  } catch {
    return null
  }
}

// ── Geometry ──────────────────────────────────────────────────────

interface Placement {
  /** Scale from artboard units to format units (image templates) */
  k: number
  ox: number
  oy: number
  /** Where text may go, in format units */
  area: PosterRect
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi)
}

/**
 * Work out how the artwork covers the format and where the clear area lands.
 * The artwork is scaled to cover the format and positioned so the template's
 * clear area stays in view; the area is then clipped to the format's margins.
 */
function placeTemplate(template: PosterTemplate, fmt: PosterFormat): Placement {
  const margin = Math.round(Math.min(fmt.w, fmt.h) * 0.05)
  // Stories lose the top and bottom to the app's own interface
  const marginTop = fmt.key === 'story' ? 230 : margin
  const marginBottom = fmt.key === 'story' ? 270 : margin

  if (template.kind === 'brand') {
    const inset = fmt.key === 'email' ? 24 : Math.round(Math.min(fmt.w, fmt.h) * 0.085)
    const top = fmt.key === 'story' ? marginTop : inset
    const bottom = fmt.key === 'story' ? marginBottom : inset
    return {
      k: 1,
      ox: 0,
      oy: 0,
      area: { x: inset, y: top, w: fmt.w - inset * 2, h: fmt.h - top - bottom },
    }
  }

  const a = template.area
  const k = Math.max(fmt.w / ART_W, fmt.h / ART_H)
  const ox = clamp(fmt.w / 2 - (a.x + a.w / 2) * k, fmt.w - ART_W * k, 0)
  const oy = clamp(fmt.h / 2 - (a.y + a.h / 2) * k, fmt.h - ART_H * k, 0)

  const x0 = Math.max(a.x * k + ox, margin)
  const y0 = Math.max(a.y * k + oy, marginTop)
  const x1 = Math.min((a.x + a.w) * k + ox, fmt.w - margin)
  const y1 = Math.min((a.y + a.h) * k + oy, fmt.h - marginBottom)

  return { k, ox, oy, area: { x: x0, y: y0, w: Math.max(x1 - x0, 100), h: Math.max(y1 - y0, 100) } }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

// ── Backgrounds ───────────────────────────────────────────────────

function drawBrandBackground(
  ctx: CanvasRenderingContext2D,
  fmt: PosterFormat,
  style: NonNullable<PosterTemplate['brandStyle']>,
  brand: RGB,
): void {
  const { w, h } = fmt
  const unit = Math.min(w, h)

  if (style === 'bold') {
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, css(mix(brand, WHITE, 0.08)))
    grad.addColorStop(1, css(mix(brand, [0, 0, 0], 0.28)))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    // Soft circles in the corners, clear of the text area
    const tint = readableOn(brand)
    ctx.fillStyle = css(tint, 0.06)
    ctx.beginPath()
    ctx.arc(w * 0.96, h * 0.02, unit * 0.34, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(w * 0.02, h * 0.99, unit * 0.42, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  if (style === 'clean') {
    ctx.fillStyle = '#FBFAF7'
    ctx.fillRect(0, 0, w, h)
    const band = Math.max(14, unit * 0.028)
    ctx.fillStyle = css(brand)
    ctx.fillRect(0, 0, w, band)
    ctx.fillRect(0, h - band, w, band)
    ctx.strokeStyle = css(brand, 0.22)
    ctx.lineWidth = Math.max(2, unit * 0.003)
    const inset = unit * 0.045
    roundRectPath(ctx, inset, inset + band, w - inset * 2, h - inset * 2 - band * 2, unit * 0.03)
    ctx.stroke()
    return
  }

  // night
  ctx.fillStyle = '#12141F'
  ctx.fillRect(0, 0, w, h)
  const glow = ctx.createRadialGradient(w / 2, h * 0.1, 0, w / 2, h * 0.1, Math.max(w, h) * 0.85)
  glow.addColorStop(0, css(mix(brand, WHITE, 0.15), 0.55))
  glow.addColorStop(0.55, css(brand, 0.12))
  glow.addColorStop(1, css(brand, 0))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = css(brand)
  ctx.fillRect(0, h - Math.max(12, unit * 0.022), w, Math.max(12, unit * 0.022))
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  fmt: PosterFormat,
  template: PosterTemplate,
  place: Placement,
  art: HTMLImageElement | null,
  brand: RGB,
): void {
  if (template.kind === 'brand') {
    drawBrandBackground(ctx, fmt, template.brandStyle ?? 'bold', brand)
    return
  }
  if (art) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(art, place.ox, place.oy, ART_W * place.k, ART_H * place.k)
  } else {
    // Artwork missing: fall back to a plain brand background rather than failing
    drawBrandBackground(ctx, fmt, 'bold', brand)
  }
}

/** Average colour and busyness of the artwork under the text area. */
function sampleArea(
  fmt: PosterFormat,
  template: PosterTemplate,
  place: Placement,
  art: HTMLImageElement | null,
  brand: RGB,
): { mean: RGB; busy: boolean } {
  const s = 0.1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(fmt.w * s))
  canvas.height = Math.max(1, Math.round(fmt.h * s))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { mean: brand, busy: false }
  ctx.scale(s, s)
  drawBackground(ctx, fmt, template, place, art, brand)

  const ax = clamp(Math.floor(place.area.x * s), 0, canvas.width - 1)
  const ay = clamp(Math.floor(place.area.y * s), 0, canvas.height - 1)
  const aw = clamp(Math.floor(place.area.w * s), 1, canvas.width - ax)
  const ah = clamp(Math.floor(place.area.h * s), 1, canvas.height - ay)

  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(ax, ay, aw, ah).data
  } catch {
    return { mean: brand, busy: false }
  }

  const n = data.length / 4
  let r = 0
  let g = 0
  let b = 0
  let sumL = 0
  let sumL2 = 0
  for (let i = 0; i < data.length; i += 4) {
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    sumL += l
    sumL2 += l * l
  }
  const meanL = sumL / n
  const std = Math.sqrt(Math.max(sumL2 / n - meanL * meanL, 0))
  return { mean: [r / n, g / n, b / n], busy: std > 0.2 }
}

// ── Text ──────────────────────────────────────────────────────────

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number): void {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`
}

/** Break one over-long word so it can never overflow the line. */
function breakWord(ctx: CanvasRenderingContext2D, word: string, maxW: number): string[] {
  const parts: string[] = []
  let current = ''
  for (const ch of Array.from(word)) {
    if (current && ctx.measureText(current + ch).width > maxW) {
      parts.push(current)
      current = ch
    } else {
      current += ch
    }
  }
  if (current) parts.push(current)
  return parts
}

/** Word-wrap using the font currently set on the context. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split(/\n+/)) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    let current = ''
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (ctx.measureText(candidate).width <= maxW) {
        current = candidate
        continue
      }
      if (current) lines.push(current)
      if (ctx.measureText(word).width <= maxW) {
        current = word
      } else {
        const pieces = breakWord(ctx, word, maxW)
        current = pieces.pop() ?? ''
        lines.push(...pieces)
      }
    }
    if (current) lines.push(current)
  }
  return lines
}

/** Limit to maxLines, ending the last line with an ellipsis when text is cut. */
function clampLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  maxLines: number,
  maxW: number,
): string[] {
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) {
    last = last.slice(0, -1).trimEnd()
  }
  kept[maxLines - 1] = `${last}…`
  return kept
}

// ── Layout blocks ─────────────────────────────────────────────────

interface Block {
  h: number
  /** Space above this block (ignored for the first block) */
  gap: number
  draw: (ctx: CanvasRenderingContext2D, cx: number, top: number) => void
}

interface Palette {
  /** Background the text sits on */
  bg: RGB
  text: RGB
  /** Event name colour */
  accent: RGB
  brand: RGB
}

function textBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: {
    weight: number
    size: number
    minSize?: number
    maxLines: number
    width: number
    color: string
    lineHeight?: number
    gap: number
    letterSpacing?: number
    uppercase?: boolean
  },
): Block | null {
  const content = (opts.uppercase ? text.toUpperCase() : text).trim()
  if (!content) return null

  // Shrink the font until the text fits the allowed number of lines
  let size = opts.size
  const minSize = opts.minSize ?? opts.size
  setFont(ctx, opts.weight, size)
  let lines = wrapLines(ctx, content, opts.width)
  while (lines.length > opts.maxLines && size > minSize) {
    size = Math.max(minSize, size * 0.93)
    setFont(ctx, opts.weight, size)
    lines = wrapLines(ctx, content, opts.width)
  }
  lines = clampLines(ctx, lines, opts.maxLines, opts.width)

  const lineH = size * (opts.lineHeight ?? 1.22)
  const spacing = opts.letterSpacing ?? 0

  return {
    h: lineH * lines.length,
    gap: opts.gap,
    draw(c, cx, top) {
      c.save()
      setFont(c, opts.weight, size)
      c.fillStyle = opts.color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      if (spacing && 'letterSpacing' in c) {
        ;(c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${spacing}px`
      }
      lines.forEach((line, i) => {
        c.fillText(line, cx, top + lineH * i + lineH / 2)
      })
      c.restore()
    },
  }
}

function logoBlock(logo: HTMLImageElement, maxW: number, maxH: number, gap: number): Block {
  const scale = Math.min(maxW / logo.naturalWidth, maxH / logo.naturalHeight)
  const w = logo.naturalWidth * scale
  const h = logo.naturalHeight * scale
  return {
    h,
    gap,
    draw(c, cx, top) {
      c.imageSmoothingQuality = 'high'
      c.drawImage(logo, cx - w / 2, top, w, h)
    },
  }
}

function pillBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  s: number,
  width: number,
  pal: Palette,
  gap: number,
): Block | null {
  const label = text.trim()
  if (!label) return null

  // Use the brand colour unless it disappears against the background
  const fill = contrast(pal.brand, pal.bg) >= 1.6 ? pal.brand : pal.text
  const ink = readableOn(fill)

  let size = 44 * s
  const padX = 52 * s
  setFont(ctx, 700, size)
  while (ctx.measureText(label).width > width - padX * 2 && size > 22 * s) {
    size *= 0.94
    setFont(ctx, 700, size)
  }
  const textW = Math.min(ctx.measureText(label).width, width - padX * 2)
  const w = textW + padX * 2
  const h = size * 2.05

  return {
    h,
    gap,
    draw(c, cx, top) {
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.18)'
      c.shadowBlur = 14 * s
      c.shadowOffsetY = 4 * s
      roundRectPath(c, cx - w / 2, top, w, h, h / 2)
      c.fillStyle = css(fill)
      c.fill()
      c.restore()
      c.save()
      setFont(c, 700, size)
      c.fillStyle = css(ink)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label, cx, top + h / 2 + size * 0.04, w - padX * 2)
      c.restore()
    },
  }
}

/** White card holding the QR code, the call to action and a scan prompt. */
function rsvpCardBlock(
  ctx: CanvasRenderingContext2D,
  qr: HTMLCanvasElement,
  cta: string,
  s: number,
  width: number,
  pal: Palette,
  gap: number,
): Block {
  const pad = 20 * s
  const qrSize = 176 * s
  const cardH = qrSize + pad * 2
  const cardW = Math.min(width, 640 * s)
  const textW = cardW - qrSize - pad * 3

  const headingInk = contrast(pal.brand, WHITE) >= 3 ? pal.brand : INK
  let size = 40 * s
  setFont(ctx, 700, size)
  let lines = wrapLines(ctx, cta.trim() || 'RSVP', textW)
  while (lines.length > 2 && size > 24 * s) {
    size *= 0.93
    setFont(ctx, 700, size)
    lines = wrapLines(ctx, cta.trim() || 'RSVP', textW)
  }
  lines = clampLines(ctx, lines, 2, textW)
  const lineH = size * 1.18
  const promptSize = 24 * s
  const textBlockH = lineH * lines.length + promptSize * 1.6

  return {
    h: cardH,
    gap,
    draw(c, cx, top) {
      const x = cx - cardW / 2
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.20)'
      c.shadowBlur = 18 * s
      c.shadowOffsetY = 5 * s
      roundRectPath(c, x, top, cardW, cardH, 22 * s)
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()

      c.imageSmoothingEnabled = false
      c.drawImage(qr, x + pad, top + pad, qrSize, qrSize)
      c.imageSmoothingEnabled = true

      const tx = x + pad * 2 + qrSize
      let ty = top + (cardH - textBlockH) / 2
      c.save()
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      setFont(c, 700, size)
      c.fillStyle = css(headingInk)
      for (const line of lines) {
        c.fillText(line, tx, ty + lineH / 2)
        ty += lineH
      }
      setFont(c, 500, promptSize)
      c.fillStyle = css(INK, 0.72)
      c.fillText('Scan with your phone camera', tx, ty + promptSize * 0.9, textW)
      c.restore()
    },
  }
}

function buildBlocks(
  ctx: CanvasRenderingContext2D,
  fmt: PosterFormat,
  content: PosterContent,
  pal: Palette,
  width: number,
  s: number,
  logo: HTMLImageElement | null,
  qr: HTMLCanvasElement | null,
): Block[] {
  const blocks: (Block | null)[] = []
  const text = css(pal.text)
  const soft = css(pal.text, 0.86)
  const compact = fmt.key === 'email'
  const cta = content.cta?.trim() || 'Join Us'

  if (compact) {
    // Email header: name, one line of details, and the call to action
    blocks.push(
      textBlock(ctx, content.name, {
        weight: 700, size: 60 * s, minSize: 34 * s, maxLines: 2, width, color: css(pal.accent), lineHeight: 1.12, gap: 0,
      }),
      textBlock(ctx, [content.dateTime, content.location].filter(Boolean).join('  ·  '), {
        weight: 600, size: 26 * s, minSize: 20 * s, maxLines: 1, width, color: soft, gap: 14 * s,
      }),
      pillBlock(ctx, cta, s * 0.66, width, pal, 20 * s),
    )
    return blocks.filter((b): b is Block => b !== null)
  }

  if (logo) blocks.push(logoBlock(logo, Math.min(width * 0.5, 300 * s), 104 * s, 0))

  if (content.headline) {
    blocks.push(
      textBlock(ctx, content.headline, {
        weight: 700, size: 27 * s, minSize: 21 * s, maxLines: 2, width, color: soft, gap: 30 * s, letterSpacing: 2.5 * s, uppercase: true, lineHeight: 1.3,
      }),
    )
  }

  blocks.push(
    textBlock(ctx, content.name, {
      weight: 700, size: 92 * s, minSize: 48 * s, maxLines: 3, width, color: css(pal.accent), lineHeight: 1.08, gap: content.headline ? 14 * s : 30 * s,
    }),
    textBlock(ctx, content.dateTime ?? '', {
      weight: 700, size: 42 * s, minSize: 28 * s, maxLines: 2, width, color: text, gap: 34 * s,
    }),
    textBlock(ctx, content.location ?? '', {
      weight: 500, size: 35 * s, minSize: 26 * s, maxLines: 2, width, color: soft, gap: 10 * s,
    }),
  )

  // The square feed format is too short for a paragraph of detail
  if (content.details && fmt.key !== 'square') {
    blocks.push(
      textBlock(ctx, content.details, {
        weight: 400, size: 29 * s, maxLines: 4, width: Math.min(width, 760 * s), color: soft, lineHeight: 1.36, gap: 28 * s,
      }),
    )
  }

  blocks.push(
    qr ? rsvpCardBlock(ctx, qr, cta, s, width, pal, 38 * s) : pillBlock(ctx, cta, s, width, pal, 38 * s),
  )

  if (content.buildingName) {
    blocks.push(
      textBlock(ctx, content.buildingName, {
        weight: 600, size: 25 * s, maxLines: 1, width, color: soft, gap: 26 * s, letterSpacing: 1.5 * s, uppercase: true,
      }),
    )
  }

  return blocks.filter((b): b is Block => b !== null)
}

function totalHeight(blocks: Block[]): number {
  return blocks.reduce((sum, b, i) => sum + b.h + (i === 0 ? 0 : b.gap), 0)
}

// ── Render ────────────────────────────────────────────────────────

/**
 * Render one poster to a canvas.
 * Layout is done in format units; `pixelRatio` only changes output resolution.
 */
export async function renderPoster(opts: RenderPosterOptions): Promise<HTMLCanvasElement> {
  const fmt = POSTER_FORMATS[opts.format ?? 'poster']
  const pixelRatio = opts.pixelRatio ?? 1
  const { template, content } = opts
  const brand = hexToRgb(content.brandColor)

  const wantsQr = !!content.qrUrl && fmt.key !== 'email'
  const [, art, logo, qr] = await Promise.all([
    ensureFonts(),
    template.kind === 'image' && template.imagePath
      ? loadImage(template.imagePath).catch(() => null)
      : Promise.resolve(null),
    content.logoDataUrl && fmt.key !== 'email'
      ? loadImage(content.logoDataUrl).catch(() => null)
      : Promise.resolve(null),
    wantsQr ? makeQrCanvas(content.qrUrl!, 176 * 1.3 * pixelRatio) : Promise.resolve(null),
  ])

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(fmt.w * pixelRatio)
  canvas.height = Math.round(fmt.h * pixelRatio)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not create a drawing surface for the poster.')
  ctx.scale(pixelRatio, pixelRatio)

  const place = placeTemplate(template, fmt)
  drawBackground(ctx, fmt, template, place, art, brand)

  // Decide what the text sits on, and add a card if the artwork is too busy
  const sample = sampleArea(fmt, template, place, art, brand)
  const area = place.area
  let bg = sample.mean
  const panel = template.panel
    ? { color: hexToRgb(template.panel.color), opacity: template.panel.opacity, flush: !!template.panel.flush }
    : sample.busy
      ? { color: luminance(sample.mean) > 0.4 ? mix(sample.mean, WHITE, 0.75) : mix(sample.mean, [0, 0, 0], 0.6), opacity: 0.93, flush: false }
      : null

  let inner: PosterRect = area
  if (panel) {
    const pad = Math.min(36, area.w * 0.05)
    ctx.save()
    if (!panel.flush) {
      ctx.shadowColor = 'rgba(0,0,0,0.16)'
      ctx.shadowBlur = 24
      ctx.shadowOffsetY = 6
    }
    roundRectPath(ctx, area.x, area.y, area.w, area.h, panel.flush ? 0 : 28)
    ctx.fillStyle = css(panel.color, panel.opacity)
    ctx.fill()
    ctx.restore()
    bg = mix(sample.mean, panel.color, panel.opacity)
    inner = { x: area.x + pad, y: area.y + pad, w: area.w - pad * 2, h: area.h - pad * 2 }
  }

  const text = readableOn(bg)
  // Use the brand colour for the event name when it is readable on this background
  const accent = contrast(brand, bg) >= 4.5 ? brand : text
  const pal: Palette = { bg, text, accent, brand }

  // Start at a size suited to the width, then shrink until everything fits
  let s = clamp(inner.w / 800, 0.5, fmt.key === 'screen' ? 1.5 : 1.25)
  let blocks = buildBlocks(ctx, fmt, content, pal, inner.w, s, logo, qr)
  let guard = 0
  while (totalHeight(blocks) > inner.h && s > 0.3 && guard < 60) {
    s *= 0.95
    blocks = buildBlocks(ctx, fmt, content, pal, inner.w, s, logo, qr)
    guard++
  }

  const cx = inner.x + inner.w / 2
  let y = inner.y + Math.max(0, (inner.h - totalHeight(blocks)) / 2)
  blocks.forEach((block, i) => {
    if (i > 0) y += block.gap
    block.draw(ctx, cx, y)
    y += block.h
  })

  return canvas
}

// ── Export helpers ────────────────────────────────────────────────

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not export the poster image.'))),
      type,
      quality,
    )
  })
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function posterFileStem(eventName: string): string {
  const stem = eventName.replace(/[^a-zA-Z0-9\s-]/g, '').trim().replace(/\s+/g, '-')
  return stem || 'Event'
}

/** Download a PNG of one format at twice screen resolution. */
export async function downloadPosterPng(
  opts: Omit<RenderPosterOptions, 'pixelRatio'>,
  eventName: string,
): Promise<void> {
  const fmt = POSTER_FORMATS[opts.format ?? 'poster']
  const canvas = await renderPoster({ ...opts, pixelRatio: 2 })
  const blob = await canvasToBlob(canvas, 'image/png')
  saveBlob(blob, `${posterFileStem(eventName)}-${fmt.label.replace(/\s+/g, '-')}-${canvas.width}x${canvas.height}.png`)
}

/** Download a letter-size PDF with the poster rendered at 300 dpi. */
export async function downloadPosterPdf(
  opts: Omit<RenderPosterOptions, 'pixelRatio' | 'format'>,
  eventName: string,
): Promise<void> {
  const canvas = await renderPoster({ ...opts, format: 'poster', pixelRatio: PRINT_PIXEL_RATIO })
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'in', format: 'letter' })
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  // Office printers cannot print to the edge of the page
  const margin = 0.25
  const scale = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height)
  const w = canvas.width * scale
  const h = canvas.height * scale
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.93), 'JPEG', (pageW - w) / 2, (pageH - h) / 2, w, h)
  pdf.save(`${posterFileStem(eventName)}-Poster-Letter.pdf`)
}
