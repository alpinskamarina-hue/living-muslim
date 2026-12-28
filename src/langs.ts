// «Языки» as one place (05.12.2026, mockup approved): each course language has one daily lesson
// (review of words → new lesson → dialog → speak), a start level and a streak of lesson days.
import type { AppState, LangState } from './types';
import { addDays } from './dates';
import { _t } from './i18n';

export type CourseLang = 'ar' | 'en';
export const COURSE_DAYS = 30;
export const EMPTY_LANGS: LangState = { current: '', decks: {} };

export const langsOf = (s: AppState): LangState => s.langs ?? EMPTY_LANGS;
export const courseOf = (s: AppState, l: CourseLang) => (l === 'ar' ? s.courseAr : s.course);

/** The first-run question: what you already know → the day to start at. */
export const LEVELS: Record<CourseLang, { day: number; t: () => string; s: () => string }[]> = {
  ar: [
    { day: 0, t: () => _t("С нуля"), s: () => _t("Начнём с букв: день 1") },
    { day: 7, t: () => _t("Знаю буквы, читаю медленно"), s: () => _t("Буквы пропустим: день 8") },
    { day: 10, t: () => _t("Читаю Коран, хочу понимать"), s: () => _t("Слова из Корана и фразы: день 11") },
  ],
  en: [
    { day: 0, t: () => _t("С нуля"), s: () => _t("Самые первые фразы: день 1") },
    { day: 10, t: () => _t("Немного знаю"), s: () => _t("Начнём с повседневных тем: день 11") },
  ],
};

/** Record a finished lesson day for the streak. */
/** A lesson finished faster than this was tapped through. */
const LESSON_MS = 3 * 60000;
/** from: when the lesson was opened. */
export const markLessonDay = (l: LangState, lang: string, today: string, from = Date.now()): LangState => {
  const days = { ...(l.days ?? {}) };
  const have = days[lang] ?? [];
  days[lang] = have.includes(today) ? have : [...have, today].slice(-60);
  return { ...l, days, ...(Date.now() - from >= LESSON_MS ? { real: true } : {}) };
};

/** Days in a row with a lesson, ending today or yesterday. */
export const langStreak = (l: LangState, lang: string, today: string): number => {
  const set = new Set(l.days?.[lang] ?? []);
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n += 1; d = addDays(d, -1); }
  return n;
};

/** Is day i open: the start day and everything before it, and the day after a finished one. */
export const dayOpen = (c: { done: number[]; from?: number } | undefined, i: number) =>
  !c ? i === 0 : i <= (c.from ?? 0) || c.done.includes(i - 1) || c.done.includes(i);
