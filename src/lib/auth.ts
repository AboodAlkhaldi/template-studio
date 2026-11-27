// Single shared login, no database.
// The session cookie holds "<expiry>.<signature>". The signature is an HMAC over the
// expiry and the current password, so changing APP_PASSWORD or AUTH_SECRET in Vercel
// logs everyone out. Uses Web Crypto only, so it runs in the proxy and in route handlers.

export const SESSION_COOKIE = 'ts_session'
export const SESSION_DAYS = 30

const enc = new TextEncoder()

function b64url(bytes: ArrayBuffer): string {
  let bin = ''
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function env() {
  const username = process.env.APP_USERNAME ?? ''
  const password = process.env.APP_PASSWORD ?? ''
  const secret = process.env.AUTH_SECRET ?? ''
  return { username, password, secret, ok: username.length > 0 && password.length > 0 && secret.length >= 32 }
}

export function authConfigured(): boolean {
  return env().ok
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function createSession(): Promise<string | null> {
  const { password, secret, ok } = env()
  if (!ok) return null
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 24 * 3600
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(`${exp}:${password}`))
  return `${exp}.${b64url(sig)}`
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  const { password, secret, ok } = env()
  if (!ok || !token) return false
  const [expStr, sigStr] = token.split('.')
  const exp = Number(expStr)
  if (!Number.isFinite(exp) || exp < Date.now() / 1000 || !sigStr) return false
  const sig = fromB64url(sigStr)
  if (!sig) return false
  return crypto.subtle.verify('HMAC', await hmacKey(secret), sig, enc.encode(`${exp}:${password}`))
}

// Compares both values through SHA-256 so the comparison time does not depend on where they differ.
async function sameText(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))])
  const x = new Uint8Array(ha)
  const y = new Uint8Array(hb)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

export async function checkCredentials(username: string, password: string): Promise<boolean> {
  const e = env()
  if (!e.ok) return false
  const [u, p] = await Promise.all([sameText(username, e.username), sameText(password, e.password)])
  return u && p
}
