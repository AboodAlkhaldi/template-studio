import type { Metadata, Viewport } from 'next'
import { fontVariables } from '@/lib/fonts'
import { THEME_KEY } from '@/lib/theme-key'
import './globals.css'

export const metadata: Metadata = {
  title: 'Födern · Template Studio',
  description: 'Födern Kütahya post templates',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#07110c',
}

// Dark is the default. If someone picked light on this device, switch before the first paint (no flash).
const themeScript = `try{if(localStorage.getItem('${THEME_KEY}')==='light')document.documentElement.dataset.theme='light'}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
