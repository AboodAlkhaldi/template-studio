import { chrome, COLOUR, drawBackground, drawFooter, drawHeader, drawInfoRow, drawPhotoBox, drawPhotoIn, drawPill, drawRibbon, K, MOURN, regions, type Box, type InfoItem, type Tone } from './render/common'
import { drawStack, isArabic, wrap, type Line, type Run } from './render/text'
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

/** Background, header and footer: the frame every post shares. */
function base(rc: RC, tone: Tone = COLOUR) {
  drawBackground(rc, tone)
  drawHeader(rc, tone)
  drawFooter(rc, tone)
}


const visitFields: FieldDef[] = [
  { key: 'nameAr', label: { ar: 'الجهة أو الشخص (عربي)', tr: 'Kurum / kişi (Arapça)' }, dir: 'rtl', max: 40, required: true, placeholder: '[اسم الجهة أو الشخص]' },
  { key: 'nameTr', label: { ar: 'الجهة أو الشخص (تركي)', tr: 'Kurum / kişi (Türkçe)' }, dir: 'ltr', max: 40, placeholder: '[Kurum / Kişi Adı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 24, placeholder: '[GG.AA.YYYY]' },
  { key: 'place', label: { ar: 'المكان', tr: 'Yer' }, dir: 'ltr', max: 34, placeholder: '[Mekân]' },
]

const inviteFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الفعالية (عربي)', tr: 'Etkinlik adı (Arapça)' }, dir: 'rtl', max: 34, required: true, placeholder: '[عنوان الفعالية]' },
  { key: 'titleTr', label: { ar: 'عنوان الفعالية (تركي)', tr: 'Etkinlik adı (Türkçe)' }, dir: 'ltr', max: 34, placeholder: '[Etkinlik Başlığı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 20, required: true, placeholder: '[GG.AA.YYYY]' },
  { key: 'time', label: { ar: 'الوقت', tr: 'Saat' }, dir: 'ltr', max: 12, placeholder: '[SS:DD]' },
  { key: 'place', label: { ar: 'المكان', tr: 'Yer' }, dir: 'ltr', max: 34, required: true, placeholder: '[Mekân]' },
  { key: 'link', label: { ar: 'رابط التسجيل', tr: 'Kayıt bağlantısı' }, dir: 'ltr', max: 34, placeholder: '[bağlantı]' },
]

const recapFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الفعالية (عربي)', tr: 'Etkinlik adı (Arapça)' }, dir: 'rtl', max: 40, required: true, placeholder: '[عنوان الفعالية]' },
  { key: 'titleTr', label: { ar: 'عنوان الفعالية (تركي)', tr: 'Etkinlik adı (Türkçe)' }, dir: 'ltr', max: 40, placeholder: '[Etkinlik Başlığı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 24, placeholder: '[GG.AA.YYYY]' },
]

const announceFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'عنوان الإعلان (عربي)', tr: 'Duyuru başlığı (Arapça)' }, dir: 'rtl', max: 40, required: true, placeholder: '[عنوان الإعلان]' },
  { key: 'bodyAr', label: { ar: 'نص الإعلان (عربي)', tr: 'Duyuru metni (Arapça)' }, dir: 'rtl', max: 140, multiline: true, placeholder: '[نص الإعلان]' },
  { key: 'titleTr', label: { ar: 'عنوان الإعلان (تركي)', tr: 'Duyuru başlığı (Türkçe)' }, dir: 'ltr', max: 40, placeholder: '[Duyuru Başlığı]' },
  { key: 'bodyTr', label: { ar: 'نص الإعلان (تركي)', tr: 'Duyuru metni (Türkçe)' }, dir: 'ltr', max: 140, multiline: true, placeholder: '[Duyuru metni]' },
]

const congratsFields: FieldDef[] = [
  { key: 'nameAr', label: { ar: 'الاسم (عربي)', tr: 'İsim (Arapça)' }, dir: 'rtl', max: 30, required: true, placeholder: '[اسم الطالب / الطالبة]' },
  { key: 'nameTr', label: { ar: 'الاسم (تركي)', tr: 'İsim (Türkçe)' }, dir: 'ltr', max: 30, placeholder: '[İsim]' },
  { key: 'occAr', label: { ar: 'المناسبة (عربي)', tr: 'Vesile (Arapça)' }, dir: 'rtl', max: 40, placeholder: '[بمناسبة التخرّج]' },
  { key: 'occTr', label: { ar: 'المناسبة (تركي)', tr: 'Vesile (Türkçe)' }, dir: 'ltr', max: 40, placeholder: '[Mezuniyet vesilesiyle]' },
]

const eidFields: FieldDef[] = [
  { key: 'greetAr', label: { ar: 'التهنئة (عربي)', tr: 'Tebrik (Arapça)' }, dir: 'rtl', max: 24, required: true, placeholder: '[التهنئة]', def: 'عيدكم مبارك' },
  { key: 'greetTr', label: { ar: 'التهنئة (تركي)', tr: 'Tebrik (Türkçe)' }, dir: 'ltr', max: 34, placeholder: '[Tebrik]', def: 'Bayramınız mübarek olsun' },
  { key: 'lineAr', label: { ar: 'سطر إضافي (عربي)', tr: 'Ek satır (Arapça)' }, dir: 'rtl', max: 34, placeholder: '', def: 'تقبّل الله منّا ومنكم' },
  { key: 'tagAr', label: { ar: 'الوسم (عربي)', tr: 'Etiket (Arapça)' }, dir: 'rtl', max: 12, placeholder: '', def: 'عيد' },
  { key: 'tagTr', label: { ar: 'الوسم (تركي)', tr: 'Etiket (Türkçe)' }, dir: 'ltr', max: 12, placeholder: '', def: 'BAYRAM' },
]

const nationalFields: FieldDef[] = [
  { key: 'kicker', label: { ar: 'سطر علوي (مثلاً: الذكرى الـ…)', tr: 'Üst satır (örn. yıl dönümü)' }, dir: 'rtl', max: 30, placeholder: '[الذكرى الـ …]' },
  { key: 'titleAr', label: { ar: 'اسم المناسبة (عربي)', tr: 'Anma günü (Arapça)' }, dir: 'rtl', max: 28, required: true, placeholder: '[اسم المناسبة]' },
  { key: 'titleTr', label: { ar: 'اسم المناسبة (تركي)', tr: 'Anma günü (Türkçe)' }, dir: 'ltr', max: 34, placeholder: '[Anma Günü Adı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 24, placeholder: '[GG.AA.YYYY]' },
]

const condolenceFields: FieldDef[] = [
  { key: 'verse', label: { ar: 'الآية / العبارة', tr: 'Ayet / ifade' }, dir: 'rtl', max: 40, required: true, placeholder: '[العبارة]', def: 'إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ' },
  { key: 'nameAr', label: { ar: 'اسم الفقيد / الفقيدة', tr: 'Merhumun adı (Arapça)' }, dir: 'rtl', max: 30, required: true, placeholder: '[اسم الفقيد / الفقيدة]' },
  { key: 'nameTr', label: { ar: 'الاسم (تركي)', tr: 'Merhumun adı (Türkçe)' }, dir: 'ltr', max: 30, placeholder: '[İsim]' },
]

const teamFields: FieldDef[] = [
  { key: 'titleAr', label: { ar: 'العنوان (عربي)', tr: 'Başlık (Arapça)' }, dir: 'rtl', max: 28, required: true, placeholder: '[العنوان]', def: 'الفريق الإداري' },
  { key: 'titleTr', label: { ar: 'العنوان (تركي)', tr: 'Başlık (Türkçe)' }, dir: 'ltr', max: 28, placeholder: '[Başlık]', def: 'Yönetim Ekibi' },
  { key: 'term', label: { ar: 'الدورة / السنة', tr: 'Dönem' }, dir: 'ltr', max: 20, placeholder: '[Dönem]' },
]

// ---------------------------------------------------------------------------------------------

/** Per-template layout: photo width, height kept for the text block, and whether an info card sits under it. */
const SPEC = {
  visit: { photoW: 860, textH: 120, info: true },
  invite: { photoW: 760, textH: 160, info: true },
  recap: { photoW: 940, textH: 150, info: false },
  announce: { photoW: 900, textH: 440, info: false },
  congrats: { photoW: 760, textH: 215, info: false },
  eid: { photoW: 900, textH: 180, info: false },
  national: { photoW: 900, textH: 195, info: false },
  condolence: { photoW: 600, textH: 190, info: false },
  slide: { photoW: 940, textH: 0, info: false },
}
type SpecKey = keyof typeof SPEC

const boxOf = (k: SpecKey) => (size: SizeKey) => regions(size, SPEC[k]).photo

/**
 * The standard composition: photo, pill on its bottom edge, text block, optional info card.
 * Without info items the text block centres in the space the card would have used.
 */
function standard(rc: RC, k: SpecKey, photo: PhotoState, pill: Parameters<typeof drawPill>[3], lines: Line[], info: InfoItem[] = [], tone: Tone = COLOUR) {
  const r = regions(rc.size, SPEC[k])
  base(rc, tone)
  drawPhotoIn(rc, photo, r.photo, { label: PHOTO_LABEL, grey: tone.grey })
  drawPill(rc, rc.W / 2, r.photo.y + r.photo.h, pill, tone)
  const bottom = r.info && info.length ? r.textBottom : r.info ? r.contentBottom : r.textBottom
  if (lines.length) drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 140, middle: (r.textTop + bottom) / 2 })
  if (r.info && info.length) drawInfoRow(rc, info, r.infoTop)
}

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'visit',
    label: { ar: 'زيارة', tr: 'Ziyaret' },
    photo: 'required',
    fields: visitFields,
    box: boxOf('visit'),
    draw(rc, v, photo) {
      const t = reader(visitFields, v)
      const lines: Line[] = [{ runs: [cairo(`إلى ${t('nameAr')}`, 52, K.green), cairo(' ', 52, K.green), cairo('زيارة', 52, K.red)], lh: 1.25 }]
      const tr = t('nameTr')
      if (tr) lines.push({ runs: [play(`${tr} Ziyareti`, 32)], gap: 6 })
      const info: InfoItem[] = []
      const date = t('date')
      const place = t('place')
      if (date) info.push({ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date })
      if (place) info.push({ icon: 'pin', color: K.teal, ar: 'المكان', tr: 'Yer', value: place })
      standard(rc, 'visit', photo, { ar: 'زيارة', tr: 'Ziyaret' }, lines, info)
    },
  },
  {
    id: 'invite',
    label: { ar: 'دعوة لفعالية', tr: 'Etkinlik daveti' },
    photo: 'required',
    fields: inviteFields,
    box: boxOf('invite'),
    draw(rc, v, photo) {
      const t = reader(inviteFields, v)
      // label pieces kept separate: in a right-to-left run, trailing spaces end up on the wrong side
      const lines: Line[] = [
        { runs: [sans('DAVETLİSİNİZ', 22, K.red, 700), sans('  ·  ', 22, K.red, 700), sans('ندعوكم لحضور', 22, K.red, 700)] },
        { runs: twoTone(t('titleAr')!, 60), gap: 4, lh: 1.2 },
      ]
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 32)], gap: 4 })
      const info: InfoItem[] = [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: t('date')! }]
      const time = t('time')
      if (time) info.push({ icon: 'clock', color: K.green, ar: 'الوقت', tr: 'Saat', value: time })
      info.push({ icon: 'pin', color: K.red, ar: 'المكان', tr: 'Yer', value: t('place')! })
      const link = t('link')
      if (link) info.push({ icon: 'link', color: K.green, ar: 'التسجيل', tr: 'Kayıt', value: link })
      standard(rc, 'invite', photo, { ar: 'دعوة', tr: 'Davet' }, lines, info)
    },
  },
  {
    id: 'recap',
    label: { ar: 'من فعالياتنا', tr: 'Etkinlikten kareler' },
    photo: 'required',
    fields: recapFields,
    box: boxOf('recap'),
    draw(rc, v, photo) {
      const t = reader(recapFields, v)
      const lines: Line[] = [{ runs: twoTone(t('titleAr')!, 52), lh: 1.25 }]
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 32, K.blue, true, 600)], gap: 4 })
      const date = t('date')
      if (date) lines.push({ runs: [sans(date, 22, K.meta, 600)], gap: 8 })
      standard(rc, 'recap', photo, { ar: 'من فعالياتنا', tr: 'Etkinlikten' }, lines)
    },
  },
  {
    id: 'announce',
    label: { ar: 'إعلان', tr: 'Duyuru' },
    photo: 'required',
    fields: announceFields,
    box: boxOf('announce'),
    draw(rc, v, photo) {
      const t = reader(announceFields, v)
      const colW = rc.W - 160
      const lines: Line[] = []
      const titleSt = { font: 'cairo' as const, size: 46, weight: 900, color: K.green }
      wrap(rc, t('titleAr')!, titleSt, colW, 2).forEach((s, i) =>
        lines.push({ runs: i === 0 ? twoTone(s, 46) : [{ ...titleSt, text: s }], lh: 1.25 }),
      )
      const bodyAr = t('bodyAr')
      if (bodyAr) {
        const st = { font: 'sans' as const, size: 24, weight: 400, color: K.meta }
        wrap(rc, bodyAr, st, colW, 3).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 10, lh: 1.5 }))
      }
      const titleTr = t('titleTr')
      if (titleTr) {
        const st = { font: 'playfair' as const, size: 30, weight: 700, color: K.blue }
        wrap(rc, titleTr, st, colW, 2).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 16, lh: 1.25 }))
      }
      const bodyTr = t('bodyTr')
      if (bodyTr) {
        const st = { font: 'sans' as const, size: 22, weight: 400, color: K.sub }
        wrap(rc, bodyTr, st, colW, 3).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 6, lh: 1.5 }))
      }
      standard(rc, 'announce', photo, { ar: 'إعلان', tr: 'Duyuru' }, lines)
    },
  },
  {
    id: 'congrats',
    label: { ar: 'تهنئة', tr: 'Tebrik' },
    photo: 'required',
    fields: congratsFields,
    box: boxOf('congrats'),
    draw(rc, v, photo) {
      const t = reader(congratsFields, v)
      const lines: Line[] = [{ runs: [cairo('ألف مبروك', 46, K.red)], lh: 1.25 }, { runs: [cairo(t('nameAr')!, 60, K.green)], lh: 1.25 }]
      const tr = t('nameTr')
      if (tr) lines.push({ runs: [play(`Tebrikler, ${tr}!`, 32, K.blue, true, 600)], gap: 2 })
      const occ = [t('occAr'), t('occTr')].filter(Boolean) as string[]
      if (occ.length) {
        const runs: Run[] = []
        // Turkish on the left, Arabic on the right
        occ.reverse().forEach((s, i) => {
          if (i) runs.push(sans('   ·   ', 22, K.grey))
          runs.push(sans(s, 22, K.meta, 600))
        })
        lines.push({ runs, gap: 6 })
      }
      standard(rc, 'congrats', photo, { ar: 'تهنئة', tr: 'Tebrik' }, lines)
    },
  },
  {
    id: 'eid',
    label: { ar: 'عيد ومناسبات', tr: 'Bayram ve özel gün' },
    photo: 'required',
    fields: eidFields,
    box: boxOf('eid'),
    draw(rc, v, photo) {
      const t = reader(eidFields, v)
      const lines: Line[] = [{ runs: twoTone(t('greetAr')!, 76), lh: 1.25 }]
      const tr = t('greetTr')
      if (tr) lines.push({ runs: [play(tr, 34, K.blue, true, 600)], gap: 2 })
      const extra = t('lineAr')
      if (extra) lines.push({ runs: [sans(extra, 24, K.meta, 600)], gap: 6 })
      standard(rc, 'eid', photo, { ar: t('tagAr'), tr: t('tagTr') }, lines)
    },
  },
  {
    id: 'national',
    label: { ar: 'ذكرى وطنية', tr: 'Anma günü' },
    photo: 'required',
    fields: nationalFields,
    box: boxOf('national'),
    draw(rc, v, photo) {
      const t = reader(nationalFields, v)
      const lines: Line[] = []
      const kicker = t('kicker')
      if (kicker) lines.push({ runs: [sans(kicker, 24, K.red, 700)] })
      lines.push({ runs: twoTone(t('titleAr')!, 60), gap: 2, lh: 1.25 })
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 32)], gap: 2 })
      const date = t('date')
      if (date) lines.push({ runs: [sans(date, 22, K.meta, 600)], gap: 8 })
      standard(rc, 'national', photo, { ar: 'ذكرى', tr: 'Anma' }, lines)
    },
  },
  {
    id: 'condolence',
    label: { ar: 'تعزية', tr: 'Taziye' },
    photo: 'optional',
    fields: condolenceFields,
    box: boxOf('condolence'),
    draw(rc, v, photo) {
      // Mourning version: grey tones, black corner ribbon, black-and-white photo (optional).
      const t = reader(condolenceFields, v)
      const tr = t('nameTr')
      const trLine = tr ? `${tr} için Allah’tan rahmet, ailesine başsağlığı dileriz.` : null
      if (photo.img) {
        const lines: Line[] = [
          { runs: [{ text: t('verse')!, font: 'amiri', size: 44, weight: 700, color: '#3A3A3A' }], lh: 1.5 },
          { runs: [cairo(t('nameAr')!, 54, MOURN.ink)], gap: 6, lh: 1.25 },
        ]
        if (trLine) lines.push({ runs: [play(trLine, 24, '#5A5A5A', true, 600)], gap: 4 })
        standard(rc, 'condolence', photo, { ar: 'تعزية', tr: 'Taziye' }, lines, [], MOURN)
      } else {
        // no photo: the pill and a larger text block centred in the content band
        const c = chrome(rc.size)
        base(rc, MOURN)
        const lines: Line[] = [
          { runs: [{ text: t('verse')!, font: 'amiri', size: 58, weight: 700, color: '#3A3A3A' }], lh: 1.6 },
          { runs: [], rule: { color: '#BDBDBD', width: 2 }, maxWidth: 160, gap: 26 },
          { runs: [cairo(t('nameAr')!, 68, MOURN.ink)], gap: 22, lh: 1.25 },
        ]
        if (trLine) lines.push({ runs: [play(trLine, 26, '#5A5A5A', true, 600)], gap: 8 })
        const mid = (c.contentTop + 90 + c.contentBottom) / 2
        drawPill(rc, rc.W / 2, c.contentTop + 40, { ar: 'تعزية', tr: 'Taziye' }, MOURN)
        drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 160, middle: mid })
      }
      drawRibbon(rc)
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

/** Recap carousel: slides 2..N. Same frame, a bigger photo, and an "n / N" counter in the pill. values: { index, total }. */
export const RECAP_SLIDE: TemplateDef = {
  id: 'recap-slide',
  label: { ar: 'شريحة', tr: 'Slayt' },
  photo: 'required',
  fields: [],
  box: boxOf('slide'),
  draw(rc, v, photo) {
    standard(rc, 'slide', photo, { text: `${v.index ?? ''} / ${v.total ?? ''}` }, [])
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
  base(rc)

  const head: Line[] = [{ runs: twoTone(t('titleAr')!, rc.story ? 60 : 52), lh: 1.25 }]
  const sub: Run[] = []
  const tr = t('titleTr')
  const term = t('term')
  if (tr) sub.push(play(tr, 30))
  if (tr && term) sub.push(sans('   |   ', 24, K.grey))
  if (term) sub.push(sans(term, 24, K.meta, 600))
  if (sub.length) head.push({ runs: sub, gap: 2 })
  const headBox = drawStack(rc, head, { x: W / 2, align: 'center', maxWidth: W - 160, top: c.contentTop + 6 })

  const rows = rowsFor(members.length)
  if (!rows.length) return
  const PH = 200
  const TEXT = 150
  const GAP = 56
  const rowH = PH + 12 + TEXT
  const total = rows.length * rowH + (rows.length - 1) * GAP
  const areaTop = headBox.bottom + (rc.story ? 56 : 30)
  const areaBottom = c.contentBottom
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
      const lines: Line[] = [{ runs: [sans(m.roleAr.trim() || '[المنصب]', 30 * k, K.meta, 600)] }]
      if (m.roleTr.trim()) lines.push({ runs: [sans(m.roleTr.trim(), 21 * k, K.blue, 500)], gap: 0 })
      lines.push({ runs: [cairo(m.name.trim() || '[الاسم]', 42 * k, K.green, 800)], gap: 0, lh: 1.25 })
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
