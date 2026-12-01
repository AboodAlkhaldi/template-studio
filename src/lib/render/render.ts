import { SIZES, type Assets, type FileFormat, type FontFamilies, type LogoMode, type Member, type PhotoState, type Settings, type SizeKey, type StyleKey } from './types'
import type { TemplateDef, Values } from '../templates'

export interface RenderArgs {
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
}

/** Draws one post onto a canvas at its real output size. Used by the preview, exports and thumbnails. */
export function renderPost(canvas: HTMLCanvasElement, a: RenderArgs) {
  const { w: W, h: H } = SIZES[a.size]
  if (canvas.width !== W) canvas.width = W
  if (canvas.height !== H) canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.clearRect(0, 0, W, H)
  a.def.draw(
    { ctx, W, H, size: a.size, story: a.size === 'story', style: a.style, logoMode: a.logoMode, assets: a.assets, fonts: a.fonts, settings: a.settings },
    a.values,
    a.photo,
    a.members,
  )
  ctx.restore()
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: FileFormat): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), format === 'jpeg' ? 'image/jpeg' : 'image/png', 0.92))
}
