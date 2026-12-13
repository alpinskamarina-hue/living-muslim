// «Разговор» of the English mini-app (13.12.2026): the 30 lessons of the A1 course as 30 everyday situations to
// talk through with the AI partner, the 5 weeks of the path, the weekly situation at the end of each week.
import { A1 } from './a1';
import { _t } from '../i18n';
import type { TalkLog } from '../types';

/** The partner's role in each lesson's situation (for the model, in English) and the icon of the row. */
const ROLES: [string, string][] = [
  ['a new neighbour you meet at the mosque after the prayer', '🤝'],
  ['a fellow traveller sitting next to you on a train', '🚆'],
  ['a guest at a dinner who asks about your work', '💼'],
  ['a friend who asks about your family', '👨‍👩‍👧'],
  ['a receptionist who asks your age and phone number', '🔢'],
  ['a friend who asks about your usual day', '🌤'],
  ['a waiter in a halal café', '🍽'],
  ['a shop assistant in a clothes shop', '🛍'],
  ['a passer-by you ask the way to the mosque', '🚕'],
  ['a friend arranging when to meet', '⏰'],
  ['a neighbour chatting about the weather', '🌦'],
  ['a new friend who asks about your free time', '🎨'],
  ['a friend who asks about your plans for the weekend', '📅'],
  ['a clinic receptionist on the phone', '📞'],
  ['a hotel receptionist at check-in', '🏨'],
  ['a doctor who asks what is wrong', '🩺'],
  ['a ticket clerk at the bus station', '🚌'],
  ['a colleague on your first day at work', '🏢'],
  ['a stranger in a queue making small talk', '☕'],
  ['a colleague on Monday morning asking about your weekend', '🗓'],
  ['a friend choosing a restaurant with you', '👍'],
  ['a neighbour inviting you to iftar', '🕌'],
  ['a neighbour you ask for help', '🙏'],
  ['a friend you describe a person to', '🧑'],
  ['an estate agent showing you a flat', '🏠'],
  ['a colleague curious about Ramadan and prayer', '☪'],
  ['airport staff at passport control', '✈'],
  ['a possible customer of your small business', '📈'],
  ['a friend who asks your opinion about life in your city', '💬'],
  ['a new friend: a long free talk about you and your life', '⭐'],
];

export interface Sit { i: number; t: string; goal: string; role: string; ic: string; p: string[] }
export const SITS: Sit[] = A1.map((l, i) => ({ i, t: l.t, goal: l.goal, role: ROLES[i]?.[0] ?? '', ic: ROLES[i]?.[1] ?? '💬', p: l.p.map(([en]) => en) }));

/** The path: 5 weeks of 6 lessons, each closed by the weekly situation (★) = one of the lessons without hints, 2 minutes. */
export const WEEKS: { t: () => string; from: number; to: number; exam: number; star: () => string }[] = [
  { t: () => _t("Я и мои"), from: 0, to: 5, exam: 0, star: () => _t("Новый знакомый") },
  { t: () => _t("Мой день"), from: 6, to: 11, exam: 6, star: () => _t("Заказ в кафе") },
  { t: () => _t("В городе"), from: 12, to: 17, exam: 14, star: () => _t("Регистрация в отеле") },
  { t: () => _t("С людьми"), from: 18, to: 23, exam: 21, star: () => _t("Соседи") },
  { t: () => _t("Моя жизнь"), from: 24, to: 29, exam: 29, star: () => _t("Итоговый разговор") },
];
export const weekOf = (day: number) => Math.max(0, Math.min(WEEKS.length - 1, WEEKS.findIndex((w) => day >= w.from && day <= w.to)));

/** The first question on the start screen (the mockup: three answers). */
export const EN_LEVELS: { day: number; t: () => string; s: () => string }[] = [
  { day: 0, t: () => _t("Почти ничего"), s: () => _t("Начнём со знакомства: день 1") },
  { day: 3, t: () => _t("Понимаю, но боюсь говорить"), s: () => _t("Короткий разогрев: день 4") },
  { day: 10, t: () => _t("Говорю простыми фразами"), s: () => _t("Сразу к диалогам: день 11") },
];
export const GOALS: { id: string; t: () => string }[] = [
  { id: 'work', t: () => _t("Работа") }, { id: 'travel', t: () => _t("Поездки") }, { id: 'study', t: () => _t("Учёба") }, { id: 'mosque', t: () => _t("Соседи и мечеть") }, { id: 'kids', t: () => _t("Дети") },
];

/** Talks a day with the AI partner; without a plan after the free days: one. */
export const TALKS_DAY = 10;
export const talksOn = (log: TalkLog[] | undefined, d: string) => (log ?? []).filter((x) => x.d === d).length;
export const EXAM_SEC = 120;

// ───── «Скажи это по-английски»: did the phone hear roughly the right phrase? ─────
const SHORT: Record<string, string> = { "i'm": 'i am', "i'd": 'i would', "it's": 'it is', "what's": 'what is', "don't": 'do not', "can't": 'cannot', "isn't": 'is not', "that's": 'that is', "i've": 'i have', "you're": 'you are', "we're": 'we are', "let's": 'let us', "there's": 'there is', "where's": 'where is', "he's": 'he is', "she's": 'she is', "didn't": 'did not', "doesn't": 'does not', "i'll": 'i will', "we'll": 'we will' };
export const words = (s: string) => s.toLowerCase().replace(/’/g, "'").split(/\s+/).map((w) => SHORT[w.replace(/[^a-z']/g, '')] ?? w).join(' ').replace(/[^a-z0-9' ]+/g, ' ').replace(/'s\b/g, '').split(/\s+/).filter(Boolean);
const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'is', 'am', 'are', 'do', 'please', 'and', 'for', 'it']);
/** 0..1: how much of the target the person said (key words count double). Also which target words were missing. */
export function match(said: string, target: string): { score: number; missing: string[]; said: string[] } {
  const s = words(said), t = words(target);
  if (!t.length) return { score: 1, missing: [], said: s };
  const have = new Set(s);
  let got = 0, all = 0;
  const missing: string[] = [];
  for (const w of t) {
    const k = STOP.has(w) ? 1 : 2;
    all += k;
    if (have.has(w) || s.some((x) => x.length > 3 && w.length > 3 && (x.startsWith(w.slice(0, -1)) || w.startsWith(x.slice(0, -1))))) got += k; else missing.push(w);
  }
  return { score: got / all, missing, said: s };
}
/** Two key words of a phrase as a hint (the longest ones that are not stop words). */
export const keyWords = (en: string) => [...new Set(words(en).filter((w) => !STOP.has(w)))].sort((a, b) => b.length - a.length).slice(0, 2);
