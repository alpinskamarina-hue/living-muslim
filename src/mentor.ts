// «Наставник» (13.12.2026, макет утверждён Ильгизом: /mnt/project-files/services-mentor/mockup.png).
// A personal AI helper that leads the person's plan. The plan, the memory and the chat stay on the phone
// (state.mentor + localStorage); the server only asks Claude (api/_mentor.js through api/ask.js op 'mentor').
// The morning message and the evening question are made here from the plan (no AI) and go out as pushes
// (push.ts pings with m: 1 → api/push-tick.js «🧭 Наставник»), and as messages in the mentor's chat.
import type { AppState, MentorDay, MentorState } from './types';
import { LANG, _t, _tj } from './i18n';
import { accessToken } from './auth';

export const DIRS: { id: string; ic: string; name: () => string }[] = [
  { id: 'arabic', ic: 'ع', name: () => _t("Арабский") },
  { id: 'food', ic: '🥗', name: () => _t("Питание") },
  { id: 'workout', ic: '🏃', name: () => _t("Тренировки") },
  { id: 'quran', ic: '📖', name: () => _t("Коран") },
  { id: 'english', ic: 'Aa', name: () => _t("Английский") },
  { id: 'books', ic: '📚', name: () => _t("Книги") },
  { id: 'sunnah', ic: '🤲', name: () => _t("Сунна-намазы") },
  { id: 'sleep', ic: '🌙', name: () => _t("Сон") },
];
export const dirOf = (id: string) => DIRS.find((d) => d.id === id);
export const LIMIT = 50;

export type MMsg = { id: string; role: 'user' | 'assistant'; text: string; at: number; quick?: string[]; auto?: 'am' | 'pm' | 'week' };
const K_CHAT = 'lm.mentor.chat';
const K_LEFT = 'lm.mentor.left';
export function loadChat(): MMsg[] { try { return JSON.parse(localStorage.getItem(K_CHAT) || '[]') as MMsg[]; } catch { return []; } }
export function saveChat(m: MMsg[]) { try { localStorage.setItem(K_CHAT, JSON.stringify(m.slice(-120))); } catch { /* full */ } }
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

const list = (d?: MentorDay) => (d?.items ?? []).map((x) => x.t).join('; ');
export function amText(m: MentorState, d: string, name: string): string {
  const day = dayOf(m, d);
  if (!day?.items.length) return _t("Сегодня день отдыха по плану. Если хочется, напиши мне, придумаем что-то лёгкое.");
  const hi = name ? _tj("Доброе утро, {0}!", name) : _t("Доброе утро!");
  return `${hi} ${_tj("Сегодня {0}: {1}.", day.items.length === 1 ? _t("одно дело") : _tj("{0} дела", day.items.length), list(day))}`;
}
export function pmText(m: MentorState, d: string): string {
  const day = dayOf(m, d);
  const done = (day?.items ?? []).filter((x) => x.done === 1).map((x) => x.t);
  return done.length ? _tj("День почти закончился. Как прошло? Уже отмечено: {0}.", done.join('; ')) : _t("День почти закончился. Как прошло?");
}
export const PM_QUICK = () => [_t("Всё сделал"), _t("Почти всё"), _t("Не успел")];

/** Pushes for the next 3 days (the server sends them at their minute; at most 6 of the 30 pings). */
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
      if (t.pm) out.push({ k: `pm${d}`, at: t.pm, t: _t("Как прошёл день? Отметь в двух словах, я подстрою план."), m: 1 });
    } else if (weekOver(m, d)) {
      out.push({ k: `wk${d}`, at: t.am, t: _t("Неделя закончилась. Итог готов, давай составим план на следующую."), m: 1 });
      break;
    }
  }
  return out;
}

/** Morning and evening messages that are due go into the chat once (made from the plan, no AI). */
export function deliverDue(m: MentorState, today: string, times: Record<string, Date> | null, name: string, chat: MMsg[]): MMsg[] | null {
  const t = mentorTimes(m, today, times);
  const now = Date.now();
  const add: MMsg[] = [];
  const has = (k: string) => chat.some((x) => x.id === k);
  if (dayOf(m, today)) {
    if (now >= t.am && !has(`am${today}`)) add.push({ id: `am${today}`, role: 'assistant', text: amText(m, today, name), at: t.am, auto: 'am' });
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
export function askPlan(m: MentorState, start: string, you: string, prev?: MentorDay[], note?: string) {
  return call<PlanAnswer>({ kind: 'plan', dirs: m.dirs, min: m.min, when: m.when, eve: m.eve, mem: m.mem, week: m.week, start, you, prev, note }, start);
}

export type ChatAnswer = { text: string; marks: { id: string; done: 0 | 1 | 2 }[]; edits: { id: string; t: string; day?: string }[]; add: { day: string; dir: string; t: string }[]; remember: string[]; quick: string[] };
export function askChat(m: MentorState, chat: MMsg[], today: string, you: string) {
  const now = new Date();
  const days = m.days.filter((d) => d.d >= addDays(today, -2) && d.d <= addDays(today, 6));
  return call<ChatAnswer>({ kind: 'chat', dirs: m.dirs, goal: m.goal, week: m.week, today, now: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, days, mem: m.mem, you, messages: chat.slice(-16).map((x) => ({ role: x.role, text: x.text })) }, today);
}

/** What a chat answer changes in the plan and the memory. */
export function applyAnswer(m: MentorState, a: ChatAnswer): MentorState {
  let days = m.days.map((d) => ({ ...d, items: d.items.map((x) => { const k = a.marks.find((y) => y.id === x.id); return k ? { ...x, done: k.done } : x; }) }));
  for (const e of a.edits) {
    const from = days.find((d) => d.items.some((x) => x.id === e.id));
    const it = from?.items.find((x) => x.id === e.id);
    if (!from || !it) continue;
    const moved = { ...it, t: e.t, done: undefined };
    if (e.day && e.day !== from.d && days.some((d) => d.d === e.day)) {
      days = days.map((d) => (d.d === from.d ? { ...d, items: d.items.filter((x) => x.id !== e.id) } : d.d === e.day ? { ...d, items: [...d.items, moved] } : d));
    } else days = days.map((d) => (d.d === from.d ? { ...d, items: d.items.map((x) => (x.id === e.id ? { ...x, t: e.t } : x)) } : d));
  }
  for (const n of a.add) {
    if (!days.some((d) => d.d === n.day)) continue;
    days = days.map((d) => (d.d === n.day ? { ...d, items: [...d.items, { id: `${n.day.slice(5)}-n${Date.now() % 100000}${d.items.length}`, dir: m.dirs.includes(n.dir) ? n.dir : m.dirs[0], t: n.t }] } : d));
  }
  const mem = [...m.mem, ...a.remember.filter((x) => !m.mem.includes(x))].slice(-30);
  return { ...m, days, mem };
}
