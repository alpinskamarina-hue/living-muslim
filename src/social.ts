// Likes, comments, sharing into circles and attachments of posts (24.12.2026, supabase/post-social.sql).
// Until that SQL is run socReady() is false: posts keep their old reactions, and only sharing into circles is new.
import { useEffect, useState } from 'react';
import { cloudMe, cloudRpc, cloudRpcProg, ensureMe, isCloud, meRpc, serverHas, signupName } from './cloud';
import { accessToken, authMe } from './auth';
import { savedGender } from './openCircles';
import { b64Blob, picKeep } from './picCache';
import { mediaFits, mediaForget, mediaReady, mediaUp, mediaUrl } from './media';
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
export interface PostShare { k: 'b' | 's' | SocKind; /** a story: photo, video, text… */ sk?: string; u?: string; h?: string; h_en?: string; id?: number; by?: string; byk?: string | null; photo?: boolean; file?: number | null; gone?: boolean; art?: boolean }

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
export interface BlogSoc { rx: RxMap; my: string | null; cmn: number; w?: string | null; hm?: boolean; /** how many people told the world about it */ shn?: number }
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
/** Bytes in one part (supabase/post-parts.sql): the database gives a request 3 seconds, and 5 MB at once did not fit in them. */
const PART = 393216;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Runs `f` for 0…n-1, three at a time; stops at the first failure. */
async function each(n: number, f: (i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, n) }, async () => { while (next < n) await f(next++).catch((e) => { next = n; throw e; }); }));
}
/** Up to three tries: a part is small, so a weak connection costs little. */
async function again<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i === 2) throw e; await pause(1000 + i * 2000); } }
}
// what has already gone up: «Опубликовать» once more goes on from there
const going = new WeakMap<Blob, { id: number; done: Set<number> }>();
/** Sends an attachment up. r: 'ok' | the server's reason | 'net' (no connection) | 'slow' (the server did not manage). */
export async function fileUp(meta: Record<string, unknown>, blob: Blob, up?: (f: number) => void): Promise<{ r: string; id?: number }> {
  const me = cloudMe(), who = { p_uid: me?.uid ?? null, p_token: me?.token ?? null };
  try {
    if (meta.kind === 'video' && mediaFits(blob) && (await mediaReady())) {
      const u = await mediaUp(blob, up);
      if (u.r !== 'ok') return u;
      const r = await again(() => cloudRpc<{ r: string; id?: number }>('lm_upost_video', { ...who, p_path: u.path, p_meta: meta }));
      if (r.r === 'ok' || r.r === 'file') mediaForget(blob);
      return r;
    }
    if (blob.size <= PART || !(await serverHas('lm_upost_file_open', { p_uid: null, p_token: null, p_meta: {}, p_size: 0 })))
      return await cloudRpcProg('lm_upost_file_up', { ...who, p_meta: meta, p_b64: await toB64(blob) }, { up });
    let g = going.get(blob);
    if (!g) {
      const o = await again(() => cloudRpc<{ r: string; id?: number }>('lm_upost_file_open', { ...who, p_meta: meta, p_size: blob.size }));
      if (o.r !== 'ok' || !o.id) return o;
      going.set(blob, g = { id: o.id, done: new Set() });
    }
    const { id, done } = g, n = Math.ceil(blob.size / PART), sent: number[] = Array.from({ length: n }, (_, i) => (done.has(i) ? 1 : 0));
    const show = () => up?.(sent.reduce((a, b) => a + b, 0) / n);
    let bad = '';
    await each(n, async (i) => {
      if (bad || done.has(i)) return;
      const b64 = await toB64(blob.slice(i * PART, (i + 1) * PART));
      const r = await again(() => cloudRpcProg<{ r: string }>('lm_upost_file_add', { ...who, p_id: id, p_n: i, p_b64: b64 }, { up: (f) => { sent[i] = f; show(); } }));
      if (r.r === 'ok') done.add(i); else bad = r.r;
    });
    if (bad) { going.delete(blob); return { r: bad }; }
    return { r: 'ok', id };
  } catch (e) { return { r: / net$/.test(String((e as Error)?.message)) ? 'net' : 'slow' }; }
}
const blobs = new Map<number, Promise<Blob | null>>();
/** Videos in the file storage: they are not downloaded whole, fileUrl() gives a link that plays at once. */
const paths = new Map<number, string>();
/** An attachment; photos, voices and videos stay on this phone once opened. */
export function fileBlob(id: number, down?: (f: number) => void, size = 0): Promise<Blob | null> {
  if (!blobs.has(id)) {
    const p = picKeep('ufile', id, async () => {
      const me = cloudMe();
      const bearer = authMe() ? (await accessToken()) ?? undefined : undefined; // the owner checks posts he is not in
      const q = { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_id: id, p_gender: savedGender() };
      const r = await cloudRpcProg<{ mime: string; b64?: string; parts?: number; path?: string } | null>('lm_upost_file', q, { down, expect: size * 1.35 }, bearer);
      if (r?.path) { paths.set(id, r.path); return null; }
      if (!r?.parts) return r?.b64 ? b64Blob(r.b64, r.mime) : null;
      const n = r.parts, got: number[] = Array(n).fill(0), bits: Blob[] = [];
      down?.(0);
      await each(n, async (i) => {
        const b = await again(() => cloudRpcProg<string | null>('lm_upost_file_part', { ...q, p_n: i }, { down: (f) => { got[i] = f; down?.(got.reduce((a, c) => a + c, 0) / n); }, expect: PART * 1.35 }, bearer));
        if (!b) throw new Error('part');
        bits[i] = b64Blob(b, r.mime);
      });
      return new Blob(bits, { type: r.mime });
    }).catch(() => null);
    blobs.set(id, p);
    void p.then((b) => { if (!b) blobs.delete(id); });
  }
  return blobs.get(id)!;
}
const urls = new Map<number, string>();
export async function fileUrl(id: number, down?: (f: number) => void, size = 0): Promise<string> {
  if (!urls.has(id) && !paths.has(id)) { const b = await fileBlob(id, down, size); if (b) urls.set(id, URL.createObjectURL(b)); }
  const p = paths.get(id);
  if (p) return mediaUrl(p).catch(() => '');
  return urls.get(id) ?? '';
}
export const upostVote = (id: number, o: number) => meRpc<UPost | null>('lm_upost_vote', { p_id: id, p_o: o }).catch(() => null);

export interface PostExtra { link?: PostLink | null; poll?: string[] | null; cm?: false; art?: true; t?: string; cc?: string; sh?: { k: 'b' | 's' | SocKind; u?: string; h?: string; id?: number } | null }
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
  /** 's' = a story, 't' = only words (`text`): the week of a circle, a khutba */
  k: 'b' | 's' | 't' | SocKind; text?: string; /** for other apps instead of the title and the link */ ext?: string;
  /** mine, and it may go further than now (shareAllReady): the server opens it for those I choose */ own?: boolean;
  /** only circles saw it so far: the world comes first but is not ticked by itself */ priv?: boolean;
  onClose?: () => void;
  id?: number; u?: string; from: string; h: string; cover?: string; pic?: () => Promise<string | null>; only?: string[]; /** my own post for the world: the world sees it already */ mine?: boolean; url: string | null;
}
export const blogShareItem = (a: BlogItem, name: string): ShareItem => ({ k: 'b', u: a.u, from: name, h: a.t, cover: a.img ? `url("${a.img}") center/cover` : a.cover, url: location.origin + a.u });

/** What a text item says: my words, then the text. */
export const shareText = (it: ShareItem, words: string) => [words.trim(), it.text].filter(Boolean).join('\n\n');

let allP: Promise<boolean> | null = null, allV = false;
/** Stories and my own posts of circles may go further (supabase/share-everywhere.sql). */
export function useShareAll(): boolean {
  const [ok, setOk] = useState(allV);
  useEffect(() => {
    if (!isCloud) return;
    let on = true;
    allP ??= serverHas('lm_upost_open', { p_uid: null, p_token: null, p_id: 0, p_all: false, p_circles: [], p_cc: '' }).then((v) => (allV = v));
    void allP.then((v) => { if (on) setOk(v); });
    return () => { on = false; };
  }, []);
  return ok;
}
/** My own post or story of circles, opened for the world and/or more circles before the card goes there. */
export const openPostFor = (id: number, all: boolean, circles: string[], cc?: string) =>
  meRpc<{ r: string; id?: number; status?: string }>('lm_upost_open', { p_id: id, p_all: all, p_circles: circles, p_cc: cc ?? null }).catch(() => ({ r: 'error' } as { r: string; id?: number; status?: string }));
export const openStoryFor = (id: number, all: boolean, circles: string[]) => meRpc<string>('lm_story_open', { p_id: id, p_pub: all, p_circles: circles }).catch(() => 'error');

/** Into a circle or a personal chat: the card and my words. '' = sent, else why not. */
export async function sendCard(code: string, it: ShareItem, words: string): Promise<string> {
  const h = it.h.replace(/\s+/g, ' ').trim().slice(0, 120);
  const ref: MsgRef | null = it.k === 't' ? null : it.k === 'b' ? { t: 'blog', u: it.u, h } : it.k === 's' ? { t: 'story', u: String(it.id), h: h.slice(0, 110), n: it.from.slice(0, 40) } : { t: 'upost', u: `${it.k}${it.id}`, h: h.slice(0, 110), n: it.from.slice(0, 30) };
  try {
    const r = await meRpc<{ error?: string } | null>('lm_chat_send', { p_code: code, p_body: ref ? words.trim() || ref.h || it.from : shareText(it, words).slice(0, 2000), p_ref: ref, p_kind: 'text' });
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
export type SocEvent = { a: 'post'; k: SocKind; id: number; write?: boolean } | { a: 'share'; it: ShareItem } | { a: 'read'; u: string; h: string; talk?: boolean } | { a: 'story'; id: number } | { a: 'view'; urls: string[]; i: number } | { a: 'toast'; t: string };
/** true = the overlays are on this page (a service on its own address may have none). */
const say = (d: SocEvent) => !window.dispatchEvent(new CustomEvent<SocEvent>('lm-soc', { detail: d, cancelable: true }));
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
export const openStory = (id: number) => say({ a: 'story', id });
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
