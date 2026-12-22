// «Штаб» → Сафир → «👥 Группы» (22.12.2026, mockup /mnt/project-files/safir-groups approved by Ильгиз): the data
// (supabase/safir-groups.sql) and what waits for him. Rules: src/safirGroupsRules.js, server: api/_safir_groups.js.
import { accessToken } from './auth';
import { safirOp } from './safir';
import { PAUSED, dayKey, groupStop, groupsDue, type GrpCfg, type GrpPost, type GrpRow } from './safirGroupsRules.js';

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

/** What waits for him in «Сегодня». */
export function grpToday(s: GrpState | null) {
  const none = { posts: [] as GrpPost[], write: [] as GrpRow[], letters: [] as GrpRow[], ask: [] as GrpRow[], fresh: [] as GrpRow[], n: 0 };
  if (!s) return none;
  const today = dayKey(Date.now());
  const on = new Set(s.groups.filter((g) => !groupStop(g)).map((g) => g.id));
  const posts = s.posts.filter((p) => p.status === 'draft' && (p.day || '') <= today && on.has(p.gid)).sort((a, b) => a.id - b.id);
  const mine = s.groups.filter((g) => !PAUSED.includes(g.country));
  const letters = mine.filter((g) => g.status === 'in' && g.ads === 'wait' && !!g.remind_at && Date.parse(g.remind_at) <= Date.now());
  const write = groupsDue(s.groups, s.posts, s.cfg); // taken, may get a post now, not written yet
  const ask = mine.filter((g) => groupStop(g) === 'ru_ask');
  const fresh = mine.filter((g) => g.status === 'new').sort((a, b) => b.rank - a.rank);
  return { posts, write, letters, ask, fresh, n: posts.length + write.length + letters.length + ask.length + fresh.length };
}
