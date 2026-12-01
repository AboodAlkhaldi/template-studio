'use client'

import { useState } from 'react'
import { useLang } from '@/lib/i18n'

export default function LoginPage() {
  const { lang, setLang, t } = useLang()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      if (res.ok) {
        window.location.href = '/'
        return
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error === 'not_configured' ? t('notConfigured') : t('invalid'))
    } catch {
      setError(t('networkError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <img className="logo-full on-dark" src="/brand/logo-full-transparent-dark.png" alt="FÖDERN — جمعية طلبة فلسطين – كوتاهيا · Filistin Öğrencileri Derneği – Kütahya" />
        <img className="logo-full on-light" src="/brand/logo-full-transparent.png" alt="FÖDERN — جمعية طلبة فلسطين – كوتاهيا · Filistin Öğrencileri Derneği – Kütahya" />
        <h1>{t('appTitle')}</h1>
        <div className="login-lang">
          <div className="seg" role="group" aria-label="Language">
            <button type="button" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>
              العربية
            </button>
            <button type="button" aria-pressed={lang === 'tr'} onClick={() => setLang('tr')}>
              Türkçe
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="u">{t('username')}</label>
          <input id="u" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required dir="ltr" />
        </div>
        <div className="field">
          <label htmlFor="p">{t('password')}</label>
          <input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required dir="ltr" />
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? t('loading') : t('login')}
        </button>
      </form>
    </main>
  )
}
