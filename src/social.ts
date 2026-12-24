// Likes, comments, sharing into circles and attachments of posts (24.12.2026, supabase/post-social.sql).
// Until that SQL is run socReady() is false: posts keep their old reactions, and only sharing into circles is new.
import { useEffect, useState } from 'react';
import { cloudMe, cloudRpc, cloudRpcProg, ensureMe, isCloud, meRpc, serverHas, signupName } from './cloud';
import { accessToken, authMe } from './auth';
import { savedGender } from './openCircles';
import { b64Blob, picKeep } from './picCache';
import { _t } from './i18n';
import { dmErr, type MsgRef } from './chat';
import type { BlogItem } from './blogFeed';
import type { AvatarPick } from './avatar';
import type { Post } from './posts';
import type { UPost } from './userPosts';

/** 'u' = a post of a person, 'p' = a post of the team, a news item or a post in a circle. */
export type SocKind = 'u' | 'p';
export type RxMap = Partial<Record<string, number>>;
export interface SocComment {
  id: number; parent: number | null; at: string; del?: boolean; uid: string; body: string; wait: boolean; by: string; color: string | null;
  avatar: AvatarPick | null; pic: string | null; to: string | null; mine: boolean; can: boolean; n: number; my: boolean;
}
export interface SocPost { post: UPost | Post; can: boolean; boss: boolean; cms: SocComment[] }
export type FileKind = 'photo' | 'video' | 'voice' | 'doc' | 'link';
export interface PostFile { id: number; kind: FileKind; mime: string; name: string; size: number; sec?: number; bars?: number[]; w?: number; h?: number; thumb?: string }
export interface PostPoll { o: string[]; my: number | null; tot: number; n: number[] | null }
export interface PostLink { u: string; t: string; s: string }
/** A shared article ('b') or post inside a post. gone = I may not see the original, or it was deleted. */
export interface PostShare { k: 'b' | SocKind; u?: string; h?: string; h_en?: string; id?: number; by?: string; byk?: string | null; photo?: boolean; file?: number | null; gone?: boolean }

let readyP: Promise<boolean> | null = null;
let readyV = false;
export function socReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_soc_open', { p_uid: null, p_token: null, p_k: null, p_id: 0, p_gender: '' }).then((v) => (readyV = v));
  return readyP;
}
export function useSocReady(): boolean {
  const [ok, setOk] = useState(readyV);
  useEffect(() => { let on = true; socReady().then((v) => { if (on) setOk(v); }); return () => { on = false; }; }, []);
  return ok;
}

/** As me and, when signed in by email, with the session: the team is known by email. */
async function call<T>(fn: string, a: Record<string, unknown>): Promise<T> {
  const me = cloudMe();
  const bearer = authMe() ? (await accessToken()) ?? undefined : undefined;
  return cloudRpc<T>(fn, { p_uid: me?.uid ?? null, p_token: me?.token ?? null, ...a }, bearer);
}

// ---------- a post with comments ----------
/** null = gone or not for me; undefined = no connection. */
export const socOpen = (k: SocKind, id: number) => call<SocPost | null>('lm_soc_open', { p_k: k, p_id: id, p_gender: savedGender() }).catch(() => undefined);
export async function socAdd(k: SocKind, id: number, body: string, parent: number | null): Promise<{ r: string; id?: number; status?: string }> {
  try {
    if (!cloudMe()) await ensureMe(signupName());
    return await call('lm_soc_add', { p_k: k, p_id: id, p_body: body, p_parent: parent });
  } catch { return { r: 'error' }; }
}
export const socSet = (id: number, act: 'like' | 'del' | 'report') => call<boolean>('lm_soc_set', { p_id: id, p_act: act }).catch(() => false);
/** A comment that everyone will see: Мухтасиб reads it now (api/_upostAuto.js). */
export async function socHandOver(id: number) {
  try { await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'soc_auto', id }), signal: AbortSignal.timeout(40000) }); } catch { /* the minute round picks it up */ }
}

// ---------- articles ----------
export interface BlogSoc { rx: RxMap; my: string | null; cmn: number }
/** Reactions and comments of articles by their page. */
export function useBlogSoc(us: string[]) {
  const [m, setM] = useState<Record<string, BlogSoc>>({});
  const on = useSocReady();
  const key = us.slice(0, 100).join('|');
  useEffect(() => {
    if (!on || !key) return;
    let live = true;
    call<Record<string, BlogSoc>>('lm_blog_soc', { p_us: key.split('|') }).then((r) => { if (live && r) setM((x) => ({ ...x, ...r })); }, () => {});
    return () => { live = false; };
  }, [on, key]);
  const react = async (u: string, e: string) => {
    if (!cloudMe()) await ensureMe(signupName()).catch(() => null);
    const r = await call<BlogSoc | null>('lm_blog_react', { p_u: u, p_emoji: e }).catch(() => null);
    if (r) setM((x) => ({ ...x, [u]: r }));
  };
  return { on, of: (u: string): BlogSoc => m[u] ?? { rx: {}, my: null, cmn: 0 }, react };
}

// ---------- attachments ----------
export const toB64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function fileUp(meta: Record<string, unknown>, blob: Blob, up?: (f: number) => void): Promise<{ r: string; id?: number }> {
  const me = cloudMe();
  try { return await cloudRpcProg('lm_upost_file_up', { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_meta: meta, p_b64: await toB64(blob) }, { up }); } catch { return { r: 'error' }; }
}
const blobs = new Map<number, Promise<Blob | null>>();
/** An attachment; photos, voices and videos stay on this phone once opened. */
export function fileBlob(id: number, down?: (f: number) => void, size = 0): Promise<Blob | null> {
  if (!blobs.has(id)) {
    const p = picKeep('ufile', id, async () => {
      const me = cloudMe();
      const bearer = authMe() ? (await accessToken()) ?? undefined : undefined; // the owner checks posts he is not in
      return cloudRpcProg<{ mime: string; b64: string } | null>('lm_upost_file', { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_id: id, p_gender: savedGender() }, { down, expect: size * 1.35 }, bearer)
        .then((r) => (r ? b64Blob(r.b64, r.mime) : null));
    }).catch(() => null);
    blobs.set(id, p);
    void p.then((b) => { if (!b) blobs.delete(id); });
  }
  return blobs.get(id)!;
}
const urls = new Map<number, string>();
export async function fileUrl(id: number, down?: (f: number) => void, size = 0): Promise<string> {
  if (!urls.has(id)) { const b = await fileBlob(id, down, size); if (b) urls.set(id, URL.createObjectURL(b)); }
  return urls.get(id) ?? '';
}
export const upostVote = (id: number, o: number) => meRpc<UPost | null>('lm_upost_vote', { p_id: id, p_o: o }).catch(() => null);

export interface PostExtra { link?: PostLink | null; poll?: string[] | null; cm?: false; sh?: { k: 'b' | SocKind; u?: string; h?: string; id?: number } | null }
export const upostNew = (body: string, circles: string[], all: boolean, files: number[], x: PostExtra) =>
  meRpc<{ r: string; id?: number; status?: string }>('lm_upost_new', { p_body: body, p_circles: circles, p_all: all, p_files: files, p_x: x }).catch(() => ({ r: 'error' } as { r: string; id?: number; status?: string }));

/** The title and picture of a page (api/_linkCard.js); without them the card shows only the site. */
export async function linkCard(u: string): Promise<{ t: string; s: string; img: string }> {
  try {
    const me = cloudMe();
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'link_card', u, uid: me?.uid, tok: me?.token }), signal: AbortSignal.timeout(15000) });
    const j = (await r.json()) as { t?: string; s?: string; img?: string };
    return { t: j.t || '', s: j.s || '', img: j.img || '' };
  } catch { return { t: '', s: '', img: '' }; }
}
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// ---------- sharing ----------
/** What is shared. `only` = a post written for circles: it goes nowhere else (codes of the circles it stands in). */
export interface ShareItem {
  k: 'b' | SocKind; id?: number; u?: string; from: string; h: string; cover?: string; pic?: () => Promise<string | null>; only?: string[]; url: string | null;
}
export const blogShareItem = (a: BlogItem, name: string): ShareItem => ({ k: 'b', u: a.u, from: name, h: a.t, cover: a.img ? `url("${a.img}") center/cover` : a.cover, url: location.origin + a.u });

/** Into a circle or a personal chat: the card and my words. '' = sent, else why not. */
export async function sendCard(code: string, it: ShareItem, words: string): Promise<string> {
  const h = it.h.replace(/\s+/g, ' ').trim().slice(0, 120);
  const ref: MsgRef = it.k === 'b' ? { t: 'blog', u: it.u, h } : { t: 'upost', u: `${it.k}${it.id}`, h: h.slice(0, 110), n: it.from.slice(0, 30) };
  try {
    const r = await meRpc<{ error?: string } | null>('lm_chat_send', { p_code: code, p_body: words.trim() || ref.h || it.from, p_ref: ref, p_kind: 'text' });
    return r?.error ? r.error : '';
  } catch (e) {
    const m = String((e as Error).message);
    return dmErr(m) || (/slow/.test(m) ? _t("Слишком часто. Подожди минуту") : _t("Нет связи. Попробуй ещё раз"));
  }
}

// ---------- the owner: comments to decide on (Штаб → «Решить») ----------
export interface SocAdmin { id: number; body: string; status: 'ok' | 'review'; ai: string | null; reports: number; hidden: boolean; at: string; by: string; color: string | null; post: string | null }
/** [] until post-social.sql is run. */
export const socQueue = async (): Promise<SocAdmin[] | null> => ((await socReady()) ? cloudRpc<SocAdmin[] | null>('lm_admin_soc', {}, (await accessToken()) ?? undefined) : []);
export const socDecide = async (id: number, act: 'ok' | 'del' | 'show') => cloudRpc<boolean>('lm_admin_soc_set', { p_id: id, p_act: act }, (await accessToken()) ?? undefined);

// ---------- the overlays (components/SocialHost.tsx, mounted once in App) ----------
export type SocEvent = { a: 'post'; k: SocKind; id: number; write?: boolean } | { a: 'share'; it: ShareItem } | { a: 'read'; u: string; h: string; talk?: boolean } | { a: 'view'; urls: string[]; i: number } | { a: 'toast'; t: string };
const say = (d: SocEvent) => window.dispatchEvent(new CustomEvent<SocEvent>('lm-soc', { detail: d }));
export const openPost = (k: SocKind, id: number, write = false) => say({ a: 'post', k, id, write });
/** «u12» / «p12» from /app/?post=… */
export function openPostParam(v: string | null): boolean {
  const m = /^([up])(\d{1,15})$/.exec(v || '');
  if (!m) return false;
  openPost(m[1] as SocKind, Number(m[2]));
  return true;
}
export const openShare = (it: ShareItem) => say({ a: 'share', it });
export const openArticle = (u: string, h: string, talk = false) => say({ a: 'read', u, h, talk });
export const openView = (list: string[], i: number) => say({ a: 'view', urls: list, i });
export const toast = (t: string) => say({ a: 'toast', t });

/** A post changed on one screen: the others show the same. post null = deleted. */
export const socChanged = (k: SocKind, id: number, post: UPost | Post | null) => window.dispatchEvent(new CustomEvent('lm-soc-ch', { detail: { k, id, post } }));
export function useSocChanges(k: SocKind, on: (id: number, post: UPost | Post | null) => void) {
  useEffect(() => {
    const f = (e: Event) => { const d = (e as CustomEvent<{ k: SocKind; id: number; post: UPost | Post | null }>).detail; if (d.k === k) on(d.id, d.post); };
    window.addEventListener('lm-soc-ch', f);
    return () => window.removeEventListener('lm-soc-ch', f);
  });
}
