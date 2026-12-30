// «Наставник» (13.12.2026, макет утверждён Ильгизом: /mnt/project-files/services-mentor/mockup.png).
// A personal AI helper that leads the person's plan. The plan, the memory and the chat stay on the phone
// (state.mentor + localStorage); the server only asks Claude (api/_mentor.js through api/ask.js op 'mentor').
// 30.12.2026 (макет /mnt/project-files/mentor-all/mockup.png утверждён): it leads all the services (src/mentorSvc.ts), the tasks stand
// by the prayers and open the right place, a task done in its service is ticked by itself (autoTicks), one phrase changes
// the whole plan with «Отменить» (undoTo), one hint a day about another service (hintOf).
// The morning message and the evening question are made here from the plan (no AI) and go out as pushes
// (push.ts pings with m: 1 → api/push-tick.js «🧭 Наставник»), and as messages in the mentor's chat.
import type { AppState, MentorDay, MentorItem, MentorState } from './types';
import { LANG, _t, _tj } from './i18n';
import { accessToken } from './auth';
import { svcOf, didToday, takeSnap, baseOf, placeLine, mentorBook, mentorFacts } from './mentorSvc';
import { ramadanMonth } from './ramadan';
import { M_SLOTS } from './mentorDirs';

export const dirOf = (id: string) => svcOf(id);
export const LIMIT = 50;

export type MMsg = { id: string; role: 'user' | 'assistant'; text: string; at: number; quick?: string[]; auto?: 'am' | 'pm' | 'week' | 'hint';
  /** A button that opens a place of the app. */
  open?: string;
  /** What this answer changed: the lines and the plan before it, for «Отменить». */
  ch?: { l: { dir: string; t: string }[]; days?: MentorDay[]; ok?: 1 | 2 };
  /** A flashcard put into the book. */
  card?: { book: string; q: string; ok?: 2 };
};
const K_CHAT = 'lm.mentor.chat';
const K_LEFT = 'lm.mentor.left';
export function loadChat(): MMsg[] { try { return JSON.parse(localStorage.getItem(K_CHAT) || '[]') as MMsg[]; } catch { return []; } }
export function saveChat(m: MMsg[]) { try { localStorage.setItem(K_CHAT, JSON.stringify(m.slice(-120).map((x, i, l) => (x.ch?.days && i < l.length - 12 ? { ...x, ch: { ...x.ch, days: undefined } } : x)))); } catch { /* full */ } }
/** Messages used today (server's count when known). */
export function usedToday(today: string): number { try { const v = JSON.parse(localStorage.getItem(K_LEFT) || 'null') as { d: string; n: number } | null; return v?.d === today ? v.n : 0; } catch { return 0; } }
function noteLeft(today: string, left: number | null | undefined) {
  try { const n = left == null ? usedToday(today) + 1 : Math.max(0, LIMIT - left); localStorage.setItem(K_LEFT, JSON.stringify({ d: today, n })); } catch { /* */ }
}

export const addDays = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };
export const dayOf = (m: MentorState | undefined, d: string): MentorDay | undefined => m?.days.find((x) => x.d === d);
/** The plan ended: the day after its 7th day has come. */
export const weekOver = (m: MentorState | undefined, today: string) => Boolean(m?.days.length && today > m.days[m.days.length - 1].d);
export function weekStats(m: MentorState | undefined) {
  const items = (m?.days ?? []).flatMap((d) => d.items);
  return { done: items.filter((x) => x.done === 1).length + items.filter((x) => x.done === 2).length * 0.5, total: items.length };
}

/** When the mentor writes: after Fajr (+20 min), at 8:00 or at 13:00; the evening question 30 min after Isha. */
export function mentorTimes(m: MentorState, d: string, times: Record<string, Date> | null): { am: number; pm: number | null } {
  const [y, mo, dd] = d.split('-').map(Number);
  const at = (h: number, mi = 0) => new Date(y, mo - 1, dd, h, mi).getTime();
  const am = m.when === 'morning' ? at(8) : m.when === 'day' ? at(13) : times?.fajr ? times.fajr.getTime() + 20 * 60000 : at(7);
  const pm = m.eve === false ? null : times?.isha ? Math.min(times.isha.getTime() + 30 * 60000, at(23)) : at(21, 30);
  return { am, pm };
}

export const minsOf = (d?: MentorDay) => (d?.items ?? []).reduce((n, x) => n + (x.min ?? 0), 0);
export const leftMin = (d?: MentorDay) => (d?.items ?? []).filter((x) => x.done !== 1).reduce((n, x) => n + (x.min ?? 0), 0);
const slotN = (x: MentorItem) => { const i = M_SLOTS.indexOf(x.at ?? ''); return i < 0 ? 9 : i; };
/** The tasks of a day in the order of the prayers. */
export const inOrder = (d?: MentorDay) => [...(d?.items ?? [])].sort((a, b) => slotN(a) - slotN(b));
/** A push is read on a locked screen: «Хочу оставить» and «Никах» are never named there. */
const quiet = (x: MentorItem) => (x.dir === 'quit' || x.dir === 'nikah' ? _t("одно личное дело") : x.t);
export function amText(m: MentorState, d: string, name: string): string {
  const day = dayOf(m, d);
  if (!day?.items.length) return _t("Сегодня день отдыха по плану. Если хочется, напиши мне, придумаем что-то лёгкое.");
  const hi = name ? _tj("Доброе утро, {0}!", name) : _t("Доброе утро!");
  const n = day.items.length, k = minsOf(day);
  const what = n === 1 ? _t("одно дело") : n < 5 ? _tj("{0} дела", n) : _tj("{0} дел", n);
  return `${hi} ${k ? _tj("Сегодня {0} на {1} мин.", what, k) : _tj("Сегодня {0}.", what)} ${_tj("Первое: {0}.", quiet(inOrder(day)[0]))}`;
}
export function pmText(m: MentorState, d: string): string {
  const day = dayOf(m, d);
  const done = (day?.items ?? []).filter((x) => x.done === 1).map(quiet);
  return done.length ? _tj("День почти закончился. Как прошло? Уже отмечено: {0}.", done.join('; ')) : _t("День почти закончился. Как прошло?");
}
export const PM_QUICK = () => [_t("Всё сделал"), _t("Почти всё"), _t("Не успел")];

/** One hint a day about a service that fits the day: the first that applies. at = when to say it. */
export function hintOf(s: AppState, d: string, times: Record<string, Date> | null): { t: string; open: string; at: number } | null {
  const m = s.mentor;
  if (!m?.on || m.paused || m.hints === false) return null;
  const [y, mo, dd] = d.split('-').map(Number);
  const at = (h: number, mi = 0) => new Date(y, mo - 1, dd, h, mi).getTime();
  const sis = s.settings.me === 'f';
  if (s.trip && addDays(d, 1) === s.trip.from) return { t: _tj("Завтра дорога: {0}. В «Сафаре» есть время намаза по пути и дуа путника.", s.trip.place), open: 'safar', at: at(18) };
  if (s.trip && d === s.trip.from) return { t: _t("Сегодня ты в новом месте. Открой киблу, она покажет направление там, где ты сейчас."), open: 'qibla', at: at(16) };
  if (new Date(y, mo - 1, dd).getDay() === 5 && !sis) return { t: _t("Сегодня джума. В мечети открой «Перевод хутбы»: он идёт прямо по ходу речи."), open: 'khutba', at: times?.dhuhr ? times.dhuhr.getTime() - 75 * 60000 : at(11, 30) };
  const paid = s.sadaqa?.zakat?.paid?.map((x) => x.date).sort().pop();
  if (paid && addDays(paid, 347) === d) return { t: _t("Скоро будет год с прошлого закята. Посчитать его заранее можно за пару минут."), open: 'zakat', at: at(12) };
  if (m.dirs.includes('food') && new Date(y, mo - 1, dd).getDay() === 6) return { t: _t("Хороший день для покупок на неделю. В «Корзине» можно собрать список и держать бюджет."), open: 'basket', at: at(11) };
  if (!m.dirs.includes('ramadan')) { const r = ramadanMonth(d); if (r.state === 'next' && r.daysTo === 30) return { t: _t("До Рамадана 30 дней. Хочешь, начнём готовиться спокойно?"), open: 'ramadan', at: at(12) }; }
  if (new Date(y, mo - 1, dd).getDay() === 3 && !(s.tests && Object.keys(s.tests).length) && m.week === 1) return { t: _t("Короткий тест на 3 минуты покажет, что даётся труднее, и я точнее подстрою план."), open: 'tests', at: at(13) };
  return null;
}

/** Pushes for the next 3 days (the server sends them at their minute; at most 9 of the 30 pings). */
export function mentorRings(s: AppState, today: string, timesOf: (d: string) => Record<string, Date> | null): { k: string; at: number; t: string; m: 1 }[] {
  const m = s.mentor;
  if (!m?.on || m.paused || !m.days.length) return [];
  const name = (s.settings.name ?? '').split(' ')[0];
  const out: { k: string; at: number; t: string; m: 1 }[] = [];
  for (let i = 0; i < 3; i++) {
    const d = addDays(today, i);
    const t = mentorTimes(m, d, timesOf(d));
    if (dayOf(m, d)) {
      out.push({ k: `am${d}`, at: t.am, t: amText(m, d, name), m: 1 });
      const h = hintOf(s, d, timesOf(d));
      if (h) out.push({ k: `hi${d}`, at: h.at, t: h.t, m: 1 });
      if (t.pm) out.push({ k: `pm${d}`, at: t.pm, t: _t("Как прошёл день? Отметь в двух словах, я подстрою план."), m: 1 });
    } else if (weekOver(m, d)) {
      out.push({ k: `wk${d}`, at: t.am, t: _t("Неделя закончилась. Итог готов, давай составим план на следующую."), m: 1 });
      break;
    }
  }
  return out;
}

/** Morning and evening messages that are due go into the chat once (made from the plan, no AI). */
export function deliverDue(m: MentorState, today: string, times: Record<string, Date> | null, name: string, chat: MMsg[], hint?: ReturnType<typeof hintOf>): MMsg[] | null {
  const t = mentorTimes(m, today, times);
  const now = Date.now();
  const add: MMsg[] = [];
  const has = (k: string) => chat.some((x) => x.id === k);
  if (dayOf(m, today)) {
    if (now >= t.am && !has(`am${today}`)) add.push({ id: `am${today}`, role: 'assistant', text: amText(m, today, name), at: t.am, auto: 'am' });
    if (hint && now >= hint.at && !has(`hi${today}`)) add.push({ id: `hi${today}`, role: 'assistant', text: hint.t, at: hint.at, auto: 'hint', open: hint.open });
    if (t.pm && now >= t.pm && !has(`pm${today}`)) add.push({ id: `pm${today}`, role: 'assistant', text: pmText(m, today), at: t.pm, auto: 'pm', quick: PM_QUICK() });
  }
  return add.length ? [...chat, ...add] : null;
}

async function call<T>(body: Record<string, unknown>, today: string): Promise<T | { error: string }> {
  const token = await accessToken().catch(() => null);
  if (!token) return { error: 'signin' };
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ op: 'mentor', lang: LANG, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return { error: 'limit' };
    if (!r.ok) return { error: j.error || 'net' };
    if (j.refused) return { error: 'refused' };
    noteLeft(today, j.left);
    return j as T;
  } catch { return { error: 'net' }; }
}

export type PlanAnswer = { goal: string; hello: string; days: MentorDay[]; review: string[]; changes: string[] };
export function askPlan(s: AppState, m: MentorState, start: string, you: string, prev?: MentorDay[], note?: string) {
  return call<PlanAnswer>({ kind: 'plan', facts: mentorFacts(s, m.dirs, start), ask: Object.entries(m.ask ?? {}).filter(([d]) => m.dirs.includes(d)).flatMap(([d, l]) => l.map((x) => `${d}: ${x}`)), wish: m.wish, dirs: m.dirs, min: m.min, when: m.when, eve: m.eve, mem: m.mem, week: m.week, start, you, prev, note }, start);
}

type Extra = { at?: string; go?: string; min?: number };
export type ChatAnswer = { text: string; marks: { id: string; done: 0 | 1 | 2 }[]; edits: ({ id: string; t: string; day?: string } & Extra)[]; add: ({ day: string; dir: string; t: string } & Extra)[]; drop?: string[]; open?: string; card?: { q: string; a: string }; remember: string[]; quick: string[] };
export function askChat(s: AppState, m: MentorState, chat: MMsg[], today: string, you: string) {
  const now = new Date();
  const days = m.days.filter((d) => d.d >= addDays(today, -2) && d.d <= addDays(today, 6));
  return call<ChatAnswer>({ kind: 'chat', facts: mentorFacts(s, m.dirs, today), book: Boolean(m.dirs.includes('books') && mentorBook(s)), dirs: m.dirs, goal: m.goal, week: m.week, today, now: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, days, mem: m.mem, you, messages: chat.slice(-16).map((x) => ({ role: x.role, text: x.text })) }, today);
}

const extra = (x: Extra): Extra => ({ ...(x.at ? { at: x.at } : {}), ...(x.go ? { go: x.go } : {}), ...(x.min ? { min: x.min } : {}) });
const wd = (d: string, today: string) => (d === today ? _t("сегодня") : d === addDays(today, 1) ? _t("завтра") : new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'long' }));
/** What a chat answer changes in the plan and the memory; l = the lines of the card «что изменилось». */
export function applyAnswer(m: MentorState, a: ChatAnswer, today = ''): { m: MentorState; l: { dir: string; t: string }[] } {
  const l: { dir: string; t: string }[] = [];
  let days = m.days.map((d) => ({ ...d, items: d.items.map((x) => { const k = a.marks.find((y) => y.id === x.id); return k ? { ...x, done: k.done } : x; }) }));
  for (const id of a.drop ?? []) {
    const from = days.find((d) => d.items.some((x) => x.id === id && x.done !== 1));
    const it = from?.items.find((x) => x.id === id);
    if (!from || !it) continue;
    days = days.map((d) => (d.d === from.d ? { ...d, items: d.items.filter((x) => x.id !== id) } : d));
    l.push({ dir: it.dir, t: _tj("убрал на {0}: {1}", wd(from.d, today), it.t) });
  }
  for (const e of a.edits) {
    const from = days.find((d) => d.items.some((x) => x.id === e.id));
    const it = from?.items.find((x) => x.id === e.id);
    if (!from || !it) continue;
    if (e.day && e.day !== from.d && days.some((d) => d.d === e.day)) {
      const moved = { ...it, t: e.t, ...extra(e), done: undefined, auto: undefined };
      days = days.map((d) => (d.d === from.d ? { ...d, items: d.items.filter((x) => x.id !== e.id) } : d.d === e.day ? { ...d, items: [...d.items, moved] } : d));
      l.push({ dir: it.dir, t: _tj("{0}: теперь {1}", e.t, wd(e.day, today)) });
    } else {
      days = days.map((d) => (d.d === from.d ? { ...d, items: d.items.map((x) => (x.id === e.id ? { ...x, t: e.t, ...extra(e) } : x)) } : d));
      l.push({ dir: it.dir, t: `${wd(from.d, today)}: ${e.t}` });
    }
  }
  for (const n of a.add) {
    if (!days.some((d) => d.d === n.day)) continue;
    const dir = m.dirs.includes(n.dir) ? n.dir : m.dirs[0];
    days = days.map((d) => (d.d === n.day ? { ...d, items: [...d.items, { id: `${n.day.slice(5)}-n${Date.now() % 100000}${d.items.length}`, dir, t: n.t, ...extra(n) }] } : d));
    l.push({ dir, t: _tj("добавил на {0}: {1}", wd(n.day, today), n.t) });
  }
  const mem = [...m.mem, ...a.remember.filter((x) => !m.mem.includes(x))].slice(-30);
  return { m: { ...m, days, mem }, l };
}
/** «Отменить»: the plan as it was, but what is done since stays done. */
export function undoTo(m: MentorState, days: MentorDay[]): MentorState {
  const now = new Map(m.days.flatMap((d) => d.items).map((x) => [x.id, x]));
  return { ...m, days: days.map((d) => ({ ...d, items: d.items.map((x) => { const y = now.get(x.id); return y && y.done !== undefined ? { ...x, done: y.done, auto: y.auto } : x; }) })) };
}

/** Ticks today's tasks that were done in their services; also takes the picture of the morning. null = nothing new. */
export function autoTicks(s: AppState, today: string, now = new Date()): { m: MentorState; got: MentorItem[] } | null {
  const m = s.mentor;
  if (!m?.on || m.paused) return null;
  if (m.snap?.d !== today) return { m: { ...m, snap: { d: today, v: takeSnap(s, m.dirs, today) } }, got: [] };
  const day = dayOf(m, today);
  if (!day) return null;
  const got: MentorItem[] = [];
  // two tasks of one service in a day: the first one gets the tick, the second waits for the person
  const used = new Set(day.items.filter((x) => x.auto).map((x) => `${x.dir}/${x.go ?? ''}/${x.dir === 'azkar' ? x.at : ''}`));
  const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const items = day.items.map((x) => {
    const k = `${x.dir}/${x.go ?? ''}/${x.dir === 'azkar' ? x.at : ''}`;
    if (x.done !== undefined || x.auto !== undefined || used.has(k) || !didToday(s, x, today, m.snap!.v)) return x;
    used.add(k);
    const y: MentorItem = { ...x, done: 1, auto: hm };
    got.push(y);
    return y;
  });
  return got.length ? { m: { ...m, days: m.days.map((d) => (d.d === today ? { ...d, items } : d)) }, got } : null;
}
/** For the thin strip inside a service: what is there today and what comes next. */
export function stripOf(m: MentorState | undefined, dir: string, today: string): { now: string; next: string; all: boolean } | null {
  if (!m?.on || m.paused || !m.dirs.includes(dir)) return null;
  const l = inOrder(dayOf(m, today));
  const mine = l.filter((x) => x.dir === dir);
  if (!mine.length) return null;
  const open = mine.find((x) => x.done !== 1);
  const next = l.find((x) => x.done !== 1 && x !== open);
  return { now: (open ?? mine[mine.length - 1]).t, all: !open, next: next ? _tj("дальше {0}", placeLine(next)) : open ? '' : _t("на сегодня всё") };
}
/** The week by services: done of all, and how the state moved. */
export function weekBySvc(s: AppState, m: MentorState) {
  const now = baseOf(s, m.dirs);
  return m.dirs.map((dir) => { const l = m.days.flatMap((d) => d.items).filter((x) => x.dir === dir); const a = m.base?.[dir], b = now[dir]; return { dir, done: l.filter((x) => x.done === 1).length + l.filter((x) => x.done === 2).length * 0.5, total: l.length, move: b && a !== b ? (a ? `${a} → ${b}` : b) : '' }; }).filter((x) => x.total);
}
