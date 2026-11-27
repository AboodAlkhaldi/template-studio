import { NextResponse, type NextRequest } from 'next/server'
import { SESSION_COOKIE, verifySession } from '@/lib/auth'

// Every page and API route needs the team login, except the login page itself.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === '/login' || pathname === '/api/login') return NextResponse.next()

  const ok = await verifySession(request.cookies.get(SESSION_COOKIE)?.value)
  if (ok) return NextResponse.next()

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  return NextResponse.redirect(new URL('/login', request.url))
}

export const config = {
  // Static build files and the public brand assets don't need the login check.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|brand/|textures/|masks/).*)'],
}
