// «Круг» in the room of Хаким (29.12.2026, supabase/circle-watch.sql, api/_circle_watch.js): what his check found, what the phones counted, the week.
import { accessToken } from './auth';
import { call } from './components/AdminHakim';

export type CwKey = 'msg' | 'circ' | 'feed' | 'call';
export interface CwPart { ok: boolean; ms: number; note: string; title?: string; slow?: boolean; was?: number }
export interface CwRun {
  id: number; at: string; day?: string; whole: boolean; lvl: 'ok' | 'once' | 'warn' | 'bad' | 'none'; title: string;
  data: { parts?: Partial<Record<CwKey, CwPart>>; sub?: string; found?: { t: string; p: string } | null; task?: boolean; urgent?: boolean };
}
export type CwHits = Partial<Record<'open' | 'lost' | 'unsent' | 'later' | 'call' | 'broke', number>>;
export interface CwData { today: string; now: string; alarm: Partial<Record<CwKey, string>>; last: CwRun | null; full: CwRun | null; runs: CwRun[]; hits: Record<string, CwHits>; since: string | null }

export const CW_NAME: [CwKey, string][] = [['msg', 'Сообщения'], ['circ', 'Круги'], ['feed', 'Лента'], ['call', 'Звонки']];
export const cwLoad = () => call<CwData | null>('lm_admin_cw');
/** «Проверить сейчас». Returns '' or what went wrong. */
export async function cwCheck(): Promise<string> {
  const r = await fetch('/api/push-tick?hakim=circle', { method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}` } });
  const j = await r.json().catch(() => ({})) as { error?: string; text?: string; r?: string };
  if (r.ok) return j.r === 'busy' ? 'Проверка уже идёт. Открой через минуту.' : '';
  return String(j.error || '').includes('PUSH_SECRET') ? 'На тестовой ссылке нет секретов: проверка работает только на основном сайте.' : j.text || `Не получилось проверить: ${j.error ?? r.status}`;
}

const add = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const num = (n: number) => n.toFixed(1).replace('.', ',');
export const cwSec = (ms: number) => `${num(Math.max(ms, 100) / 1000)} с`;

/** The picture now: the full check of the day, corrected by the short ones after it. */
export function cwNow(d: CwData) {
  const { full, last } = d;
  if (!last) return null;
  const parts = { ...(full?.data.parts ?? {}) };
  const newer = last.lvl !== 'none' && (!full || Date.parse(last.at) > Date.parse(full.at));
  if (newer) for (const [k, p] of Object.entries(last.data.parts ?? {}) as [CwKey, CwPart][]) if (!p.ok || !parts[k]?.ok) parts[k] = p;
  const list = Object.values(parts);
  const src = last.lvl === 'none' ? last : newer && (last.lvl === 'bad' || last.lvl === 'once') ? last : full && full.lvl !== 'ok' && (full.lvl === 'warn' || full.lvl === 'none' || list.some((p) => !p.ok)) ? full : null;
  return { at: last.at, parts, lvl: src?.lvl ?? 'ok' as const, title: src?.title ?? 'Круг работает', sub: src?.data.sub ?? '', found: src?.data.found ?? null, task: !!src?.data.task, urgent: !!src?.data.urgent };
}

export interface CwRow { t: string; a: string; b: string }
/** The last whole week, Monday to Sunday, against the one before. null: there was no check in it. */
export function cwWeek(d: CwData) {
  const mon = add(d.today, -((new Date(`${d.today}T12:00:00Z`).getUTCDay() + 6) % 7) - 7);
  const of = (from: string) => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((n) => add(from, n));
    const runs = d.runs.filter((r) => r.day && days.includes(r.day) && r.lvl !== 'none');
    const avg = (k: CwKey) => { const l = runs.filter((r) => r.whole && r.data.parts?.[k]?.ok).map((r) => r.data.parts![k]!.ms); return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null; };
    const has = days.some((x) => d.hits[x]) || (!!d.since && d.since <= from);
    const sum = (k: keyof CwHits) => (has ? days.reduce((s, x) => s + (d.hits[x]?.[k] ?? 0), 0) : null);
    return { days, runs, msg: avg('msg'), feed: avg('feed'), lost: sum('lost'), unsent: sum('unsent'), broke: sum('broke') };
  };
  const cur = of(mon), prev = of(add(mon, -7));
  if (!cur.runs.length) return null;
  const boxes = cur.days.map((day) => {
    const l = cur.runs.filter((r) => r.day === day), w = l.find((r) => r.lvl === 'bad') ?? l.find((r) => r.lvl === 'warn');
    return { day, lvl: w ? (w.lvl === 'bad' ? 'r' : 'y') : l.length ? '' : 'g', note: w?.title ?? '' };
  });
  const rows: CwRow[] = [], better: string[] = [], worse: string[] = [];
  for (const [k, t, one] of [['msg', 'Сообщение доходит', 'Сообщение доходит за'], ['feed', 'Лента открывается', 'Лента открывается за']] as const) {
    const a = prev[k], b = cur[k];
    rows.push({ t, a: a === null ? '–' : cwSec(a), b: b === null ? '–' : cwSec(b) });
    if (a !== null && b !== null && Math.abs(a - b) >= Math.max(300, a * 0.2)) (b < a ? better : worse).push(`${one} ${cwSec(b)} вместо ${num(a / 1000)}.`);
  }
  for (const [k, t, one] of [['lost', 'Чат терял связь', 'Чат терял связь'], ['unsent', 'Не ушло сразу', 'Не ушло сразу сообщений:'], ['broke', 'Сорвалось звонков', 'Сорвалось звонков:']] as const) {
    const a = prev[k], b = cur[k];
    rows.push({ t, a: a === null ? '–' : String(a), b: b === null ? '–' : String(b) });
    if (a !== null && b !== null && Math.abs(a - b) >= Math.max(3, a * 0.25)) (b < a ? better : worse).push(`${one} ${b}${k === 'lost' ? ' раз' : ''} вместо ${a}.`);
  }
  return { from: mon, to: cur.days[6], boxes, rows, better, worse };
}
