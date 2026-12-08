import { greyCopy } from './common'
import type { Assets } from './types'

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Could not load ${src}`))
    img.src = src
  })
}

let cached: Promise<Assets> | null = null

export function loadAssets(): Promise<Assets> {
  if (!cached) {
    cached = (async () => {
      const logo = await loadImage('/brand/logo-emblem-transparent.png')
      return { logo, logoGrey: greyCopy(logo) }
    })()
    cached.catch(() => {
      cached = null
    })
  }
  return cached
}

/** Reads a user's photo file into an image element. */
export function fileToImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  return loadImage(url)
}
