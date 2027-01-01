// Шаг 5 «Журнал запусков» (20.12.2026, supabase/team-runs.sql lm_runs_get, api/_runs.js): Хаким → «Расписание».
// Each part of the minute: when it ran, how long, how it ended. Green = fine, yellow = slow, red = error.
import { accessToken } from './auth';
import type { RsLog } from './rashid';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface RunLast { at: string; ms: number; ok: boolean; note: string }
export interface RunPart { name: string; n: number; err: number; avg: number; max: number; last: RunLast; err_at: string | null; err_note: string | null; tail: boolean[] }
export interface RunsData { hours: number; runs: { at: string; ms: number }[]; parts: RunPart[] }

/** The same as RUN_PARTS in api/_runs.js: [name for the owner, the assistant (face, pause)]. */
export const RUN_NAME: Record<string, [string, string]> = {
  push: ['Пуши о намазе и привычках', ''], chat: ['Пуши чата', ''], ai: ['Ответы ИИ в кругах', ''], umrah: ['Пуши Умры', ''],
  asks: ['Просьбы о дуа', ''], seek: ['«Сейчас ищу»', ''], nikah: ['Пуши Никаха', ''], posts: ['Пуши постов', ''], ga: ['Google Analytics', ''],
  hakim: ['Хаким', 'hakim'], blog: ['Блог', 'hakim'], blogc: ['Комментарии блога', 'katiba'], katiba: ['Марьям Катиба', 'katiba'], amin: ['Амин', 'amin'], khazin: ['Хазин', 'khazin'],
  khabar: ['Хабар', 'khabar'], bashir: ['Башир', 'bashir'], safir: ['Сафир', 'safir'], kutubi: ['Кутуби', 'kutubi'], muhtasib: ['Мухтасиб', 'muhtasib'],
  uposts: ['Посты «для всех»', 'muhtasib'], khadija: ['Хадиджа', 'khadija'], rashid: ['Рашид', 'rashid'], links: ['Задачи между помощниками', ''],
  prs: ['Карточки задач Claude', ''],
  ship: ['Проверка после выкладки', ''],
};
export const runName = (k: string) => RUN_NAME[k]?.[0] || k;
export const runAgent = (k: string) => RUN_NAME[k]?.[1] || '';
/** Assistants first (in the order of the team), then the site's own parts. */
const ORDER = ['safir', 'khabar', 'rashid', 'katiba', 'bashir', 'khadija', 'amin', 'khazin', 'hakim', 'blog', 'muhtasib', 'uposts', 'kutubi', 'links', 'prs', 'push', 'chat', 'ai', 'umrah', 'asks', 'seek', 'nikah', 'posts', 'ga'];
export const runSort = (ps: RunPart[]) => [...ps].sort((a, b) => (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99));

/** Errors in a row right now (from the newest result back). */
export const runStreak = (p: RunPart) => { let n = 0; for (const ok of p.tail || []) { if (ok) break; n++; } return n; };
/** Slow: the last run took 3× longer than usual and at least 15 s. */
export const runSlow = (p: RunPart) => p.last?.ok && p.last.ms >= 15000 && p.last.ms > 3 * Math.max(p.avg || 0, 1000);
export type RunColor = 'ok' | 'slow' | 'bad';
export const runColor = (p: RunPart): RunColor => (!p.last?.ok ? 'bad' : runSlow(p) ? 'slow' : 'ok');
export const runSec = (ms: number) => (ms < 950 ? `${(ms / 1000).toFixed(1).replace('.', ',')} с` : ms < 60000 ? `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0).replace('.', ',')} с` : `${Math.round(ms / 60000)} мин`);
const TZ = 'Europe/Amsterdam';
export const runHm = (iso: string) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
/** What the part said, shorter and without the technical «error:». */
export const runNote = (s: string | null | undefined) => String(s || '').replace(/^error:\s*/, '').replace(/\s+/g, ' ').slice(0, 120);

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export const runsLoad = (hours = 24) => rpc<RunsData | null>('lm_runs_get', { p_hours: hours });

// ----- «История» на карточке задачи -----
const FIELD: Record<string, string> = { st: 'статус', due: 'срок', proof: 'проверка', ans: 'ответ', res: 'итог', by: 'пометка', to: 'кому', pr: 'работа Claude', ask: 'вопрос', later: 'позже', redo: 'повтор', lad: 'просрочка', steps: 'шаги руками', code: 'код', try_at: 'попытка', nudge: 'напоминание' };
const ST: Record<string, string> = { new: 'черновик', ok: 'ждёт', took: 'взял', done: 'готово', no: 'отменена' };
/** One line of the history: who and what, in words. */
export function logLine(l: RsLog): { who: string; t: string; sub: string } {
  const d = l.diff || {};
  const who = l.by === 'весь список' ? 'старая запись' : l.by || 'команда';
  if (d.add) return { who, t: 'поставил задачу', sub: d.to ? `кому: ${String(d.to)}` : '' };
  if (d.del) return { who, t: 'убрал задачу', sub: '' };
  if (d.all) return { who, t: 'сохранил весь список', sub: 'до шага 5' };
  const p = d.proof as { st?: string; note?: string } | null | undefined;
  if (p && typeof p === 'object') {
    const t = p.st === 'ok' ? 'проверено ✓' : p.st === 'fail' ? 'не подтвердилась' : p.st === 'part' ? 'частично, остаток отдан' : p.st === 'wait' ? 'сделал, проверяю' : 'проверка';
    return { who: who === 'проверка' ? 'проверка' : who, t, sub: p.note ? String(p.note).slice(0, 80) : '' };
  }
  if (typeof d.st === 'string') return { who, t: ST[d.st] || d.st, sub: typeof d.by === 'string' ? d.by.slice(0, 80) : '' };
  if (typeof d.due === 'string') return { who, t: 'срок', sub: new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(d.due)) };
  if (Array.isArray(d.steps)) return { who, t: `${d.steps.length} шаг(а) руками`, sub: '' };
  const keys = Object.keys(d).filter((k) => !k.endsWith('_at'));
  return { who, t: keys.length ? `поменял: ${keys.map((k) => FIELD[k] || k).join(', ')}` : 'отметка', sub: '' };
}
