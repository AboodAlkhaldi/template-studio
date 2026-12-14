import { chrome, COLOUR, drawBand, drawFooter, drawLogoTab, drawPhotoArea, drawPhotoBox, drawRibbon, infoGrid, infoLine, K, maxTextH, MOURN, regions, SLANT, type Box, type InfoItem, type Tone } from './render/common'
import { drawStack, isArabic, measureStack, runsWidth, wrap, type Line, type Run } from './render/text'
import { SIZES, type Member, type PhotoState, type RC, type SizeKey } from './render/types'

export type Values = Record<string, string>

export interface FieldDef {
  key: string
  label: { ar: string; tr: string }
  dir: 'rtl' | 'ltr'
  max: number
  required?: boolean
  multiline?: boolean
  placeholder: string // drawn in the preview while a required field is empty
  def?: string // starting value
}

export interface TemplateDef {
  id: string
  label: { ar: string; tr: string }
  photo: 'required' | 'optional' | 'none'
  fields: FieldDef[]
  team?: boolean
  /** Where the photo sits, in output pixels (the drag/zoom frame). Full canvas when absent. */
  box?: (size: SizeKey) => Box
  draw: (rc: RC, v: Values, photo: PhotoState, members: Member[]) => void
}

const PHOTO_LABEL = 'أضف صورة  ·  Fotoğraf ekle'

/** Reads a field: required + empty → its [placeholder]; optional + empty → null (line is skipped). */
function reader(fields: FieldDef[], v: Values) {
  return (key: string): string | null => {
    const f = fields.find((x) => x.key === key)
    const val = (v[key] ?? '').trim()
    if (val) return val
    if (f?.required) return f.placeholder
    return null
  }
}

const cairo = (text: string, size: number, color: string, weight = 900): Run => ({ text, font: 'cairo', size, weight, color })
const sans = (text: string, size: number, color: string, weight = 400): Run => ({ text, font: 'sans', size, weight, color })
const play = (text: string, size: number, color: string = K.blue, italic = false, weight = 700): Run => ({ text, font: 'playfair', size, weight, color, italic })

/**
 * Two-colour headline: the first word in red, the rest in green (runs in visual order).
 * A [placeholder] stays one colour so its brackets aren't split.
 */
function twoTone(text: string, size: number, first = K.red, rest = K.green): Run[] {
  const s = text.trim()
  const i = s.search(/\s/)
  if (i < 0 || s.startsWith('[')) return [cairo(s, size, rest)]
  const a = s.slice(0, i)
  const b = s.slice(i + 1).trim()
  if (isArabic(s)) return [cairo(b, size, rest), cairo(' ', size, rest), cairo(a, size, first)]
  return [cairo(a, size, first), cairo(' ', size, rest), cairo(b, size, rest)]
}


const visitFields: FieldDef[] = [
  { key: 'nameAr', label: { ar: 'الجهة أو الشخص (عربي)', tr: 'Kurum / kişi (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[اسم الجهة أو الشخص]' },
  { key: 'nameTr', label: { ar: 'الجهة أو الشخص (تركي)', tr: 'Kurum / kişi (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Kurum / Kişi Adı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 80, placeholder: '[GG.AA.YYYY]' },
  { key: 'place', label: { ar: 'المكان', tr: 'Yer' }, dir: 'ltr', max: 80, placeholder: '[Mekân]' },
]

const inviteFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الفعالية (عربي)', tr: 'Etkinlik adı (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[عنوان الفعالية]' },
  { key: 'titleTr', label: { ar: 'عنوان الفعالية (تركي)', tr: 'Etkinlik adı (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Etkinlik Başlığı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 80, required: true, placeholder: '[GG.AA.YYYY]' },
  { key: 'time', label: { ar: 'الوقت', tr: 'Saat' }, dir: 'ltr', max: 80, placeholder: '[SS:DD]' },
  { key: 'place', label: { ar: 'المكان', tr: 'Yer' }, dir: 'ltr', max: 80, required: true, placeholder: '[Mekân]' },
  { key: 'link', label: { ar: 'رابط التسجيل', tr: 'Kayıt bağlantısı' }, dir: 'ltr', max: 80, placeholder: '[bağlantı]' },
]

const recapFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الفعالية (عربي)', tr: 'Etkinlik adı (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[عنوان الفعالية]' },
  { key: 'titleTr', label: { ar: 'عنوان الفعالية (تركي)', tr: 'Etkinlik adı (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Etkinlik Başlığı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 80, placeholder: '[GG.AA.YYYY]' },
]

const announceFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الإعلان (عربي)', tr: 'Duyuru başlığı (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[عنوان الإعلان]' },
  { key: 'bodyAr', label: { ar: 'نص الإعلان (عربي)', tr: 'Duyuru metni (Arapça)' }, dir: 'rtl', max: 1500, multiline: true, placeholder: '[نص الإعلان]' },
  { key: 'titleTr', label: { ar: 'عنوان الإعلان (تركي)', tr: 'Duyuru başlığı (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Duyuru Başlığı]' },
  { key: 'bodyTr', label: { ar: 'نص الإعلان (تركي)', tr: 'Duyuru metni (Türkçe)' }, dir: 'ltr', max: 1500, multiline: true, placeholder: '[Duyuru metni]' },
]

const congratsFields: FieldDef[] = [
  { key: 'nameAr', label: { ar: 'الاسم (عربي)', tr: 'İsim (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[اسم الطالب / الطالبة]' },
  { key: 'nameTr', label: { ar: 'الاسم (تركي)', tr: 'İsim (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[İsim]' },
  { key: 'occAr', label: { ar: 'المناسبة (عربي)', tr: 'Vesile (Arapça)' }, dir: 'rtl', max: 300, multiline: true, placeholder: '[بمناسبة التخرّج]' },
  { key: 'occTr', label: { ar: 'المناسبة (تركي)', tr: 'Vesile (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Mezuniyet vesilesiyle]' },
]

const eidFields: FieldDef[] = [
  { key: 'greetAr', label: { ar: 'التهنئة (عربي)', tr: 'Tebrik (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[التهنئة]', def: 'عيدكم مبارك' },
  { key: 'greetTr', label: { ar: 'التهنئة (تركي)', tr: 'Tebrik (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Tebrik]', def: 'Bayramınız mübarek olsun' },
  { key: 'lineAr', label: { ar: 'سطر إضافي (عربي)', tr: 'Ek satır (Arapça)' }, dir: 'rtl', max: 300, multiline: true, placeholder: '', def: 'تقبّل الله منّا ومنكم' },
  { key: 'tagAr', label: { ar: 'الوسم (عربي)', tr: 'Etiket (Arapça)' }, dir: 'rtl', max: 30, placeholder: '', def: 'عيد' },
  { key: 'tagTr', label: { ar: 'الوسم (تركي)', tr: 'Etiket (Türkçe)' }, dir: 'ltr', max: 30, placeholder: '', def: 'BAYRAM' },
]

const nationalFields: FieldDef[] = [
  { key: 'kicker', label: { ar: 'سطر علوي (مثلاً: الذكرى الـ…)', tr: 'Üst satır (örn. yıl dönümü)' }, dir: 'rtl', max: 300, multiline: true, placeholder: '[الذكرى الـ …]' },
  { key: 'titleAr', label: { ar: 'اسم المناسبة (عربي)', tr: 'Anma günü (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[اسم المناسبة]' },
  { key: 'titleTr', label: { ar: 'اسم المناسبة (تركي)', tr: 'Anma günü (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Anma Günü Adı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 80, placeholder: '[GG.AA.YYYY]' },
]

const condolenceFields: FieldDef[] = [
  { key: 'verse', label: { ar: 'الآية / العبارة', tr: 'Ayet / ifade' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[العبارة]', def: 'إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ' },
  { key: 'nameAr', label: { ar: 'اسم الفقيد / الفقيدة', tr: 'Merhumun adı (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[اسم الفقيد / الفقيدة]' },
  { key: 'nameTr', label: { ar: 'الاسم (تركي)', tr: 'Merhumun adı (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[İsim]' },
]

const teamFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'العنوان (عربي)', tr: 'Başlık (Arapça)' }, dir: 'rtl', max: 300, multiline: true, required: true, placeholder: '[العنوان]', def: 'الفريق الإداري' },
  { key: 'titleTr', label: { ar: 'العنوان (تركي)', tr: 'Başlık (Türkçe)' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Başlık]', def: 'Yönetim Ekibi' },
  { key: 'term', label: { ar: 'الدورة / السنة', tr: 'Dönem' }, dir: 'ltr', max: 300, multiline: true, placeholder: '[Dönem]' },
]

// ---------------------------------------------------------------------------------------------

/**
 * Per-template defaults: an estimate of the text height (used for the drag frame before the first
 * draw) and, for the carousel slide, how low the band may go.
 */
const SPEC: Record<string, { textH: number; maxLeft?: number }> = {
  visit: { textH: 200 },
  invite: { textH: 360 },
  recap: { textH: 180 },
  announce: { textH: 440 },
  congrats: { textH: 230 },
  eid: { textH: 200 },
  national: { textH: 210 },
  condolence: { textH: 200 },
  slide: { textH: 0, maxLeft: 1110 },
}
type SpecKey = 'visit' | 'invite' | 'recap' | 'announce' | 'congrats' | 'eid' | 'national' | 'condolence' | 'slide'

/** Where the band ended in the last drawing of each template + size: the photo's drag/zoom frame. */
const lastLeft = new Map<string, number>()

const boxOf = (k: SpecKey, id: string) => (size: SizeKey): Box => {
  const left = lastLeft.get(`${id}-${size}`) ?? regions(size, SPEC[k]).left
  return { x: 0, y: 0, w: SIZES[size].w, h: left }
}

type Ribbon = Parameters<typeof drawRibbon>[1]

const RIGHT = 1080 - 70
const TEXT_W = 1080 - 140

// ----- auto-fit -----------------------------------------------------------------------------

/** A piece of the text block: text lines, a flowing info line, or the 2-column info grid. */
type Part = { gap?: number } & ({ lines: Line[] } | { info: InfoItem[] } | { grid: InfoItem[] })

function partHeight(rc: RC, p: Part, k: number): number {
  if ('lines' in p) return measureStack(rc, p.lines, TEXT_W)
  if ('info' in p) return infoLine(rc, p.info, RIGHT, TEXT_W, 0, k, true)
  return infoGrid(rc, p.grid, RIGHT, TEXT_W, 0, k, true)
}

function drawPart(rc: RC, p: Part, top: number, k: number) {
  if ('lines' in p) drawStack(rc, p.lines, { x: RIGHT, align: 'right', maxWidth: TEXT_W, top })
  else if ('info' in p) infoLine(rc, p.info, RIGHT, TEXT_W, top, k)
  else infoGrid(rc, p.grid, RIGHT, TEXT_W, top, k)
}

function blockHeight(rc: RC, parts: Part[], k: number): number {
  return parts.reduce((s, p, i) => s + partHeight(rc, p, k) + (i ? (p.gap ?? 0) : 0), 0)
}

/**
 * Builds the text at full size; while it is taller than the room left when the photo is at its
 * smallest, rebuilds it a little smaller (down to 45 %).
 */
function fit(rc: RC, build: (k: number) => Part[], maxH = maxTextH(rc.size)) {
  let k = 1
  let parts = build(k)
  let h = blockHeight(rc, parts, k)
  while (h > maxH && k > 0.45) {
    k = Math.round((k - 0.05) * 100) / 100
    parts = build(k)
    h = blockHeight(rc, parts, k)
  }
  return { k, parts, h }
}

/**
 * The whole post: fits the text, moves the band so the text has room (the photo takes the rest),
 * draws paper, photo, band, logo tab, ribbon, footer and the text.
 */
function compose(rc: RC, id: string, key: SpecKey, photo: PhotoState, ribbon: Ribbon, build: (k: number) => Part[], o: { tone?: Tone; fill?: string; extra?: (r: ReturnType<typeof regions>) => void } = {}) {
  const tone = o.tone ?? COLOUR
  const { k, parts, h } = fit(rc, build)
  const r = regions(rc.size, { textH: h, maxLeft: SPEC[key].maxLeft })
  lastLeft.set(`${id}-${rc.size}`, r.left)
  rc.ctx.fillStyle = tone.paper
  rc.ctx.fillRect(0, 0, rc.W, rc.H)
  drawPhotoArea(rc, photo, r.left, { label: PHOTO_LABEL, grey: tone.grey, fill: o.fill })
  drawBand(rc, r.left, tone)
  o.extra?.(r)
  drawLogoTab(rc, tone)
  drawRibbon(rc, ribbon, tone)
  drawFooter(rc, tone)
  let y = r.textTop
  parts.forEach((p, i) => {
    if (i) y += p.gap ?? 0
    drawPart(rc, p, y, k)
    y += partHeight(rc, p, k)
  })
}

// ----- text helpers (all sizes are multiplied by k) ------------------------------------------

/** Headline in Cairo 900, wrapped; first word red, the rest green (or the colours given). */
function headline(rc: RC, text: string, size: number, k: number, first: string = K.red, rest: string = K.green, width = TEXT_W): Line[] {
  const st = { font: 'cairo' as const, size: size * k, weight: 900, color: rest }
  const lines = wrap(rc, text, st, width)
  return lines.map((s, i) => {
    if (i > 0) return { runs: [{ ...st, text: s }], lh: 1.2 }
    if (!/\s/.test(s.trim()) && lines.length > 1 && !s.startsWith('[')) return { runs: [{ ...st, color: first, text: s }], lh: 1.2 }
    return { runs: twoTone(s, size * k, first, rest), lh: 1.2 }
  })
}

/** Plain wrapped text in one style. */
function para(rc: RC, text: string, st: Omit<Run, 'text'>, k: number, o: { lh?: number; firstGap?: number; width?: number } = {}): Line[] {
  const s = { ...st, size: st.size * k }
  return wrap(rc, text, s, o.width ?? TEXT_W).map((t, i) => ({ runs: [{ ...s, text: t }], lh: o.lh ?? 1.3, gap: i ? 0 : (o.firstGap ?? 0) }))
}

/** Turkish line(s): Playfair italic, tile blue. */
const turkish = (rc: RC, text: string, k: number, size = 32) => para(rc, text, { font: 'playfair', size, weight: 700, color: K.blue, italic: true }, k, { lh: 1.25 })

const TEXT_SIZE = (size: number): Omit<Run, 'text'> => ({ font: 'sans', size, weight: 600, color: K.meta })

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'visit',
    label: { ar: 'زيارة', tr: 'Ziyaret' },
    photo: 'required',
    fields: visitFields,
    box: boxOf('visit', 'visit'),
    draw(rc, v, photo) {
      const t = reader(visitFields, v)
      const tr = t('nameTr')
      const info: InfoItem[] = []
      const date = t('date')
      const place = t('place')
      if (date) info.push({ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date })
      if (place) info.push({ icon: 'pin', color: K.teal, ar: 'المكان', tr: 'Yer', value: place })
      compose(rc, 'visit', 'visit', photo, { icon: 'pin', ar: 'زيارة', tr: 'Ziyaret' }, (k) => {
        const parts: Part[] = [{ lines: headline(rc, `زيارة إلى ${t('nameAr')}`, 60, k) }]
        if (tr) parts.push({ lines: turkish(rc, `${tr} Ziyareti`, k), gap: 4 * k })
        if (info.length) parts.push({ info, gap: 16 * k })
        return parts
      })
    },
  },
  {
    id: 'invite',
    label: { ar: 'دعوة لفعالية', tr: 'Etkinlik daveti' },
    photo: 'required',
    fields: inviteFields,
    box: boxOf('invite', 'invite'),
    draw(rc, v, photo) {
      const t = reader(inviteFields, v)
      const tr = t('titleTr')
      const info: InfoItem[] = [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: t('date')! }]
      const time = t('time')
      if (time) info.push({ icon: 'clock', color: K.green, ar: 'الوقت', tr: 'Saat', value: time })
      info.push({ icon: 'pin', color: K.teal, ar: 'المكان', tr: 'Yer', value: t('place')! })
      const link = t('link')
      if (link) info.push({ icon: 'link', color: K.red, ar: 'التسجيل', tr: 'Kayıt', value: link })
      compose(rc, 'invite', 'invite', photo, { icon: 'calendar', ar: 'دعوة', tr: 'Davet' }, (k) => {
        // label pieces kept separate: in a right-to-left run, trailing spaces end up on the wrong side
        const kicker: Line = { runs: [sans('DAVETLİSİNİZ', 22 * k, K.red, 700), sans('  ·  ', 22 * k, K.red, 700), sans('ندعوكم لحضور', 22 * k, K.red, 700)] }
        const parts: Part[] = [{ lines: [kicker] }, { lines: headline(rc, t('titleAr')!, 60, k), gap: 4 * k }]
        if (tr) parts.push({ lines: turkish(rc, tr, k), gap: 4 * k })
        parts.push({ grid: info, gap: 18 * k })
        return parts
      })
    },
  },
  {
    id: 'recap',
    label: { ar: 'من فعالياتنا', tr: 'Etkinlikten kareler' },
    photo: 'required',
    fields: recapFields,
    box: boxOf('recap', 'recap'),
    draw(rc, v, photo) {
      const t = reader(recapFields, v)
      const tr = t('titleTr')
      const date = t('date')
      compose(rc, 'recap', 'recap', photo, { icon: 'camera', ar: 'من فعالياتنا', tr: 'Etkinlikten' }, (k) => {
        const parts: Part[] = [{ lines: headline(rc, t('titleAr')!, 60, k) }]
        if (tr) parts.push({ lines: turkish(rc, tr, k), gap: 4 * k })
        if (date) parts.push({ info: [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date }], gap: 16 * k })
        return parts
      })
    },
  },
  {
    id: 'announce',
    label: { ar: 'إعلان', tr: 'Duyuru' },
    photo: 'required',
    fields: announceFields,
    box: boxOf('announce', 'announce'),
    draw(rc, v, photo) {
      const t = reader(announceFields, v)
      const bodyAr = t('bodyAr')
      const titleTr = t('titleTr')
      const bodyTr = t('bodyTr')
      compose(rc, 'announce', 'announce', photo, { icon: 'megaphone', ar: 'إعلان', tr: 'Duyuru' }, (k) => {
        const parts: Part[] = [{ lines: headline(rc, t('titleAr')!, 48, k) }]
        if (bodyAr) parts.push({ lines: para(rc, bodyAr, { font: 'sans', size: 24, weight: 400, color: K.meta }, k, { lh: 1.5 }), gap: 8 * k })
        if (titleTr) parts.push({ lines: turkish(rc, titleTr, k, 30), gap: 14 * k })
        if (bodyTr) parts.push({ lines: para(rc, bodyTr, { font: 'sans', size: 22, weight: 400, color: K.sub }, k, { lh: 1.5 }), gap: 4 * k })
        return parts
      })
    },
  },
  {
    id: 'congrats',
    label: { ar: 'تهنئة', tr: 'Tebrik' },
    photo: 'required',
    fields: congratsFields,
    box: boxOf('congrats', 'congrats'),
    draw(rc, v, photo) {
      const t = reader(congratsFields, v)
      const tr = t('nameTr')
      const occAr = t('occAr')
      const occTr = t('occTr')
      compose(rc, 'congrats', 'congrats', photo, { icon: 'star', ar: 'تهنئة', tr: 'Tebrik' }, (k) => {
        const parts: Part[] = [
          { lines: [{ runs: [cairo('ألف مبروك', 44 * k, K.red)], lh: 1.25 }] },
          { lines: para(rc, t('nameAr')!, { font: 'cairo', size: 62, weight: 900, color: K.green }, k, { lh: 1.2 }) },
        ]
        if (tr) parts.push({ lines: turkish(rc, `Tebrikler, ${tr}!`, k), gap: 4 * k })
        // occasion: one line "Türkçe · عربي" when it fits, otherwise each on its own lines
        const occ: Run[] = []
        if (occTr) occ.push(sans(occTr, 22 * k, K.meta, 600))
        if (occAr && occTr) occ.push(sans('   ·   ', 22 * k, K.grey))
        if (occAr) occ.push(sans(occAr, 22 * k, K.meta, 600))
        if (occ.length) {
          if (runsWidth(rc, occ) <= TEXT_W) parts.push({ lines: [{ runs: occ }], gap: 8 * k })
          else {
            const lines: Line[] = []
            if (occAr) lines.push(...para(rc, occAr, TEXT_SIZE(22), k))
            if (occTr) lines.push(...para(rc, occTr, TEXT_SIZE(22), k))
            parts.push({ lines, gap: 8 * k })
          }
        }
        return parts
      })
    },
  },
  {
    id: 'eid',
    label: { ar: 'عيد ومناسبات', tr: 'Bayram ve özel gün' },
    photo: 'required',
    fields: eidFields,
    box: boxOf('eid', 'eid'),
    draw(rc, v, photo) {
      const t = reader(eidFields, v)
      const tr = t('greetTr')
      const extra = t('lineAr')
      compose(rc, 'eid', 'eid', photo, { icon: 'moon', ar: t('tagAr'), tr: t('tagTr') }, (k) => {
        const parts: Part[] = [{ lines: headline(rc, t('greetAr')!, 76, k) }]
        if (tr) parts.push({ lines: turkish(rc, tr, k, 34), gap: 4 * k })
        if (extra) parts.push({ lines: para(rc, extra, TEXT_SIZE(24), k), gap: 8 * k })
        return parts
      })
    },
  },
  {
    id: 'national',
    label: { ar: 'ذكرى وطنية', tr: 'Anma günü' },
    photo: 'required',
    fields: nationalFields,
    box: boxOf('national', 'national'),
    draw(rc, v, photo) {
      const t = reader(nationalFields, v)
      const kicker = t('kicker')
      const tr = t('titleTr')
      const date = t('date')
      compose(rc, 'national', 'national', photo, { icon: 'flag', ar: 'ذكرى', tr: 'Anma' }, (k) => {
        const parts: Part[] = []
        if (kicker) parts.push({ lines: para(rc, kicker, { font: 'sans', size: 24, weight: 700, color: K.red }, k) })
        parts.push({ lines: headline(rc, t('titleAr')!, 60, k), gap: 2 * k })
        if (tr) parts.push({ lines: turkish(rc, tr, k), gap: 4 * k })
        if (date) parts.push({ info: [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date }], gap: 14 * k })
        return parts
      })
    },
  },
  {
    id: 'condolence',
    label: { ar: 'تعزية', tr: 'Taziye' },
    photo: 'optional',
    fields: condolenceFields,
    box: boxOf('condolence', 'condolence'),
    draw(rc, v, photo) {
      // Mourning version: grey tones, black band and ribbon, black-and-white photo (optional).
      const t = reader(condolenceFields, v)
      const tr = t('nameTr')
      const trText = tr ? `${tr} için Allah’tan rahmet, ailesine başsağlığı dileriz.` : null
      const verseSt = { font: 'amiri' as const, size: 46, weight: 700, color: '#3A3A3A' }
      const nameAndTr = (k: number): Part[] => {
        const parts: Part[] = [{ lines: para(rc, t('nameAr')!, { font: 'cairo', size: photo.img ? 56 : 60, weight: 900, color: '#161616' }, k, { lh: 1.2 }) }]
        if (trText) parts.push({ lines: para(rc, trText, { font: 'playfair', size: 24, weight: 600, color: '#5A5A5A', italic: true }, k), gap: 6 * k })
        return parts
      }
      if (photo.img) {
        compose(rc, 'condolence', 'condolence', photo, { ar: 'تعزية', tr: 'Taziye' }, (k) => [{ lines: para(rc, t('verse')!, verseSt, k, { lh: 1.5 }) }, ...nameAndTr(k).map((p, i) => (i ? p : { ...p, gap: 4 * k }))], { tone: MOURN })
      } else {
        // no photo: the verse sits large in the dark area, the name under the band
        compose(rc, 'condolence', 'condolence', photo, { ar: 'تعزية', tr: 'Taziye' }, nameAndTr, {
          tone: MOURN,
          fill: '#2A2A2A',
          extra: (r) => {
            const areaTop = r.top + 190
            const areaBottom = r.right - 30
            const st = { ...verseSt, size: 64, color: '#F3F3F1' }
            let lines = para(rc, t('verse')!, st, 1, { lh: 1.6, width: rc.W - 160 })
            for (let k = 0.95; measureStack(rc, lines, rc.W - 160) > areaBottom - areaTop && k >= 0.45; k -= 0.05) lines = para(rc, t('verse')!, st, k, { lh: 1.6, width: rc.W - 160 })
            lines = lines.map((l) => ({ ...l, align: 'center' as const }))
            drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 160, middle: (areaTop + areaBottom) / 2 })
          },
        })
      }
    },
  },
  {
    id: 'team',
    label: { ar: 'الفريق الإداري', tr: 'Yönetim ekibi' },
    photo: 'none',
    fields: teamFields,
    team: true,
    draw(rc, v, _photo, members) {
      drawTeam(rc, reader(teamFields, v), members)
    },
  },
]

/** Recap carousel: slides 2..N. Same frame, a bigger photo, and an "n / N" counter on the ribbon. values: { index, total }. */
export const RECAP_SLIDE: TemplateDef = {
  id: 'recap-slide',
  label: { ar: 'شريحة', tr: 'Slayt' },
  photo: 'required',
  fields: [],
  box: boxOf('slide', 'recap-slide'),
  draw(rc, v, photo) {
    compose(rc, 'recap-slide', 'slide', photo, { icon: 'camera', big: `${v.index ?? ''} / ${v.total ?? ''}`, ar: 'من فعالياتنا' }, () => [])
  },
}

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]

/** The photo's frame (for drag and zoom limits). */
export function photoFrame(def: TemplateDef, size: SizeKey): Box {
  return def.box?.(size) ?? { x: 0, y: 0, ...SIZES[size] }
}

export function defaultValues(def: TemplateDef): Values {
  const out: Values = {}
  for (const f of def.fields) out[f.key] = f.def ?? ''
  return out
}

/** Required fields (and photo) still empty — used to block the download. */
export function missingFields(def: TemplateDef, v: Values, photo: PhotoState, members: Member[]): string[] {
  const miss: string[] = []
  if (def.photo === 'required' && !photo.img) miss.push('photo')
  for (const f of def.fields) if (f.required && !(v[f.key] ?? '').trim()) miss.push(f.key)
  if (def.team) {
    if (!members.length) miss.push('members')
    members.forEach((m, i) => {
      if (!m.name.trim() || !m.roleAr.trim()) miss.push(`member${i + 1}`)
    })
  }
  return miss
}

// --- Team (org chart) ------------------------------------------------------------------------

function rowsFor(n: number): number[][] {
  const rows: number[][] = []
  if (n >= 1) rows.push([0])
  if (n >= 2) rows.push([1])
  const rest = Array.from({ length: Math.max(0, n - 2) }, (_, i) => i + 2)
  if (rest.length === 4) {
    rows.push(rest.slice(0, 2), rest.slice(2))
  } else {
    for (let i = 0; i < rest.length; i += 3) rows.push(rest.slice(i, i + 3))
  }
  return rows
}

function drawTeam(rc: RC, t: (k: string) => string | null, members: Member[]) {
  const { ctx, W } = rc
  const c = chrome(rc.size)
  // No photo: the top area is deep green and carries the title; the chart sits on the paper below.
  // The title wraps; the band moves down when a long title needs more room.
  const titleW = W - 70 - 230
  const head: Line[] = headline(rc, t('titleAr')!, rc.story ? 60 : 54, 1, '#F07261', K.white, titleW)
  const tr = t('titleTr')
  const term = t('term')
  if (tr) head.push(...para(rc, tr, { font: 'playfair', size: 30, weight: 700, color: '#9ED8D2', italic: true }, 1, { width: titleW, firstGap: 2 }))
  if (term) head.push(...para(rc, term, { font: 'sans', size: 24, weight: 600, color: '#DDE7E1' }, 1, { width: titleW, firstGap: 2 }))
  const titleTop = c.top + 176
  const titleH = measureStack(rc, head, titleW)
  const left = Math.max(c.top + 430, Math.round(titleTop + titleH + 24 + SLANT))
  ctx.fillStyle = COLOUR.paper
  ctx.fillRect(0, 0, W, rc.H)
  drawPhotoArea(rc, { img: null, zoom: 1, ox: 0, oy: 0 }, left, { label: '', fill: '#0E3323' })
  drawBand(rc, left, COLOUR)
  drawLogoTab(rc, COLOUR)
  drawRibbon(rc, { icon: 'users', ar: 'الفريق', tr: 'Ekip' }, COLOUR)
  drawFooter(rc, COLOUR)
  drawStack(rc, head, { x: RIGHT, align: 'right', maxWidth: titleW, top: titleTop })

  const rows = rowsFor(members.length)
  if (!rows.length) return
  const PH = 200
  const TEXT = 150
  const GAP = 56
  const rowH = PH + 12 + TEXT
  const total = rows.length * rowH + (rows.length - 1) * GAP
  const areaTop = left + 90 + (rc.story ? 30 : 0)
  const areaBottom = c.footerLine - 24
  const k = Math.min(rc.story ? 1.2 : 1, (areaBottom - areaTop) / total)
  let y = areaTop + (areaBottom - areaTop - total * k) / 2

  const centersByRow: number[][] = []
  const rowTops: number[] = []
  rows.forEach((row) => {
    const cols = row.length
    const colGap = 40
    const colW = Math.min(cols === 1 ? 520 : 400, (W - 120 - (cols - 1) * colGap) / cols)
    const rowW = cols * colW + (cols - 1) * colGap
    const x0 = (W - rowW) / 2
    const centers = row.map((_, i) => x0 + colW / 2 + i * (colW + colGap))
    centersByRow.push(centers)
    rowTops.push(y)
    row.forEach((mi, i) => {
      const m = members[mi]
      const pw = Math.min(250 * k, colW - 24)
      const ph = pw * 0.8
      drawPhotoBox(rc, m.photo, { x: centers[i] - pw / 2, y, w: pw, h: ph }, 18 * k, m)
      // long roles and names wrap inside the column
      const lines: Line[] = para(rc, m.roleAr.trim() || '[المنصب]', { font: 'sans', size: 30, weight: 600, color: K.meta }, k, { width: colW })
      if (m.roleTr.trim()) lines.push(...para(rc, m.roleTr.trim(), { font: 'sans', size: 21, weight: 500, color: K.blue }, k, { width: colW }))
      lines.push(...para(rc, m.name.trim() || '[الاسم]', { font: 'cairo', size: 42, weight: 800, color: K.green }, k, { width: colW, lh: 1.25 }))
      drawStack(rc, lines, { x: centers[i], align: 'center', maxWidth: colW, top: y + ph + 12 * k })
    })
    y += rowH * k + GAP * k
  })

  // connectors between rows
  ctx.save()
  ctx.fillStyle = K.teal
  ctx.globalAlpha = 0.55
  for (let r = 0; r < rows.length - 1; r++) {
    const fromY = rowTops[r] + rowH * k + 6 * k
    const toY = rowTops[r + 1] - 8 * k
    const midY = (fromY + toY) / 2
    const from = centersByRow[r].length === 1 ? centersByRow[r][0] : W / 2
    const next = centersByRow[r + 1]
    if (next.length === 1) {
      ctx.fillRect(from - 1, fromY, 2, toY - fromY)
    } else {
      ctx.fillRect(from - 1, fromY, 2, midY - fromY)
      ctx.fillRect(next[0], midY - 1, next[next.length - 1] - next[0], 2)
      next.forEach((cx) => ctx.fillRect(cx - 1, midY, 2, toY - midY))
    }
  }
  ctx.restore()
}
