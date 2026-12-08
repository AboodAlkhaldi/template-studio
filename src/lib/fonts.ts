import { Amiri, Cairo, IBM_Plex_Sans, IBM_Plex_Sans_Arabic, Playfair_Display } from 'next/font/google'

// Self-hosted by Next at build time. The canvas renderer uses the same families via `.style.fontFamily`.
export const cairo = Cairo({ weight: ['700', '800', '900'], subsets: ['arabic', 'latin', 'latin-ext'], display: 'swap', variable: '--font-cairo' })
export const amiri = Amiri({ weight: ['400', '700'], subsets: ['arabic', 'latin', 'latin-ext'], display: 'swap', variable: '--font-amiri' })
export const plexAr = IBM_Plex_Sans_Arabic({ weight: ['400', '500', '600', '700'], subsets: ['arabic', 'latin', 'latin-ext'], display: 'swap', variable: '--font-plex-ar' })
export const plex = IBM_Plex_Sans({ weight: ['400', '500', '600', '700'], subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--font-plex' })
export const playfair = Playfair_Display({ weight: ['600', '700', '800'], style: ['normal', 'italic'], subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--font-playfair' })

export const fontVariables = [cairo.variable, amiri.variable, plexAr.variable, plex.variable, playfair.variable].join(' ')
