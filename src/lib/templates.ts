import { C, drawArcs, drawHeader, drawLogo, drawPhoto, drawPhotoBox, drawShadow, frame, LOGO_H, metaLine } from './render/common'
import { drawStack, wrap, type Line, type Run } from './render/text'
import type { Member, PhotoState, RC } from './render/types'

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

/** Arc paths in 1080×1350 post coordinates (story versions are moved/stretched in drawArcs). */
const ARCS: Record<string, [string, string]> = {
  visit: ['M0,1125 C300,1062 780,1044 1080,1088 C780,1058 300,1078 0,1125 Z', 'M0,1145 C300,1082 780,1064 1080,1108 C780,1078 300,1098 0,1145 Z'],
  invite: ['M0,1228 C330,1182 640,984 1080,846 C640,1002 330,1200 0,1228 Z', 'M0,1248 C330,1202 640,1006 1080,866 C640,1024 330,1220 0,1248 Z'],
  recap: ['M0,1186 C300,1154 780,1146 1080,1164 C780,1156 300,1166 0,1186 Z', 'M0,1202 C300,1170 780,1162 1080,1180 C780,1172 300,1182 0,1202 Z'],
  announce: ['M676,0 C566,380 566,960 686,1350 C588,960 588,380 676,0 Z', 'M702,0 C594,380 594,960 712,1350 C614,960 614,380 702,0 Z'],
  congrats: ['M40,420 C20,800 230,1060 540,1090 C260,1044 56,790 40,420 Z', 'M310,1100 C640,1130 960,970 1040,600 C994,950 670,1114 310,1100 Z'],
  eid: ['M0,900 C300,1000 780,1000 1080,900 C780,978 300,978 0,900 Z', 'M0,922 C300,1022 780,1022 1080,922 C780,1000 300,1000 0,922 Z'],
  national: ['M0,1128 C300,1086 780,1076 1080,1100 C780,1090 300,1100 0,1128 Z', 'M0,1146 C300,1104 780,1094 1080,1118 C780,1108 300,1118 0,1146 Z'],
}

const amiri = (text: string, size: number, color: string = C.white): Run => ({ text, font: 'amiri', size, weight: 700, color })
const sans = (text: string, size: number, color: string = C.white, weight = 400): Run => ({ text, font: 'sans', size, weight, color })
const play = (text: string, size: number, color: string = C.white, italic = false, weight = 600): Run => ({ text, font: 'playfair', size, weight, color, italic })

// ---------------------------------------------------------------------------------------------

const visitFields: FieldDef[] = [
  { key: 'nameAr', label: { ar: 'الجهة أو الشخص (عربي)', tr: 'Kurum / kişi (Arapça)' }, dir: 'rtl', max: 40, required: true, placeholder: '[اسم الجهة أو الشخص]' },
  { key: 'nameTr', label: { ar: 'الجهة أو الشخص (تركي)', tr: 'Kurum / kişi (Türkçe)' }, dir: 'ltr', max: 40, placeholder: '[Kurum / Kişi Adı]' },
  { key: 'date', label: { ar: 'التاريخ', tr: 'Tarih' }, dir: 'ltr', max: 24, placeholder: '[GG.AA.YYYY]' },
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
 * How far each bottom shadow was raised (px, post coordinates) to fit the phone-readable text,
 * and how far the announcement column moved left. MUST match scripts/generate_assets.py.
 */
const RAISE = { invite: 90, recap: 90, congrats: 90, national: 40, condolence: 110 }
const ANNOUNCE_DX = -40
/** Logo height when it sits inside a shadow rather than in the top-left corner. */
const LOGO_SMALL = 96

export const TEMPLATES: TemplateDef[] = [
  {
    id: 'visit',
    label: { ar: 'زيارة', tr: 'Ziyaret' },
    photo: 'required',
    fields: visitFields,
    draw(rc, v, photo) {
      const t = reader(visitFields, v)
      const f = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'visit')
      drawArcs(rc, ARCS.visit, { dy: f.dy })
      drawHeader(rc, { ar: 'زيارة', tr: 'ZİYARET', bg: C.red, fg: C.white })
      const lines: Line[] = [{ runs: [amiri(t('nameAr')!, 54, C.salmon), amiri('زيارة إلى ', 54)] }]
      const tr = t('nameTr')
      if (tr) lines.push({ runs: [play(tr, 34, C.salmon, true), play(' Ziyareti', 34, C.white, true)], gap: 2 })
      lines.push(metaLine(rc, t('date')))
      drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 128, bottom: rc.H - 32 - f.pad, shadow: C.textShadow })
    },
  },
  {
    id: 'invite',
    label: { ar: 'دعوة لفعالية', tr: 'Etkinlik daveti' },
    photo: 'required',
    fields: inviteFields,
    draw(rc, v, photo) {
      const t = reader(inviteFields, v)
      const f = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'invite')
      drawArcs(rc, ARCS.invite, { dy: f.dy - RAISE.invite })
      drawHeader(rc, { ar: 'دعوة', tr: 'DAVET', bg: C.red, fg: C.white })
      const when = [t('date'), t('time')].filter(Boolean).join('  ·  ')
      const lines: Line[] = [
        { runs: [sans('DAVETLİSİNİZ · ', 22, C.salmon, 600), sans('ندعوكم لحضور', 22, C.salmon, 700)] },
        { runs: [amiri(t('titleAr')!, 52)], gap: 4 },
      ]
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 34, C.white, false, 700)], gap: 0 })
      // label pieces kept separate: in a right-to-left run, trailing spaces end up on the wrong side
      lines.push({ runs: [sans('Tarih · ', 24, C.meta), sans('الموعد', 24, C.meta), sans('    ', 24, C.meta), sans(when, 24, C.white, 600)], gap: 12 })
      lines.push({ runs: [sans('Yer · ', 24, C.meta), sans('المكان', 24, C.meta), sans('    ', 24, C.meta), sans(t('place')!, 24, C.white, 600)], gap: 0 })
      const link = t('link')
      if (link) lines.push({ runs: [sans('Kayıt · ', 24, C.salmon, 600), sans('للتسجيل', 24, C.salmon, 600), sans('    ', 24, C.salmon), sans(link, 24, C.white, 600)], gap: 6 })
      lines.push({ ...metaLine(rc, null), gap: 10 })
      drawStack(rc, lines, { x: rc.W - 64, align: 'right', maxWidth: 520, bottom: rc.H - 32 - f.pad, shadow: C.textShadow })
    },
  },
  {
    id: 'recap',
    label: { ar: 'من فعالياتنا', tr: 'Etkinlikten kareler' },
    photo: 'required',
    fields: recapFields,
    draw(rc, v, photo) {
      // Photo-first: logo and category live in the bottom band, the top of the photo stays clean.
      const t = reader(recapFields, v)
      const f = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'recap')
      drawArcs(rc, ARCS.recap, { dy: f.dy - RAISE.recap })
      const logoW = (rc.assets.logoOnDark.width * LOGO_SMALL) / rc.assets.logoOnDark.height
      const right = rc.W - 64
      const lines: Line[] = [
        { runs: [sans('ETKİNLİKTEN · ', 22, C.salmon, 600), sans('من فعالياتنا', 22, C.salmon, 700)] },
        { runs: [amiri(t('titleAr')!, 48)], gap: 2 },
      ]
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 32, C.white, true)], gap: 0 })
      lines.push(metaLine(rc, t('date')))
      const box = drawStack(rc, lines, { x: right, align: 'right', maxWidth: right - (56 + logoW + 40), bottom: rc.H - 32 - f.pad, shadow: C.textShadow })
      drawLogo(rc, 56, box.bottom - LOGO_SMALL, LOGO_SMALL)
    },
  },
  {
    id: 'announce',
    label: { ar: 'إعلان', tr: 'Duyuru' },
    photo: 'required',
    fields: announceFields,
    draw(rc, v, photo) {
      // Logo and tag both sit at the top of the shadow column; the photo side stays clean.
      const t = reader(announceFields, v)
      const { top } = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'announce')
      drawArcs(rc, ARCS.announce, { dx: ANNOUNCE_DX, sy: rc.H / 1350 })
      const left = 730 + ANNOUNCE_DX
      const right = rc.W - 52
      const colW = right - left
      drawHeader(rc, { ar: 'إعلان', tr: 'DUYURU', bg: C.red, fg: C.white }, { logo: { x: left, y: top + (LOGO_H - LOGO_SMALL) / 2, h: LOGO_SMALL } })
      const lines: Line[] = []
      const titleAr: Omit<Run, 'text'> = { font: 'amiri', size: 46, weight: 700, color: C.white }
      wrap(rc, t('titleAr')!, titleAr, colW, 3).forEach((s) => lines.push({ runs: [{ ...titleAr, text: s }], align: 'right', x: right, lh: 1.25 }))
      const bodyAr = t('bodyAr')
      if (bodyAr) {
        const st: Omit<Run, 'text'> = { font: 'sans', size: 24, color: C.meta }
        wrap(rc, bodyAr, st, colW, 6).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], align: 'right', x: right, gap: i ? 0 : 10, lh: 1.5 }))
      }
      const titleTr = t('titleTr')
      const bodyTr = t('bodyTr')
      if (titleTr || bodyTr) lines.push({ runs: [], rule: { color: '#5E7D6D', width: 1 }, align: 'left', x: left, gap: 18, maxWidth: colW })
      if (titleTr) {
        const st: Omit<Run, 'text'> = { font: 'playfair', size: 32, weight: 700, color: C.salmon }
        wrap(rc, titleTr, st, colW, 3).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], align: 'left', x: left, gap: i ? 0 : 18, lh: 1.25 }))
      }
      if (bodyTr) {
        const st: Omit<Run, 'text'> = { font: 'sans', size: 22, color: C.meta }
        wrap(rc, bodyTr, st, colW, 6).forEach((s, i) => lines.push({ runs: [{ ...st, text: s }], align: 'left', x: left, gap: i ? 0 : 8, lh: 1.5 }))
      }
      lines.push({ ...metaLine(rc, null, C.meta, 20), align: 'left', x: left, gap: 22 })
      const blockTop = top + LOGO_H + 40
      const blockBottom = rc.H - (rc.story ? 260 : 48)
      drawStack(rc, lines, { x: right, align: 'right', maxWidth: colW, middle: (blockTop + blockBottom) / 2, shadow: C.textShadow })
    },
  },
  {
    id: 'congrats',
    label: { ar: 'تهنئة', tr: 'Tebrik' },
    photo: 'required',
    fields: congratsFields,
    draw(rc, v, photo) {
      const t = reader(congratsFields, v)
      const f = frame(rc)
      const sy = rc.story ? (rc.H - 200) / 1350 : 1
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'congrats')
      drawArcs(rc, ARCS.congrats, { dy: -RAISE.congrats * sy, sy })
      drawHeader(rc, { ar: 'تهنئة', tr: 'TEBRİK', bg: C.salmon, fg: C.forest })
      const lines: Line[] = [{ runs: [amiri('ألف مبروك', 50, C.salmon)] }, { runs: [amiri(t('nameAr')!, 50)], gap: 0 }]
      const tr = t('nameTr')
      if (tr) lines.push({ runs: [play(`Tebrikler, ${tr}!`, 32, C.white, true)], gap: 0 })
      const occ = [t('occAr'), t('occTr')].filter(Boolean) as string[]
      if (occ.length) {
        const runs: Run[] = []
        occ.forEach((s, i) => {
          if (i) runs.push(sans('   ·   ', 22, C.sep))
          runs.push(sans(s, 22, C.meta))
        })
        lines.push({ runs, gap: 4 })
      }
      lines.push({ ...metaLine(rc, null, C.meta, 20), gap: 8 })
      drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 128, bottom: rc.H - 28 - f.pad, shadow: C.textShadow })
    },
  },
  {
    id: 'eid',
    label: { ar: 'عيد ومناسبات', tr: 'Bayram ve özel gün' },
    photo: 'required',
    fields: eidFields,
    draw(rc, v, photo) {
      // Greeting-card layout: the logo sits centred in the bowl, above the greeting.
      const t = reader(eidFields, v)
      const f = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'eid')
      drawArcs(rc, ARCS.eid, { dy: f.dy })
      drawHeader(rc, { ar: t('tagAr') ?? '', tr: t('tagTr') ?? '', bg: C.salmon, fg: C.forest }, { logo: false })
      const lines: Line[] = [{ runs: [amiri(t('greetAr')!, 80)] }]
      const tr = t('greetTr')
      if (tr) lines.push({ runs: [play(tr, 34, C.salmon, true)], gap: 0 })
      lines.push(metaLine(rc, t('lineAr')))
      const box = drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 128, bottom: rc.H - 28 - f.pad, shadow: C.textShadow })
      drawLogo(rc, rc.W / 2, box.top - 12 - LOGO_SMALL, LOGO_SMALL, { align: 'center' })
    },
  },
  {
    id: 'national',
    label: { ar: 'ذكرى وطنية', tr: 'Anma günü' },
    photo: 'required',
    fields: nationalFields,
    draw(rc, v, photo) {
      // The logo is centred in the dark top band.
      const t = reader(nationalFields, v)
      const f = frame(rc)
      drawPhoto(rc, photo, { label: PHOTO_LABEL })
      drawShadow(rc, 'national')
      drawArcs(rc, ARCS.national, { dy: f.dy - RAISE.national })
      drawHeader(rc, { ar: 'ذكرى', tr: 'ANMA', bg: C.red, fg: C.white }, { logo: { x: rc.W / 2, y: f.top, h: LOGO_H, align: 'center' } })
      const lines: Line[] = []
      const kicker = t('kicker')
      if (kicker) lines.push({ runs: [sans(kicker, 24, C.salmon, 600)] })
      lines.push({ runs: [amiri(t('titleAr')!, 60)], gap: 2 })
      const tr = t('titleTr')
      if (tr) lines.push({ runs: [play(tr, 34, C.white, false, 700)], gap: 0 })
      lines.push(metaLine(rc, t('date')))
      drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 128, bottom: rc.H - 30 - f.pad, shadow: C.textShadow })
    },
  },
  {
    id: 'condolence',
    label: { ar: 'تعزية', tr: 'Taziye' },
    photo: 'optional',
    fields: condolenceFields,
    draw(rc, v, photo) {
      // Calm, centred composition: a small grey logo above the verse.
      const t = reader(condolenceFields, v)
      const f = frame(rc)
      if (photo.img) drawPhoto(rc, photo, { grey: true, label: PHOTO_LABEL })
      else {
        rc.ctx.fillStyle = '#3A3A3A'
        rc.ctx.fillRect(0, 0, rc.W, rc.H)
      }
      drawShadow(rc, 'condolence', { grey: true, solid: '#0B0B0B' })
      drawHeader(rc, { ar: 'تعزية', tr: 'TAZİYE', bg: '#FDFDFD', fg: '#111111' }, { grey: true, logo: false })
      const lines: Line[] = [{ runs: [amiri(t('verse')!, 48)] }, { runs: [amiri(t('nameAr')!, 44)], gap: 2 }]
      const tr = t('nameTr')
      if (tr) lines.push({ runs: [play(`${tr} için Allah’tan rahmet, ailesine başsağlığı dileriz.`, 26, '#D9D9D9', true, 600)], gap: 2 })
      lines.push({ ...metaLine(rc, null, '#BDBDBD', 20), gap: 8 })
      const box = drawStack(rc, lines, { x: rc.W / 2, align: 'center', maxWidth: rc.W - 128, bottom: rc.H - 30 - f.pad, shadow: 'rgba(0,0,0,0.7)' })
      // extra room: the verse's diacritics rise above its line box
      drawLogo(rc, rc.W / 2, box.top - 34 - 84, 84, { grey: true, align: 'center' })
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

/**
 * Recap carousel: slides 2..N. Same band as the first slide (so the carousel looks like one set),
 * with the logo and an "n / N" counter instead of the title. values: { index, total }.
 */
export const RECAP_SLIDE: TemplateDef = {
  id: 'recap-slide',
  label: { ar: 'شريحة', tr: 'Slayt' },
  photo: 'required',
  fields: [],
  draw(rc, v, photo) {
    const f = frame(rc)
    drawPhoto(rc, photo, { label: PHOTO_LABEL })
    drawShadow(rc, 'recap')
    drawArcs(rc, ARCS.recap, { dy: f.dy - RAISE.recap })
    const lines: Line[] = [{ runs: [sans(`${v.index ?? ''} / ${v.total ?? ''}`, 34, C.salmon, 700)] }, metaLine(rc, null)]
    const box = drawStack(rc, lines, { x: rc.W - 64, align: 'right', maxWidth: 640, bottom: rc.H - 32 - f.pad, shadow: C.textShadow })
    drawLogo(rc, 56, box.bottom - LOGO_SMALL, LOGO_SMALL)
  },
}

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]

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

const TEAM_ARCS = {
  top: ['M760,-20 C980,60 1110,260 1100,520 C1060,300 940,120 760,-20 Z', 'M700,-20 C960,90 1100,320 1080,600 C1030,350 900,140 700,-20 Z'] as [string, string],
  bottom: ['M-20,1440 C40,1680 240,1850 520,1940 C260,1830 70,1660 -20,1440 Z', 'M-20,1360 C20,1640 220,1840 560,1960 C250,1810 40,1620 -20,1360 Z'] as [string, string],
}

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
  const { ctx, W, H } = rc
  // background
  if (rc.style === 'textured') {
    ctx.drawImage(rc.assets.green, 0, 0)
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 100, W / 2, H * 0.45, H * 0.75)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.35)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, H * 0.75)
    g.addColorStop(0, '#15382A')
    g.addColorStop(0.6, C.forest)
    g.addColorStop(1, '#08170F')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  drawArcs(rc, TEAM_ARCS.top)
  drawArcs(rc, TEAM_ARCS.bottom, { dy: rc.story ? 0 : -570 })

  const top = rc.story ? 180 : 48
  drawLogo(rc, W / 2, top, LOGO_H, { align: 'center' })
  const head: Line[] = [{ runs: [amiri(t('titleAr')!, rc.story ? 56 : 50)] }]
  const sub: Run[] = []
  const tr = t('titleTr')
  const term = t('term')
  if (tr) sub.push(play(tr, 28, C.salmon, true))
  if (tr && term) sub.push(sans('   |   ', 24, C.sep))
  if (term) sub.push(sans(term, 24, C.meta))
  if (sub.length) head.push({ runs: sub, gap: 2 })
  const headBox = drawStack(rc, head, { x: W / 2, align: 'center', maxWidth: W - 160, top: top + 130, shadow: C.textShadow })

  // footer brand with rules
  const footY = H - (rc.story ? 220 : 44)
  const brand = metaLine(rc, null, C.meta, 22)
  drawStack(rc, [{ ...brand, gap: 0 }], { x: W / 2, align: 'center', maxWidth: W - 300, middle: footY, shadow: null })
  ctx.fillStyle = '#3F5A4C'
  ctx.fillRect(64, footY, 230, 1)
  ctx.fillRect(W - 64 - 230, footY, 230, 1)

  // org chart
  const rows = rowsFor(members.length)
  if (!rows.length) return
  const PH = 200
  const TEXT = 150
  const GAP = 56
  const rowH = PH + 12 + TEXT
  const total = rows.length * rowH + (rows.length - 1) * GAP
  const areaTop = headBox.bottom + (rc.story ? 56 : 34)
  const areaBottom = footY - (rc.story ? 50 : 34)
  const k = Math.min(1, (areaBottom - areaTop) / total)
  let y = areaTop + (areaBottom - areaTop - total * k) / 2

  const lineColor = '#5E7D6D'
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
      const px = centers[i] - pw / 2
      drawPhotoBox(rc, m.photo, px, y, pw, ph, 18 * k, m)
      ctx.save()
      ctx.strokeStyle = C.salmon
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.roundRect(px - 2, y - 2, pw + 4, ph + 4, 18 * k + 2)
      ctx.stroke()
      ctx.restore()
      const lines: Line[] = [{ runs: [sans(m.roleAr.trim() || '[المنصب]', 32 * k, C.white, 600)] }]
      if (m.roleTr.trim()) lines.push({ runs: [sans(m.roleTr.trim(), 22 * k, C.meta)], gap: 0 })
      lines.push({ runs: [amiri(m.name.trim() || '[الاسم]', 44 * k, C.salmon)], gap: 0 })
      drawStack(rc, lines, { x: centers[i], align: 'center', maxWidth: colW, top: y + ph + 12 * k, shadow: C.textShadow })
    })
    y += rowH * k + GAP * k
  })

  // connectors between rows
  ctx.fillStyle = lineColor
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
}
