import { chrome, COLOUR, drawBand, drawFooter, drawInfoGrid, drawInfoLine, drawLogoTab, drawPhotoArea, drawPhotoBox, drawRibbon, K, MOURN, regions, type Box, type InfoItem, type Tone } from './render/common'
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

/**
 * Per-template layout: height kept for the text block under the band (post px), the lowest the band
 * may sit on the left edge (`maxLeft`), and the ribbon's icon. The photo takes everything above the band.
 */
const SPEC = {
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
type SpecKey = keyof typeof SPEC

const boxOf = (k: SpecKey) => (size: SizeKey) => regions(size, SPEC[k]).photo

type Ribbon = Parameters<typeof drawRibbon>[1]

/** Paper, photo, band, logo tab, ribbon and footer. Returns the layout so the template can place its text. */
function frame(rc: RC, k: SpecKey, photo: PhotoState, ribbon: Ribbon, tone: Tone = COLOUR, fill?: string) {
  const r = regions(rc.size, SPEC[k])
  rc.ctx.fillStyle = tone.paper
  rc.ctx.fillRect(0, 0, rc.W, rc.H)
  drawPhotoArea(rc, photo, r.left, { label: PHOTO_LABEL, grey: tone.grey, fill })
  drawBand(rc, r.left, tone)
  drawLogoTab(rc, tone)
  drawRibbon(rc, ribbon, tone)
  drawFooter(rc, tone)
  return r
}

const RIGHT = 1080 - 70
const TEXT_W = 1080 - 140

/** Right-aligned text block under the band. Returns its bottom. */
function textBlock(rc: RC, lines: Line[], top: number): number {
  return drawStack(rc, lines, { x: RIGHT, align: 'right', maxWidth: TEXT_W, top }).bottom
}

/** A Turkish line, right-aligned under the Arabic (italic Playfair, tile blue). */
const trLine = (text: string, size = 32, gap = 4): Line => ({ runs: [play(text, size, K.blue, true, 700)], gap })

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'visit',
    label: { ar: 'زيارة', tr: 'Ziyaret' },
    photo: 'required',
    fields: visitFields,
    box: boxOf('visit'),
    draw(rc, v, photo) {
      const t = reader(visitFields, v)
      const r = frame(rc, 'visit', photo, { icon: 'pin', ar: 'زيارة', tr: 'Ziyaret' })
      const lines: Line[] = [{ runs: [cairo(`إلى ${t('nameAr')}`, 60, K.green), cairo(' ', 60, K.green), cairo('زيارة', 60, K.red)], lh: 1.2 }]
      const tr = t('nameTr')
      if (tr) lines.push(trLine(`${tr} Ziyareti`))
      const bottom = textBlock(rc, lines, r.textTop)
      const info: InfoItem[] = []
      const date = t('date')
      const place = t('place')
      if (date) info.push({ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date })
      if (place) info.push({ icon: 'pin', color: K.teal, ar: 'المكان', tr: 'Yer', value: place })
      if (info.length) drawInfoLine(rc, info, RIGHT, bottom + 16)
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
      const r = frame(rc, 'invite', photo, { icon: 'calendar', ar: 'دعوة', tr: 'Davet' })
      // label pieces kept separate: in a right-to-left run, trailing spaces end up on the wrong side
      const lines: Line[] = [
        { runs: [sans('DAVETLİSİNİZ', 22, K.red, 700), sans('  ·  ', 22, K.red, 700), sans('ندعوكم لحضور', 22, K.red, 700)] },
        { runs: twoTone(t('titleAr')!, 60), gap: 4, lh: 1.2 },
      ]
      const tr = t('titleTr')
      if (tr) lines.push(trLine(tr))
      const bottom = textBlock(rc, lines, r.textTop)
      const info: InfoItem[] = [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: t('date')! }]
      const time = t('time')
      if (time) info.push({ icon: 'clock', color: K.green, ar: 'الوقت', tr: 'Saat', value: time })
      info.push({ icon: 'pin', color: K.teal, ar: 'المكان', tr: 'Yer', value: t('place')! })
      const link = t('link')
      if (link) info.push({ icon: 'link', color: K.red, ar: 'التسجيل', tr: 'Kayıt', value: link })
      drawInfoGrid(rc, info, RIGHT, TEXT_W, bottom + 18)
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
      const r = frame(rc, 'recap', photo, { icon: 'camera', ar: 'من فعالياتنا', tr: 'Etkinlikten' })
      const lines: Line[] = [{ runs: twoTone(t('titleAr')!, 60), lh: 1.2 }]
      const tr = t('titleTr')
      if (tr) lines.push(trLine(tr))
      const bottom = textBlock(rc, lines, r.textTop)
      const date = t('date')
      if (date) drawInfoLine(rc, [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date }], RIGHT, bottom + 16)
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
      const r = frame(rc, 'announce', photo, { icon: 'megaphone', ar: 'إعلان', tr: 'Duyuru' })
      const lines: Line[] = []
      const titleSt = { font: 'cairo' as const, size: 48, weight: 900, color: K.green }
      wrap(rc, t('titleAr')!, titleSt, TEXT_W, 2).forEach((s, i) => lines.push({ runs: i === 0 ? twoTone(s, 48) : [{ ...titleSt, text: s }], lh: 1.25 }))
      const bodyAr = t('bodyAr')
      if (bodyAr) {
        const st = { font: 'sans' as const, size: 24, weight: 400, color: K.meta }
        wrap(rc, bodyAr, st, TEXT_W, 3).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 8, lh: 1.5 }))
      }
      const titleTr = t('titleTr')
      if (titleTr) {
        const st = { font: 'playfair' as const, size: 30, weight: 700, color: K.blue, italic: true }
        wrap(rc, titleTr, st, TEXT_W, 2).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 14, lh: 1.25 }))
      }
      const bodyTr = t('bodyTr')
      if (bodyTr) {
        const st = { font: 'sans' as const, size: 22, weight: 400, color: K.sub }
        wrap(rc, bodyTr, st, TEXT_W, 3).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], gap: i ? 0 : 4, lh: 1.5 }))
      }
      textBlock(rc, lines, r.textTop)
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
      const r = frame(rc, 'congrats', photo, { icon: 'star', ar: 'تهنئة', tr: 'Tebrik' })
      const lines: Line[] = [{ runs: [cairo('ألف مبروك', 44, K.red)], lh: 1.25 }, { runs: [cairo(t('nameAr')!, 62, K.green)], lh: 1.2 }]
      const tr = t('nameTr')
      if (tr) lines.push(trLine(`Tebrikler, ${tr}!`))
      const occ = [t('occAr'), t('occTr')].filter(Boolean) as string[]
      if (occ.length) {
        const runs: Run[] = []
        // Turkish on the left, Arabic on the right
        occ.reverse().forEach((s, i) => {
          if (i) runs.push(sans('   ·   ', 22, K.grey))
          runs.push(sans(s, 22, K.meta, 600))
        })
        lines.push({ runs, gap: 8 })
      }
      textBlock(rc, lines, r.textTop)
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
      const r = frame(rc, 'eid', photo, { icon: 'moon', ar: t('tagAr'), tr: t('tagTr') })
      const lines: Line[] = [{ runs: twoTone(t('greetAr')!, 76), lh: 1.2 }]
      const tr = t('greetTr')
      if (tr) lines.push(trLine(tr, 34))
      const extra = t('lineAr')
      if (extra) lines.push({ runs: [sans(extra, 24, K.meta, 600)], gap: 8 })
      textBlock(rc, lines, r.textTop)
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
      const r = frame(rc, 'national', photo, { icon: 'flag', ar: 'ذكرى', tr: 'Anma' })
      const lines: Line[] = []
      const kicker = t('kicker')
      if (kicker) lines.push({ runs: [sans(kicker, 24, K.red, 700)] })
      lines.push({ runs: twoTone(t('titleAr')!, 60), gap: 2, lh: 1.2 })
      const tr = t('titleTr')
      if (tr) lines.push(trLine(tr))
      const bottom = textBlock(rc, lines, r.textTop)
      const date = t('date')
      if (date) drawInfoLine(rc, [{ icon: 'calendar', color: K.red, ar: 'التاريخ', tr: 'Tarih', value: date }], RIGHT, bottom + 14)
    },
  },
  {
    id: 'condolence',
    label: { ar: 'تعزية', tr: 'Taziye' },
    photo: 'optional',
    fields: condolenceFields,
    box: boxOf('condolence'),
    draw(rc, v, photo) {
      // Mourning version: grey tones, black band and ribbon, black-and-white photo (optional).
      const t = reader(condolenceFields, v)
      const tr = t('nameTr')
      const trText = tr ? `${tr} için Allah’tan rahmet, ailesine başsağlığı dileriz.` : null
      const r = frame(rc, 'condolence', photo, { ar: 'تعزية', tr: 'Taziye' }, MOURN, '#2A2A2A')
      const verse: Run = { text: t('verse')!, font: 'amiri', size: 46, weight: 700, color: '#3A3A3A' }
      if (photo.img) {
        const lines: Line[] = [{ runs: [verse], lh: 1.5 }, { runs: [cairo(t('nameAr')!, 56, '#161616')], gap: 4, lh: 1.2 }]
        if (trText) lines.push({ runs: [play(trText, 24, '#5A5A5A', true, 600)], gap: 6 })
        textBlock(rc, lines, r.textTop)
      } else {
        // no photo: the verse sits large in the dark area, the name under the band
        const c = chrome(rc.size)
        const areaTop = c.top + 190
        const areaBottom = r.right - 30
        drawStack(rc, [{ runs: [{ ...verse, size: 64, color: '#F3F3F1' }], lh: 1.6 }], { x: rc.W / 2, align: 'center', maxWidth: rc.W - 160, middle: (areaTop + areaBottom) / 2 })
        const lines: Line[] = [{ runs: [cairo(t('nameAr')!, 60, '#161616')], lh: 1.2 }]
        if (trText) lines.push({ runs: [play(trText, 24, '#5A5A5A', true, 600)], gap: 6 })
        textBlock(rc, lines, r.textTop)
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
  box: boxOf('slide'),
  draw(rc, v, photo) {
    frame(rc, 'slide', photo, { icon: 'camera', big: `${v.index ?? ''} / ${v.total ?? ''}`, ar: 'من فعالياتنا' })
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
  const left = c.top + 430
  ctx.fillStyle = COLOUR.paper
  ctx.fillRect(0, 0, W, rc.H)
  drawPhotoArea(rc, { img: null, zoom: 1, ox: 0, oy: 0 }, left, { label: '', fill: '#0E3323' })
  drawBand(rc, left, COLOUR)
  drawLogoTab(rc, COLOUR)
  drawRibbon(rc, { icon: 'users', ar: 'الفريق', tr: 'Ekip' }, COLOUR)
  drawFooter(rc, COLOUR)

  const head: Line[] = [{ runs: twoTone(t('titleAr')!, rc.story ? 60 : 54, '#F07261', K.white), lh: 1.2 }]
  const sub: Run[] = []
  const tr = t('titleTr')
  const term = t('term')
  if (tr) sub.push(play(tr, 30, '#9ED8D2', true, 700))
  if (tr && term) sub.push(sans('   |   ', 24, '#7FA393'))
  if (term) sub.push(sans(term, 24, '#DDE7E1', 600))
  if (sub.length) head.push({ runs: sub, gap: 2 })
  drawStack(rc, head, { x: RIGHT, align: 'right', maxWidth: W - 70 - 230, top: c.top + 176 })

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
