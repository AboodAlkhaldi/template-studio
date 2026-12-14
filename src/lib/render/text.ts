import type { RC } from './types'

export type FontKey = 'cairo' | 'amiri' | 'sans' | 'playfair'

export interface Run {
  text: string
  font: FontKey
  size: number
  weight?: number
  color: string
  italic?: boolean
  spacing?: number // letter spacing in px (ignored where the browser doesn't support it)
}

export interface Line {
  runs: Run[] // in VISUAL order, left to right
  gap?: number // space above this line
  lh?: number // line height multiplier
  align?: 'center' | 'left' | 'right' // overrides the stack's alignment
  x?: number // overrides the stack's anchor x
  maxWidth?: number
  rule?: { color: string; width: number } // draws a horizontal rule instead of text
}

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/
export const isArabic = (s: string) => ARABIC.test(s)

function family(rc: RC, f: FontKey): string {
  const { cairo, amiri, plex, plexAr, playfair } = rc.fonts
  if (f === 'cairo') return `${cairo}, ${plexAr}, sans-serif`
  if (f === 'amiri') return `${amiri}, ${plexAr}, serif`
  if (f === 'playfair') return `${playfair}, ${plexAr}, Georgia, serif`
  return `${plex}, ${plexAr}, sans-serif`
}

/**
 * All Arabic text in the posts is set in Amiri (the face of the condolence verse), whatever font the
 * run asks for; Latin/Turkish keeps its own font. Amiri looks smaller than Cairo/Plex at the same px,
 * so swapped runs are drawn 12 % larger, and Amiri only has 400 and 700.
 */
const AMIRI_BOOST = 1.12
const arabicFace = (r: Run) => r.font !== 'playfair' && isArabic(r.text)
const effSize = (r: Run) => (arabicFace(r) && r.font !== 'amiri' ? r.size * AMIRI_BOOST : r.size)

export function fontOf(rc: RC, r: Run, k = 1): string {
  const px = Math.round(effSize(r) * k * 10) / 10
  if (arabicFace(r)) return `${(r.weight ?? 400) >= 600 ? 700 : 400} ${px}px ${family(rc, 'amiri')}`
  return `${r.italic ? 'italic ' : ''}${r.weight ?? 400} ${px}px ${family(rc, r.font)}`
}

function applyRun(rc: RC, r: Run, k: number) {
  const ctx = rc.ctx
  ctx.font = fontOf(rc, r, k)
  ctx.direction = isArabic(r.text) ? 'rtl' : 'ltr'
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ('letterSpacing' in c) c.letterSpacing = `${(r.spacing ?? 0) * k}px`
}

export function runsWidth(rc: RC, runs: Run[], k = 1): number {
  let w = 0
  for (const r of runs) {
    applyRun(rc, r, k)
    w += rc.ctx.measureText(r.text).width
  }
  return w
}

function lineHeight(line: Line, k: number): number {
  if (line.rule) return line.rule.width
  const max = Math.max(...line.runs.map(effSize))
  // Amiri's marks (tashkeel) rise high and dip low: give Arabic lines a bit more room
  const lh = line.runs.some(arabicFace) ? Math.max(line.lh ?? 1.3, 1.45) : (line.lh ?? 1.3)
  return max * lh * k
}

function drawRuns(rc: RC, runs: Run[], k: number, x: number, cy: number, align: 'center' | 'left' | 'right') {
  const ctx = rc.ctx
  const w = runsWidth(rc, runs, k)
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  for (const r of runs) {
    applyRun(rc, r, k)
    ctx.fillStyle = r.color
    ctx.fillText(r.text, cx, cy)
    cx += ctx.measureText(r.text).width
  }
}

export interface StackOptions {
  x: number
  align: 'center' | 'left' | 'right'
  maxWidth: number
  bottom?: number // bottom edge of the block
  top?: number // or: top edge
  middle?: number // or: vertical centre
  shadow?: string | null // text shadow colour
}

/** Lays lines out as one block. Lines that are too wide shrink (down to 55%) to fit. Returns the block's top and bottom. */
export function drawStack(rc: RC, lines: Line[], o: StackOptions): { top: number; bottom: number } {
  const ctx = rc.ctx
  const fitted = lines.map((l) => {
    const maxW = l.maxWidth ?? o.maxWidth
    let k = 1
    if (!l.rule) {
      const w = runsWidth(rc, l.runs, 1)
      if (w > maxW) k = Math.max(0.55, maxW / w)
    }
    return { l, k, h: lineHeight(l, k) }
  })
  const total = fitted.reduce((s, f, i) => s + f.h + (i > 0 ? (f.l.gap ?? 0) : 0), 0)
  let y = o.bottom != null ? o.bottom - total : o.top != null ? o.top : (o.middle ?? 0) - total / 2
  const top = y

  ctx.save()
  if (o.shadow) {
    ctx.shadowColor = o.shadow
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 2
  }
  fitted.forEach((f, i) => {
    if (i > 0) y += f.l.gap ?? 0
    const align = f.l.align ?? o.align
    const x = f.l.x ?? o.x
    if (f.l.rule) {
      const maxW = f.l.maxWidth ?? o.maxWidth
      const x0 = align === 'center' ? x - maxW / 2 : align === 'right' ? x - maxW : x
      ctx.save()
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = f.l.rule.color
      ctx.fillRect(x0, y, maxW, f.l.rule.width)
      ctx.restore()
    } else {
      drawRuns(rc, f.l.runs, f.k, x, y + f.h / 2, align)
    }
    y += f.h
  })
  ctx.restore()
  return { top, bottom: y }
}

/**
 * Greedy word wrap into lines that fit maxWidth at the run's size. Line breaks the user typed are kept.
 * Past `maxLines` the last kept line ends with "…".
 */
export function wrap(rc: RC, text: string, style: Omit<Run, 'text'>, maxWidth: number, maxLines = 40): string[] {
  const lines: string[] = []
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean)
    let cur = ''
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w
      if (runsWidth(rc, [{ ...style, text: next }]) <= maxWidth || !cur) {
        cur = next
      } else {
        lines.push(cur)
        cur = w
      }
    }
    if (cur) lines.push(cur)
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    kept[maxLines - 1] = kept[maxLines - 1] + '…'
    return kept
  }
  return lines
}

/** Height drawStack would give these lines (same shrink-to-fit rules), without drawing. */
export function measureStack(rc: RC, lines: Line[], maxWidth: number): number {
  return lines.reduce((sum, l, i) => {
    let k = 1
    if (!l.rule) {
      const w = runsWidth(rc, l.runs, 1)
      const maxW = l.maxWidth ?? maxWidth
      if (w > maxW) k = Math.max(0.55, maxW / w)
    }
    return sum + lineHeight(l, k) + (i > 0 ? (l.gap ?? 0) : 0)
  }, 0)
}
