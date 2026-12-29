// «Приложение» in the room of Хаким (29.12.2026, supabase/app-watch.sql, api/_app_watch.js): which sections and services the robot could open.
import { accessToken } from './auth';
import { call } from './components/AdminHakim';

export interface AwPart { t: string; ok: boolean; ms: number; note: string; at: string; slow?: boolean; was?: number; link?: string }
export type AwLvl = 'ok' | 'once' | 'warn' | 'bad' | 'none';
export interface AwRun { id: number; at: string; day?: string; whole: boolean; lvl: AwLvl; title: string; data: { ms?: Record<string, number> } }
export interface AwData {
  today: string; now: string; req: { mode: string; at: string } | null; last: AwRun | null; full: AwRun | null; runs: AwRun[]; errors: number; errors_was: number;
  cur: { parts?: Record<string, AwPart>; shelves?: { id: string; t: string; l: string[] }[]; shots?: Record<string, string>; lvl?: AwLvl; title?: string; sub?: string; found?: { t: string; p: string; k: string } | null; task?: boolean; urgent?: boolean };
}
export const awLoad = () => call<AwData | null>('lm_admin_aw');
/** «Проверить сейчас». Returns '' or what went wrong. */
export async function awCheck(): Promise<string> {
  const r = await fetch('/api/push-tick?hakim=app', { method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}` } });
  const j = await r.json().catch(() => ({})) as { error?: string; text?: string };
  if (r.ok) return '';
  return String(j.error || '').includes('PUSH_SECRET') ? 'На тестовой ссылке нет секретов: проверка работает только на основном сайте.' : j.text || `Не получилось проверить: ${j.error ?? r.status}`;
}

const add = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** The last whole week, Monday to Sunday: its days and the three slowest against the week before. null: there was no check in it. */
export function awWeek(d: AwData) {
  const mon = add(d.today, -((new Date(`${d.today}T12:00:00Z`).getUTCDay() + 6) % 7) - 7);
  const of = (from: string) => { const days = [0, 1, 2, 3, 4, 5, 6].map((n) => add(from, n)); return { days, runs: d.runs.filter((r) => r.day && days.includes(r.day) && r.lvl !== 'none') }; };
  const cur = of(mon), prev = of(add(mon, -7));
  if (!cur.runs.length) return null;
  const boxes = cur.days.map((day) => {
    const l = cur.runs.filter((r) => r.day === day), w = l.find((r) => r.lvl === 'bad') ?? l.find((r) => r.lvl === 'warn');
    return { day, lvl: w ? (w.lvl === 'bad' ? 'r' : 'y') : l.length ? '' : 'g', note: w?.title ?? '' };
  });
  const avg = (runs: AwRun[], k: string) => { const l = runs.filter((r) => r.whole && r.data.ms?.[k]).map((r) => r.data.ms![k]); return l.length ? l.reduce((s, x) => s + x, 0) / l.length : null; };
  const slow = Object.entries(d.cur.parts ?? {}).filter(([k]) => !k.startsWith('c:')).map(([k, p]) => ({ t: p.t, a: avg(prev.runs, k), b: avg(cur.runs, k) })).filter((x) => x.b !== null).sort((x, y) => y.b! - x.b!).slice(0, 3);
  return { from: mon, to: cur.days[6], boxes, slow };
}
