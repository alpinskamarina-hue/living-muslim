// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз): the data
// (supabase/safir-groups.sql) and what waits for him. Rules: src/safirGroupsRules.js, server: api/_safir_groups.js.
import { accessToken } from './auth';
import { safirOp } from './safir';
import { DAY, dayKey, groupStop, onPause, type GrpCfg, type GrpPost, type GrpRow, type GrpTpl } from './safirGroupsRules.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

/** What Сафир saw when he opened the group itself; bad: why he thinks it does not fit. */
export interface GrpChk { at: string; name: string; people: number | null; day: number | null; month: number | null; open: boolean; speak: string; care: string; topic: string; bad: string }
/** What Ильгиз has taught him (23.12.2026): a rule for the next searches, and the groups he liked or refused. */
export interface GrpRule { id: string; good: 0 | 1; t: string; from: string; at: string; q?: string[] }
export interface GrpEx { k: string; name: string; good: 0 | 1; about: string; why: string; at: string }
export interface GrpState {
  cfg: GrpCfg;
  st: { find_at?: string; find_say?: string; find_err?: string; found?: number; read?: number; usd?: number; chk?: Record<string, GrpChk>; rules?: GrpRule[]; ex?: GrpEx[]; top?: string[] } & { [k: `tpl:${string}`]: GrpTpl | undefined }; // «Готовые посты»: tplKey()
  groups: GrpRow[]; posts: GrpPost[];
}
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export const grpLoad = () => rpc<GrpState | null>('lm_safir_grp_state');
export const grpSet = (id: number, patch: Partial<Pick<GrpRow, 'status' | 'name' | 'country' | 'city' | 'lang' | 'people' | 'ads' | 'ads_why' | 'ru_ok' | 'fit' | 'letter' | 'note'>>) => rpc<GrpRow | null>('lm_safir_grp_set', { p_id: id, p_patch: patch });
export const grpPost = (id: number, act: 'done' | 'back' | 'later' | 'skip' | 'text', text?: string) => rpc<{ r: string } | null>('lm_safir_grp_post', { p_id: id, p_act: act, p_text: text ?? null });
export const grpCfg = (c: GrpCfg) => rpc<GrpCfg | null>('lm_safir_grp_cfg', { p_cfg: c });
export type GrpAct = 'grp_find' | 'grp_add' | 'grp_write' | 'grp_letter' | 'grp_fix' | 'grp_ru' | 'grp_check' | 'grp_vote' | 'grp_rule' | 'grp_top' | 'grp_tpl';
export const grpOp = <T = Record<string, unknown>>(act: GrpAct, body: Record<string, unknown> = {}) => safirOp<T>({ act, ...body });

/**
 * The post the admin is still looking at (Ильгиз 22.12.2026: groups often publish only after a check). In the base it is
 * already done, from the day it was sent: the pause, the visits and «no repeats» count from there; the note of the group
 * keeps that it is not out yet. «Отклонили» returns it.
 */
export const reviewNote = (pid: number) => `review:${pid}`;
export const reviewOf = (s: GrpState, g: GrpRow) => s.posts.find((p) => p.gid === g.id && p.status === 'done' && g.note === reviewNote(p.id));
/** Time to look: people already come by the link, or three days have passed. */
export const reviewDue = (p: GrpPost) => p.clicks > 0 || Date.now() - Date.parse(p.done_at || '') > 3 * DAY;

/** What waits for him: the posts that are ready, the ones to check after the admin, the admins who have been silent for 5 days (the number on the tab). */
export function grpToday(s: GrpState | null) {
  if (!s) return { posts: [] as GrpPost[], silent: [] as GrpRow[], check: [] as GrpRow[], n: 0 };
  const today = dayKey(Date.now());
  const on = new Set(s.groups.filter((g) => !groupStop(g) && !s.st?.chk?.[g.k]?.bad).map((g) => g.id));
  const posts = s.posts.filter((p) => p.status === 'draft' && (p.day || '') <= today && on.has(p.gid));
  const silent = s.groups.filter((g) => !onPause(g) && g.ads === 'wait' && !!g.remind_at && Date.parse(g.remind_at) <= Date.now());
  const check = s.groups.filter((g) => { const p = reviewOf(s, g); return !!p && reviewDue(p); });
  return { posts, silent, check, n: posts.length + silent.length + check.length };
}
