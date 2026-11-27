import { NextResponse } from 'next/server'
import { authConfigured, checkCredentials, createSession, SESSION_COOKIE, SESSION_DAYS } from '@/lib/auth'

export async function POST(request: Request) {
  if (!authConfigured()) {
    return NextResponse.json({ error: 'not_configured' }, { status: 500 })
  }
  let body: { username?: unknown; password?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const username = typeof body.username === 'string' ? body.username : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!(await checkCredentials(username, password))) {
    // Small fixed delay slows down password guessing a little (there is no database to count attempts).
    await new Promise((r) => setTimeout(r, 700))
    return NextResponse.json({ error: 'invalid' }, { status: 401 })
  }

  const token = await createSession()
  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, token ?? '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600,
  })
  return res
}
