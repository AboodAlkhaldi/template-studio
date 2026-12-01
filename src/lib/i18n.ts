'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Lang } from './render/types'

const STRINGS = {
  appTitle: { ar: 'استوديو القوالب', tr: 'Şablon Stüdyosu' },
  chooseTemplate: { ar: 'اختر القالب', tr: 'Şablon seç' },
  size: { ar: 'المقاس', tr: 'Boyut' },
  post: { ar: 'منشور ٤:٥ (إنستغرام / واتساب)', tr: 'Gönderi 4:5 (Instagram / WhatsApp)' },
  story: { ar: 'ستوري ٩:١٦', tr: 'Hikâye 9:16' },
  background: { ar: 'الظل', tr: 'Gölge' },
  textured: { ar: 'أخضر بملمس', tr: 'Dokulu yeşil' },
  solid: { ar: 'أخضر سادة', tr: 'Düz yeşil' },
  logo: { ar: 'الشعار', tr: 'Logo' },
  logoAuto: { ar: 'تلقائي', tr: 'Otomatik' },
  logoLight: { ar: 'لخلفية فاتحة', tr: 'Açık zemin' },
  logoDark: { ar: 'لخلفية داكنة', tr: 'Koyu zemin' },
  logoHint: {
    ar: 'تلقائي: يختار نسخة الشعار حسب لون الصورة خلفه. غيّره يدويًا إذا لم يظهر بوضوح.',
    tr: 'Otomatik: logo sürümü arkadaki fotoğrafın rengine göre seçilir. Net görünmezse elle değiştirin.',
  },
  photo: { ar: 'الصورة', tr: 'Fotoğraf' },
  photoOptional: { ar: 'الصورة (اختيارية — تظهر بالأبيض والأسود)', tr: 'Fotoğraf (isteğe bağlı — siyah beyaz görünür)' },
  choosePhoto: { ar: 'اختر صورة', tr: 'Fotoğraf seç' },
  changePhoto: { ar: 'تغيير الصورة', tr: 'Fotoğrafı değiştir' },
  removePhoto: { ar: 'إزالة الصورة', tr: 'Fotoğrafı kaldır' },
  zoom: { ar: 'التكبير', tr: 'Yakınlaştırma' },
  reset: { ar: 'إعادة الضبط', tr: 'Sıfırla' },
  dragHint: {
    ar: 'اسحب الصورة داخل المعاينة لتحريكها، وكبّرها بإصبعين أو بالشريط.',
    tr: 'Fotoğrafı önizlemede sürükleyerek taşıyın; iki parmakla veya kaydırıcıyla yakınlaştırın.',
  },
  texts: { ar: 'النصوص', tr: 'Metinler' },
  optional: { ar: 'اختياري', tr: 'isteğe bağlı' },
  download: { ar: 'تحميل الصورة', tr: 'Görseli indir' },
  share: { ar: 'مشاركة', tr: 'Paylaş' },
  missing: { ar: 'أكمل أولاً:', tr: 'Önce şunları doldurun:' },
  members: { ar: 'الأعضاء', tr: 'Üyeler' },
  addMember: { ar: '+ إضافة عضو', tr: '+ Üye ekle' },
  remove: { ar: 'حذف', tr: 'Sil' },
  up: { ar: 'للأعلى', tr: 'Yukarı' },
  down: { ar: 'للأسفل', tr: 'Aşağı' },
  roleAr: { ar: 'المنصب (عربي)', tr: 'Görev (Arapça)' },
  roleTr: { ar: 'المنصب (تركي)', tr: 'Görev (Türkçe)' },
  name: { ar: 'الاسم', tr: 'İsim' },
  member: { ar: 'عضو', tr: 'Üye' },
  teamHint: {
    ar: 'الأول في الأعلى، والثاني تحته، والبقية في صفوف أسفلهما.',
    tr: 'İlk kişi en üstte, ikinci altında, diğerleri alt sıralarda.',
  },
  settings: { ar: 'الإعدادات', tr: 'Ayarlar' },
  city: { ar: 'اسم المدينة (يظهر بجانب FÖDERN)', tr: 'Şehir adı (FÖDERN yanında görünür)' },
  handle: { ar: 'حساب إنستغرام (اختياري)', tr: 'Instagram hesabı (isteğe bağlı)' },
  settingsNote: { ar: 'تُحفظ على هذا الجهاز فقط.', tr: 'Yalnızca bu cihazda saklanır.' },
  close: { ar: 'إغلاق', tr: 'Kapat' },
  logout: { ar: 'خروج', tr: 'Çıkış' },
  themeLight: { ar: 'الوضع الفاتح', tr: 'Açık tema' },
  themeDark: { ar: 'الوضع الداكن', tr: 'Koyu tema' },
  login: { ar: 'تسجيل الدخول', tr: 'Giriş yap' },
  username: { ar: 'اسم المستخدم', tr: 'Kullanıcı adı' },
  password: { ar: 'كلمة المرور', tr: 'Şifre' },
  invalid: { ar: 'اسم المستخدم أو كلمة المرور غير صحيحة', tr: 'Kullanıcı adı veya şifre hatalı' },
  notConfigured: { ar: 'حساب الدخول غير مُعدّ على الخادم بعد', tr: 'Sunucuda giriş bilgileri henüz ayarlanmamış' },
  networkError: { ar: 'تعذّر الاتصال، حاول مرة أخرى', tr: 'Bağlantı kurulamadı, tekrar deneyin' },
  loading: { ar: 'جارٍ التحميل…', tr: 'Yükleniyor…' },
  loadError: { ar: 'تعذّر تحميل ملفات التصميم. حدّث الصفحة.', tr: 'Tasarım dosyaları yüklenemedi. Sayfayı yenileyin.' },
  photoError: { ar: 'تعذّر فتح هذه الصورة', tr: 'Bu fotoğraf açılamadı' },
} as const

export type StringKey = keyof typeof STRINGS

const LANG_KEY = 'ts_lang'

export function useLang() {
  const [lang, setLangState] = useState<Lang>('ar')

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_KEY)
    if (saved === 'ar' || saved === 'tr') setLangState(saved)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    window.localStorage.setItem(LANG_KEY, l)
    setLangState(l)
  }, [])

  const t = useCallback((k: StringKey) => STRINGS[k][lang], [lang])
  return { lang, setLang, t }
}
