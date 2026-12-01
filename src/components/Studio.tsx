'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import MemberCrop from './MemberCrop'
import Preview, { clampPhoto } from './Preview'
import { amiri, playfair, plex, plexAr } from '@/lib/fonts'
import { useLang } from '@/lib/i18n'
import { useTheme } from '@/lib/theme'
import { fileToImage, loadAssets } from '@/lib/render/assets'
import { canvasToBlob, renderPost, type RenderArgs } from '@/lib/render/render'
import {
  emptyPhoto,
  SIZES,
  type Assets,
  type FileFormat,
  type FontFamilies,
  type LogoMode,
  type Member,
  type PhotoState,
  type Settings,
  type SizeKey,
  type StyleKey,
} from '@/lib/render/types'
import { defaultValues, missingFields, RECAP_SLIDE, templateById, TEMPLATES, type Values } from '@/lib/templates'

const SETTINGS_KEY = 'ts_settings'
const DRAFT_KEY = 'ts_draft_v1'
const DEFAULT_SETTINGS: Settings = { city: 'Kütahya', handle: '' }
const MAX_SLIDES = 9 // extra photos after the first → at most 10 images per carousel

let memberSeq = 0
const newMember = (roleAr = '', roleTr = '', name = ''): Member => ({ id: `m${++memberSeq}`, roleAr, roleTr, name, photo: null, zoom: 1, fx: 0.5, fy: 0.2 })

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

/** What is remembered on this device between visits. Photos are not stored (too large). */
interface Draft {
  tid: string
  size: SizeKey
  style: StyleKey
  logoMode: LogoMode
  format: FileFormat
  values: Record<string, Values>
  members: { roleAr: string; roleTr: string; name: string }[]
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
  const [format, setFormat] = useState<FileFormat>('png')
  const [values, setValues] = useState<Record<string, Values>>(() => Object.fromEntries(TEMPLATES.map((d) => [d.id, defaultValues(d)])))
  const [photos, setPhotos] = useState<Record<string, PhotoState>>({})
  const [slides, setSlides] = useState<PhotoState[]>([]) // recap carousel: photos after the first
  const [active, setActive] = useState(0) // 0 = first slide (the recap design), 1.. = extra slides
  const [members, setMembers] = useState<Member[]>(defaultMembers)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [showSettings, setShowSettings] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const [photoError, setPhotoError] = useState(false)
  const [canShare, setCanShare] = useState(false)
  const [busy, setBusy] = useState(false)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hydrated = useRef(false)

  const def = templateById(tid)
  const v = values[tid]
  const isCarousel = tid === 'recap' && slides.length > 0
  const onSlide = tid === 'recap' && active > 0 && active <= slides.length
  const mainPhoto = photos[tid] ?? emptyPhoto()
  const photo = onSlide ? slides[active - 1] : mainPhoto
  const { w: W, h: H } = SIZES[size]

  // ----- load assets, fonts, saved settings and draft -----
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
      const d = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null
      if (d) {
        if (d.tid && TEMPLATES.some((x) => x.id === d.tid)) setTid(d.tid)
        if (d.size === 'post' || d.size === 'story') setSize(d.size)
        if (d.style === 'textured' || d.style === 'solid') setStyle(d.style)
        if (d.logoMode === 'auto' || d.logoMode === 'light' || d.logoMode === 'dark') setLogoMode(d.logoMode)
        if (d.format === 'png' || d.format === 'jpeg') setFormat(d.format)
        if (d.values) {
          setValues((cur) => {
            const next = { ...cur }
            for (const x of TEMPLATES) if (d.values?.[x.id]) next[x.id] = { ...cur[x.id], ...d.values[x.id] }
            return next
          })
        }
        if (Array.isArray(d.members) && d.members.length) {
          setMembers(d.members.map((m) => newMember(String(m.roleAr ?? ''), String(m.roleTr ?? ''), String(m.name ?? ''))))
        }
      }
    } catch {
      /* ignore a broken draft */
    }
    hydrated.current = true
    try {
      const probe = new File([new Blob(['x'])], 'x.png', { type: 'image/png' })
      setCanShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanShare(false)
    }
  }, [])

  // ----- remember text and choices on this device -----
  useEffect(() => {
    if (!hydrated.current) return
    const id = setTimeout(() => {
      const draft: Draft = { tid, size, style, logoMode, format, values, members: members.map(({ roleAr, roleTr, name }) => ({ roleAr, roleTr, name })) }
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
      } catch {
        /* storage full or blocked — not critical */
      }
    }, 400)
    return () => clearTimeout(id)
  }, [tid, size, style, logoMode, format, values, members])

  useEffect(() => {
    setMissing([])
    setActive(0)
  }, [tid])

  const saveSettings = (s: Settings) => {
    setSettings(s)
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  }

  /** Updates whichever photo is on screen: the template's photo, or the selected carousel slide. */
  const setPhoto = useCallback(
    (p: PhotoState) => {
      if (tid === 'recap' && active > 0) setSlides((all) => all.map((s, i) => (i === active - 1 ? p : s)))
      else setPhotos((all) => ({ ...all, [tid]: p }))
    },
    [tid, active],
  )

  // Switching post ↔ story keeps the photos but re-clamps them to the new frame.
  useEffect(() => {
    setPhotos((all) => {
      const p = all[tid]
      if (!p?.img) return all
      return { ...all, [tid]: clampPhoto(p, W, H) }
    })
    setSlides((all) => all.map((s) => clampPhoto(s, W, H)))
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

  async function addSlides(files: FileList | null) {
    if (!files?.length) return
    setPhotoError(false)
    const room = MAX_SLIDES - slides.length
    const picked = Array.from(files).slice(0, Math.max(0, room))
    const loaded: PhotoState[] = []
    for (const f of picked) {
      try {
        loaded.push({ img: await fileToImage(f), zoom: 1, ox: 0, oy: 0 })
      } catch {
        setPhotoError(true)
      }
    }
    if (loaded.length) setSlides((all) => [...all, ...loaded])
  }

  function removeSlide(i: number) {
    setSlides((all) => all.filter((_, j) => j !== i))
    setActive(0)
  }

  const setField = (key: string, value: string) => {
    setValues((all) => ({ ...all, [tid]: { ...all[tid], [key]: value } }))
    setMissing([])
  }

  const resetTexts = () => {
    setValues((all) => ({ ...all, [tid]: defaultValues(def) }))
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
      updateMember(id, { photo: await fileToImage(file), zoom: 1, fx: 0.5, fy: 0.2 })
    } catch {
      setPhotoError(true)
    }
  }

  // ----- thumbnails for the template picker -----
  useEffect(() => {
    if (!assets || !fontsReady) return
    const big = document.createElement('canvas')
    const small = document.createElement('canvas')
    small.width = 96
    small.height = 120
    const g = small.getContext('2d')
    if (!g) return
    const out: Record<string, string> = {}
    for (const d of TEMPLATES) {
      renderPost(big, { def: d, size: 'post', style, logoMode: 'auto', values: defaultValues(d), photo: emptyPhoto(), members: defaultMembers(), settings, assets, fonts: FONTS })
      g.drawImage(big, 0, 0, small.width, small.height)
      out[d.id] = small.toDataURL('image/jpeg', 0.8)
    }
    setThumbs(out)
  }, [assets, fontsReady, style, settings])

  // ----- export -----
  function fileBase() {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    return `fodern-${tid}-${size}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
  }

  function check(): boolean {
    const miss = missingFields(def, v, mainPhoto, members)
    setMissing(miss)
    return miss.length === 0
  }

  /** Renders every image to export: one, or every slide of a recap carousel (in order). */
  async function buildFiles(): Promise<File[]> {
    if (!assets) return []
    const common: Omit<RenderArgs, 'def' | 'values' | 'photo'> = { size, style, logoMode, members, settings, assets, fonts: FONTS }
    const ext = format === 'jpeg' ? 'jpg' : 'png'
    const type = format === 'jpeg' ? 'image/jpeg' : 'image/png'
    const base = fileBase()
    const c = document.createElement('canvas')
    const files: File[] = []
    renderPost(c, { ...common, def, values: v, photo: mainPhoto })
    const first = await canvasToBlob(c, format)
    if (!first) return []
    if (!isCarousel) return [new File([first], `${base}.${ext}`, { type })]
    const total = slides.length + 1
    files.push(new File([first], `${base}-1.${ext}`, { type }))
    for (let i = 0; i < slides.length; i++) {
      renderPost(c, { ...common, def: RECAP_SLIDE, values: { index: String(i + 2), total: String(total) }, photo: slides[i] })
      const b = await canvasToBlob(c, format)
      if (b) files.push(new File([b], `${base}-${i + 2}.${ext}`, { type }))
    }
    return files
  }

  async function download() {
    if (!check()) return
    setBusy(true)
    try {
      const files = await buildFiles()
      for (const f of files) {
        const url = URL.createObjectURL(f)
        const a = document.createElement('a')
        a.href = url
        a.download = f.name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 15000)
        if (files.length > 1) await pause(500) // browsers drop rapid back-to-back downloads
      }
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!check()) return
    setBusy(true)
    try {
      const files = await buildFiles()
      if (files.length) await navigator.share({ files })
    } catch {
      /* user closed the share sheet */
    } finally {
      setBusy(false)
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
  const exportCount = isCarousel ? slides.length + 1 : 1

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
            {thumbs[d.id] ? <img src={thumbs[d.id]} alt="" /> : <span className="thumb-ph" aria-hidden="true" />}
            <span>{d.label[lang]}</span>
            <small>{d.label[lang === 'ar' ? 'tr' : 'ar']}</small>
          </button>
        ))}
      </nav>

      <main className="workspace">
        <section className="preview-col">
          {tid === 'recap' && slides.length > 0 && (
            <div className="slides" role="group" aria-label={t('carousel')}>
              {[mainPhoto, ...slides].map((_, i) => (
                <button key={i} type="button" aria-pressed={active === i} onClick={() => setActive(i)}>
                  {i === 0 ? `1 · ${t('main')}` : i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="preview-frame">
            {loadError ? (
              <p className="center-msg">{t('loadError')}</p>
            ) : ready ? (
              <Preview
                canvasRef={canvasRef}
                def={onSlide ? RECAP_SLIDE : def}
                size={size}
                style={style}
                logoMode={logoMode}
                values={onSlide ? { index: String(active + 1), total: String(slides.length + 1) } : v}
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
            <h2>{t('format')}</h2>
            <div className="choice" role="group" aria-label={t('format')}>
              <button type="button" aria-pressed={format === 'png'} onClick={() => setFormat('png')}>
                {t('formatPng')}
              </button>
              <button type="button" aria-pressed={format === 'jpeg'} onClick={() => setFormat('jpeg')}>
                {t('formatJpeg')}
              </button>
            </div>
          </div>

          {def.photo !== 'none' && (
            <div className="card">
              <h2>{def.photo === 'optional' ? t('photoOptional') : onSlide ? `${t('slide')} ${active + 1}` : t('photo')}</h2>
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
                    {onSlide && (
                      <button type="button" className="btn danger" onClick={() => removeSlide(active - 1)}>
                        {t('removeSlide')}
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
              {tid === 'recap' && (
                <>
                  <h2>{t('carousel')}</h2>
                  <p className="hint" style={{ textAlign: 'start' }}>
                    {t('carouselHint')}
                  </p>
                  <div className="row">
                    <label className="btn file-btn" aria-disabled={slides.length >= MAX_SLIDES}>
                      {t('addSlides')} ({slides.length}/{MAX_SLIDES})
                      <input type="file" accept="image/*" multiple disabled={slides.length >= MAX_SLIDES} onChange={(e) => addSlides(e.target.files)} />
                    </label>
                  </div>
                </>
              )}
              {photoError && <p className="error">{t('photoError')}</p>}
            </div>
          )}

          <div className="card">
            <div className="card-head">
              <h2>{t('texts')}</h2>
              <button type="button" className="link-btn" onClick={resetTexts}>
                {t('resetTexts')}
              </button>
            </div>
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
            <p className="hint" style={{ textAlign: 'start' }}>
              {t('draftNote')}
            </p>
          </div>

          {def.team && (
            <div className="card">
              <h2>{t('members')}</h2>
              <p className="hint" style={{ textAlign: 'start' }}>
                {t('teamHint')} {t('memberCropHint')}
              </p>
              {members.map((m, i) => (
                <div className="member" key={m.id}>
                  <MemberCrop member={m} zoomLabel={`${t('zoom')} — ${m.name || t('member') + ' ' + (i + 1)}`} onChange={(p) => updateMember(m.id, p)} />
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
              <button type="button" className="btn primary" disabled={!ready || busy} onClick={download}>
                {busy ? t('loading') : exportCount > 1 ? `${t('downloadAll')} (${exportCount})` : t('download')}
              </button>
              {canShare && (
                <button type="button" className="btn" disabled={!ready || busy} onClick={share}>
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
              <input id="s-handle" dir="ltr" maxLength={30} placeholder="@" value={settings.handle} onChange={(e) => saveSettings({ ...settings, handle: e.target.value })} />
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
