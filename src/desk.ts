// The room of the owner and a person of the team (26.12.2026, макет /mnt/project-files/karina-hq/mockup.png утверждён):
// chat, questions with an answer, tasks; the desk of Никах without names. Base: supabase/karina-hq.sql.
import { accessToken } from './auth';
import { adminCall } from './isAdmin';
import { shrinkPhoto, toB64 } from './chat';
import { cloudRpcProg, type Prog } from './cloud';
import { b64Blob } from './picCache';

export interface DeskRef { k: 'safir' | 'nikah'; id: string; t: string }
/** A voice message, a photo or a document (supabase/desk-files.sql); cap: the words written with it. */
export interface DeskAtt { k: 'voice' | 'photo' | 'file'; name: string; size: number; mime: string; cap?: string; sec?: number; bars?: number[]; thumb?: string; w?: number; h?: number }
/** idea: the message stands in an idea (src/ideas.ts), its file is there too. re: answers this message; rx: smiles, o the owner's, m the person's. */
export interface DeskMsg { idea?: boolean; re?: number | null; rx?: { o?: string; m?: string } | null; att?: DeskAtt | null; id: number; own: boolean; kind: 'msg' | 'ask'; body: string; ref: DeskRef | null; ans: 'yes' | 'no' | 'text' | null; ans_text: string; ans_at: string | null; seen: string | null; ans_seen: string | null; created: string }
export interface DeskTask { id: number; own: boolean; t: string; due: string | null; done: string | null; created: string }
export interface DeskState { member: string; name: string; unread: number; msgs: DeskMsg[]; tasks: DeskTask[] }
export interface DeskAsk { id: number; member: string; name: string; body: string; ref: DeskRef | null; created: string }
export interface DeskInbox { asks: DeskAsk[]; unread: Record<string, number> }

/** One push for a message or an answer. The text is already saved: a failed push loses nothing. */
const ping = (id: number) => push({ act: 'ping', id });
/** The same for a new idea (no msg) or a message in it. */
export const ideaPing = (id: number, msg: number | null = null) => push({ act: 'idea', id, msg });
async function push(b: object) {
  try {
    const t = await accessToken();
    await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'desk', ...b }) });
  } catch { /* */ }
}

/** member: whose room (the owner); null: my own room (a person of the team). */
export const deskGet = (member: string | null) => adminCall<DeskState>('lm_desk_get', { p_member: member });
export async function deskSay(member: string | null, body: string, kind: 'msg' | 'ask' = 'msg', ref: DeskRef | null = null, re: number | null = null): Promise<boolean> {
  const r = await adminCall<{ id?: number; error?: string }>('lm_desk_say', { p_member: member, p_body: body, p_kind: kind, p_ref: ref }).catch(() => null);
  if (!r?.id) return false;
  if (re) await deskRe(r.id, re);
  void ping(r.id);
  return true;
}

// ===== an answer to one message, smiles (supabase/desk-ideas.sql) =====
const deskRe = (id: number, re: number) => adminCall<boolean>('lm_desk_re', { p_id: id, p_re: re }).catch(() => false);
let reOn: Promise<boolean> | null = null;
/** Is supabase/desk-ideas.sql in the base? Without it there are no answers and smiles on messages. */
export function deskReOn(): Promise<boolean> {
  reOn ||= adminCall('lm_desk_re', { p_id: null, p_re: null }).then(() => true, (e) => { if (!/^404/.test(String((e as Error).message))) reOn = null; return false; });
  return reOn;
}
/** The same smile again takes it off. */
export const deskReact = (id: number, e: string, idea = false) => adminCall<boolean>('lm_desk_react', { p_id: id, p_e: e, p_idea: idea }).catch(() => false);

// ===== voice messages, photos, documents =====
export const DESK_MAX = 10 * 1024 * 1024;
const FILE_ERR: Record<string, string> = {
  big: 'Файл больше 10 МБ. Положи его в облако и пришли ссылку.', type: 'Такие файлы нельзя отправлять: программы и страницы опасны.', day: 'На сегодня файлов уже много. Продолжи завтра.',
  many: 'Слишком много сообщений за час. Подожди немного.', empty: 'Файл пустой.', mime: 'Этот формат не подходит.',
};
let filesOn: Promise<boolean> | null = null;
/** Is supabase/desk-files.sql in the base? Without it the page only writes text, as before. */
export function deskFilesOn(): Promise<boolean> {
  filesOn ||= adminCall('lm_desk_file', { p_id: null }).then(() => true, (e) => { if (!/^404/.test(String((e as Error).message))) filesOn = null; return false; });
  return filesOn;
}
/** Where a file goes: the chat of a room, or an idea (top: material of the idea itself). */
export type DeskTo = { member: string | null; ref?: DeskRef | null; re?: number | null } | { idea: number; top?: boolean; re?: number | null };
async function sendAtt(to: DeskTo, att: Omit<DeskAtt, 'size'>, blob: Blob, cap: string, prog: Prog): Promise<string> {
  try {
    const t = await accessToken();
    if (!t) return 'Вход закончился. Открой Штаб заново.';
    const idea = 'idea' in to, file = { p_att: att, p_b64: await toB64(blob), p_body: cap };
    const r = await cloudRpcProg<{ id?: number; error?: string } | null>(idea ? 'lm_idea_file_send' : 'lm_desk_file_send', idea ? { ...file, p_id: to.idea, p_top: Boolean(to.top), p_re: to.re ?? null } : { ...file, p_member: to.member, p_ref: to.ref ?? null }, prog, t);
    if (!r?.id) return FILE_ERR[r?.error ?? ''] ?? 'Не отправилось. Обнови страницу и попробуй ещё раз.';
    urls.set(`${idea ? 'i' : ''}${r.id}`, Promise.resolve(blob));
    if (!idea) { if (to.re) await deskRe(r.id, to.re); void ping(r.id); } else if (!to.top) void ideaPing(to.idea, r.id);
    return '';
  } catch { return 'Не отправилось. Проверь связь и попробуй ещё раз.'; }
}
/** Each returns '' when it went, or what to tell the person. */
export const deskVoice = (to: DeskTo, blob: Blob, sec: number, bars: number[], prog: Prog = {}) =>
  sendAtt(to, { k: 'voice', name: '', mime: blob.type || 'audio/webm', sec: Math.max(1, Math.round(sec)), bars }, blob, '', prog);
export async function deskFile(to: DeskTo, f: File, cap: string, prog: Prog = {}): Promise<string> {
  let blob: Blob = f, att: Omit<DeskAtt, 'size'> = { k: 'file', name: f.name.slice(-120), mime: f.type || 'application/octet-stream' };
  if (/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name)) {
    // a picture this browser cannot open goes as a document
    const p = await shrinkPhoto(f).catch(() => null);
    if (p) { blob = p.blob; att = { k: 'photo', name: f.name.replace(/\.[^.]+$/, '').slice(-110) + (p.blob.type === 'image/webp' ? '.webp' : '.jpg'), mime: p.blob.type, thumb: p.thumb, w: p.w, h: p.h }; }
  }
  if (!blob.size) return FILE_ERR.empty;
  if (blob.size > DESK_MAX) return FILE_ERR.big;
  return sendAtt(to, att, blob, cap, prog);
}
const urls = new Map<string, Promise<Blob | null>>();
export const deskKey = (m: { id: number; idea?: boolean }) => `${m.idea ? 'i' : ''}${m.id}`;
/** The file of a message; kept until the page is closed, never on the disk of the device. */
export function deskBlob(m: { id: number; idea?: boolean }, prog: Prog = {}): Promise<Blob | null> {
  const id = deskKey(m);
  let p = urls.get(id);
  if (!p) {
    p = accessToken().then((t) => (t ? cloudRpcProg<{ mime: string; b64: string } | null>(m.idea ? 'lm_idea_file' : 'lm_desk_file', { p_id: m.id }, prog, t) : null)).then((r) => (r?.b64 ? b64Blob(r.b64, r.mime) : null)).catch(() => null);
    urls.set(id, p);
    void p.then((b) => { if (!b) urls.delete(id); });
  }
  return p;
}

export async function deskAnswer(id: number, ans: 'yes' | 'no' | 'text', text = ''): Promise<boolean> {
  const ok = await adminCall<boolean>('lm_desk_answer', { p_id: id, p_ans: ans, p_text: text }).catch(() => false);
  if (ok) void ping(id);
  return Boolean(ok);
}
export const deskSeen = (member: string | null) => adminCall<boolean>('lm_desk_seen', { p_member: member }).catch(() => false);
export const deskTask = (member: string | null, act: 'add' | 'done' | 'undone' | 'del', x: { id?: number; t?: string; due?: string | null }) =>
  adminCall<{ id?: number; error?: string }>('lm_desk_task', { p_member: member, p_act: act, p_id: x.id ?? null, p_t: x.t ?? '', p_due: x.due || null }).catch(() => null);
export const deskInbox = () => adminCall<DeskInbox>('lm_desk_inbox', {});

/** src/push.ts (ownerPushCheck, ownerPushOn) asks these two of the owner's base; a person of the team has their own. */
export async function deskPushCall(fn: string, a: Record<string, unknown>): Promise<unknown> {
  const r = await adminCall<string>('lm_desk_push', { p_endpoint: a.p_endpoint, p_on: fn === 'lm_admin_hakim_has_sub' ? null : true });
  return fn === 'lm_admin_hakim_has_sub' ? r === 'ok' : r;
}

// ===== Никах =====
export interface NkItem { id: number; src: 'nikah' | 'nikah_rep'; label: string; did: string; propose: string; created: string; g: string | null; age: string | null; country: string | null; t: string; reason: string; note: string; fix: string; pic: string | null }
export interface NkDesk { shown: number; shown_f: number; shown_m: number; new7: number; ok7: number; fix7: number; rep7: number; own: number; items: NkItem[] }
export const nkDesk = () => adminCall<NkDesk>('lm_nk_desk_state', {});
export const nkDecide = (id: number, act: 'ok' | 'fix' | 'warn' | 'restore', note = '') => adminCall<{ ok?: boolean; error?: string }>('lm_nk_desk_decide', { p_id: id, p_act: act, p_note: note });
