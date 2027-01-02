// The text of the Quran with translations, loaded once (public/quran-*.json). Apart from components/Quran.tsx, so that an online
// lesson (components/LessonPage.tsx) does not carry the whole reader with it.
import { _t } from './i18n';

// [arabic name, transliteration, russian name, meccan|medinan, [[arabic, russian], ...]]
export type Surah = [string, string, string, string, [string, string][]];

export type QLang = 'ru' | 'en' | 'tr';
export const Q_LANGS: { id: QLang; label: string; src: string }[] = [
  { id: 'ru', label: _t("Русский"), src: _t("перевод смыслов Э. Кулиева") },
  { id: 'en', label: 'English', src: 'Saheeh International' },
  { id: 'tr', label: 'Türkçe', src: _t("перевод на турецкий") },
];

const cache: Partial<Record<QLang, Promise<Surah[]>>> = {};
export function loadQuran(lang: QLang) {
  if (!cache[lang]) {
    // From the site root, so the Quran's own pages (/quran/94/5) find it too; the one-file build keeps it beside.
    const p = fetch(`${import.meta.env.BASE_URL === '/' ? '/' : './'}quran-${lang}.json`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Surah[]>;
    });
    p.catch(() => { delete cache[lang]; });
    cache[lang] = p;
  }
  return cache[lang]!;
}
