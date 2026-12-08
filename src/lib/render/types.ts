export type SizeKey = 'post' | 'story'
export type Lang = 'ar' | 'tr'

export const SIZES: Record<SizeKey, { w: number; h: number }> = {
  post: { w: 1080, h: 1350 }, // Instagram feed 4:5 — also used for WhatsApp
  story: { w: 1080, h: 1920 }, // Instagram story 9:16
}

export type Img = HTMLImageElement | HTMLCanvasElement

export interface Assets {
  logo: HTMLImageElement // transparent emblem, original colours (every post has a light background)
  logoGrey: HTMLCanvasElement // black-and-white copy (condolence)
}

export interface FontFamilies {
  cairo: string
  amiri: string
  plex: string
  plexAr: string
  playfair: string
}

export interface Settings {
  city: string // Latin city name: "FÖDERN · <city>", "… Derneği – <city>"
  cityAr: string // Arabic city name: "جمعية طلبة فلسطين – <cityAr>"
  handle: string // optional Instagram handle, without "@"
  sloganAr: string // optional team slogan, shown in the footer
  sloganTr: string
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

export interface RC {
  ctx: CanvasRenderingContext2D
  W: number
  H: number
  size: SizeKey
  story: boolean
  assets: Assets
  fonts: FontFamilies
  settings: Settings
}
