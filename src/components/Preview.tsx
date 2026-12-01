'use client'

import { useEffect, useRef } from 'react'
import { coverRect } from '@/lib/render/common'
import { SIZES, type Assets, type FontFamilies, type LogoMode, type Member, type PhotoState, type Settings, type SizeKey, type StyleKey } from '@/lib/render/types'
import type { TemplateDef, Values } from '@/lib/templates'

interface Props {
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  def: TemplateDef
  size: SizeKey
  style: StyleKey
  logoMode: LogoMode
  values: Values
  photo: PhotoState
  members: Member[]
  settings: Settings
  assets: Assets
  fonts: FontFamilies
  onPhoto: (p: PhotoState) => void
}

const MAX_ZOOM = 6

/** Keeps zoom in range and the photo covering the whole frame. */
export function clampPhoto(p: PhotoState, W: number, H: number): PhotoState {
  if (!p.img) return p
  const zoom = Math.min(MAX_ZOOM, Math.max(1, p.zoom))
  const r = coverRect(p.img.naturalWidth, p.img.naturalHeight, W, H, zoom, p.ox, p.oy)
  return { ...p, zoom, ox: r.ox, oy: r.oy }
}

export default function Preview({ canvasRef, def, size, style, logoMode, values, photo, members, settings, assets, fonts, onPhoto }: Props) {
  const { w: W, h: H } = SIZES[size]
  const photoRef = useRef(photo)
  photoRef.current = photo
  const onPhotoRef = useRef(onPhoto)
  onPhotoRef.current = onPhoto

  // Draw
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    if (c.width !== W) c.width = W
    if (c.height !== H) c.height = H
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.save()
    ctx.clearRect(0, 0, W, H)
    def.draw({ ctx, W, H, size, story: size === 'story', style, logoMode, assets, fonts, settings }, values, photo, members)
    ctx.restore()
  }, [canvasRef, def, size, style, logoMode, values, photo, members, settings, assets, fonts, W, H])

  // Drag / pinch / wheel to position the photo
  const movable = def.photo !== 'none' && !!photo.img
  useEffect(() => {
    const c = canvasRef.current
    if (!c || !movable) return
    const pointers = new Map<number, { x: number; y: number }>()
    let pinchStart = 0
    let zoomStart = 1

    const scale = () => W / c.getBoundingClientRect().width
    const dist = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        pinchStart = dist()
        zoomStart = photoRef.current.zoom
      }
    }
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      e.preventDefault()
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const p = photoRef.current
      if (pointers.size === 1) {
        const k = scale()
        onPhotoRef.current(clampPhoto({ ...p, ox: p.ox + (e.clientX - prev.x) * k, oy: p.oy + (e.clientY - prev.y) * k }, W, H))
      } else if (pointers.size === 2 && pinchStart > 0) {
        onPhotoRef.current(clampPhoto({ ...p, zoom: zoomStart * (dist() / pinchStart) }, W, H))
      }
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinchStart = 0
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = photoRef.current
      onPhotoRef.current(clampPhoto({ ...p, zoom: p.zoom * Math.exp(-e.deltaY * 0.0015) }, W, H))
    }

    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('wheel', wheel, { passive: false })
    return () => {
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
      c.removeEventListener('wheel', wheel)
    }
  }, [canvasRef, movable, W, H])

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      role="img"
      aria-label={def.label.ar}
      style={{ touchAction: movable ? 'none' : 'auto', cursor: movable ? 'grab' : 'default', aspectRatio: `${W} / ${H}` }}
    />
  )
}
