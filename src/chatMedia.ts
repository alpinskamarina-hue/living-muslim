// «Медиа, ссылки и файлы» of a personal chat, as in WhatsApp (27.12.2026, Ильгиз). The list covers the whole chat and comes from
// supabase/chat-media.sql; until that file is run nothing about it is shown.
import { useEffect, useState } from 'react';
import { isCloud, meRpc, openCircleChat, serverHas, type CircleRef } from './cloud';
import { chatFileUrl, type Msg } from './chat';
import { picUrl } from './pic';

export type MediaKind = 'media' | 'links' | 'files';
export interface MediaRes { n: Record<MediaKind, number>; rows: Msg[]; more: boolean; found: number }

let readyP: Promise<boolean> | null = null;
function mediaListReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_chat_media', { p_uid: null, p_token: null, p_code: null, p_kind: null, p_before: 0, p_q: '' }).then((ok) => { if (!ok) readyP = null; return ok; });
  return readyP;
}
export function useMediaReady(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { let live = true; void mediaListReady().then((ok) => { if (live) setOn(ok); }); return () => { live = false; }; }, []);
  return on;
}
export const chatMedia = (code: string, kind: MediaKind, before = 0, q = '') =>
  meRpc<MediaRes | null>('lm_chat_media', { p_code: code, p_kind: kind, p_before: before, p_q: q }).catch(() => null);

export interface MediaAsk { chat: CircleRef; name: string }
/** Opens the page over everything (components/ChatMedia.tsx). */
export const openMedia = (a: MediaAsk) => window.dispatchEvent(new CustomEvent<MediaAsk>('lm-chat-media', { detail: a }));

// ---------- links ----------
/** The same rule as _lm_links in supabase/chat-media.sql: change both together. Group 2 is the address. */
const LINK_RE = /(^|[\s(<«"„:,])((?:https?:\/\/|www\.)[^\s<>"«»]+|[a-zа-яё0-9][a-zа-яё0-9-]*(?:\.[a-zа-яё0-9-]+)*\.(?:com|net|org|ru|рф|su|app|io|ai|tv|me|info|edu|gov|eu|de|nl|fr|uk|tr|bg|be|es|pl|ua|kz|uz|kg|tj|az|by|ge|ae|sa|eg|qa|kw|pk|ca|co|ly|online|site|shop|store|link|page|dev|blog|club|pro|biz)(?:[/?#][^\s<>"«»]*)?(?![a-zа-яё0-9@-]|\.[a-zа-яё0-9]))/gi;
export interface Link { href: string; host: string; /** the words around it, or the address itself */ title: string }
/** The address without the sign of punctuation that only ends the sentence: «(see site.com/page).» */
const trimUrl = (x: string) => { const t = x.replace(/[.,!?;:'…]+$/, ''); return t.endsWith(')') && !t.includes('(') ? t.slice(0, -1).replace(/[.,!?;:'…]+$/, '') : t; };
const hrefOf = (t: string) => { try { return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).href; } catch { return ''; } };
/** A text cut into words and addresses, so a chat can make the addresses tappable. */
export function linkParts(text: string): (string | { t: string; href: string })[] {
  const out: (string | { t: string; href: string })[] = [];
  let from = 0;
  for (const x of text.matchAll(LINK_RE)) {
    const at = x.index + x[1].length, t = trimUrl(x[2]), href = hrefOf(t);
    if (!href) continue;
    if (at > from) out.push(text.slice(from, at));
    out.push({ t, href });
    from = at + t.length;
  }
  if (from < text.length || !out.length) out.push(text.slice(from));
  return out;
}
export const firstLink = (text: string) => { const l = linkParts(text).find((x) => typeof x !== 'string'); return l && typeof l !== 'string' ? l.href : ''; };
export function linksOf(m: Msg): Link[] {
  if (m.ref?.t === 'blog' && m.ref.u) {
    const u = new URL(m.ref.u, location.origin);
    return u.origin === location.origin ? [{ href: u.href, host: u.host, title: m.ref.h || m.body }] : [];
  }
  const found = [...m.body.matchAll(LINK_RE)].map((x) => trimUrl(x[2]));
  const words = found.reduce((s, t) => s.replace(t, ' '), m.body).replace(/\s+/g, ' ').replace(/ ([,.!?:;])/g, '$1').replace(/^[\s:,.()-]+|[\s:,.()-]+$/g, '');
  return found.flatMap((t) => {
    try {
      const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
      return [{ href: u.href, host: u.host.replace(/^www\./, ''), title: (found.length === 1 && words) || t.replace(/^https?:\/\/(www\.)?/i, '') }];
    } catch { return []; }
  });
}

// ---------- small pictures for the grid ----------
// The server keeps only a 48-pixel preview, so the photo itself is loaded (it stays on the phone, src/picCache.ts) and made small:
// a hundred full photos on one page would take all the memory of a phone.
const small = new Map<number, string>();
let busy = 0;
const queue: (() => void)[] = [];
export async function smallPic(id: number, alive: () => boolean): Promise<string> {
  const have = small.get(id);
  if (have) return have;
  if (busy >= 4) await new Promise<void>((r) => queue.push(r));
  busy++;
  try {
    if (!alive()) return '';
    const url = await chatFileUrl(id);
    if (!url) return '';
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas'), k = Math.min(1, 320 / Math.min(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const s = picUrl(c, 0.8);
    small.set(id, s);
    return s;
  } catch { return ''; } finally { busy--; queue.shift()?.(); }
}

// ---------- «Показать в чате» ----------
let want: { code: string; id: number } | null = null;
/** The chat on the screen asks: is there a message to go to? Answers once. */
export function takeGoto(code: string | undefined): number {
  if (!want || want.code !== code) return 0;
  const { id } = want;
  want = null;
  return id;
}
async function closeTop(sel: string) {
  if (!document.querySelector(sel)) return;
  history.back();
  for (let i = 0; i < 40 && document.querySelector(sel); i++) await new Promise((r) => setTimeout(r, 25));
}
/** Closes the photo, the list and the profile under them, then goes to the message in its chat. */
export async function showInChat(chat: CircleRef, id: number) {
  await closeTop('.cmv');
  await closeTop('.cm-page');
  await closeTop('body.pp-on .pp');
  want = { code: chat.code, id };
  window.dispatchEvent(new Event('lm-chat-goto'));
  if (want) openCircleChat(chat); // another screen was under the profile: the chat takes it when it opens
}
