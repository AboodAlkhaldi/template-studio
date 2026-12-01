'use client'

import { useEffect, useRef } from 'react'
import { boxCrop } from '@/lib/render/common'
import type { Member } from '@/lib/render/types'

// Same shape as the photo box in the team chart (width : height = 1 : 0.8).
const W = 160
const H = 128

/** Small crop editor for one team member: drag to move the photo, slider to zoom. */
export default function MemberCrop({ member, onChange, zoomLabel }: { member: Member; onChange: (p: Partial<Member>) => void; zoomLabel: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  const mRef = useRef(member)
  mRef.current = member
  const cbRef = useRef(onChange)
  cbRef.current = onChange

  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.clearRect(0, 0, W, H)
    if (!member.photo) {
      ctx.fillStyle = '#8A8A86'
      ctx.fillRect(0, 0, W, H)
      return
    }
    const r = boxCrop(member.photo.naturalWidth, member.photo.naturalHeight, W, H, member)
    ctx.drawImage(member.photo, r.dx, r.dy, r.dw, r.dh)
  }, [member])

  useEffect(() => {
    const c = ref.current
    if (!c || !member.photo) return
    let last: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      last = { x: e.clientX, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (!last) return
      e.preventDefault()
      const m = mRef.current
      if (!m.photo) return
      const k = W / c.getBoundingClientRect().width
      const r = boxCrop(m.photo.naturalWidth, m.photo.naturalHeight, W, H, m)
      const spareX = r.dw - W
      const spareY = r.dh - H
      // dragging right moves the photo right, i.e. shows more of its left side
      const fx = spareX > 0 ? m.fx - ((e.clientX - last.x) * k) / spareX : m.fx
      const fy = spareY > 0 ? m.fy - ((e.clientY - last.y) * k) / spareY : m.fy
      last = { x: e.clientX, y: e.clientY }
      cbRef.current({ fx: Math.min(1, Math.max(0, fx)), fy: Math.min(1, Math.max(0, fy)) })
    }
    const up = () => {
      last = null
    }
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    return () => {
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
    }
  }, [member.photo])

  return (
    <div className="member-crop">
      <canvas
        ref={ref}
        width={W}
        height={H}
        className="thumb"
        style={{ touchAction: member.photo ? 'none' : 'auto', cursor: member.photo ? 'grab' : 'default' }}
        aria-hidden="true"
      />
      {member.photo && (
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={member.zoom}
          aria-label={zoomLabel}
          onChange={(e) => cbRef.current({ zoom: Number(e.target.value) })}
        />
      )}
    </div>
  )
}
