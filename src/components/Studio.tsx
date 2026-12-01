'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Preview, { clampPhoto } from './Preview'
import { amiri, playfair, plex, plexAr } from '@/lib/fonts'
import { useLang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { fileToImage, loadAssets } from '@/lib/render/assets'
import { emptyPhoto, SIZES, type Assets, type FontFamilies, type LogoMode, type Member, type PhotoState, type Settings, type SizeKey, type StyleKey } from '@/lib/render/types'
import { defaultValues, missingFields, templateById, TEMPLATES, type Values } from '@/lib/templates'

const SETTINGS_KEY = 'ts_settings'
const DEFAULT_SETTINGS: Settings = { city: 'Kütahya', handle: '' }

let memberSeq = 0
const newMember = (roleAr = '', roleTr = ''): Member => ({ id: `m${++memberSeq}`, roleAr, roleTr, name: '', photo: null })

// Roles from the current Kütahya team post; names are left empty on purpose.
const defaultMembers = (): Member[] => [
  newMember('ممثل المدينة', 'Şehir Temsilcisi'),
  newMember('نائب الممثل', 'Temsilci Yardımcısı'),
  newMember('لجنة الإعلام والتوثيق', 'Medya ve Belgeleme Komitesi'),
  newMember('مسؤولة الطالبات', 'Kız Öğrenciler Sorumlusu'),
]

const FONTS: FontFamilies = {
  amiri: amiri.style.fontFamily,
  plex: plex.style.fontFamily,
  plexAr: plexAr.style.fontFamily,
  playfair: playfair.style.fontFamily,
}

async function loadFonts() {
  const probes = [
    `700 40px ${FONTS.amiri}`,
    `400 20px ${FONTS.plex}`,
    `600 20px ${FONTS.plex}`,
    `700 20px ${FONTS.plex}`,
    `400 20px ${FONTS.plexAr}`,
    `600 20px ${FONTS.plexAr}`,
    `700 20px ${FONTS.plexAr}`,
    `600 20px ${FONTS.playfair}`,
    `700 20px ${FONTS.playfair}`,
    `italic 600 20px ${FONTS.playfair}`,
  ]
  await Promise.all(probes.map((p) => document.fonts.load(p, 'عربي ÇĞİÖŞÜ çğıöşü')))
  await document.fonts.ready
}

export default function Studio() {
  const { lang, setLang, t } = useLang()
  const { theme, setTheme } = useTheme()
  const [assets, setAssets] = useState<Assets | null>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const [tid, setTid] = useState('visit')
  const [size, setSize] = useState<SizeKey>('post')
  const [style, setStyle] = useState<StyleKey>('textured')
  const [logoMode, setLogoMode] = useState<LogoMode>('auto')
  const [values, setValues] = useState<Record<string, Values>>(() => Object.fromEntries(TEMPLATES.map((d) => [d.id, defaultValues(d)])))
  const [photos, setPhotos] = useState<Record<string, PhotoState>>({})
  const [members, setMembers] = useState<Member[]>(defaultMembers)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [showSettings, setShowSettings] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const [photoError, setPhotoError] = useState(false)
  const [canShare, setCanShare] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const def = templateById(tid)
  const v = values[tid]
  const photo = photos[tid] ?? emptyPhoto()
  const { w: W, h: H } = SIZES[size]

  useEffect(() => {
    loadAssets().then(setAssets, () => setLoadError(true))
    loadFonts().then(
      () => setFontsReady(true),
      () => setFontsReady(true), // fall back to system fonts rather than block
    )
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null
      if (saved) setSettings({ ...DEFAULT_SETTINGS, ...saved })
    } catch {
      /* ignore bad saved settings */
    }
    try {
      const probe = new File([new Blob(['x'])], 'x.png', { type: 'image/png' })
      setCanShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanShare(false)
    }
  }, [])

  useEffect(() => setMissing([]), [tid])

  const saveSettings = (s: Settings) => {
    setSettings(s)
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  }

  const setPhoto = useCallback((p: PhotoState) => setPhotos((all) => ({ ...all, [tid]: p })), [tid])

  // Switching post ↔ story keeps the photo but re-clamps it to the new frame.
  useEffect(() => {
    setPhotos((all) => {
      const p = all[tid]
      if (!p?.img) return all
      return { ...all, [tid]: clampPhoto(p, W, H) }
    })
  }, [size, tid, W, H])

  async function pickPhoto(file: File | undefined) {
    if (!file) return
    setPhotoError(false)
    try {
      const img = await fileToImage(file)
      setPhoto({ img, zoom: 1, ox: 0, oy: 0 })
      setMissing([])
    } catch {
      setPhotoError(true)
    }
  }

  const setField = (key: string, value: string) => {
    setValues((all) => ({ ...all, [tid]: { ...all[tid], [key]: value } }))
    setMissing([])
  }

  // ----- team members -----
  const updateMember = (id: string, patch: Partial<Member>) => {
    setMembers((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)))
    setMissing([])
  }
  const moveMember = (i: number, d: -1 | 1) =>
    setMembers((ms) => {
      const j = i + d
      if (j < 0 || j >= ms.length) return ms
      const copy = [...ms]
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
      return copy
    })
  async function memberPhoto(id: string, file: File | undefined) {
    if (!file) return
    try {
      updateMember(id, { photo: await fileToImage(file) })
    } catch {
      setPhotoError(true)
    }
  }

  // ----- export -----
  function fileName() {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    return `fodern-${tid}-${size}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.png`
  }

  function check(): boolean {
    const miss = missingFields(def, v, photo, members)
    setMissing(miss)
    return miss.length === 0
  }

  function toBlob(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const c = canvasRef.current
      if (!c) return resolve(null)
      c.toBlob((b) => resolve(b), 'image/png')
    })
  }

  async function download() {
    if (!check()) return
    const blob = await toBlob()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName()
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  async function share() {
    if (!check()) return
    const blob = await toBlob()
    if (!blob) return
    const file = new File([blob], fileName(), { type: 'image/png' })
    try {
      await navigator.share({ files: [file] })
    } catch {
      /* user closed the share sheet */
    }
  }

  async function logout() {
    await fetch('/api/logout', { method: 'POST' })
    window.location.href = '/login'
  }

  const missingLabels = missing.map((k) => {
    if (k === 'photo') return t('photo')
    if (k === 'members') return t('members')
    if (k.startsWith('member')) return `${t('member')} ${k.slice(6)}`
    return def.fields.find((f) => f.key === k)?.label[lang] ?? k
  })

  const ready = assets && fontsReady

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <img src="/brand/logo-emblem-transparent-dark.png" alt="" />
          <span>{t('appTitle')}</span>
        </div>
        <div className="seg" role="group" aria-label="Language">
          <button type="button" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>
            ع
          </button>
          <button type="button" aria-pressed={lang === 'tr'} onClick={() => setLang('tr')}>
            TR
          </button>
        </div>
        <button
          type="button"
          className="ghost icon-btn"
          aria-label={theme === 'dark' ? t('themeLight') : t('themeDark')}
          title={theme === 'dark' ? t('themeLight') : t('themeDark')}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>
        <button type="button" className="ghost" onClick={() => setShowSettings(true)}>
          {t('settings')}
        </button>
        <button type="button" className="ghost" onClick={logout}>
          {t('logout')}
        </button>
      </header>

      <nav className="picker" aria-label={t('chooseTemplate')}>
        {TEMPLATES.map((d) => (
          <button key={d.id} type="button" aria-pressed={d.id === tid} onClick={() => setTid(d.id)}>
            <span>{d.label[lang]}</span>
            <small>{d.label[lang === 'ar' ? 'tr' : 'ar']}</small>
          </button>
        ))}
      </nav>

      <main className="workspace">
        <section className="preview-col">
          <div className="preview-frame">
            {loadError ? (
              <p className="center-msg">{t('loadError')}</p>
            ) : ready ? (
              <Preview
                canvasRef={canvasRef}
                def={def}
                size={size}
                style={style}
                logoMode={logoMode}
                values={v}
                photo={photo}
                members={members}
                settings={settings}
                assets={assets}
                fonts={FONTS}
                onPhoto={setPhoto}
              />
            ) : (
              <p className="center-msg">{t('loading')}</p>
            )}
          </div>
          {def.photo !== 'none' && photo.img && <p className="hint">{t('dragHint')}</p>}
        </section>

        <section className="panel">
          <div className="card">
            <h2>{t('size')}</h2>
            <div className="choice" role="group" aria-label={t('size')}>
              <button type="button" aria-pressed={size === 'post'} onClick={() => setSize('post')}>
                {t('post')}
              </button>
              <button type="button" aria-pressed={size === 'story'} onClick={() => setSize('story')}>
                {t('story')}
              </button>
            </div>
            <h2>{t('background')}</h2>
            <div className="choice" role="group" aria-label={t('background')}>
              <button type="button" aria-pressed={style === 'textured'} onClick={() => setStyle('textured')}>
                {t('textured')}
              </button>
              <button type="button" aria-pressed={style === 'solid'} onClick={() => setStyle('solid')}>
                {t('solid')}
              </button>
            </div>
            <h2>{t('logo')}</h2>
            <div className="choice" role="group" aria-label={t('logo')}>
              <button type="button" aria-pressed={logoMode === 'auto'} onClick={() => setLogoMode('auto')}>
                {t('logoAuto')}
              </button>
              <button type="button" aria-pressed={logoMode === 'light'} onClick={() => setLogoMode('light')}>
                {t('logoLight')}
              </button>
              <button type="button" aria-pressed={logoMode === 'dark'} onClick={() => setLogoMode('dark')}>
                {t('logoDark')}
              </button>
            </div>
            <p className="hint" style={{ textAlign: 'start' }}>
              {t('logoHint')}
            </p>
          </div>

          {def.photo !== 'none' && (
            <div className="card">
              <h2>{def.photo === 'optional' ? t('photoOptional') : t('photo')}</h2>
              <div className="row">
                <label className="btn file-btn">
                  {photo.img ? t('changePhoto') : t('choosePhoto')}
                  <input type="file" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                </label>
                {photo.img && (
                  <>
                    <button type="button" className="btn" onClick={() => setPhoto({ ...photo, zoom: 1, ox: 0, oy: 0 })}>
                      {t('reset')}
                    </button>
                    {def.photo === 'optional' && (
                      <button type="button" className="btn danger" onClick={() => setPhoto(emptyPhoto())}>
                        {t('removePhoto')}
                      </button>
                    )}
                  </>
                )}
              </div>
              {photo.img && (
                <div className="zoom">
                  <label htmlFor="zoom">{t('zoom')}</label>
                  <input
                    id="zoom"
                    type="range"
                    min={1}
                    max={4}
                    step={0.01}
                    value={Math.min(4, photo.zoom)}
                    onChange={(e) => setPhoto(clampPhoto({ ...photo, zoom: Number(e.target.value) }, W, H))}
                  />
                </div>
              )}
              {photoError && <p className="error">{t('photoError')}</p>}
            </div>
          )}

          <div className="card">
            <h2>{t('texts')}</h2>
            {def.fields.map((f) => {
              const id = `f-${tid}-${f.key}`
              const val = v[f.key] ?? ''
              return (
                <div className="field" key={id}>
                  <label htmlFor={id}>
                    {f.label[lang]} {!f.required && <span className="opt">({t('optional')})</span>}
                  </label>
                  {f.multiline ? (
                    <textarea id={id} dir={f.dir} maxLength={f.max} value={val} onChange={(e) => setField(f.key, e.target.value)} />
                  ) : (
                    <input id={id} dir={f.dir} maxLength={f.max} value={val} onChange={(e) => setField(f.key, e.target.value)} />
                  )}
                  <span className="counter">
                    {val.length}/{f.max}
                  </span>
                </div>
              )
            })}
          </div>

          {def.team && (
            <div className="card">
              <h2>{t('members')}</h2>
              <p className="hint" style={{ textAlign: 'start' }}>
                {t('teamHint')}
              </p>
              {members.map((m, i) => (
                <div className="member" key={m.id}>
                  {m.photo ? <img className="thumb" src={m.photo.src} alt="" /> : <div className="thumb" aria-hidden="true" />}
                  <div className="fields">
                    <div className="field">
                      <label htmlFor={`${m.id}-ra`}>{t('roleAr')}</label>
                      <input id={`${m.id}-ra`} dir="rtl" maxLength={30} value={m.roleAr} onChange={(e) => updateMember(m.id, { roleAr: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`${m.id}-rt`}>
                        {t('roleTr')} <span className="opt">({t('optional')})</span>
                      </label>
                      <input id={`${m.id}-rt`} dir="ltr" maxLength={34} value={m.roleTr} onChange={(e) => updateMember(m.id, { roleTr: e.target.value })} />
                    </div>
                    <div className="field">
                      <label htmlFor={`${m.id}-n`}>{t('name')}</label>
                      <input id={`${m.id}-n`} dir="rtl" maxLength={26} value={m.name} onChange={(e) => updateMember(m.id, { name: e.target.value })} />
                    </div>
                  </div>
                  <div className="actions">
                    <label className="btn file-btn">
                      {m.photo ? t('changePhoto') : t('choosePhoto')}
                      <input type="file" accept="image/*" onChange={(e) => memberPhoto(m.id, e.target.files?.[0])} />
                    </label>
                    <button type="button" className="btn" disabled={i === 0} onClick={() => moveMember(i, -1)}>
                      {t('up')}
                    </button>
                    <button type="button" className="btn" disabled={i === members.length - 1} onClick={() => moveMember(i, 1)}>
                      {t('down')}
                    </button>
                    <button type="button" className="btn danger" onClick={() => setMembers((ms) => ms.filter((x) => x.id !== m.id))}>
                      {t('remove')}
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" className="btn" disabled={members.length >= 11} onClick={() => setMembers((ms) => [...ms, newMember()])}>
                {t('addMember')}
              </button>
            </div>
          )}

          <div className="actionbar">
            {missing.length > 0 && (
              <p className="error" role="alert">
                {t('missing')} {missingLabels.join('، ')}
              </p>
            )}
            <div className="row">
              <button type="button" className="btn primary" disabled={!ready} onClick={download}>
                {t('download')}
              </button>
              {canShare && (
                <button type="button" className="btn" disabled={!ready} onClick={share}>
                  {t('share')}
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {showSettings && (
        <div className="dialog-backdrop" role="presentation" onClick={() => setShowSettings(false)}>
          <div className="card dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="settings-title">{t('settings')}</h2>
            <div className="field">
              <label htmlFor="s-city">{t('city')}</label>
              <input id="s-city" dir="ltr" maxLength={20} value={settings.city} onChange={(e) => saveSettings({ ...settings, city: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="s-handle">{t('handle')}</label>
              <input id="s-handle" dir="ltr" maxLength={30} placeholder="@"value={settings.handle} onChange={(e) => saveSettings({ ...settings, handle: e.target.value })} />
            </div>
            <p className="hint" style={{ textAlign: 'start' }}>
              {t('settingsNote')}
            </p>
            <button type="button" className="btn primary" onClick={() => setShowSettings(false)}>
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
