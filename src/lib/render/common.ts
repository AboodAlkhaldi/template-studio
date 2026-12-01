import type { Img, PhotoState, RC } from './types'
import { drawStack, runsWidth, type Line, type Run } from './text'

export const C = {
  salmon: '#E79A94',
  red: '#C70204',
  forest: '#0C2118',
  white: '#FFFFFF',
  meta: '#D4DDD8',
  sep: '#6E8C7D',
  placeholder: '#8A8A86',
  textShadow: 'rgba(0,0,0,0.65)',
}

/** Story layouts keep clear of Instagram's own buttons at the top and bottom. */
export function frame(rc: RC) {
  return {
    top: rc.story ? 200 : 52, // header top
    pad: rc.story ? 200 : 0, // extra bottom inset
    dy: rc.story ? 370 : 0, // how far bottom-anchored shapes move down in a story
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Where the photo lands so it always covers the frame. Also returns the clamped offsets. */
export function coverRect(iw: number, ih: number, W: number, H: number, zoom: number, ox: number, oy: number) {
  const s = Math.max(W / iw, H / ih) * Math.max(1, zoom)
  const dw = iw * s
  const dh = ih * s
  const mx = (dw - W) / 2
  const my = (dh - H) / 2
  const cx = clamp(ox, -mx, mx)
  const cy = clamp(oy, -my, my)
  return { dx: (W - dw) / 2 + cx, dy: (H - dh) / 2 + cy, dw, dh, ox: cx, oy: cy }
}

function toGrey(src: HTMLCanvasElement) {
  const g = src.getContext('2d')!
  const d = g.getImageData(0, 0, src.width, src.height)
  const p = d.data
  for (let i = 0; i < p.length; i += 4) {
    const y = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
    p[i] = p[i + 1] = p[i + 2] = y
  }
  g.putImageData(d, 0, 0)
}

export function greyCopy(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  toGrey(c)
  return c
}

function placeholder(rc: RC, label: string) {
  const { ctx, W, H } = rc
  ctx.fillStyle = C.placeholder
  ctx.fillRect(0, 0, W, H)
  const cy = rc.story ? H * 0.36 : H * 0.34
  ctx.save()
  ctx.strokeStyle = '#2E2E2C'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  ctx.strokeRect(W / 2 - 54, cy - 70, 108, 80)
  ctx.beginPath()
  ctx.arc(W / 2 - 18, cy - 42, 10, 0, Math.PI * 2)
  ctx.moveTo(W / 2 + 54, cy - 2)
  ctx.lineTo(W / 2 + 14, cy - 40)
  ctx.lineTo(W / 2 - 40, cy + 10)
  ctx.stroke()
  ctx.restore()
  drawStack(rc, [{ runs: [{ text: label, font: 'sans', size: 28, weight: 500, color: '#2E2E2C' }] }], {
    x: W / 2,
    align: 'center',
    maxWidth: W - 160,
    top: cy + 34,
  })
}

/** Full-frame photo with the user's zoom and position. */
export function drawPhoto(rc: RC, photo: PhotoState, opts: { grey?: boolean; label: string }) {
  const { ctx, W, H } = rc
  if (!photo.img) return placeholder(rc, opts.label)
  const r = coverRect(photo.img.naturalWidth, photo.img.naturalHeight, W, H, photo.zoom, photo.ox, photo.oy)
  if (!opts.grey) {
    ctx.drawImage(photo.img, r.dx, r.dy, r.dw, r.dh)
    return
  }
  const off = document.createElement('canvas')
  off.width = W
  off.height = H
  off.getContext('2d')!.drawImage(photo.img, r.dx, r.dy, r.dw, r.dh)
  toGrey(off)
  ctx.drawImage(off, 0, 0)
}

/** Draws a photo inside a rounded box, cropped to cover it with the face area (top) kept. */
/** Where a photo lands inside a box: covers it, scaled by `zoom`, positioned by fx/fy (0..1, like object-position). */
export function boxCrop(iw: number, ih: number, w: number, h: number, crop: { zoom: number; fx: number; fy: number }) {
  const s = Math.max(w / iw, h / ih) * Math.max(1, crop.zoom)
  const dw = iw * s
  const dh = ih * s
  const fx = Math.min(1, Math.max(0, crop.fx))
  const fy = Math.min(1, Math.max(0, crop.fy))
  return { dx: (w - dw) * fx, dy: (h - dh) * fy, dw, dh }
}

export function drawPhotoBox(
  rc: RC,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  crop: { zoom: number; fx: number; fy: number } = { zoom: 1, fx: 0.5, fy: 0.2 },
) {
  const { ctx } = rc
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.clip()
  if (img) {
    const r = boxCrop(img.naturalWidth, img.naturalHeight, w, h, crop)
    ctx.drawImage(img, x + r.dx, y + r.dy, r.dw, r.dh)
  } else {
    ctx.fillStyle = C.placeholder
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = '#2E2E2C'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(x + w / 2, y + h * 0.4, h * 0.16, 0, Math.PI * 2)
    ctx.moveTo(x + w * 0.25, y + h * 0.92)
    ctx.quadraticCurveTo(x + w / 2, y + h * 0.5, x + w * 0.75, y + h * 0.92)
    ctx.stroke()
  }
  ctx.restore()
}

const shadowCache = new Map<string, HTMLCanvasElement>()

/** The soft shadow: texture (or solid colour) cut out by the shape's mask. */
export function drawShadow(rc: RC, shape: string, opts: { grey?: boolean; solid?: string } = {}) {
  const key = `${shape}-${rc.size}-${rc.style}-${opts.grey ? 'g' : 'c'}`
  let off = shadowCache.get(key)
  if (!off) {
    off = document.createElement('canvas')
    off.width = rc.W
    off.height = rc.H
    const g = off.getContext('2d')!
    if (rc.style === 'textured') {
      g.drawImage(opts.grey ? rc.assets.grey : rc.assets.green, 0, 0)
    } else {
      g.fillStyle = opts.solid ?? C.forest
      g.fillRect(0, 0, rc.W, rc.H)
    }
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(rc.assets.masks[`${shape}-${rc.size}`], 0, 0, rc.W, rc.H)
    shadowCache.set(key, off)
  }
  rc.ctx.drawImage(off, 0, 0)
}

/** The two thin arcs (salmon + red). Paths are in 1080×1350 post coordinates. */
export function drawArcs(rc: RC, paths: [string, string], t: { dx?: number; dy?: number; sy?: number } = {}, colors: [string, string] = [C.salmon, C.red]) {
  const { ctx } = rc
  ctx.save()
  ctx.translate(t.dx ?? 0, t.dy ?? 0)
  ctx.scale(1, t.sy ?? 1)
  paths.forEach((p, i) => {
    ctx.fillStyle = colors[i]
    ctx.fill(new Path2D(p))
  })
  ctx.restore()
}

export const LOGO_H = 120

/** Average brightness (0–255) of what is already drawn inside a box. */
function brightness(rc: RC, x: number, y: number, w: number, h: number): number {
  try {
    const d = rc.ctx.getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data
    let sum = 0
    let n = 0
    for (let i = 0; i < d.length; i += 16) {
      sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      n++
    }
    return n ? sum / n : 0
  } catch {
    return 0 // can't read the pixels → treat as dark
  }
}

/**
 * The transparent logo straight on the photo, no background effect. Two versions:
 *  - for light backgrounds: original colours (black crescent and outlines)
 *  - for dark backgrounds: black/grey parts turned light
 * In 'auto' mode the version is chosen from the brightness of the photo under the logo.
 * `x` is the left edge (align 'left') or the centre (align 'center'); `y` is the top.
 */
export function drawLogo(rc: RC, x: number, y: number, height: number, opts: { grey?: boolean; align?: 'left' | 'center' } = {}) {
  const { ctx, assets } = rc
  const ref = assets.logoOnDark
  const w = (ref.width * height) / ref.height
  const dx = opts.align === 'center' ? x - w / 2 : x
  const forLight = rc.logoMode === 'light' || (rc.logoMode === 'auto' && brightness(rc, dx, y, w, height) > 150)
  const logo = forLight ? (opts.grey ? assets.logoOnLightGrey : assets.logoOnLight) : opts.grey ? assets.logoOnDarkGrey : assets.logoOnDark
  ctx.save()
  if (!forLight) {
    // a tight edge shadow only, so the light parts keep a crisp outline on mid-tone photos
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 6
    ctx.shadowOffsetY = 1
  }
  ctx.drawImage(logo, dx, y, w, height)
  ctx.restore()
}

/** Logo top-left and the category tag top-right, on one centre line. */
/**
 * Category tag top-right, and the logo. By default the logo sits top-left on the same centre line;
 * templates can move it (`logo: {x, y, h, align}`) or draw it themselves (`logo: false`).
 */
export function drawHeader(
  rc: RC,
  tag: { ar: string; tr: string; bg: string; fg: string },
  opts: { grey?: boolean; logo?: false | { x: number; y: number; h: number; align?: 'left' | 'center' } } = {},
) {
  const { ctx, W } = rc
  const { top } = frame(rc)
  const mid = top + LOGO_H / 2
  if (opts.logo !== false) {
    const l = opts.logo ?? { x: 56, y: top, h: LOGO_H, align: 'left' as const }
    drawLogo(rc, l.x, l.y, l.h, { grey: opts.grey, align: l.align })
  }

  const runs: Run[] = []
  const ts = 26 // tag text — readable on a phone
  if (tag.ar.trim()) runs.push({ text: tag.ar.trim(), font: 'sans', size: ts, weight: 700, color: tag.fg })
  if (tag.ar.trim() && tag.tr.trim()) runs.push({ text: ' · ', font: 'sans', size: ts, weight: 600, color: tag.fg })
  if (tag.tr.trim()) runs.push({ text: tag.tr.trim().toLocaleUpperCase('tr-TR'), font: 'sans', size: ts, weight: 600, color: tag.fg, spacing: 2 })
  if (!runs.length) return

  const h = 58
  const w = Math.min(runsWidth(rc, runs) + 52, W * 0.6)
  const x = W - 56 - w
  ctx.fillStyle = tag.bg
  ctx.beginPath()
  ctx.roundRect(x, mid - h / 2, w, h, h / 2)
  ctx.fill()
  drawStack(rc, [{ runs }], { x: x + w / 2, align: 'center', maxWidth: w - 40, middle: mid })
}

/** "date | FÖDERN · CITY  @handle" line. */
export function metaLine(rc: RC, first: string | null, color = C.meta, size = 22): Line {
  const brand = `FÖDERN · ${rc.settings.city.toLocaleUpperCase('tr-TR')}`
  const runs: Run[] = []
  if (first) {
    runs.push({ text: first, font: 'sans', size, color })
    runs.push({ text: '   |   ', font: 'sans', size, color: C.sep })
  }
  runs.push({ text: brand, font: 'sans', size, weight: 600, color, spacing: 3 })
  if (rc.settings.handle.trim()) {
    runs.push({ text: `   @${rc.settings.handle.trim().replace(/^@/, '')}`, font: 'sans', size, weight: 500, color })
  }
  return { runs, gap: 8 }
}
