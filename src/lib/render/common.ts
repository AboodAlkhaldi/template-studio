import { SIZES, type PhotoState, type RC, type SizeKey } from './types'
import { drawStack, runsWidth, type Line, type Run } from './text'

/**
 * Style "B1.5": light paper background with a faded Kütahya çini pattern, centred logo header,
 * tulip divider, soft-arch photo, charcoal category pill, two-colour Cairo headline,
 * Turkish line in tile blue, white info card, charcoal footer and the flag stripe.
 */

// ----- colours -----------------------------------------------------------------------------

export const K = {
  paper: '#F7F6F1',
  ink: '#1E1E1E',
  red: '#C70204', // key word, alerts
  green: '#1D7040', // headlines, icons
  blue: '#1F4E9A', // Turkish lines
  teal: '#1C8A8A', // ornaments
  charcoal: '#22262A', // footer, pill
  grey: '#6B7570', // labels
  sub: '#5C6660',
  meta: '#3A3F3C',
  line: '#E3E6E1',
  footerSub: '#BFC7C2',
  white: '#FFFFFF',
}

/** Colour set for the chrome. `MOURN` is the grey version used for condolences. */
export interface Tone {
  paper: string
  tile: { line: string; dot: string; corner: string; alpha: number }
  ink: string
  sub: string
  ornament: string
  tulip: { petal: string; stem: string; inner: string }
  footer: string
  footerEdge: string
  stripe: [string, string, string]
  pill: string
  pillDot: string
  accent: string // the small bar next to the name in the footer
  grey: boolean
}

export const COLOUR: Tone = {
  paper: K.paper,
  tile: { line: K.teal, dot: K.red, corner: K.blue, alpha: 0.14 },
  ink: K.ink,
  sub: K.sub,
  ornament: K.teal,
  tulip: { petal: K.red, stem: K.green, inner: K.teal },
  footer: K.charcoal,
  footerEdge: K.teal,
  stripe: [K.red, K.white, K.green],
  pill: K.charcoal,
  pillDot: K.teal,
  accent: K.red,
  grey: false,
}

export const MOURN: Tone = {
  paper: '#F3F3F1',
  tile: { line: '#7A7A7A', dot: '#4A4A4A', corner: '#6A6A6A', alpha: 0.1 },
  ink: '#161616',
  sub: '#5A5A5A',
  ornament: '#8A8A8A',
  tulip: { petal: '#4A4A4A', stem: '#7A7A7A', inner: '#A0A0A0' },
  footer: '#1A1A1A',
  footerEdge: '#8A8A8A',
  stripe: ['#1A1A1A', '#FFFFFF', '#8A8A8A'],
  pill: '#111111',
  pillDot: '#9A9A9A',
  accent: '#8A8A8A',
  grey: true,
}

// ----- layout ------------------------------------------------------------------------------

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const FOOTER_H = 112
const STRIPE_H = 14

/**
 * Fixed bands of the page. Stories keep the header and footer text clear of Instagram's own
 * buttons (top ~190 px, bottom ~260 px); the footer colour runs to the bottom edge there.
 */
export function chrome(size: SizeKey) {
  const { w: W, h: H } = SIZES[size]
  const story = size === 'story'
  const logoTop = story ? 190 : 36
  const logoH = story ? 120 : 104
  const brandY = logoTop + logoH + 23 // centre of the name row under the logo
  const dividerY = brandY + 53 // centre of the tulip divider
  const footerTop = story ? H - 320 : H - STRIPE_H - FOOTER_H
  return { W, H, story, logoTop, logoH, brandY, dividerY, contentTop: dividerY + 34, contentBottom: footerTop - 34, footerTop }
}

export const INFO_H = 160

/**
 * Splits the content band into photo, text and info card (top to bottom).
 * `textH` is the height reserved for the text block; the photo takes what is left.
 */
export function regions(size: SizeKey, o: { textH: number; info: boolean; photoW: number }) {
  const c = chrome(size)
  const infoTop = c.contentBottom - INFO_H
  const textBottom = o.info ? infoTop - 22 : c.contentBottom
  const textTop = textBottom - o.textH
  const photoBottom = textTop - 48 // the pill sits on the photo's bottom edge, half below it
  const photo: Box = { x: (c.W - o.photoW) / 2, y: c.contentTop, w: o.photoW, h: photoBottom - c.contentTop }
  return { ...c, photo, textTop, textBottom, infoTop, info: o.info }
}

// ----- photo maths -------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Where the photo lands so it always covers a W×H frame. Also returns the clamped offsets. */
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

/** Where a photo lands inside a box: covers it, scaled by `zoom`, positioned by fx/fy (0..1, like object-position). */
export function boxCrop(iw: number, ih: number, w: number, h: number, crop: { zoom: number; fx: number; fy: number }) {
  const s = Math.max(w / iw, h / ih) * Math.max(1, crop.zoom)
  const dw = iw * s
  const dh = ih * s
  const fx = Math.min(1, Math.max(0, crop.fx))
  const fy = Math.min(1, Math.max(0, crop.fy))
  return { dx: (w - dw) * fx, dy: (h - dh) * fy, dw, dh }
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

// ----- background --------------------------------------------------------------------------

const bgCache = new Map<string, HTMLCanvasElement>()

function ciniTile(t: Tone['tile']): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const g = c.getContext('2d')!
  g.strokeStyle = t.line
  g.lineWidth = 1.6
  g.strokeRect(34, 34, 28, 28)
  g.save()
  g.translate(48, 48)
  g.rotate(Math.PI / 4)
  g.strokeRect(-14, -14, 28, 28)
  g.restore()
  g.fillStyle = t.dot
  g.beginPath()
  g.arc(48, 48, 4, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = t.corner
  for (const [x, y] of [
    [0, 0],
    [96, 0],
    [0, 84],
    [96, 84],
  ]) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 6, y + 6)
    g.lineTo(x, y + 12)
    g.lineTo(x - 6, y + 6)
    g.closePath()
    g.fill()
  }
  return c
}

/** Paper colour plus the çini pattern, faded out towards the centre so the middle stays calm. */
export function drawBackground(rc: RC, tone: Tone) {
  const { W, H } = rc
  const key = `${W}x${H}-${tone.grey ? 'g' : 'c'}`
  let off = bgCache.get(key)
  if (!off) {
    off = document.createElement('canvas')
    off.width = W
    off.height = H
    const g = off.getContext('2d')!
    g.fillStyle = g.createPattern(ciniTile(tone.tile), 'repeat')!
    g.fillRect(0, 0, W, H)
    // keep the pattern only towards the edges (elliptical fade, like the design's SVG mask)
    g.globalCompositeOperation = 'destination-in'
    g.save()
    g.translate(W * 0.5, H * 0.55)
    g.scale(W, H)
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 0.62)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(0.45, 'rgba(0,0,0,0)')
    grad.addColorStop(1, 'rgba(0,0,0,1)')
    g.fillStyle = grad
    g.fillRect(-1, -1, 2, 2)
    g.restore()
    bgCache.set(key, off)
  }
  const { ctx } = rc
  ctx.fillStyle = tone.paper
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.globalAlpha = tone.tile.alpha
  ctx.drawImage(off, 0, 0)
  ctx.restore()
}

// ----- header ------------------------------------------------------------------------------

export function drawLogo(rc: RC, cx: number, y: number, h: number, grey = false) {
  const img = grey ? rc.assets.logoGrey : rc.assets.logo
  const w = (img.width * h) / img.height
  rc.ctx.drawImage(img, cx - w / 2, y, w, h)
}

export const orgAr = (rc: RC) => `جمعية طلبة فلسطين – ${rc.settings.cityAr.trim() || 'كوتاهيا'}`
export const cityUpper = (rc: RC) => (rc.settings.city.trim() || 'Kütahya').toLocaleUpperCase('tr-TR')

const TULIP = {
  stem: 'M13 17h2v14h-2z',
  leaves: 'M14 27 C10 26 7 23 6 20 C9 21 12 23 14 27 Z M14 27 C18 26 21 23 22 20 C19 21 16 23 14 27 Z',
  petals: 'M14 18 C8 18 4 13 5 6 C8 9 11 12 14 18 Z M14 18 C20 18 24 13 23 6 C20 9 17 12 14 18 Z M14 1 C10 6 10 13 14 18 C18 13 18 6 14 1 Z',
  inner: 'M14 6 C12.5 9 12.5 13 14 16 C15.5 13 15.5 9 14 6 Z',
}

function drawTulip(rc: RC, cx: number, cy: number, tone: Tone) {
  const { ctx } = rc
  const s = 34 / 28
  ctx.save()
  ctx.translate(cx - 17, cy - 20)
  ctx.scale(s, s)
  ctx.fillStyle = tone.tulip.stem
  ctx.fill(new Path2D(TULIP.stem))
  ctx.fill(new Path2D(TULIP.leaves))
  ctx.fillStyle = tone.tulip.petal
  ctx.fill(new Path2D(TULIP.petals))
  ctx.fillStyle = tone.tulip.inner
  ctx.fill(new Path2D(TULIP.inner))
  ctx.restore()
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.lineTo(cx + r, cy)
  ctx.lineTo(cx, cy + r)
  ctx.lineTo(cx - r, cy)
  ctx.closePath()
  ctx.fill()
}

/** Centred logo, the name row under it, and the tulip divider. */
export function drawHeader(rc: RC, tone: Tone) {
  const { ctx, W } = rc
  const c = chrome(rc.size)
  drawLogo(rc, W / 2, c.logoTop, c.logoH, tone.grey)

  const fs = 23
  const runs: Run[] = [
    { text: orgAr(rc), font: 'cairo', size: fs, weight: 800, color: tone.ink },
    { text: '   •   ', font: 'sans', size: fs, weight: 700, color: tone.ornament },
    { text: `FÖDERN · ${cityUpper(rc)}`, font: 'cairo', size: fs, weight: 900, color: tone.ink, spacing: 2 },
  ]
  drawStack(rc, [{ runs }], { x: W / 2, align: 'center', maxWidth: W - 120, middle: c.brandY })

  const y = c.dividerY
  ctx.save()
  ctx.fillStyle = tone.ornament
  ctx.globalAlpha = 0.4
  ctx.fillRect(140, y - 1, W / 2 - 140 - 52, 2)
  ctx.fillRect(W / 2 + 52, y - 1, W / 2 - 140 - 52, 2)
  ctx.globalAlpha = 1
  diamond(ctx, W / 2 - 41, y, 5.7)
  diamond(ctx, W / 2 + 41, y, 5.7)
  ctx.restore()
  drawTulip(rc, W / 2, y, tone)
}

// ----- footer ------------------------------------------------------------------------------

function strokeIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, width: number, draw: (c: CanvasRenderingContext2D) => void) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  draw(ctx)
  ctx.restore()
}

const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.stroke()
}

export type IconKey = 'calendar' | 'pin' | 'clock' | 'link' | 'check' | 'instagram' | 'whatsapp'

export const ICONS: Record<IconKey, (c: CanvasRenderingContext2D) => void> = {
  calendar: (c) => {
    c.beginPath()
    c.roundRect(3, 5, 18, 16, 2)
    c.stroke()
    c.stroke(new Path2D('M16 3v4M8 3v4M3 10h18'))
  },
  pin: (c) => {
    c.stroke(new Path2D('M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z'))
    circle(c, 12, 10, 2.5)
  },
  clock: (c) => {
    circle(c, 12, 12, 9)
    c.stroke(new Path2D('M12 7v5l3 2'))
  },
  link: (c) => {
    c.stroke(new Path2D('M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5'))
    c.stroke(new Path2D('M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5'))
  },
  check: (c) => {
    c.stroke(new Path2D('M8 11l3 3 5-6'))
    circle(c, 12, 12, 9)
  },
  instagram: (c) => {
    c.beginPath()
    c.roundRect(3, 3, 18, 18, 5)
    c.stroke()
    circle(c, 12, 12, 4)
    c.beginPath()
    c.arc(17.5, 6.5, 0.8, 0, Math.PI * 2)
    c.fill()
  },
  whatsapp: (c) => c.stroke(new Path2D('M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.3A8.5 8.5 0 1 1 20.5 11.5z')),
}

/**
 * Charcoal footer: handle (or FÖDERN · CITY) on the left; Arabic name and the slogan on the right;
 * the flag stripe along the bottom edge.
 */
export function drawFooter(rc: RC, tone: Tone) {
  const { ctx, W, H } = rc
  const c = chrome(rc.size)
  ctx.fillStyle = tone.footer
  ctx.fillRect(0, c.footerTop, W, H - STRIPE_H - c.footerTop)
  ctx.fillStyle = tone.footerEdge
  ctx.fillRect(0, c.footerTop, W, 4)
  const third = W / 3
  tone.stripe.forEach((col, i) => {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(i * third), H - STRIPE_H, Math.ceil(third), STRIPE_H)
  })

  const mid = c.footerTop + 4 + (FOOTER_H - 4) / 2
  const handle = rc.settings.handle.trim().replace(/^@/, '')

  // left: icons + @handle, or the brand line when no handle is set
  let leftEnd: number
  if (handle) {
    strokeIcon(ctx, 56, mid - 15, 30, K.white, 1.8, ICONS.instagram)
    strokeIcon(ctx, 100, mid - 15, 30, K.white, 1.8, ICONS.whatsapp)
    drawStack(rc, [{ runs: [{ text: `@${handle}`, font: 'sans', size: 24, weight: 600, color: K.white }] }], { x: 144, align: 'left', maxWidth: W / 2 - 200, middle: mid })
    leftEnd = W / 2 - 40
  } else {
    drawStack(rc, [{ runs: [{ text: `FÖDERN · ${cityUpper(rc)}`, font: 'sans', size: 20, weight: 600, color: K.footerSub, spacing: 2 }] }], {
      x: 56,
      align: 'left',
      maxWidth: W / 2 - 200,
      middle: mid,
    })
    leftEnd = W / 2 - 60
  }

  // right: red bar + Arabic name, slogan (or the Turkish name) under it
  const right = W - 56
  const maxW = right - leftEnd - 20
  const sAr = rc.settings.sloganAr.trim()
  const sTr = rc.settings.sloganTr.trim()
  const sub: Run[] = []
  const st = (text: string): Run => ({ text, font: 'sans', size: 20, weight: 400, color: K.footerSub })
  if (sAr || sTr) {
    if (sTr) sub.push(st(sTr))
    if (sAr && sTr) sub.push(st('  ·  '))
    if (sAr) sub.push(st(sAr))
  } else {
    sub.push(st(`Filistin Öğrencileri Derneği – ${rc.settings.city.trim() || 'Kütahya'}`))
  }
  const box = drawStack(
    rc,
    [
      { runs: [{ text: orgAr(rc), font: 'cairo', size: 26, weight: 800, color: K.white }], x: right - 15, lh: 1.25 },
      { runs: sub, gap: 4, lh: 1.25 },
    ],
    { x: right, align: 'right', maxWidth: maxW, middle: mid },
  )
  ctx.fillStyle = tone.accent
  ctx.beginPath()
  ctx.roundRect(right - 5, box.top + 3, 5, 26, 2)
  ctx.fill()
}

// ----- pill ------------------------------------------------------------------------------

/** Category pill centred on (cx, cy). Arabic and Turkish label, e.g. "زيارة · ZİYARET". */
export function drawPill(rc: RC, cx: number, cy: number, label: { ar?: string | null; tr?: string | null; text?: string }, tone: Tone) {
  const { ctx } = rc
  const fs = 22
  const runs: Run[] = []
  const r = (text: string, weight = 700, spacing = 0): Run => ({ text, font: 'sans', size: fs, weight, color: K.white, spacing })
  if (label.text) runs.push(r(label.text))
  const ar = label.ar?.trim()
  const tr = label.tr?.trim()
  // visual order, left to right, as in the design: عربي · TURKISH
  if (ar) runs.push(r(ar))
  if (ar && tr) runs.push(r(' · '))
  if (tr) runs.push(r(tr.toLocaleUpperCase('tr-TR'), 700, 1))
  if (!runs.length) return
  const probe = Math.ceil(runsWidth(rc, runs))
  const h = 50
  const w = probe + 24 + 10 + 10 + 24
  const x = cx - w / 2
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,60,0.20)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 6
  ctx.fillStyle = tone.pill
  ctx.beginPath()
  ctx.roundRect(x, cy - h / 2, w, h, h / 2)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = tone.pillDot
  ctx.beginPath()
  ctx.arc(x + 24 + 5, cy, 5, 0, Math.PI * 2)
  ctx.fill()
  drawStack(rc, [{ runs }], { x: x + 24 + 10 + 10, align: 'left', maxWidth: probe + 1, middle: cy })
}

// ----- photo in a soft arch ----------------------------------------------------------------

export type Shape = 'arch' | 'round'

/** Soft arch: elliptical top corners meeting in the middle, small rounded bottom corners. */
function shapePath(ctx: CanvasRenderingContext2D, b: Box, shape: Shape) {
  ctx.beginPath()
  if (shape === 'round') {
    ctx.roundRect(b.x, b.y, b.w, b.h, 28)
    return
  }
  const rx = b.w / 2
  const ry = Math.min(b.w * 0.28, b.h * 0.45)
  const rb = 26
  ctx.moveTo(b.x, b.y + ry)
  ctx.ellipse(b.x + rx, b.y + ry, rx, ry, 0, Math.PI, Math.PI * 2)
  ctx.lineTo(b.x + b.w, b.y + b.h - rb)
  ctx.arcTo(b.x + b.w, b.y + b.h, b.x + b.w - rb, b.y + b.h, rb)
  ctx.lineTo(b.x + rb, b.y + b.h)
  ctx.arcTo(b.x, b.y + b.h, b.x, b.y + b.h - rb, rb)
  ctx.closePath()
}

/** The user's photo inside the shape, with their zoom and position; a placeholder while empty. */
export function drawPhotoIn(rc: RC, photo: PhotoState, b: Box, o: { shape?: Shape; grey?: boolean; label: string }) {
  const { ctx } = rc
  const shape = o.shape ?? 'arch'
  ctx.save()
  shapePath(ctx, b, shape)
  ctx.shadowColor = 'rgba(20,40,60,0.20)'
  ctx.shadowBlur = 34
  ctx.shadowOffsetY = 16
  ctx.fillStyle = '#E4E6E2'
  ctx.fill()
  ctx.restore()

  ctx.save()
  shapePath(ctx, b, shape)
  ctx.clip()
  if (photo.img) {
    const r = coverRect(photo.img.naturalWidth, photo.img.naturalHeight, b.w, b.h, photo.zoom, photo.ox, photo.oy)
    if (o.grey) {
      const off = document.createElement('canvas')
      off.width = Math.round(b.w)
      off.height = Math.round(b.h)
      off.getContext('2d')!.drawImage(photo.img, r.dx, r.dy, r.dw, r.dh)
      toGrey(off)
      ctx.drawImage(off, b.x, b.y)
    } else {
      ctx.drawImage(photo.img, b.x + r.dx, b.y + r.dy, r.dw, r.dh)
    }
  } else {
    const cx = b.x + b.w / 2
    const cy = b.y + b.h * 0.5
    ctx.strokeStyle = K.grey
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    ctx.strokeRect(cx - 54, cy - 70, 108, 80)
    ctx.beginPath()
    ctx.arc(cx - 18, cy - 42, 10, 0, Math.PI * 2)
    ctx.moveTo(cx + 54, cy - 2)
    ctx.lineTo(cx + 14, cy - 40)
    ctx.lineTo(cx - 40, cy + 10)
    ctx.stroke()
    drawStack(rc, [{ runs: [{ text: o.label, font: 'sans', size: 28, weight: 500, color: K.grey }] }], { x: cx, align: 'center', maxWidth: b.w - 80, top: cy + 34 })
  }
  ctx.restore()
}

/** A team member's photo in a rounded box (crop from the member editor). */
export function drawPhotoBox(rc: RC, img: HTMLImageElement | null, b: Box, radius: number, crop: { zoom: number; fx: number; fy: number }) {
  const { ctx } = rc
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,60,0.18)'
  ctx.shadowBlur = 20
  ctx.shadowOffsetY = 8
  ctx.fillStyle = '#E4E6E2'
  ctx.beginPath()
  ctx.roundRect(b.x, b.y, b.w, b.h, radius)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(b.x, b.y, b.w, b.h, radius)
  ctx.clip()
  if (img) {
    const r = boxCrop(img.naturalWidth, img.naturalHeight, b.w, b.h, crop)
    ctx.drawImage(img, b.x + r.dx, b.y + r.dy, r.dw, r.dh)
  } else {
    ctx.strokeStyle = '#9AA39E'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(b.x + b.w / 2, b.y + b.h * 0.4, b.h * 0.16, 0, Math.PI * 2)
    ctx.moveTo(b.x + b.w * 0.25, b.y + b.h * 0.92)
    ctx.quadraticCurveTo(b.x + b.w / 2, b.y + b.h * 0.5, b.x + b.w * 0.75, b.y + b.h * 0.92)
    ctx.stroke()
  }
  ctx.restore()
}

// ----- info card ---------------------------------------------------------------------------

export interface InfoItem {
  icon: IconKey
  color: string
  ar: string // label, Arabic
  tr: string // label, Turkish
  value: string
  sub?: string | null // second value line (Turkish), in blue
}

/** White card with 1–4 columns. The first item is on the right (Arabic reading order). */
export function drawInfoRow(rc: RC, items: InfoItem[], top: number) {
  if (!items.length) return
  const { ctx, W } = rc
  const x0 = 70
  const w = W - 140
  ctx.save()
  ctx.shadowColor = 'rgba(20,40,60,0.10)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  ctx.fillStyle = K.white
  ctx.beginPath()
  ctx.roundRect(x0, top, w, INFO_H, 22)
  ctx.fill()
  ctx.restore()

  const colW = w / items.length
  items.forEach((it, i) => {
    const cx = x0 + w - colW * (i + 0.5)
    if (i > 0) {
      ctx.fillStyle = K.line
      ctx.fillRect(Math.round(x0 + w - colW * i), top + 20, 1, INFO_H - 40)
    }
    ctx.fillStyle = it.color
    ctx.beginPath()
    ctx.arc(cx, top + 41, 23, 0, Math.PI * 2)
    ctx.fill()
    strokeIcon(ctx, cx - 12, top + 29, 24, K.white, 2, ICONS[it.icon])
    const maxWidth = colW - 28
    const label: Run[] = [
      { text: it.tr, font: 'sans', size: 18, color: K.grey },
      { text: ' · ', font: 'sans', size: 18, color: K.grey },
      { text: it.ar, font: 'sans', size: 18, color: K.grey },
    ]
    const lines: Line[] = [
      { runs: label, lh: 1.3 },
      { runs: [{ text: it.value, font: 'sans', size: 24, weight: 700, color: K.ink }], gap: 4, lh: 1.3 },
    ]
    if (it.sub) lines.push({ runs: [{ text: it.sub, font: 'sans', size: 18, color: K.blue }], gap: 2, lh: 1.3 })
    drawStack(rc, lines, { x: cx, align: 'center', maxWidth, top: top + 70 })
  })
}

// ----- condolence corner ribbon ------------------------------------------------------------

export function drawRibbon(rc: RC) {
  const { ctx } = rc
  ctx.fillStyle = '#111111'
  ctx.beginPath()
  ctx.moveTo(0, 130)
  ctx.lineTo(130, 0)
  ctx.lineTo(186, 0)
  ctx.lineTo(0, 186)
  ctx.closePath()
  ctx.fill()
}
