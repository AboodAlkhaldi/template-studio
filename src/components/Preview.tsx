'use client'

import { useEffect, useRef } from 'react'
import { coverRect } from '@/lib/render/common'
import { renderPost, type RenderArgs } from '@/lib/render/render'
import { SIZES, type PhotoState } from '@/lib/render/types'
import { photoFrame } from '@/lib/templates'

interface Props extends RenderArgs {
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  onPhoto: (p: PhotoState) => void
}

const MAX_ZOOM = 6

/** Keeps zoom in range and the photo covering its whole frame (W×H = the frame's size). */
export function clampPhoto(p: PhotoState, W: number, H: number): PhotoState {
  if (!p.img) return p
  const zoom = Math.min(MAX_ZOOM, Math.max(1, p.zoom))
  const r = coverRect(p.img.naturalWidth, p.img.naturalHeight, W, H, zoom, p.ox, p.oy)
  return { ...p, zoom, ox: r.ox, oy: r.oy }
}

export default function Preview({ canvasRef, onPhoto, ...args }: Props) {
  const { def, size, values, photo, members, settings, assets, fonts } = args
  const { w: W } = SIZES[size]
  const frame = photoFrame(def, size)
  const fw = frame.w
  const fh = frame.h
  const photoRef = useRef(photo)
  photoRef.current = photo
  const onPhotoRef = useRef(onPhoto)
  onPhotoRef.current = onPhoto

  // Draw
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    renderPost(c, { def, size, values, photo, members, settings, assets, fonts })
  }, [canvasRef, def, size, values, photo, members, settings, assets, fonts])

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
        onPhotoRef.current(clampPhoto({ ...p, ox: p.ox + (e.clientX - prev.x) * k, oy: p.oy + (e.clientY - prev.y) * k }, fw, fh))
      } else if (pointers.size === 2 && pinchStart > 0) {
        onPhotoRef.current(clampPhoto({ ...p, zoom: zoomStart * (dist() / pinchStart) }, fw, fh))
      }
    }
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinchStart = 0
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const p = photoRef.current
      onPhotoRef.current(clampPhoto({ ...p, zoom: p.zoom * Math.exp(-e.deltaY * 0.0015) }, fw, fh))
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
  }, [canvasRef, movable, W, fw, fh])

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={SIZES[size].h}
      role="img"
      aria-label={def.label.ar}
      style={{ touchAction: movable ? 'none' : 'auto', cursor: movable ? 'grab' : 'default', aspectRatio: `${W} / ${SIZES[size].h}` }}
    />
  )
}
