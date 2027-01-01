// Posts in circles (supabase/posts.sql). The common circle: the team writes. Other circles: the owner and helpers.
// Public posts of an open circle are shown before joining. Hidden until the SQL is run (probe lm_posts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { cloudMe, cloudRpc, isCloud, serverHas } from './cloud';
import { snapGet, snapPut } from './snap';
import { accessToken, authMe } from './auth';
import { savedGender } from './openCircles';
import { mimeOf, picUrl } from './pic';
import type { Job } from './jobsRules';
import { b64Blob, picDrop, picKeep } from './picCache';

export type PostRx = '🤲' | '✨' | '💚' | '❤' | '📿' | '🕊' | '🌿' | '👍';
export interface Post {
  id: number; code: string | null; body: string; link: { l: string; u: string } | null; photo: boolean; vis: 'public' | 'members';
  who: 'all' | 'brothers' | 'sisters'; pinned: boolean; at: string; edited: boolean; hidden: boolean; later: boolean; push: boolean;
  uid: string | null; by: string | null; role: 'team' | 'owner' | 'helper' | 'member'; rx: Partial<Record<string, number>>; my: string | null; mine: boolean;
  // supabase/katiba.sql: English text, a picture card, 'katiba' = written by Марьям Катиба, counters of the common circle
  en?: string | null; card?: PostCardPic | null; byk?: string | null; views?: number; opens?: number;
  // supabase/post-social.sql: number of comments; nid = the news item's page on the open site (/news/<nid>)
  cmn?: number; w?: string | null; hm?: boolean; nid?: number | null;
}
export interface PostCardPic { t: string; s: string; t_en?: string; s_en?: string; ic?: string; tone?: 'green' | 'blue' | 'gold' | 'night' | 'rose'; news?: PostNews; jobs?: PostJobs }
/** supabase/jobs-circle.sql: a digest of «Работа по миру»; off: ids of those closed since. */
export interface PostJobs { k: 'remote' | 'europe'; rows: Job[]; off?: string[] }
/** Where a post of the common circle belongs: Living Muslim News, «Работа по миру» or Living Muslim itself. */
export type PostPlace = 'news' | 'jobs' | 'team';
export const placeOfPost = (p: { byk?: string | null }): PostPlace => (p.byk === 'khabar' ? 'news' : p.byk === 'jobs' ? 'jobs' : 'team');
/** A digest stays in the feed for 14 days: old vacancies mislead. */
export const staleJobs = (p: { byk?: string | null; at: string }) => p.byk === 'jobs' && Date.now() - Date.parse(p.at) > 14 * 86400000;
/** supabase/khabar.sql: the parts of a news post of Хабар (Living Muslim News). */
export interface PostNews { tag: string; kind: 'news' | 'digest'; t: string; t_en?: string; mean?: string; mean_en?: string; dua?: { ar: string; ru?: string; en?: string } | null; src?: { n: string; u: string }[]; u?: PostUseful | null; look?: { size?: string; color?: string; cover?: string; icon?: string; label?: string; space?: string } | null }
/** «Новости с пользой» (api/_khabar.js usefulOf): the fact and «Что делать». */
export interface PostUseful { topic: string; country: string | null; city: string | null; fact: string; fact_en?: string; todo?: string[]; todo_en?: string[] }
/** can = I lead here (pin, change and delete any post); supabase/post-writers.sql: write = I may write a post, owner = I choose who writes. */
export interface PostList { can: boolean; write?: boolean; owner?: boolean; posts: Post[] }
export type WritersMode = 'boss' | 'some' | 'all';
export interface PostWriters { mode: WritersMode; uids: string[]; members: { uid: string; name: string; color: string | null; helper: boolean }[] }
export interface PostDraft { body: string; link?: { l: string; u: string } | null; vis?: 'public' | 'members'; who?: 'all' | 'brothers' | 'sisters'; pin?: boolean; push?: boolean; at?: string | null; photo?: { mime: string; b64: string } | null }

/** Every call goes as me (uid + token) and, when signed in by email, with the session too: the team is checked by email. */
async function call<T>(fn: string, a: Record<string, unknown> = {}): Promise<T> {
  const me = cloudMe();
  const bearer = authMe() ? (await accessToken()) ?? undefined : undefined;
  return cloudRpc<T>(fn, { p_uid: me?.uid ?? null, p_token: me?.token ?? null, ...a }, bearer);
}

let ready: boolean | null = null;
const waiters = new Set<(v: boolean) => void>();
export function usePostsReady(): boolean {
  const [ok, setOk] = useState(Boolean(ready));
  useEffect(() => {
    if (!isCloud) return;
    if (ready !== null) { setOk(ready); return; }
    waiters.add(setOk);
    if (waiters.size === 1) {
      serverHas('lm_posts', { p_uid: null, p_token: null, p_code: null, p_open: null, p_gender: '', p_limit: 1 })
        .then((v) => { ready = v; waiters.forEach((f) => f(v)); waiters.clear(); });
    }
    return () => { waiters.delete(setOk); };
  }, []);
  return ok;
}

const g = () => savedGender();
export const postsGet = (code: string | null, open: string | null = null, limit = 30) =>
  call<PostList | null>('lm_posts', { p_code: code, p_open: open, p_gender: g(), p_limit: limit }).catch(() => null);
export const jobsCircleGet = () => call<{ posts: Post[] } | null>('lm_jobs_circle').catch(() => null);
export const postAdd = (code: string | null, d: PostDraft) => call<{ r: string; id?: number; push?: boolean }>('lm_post_add', {
  p_code: code, p_body: d.body, p_link: d.link ?? null, p_vis: d.vis ?? 'members', p_who: d.who ?? 'all', p_pin: Boolean(d.pin), p_push: Boolean(d.push),
  p_at: d.at ?? null, p_mime: d.photo?.mime ?? null, p_b64: d.photo?.b64 ?? null,
}).catch(() => ({ r: 'error' } as { r: string; id?: number; push?: boolean }));
export const postSet = (id: number, act: 'pin' | 'unpin' | 'edit' | 'del', body = '') => call<boolean>('lm_post_set', { p_id: id, p_act: act, p_body: body }).then((ok) => { if (ok && act === 'del') picDrop('post', [id]); return ok; }, () => false);
export const postReact = (id: number, e: string) => call<Post | null>('lm_post_react', { p_id: id, p_emoji: e }).catch(() => null);
export const postReport = (id: number) => call<boolean>('lm_post_report', { p_id: id }).catch(() => false);

/** «Кто может писать посты» in my circle: only its owner gets an answer. */
export const writersGet = (code: string) => call<PostWriters | null>('lm_post_writers', { p_code: code }).catch(() => null);
export const writersSet = (code: string, mode: WritersMode, uids: string[]) => call<PostWriters | null>('lm_post_writers_set', { p_code: code, p_mode: mode, p_uids: uids }).catch(() => null);

const photos = new Map<number, Promise<string | null>>();
export const postPhoto = (id: number) => {
  if (!photos.has(id)) photos.set(id, picKeep('post', id, () => call<{ mime: string; b64: string } | null>('lm_post_photo', { p_id: id, p_gender: g() }).then((r) => (r ? b64Blob(r.b64, r.mime) : null))).then((b) => (b ? URL.createObjectURL(b) : null), () => null));
  return photos.get(id)!;
};

/** Posts of one place, reloaded every 2 minutes while shown. */
export function usePosts(on: boolean, code: string | null, open: string | null = null, limit = 30) {
  // the posts of last time at once (src/snap.ts), then the fresh ones; an open circle I am not in is not kept
  const copy = open === null ? `posts.${code ?? '-'}.${g()}.${limit}` : '';
  const kept = () => (on && copy ? snapGet<PostList>(copy) : null);
  const [d, setD] = useState<PostList | null>(kept);
  const shown = useRef(copy);
  const load = useCallback(() => postsGet(code, open, limit).then((r) => { if (r) { setD(r); if (copy) snapPut(copy, r); } }), [code, open, limit, copy]);
  useEffect(() => {
    if (!on) return;
    if (shown.current !== copy) { shown.current = copy; setD(kept()); } else setD((x) => x ?? kept());
    load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);
    return () => clearInterval(t);
  }, [on, load]); // eslint-disable-line react-hooks/exhaustive-deps
  const patch = (p: Post) => setD((x) => (x ? { ...x, posts: x.posts.map((y) => (y.id === p.id ? p : y)) } : x));
  return { d, load, patch };
}

// «Видели» / «Открыли» for posts of the common circle, once per phone (supabase/katiba.sql lm_post_hit).
const DEV = 'lm.dev';
function devKey(): string {
  const me = cloudMe()?.uid; if (me) return me;
  try { let k = localStorage.getItem(DEV); if (!k) { k = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(DEV, k); } return k; } catch { return ''; }
}
const hitDone = new Set<string>();
/** Not people: robots of search engines and social networks, our own automatic checks, the owner's phone (src/isAdmin.ts).
 * The server knows the robots too (supabase/post-views.sql): this only saves the call and catches automated browsers. */
function notPerson(): boolean {
  if (navigator.webdriver === true || /bot\b|crawl|spider|slurp|headless|lighthouse|indexer|externalagent|externalhit/i.test(navigator.userAgent.replace(/cubot/gi, ''))) return true;
  try { return localStorage.getItem('lm.notrack') === '1'; } catch { return false; }
}
export function postHit(ids: number[], kind: 'v' | 'o') {
  const k = devKey();
  const todo = ids.filter((i) => !hitDone.has(`${kind}${i}`));
  if (!k || !todo.length || !isCloud || notPerson()) return;
  todo.forEach((i) => hitDone.add(`${kind}${i}`));
  cloudRpc('lm_post_hit', { p_ids: todo.slice(0, 20), p_k: k, p_kind: kind }).catch(() => { /* katiba.sql not run yet */ });
}
let sawWait: number[] = [], sawTimer = 0;
/** This post stood on the screen: told to the server together with the others seen in the same two seconds. */
export function postSaw(id: number) {
  sawWait.push(id);
  sawTimer ||= window.setTimeout(() => { sawTimer = 0; postHit(sawWait.splice(0, 20), 'v'); }, 2000);
}

const SEEN = 'lm.postSeen';
/** The newest post time I have looked at, per place ('common' or a circle code). */
export const postSeen = (k: string): string => { try { return (JSON.parse(localStorage.getItem(SEEN) || '{}') as Record<string, string>)[k] || ''; } catch { return ''; } };
export const markPostSeen = (k: string, at: string) => {
  try { const m = JSON.parse(localStorage.getItem(SEEN) || '{}') as Record<string, string>; if ((m[k] || '') < at) { m[k] = at; localStorage.setItem(SEEN, JSON.stringify(m)); } } catch { /* */ }
};

/** A photo picked by the person, made smaller (long side 1280) and turned into WebP (or JPEG) base64.
 * jpeg = always JPEG: news photos are also link previews in messengers, and not all of them show WebP. */
export async function shrinkPhoto(f: File, jpeg = false): Promise<{ mime: string; b64: string; url: string } | null> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = jpeg ? c.toDataURL('image/jpeg', 0.82) : picUrl(c, 0.82);
    return { mime: mimeOf(url), b64: url.split(',')[1], url };
  } catch { return null; }
}
