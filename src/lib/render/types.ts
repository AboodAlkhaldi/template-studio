export type SizeKey = 'post' | 'story'
export type StyleKey = 'textured' | 'solid'
export type Lang = 'ar' | 'tr'

export const SIZES: Record<SizeKey, { w: number; h: number }> = {
  post: { w: 1080, h: 1350 }, // Instagram feed 4:5 — also used for WhatsApp
  story: { w: 1080, h: 1920 }, // Instagram story 9:16
}

export type Img = HTMLImageElement | HTMLCanvasElement

export interface Assets {
  logoOnLight: HTMLImageElement // transparent emblem, original colours — for light backgrounds
  logoOnDark: HTMLImageElement // transparent emblem, black/grey turned light — for dark backgrounds
  logoOnLightGrey: HTMLCanvasElement // black-and-white copies (condolence)
  logoOnDarkGrey: HTMLCanvasElement
  green: HTMLImageElement
  grey: HTMLImageElement
  masks: Record<string, HTMLImageElement> // "<shape>-<size>"
}

export interface FontFamilies {
  amiri: string
  plex: string
  plexAr: string
  playfair: string
}

export interface Settings {
  city: string // shown as "FÖDERN · <city>"
  handle: string // optional Instagram handle, without "@"
}

export interface PhotoState {
  img: HTMLImageElement | null
  zoom: number // 1 = just covers the frame
  ox: number // offset of the photo centre from the frame centre, in output pixels
  oy: number
}

export const emptyPhoto = (): PhotoState => ({ img: null, zoom: 1, ox: 0, oy: 0 })

export interface Member {
  id: string
  roleAr: string
  roleTr: string
  name: string
  photo: HTMLImageElement | null
  zoom: number // 1 = just covers the photo box
  fx: number // 0..1 horizontal position of the crop (like CSS object-position)
  fy: number // 0..1 vertical position (0.2 keeps faces near the top)
}

export type FileFormat = 'png' | 'jpeg'

/** Which logo version: picked from the photo ('auto'), or forced to the light- or dark-background version. */
export type LogoMode = 'auto' | 'light' | 'dark'

export interface RC {
  logoMode: LogoMode
  ctx: CanvasRenderingContext2D
  W: number
  H: number
  size: SizeKey
  story: boolean
  style: StyleKey
  assets: Assets
  fonts: FontFamilies
  settings: Settings
}
