// «Смысл аята»: a habit of studying the meaning of one chosen ayah, kept apart from reading the Quran (10.12.2026).
// Plain reading never ticks it; it is ticked only on the ayah's own screen with «Понял смысл».
import type { Habit } from './types';
import { AYAHS, surahName } from './goals';
import { _t } from './i18n';

/** «Смысл одного аята…», тафсир, тадаббур, meaning, understand. */
export const MEANING = /смысл|тафсир|тадаббур|значени|поним|изуча|meaning|tafsir|tadabbur|understand|reflect/;
export const isMeaning = (h: Pick<Habit, 'action'>) => MEANING.test(h.action.toLowerCase());

/** The prayer order: al-Fatiha, then the short surahs most often recited in prayer. */
export const PRAYER_ORDER = [1, 112, 113, 114, 108, 103, 110, 109, 105, 106, 107, 111, 97, 95, 94, 93];

export type Study = NonNullable<Habit['study']>;
export const studyOf = (h: Habit): Study => h.study ?? { s: 1, a: 1, order: true, n: 0 };
export const ayahCount = (s: number) => AYAHS[s - 1] ?? 1;

/** The next ayah after s:a: on in the surah, then the next surah (in the prayer order, or in the mushaf). */
export function nextAyah(st: Study): Study {
  if (st.a < ayahCount(st.s)) return { ...st, a: st.a + 1 };
  if (st.order) {
    const i = PRAYER_ORDER.indexOf(st.s);
    if (i >= 0 && i < PRAYER_ORDER.length - 1) return { ...st, s: PRAYER_ORDER[i + 1], a: 1 };
  }
  return { ...st, s: st.s >= 114 ? 1 : st.s + 1, a: 1 };
}

export const ayahLabel = (st: { s: number; a: number }) => `${surahName(st.s)} ${st.s}:${st.a}`;
export const meaningTitle = (h: Habit) => _t("Смысл аята: {0}", ayahLabel(studyOf(h)));
