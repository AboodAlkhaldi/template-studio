import { type PhotoState, type RC, type SizeKey, SIZES } from './types'
import { drawStack, measureStack, runsWidth, wrap, type Line, type Run } from './text'

/**
 * Style “Layout 4 · diagonal tatreez band” (chosen 2026-12-12):
 * full-width photo at the top, cut on a slant by a red band of Palestinian cross-stitch (tatreez)
 * with a green edge; cream logo tab hanging in the top-right corner; red category ribbon hanging
 * top-left; right-aligned two-colour Cairo headline on cream; thin footer and the flag stripe.
 */

// ----- colours -----------------------------------------------------------------------------

export const K = {
  paper: '#F7F6F1',
  ink: '#1E1E1E',
  red: '#C70204', // key word, ribbon, band
  green: '#1D7040', // headlines, band edge
  blue: '#1F4E9A', // Turkish lines
  teal: '#1C8A8A', // place icon
  gold: '#F2B33D', // centre stitch of the tatreez motif
  grey: '#6B7570', // labels
  sub: '#5C6660',
  meta: '#3A3F3C',
  line: '#E1E3DE',
  white: '#FFFFFF',
}

/** Colour set for the frame. `MOURN` is the grey version used for condolences. */
export interface Tone {
  paper: string
  band: string
  stitch: string
  stitchCentre: string
  bandEdge: string
  ribbon: string
  stripe: [string, string, string]
  grey: boolean
}

export const COLOUR: Tone = {
  paper: K.paper,
  band: K.red,
  stitch: K.paper,
  stitchCentre: K.gold,
  bandEdge: K.green,
  ribbon: K.red,
  stripe: [K.red, '#E6E6E1', K.green],
  grey: false,
}

export const MOURN: Tone = {
  paper: '#F3F3F1',
  band: '#1A1A1A',
  stitch: '#BDBDBD',
  stitchCentre: '#FFFFFF',
  bandEdge: '#8A8A8A',
  ribbon: '#111111',
  stripe: ['#1A1A1A', '#E6E6E1', '#8A8A8A'],
  grey: true,
}

// ----- layout ------------------------------------------------------------------------------

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export const SLANT = 120 // the band drops this much from right to left
export const BAND_H = 66
const EDGE_H = 8
const STRIPE_H = 10

/**
 * Fixed bands of the page. Stories keep text clear of Instagram's own buttons:
 * the logo tab and ribbon hang longer from the top edge (content starts at y=190),
 * and the footer sits ~260 px above the bottom.
 */
export function chrome(size: SizeKey) {
  const { w: W, h: H } = SIZES[size]
  const story = size === 'story'
  const top = story ? 190 : 0 // where hanging elements' content may start
  const footerLine = H - (story ? 260 : 34) - 46
  return { W, H, story, top, footerLine }
}

/** Smallest photo height kept on the left edge, so very long texts still leave a real photo. */
export const MIN_LEFT = { post: 470, story: 760 }

/** Tallest text block that fits under the band when the photo is at its smallest. */
export function maxTextH(size: SizeKey): number {
  return chrome(size).footerLine - 20 - (BAND_H + EDGE_H + 16) - MIN_LEFT[size]
}

/**
 * Where the slanted photo ends for a text block of height `textH`.
 * `left` is the bottom of the photo at the left edge; the right edge is `SLANT` higher.
 * `maxLeft` (post px) keeps short texts from pushing the band too low, so the bottom doesn't look empty.
 */
export function regions(size: SizeKey, o: { textH: number; maxLeft?: number }) {
  const c = chrome(size)
  const room = c.footerLine - 20 - (BAND_H + EDGE_H + 16) - o.textH
  const cap = (o.maxLeft ?? 890) + (c.story ? 410 : 0)
  const left = Math.round(Math.max(MIN_LEFT[size], Math.min(cap, room)))
  const photo: Box = { x: 0, y: 0, w: c.W, h: left }
  return { ...c, left, right: left - SLANT, photo, textTop: left + BAND_H + EDGE_H + 16 }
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

// ----- icons -------------------------------------------------------------------------------

export function strokeIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, width: number, draw: (c: CanvasRenderingContext2D) => void) {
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
const path = (c: CanvasRenderingContext2D, d: string) => c.stroke(new Path2D(d))

export type IconKey = 'calendar' | 'pin' | 'clock' | 'link' | 'check' | 'camera' | 'megaphone' | 'star' | 'moon' | 'flag' | 'users' | 'instagram' | 'whatsapp'

export const ICONS: Record<IconKey, (c: CanvasRenderingContext2D) => void> = {
  calendar: (c) => {
    c.beginPath()
    c.roundRect(3, 5, 18, 16, 2)
    c.stroke()
    path(c, 'M16 3v4M8 3v4M3 10h18')
  },
  pin: (c) => {
    path(c, 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z')
    circle(c, 12, 10, 2.5)
  },
  clock: (c) => {
    circle(c, 12, 12, 9)
    path(c, 'M12 7v5l3 2')
  },
  link: (c) => {
    path(c, 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1')
    path(c, 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1')
  },
  check: (c) => {
    path(c, 'M8 11l3 3 5-6')
    circle(c, 12, 12, 9)
  },
  camera: (c) => {
    path(c, 'M4 8h3l2-3h6l2 3h3v11H4z')
    circle(c, 12, 13, 3.5)
  },
  megaphone: (c) => {
    path(c, 'M3 10v4h4l7 5V5L7 10H3z')
    path(c, 'M17 9a4 4 0 0 1 0 6')
  },
  star: (c) => path(c, 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z'),
  moon: (c) => path(c, 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
  flag: (c) => {
    path(c, 'M5 21V4')
    path(c, 'M5 4h13l-2.5 4 2.5 4H5')
  },
  users: (c) => {
    circle(c, 9, 8, 3.5)
    path(c, 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6')
    path(c, 'M16 4.5a3.5 3.5 0 0 1 0 7')
    path(c, 'M18 14c2 .6 3 2.6 3 6')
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
  whatsapp: (c) => path(c, 'M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.3A8.5 8.5 0 1 1 20.5 11.5z'),
}

// ----- photo and the tatreez band ----------------------------------------------------------

/** Polygon of the photo: full width, bottom edge slanted (left lower than right). */
function photoPath(ctx: CanvasRenderingContext2D, W: number, left: number) {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(W, 0)
  ctx.lineTo(W, left - SLANT)
  ctx.lineTo(0, left)
  ctx.closePath()
}

/**
 * The photo area: the user's photo (zoom/position inside the box), or a solid fill when `fill` is
 * given and there is no photo, or a placeholder.
 */
export function drawPhotoArea(rc: RC, photo: PhotoState, left: number, o: { grey?: boolean; label: string; fill?: string }) {
  const { ctx, W } = rc
  const b: Box = { x: 0, y: 0, w: W, h: left }
  ctx.save()
  photoPath(ctx, W, left)
  ctx.clip()
  if (photo.img) {
    const r = coverRect(photo.img.naturalWidth, photo.img.naturalHeight, b.w, b.h, photo.zoom, photo.ox, photo.oy)
    if (o.grey) {
      const off = document.createElement('canvas')
      off.width = Math.round(b.w)
      off.height = Math.round(b.h)
      off.getContext('2d')!.drawImage(photo.img, r.dx, r.dy, r.dw, r.dh)
      toGrey(off)
      ctx.drawImage(off, 0, 0)
    } else {
      ctx.drawImage(photo.img, r.dx, r.dy, r.dw, r.dh)
    }
  } else if (o.fill) {
    ctx.fillStyle = o.fill
    ctx.fillRect(0, 0, W, left)
  } else {
    ctx.fillStyle = '#D9DCD6'
    ctx.fillRect(0, 0, W, left)
    const cx = W / 2
    const cy = (left - SLANT / 2) * 0.55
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
    drawStack(rc, [{ runs: [{ text: o.label, font: 'sans', size: 28, weight: 500, color: K.grey }] }], { x: cx, align: 'center', maxWidth: W - 200, top: cy + 34 })
  }
  ctx.restore()
}

const tileCache = new Map<string, HTMLCanvasElement>()

/** One 40×40 cross-stitch tile: a diamond of eight stitches with a centre stitch. */
function stitchTile(tone: Tone): HTMLCanvasElement {
  const key = `${tone.band}${tone.stitch}${tone.stitchCentre}`
  let c = tileCache.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = c.height = 40
  const g = c.getContext('2d')!
  g.fillStyle = tone.band
  g.fillRect(0, 0, 40, 40)
  const m = 20
  const r = 6.4
  const s = 3.2
  const x = (cx: number, cy: number, col: string) => {
    g.strokeStyle = col
    g.lineWidth = 2
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(cx - s, cy - s)
    g.lineTo(cx + s, cy + s)
    g.moveTo(cx + s, cy - s)
    g.lineTo(cx - s, cy + s)
    g.stroke()
  }
  for (const [px, py] of [
    [m, m - 2 * r],
    [m - r, m - r],
    [m + r, m - r],
    [m - 2 * r, m],
    [m + 2 * r, m],
    [m - r, m + r],
    [m + r, m + r],
    [m, m + 2 * r],
  ]) {
    x(px, py, tone.stitch)
  }
  x(m, m, tone.stitchCentre)
  tileCache.set(key, c)
  return c
}

/** The slanted tatreez band under the photo, with its thin edge. */
export function drawBand(rc: RC, left: number, tone: Tone) {
  const { ctx, W } = rc
  const quad = (y0: number, h: number) => {
    ctx.beginPath()
    ctx.moveTo(0, y0)
    ctx.lineTo(W, y0 - SLANT)
    ctx.lineTo(W, y0 - SLANT + h)
    ctx.lineTo(0, y0 + h)
    ctx.closePath()
  }
  ctx.save()
  quad(left, BAND_H)
  ctx.fillStyle = ctx.createPattern(stitchTile(tone), 'repeat')!
  ctx.fill()
  quad(left + BAND_H, EDGE_H)
  ctx.fillStyle = tone.bandEdge
  ctx.fill()
  ctx.restore()
}

// ----- logo tab and ribbon -----------------------------------------------------------------

export const orgAr = (rc: RC) => `جمعية طلبة فلسطين – ${rc.settings.cityAr.trim() || 'كوتاهيا'}`
export const cityUpper = (rc: RC) => (rc.settings.city.trim() || 'Kütahya').toLocaleUpperCase('tr-TR')

/** Cream tab hanging from the top-right corner: logo, FÖDERN and the Arabic name. */
export function drawLogoTab(rc: RC, tone: Tone) {
  const { ctx, W } = rc
  const c = chrome(rc.size)
  const img = tone.grey ? rc.assets.logoGrey : rc.assets.logo
  const lh = 100
  const lw = (img.width * lh) / img.height
  const name: Run = { text: orgAr(rc), font: 'cairo', size: 19, weight: 800, color: K.ink }
  const brand: Run = { text: 'FÖDERN', font: 'cairo', size: 36, weight: 900, color: K.ink, spacing: 1 }
  const textW = Math.max(runsWidth(rc, [name]), runsWidth(rc, [brand]))
  const w = 48 + lw + 16 + textW + 36
  const h = c.top + 26 + lh + 24
  const x = W - w
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.18)'
  ctx.shadowBlur = 30
  ctx.shadowOffsetY = 10
  ctx.fillStyle = tone.paper
  ctx.beginPath()
  ctx.roundRect(x, -40, w + 40, h + 40, [0, 0, 0, 56])
  ctx.fill()
  ctx.restore()
  const ly = c.top + 26
  ctx.drawImage(img, W - 48 - lw, ly, lw, lh)
  const tx = W - 48 - lw - 16
  drawStack(rc, [{ runs: [brand], lh: 1.05 }, { runs: [name], lh: 1.35 }], { x: tx, align: 'right', maxWidth: textW + 1, middle: ly + lh / 2 })
}

/** Red ribbon hanging top-left with an icon and the category (Arabic + Turkish). */
export function drawRibbon(rc: RC, label: { icon?: IconKey; ar?: string | null; tr?: string | null; big?: string }, tone: Tone) {
  const { ctx } = rc
  const c = chrome(rc.size)
  const ar = label.big ?? label.ar?.trim() ?? ''
  const tr = (label.big ? label.ar : label.tr)?.trim() ?? ''
  const arRun: Run = { text: ar, font: 'cairo', size: 26, weight: 900, color: K.white }
  const trRun: Run = { text: label.big ? tr : tr.toLocaleUpperCase('tr-TR'), font: label.big ? 'cairo' : 'sans', size: label.big ? 18 : 14, weight: label.big ? 800 : 700, color: K.white, spacing: label.big ? 0 : 2 }
  const w = Math.min(320, Math.max(112, Math.ceil(Math.max(ar ? runsWidth(rc, [arRun]) : 0, tr ? runsWidth(rc, [trRun]) : 0)) + 30))
  const x = 60
  const contentTop = c.top + 70
  const hasIcon = !!label.icon
  const h = contentTop + (hasIcon ? 34 : 0) + 34 + (tr ? 22 : 0) + 64
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.25)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetY = 8
  ctx.fillStyle = tone.ribbon
  ctx.beginPath()
  ctx.moveTo(x, -10)
  ctx.lineTo(x + w, -10)
  ctx.lineTo(x + w, h)
  ctx.lineTo(x + w / 2, h - 34)
  ctx.lineTo(x, h)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  let y = contentTop
  if (label.icon) {
    strokeIcon(ctx, x + w / 2 - 15, y, 30, K.white, 2, ICONS[label.icon])
    y += 34
  }
  const lines: Line[] = []
  if (ar) lines.push({ runs: [arRun], lh: 1.3 })
  if (tr) lines.push({ runs: [trRun], lh: 1.3 })
  if (lines.length) drawStack(rc, lines, { x: x + w / 2, align: 'center', maxWidth: w - 16, top: y })
}

// ----- footer ------------------------------------------------------------------------------

/** Thin rule, handle (or FÖDERN · CITY) on the left, slogan (or the Turkish name) on the right, flag stripe. */
export function drawFooter(rc: RC, tone: Tone) {
  const { ctx, W, H } = rc
  const c = chrome(rc.size)
  ctx.fillStyle = K.line
  ctx.fillRect(70, c.footerLine, W - 140, 2)
  const third = W / 3
  tone.stripe.forEach((col, i) => {
    ctx.fillStyle = col
    ctx.fillRect(Math.round(i * third), H - STRIPE_H, Math.ceil(third), STRIPE_H)
  })
  const mid = c.footerLine + 2 + 16 + 15
  const handle = rc.settings.handle.trim().replace(/^@/, '')
  if (handle) {
    strokeIcon(ctx, 70, mid - 13, 26, K.ink, 1.8, ICONS.instagram)
    strokeIcon(ctx, 106, mid - 13, 26, K.ink, 1.8, ICONS.whatsapp)
    drawStack(rc, [{ runs: [{ text: `@${handle}`, font: 'sans', size: 22, weight: 600, color: K.ink }] }], { x: 142, align: 'left', maxWidth: W / 2 - 180, middle: mid })
  } else {
    drawStack(rc, [{ runs: [{ text: `FÖDERN · ${cityUpper(rc)}`, font: 'sans', size: 19, weight: 600, color: K.sub, spacing: 2 }] }], { x: 70, align: 'left', maxWidth: W / 2 - 120, middle: mid })
  }
  const sAr = rc.settings.sloganAr.trim()
  const sTr = rc.settings.sloganTr.trim()
  const st = (text: string): Run => ({ text, font: 'sans', size: 19, weight: 400, color: K.sub })
  const runs: Run[] = []
  if (sAr || sTr) {
    if (sTr) runs.push(st(sTr))
    if (sAr && sTr) runs.push(st('  ·  '))
    if (sAr) runs.push(st(sAr))
  } else {
    runs.push(st(`Filistin Öğrencileri Derneği – ${rc.settings.city.trim() || 'Kütahya'}`))
  }
  drawStack(rc, [{ runs }], { x: W - 70, align: 'right', maxWidth: W / 2 - 100, middle: mid })
}

// ----- info --------------------------------------------------------------------------------

export interface InfoItem {
  icon: IconKey
  color: string
  ar: string // label, Arabic
  tr: string // label, Turkish
  value: string
  sub?: string | null // second value line (Turkish), in blue
}

/**
 * Info as a flowing line, right to left: icon + value per item. Items that don't fit move to the
 * next row. `k` scales everything. With `dry` nothing is drawn. Returns the height used.
 */
export function infoLine(rc: RC, items: InfoItem[], right: number, width: number, top: number, k = 1, dry = false): number {
  const { ctx } = rc
  const icon = 24 * k
  const rowH = 32 * k
  const rowGap = 10 * k
  const runOf = (it: InfoItem): Run => ({ text: it.value, font: 'sans', size: 22 * k, weight: 600, color: K.meta })
  const rows: { it: InfoItem; w: number }[][] = []
  let row: { it: InfoItem; w: number }[] = []
  let used = 0
  for (const it of items) {
    const w = Math.min(runsWidth(rc, [runOf(it)]), width - icon - 8 * k)
    const need = icon + 8 * k + w + (row.length ? 28 * k : 0)
    if (row.length && used + need > width) {
      rows.push(row)
      row = []
      used = 0
    }
    row.push({ it, w })
    used += icon + 8 * k + w + (row.length > 1 ? 28 * k : 0)
  }
  if (row.length) rows.push(row)
  if (!dry) {
    rows.forEach((r, ri) => {
      const mid = top + ri * (rowH + rowGap) + rowH / 2
      let x = right
      for (const { it, w } of r) {
        strokeIcon(ctx, x - icon, mid - icon / 2, icon, it.color, 2, ICONS[it.icon])
        x -= icon + 8 * k
        drawStack(rc, [{ runs: [runOf(it)] }], { x, align: 'right', maxWidth: w + 1, middle: mid })
        x -= w + 28 * k
      }
    })
  }
  return rows.length ? rows.length * rowH + (rows.length - 1) * rowGap : 0
}

/**
 * Two-column grid of info items (first item top-right); long values wrap. `k` scales everything.
 * With `dry` nothing is drawn. Returns the height used.
 */
export function infoGrid(rc: RC, items: InfoItem[], right: number, width: number, top: number, k = 1, dry = false): number {
  const { ctx } = rc
  const colGap = 24 * k
  const colW = (width - colGap) / 2
  const r = 20 * k
  const textW = colW - 2 * r - 14 * k
  const rowGap = 16 * k
  const linesOf = (it: InfoItem): Line[] => {
    const lines: Line[] = [
      {
        runs: [
          { text: it.tr, font: 'sans', size: 16 * k, color: K.grey },
          { text: ' · ', font: 'sans', size: 16 * k, color: K.grey },
          { text: it.ar, font: 'sans', size: 16 * k, color: K.grey },
        ],
        lh: 1.3,
      },
    ]
    const vSt = { font: 'sans' as const, size: 23 * k, weight: 700, color: K.ink }
    wrap(rc, it.value, vSt, textW, 4).forEach((t, i) => lines.push({ runs: [{ ...vSt, text: t }], gap: i ? 0 : 1, lh: 1.3 }))
    if (it.sub) {
      const sSt = { font: 'sans' as const, size: 16 * k, weight: 400, color: K.blue }
      wrap(rc, it.sub, sSt, textW, 3).forEach((t, i) => lines.push({ runs: [{ ...sSt, text: t }], gap: i ? 0 : 1, lh: 1.3 }))
    }
    return lines
  }
  let y = top
  for (let i = 0; i < items.length; i += 2) {
    const pair = items.slice(i, i + 2)
    const blocks = pair.map(linesOf)
    const h = Math.max(2 * r, ...blocks.map((b) => measureStack(rc, b, textW)))
    if (!dry) {
      pair.forEach((it, col) => {
        const cr = right - col * (colW + colGap)
        ctx.fillStyle = it.color
        ctx.beginPath()
        ctx.arc(cr - r, y + r, r, 0, Math.PI * 2)
        ctx.fill()
        strokeIcon(ctx, cr - r - 11 * k, y + r - 11 * k, 22 * k, K.white, 2, ICONS[it.icon])
        drawStack(rc, blocks[col], { x: cr - 2 * r - 12 * k, align: 'right', maxWidth: textW, top: y - 2 * k })
      })
    }
    y += h + (i + 2 < items.length ? rowGap : 0)
  }
  return y - top
}

// ----- team photos -------------------------------------------------------------------------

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
