// «Муаллим · учитель» (13.12.2026, макет /mnt/project-files/courses-muallim/mockup.png утверждён: «Да, давай, утверждаю»).
// He makes our own short video courses: the owner orders a topic and sources, Муаллим writes the plan and the lessons,
// voices them (Google Gemini TTS through AI Gateway), draws the pictures, orders one live scene a lesson, assembles the
// video and keeps the course hidden until «Опубликовать». Server: api/ask.js op 'muallim' → api/_muallim.js,
// supabase/muallim.sql. The work itself runs every minute (pg_cron 'lm-muallim' → api/push-tick.js?muallim=1).
import { accessToken } from './auth';

export type MuStatus = 'new' | 'write' | 'media' | 'review' | 'live' | 'fail' | 'off';
export interface MuScene { say: string; cap: string; pic?: string; live?: boolean }
export interface MuQuiz { q: string; opts: string[]; a: number; why?: string }
export interface MuLesson { title: string; goal?: string; scenes?: MuScene[]; text?: string[]; sum?: string[]; act?: string; quiz?: MuQuiz[]; src_note?: string }
export interface MuCourseLang { title?: string; sub?: string; cat?: string; outcomes?: string[]; src?: string[]; lessons: MuLesson[] }
export interface MuVid { url?: string; d?: number; poster?: string; yt?: string; yt_err?: string }
export interface MuJob {
  id: number; created: string; topic: string; who: string; kind: 'faith' | 'skill'; n: number; langs: string[]; voice: 'm' | 'f';
  src: { docs?: number[]; books?: number[]; yt?: string[]; text?: string };
  status: MuStatus; step: string; prog: number; cost: number; est: number; checked: boolean; err: string; published: string | null;
  course: { ru?: MuCourseLang; en?: MuCourseLang } | null;
  media: { src: { notes?: string[] } | null; vid: Record<string, MuVid>; img: Record<string, string>; clip: Record<string, { s?: number; url: string; err: string }>; saved: boolean; allow: number; n_aud: number; n_part: number } | null;
  redo: { l: number; s: number; note: string; at: string }[] | null;
}
export interface MuCfg { hired?: boolean; off?: boolean; limit_course?: number; limit_week?: number; ideas?: 'mon' | 'day' | 'off'; yt?: boolean }
export interface MuIdea { t: string; why: string; kind: 'faith' | 'skill' }
export interface MuState { cfg: MuCfg; st: { ideas?: MuIdea[]; ideas_at?: string; last?: string; lock?: string | null }; week: number; jobs: MuJob[]; nosql?: boolean }
export interface MuSources { docs: { id: number; title: string; kind: string; agent: string; pages?: number; chars?: number }[]; books: { id: number; title: string; author: string; kind: string; topic?: string }[] }

export const MU_DEF: Required<MuCfg> = { hired: false, off: false, limit_course: 10, limit_week: 40, ideas: 'mon', yt: true };
export const MU_STATUS: Record<MuStatus, [string, 'g' | 'y' | 'r' | 'b' | 'p']> = {
  new: ['В очереди', 'b'], write: ['Пишет', 'b'], media: ['Снимает', 'b'], review: ['Ждёт тебя', 'y'], live: ['На сайте', 'g'], fail: ['Остановился', 'r'], off: ['Убран', 'p'],
};
/** Money the same way as the mockup: «$7,40». */
export const muUsd = (v?: number) => `$${(Number(v) || 0).toFixed(2).replace('.', ',')}`;
export const muReady = (j: MuJob) => j.status === 'review' && Boolean(j.media?.saved);
export const muWaiting = (s: MuState | null) => (s?.jobs ?? []).filter(muReady);
export const muWorking = (s: MuState | null) => (s?.jobs ?? []).filter((j) => j.status === 'new' || j.status === 'write' || j.status === 'media');
/** The estimate the server gives as well (api/_muallim.js estCourse): ~10 scenes a lesson, one live scene of 8 s. */
export function muEst(n: number, langs: string[]) {
  const scenes = 10, minutes = 6, L = langs.length || 1;
  const usd = n * (scenes * 0.02 + 8 * 0.03 + minutes * 60 * 0.0003 * L + 0.12 + (L > 1 ? 0.06 : 0)) + 0.05;
  return Math.round(usd * 100) / 100;
}

export async function muallimOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; text?: string; nosql?: boolean }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'muallim', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}
export const muallimLoad = async (): Promise<MuState | null> => {
  const r = await muallimOp<MuState>({ act: 'state' });
  if (r.nosql) return { cfg: {}, st: {}, week: 0, jobs: [], nosql: true };
  return r.error ? null : r;
};
export const muallimCfg = (cfg: MuCfg) => muallimOp<{ ok: boolean; cfg: MuCfg }>({ act: 'cfg', cfg });
export const muallimSources = () => muallimOp<MuSources>({ act: 'sources' });
export interface MuOrder { topic: string; who?: string; kind: 'faith' | 'skill'; n: number; langs: string[]; voice: 'm' | 'f'; src: { docs: number[]; books: number[]; yt: string[]; text: string } }
export const muallimOrder = (o: MuOrder) => muallimOp<{ ok: boolean; id: number; est: number }>({ act: 'order', ...o });
export const muallimAct = (id: number, act: 'check' | 'publish' | 'hide' | 'off' | 'retry' | 'allow' | 'redo_lesson', extra: Record<string, unknown> = {}) => muallimOp<{ ok: boolean }>({ act, id, ...extra });
export const muallimRedo = (id: number, l: number, s: number, note: string) => muallimOp<{ ok: boolean }>({ act: 'redo', id, l, s, note });
export const muallimIdeas = () => muallimOp<{ ok: boolean; ideas: MuIdea[] }>({ act: 'ideas' });
