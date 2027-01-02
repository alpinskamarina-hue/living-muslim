// The assistant speaks first (03.12.2026, Nasim chose A + C + B):
// A: a greeting bubble from the round button (new person: «Покажу, с чего начать»), with one-tap answers;
// C: the first time a section is opened, one line about what it can do there and «Попробуем?»;
// B: her line over the «Первая неделя» steps (see Guide.tsx).
// Limits: section lines at most once per section and 3 a day; ✕ on a bubble stops section lines for that day.
import type { Settings } from './types';
import type { Step, Task } from './steps';
import type { SeekNudge } from './seekHelp';
import { signupName } from './cloud';
import { aiName } from './assistant';
import { _t } from './i18n';

export interface Nudge {
  key: string; text: string; yes: string; ask: string;
  /** «Всё ли получается?» (src/feedback.ts): four one-tap answers and «Не спрашивай меня больше». */
  pulse?: { trig: string; sec: string };
  /** Instead of opening the chat, «yes» does this (e.g. the renewal reminder opens the Pro screen). */
  act?: () => void;
  /** A forgotten step (src/steps.ts): «Не сейчас» and «Мне это не нужно» under it. */
  step?: Step; taskId?: number | null;
  /** A free nick ready to take in one tap (src/nickPick.ts). */
  nick?: string;
  /** About a wish from «Что я сейчас ищу» (src/seekHelp.ts); `done`: the last word, goes away by itself. */
  seek?: SeekNudge; done?: boolean;
  /** An answer from «Обращения» told by the assistant. */
  task?: Task;
}

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

/** First name typed on the landing, if it looks like a name. */
export function firstName(): string {
  const n = signupName().trim().split(/\s+/)[0] || '';
  return /^[\p{L}'-]{2,20}$/u.test(n) ? n : '';
}

/** A: the greeting for the very first time, or for days 2–3 of a new person. */
export function greeting(s: Settings, newbie: boolean, first: boolean): Nudge {
  const n = firstName();
  const she = s.me === 'f'; // the assistant speaks as a sister to sisters
  const nm = aiName(s) === _t("Помощник") ? '' : aiName(s);
  if (first && newbie) {
    const hi = n ? _t("Ас-саляму алейкум, {0}!", n) : _t("Ас-саляму алейкум!");
    const me = nm ? (she ? _t("Я {0}, твоя помощница здесь.", nm) : _t("Я {0}, твой помощник здесь.", nm)) : (she ? _t("Я твоя помощница здесь.") : _t("Я твой помощник здесь."));
    return { key: 'hello', text: `${hi} ${me} ${_t("Покажу, с чего начать сегодня, и отвечу на любой вопрос. Начнём?")}`, yes: _t("Да, покажи"), ask: _t("С чего мне начать сегодня?") };
  }
  if (newbie) {
    const hi = n ? _t("С возвращением, {0}!", n) : _t("С возвращением!");
    return { key: 'back', text: `${hi} ${_t("Спроси меня о поездке, умре, учёбе или халяльной еде. Я покажу, где это в приложении.")}`, yes: _t("Что здесь есть?"), ask: _t("Что есть в приложении для меня?") };
  }
  return { key: 'hello', text: `${_t("Ас-саляму алейкум!")} ${_t("Я здесь, если появится вопрос о приложении, вере или твоих планах.")}`, yes: _t("Спросить"), ask: '' };
}

/** C: one line per section, the first time it is opened. Circle, Practice, Goals and Umrah keep their own hint cards. */
function lines(): Record<string, { t: string; q: string }> {
  return {
    basket: { t: _t("Это «Корзина». Скажи, что купить, и я составлю список с бюджетом. Попробуем?"), q: _t("Помоги составить список покупок") },
    quran: { t: _t("Это Коран: перевод, транскрипция и чтецы. Подсказать, с какой суры начать?"), q: _t("С какой суры мне начать читать Коран?") },
    books: { t: _t("Здесь книги и пересказы глав. Подсказать, что почитать для начала?"), q: _t("Что мне почитать в разделе «Книги»?") },
    food: { t: _t("Это «Питание». Сфотографируй тарелку или напиши, что на ней, и я запишу. Попробуем?"), q: _t("Как записать еду?") },
    sadaqa: { t: _t("Это «Садака». Подсказать маленькое доброе дело на сегодня?"), q: _t("Подскажи маленькое доброе дело на сегодня") },
    langs: { t: _t("Это «Языки»: арабский по дням. Помочь выбрать, с чего начать?"), q: _t("С чего начать учить арабский?") },
    halal: { t: _t("Наведи камеру на штрихкод. Если сомневаешься в составе, пришли мне фото этикетки."), q: _t("Как проверить, халяль ли продукт?") },
    safar: { t: _t("Это «Сафар». Скажи, куда едешь, и я помогу собраться в дорогу."), q: _t("Помоги подготовиться к поездке") },
    ramadan: { t: _t("Это Рамадан: пост, таравих, хатм. Составим план на месяц?"), q: _t("Помоги составить план на Рамадан") },
    plans: { t: _t("Это твой календарь. Скажи, что запланировать, и я добавлю."), q: _t("Как добавить план в календарь?") },
    quit: { t: _t("Здесь можно оставить вредную привычку, мягко и без вины. Помочь начать?"), q: _t("Помоги оставить вредную привычку") },
    health: { t: _t("Это «Здоровье»: сон, вода, шаги. Подсказать, с чего начать?"), q: _t("С чего начать в разделе «Здоровье»?") },
    azkar: { t: _t("Это утренние и вечерние азкары. Рассказать, когда их читать?"), q: _t("Когда читать утренние и вечерние азкары?") },
    videos: { t: _t("Здесь курсы и видеоуроки. Подобрать курс под тебя?"), q: _t("Какой курс мне подойдёт?") },
    tests: { t: _t("Тесты помогут понять, что даётся труднее. Подсказать, какой пройти первым?"), q: _t("Какой тест мне пройти первым?") },
    khutba: { t: _t("Это перевод хутбы в мечети. Рассказать, как им пользоваться?"), q: _t("Как пользоваться переводом хутбы?") },
    qibla: { t: _t("Здесь кибла и мечети рядом. Если что-то не так с направлением, спроси меня."), q: _t("Как точнее найти киблу?") },
  };
}

const today = () => new Date().toISOString().slice(0, 10);

/** C: the line for a section opened now, or null (seen before, 3 already today, or quiet today). */
export function sectionLine(sec: string): Nudge | null {
  const l = lines()[sec];
  if (!l) return null;
  let seen: string[] = [];
  try { seen = JSON.parse(get('lm.ai.secs') || '[]') as string[]; } catch { /* */ }
  if (seen.includes(sec)) return null;
  let d = { d: '', n: 0, q: false };
  try { d = { ...d, ...(JSON.parse(get('lm.ai.secn') || '{}') as object) }; } catch { /* */ }
  if (d.d === today() && (d.q || d.n >= 3)) return null;
  return { key: `sec:${sec}`, text: l.t, yes: _t("Попробуем"), ask: l.q };
}

/** Remember that a section line was shown (it never comes back for that section). */
export function sectionShown(sec: string) {
  let seen: string[] = [];
  try { seen = JSON.parse(get('lm.ai.secs') || '[]') as string[]; } catch { /* */ }
  if (!seen.includes(sec)) set('lm.ai.secs', JSON.stringify([...seen, sec].slice(-60)));
  let d = { d: '', n: 0, q: false };
  try { d = { ...d, ...(JSON.parse(get('lm.ai.secn') || '{}') as object) }; } catch { /* */ }
  set('lm.ai.secn', JSON.stringify(d.d === today() ? { ...d, n: d.n + 1 } : { d: today(), n: 1, q: false }));
}

/** ✕ on a bubble: no more section lines today. */
export function quietToday() {
  let d = { d: '', n: 0, q: false };
  try { d = { ...d, ...(JSON.parse(get('lm.ai.secn') || '{}') as object) }; } catch { /* */ }
  set('lm.ai.secn', JSON.stringify(d.d === today() ? { ...d, q: true } : { d: today(), n: 0, q: true }));
}

/** Sections tell the assistant they were opened (usage.ts openSec). */
export function onSection(f: (sec: string) => void) {
  const h = (e: Event) => f(String((e as CustomEvent).detail || ''));
  window.addEventListener('lm:sec', h);
  return () => window.removeEventListener('lm:sec', h);
}

// Which section the person is in (05.12.2026, Nasim): the assistant knows that screen in depth (api/_svcguide.js)
// and, opened there, gives advice from the person's own data in it. «assistant» is the chat itself, not a section.
let cur = '';
try { window.addEventListener('lm:sec', (e) => { const v = String((e as CustomEvent).detail || ''); if (v && v !== 'assistant') cur = v; }); } catch { /* */ }
export const currentSec = () => cur;
/** A service page sets its section itself (it may open before the chat's code is loaded). */
export const setCurrentSec = (v: string) => { if (v) cur = v; };

/** Sections where, opened the first time today, the assistant gives advice from the person's data at once. */
function adviceNames(): Record<string, string> {
  return {
    today: _t("Сегодня"), practice: _t("Развитие"), health: _t("Здоровье"), food: _t("Питание"), books: _t("Книги"), quran: _t("Коран"),
    langs: _t("Языки"), sadaqa: _t("Садака"), basket: _t("Корзина"), azkar: _t("Азкары"), sunnah: _t("Сунна-намазы"), videos: _t("Курсы"),
    goals: _t("Цели"), plans: _t("Планы"), quit: _t("Хочу оставить"), ramadan: _t("Рамадан"), umrah: _t("Умра"), safar: _t("Сафар"),
  };
}
const ADV = 'lm.ai.adv';
/** The advice question for the section open now, or null (not such a section, already today, or 4 today). */
export function adviceFor(): { sec: string; q: string } | null {
  const nm = adviceNames()[cur];
  if (!nm) return null;
  let d: { d: string; s: string[] } = { d: '', s: [] };
  try { d = { ...d, ...(JSON.parse(get(ADV) || '{}') as object) }; } catch { /* */ }
  if (d.d === today() && (d.s.includes(cur) || d.s.length >= 4)) return null;
  return { sec: cur, q: _t("Что посоветуешь мне сейчас в разделе «{0}»?", nm) };
}
export function adviceGiven(sec: string) {
  let d: { d: string; s: string[] } = { d: '', s: [] };
  try { d = { ...d, ...(JSON.parse(get(ADV) || '{}') as object) }; } catch { /* */ }
  set(ADV, JSON.stringify(d.d === today() ? { d: d.d, s: [...d.s, sec] } : { d: today(), s: [sec] }));
}
