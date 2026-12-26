// Posts from every person in «Круг» → «Лента» (06.12.2026, supabase/user-posts.sql).
// «Мои круги»: the chosen circles see it at once. «Всему миру»: Мухтасиб reads it first, a doubt goes to the owner («Штаб» → «Решить»).
// Hidden until the SQL is run (the probe lm_upost_feed answers 404 before that).
import { useCallback, useEffect, useState } from 'react';
import { cloudMe, cloudRpc, cloudRpcProg, isCloud, serverHas } from './cloud';
import { snapGet, snapPut } from './snap';
import { accessToken } from './auth';
import { savedGender } from './openCircles';
import { b64Blob, picDrop, picKeep } from './picCache';
import type { PostFile, PostLink, PostPoll, PostShare, RxMap } from './social';

// 8 reactions (supabase/reactions8.sql), drawn by components/Reactions.tsx
export type UpRx = '🤲' | '✨' | '💚' | '❤' | '📿' | '🕊' | '🌿' | '👍';
export interface UPost {
  id: number; uid: string; body: string; photo: boolean; aud: 'circles' | 'all'; status: 'live' | 'review' | 'ok' | 'circles'; who: 'all' | 'brothers' | 'sisters';
  at: string; edited: boolean; hidden: boolean; mine: boolean; by: string; color: string | null; avatar: Record<string, string> | null; pic: string | null;
  in: { code: string; title: string }[]; circles: string[] | null; rx: RxMap; my: string | null;
  // supabase/post-social.sql: comments (how many, allowed), the first two who liked my post, attachments
  cmn?: number; cm?: boolean; lk?: string[] | null; files?: PostFile[]; link?: PostLink | null; poll?: PostPoll | null; sh?: PostShare | null;
  // supabase/world-share.sql: my word and my heart apart, the title of an article (body = only its beginning while cut), the author's
  // country, how many more shared the same; only for the author: who saw, who answered, how many gave a heart or a word
  w?: string | null; hm?: boolean; t?: string | null; art?: boolean; cut?: boolean; len?: number; cc?: string | null; shn?: number | null; views?: number | null; ans?: number | null; rn?: number | null;
}
export interface UPostAdmin { id: number; uid: string; body: string; photo: boolean; status: UPost['status']; aud: UPost['aud']; who: UPost['who']; ai: string | null; reports: number; hidden: boolean; at: string; by: string; color: string | null; n: number; t?: string | null; files?: PostFile[]; link?: PostLink | null; poll?: string[] | null; sh?: { k: string; u?: string; h?: string; id?: number } | null }

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

const me = () => { const m = cloudMe(); return { p_uid: m?.uid ?? null, p_token: m?.token ?? null }; };
const call = <T>(fn: string, a: Record<string, unknown> = {}) => cloudRpc<T>(fn, { ...me(), ...a });

let ready: boolean | null = null;
const waiters = new Set<(v: boolean) => void>();
export function useUPostsReady(): boolean {
  const [ok, setOk] = useState(Boolean(ready));
  useEffect(() => {
    if (!isCloud) return;
    if (ready !== null) { setOk(ready); return; }
    waiters.add(setOk);
    if (waiters.size === 1) {
      serverHas('lm_upost_feed', { p_uid: null, p_token: null, p_gender: '', p_limit: 1 })
        .then((v) => { ready = v; waiters.forEach((f) => f(v)); waiters.clear(); });
    }
    return () => { waiters.delete(setOk); };
  }, []);
  return ok;
}

const copyKey = () => `uposts.${savedGender()}`;
/** The posts of people I may see; reloaded every 2 minutes while shown. */
export function useUPosts(on: boolean) {
  const [list, setList] = useState<UPost[] | null>(() => snapGet<UPost[]>(copyKey())); // the posts of last time at once (src/snap.ts)
  const load = useCallback(async () => {
    if (!cloudMe()) { setList([]); return; }
    const r = await call<{ posts: UPost[] } | null>('lm_upost_feed', { p_gender: savedGender(), p_limit: 40 }).catch(() => null);
    if (r) { setList(r.posts ?? []); snapPut(copyKey(), r.posts ?? []); }
  }, []);
  useEffect(() => {
    if (!on) return;
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);
    return () => clearInterval(t);
  }, [on, load]);
  // a post shared into my own feed from the «Поделиться» sheet
  useEffect(() => { if (!on) return; const f = () => { void load(); }; window.addEventListener('lm-uposts', f); return () => window.removeEventListener('lm-uposts', f); }, [on, load]);
  const patch = (p: UPost) => setList((l) => (l ? l.map((x) => (x.id === p.id ? p : x)) : l));
  const drop = (id: number) => setList((l) => (l ? l.filter((x) => x.id !== id) : l));
  return { list, load, patch, drop };
}
export type UPostsApi = ReturnType<typeof useUPosts>;

export const upostAdd = (body: string, circles: string[], all: boolean, photo?: { mime: string; b64: string } | null, up?: (f: number) => void) =>
  cloudRpcProg<{ r: string; id?: number; status?: string }>('lm_upost_add', { ...me(), p_body: body, p_circles: circles, p_all: all, p_mime: photo?.mime ?? null, p_b64: photo?.b64 ?? null }, { up })
    .catch(() => ({ r: 'error' } as { r: string; id?: number; status?: string }));
/** A post «для всех» was sent: Мухтасиб reads it now (api/_upostAuto.js). 'ok' = everyone sees it, 'later' = a video, he watches it within a couple of minutes. */
export const upostHandOver = async (id: number): Promise<'ok' | 'later' | ''> => {
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'upost_auto', id }), signal: AbortSignal.timeout(40000) });
    const j = (await r.json()) as { r?: string };
    const m = new RegExp(`(?:^|, )${id} (ok|later)(?:,|$)`).exec(j.r ?? '');
    return (m?.[1] as 'ok' | 'later' | undefined) ?? '';
  } catch { return ''; }
};
export const upostSet = (id: number, act: 'edit' | 'del', body = '') => call<boolean>('lm_upost_set', { p_id: id, p_act: act, p_body: body }).then((ok) => { if (ok && act === 'del') picDrop('upost', [id]); return ok; }, () => false);
export const upostReact = (id: number, e: string) => call<UPost | null>('lm_upost_react', { p_id: id, p_emoji: e }).catch(() => null);
export const upostReport = (id: number) => call<boolean>('lm_upost_report', { p_id: id }).catch(() => false);

const photos = new Map<number, Promise<string | null>>();
export const upostPhoto = (id: number) => {
  if (!photos.has(id)) photos.set(id, picKeep('upost', id, () => call<{ mime: string; b64: string } | null>('lm_upost_photo', { p_id: id, p_gender: savedGender() }).then((r) => (r ? b64Blob(r.b64, r.mime) : null))).then((b) => (b ? URL.createObjectURL(b) : null), () => null));
  return photos.get(id)!;
};

// ---------- the owner ----------
async function adm<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export const upostQueue = () => adm<UPostAdmin[] | null>('lm_admin_uposts');
export const upostDecide = (id: number, act: 'ok' | 'circles' | 'del' | 'show') => adm<boolean>('lm_admin_upost', { p_id: id, p_act: act });
/** Ask the model to mark what is doubtful in the waiting posts (api/ask.js op 'upost'); notes are saved on the posts. */
export async function upostCheck(): Promise<number> {
  const t = await accessToken();
  if (!t) return 0;
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'upost', act: 'check' }) });
  const j = await r.json().catch(() => ({})) as { n?: number };
  return j.n ?? 0;
}
export const upostAdminPhoto = (id: number) =>
  adm<{ mime: string; b64: string } | null>('lm_upost_photo', { p_uid: null, p_token: null, p_id: id, p_gender: '' }).then((r) => (r ? `data:${r.mime};base64,${r.b64}` : null), () => null);
