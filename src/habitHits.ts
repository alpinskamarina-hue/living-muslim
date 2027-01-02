// How long habits are kept, for the open report «Какие привычки люди держат дольше всего» («Стратегия» 2.11, 02.01.2027;
// supabase/habit-watch.sql → lm_hw_hit). Only common counters: the kind of a habit from our own ready lists, the month it began and
// how many weeks it has been kept. A habit the person wrote is «own»: its words never leave the phone. Nothing about who, where or on
// what phone. Only on living-muslim.app and not from robots, like src/circleHits.ts.
import type { AppState, Habit } from './types';
import { consistency } from './store';
import { daysBetween } from './dates';
import { _t } from './i18n';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

/** Habits begun from this day count: of the older ones we would only see those that lived on, and that flatters. */
export const HW_SINCE = '2027-01-02';
/** Week 0 = it began. The server knows the same list. */
export const HW_WEEKS = [0, 1, 2, 4, 8, 12, 16, 20, 26, 39, 52];

/** The names of our ready lists. tests/unit-habit-hits.mjs stops when a list has a name that is not here. */
const READY = (): Record<string, string[]> => ({
  quran: [_t("Читать Коран 1 страницу"), _t("Читать Коран 2 страницы"), _t("1 страница Корана"), _t("1 страница Корана после Фаджра"), _t("Слушать Коран в дороге"), _t("Смысл одного аята из намаза в день"), _t("Тафсир: {0} минут после Фаджра")],
  hifz: [_t("Повторить выученные аяты"), _t("Учить аль-Фатиху: 1 аят в день после Фаджра"), _t("Учить суру: {0} минут после Фаджра"), _t("Читать выученные суры в сунне-намазах")],
  azkar: [_t("Азкары"), _t("Утренние азкары"), _t("Вечерние азкары"), _t("Истигфар 100 раз после Фаджра")],
  salah: [_t("Намаз вовремя"), _t("Фаджр в начале времени"), _t("Вуду сразу после азана")],
  dua: [_t("Дуа за родителей"), _t("Учить тальбию: 1 строка в день")],
  sadaqa: [_t("Садака, хоть немного")],
  sport: [_t("Зарядка 15 минут"), _t("Зарядка после Фаджра")],
  walk: [_t("Прогулка 30 минут"), _t("Прогулка 20 минут после Асра"), _t("Прогулка 30 минут после Асра")],
  food: [_t("Обед без сахара"), _t("Без сладкого после Магриба"), _t("Ужин без добавки"), _t("Стакан воды после каждого намаза")],
  sleep: [_t("Лечь спать до 23:00")],
  phone: [_t("Телефон в другой комнате после Иши"), _t("Первые 30 минут после Фаджра без телефона")],
  book: [_t("Чтение, 10 страниц"), _t("10 страниц книги в день"), _t("Чтение: одна глава"), _t("Чтение {0} минут")],
  study: [_t("Английский 20 минут"), _t("Урок английского"), _t("Арабский: {0} минут после Фаджра"), _t("Арабский {0} минут"), _t("Английский {0} минут"), _t("Арабский 10 минут"), _t("Английский 10 минут"), _t("Один урок")],
  family: [_t("Час с семьёй без телефона"), _t("Ужин без телефона"), _t("Ужин с семьёй без телефона"), _t("Позвонить родителям"), _t("Позвонить родственнику")],
  work: [_t("60 минут глубокой работы"), _t("Час глубокой работы"), _t("План дня из 3 дел"), _t("Один звонок клиенту"), _t("После Иши записать 3 главных дела на завтра")],
  money: [_t("Отложить в копилку"), _t("Откладывать на умру"), _t("Вечером записать траты дня"), _t("Учёт дня, 5 минут"), _t("Составить список перед магазином")],
});

const plain = (s: string) => s.toLowerCase().replace(/\{\d\}|\d+/g, '#').trim();
let names: Map<string, string> | null = null;
/** The kind of a habit: one of our lists, or «own» for everything a person wrote. */
export function habitKind(action: string): string {
  names ??= new Map(Object.entries(READY()).flatMap(([k, l]) => l.map((x) => [plain(x), k] as [string, string])));
  return names.get(plain(action)) ?? 'own';
}

export interface HabitHit { k: string; m: string; w: number }
const keyOf = (h: Habit) => `${h.id}:${h.createdAt}`;

/** What is not told yet. A habit is kept in a week when it was marked on at least half of its last 7 days (days on the road do not count against it).
 *  seen: how far each habit is told already (an index of HW_WEEKS); it lives in the state so that a new phone with the cloud copy does not count twice. */
export function habitHits(s: AppState, today: string): { hits: HabitHit[]; seen: Record<string, number> } {
  const was = s.hw ?? {}, seen: Record<string, number> = {}, hits: HabitHit[] = [];
  for (const h of s.habits) {
    const id = keyOf(h);
    if (id in was) seen[id] = was[id];
    if (h.status !== 'active' || h.ramadan || h.createdAt < HW_SINCE || h.createdAt > today) continue;
    const weeks = Math.floor(daysBetween(h.createdAt, today) / 7), from = (was[id] ?? -1) + 1;
    const c = consistency(s, h, today, 7), kept = !c.total || c.rate >= 0.5;
    let at = from - 1;
    for (let i = from; i < HW_WEEKS.length && HW_WEEKS[i] <= weeks && (i === 0 || kept); i++) { hits.push({ k: habitKind(h.action), m: h.createdAt.slice(0, 7), w: HW_WEEKS[i] }); at = i; }
    if (at >= 0) seen[id] = at;
  }
  return { hits: hits.slice(0, 60), seen };
}

const people = () => /(^|\.)living-muslim\.app$/.test(location.hostname) && navigator.webdriver !== true && !/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent);
let off = false, busy = false;
/** Tells it and remembers in the state only what the server took. Until habit-watch.sql is run nothing is remembered, so nothing is lost. */
export async function tellHabits(s: AppState, today: string, done: (seen: Record<string, number>) => void) {
  if (off || busy || !people() || navigator.onLine === false) return;
  const { hits, seen } = habitHits(s, today);
  if (!hits.length) return;
  busy = true;
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_hw_hit`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: hits }) });
    if (r.ok && (await r.json()) === true) done(seen); else off = true; // the next opening of the app tries again
  } catch { off = true; } finally { busy = false; }
}
