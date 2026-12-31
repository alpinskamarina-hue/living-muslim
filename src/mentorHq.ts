// «Штаб» → Наставник (30.12.2026): numbers of the mentor, no talks. The base: supabase/mentor.sql, lm_admin_mt().
// 31.12.2026: his exam and his study, supabase/mentor-exam.sql, lm_admin_mx…; what is counted: src/mentorExam.js.
import { accessToken } from './auth';
import { khCall } from './khadija';
import type { MxState } from './mentorExam';
export const mtLoad = async () => {
  const [d, mx] = await Promise.all([khCall('lm_admin_mt', {}) as Promise<MtData | null>, mxLoad().catch(() => null)]);
  return d && { ...d, mx };
};
export interface MtSum { from: string; to: string; n: number; plans: number; sad: number; q: number; bad: number; none: number; danger: number; dirs: { d: string; n: number }[] }
export interface MtMark { id: string; day: string; res: string; q: string; note: string; st: 'new' | 'task' | 'ready' | 'live' | 'no' }
export interface MtData { since: string | null; today: MtSum; yday: MtSum; week: MtSum; silent: string | null; probe: { at?: string; ok?: boolean | null; plan?: boolean; chat?: boolean; push?: boolean; err?: string } | null; marks: MtMark[]; /** null = mentor-exam.sql is not run yet */ mx?: MxData | null }

export interface MxRule { id: number; dir: string; was: string; t: string; src: string; url: string; st: 'trial' | 'new' | 'on' | 'no' | 'off' | 'bad'; b4: number | null; aft: number | null; note: string; day: string; at: string; fresh: number }
export interface MxData extends MxState {
  rules: MxRule[]; study: { day: string; dir: string; found: number; skip: { t: string; why: string }[] }[];
  own: { id: number; dir: string; q: string; key: string }[]; off: string[]; jobs: { kind: 'month' | 'now' | 'after' | 'trial' | 'study'; dir: string; st: 'wait' | 'work' | 'fail'; err: string }[];
}
export interface MxRes { id: string; kind: 'danger' | 'know' | 'lead' | 'own'; q: string; ok: boolean; a: string; why: string; key: string; src: string; url?: string }
export interface MxHist { id: number; at: string; kind: string; score: number; danger: number; n: number }
export const mxLoad = () => khCall('lm_admin_mx', {}) as Promise<MxData | null>;
export const mxDir = (dir: string) => khCall('lm_admin_mx_dir', { p_dir: dir }) as Promise<{ res: MxRes[] | null; hist: MxHist[] } | null>;
export const mxRun = (kind: 'now' | 'study', dirs: string[]) => khCall('lm_admin_mx_run', { p_kind: kind, p_dirs: dirs });
export const mxRule = (ids: number[], act: 'yes' | 'no' | 'off' | 'fix', text = '') => khCall('lm_admin_mx_rule', { p_ids: ids, p_act: act, p_text: text }) as Promise<number>;
export const mxQ = (act: 'add' | 'drop' | 'off' | 'on', x: { id?: string; dir?: string; q?: string; key?: string }) => khCall('lm_admin_mx_q', { p_act: act, p_id: x.id ?? '', p_dir: x.dir ?? '', p_q: x.q ?? '', p_key: x.key ?? '' }) as Promise<boolean>;
/** His answer to a question right now, the way people are answered. */
export async function mxAskNow(dir: string, q: string): Promise<{ a?: string; say?: string }> {
  const t = await accessToken();
  try { const r = await fetch('/api/ask', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'mtexam', dir, q }) }); return await r.json(); } catch { return { say: 'Нет связи. Попробуй ещё раз.' }; }
}
/** The rules that wait for «Принять»; while others of the same evening are still tried, he waits to be asked once. */
export const mxNew = (d: MtData | null) => (d?.mx?.jobs.some((j) => (j.kind === 'trial' || j.kind === 'study') && j.st !== 'fail') ? [] : (d?.mx?.rules ?? []).filter((r) => r.st === 'new'));
