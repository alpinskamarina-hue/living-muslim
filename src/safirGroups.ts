// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз): the data
// (supabase/safir-groups.sql) and what waits for him. Rules: src/safirGroupsRules.js, server: api/_safir_groups.js.
import { accessToken } from './auth';
import { safirOp } from './safir';
import { PAUSED, dayKey, groupStop, type GrpCfg, type GrpPost, type GrpRow } from './safirGroupsRules.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface GrpState {
  cfg: GrpCfg;
  st: { find_at?: string; find_say?: string; find_err?: string; found?: number; read?: number; usd?: number };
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
export type GrpAct = 'grp_find' | 'grp_add' | 'grp_write' | 'grp_letter' | 'grp_fix' | 'grp_ru';
export const grpOp = <T = Record<string, unknown>>(act: GrpAct, body: Record<string, unknown> = {}) => safirOp<T>({ act, ...body });

/** What waits for him: the posts that are ready and the admins who have been silent for 5 days (the number on the tab). */
export function grpToday(s: GrpState | null) {
  if (!s) return { posts: [] as GrpPost[], silent: [] as GrpRow[], n: 0 };
  const today = dayKey(Date.now());
  const on = new Set(s.groups.filter((g) => !groupStop(g)).map((g) => g.id));
  const posts = s.posts.filter((p) => p.status === 'draft' && (p.day || '') <= today && on.has(p.gid));
  const silent = s.groups.filter((g) => !PAUSED.includes(g.country) && g.ads === 'wait' && !!g.remind_at && Date.parse(g.remind_at) <= Date.now());
  return { posts, silent, n: posts.length + silent.length };
}
