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
export function drawPhotoBox(rc: RC, img: HTMLImageElement | null, x: number, y: number, w: number, h: number, radius: number) {
  const { ctx } = rc
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.clip()
  if (img) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * s
    const dh = img.naturalHeight * s
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) * 0.2, dw, dh)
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
export function drawArcs(rc: RC, paths: [string, string], t: { dy?: number; sy?: number } = {}, colors: [string, string] = [C.salmon, C.red]) {
  const { ctx } = rc
  ctx.save()
  ctx.translate(0, t.dy ?? 0)
  ctx.scale(1, t.sy ?? 1)
  paths.forEach((p, i) => {
    ctx.fillStyle = colors[i]
    ctx.fill(new Path2D(p))
  })
  ctx.restore()
}

export function drawRoundel(rc: RC, cx: number, cy: number, r: number, emblem: Img) {
  const { ctx } = rc
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.28)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 6
  ctx.fillStyle = '#FFFFFF' // same white as the logo's own background
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // Fit the emblem inside the circle by its longer side (the current logo is taller than wide).
  const box = r * 1.5
  const s = Math.min(box / emblem.width, box / emblem.height)
  const w = emblem.width * s
  const h = emblem.height * s
  ctx.drawImage(emblem, cx - w / 2, cy - h / 2, w, h)
}

/** Logo roundel top-left and the category tag top-right. */
export function drawHeader(rc: RC, tag: { ar: string; tr: string; bg: string; fg: string }, opts: { grey?: boolean } = {}) {
  const { ctx, W } = rc
  const { top } = frame(rc)
  const emblem = opts.grey ? rc.assets.emblemGrey : rc.assets.emblem
  drawRoundel(rc, 56 + 58, top + 58, 58, emblem)

  const runs: Run[] = []
  if (tag.ar.trim()) runs.push({ text: tag.ar.trim(), font: 'sans', size: 22, weight: 700, color: tag.fg })
  if (tag.ar.trim() && tag.tr.trim()) runs.push({ text: ' · ', font: 'sans', size: 22, weight: 600, color: tag.fg })
  if (tag.tr.trim()) runs.push({ text: tag.tr.trim().toLocaleUpperCase('tr-TR'), font: 'sans', size: 22, weight: 600, color: tag.fg, spacing: 2 })
  if (!runs.length) return

  const h = 50
  const w = Math.min(runsWidth(rc, runs) + 48, W * 0.6)
  const x = W - 56 - w
  ctx.fillStyle = tag.bg
  ctx.beginPath()
  ctx.roundRect(x, top + 58 - h / 2, w, h, h / 2)
  ctx.fill()
  drawStack(rc, [{ runs }], { x: x + w / 2, align: 'center', maxWidth: w - 40, middle: top + 58 })
}

/** "date | FÖDERN · CITY  @handle" line. */
export function metaLine(rc: RC, first: string | null, color = C.meta, size = 17): Line {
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
