// The in-app assistant («Помощник»): the conversation lives only on this device; each question goes to /api/ask,
// which adds the owner's instructions and asks Claude. Owner-only: reading and saving those instructions.
import { isOwner } from './plan';
import { type AiAttach, attachBlocks } from './aiAttach';
import { accessToken } from './auth';
import { _t, LANG } from './i18n';
import type { Settings } from './types';

export interface AiMsg {
  role: 'user' | 'assistant'; content: string; at: number;
  /** asked by voice */ voice?: boolean;
  /** The API content of a tool round: the model's blocks, or the phone's tool results (then hidden). */
  raw?: unknown[]; hidden?: boolean;
  /** What the assistant did in the app, one line each. */
  acts?: string[];
  /** A book the person attached with 📎: its shelf id (the reply shows «Открыть» and «Сделать цель»). */
  book?: string;
  /** Messages the assistant drafted for the person to send (copy / WhatsApp). */
  drafts?: { to: string; text: string }[];
  /** The answer touched «Планы»: show «Открыть Планы». */
  plans?: boolean;
  /** A reminder the assistant set came due: its ping id (shown as the assistant's message, sent to the model as a note). */
  ping?: string;
  /** The «Открыть …» offer under this answer was used or dismissed. */
  off?: boolean;
  /** Photos and documents attached with 📎 to this question. */
  atts?: AiAttach[];
  /** One attachment (chats saved before several were allowed). */
  att?: AiAttach;
  /** News from the team about the person's own message («Обращения»): its id and kind, «read» sent, the reaction. */
  fb?: { id: number; kind: string; read?: boolean; react?: FbReact; text?: string };
}
export type FbReact = 'jazak' | 'like' | 'miss';

const LS = 'lm.ai.chat';
const KEEP = 60;

export function loadChat(): AiMsg[] {
  try { const x = JSON.parse(localStorage.getItem(LS) || '[]'); return Array.isArray(x) ? x : []; } catch { return []; }
}
/** The saved chat keeps only the preview of a photo and the name of a document (localStorage is small). */
export const attsOf = (m: AiMsg): AiAttach[] => m.atts ?? (m.att ? [m.att] : []);
const light = (m: AiMsg): AiMsg => (m.atts?.some((a) => a.data || a.text) ? { ...m, atts: m.atts.map((a) => ({ ...a, data: undefined, text: undefined })) } : m);
export function saveChat(m: AiMsg[]) {
  try { if (m.length) localStorage.setItem(LS, JSON.stringify(m.slice(-KEEP).map(light))); else localStorage.removeItem(LS); } catch { /* private mode */ }
}

const chatSubs = new Set<(m: AiMsg[]) => void>();
/** While the chat is on the screen it keeps its own copy: new lines from outside (the live talk) go through it. */
export function onChat(f: (m: AiMsg[]) => void) { chatSubs.add(f); return () => { chatSubs.delete(f); }; }
export function pushChat(...m: AiMsg[]) { if (chatSubs.size) chatSubs.forEach((f) => f(m)); else saveChat([...loadChat(), ...m]); }

const TOLD = 'lm.ai.told';
/** Was this answer from «Обращения» (a task of src/steps.ts) already told on this phone? Remembers it for the next time. */
export function answerTold(id: number): boolean {
  let told: number[] = [];
  try { const x = JSON.parse(localStorage.getItem(TOLD) || '[]'); if (Array.isArray(x)) told = x; } catch { /* */ }
  if (told.includes(id)) return true;
  try { localStorage.setItem(TOLD, JSON.stringify([...told, id].slice(-80))); } catch { /* */ }
  return false;
}

// ───── Reminders in the chat: when a reminder the assistant set comes due, it appears as her message ─────
const UNREAD = 'lm.ai.unread';
const unreadSubs = new Set<() => void>();
export function getUnread(): number { try { return Number(localStorage.getItem(UNREAD)) || 0; } catch { return 0; } }
export function setUnread(n: number) {
  try { if (n > 0) localStorage.setItem(UNREAD, String(n)); else localStorage.removeItem(UNREAD); } catch { /* */ }
  unreadSubs.forEach((f) => f());
}
export function onUnread(f: () => void) { unreadSubs.add(f); return () => { unreadSubs.delete(f); }; }
const SEEN = 'lm.ai.pinged';
/** Reminders that came due (in the last 2 days) and are not in the chat yet, added in time order; null when none. */
export function addDuePings(msgs: AiMsg[], pings: { id: string; at: number; text: string }[] | undefined, now = Date.now()): AiMsg[] | null {
  let seen: string[] = [];
  try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]'); if (!Array.isArray(seen)) seen = []; } catch { /* */ }
  const due = (pings ?? []).filter((p) => p.at <= now && p.at > now - 864e5 && !seen.includes(p.id) && !msgs.some((m) => m.ping === p.id)).sort((a, b) => a.at - b.at);
  if (!due.length) return null;
  try { localStorage.setItem(SEEN, JSON.stringify([...seen, ...due.map((p) => p.id)].slice(-80))); } catch { /* */ }
  return [...msgs, ...due.map((p): AiMsg => ({ role: 'assistant', content: `⏰ ${_t("Напоминаю")}: ${p.text}`, at: p.at, ping: p.id }))];
}
/** Phone side, while the chat is closed: put due reminders into the saved chat and count them as unread. */
export function deliverPings(pings: { id: string; at: number; text: string }[] | undefined): number {
  const m = addDuePings(loadChat(), pings);
  if (!m) return 0;
  const n = m.filter((x) => x.ping).length - loadChat().filter((x) => x.ping).length;
  saveChat(m);
  setUnread(getUnread() + n);
  return n;
}

// ───── «Память помощника»: a short note about the person, kept on this phone ─────
// Chat messages that leave the window sent with each question (the last ASK_WINDOW) are folded into it by /api/remember.
export const ASK_WINDOW = 40;
const MEM = 'lm.ai.mem';
export interface AiMemory { text: string; upto: number; at?: number }
const memSubs = new Set<() => void>();
export function getMemory(): AiMemory {
  try { const x = JSON.parse(localStorage.getItem(MEM) || 'null'); if (x && typeof x.text === 'string') return { text: x.text, upto: Number(x.upto) || 0, at: x.at }; } catch { /* */ }
  return { text: '', upto: 0 };
}
export function setMemory(m: AiMemory) {
  try { if (m.text || m.upto) localStorage.setItem(MEM, JSON.stringify(m)); else localStorage.removeItem(MEM); } catch { /* private mode */ }
  memSubs.forEach((f) => f());
}
export function onMemory(f: () => void) { memSubs.add(f); return () => { memSubs.delete(f); }; }

/** Plain text of a message for the memory (tool rounds: only what the assistant did). */
const memLine = (m: AiMsg) => (m.hidden ? '' : [...attsOf(m).map((a) => `[${a.kind === 'img' ? 'photo' : `document ${a.name}`}]`), m.content, ...(m.acts ?? []).map((a) => `[${a}]`)].filter(Boolean).join(' ').trim());

let folding = false;
/** Folds `msgs` (older than the window, newer than what is already remembered) into the note. Quiet on failure. */
export async function fold(msgs: AiMsg[], force = false): Promise<void> {
  if (folding) return;
  const mem = getMemory();
  const old = (force ? msgs : msgs.slice(0, Math.max(0, msgs.length - ASK_WINDOW))).filter((m) => m.at > mem.upto && memLine(m));
  if (!old.length || (!force && old.length < 8)) return;
  const t = await accessToken();
  if (!t) return;
  folding = true;
  try {
    const r = await fetch('/api/remember', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({ memory: mem.text, messages: old.map((m) => ({ role: m.role, content: memLine(m) })), lang: LANG }),
    });
    if (!r.ok) return;
    const j = await r.json().catch(() => null);
    if (!j || typeof j.memory !== 'string') return;
    const now = getMemory(); // the person may have edited it meanwhile: then keep theirs, only move the mark
    setMemory({ text: now.text === mem.text ? j.memory : now.text, upto: Math.max(...old.map((m) => m.at)), at: Date.now() });
  } catch { /* try again next time */ } finally { folding = false; }
}

/** Default helper: a sister helps sisters (Марьям), a brother helps brothers (Юсуф). */
export const aiDefaultName = (s: Settings) => (s.me === 'f' ? _t("Марьям") : s.me === 'm' ? _t("Юсуф") : '');
/** The name people see: their own, the default for brother/sister, or simply «Помощник». */
const aiName0 = (s: Settings) => s.aiName?.trim() || aiDefaultName(s) || _t("Помощник");
/** The owner's own assistant is «Хадиджа», the secretary of his team (07.12, his choice). «Марьям Катиба» is now only
 *  the voice of the main circle, a separate member of «Штаб». */
// 07.12.2026 Ильгиз: у супер-админа (isOwner = активный super в lm_team) главная помощница всегда Хадиджа, не Марьям.
export const aiName = (s: Settings) => (isOwner() ? _t("Хадиджа") : aiName0(s));

export type AskResult = { text: string; left?: number | null; calls?: { id: string; name: string; input: Record<string, unknown> }[]; content?: unknown[] } | { error: 'signin' | 'limit' | 'nokey' | 'refused' | 'net' | 'busy' };

/** History for the model: a reminder message becomes a note in front of the person's next message (no two assistant turns in a row). */
function forModel(history: AiMsg[]) {
  const out: { role: string; content: unknown }[] = [];
  let note = '';
  // Only the latest photos go to the model again (each one is about 1 500 tokens); older ones become a note.
  let imgs = 0;
  const seen = new Set<AiAttach>();
  for (let i = history.length - 1; i >= 0; i--) for (const a of attsOf(history[i])) if (a.kind === 'img' && a.data && ++imgs <= 5) seen.add(a);
  for (const m of history) {
    const atts = attsOf(m);
    if (atts.length && m.role === 'user') {
      const list = atts.map((a) => (a.kind === 'img' && !seen.has(a) ? { ...a, data: undefined } : a));
      const blocks = attachBlocks(list, `${note}\n${m.content}`.trim());
      note = '';
      out.push({ role: 'user', content: blocks });
      continue;
    }
    if (m.ping) { note += `[${new Date(m.at).toString().slice(16, 21)} reminder you set came due and was shown in this chat: ${m.content.replace(/^⏰\s*/, '')}] `; continue; }
    if (note && m.role === 'user' && typeof m.content === 'string' && !m.raw) { out.push({ role: 'user', content: `${note}\n${m.content}` }); note = ''; continue; }
    out.push({ role: m.role, content: m.raw ?? m.content });
  }
  return out;
}

export async function ask(history: AiMsg[], s: Settings, ctx = '', sec = '', advise = false, voice = false): Promise<AskResult> {
  const memory = s.aiMemory === false ? '' : getMemory().text;
  const t = await accessToken();
  if (!t) return { error: 'signin' };
  try {
    const r = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
      body: JSON.stringify({
        messages: forModel(history),
        lang: LANG, name: isOwner() ? 'Хадиджа' : s.aiName?.trim() || aiDefaultName(s), me: s.me || '', madhab: s.madhab, you: s.aiYou || '', len: s.aiLen || '', tone: s.aiTone || '', ctx, memory, sec: sec || undefined, advise: advise || undefined, voice: voice || undefined,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) return { error: 'signin' };
    if (r.status === 429) return { error: 'limit' };
    if (r.status === 503 && j.error === 'nokey') return { error: 'nokey' };
    if (!r.ok) return { error: 'busy' };
    if (j.refused || (!j.text && !j.calls?.length)) return { error: 'refused' };
    return { text: j.text || '', left: j.left, calls: j.calls, content: j.content };
  } catch { return { error: 'net' }; }
}

// ───── Owner: what the assistant is taught ─────
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export interface AiConfig { instructions: string; knowledge: string; updated_at?: string }

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) { let m = ''; try { const j = await r.json(); m = j.message || j.hint || ''; } catch { /* */ } throw new Error(`${r.status} ${m}`.trim()); }
  return (await r.json()) as T;
}
export const getAiConfig = () => rpc<AiConfig | null>('lm_ai_config_get', {});
export const setAiConfig = (c: AiConfig) => rpc<AiConfig>('lm_ai_config_set', { p_instructions: c.instructions, p_knowledge: c.knowledge });
