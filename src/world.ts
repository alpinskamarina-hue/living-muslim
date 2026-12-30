// «Всему миру» (26.12.2026, Ильгиз; supabase/world-share.sql): the feed «Мир» with the lively posts higher, who answered,
// who saw my post, articles of one's own and the translation of posts. Until that SQL is run worldReady() is false:
// posts for everyone, sharing and the reactions work as before, only articles, the order and the numbers are hidden.
import { useCallback, useEffect, useState } from 'react';
import { cloudMe, isCloud, meRpc, serverHas } from './cloud';
import { snapGet, snapPut } from './snap';
import { savedGender } from './openCircles';
import { countryOf } from './places';
import { LANG } from './i18n';
import { needsTr, useTrSettings } from './translate';
import { blogList, type BlogItem } from './blogFeed';
import type { AvatarPick } from './avatar';
import type { UPost } from './userPosts';

let readyP: Promise<boolean> | null = null;
let readyV = false;
export function worldReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_world_feed', { p_uid: null, p_token: null, p_gender: '', p_sort: 'top', p_limit: 1 }).then((v) => (readyV = v));
  return readyP;
}
export function useWorldReady(): boolean {
  const [ok, setOk] = useState(readyV);
  useEffect(() => { let on = true; void worldReady().then((v) => { if (on) setOk(v); }); return () => { on = false; }; }, []);
  return ok;
}

// ---------- countries ----------
/** My country (two letters) from the place of prayer times, or ''. It stands under my name in posts for the world. */
export function myCc(): string {
  try {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || '{}')?.settings;
    return s && Number.isFinite(s.lat) ? countryOf({ name: s.place, lat: s.lat, lng: s.lng }) : '';
  } catch { return ''; }
}
let names: Intl.DisplayNames | null = null;
try { names = new Intl.DisplayNames([LANG === 'en' ? 'en' : 'ru'], { type: 'region' }); } catch { /* old browser */ }
export function ccName(cc: string | null | undefined): string {
  if (!cc || !/^[a-z]{2}$/i.test(cc)) return '';
  try { return names?.of(cc.toUpperCase()) ?? ''; } catch { return ''; }
}

// ---------- «Мир» ----------
export type WorldSort = 'top' | 'new';
const SORT = 'lm.worldSort';
export const savedSort = (): WorldSort => { try { return localStorage.getItem(SORT) === 'new' ? 'new' : 'top'; } catch { return 'top'; } };
export const saveSort = (s: WorldSort) => { try { localStorage.setItem(SORT, s); } catch { /* */ } };

/** The same article or post shared by several people is one card: the first of them, my own if there is one (it says «поделились ещё N»). */
export function oneShare(list: UPost[]): UPost[] {
  const key = (p: UPost) => (p.sh && !p.sh.gone && p.aud === 'all' ? (p.sh.k === 'b' ? `b${p.sh.u}` : `${p.sh.k}${p.sh.id}`)
    : p.aud === 'all' && !p.body.trim() && p.link?.u.startsWith('https://living-muslim.app/') ? `l${p.link.u}` : ''); // a service without words of one's own
  const pick = new Map<string, UPost>();
  for (const p of list) { const k = key(p); if (k && (!pick.has(k) || (p.mine && !pick.get(k)!.mine))) pick.set(k, p); }
  return list.filter((p) => { const k = key(p); return !k || pick.get(k) === p; });
}
/** No two posts of one author in a row while others are left. */
export function spread(list: UPost[]): UPost[] {
  const rest = [...list], out: UPost[] = [];
  while (rest.length) {
    const last = out[out.length - 1]?.uid, i = rest.findIndex((p) => p.uid !== last);
    out.push(...rest.splice(Math.max(0, i), 1));
  }
  return out;
}
export function useWorld(on: boolean, sort: WorldSort) {
  const key = `uworld.${savedGender()}.${sort}`;
  const [st, setSt] = useState<{ key: string; list: UPost[] | null }>(() => ({ key, list: snapGet<UPost[]>(key) }));
  const load = useCallback(async () => {
    if (!cloudMe()) { setSt({ key, list: [] }); return; }
    const r = await meRpc<{ posts: UPost[] } | null>('lm_world_feed', { p_gender: savedGender(), p_sort: sort, p_limit: 60 }).catch(() => null);
    if (r) { setSt({ key, list: r.posts ?? [] }); snapPut(key, r.posts ?? []); }
  }, [key, sort]);
  useEffect(() => {
    if (!on) return;
    setSt((s) => (s.key === key ? s : { key, list: snapGet<UPost[]>(key) }));
    void load();
    // the order is not redone under the reader's finger: only on opening and after my own post
    const f = () => { void load(); };
    window.addEventListener('lm-uposts', f);
    return () => window.removeEventListener('lm-uposts', f);
  }, [on, key, load]);
  const patch = (p: UPost) => setSt((s) => ({ ...s, list: s.list?.map((x) => (x.id === p.id ? p : x)) ?? null }));
  const drop = (id: number) => setSt((s) => ({ ...s, list: s.list?.filter((x) => x.id !== id) ?? null }));
  return { list: st.key === key ? st.list : null, load, patch, drop };
}

// ---------- who saw ----------
const seen = new Set<number>();
let wait: number[] = [], timer = 0;
/** A post of another person stood on my screen: told to the server together with others, once per visit. */
export function postSeenBy(id: number) {
  if (!readyV || seen.has(id)) return;
  seen.add(id); wait.push(id);
  timer ||= window.setTimeout(() => {
    timer = 0;
    const ids = wait.splice(0, 40);
    void meRpc('lm_upost_seen', { p_ids: ids }).catch(() => ids.forEach((i) => seen.delete(i)));
  }, 3000);
}

// ---------- «Кто ответил» ----------
export interface Answer { uid: string; by: string; color: string | null; avatar: AvatarPick | null; pic: string | null; w: string | null; h: boolean; in: string | null; cc: string | null }
export const whoAnswered = (id: number) => meRpc<Answer[] | null>('lm_soc_who', { p_id: id }).catch(() => null);

// ---------- articles of one's own ----------
export const ART_MAX = 10000;
export const ART_MIN = 50;
export const upostArticle = (id: number, title: string, body: string) => meRpc<boolean>('lm_upost_article', { p_id: id, p_title: title, p_body: body }).catch(() => false);
/** Minutes to read: about 1 000 letters a minute. */
export const minutes = (len: number) => Math.max(1, Math.round(len / 1000));

// ---------- translation of posts ----------
export interface PostTr { lang: string; same: boolean; t: string; b: string }
const trs = new Map<string, Promise<PostTr | null>>();
function trPost(id: number, head: boolean, stamp: string): Promise<PostTr | null> {
  const k = `${id}:${head}:${stamp}`;
  if (!trs.has(k)) {
    const me = cloudMe();
    const p = !me ? Promise.resolve(null) : fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'post', uid: me.uid, token: me.token, id, to: LANG, head }), signal: AbortSignal.timeout(90000) })
      .then(async (r) => (r.status === 200 ? ((await r.json()) as PostTr) : null)).catch(() => null);
    trs.set(k, p);
    void p.then((r) => { if (!r) trs.delete(k); });
  }
  return trs.get(k)!;
}
/** A post for the world in a language I do not read, translated by itself once it is near the screen. head = only the beginning of an article. */
export function usePostTr(p: UPost, near: boolean, head: boolean): PostTr | null {
  const { known } = useTrSettings();
  const stamp = `${p.t ?? ''}|${p.len ?? 0}|${p.body.slice(0, 40)}`;
  const need = readyV && !p.mine && p.aud === 'all' && p.status === 'ok' && Boolean(needsTr(`${p.t ?? ''} ${p.body}`, known));
  const [r, setR] = useState<{ k: string; d: PostTr | null }>({ k: '', d: null });
  const k = `${p.id}:${head}:${stamp}`;
  useEffect(() => {
    if (!need || !near) return;
    let on = true;
    void trPost(p.id, head, stamp).then((d) => { if (on) setR({ k, d }); });
    return () => { on = false; };
  }, [need, near, k]); // eslint-disable-line react-hooks/exhaustive-deps
  return need && r.k === k && r.d && !r.d.same ? r.d : null;
}

// ---------- a shared article of the blog: its cover and length ----------
const lists = new Map<string, Promise<BlogItem[]>>();
export function useBlogItem(u: string | null | undefined): BlogItem | null {
  const [a, setA] = useState<BlogItem | null>(null);
  useEffect(() => {
    if (!u) return;
    let on = true;
    const src = u.startsWith('/en/') ? '/en/blog/list.json' : '/blog/list.json';
    if (!lists.has(src)) { const p = blogList(src); lists.set(src, p); void p.then((l) => { if (!l.length) lists.delete(src); }); }
    void lists.get(src)!.then((l) => { if (on) setA(l.find((x) => x.u === u) ?? null); });
    return () => { on = false; };
  }, [u]);
  return a;
}
