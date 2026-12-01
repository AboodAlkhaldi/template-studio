import { greyCopy } from './common'
import type { Assets } from './types'

const SHAPES = ['visit', 'invite', 'recap', 'announce', 'congrats', 'eid', 'national', 'condolence']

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
      const [logoOnLight, logoOnDark, green, grey, ...maskImgs] = await Promise.all([
        loadImage('/brand/logo-emblem-transparent.png'),
        loadImage('/brand/logo-emblem-transparent-dark.png'),
        loadImage('/textures/green.jpg'),
        loadImage('/textures/grey.jpg'),
        ...SHAPES.flatMap((s) => [loadImage(`/masks/${s}-post.png`), loadImage(`/masks/${s}-story.png`)]),
      ])
      const masks: Record<string, HTMLImageElement> = {}
      SHAPES.forEach((s, i) => {
        masks[`${s}-post`] = maskImgs[i * 2]
        masks[`${s}-story`] = maskImgs[i * 2 + 1]
      })
      return {
        logoOnLight,
        logoOnDark,
        logoOnLightGrey: greyCopy(logoOnLight),
        logoOnDarkGrey: greyCopy(logoOnDark),
        green,
        grey,
        masks,
      }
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
