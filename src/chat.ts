// Circle chat on the standalone site: text, voice (up to 60 s) and event cards (dua requests, challenges).
// Server: supabase/chat.sql. Until it is run, chatReady() is false and nothing about the chat is shown.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isCloud, meRpc, meRpcProg, serverHas, cloudMe, type Prog, did } from './cloud';
import { currentSubscription } from './push';
import { _t } from './i18n';
import { picBlob, picUrl } from './pic';
import { isVideo } from './chatVideo';
import { mediaDrop, mediaFits, mediaForget, mediaReady, mediaUp, mediaUrl, shrinkOnce } from './media';
import { b64Blob, picDrop, picKeep, picPut } from './picCache';
import { snapGet, snapPut } from './snap';
import { circleHit } from './circleHits';
import { outDone, outFail, outFind, outGo, outGoing, outHas, outId, outOf, outSettle, type OutMsg } from './outbox';
import { useTypingHere } from './typing';
import { grew, msgSound } from './sounds';
import { dmOf } from './dm';

export type MsgKind = 'text' | 'voice' | 'event' | 'photo' | 'file' | 'ai';
export interface MsgFile { name: string; size: number; mime: string; thumb?: string; w?: number; h?: number; ok: boolean }
export const FILE_MAX = 5 * 1024 * 1024;
/** r: reply to a message; t: an event card (dua, ch) or a reply tied to someone's dua request (t 'dua', to). */
/** tr: the message belongs to an umrah trip's own chat (the host's id); the Circle chat hides it. */
/** On an assistant answer (kind 'ai'): n its name, at/all/rt the reminder it set (when, for everyone, text), pr the prayer. */
export interface MsgRef { r?: number; /** 1 = the sender took the preview of the link away (LinkPrev.tsx) */ np?: number; /** people without a nick called by name (src/mentions.ts): the beginnings of their ids */ mn?: string[]; /** a lesson and its recording: the id of the lesson */ l?: string; t?: 'lesson' | 'lrec' | 'dua' | 'ch' | 'pr' | 'poll' | 'in' | 'ask' | 'st' | 'bz' | 'post' | 'loc' | 'blog' | 'upost' | 'story' | 'call' | 'room' | 'sira' | 'game' | 'join' | /** a service (src/svcCard.ts) */ 'svc'; /** 'join': someone came into the circle (k: how, g: brother or sister, to: who invited), circle-invite.sql */ g?: string; /** 'join' with k 'own': the name of the new owner (circle-leave.sql) */ tn?: string; /** a voice call or a conversation in the circle: its length in seconds (k: how the call ended, o: who was inside) */ s?: number; /** 1 = a video call */ v?: number; d?: string; to?: string; k?: string; tr?: string; um?: string; p?: string; o?: string[]; n?: string; at?: string; all?: boolean; rt?: string; pr?: string; bz?: number; tl?: string; tt?: string; la?: number; lo?: number; a?: string; m?: string; mk?: number; lv?: string; u?: string; h?: string }
/** What the circle assistant needs from the phone besides the message. */
export interface AiAskExtra { name: string; me?: string; lang?: string; place: Record<string, unknown>; circle: string }
/** Calls to the assistant in a message: «@Марьям», «@Помощник», or the name the person gave it. */
export function callsAi(body: string, name: string) {
  const names = ['марьям', 'maryam', 'юсуф', 'yusuf', 'помощник', 'assistant', name.trim().toLowerCase()].filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(^|\\s)@(${names.join('|')})(?=$|[\\s,.!?:])`, 'i').test(body);
}
export interface Msg {
  id: number; uid: string; kind: MsgKind; body: string; ref: MsgRef | null;
  sec: number | null; bars: number[] | null; reacts: Record<string, string>;
  deleted: boolean; at: string; voice: boolean; file?: MsgFile | null; pending?: boolean; failed?: boolean;
  /** How many times it was passed on in a row (chat-forward.sql). */
  fwd?: number;
  /** When its author corrected it (chat-edit.sql). */
  ed?: string | null;
}
export interface ListRes { msgs: Msg[]; seen: number; voice: boolean; owner: string }

let readyP: Promise<boolean> | null = null;
export function chatReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.chat.ok') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_chat_list', { p_uid: null, p_token: null, p_code: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.chat.ok', '1'); } catch { /* */ }
    return ok;
  });
  return readyP;
}

/** Read ticks need supabase/chat-reads.sql; until it is run, my messages show one tick as before. */
let readsP: Promise<boolean> | null = null;
let trP: Promise<boolean> | null = null;
/** Whether chat-transcribe.sql is run: until then «Расшифровать» is not shown. */
export function trReady(): Promise<boolean> {
  try { if (sessionStorage.getItem('lm.chattr') === '1') return Promise.resolve(true); } catch { /* */ }
  trP ??= serverHas('lm_chat_tr_save', { p_secret: null, p_id: 0, p_text: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.chattr', '1'); } catch { /* */ }
    return ok;
  });
  return trP;
}

/** Long voice messages and pins need supabase/chat-long-voice-pins.sql. */
let pinsP: Promise<boolean> | null = null;
function pinsReady(): Promise<boolean> {
  try { if (sessionStorage.getItem('lm.pins.ok') === '1') return Promise.resolve(true); } catch { /* */ }
  pinsP ??= serverHas('lm_chat_pins', { p_uid: null, p_token: null, p_code: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.pins.ok', '1'); } catch { /* */ }
    return ok;
  });
  return pinsP;
}
interface PinsRes { can: boolean; pins: Msg[] }

/** Correcting one's own message needs supabase/chat-edit.sql. */
let editP: Promise<boolean> | null = null;
function editReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.edit.ok') === '1') return Promise.resolve(true); } catch { /* */ }
  editP ??= serverHas('lm_chat_edit', { p_uid: null, p_token: null, p_id: 0, p_body: '' }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.edit.ok', '1'); } catch { /* */ }
    return ok;
  });
  return editP;
}
/** My own words of the last 24 hours: a text, or the words under a photo, a video or a file. The same rule stands in the database. */
export function canEdit(m: Msg, me: string): boolean {
  return m.uid === me && !m.deleted && !m.pending && !m.failed && !m.fwd && (m.kind === 'text' || m.kind === 'photo' || m.kind === 'file')
    && (!m.ref?.t || m.ref.t === 'dua' || m.ref.t === 'st') && Date.now() - Date.parse(m.at) < 24 * 3600e3;
}

export function readsReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.reads.ok') === '1') return Promise.resolve(true); } catch { /* */ }
  readsP ??= serverHas('lm_chat_reads', { p_uid: null, p_token: null, p_code: null }).then((ok) => {
    if (ok) try { sessionStorage.setItem('lm.reads.ok', '1'); } catch { /* */ }
    return ok;
  });
  return readsP;
}
/** How far my message got: 'sent' nobody has read it yet, 'some' read by some, 'all' read by everyone it was sent to. */
export type ReadState = 'sent' | 'some' | 'all';
export function readStateOf(rd: number, tot: number): ReadState { return rd <= 0 ? 'sent' : rd >= tot ? 'all' : 'some'; }

let linked = false;
/** Ties this phone's push subscription to me, so the server can announce new messages. */
export async function linkPush(again = false) {
  if (linked && !again) return;
  try {
    const sub = await currentSubscription();
    if (!sub) return; // turned on later in this visit: try again then
    linked = true;
    await meRpc('lm_push_link', { p_endpoint: sub.endpoint });
  } catch { /* no push or older server */ }
}

const merge = (a: Msg[], b: Msg[]) => {
  const m = new Map<number, Msg>();
  for (const x of a) m.set(x.id, x);
  for (const x of b) m.set(x.id, x);
  return [...m.values()].sort((x, y) => x.id - y.id);
};

export interface ChatApi {
  code: string | undefined;
  ready: boolean;
  /** The server has answered: before that `msgs` is this phone's copy. */
  loaded: boolean;
  /** Photos and documents: true once supabase/chat-files.sql is on the server. */
  filesOn: boolean;
  msgs: Msg[];
  /** Last message id I had seen when the chat was opened (for the «new» line). */
  seenAtOpen: number | null;
  /** For my message: how far it got, and who has read it (null until chat-reads.sql is run). */
  readOf: (m: Msg) => { state: ReadState; by: string[]; tot: number } | null;
  /** Last message id marked as seen for this circle. */
  seen: number;
  unread: number;
  voiceOn: boolean;
  owner: string;
  more: boolean;
  error: string;
  send: (body: string, ref?: MsgRef | null, kind?: 'text' | 'event') => Promise<boolean>;
  sendVoice: (blob: Blob, sec: number, bars: number[], ref?: MsgRef | null, prog?: Prog) => Promise<string>;
  react: (id: number, e: string) => void;
  retry: (m: Msg) => void;
  /** Throws away a message that did not go. */
  drop: (m: Msg) => void;
  /** «Изменить» may be shown (chat-edit.sql is run). */
  editOn: boolean;
  /** New words for my message: '' when saved, else why not (gone, late, slow, open_links, open_wait, dm_…, net). */
  edit: (id: number, body: string, mn?: string[]) => Promise<string>;
  remove: (id: number) => Promise<boolean>;
  report: (id: number, reason: string) => Promise<boolean>;
  older: () => Promise<void>;
  setVoice: (on: boolean) => Promise<boolean>;
  /** The sound of a voice message; null when it is gone. */
  voiceBlob: (id: number) => Promise<Blob | null>;
  /** Id of the last voice message I sent from this phone (0 = none yet). */
  lastVoiceId: () => number;
  /** Photo, video or document: '' when sent, else an error code (big, long, novideo, type, day, error). `prep`: how far a video is made smaller. */
  sendFile: (f: File, caption: string, ref?: MsgRef | null, prog?: Prog & { prep?: (x: number) => void }, ready?: (b: Blob, thumb?: string) => void) => Promise<string>;
  fileUrl: (id: number, down?: (f: number) => void, expect?: number) => Promise<string>;
  /** «Расшифровать»: the text of a voice message ('…' = no words made out), or an error code (limit, nosql, busy, net). */
  transcribe: (id: number) => Promise<{ text?: string; err?: string }>;
  /** Longest voice message the server takes, seconds. */
  voiceMax: number;
  /** Pinned messages, the newest pin first; `canPin`: I may pin and unpin here. */
  pins: Msg[];
  canPin: boolean;
  pin: (id: number, on: boolean) => Promise<boolean>;
  /** Loads older messages until this one is in the list. */
  reach: (id: number) => Promise<boolean>;
  /** The assistant in this circle: on/off, who may ask it to remind everyone, and its live reminders (msg id → on for me; missing = cancelled or past). */
  ai: { ready: boolean; on: boolean; all: 'owner' | 'all'; mine: Record<number, boolean> };
  askAi: (body: string, extra: AiAskExtra) => Promise<{ dua?: string; err?: string }>;
  aiPing: (msgId: number, act: 'me' | 'notme' | 'cancel') => Promise<boolean>;
  setAi: (on: boolean, all: 'owner' | 'all') => Promise<boolean>;
}

/** No answer from the server, not a refusal: the message may be there all the same. */
const unsure = (e: unknown) => !/^rpc \w+ [45]\d\d/.test(String((e as Error)?.message)) && (e as Error)?.name !== 'AbortError';
/** A chat is asked every few seconds: a request that got stuck (lift, metro, from Wi-Fi to mobile) must not hold the next ones. */
const STUCK = 10_000;
const listNow = (code: string, after = 0, before = 0) => meRpc<ListRes | null>('lm_chat_list', { p_code: code, p_after: after, p_before: before }, STUCK);
/** Voice messages and files whose answer got lost, with the last message known then: asked about before they go again. */
const lost = new WeakMap<Blob, number>();

const voiceCache = new Map<number, Blob>();
/** The photo, video or document of a message, from this phone when it was opened before. '' when it is gone. */
export async function chatFileUrl(id: number, down?: (f: number) => void, expect?: number): Promise<string> {
  const c = fileCache.get(id);
  if (c) return c;
  let path = '';
  const b = await picKeep('chat', id, async () => {
    const r = await meRpcProg<{ mime: string; b64?: string; path?: string } | null>('lm_chat_file', { p_id: id }, { down, expect });
    path = r?.path ?? '';
    return r?.b64 ? b64Blob(r.b64, r.mime) : null;
  });
  if (path) return mediaUrl(path); // a video in the file storage plays while it loads
  if (!b) return '';
  const url = URL.createObjectURL(b);
  fileCache.set(id, url);
  return url;
}
/** The last messages of a chat as this phone saw them. */
export interface ChatCopy { msgs: Msg[]; voice: boolean; owner: string; more: boolean }

/** One circle's chat. Polls every 3 s while open, every 20 s otherwise (dua replies and the badge). */
/** The chat whose messages are on the screen now: the live voice says «открыла» only after it is there (src/live.ts). */
export const shown = { code: '' };

export function useChat(code: string | undefined, open: boolean): ChatApi {
  const [ready, setReady] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [outs, setOuts] = useState<OutMsg[]>([]);
  const wideMsgs = useMemo(() => (outs.length ? [...msgs, ...outs] : msgs), [msgs, outs]);
  const [seen, setSeen] = useState(0);
  const [seenAtOpen, setSeenAtOpen] = useState<number | null>(null);
  const lastVoice = useRef(0);
  const wantSeen = useRef(false);
  // others' read marks: uid → [last message read, joined at (ms)]
  const [reads, setReads] = useState<Record<string, [number, number]> | null>(null);
  const readsOn = useRef(false);
  useEffect(() => { readsReady().then((ok) => { readsOn.current = ok; }); }, []);
  const [voiceOn, setVoiceOn] = useState(true);
  const [owner, setOwner] = useState('');
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const last = useRef(0);
  /** The server has answered for this chat. Before that the last messages this phone saw are shown (src/snap.ts), nothing counts as read. */
  const [loaded, setLoaded] = useState(false);
  const live = useRef(false);
  /** The newest message of the server on this phone, also from the copy. */
  const known = useRef(0);
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ code: string; got?: Msg }>).detail;
      if (d.code !== code) return;
      setOuts(outOf(code));
      if (d.got) { const g = d.got; known.current = Math.max(known.current, g.id); setMsgs((m) => merge(m, [g])); }
    };
    window.addEventListener('lm-chat-out', f);
    return () => window.removeEventListener('lm-chat-out', f);
  }, [code]);
  useLayoutEffect(() => {
    live.current = false; setLoaded(false);
    const c = code ? snapGet<ChatCopy>(`chat.${code}`) : null;
    setMsgs(c?.msgs ?? []);
    setOuts(outOf(code));
    last.current = 0; known.current = c?.msgs[c.msgs.length - 1]?.id ?? 0;
    if (c) { setVoiceOn(c.voice); setOwner(c.owner); setMore(c.more); }
  }, [code]);
  const me = cloudMe()?.uid ?? '';
  useEffect(() => { if (!open || !code) return; shown.code = code; return () => { if (shown.code === code) shown.code = ''; }; }, [open, code]);

  const [filesOn, setFilesOn] = useState(false);
  const [editOn, setEditOn] = useState(false);
  useEffect(() => { if (ready) editReady().then(setEditOn); }, [ready]);
  const [ai, setAiState] = useState<ChatApi['ai']>({ ready: false, on: true, all: 'owner', mine: {} });
  const lastSent = useRef(0);
  const [pinsOn, setPinsOn] = useState(false);
  const [pinned, setPinned] = useState<PinsRes & { code?: string }>({ can: false, pins: [] });
  useEffect(() => { if (ready) pinsReady().then(setPinsOn); }, [ready]);
  const loadPins = useCallback(async () => {
    if (!code || !pinsOn) return;
    const r = await meRpc<PinsRes | null>('lm_chat_pins', { p_code: code }).catch(() => null);
    if (r) setPinned({ ...r, code });
  }, [code, pinsOn]);
  useEffect(() => { if (open) void loadPins(); }, [open, loadPins]);
  const loadAi = useCallback(async () => {
    if (!code) return;
    try {
      const [g, mine] = await Promise.all([
        meRpc<{ on: boolean; all: 'owner' | 'all' } | null>('lm_chat_ai_get', { p_code: code }),
        meRpc<{ msg: number; on: boolean }[] | null>('lm_chat_ai_mine', { p_code: code }),
      ]);
      if (!g) return;
      setAiState({ ready: true, on: g.on !== false, all: g.all === 'all' ? 'all' : 'owner', mine: Object.fromEntries((mine ?? []).map((x) => [x.msg, x.on])) });
    } catch { /* circle-ai.sql not run yet */ }
  }, [code]);
  useEffect(() => { chatReady().then(setReady); }, []);
  useEffect(() => { if (ready) serverHas('lm_chat_file', { p_uid: null, p_token: null, p_id: 0 }).then(setFilesOn); }, [ready]);

  const cutOff = useRef(false);
  /** One request that did not come through is nothing yet: the phone woke up, or went from Wi-Fi to mobile. It is asked again
   *  in a second, and only the second failure in a row is «no connection» (01.01.2027: 8 of 150 chats, the server had refused none). */
  const misses = useRef(0);
  const hiddenAt = useRef(0);
  useEffect(() => {
    const f = () => { if (document.visibilityState !== 'visible') hiddenAt.current = Date.now(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  useEffect(() => { misses.current = 0; }, [code]);
  useEffect(() => { if (open && code && ready) circleHit('open'); }, [open, code, ready]);
  const pull = useCallback(async (full = false) => {
    if (!code) return;
    const from = Date.now();
    try {
      const r = await listNow(code, full ? 0 : last.current);
      cutOff.current = false; misses.current = 0;
      if (!r) return;
      if (open && readsOn.current) meRpc<Record<string, [number, number]> | null>('lm_chat_reads', { p_code: code }).then((x) => { if (x) setReads(x); }).catch(() => {});
      setVoiceOn(r.voice !== false); setOwner(r.owner || ''); setSeen((s) => Math.max(s, r.seen || 0)); setError((e) => (DM_ERRS().includes(e) ? e : ''));
      if (wantSeen.current) { wantSeen.current = false; setSeenAtOpen(r.seen || 0); }
      if (full) { setMore(r.msgs.length >= 60); if (open) { loadAi(); void loadPins(); } }
      const was = live.current;
      if (full) { live.current = true; setLoaded(true); }
      if (full || r.msgs.length) {
        setMsgs((old) => {
          // after a full load drop what is gone (deleted by the owner, people who left)
          const minNew = r.msgs[0]?.id ?? Infinity;
          // the first answer replaces the copy: messages in between may be missing there, or deleted since
          const next = full ? merge(old.filter((m) => m.pending || (was && m.id < minNew)), r.msgs) : merge(old, r.msgs);
          last.current = next.filter((m) => !m.pending).reduce((a, m) => Math.max(a, m.id), 0);
          return next;
        });
        if (open && was && !dmOf(code)?.muted && r.msgs.some((m) => m.id > known.current && m.uid !== me && !m.deleted && m.kind !== 'event')) msgSound();
        known.current = r.msgs.reduce((a, m) => Math.max(a, m.id), known.current);
        outSettle(code, r.msgs);
      }
    } catch {
      if (document.visibilityState !== 'visible' || hiddenAt.current >= from) { misses.current ||= 1; return; } // the phone slept meanwhile
      const off = navigator.onLine === false;
      misses.current += off || Date.now() - from >= STUCK ? 2 : 1; // ten seconds without an answer is long enough
      if (misses.current < 2) return;
      setError(_t("Нет связи, сообщения обновятся сами"));
      if (open && !off && !cutOff.current) { cutOff.current = true; circleHit('lost'); } // once for each time; a phone without internet is not our loss
    }
  }, [code, open, me, loadAi, loadPins]);

  // full reload now and then picks up reactions and deletions on older messages
  useEffect(() => {
    if (!ready || !code) return;
    let n = 0, t: number | undefined, alive = true;
    const tick = async () => {
      if (!alive) return;
      if (document.visibilityState === 'visible') await pull(n % 3 === 0 || misses.current > 0);
      n++;
      t = window.setTimeout(tick, misses.current === 1 ? 1000 : open ? 3000 : 20000);
    };
    tick();
    const vis = () => { if (document.visibilityState === 'visible') pull(true); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', vis); // the connection is back: at once
    return () => { alive = false; clearTimeout(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', vis); };
  }, [ready, code, open, pull]);

  // somebody has just sent a message (typing.ts): it is here at once, without waiting for the next tick
  useTypingHere(ready && open);
  useEffect(() => {
    if (!open) return;
    const f = (e: Event) => { if ((e as CustomEvent<string>).detail === code && document.visibilityState === 'visible') void pull(); };
    window.addEventListener('lm-chat-sent', f);
    return () => window.removeEventListener('lm-chat-sent', f);
  }, [open, code, pull]);
  useEffect(() => { if (ready && open) linkPush(); }, [ready, open]);
  // the «new messages» line: what I had read before opening; if nothing was loaded yet, take it from the first answer
  useEffect(() => { if (open) { setSeenAtOpen(seen || null); wantSeen.current = !seen; } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // mark as read while the chat is open
  const top = msgs.filter((m) => !m.pending).reduce((a, m) => Math.max(a, m.id), 0);
  useEffect(() => {
    if (!open || !code || !loaded || !top || top <= seen) return;
    setSeen(top);
    meRpc('lm_chat_seen', { p_code: code, p_id: top }).catch(() => {});
    window.dispatchEvent(new Event('lm-chat-seen'));
  }, [open, code, top, seen, loaded]);
  // the copy for the next time
  useEffect(() => { if (loaded && code) snapPut(`chat.${code}`, { msgs: msgs.filter((m) => !m.pending).slice(-60), voice: voiceOn, owner, more: more || msgs.length > 60 } satisfies ChatCopy); }, [loaded, code, msgs, voiceOn, owner, more]);

  const unread = !loaded ? 0 : msgs.filter((m) => m.id > seen && m.uid !== me && !m.deleted && !m.pending).length;
  const readOf = useCallback((m: Msg) => {
    if (!reads || m.pending || m.id <= 0) return null;
    const at = Date.parse(m.at);
    const to = Object.entries(reads).filter(([, [, j]]) => !j || j <= at + 1000);
    const by = to.filter(([, [l]]) => l >= m.id).map(([u]) => u);
    return { state: readStateOf(by.length, to.length), by, tot: to.length };
  }, [reads]);

  /** What the server got from me after `after`, if anything fits. Throws when there is no connection. */
  const arrived = async (after: number, fits: (m: Msg) => boolean) => {
    if (!code) return undefined;
    const r = await listNow(code, after);
    return r?.msgs.find((m) => m.uid === me && !m.deleted && fits(m));
  };
  /** A voice message or a file: when no answer came, looks whether it is there; if that is not known either, asks before the next try. */
  const once = async (key: Blob, fits: (m: Msg) => boolean, go: () => Promise<Msg & { error?: string }>): Promise<Msg & { error?: string }> => {
    const after = lost.get(key) ?? known.current;
    let r: (Msg & { error?: string }) | undefined;
    if (lost.has(key)) r = await arrived(after, fits);
    r ??= await go().catch(async (e) => {
      const cut = (e as Error)?.name === 'AbortError';
      if (cut || unsure(e)) lost.set(key, after);
      const f = !cut && unsure(e) ? await arrived(after, fits).catch(() => undefined) : undefined;
      if (f) return f;
      throw e;
    });
    if (!r.error) { lost.delete(key); known.current = Math.max(known.current, r.id); }
    return r;
  };
  const deliver = async (o: OutMsg, again: boolean) => {
    if (!code) return false;
    outGo(code, { ...o, failed: false });
    const got = (r: Msg) => { did(); known.current = Math.max(known.current, r.id); outDone(code, o.id, r); last.current = Math.max(last.current, live.current ? r.id : 0); lastSent.current = r.id; setError((e) => (DM_ERRS().includes(e) ? '' : e)); return true; };
    const find = async () => { const r = await listNow(code, o.after); return r ? outFind(o, r.msgs) : undefined; };
    try {
      if (again) { const f = await find(); if (f) return got(f); }
      const r = await meRpc<Msg & { error?: string }>('lm_chat_send', { p_code: code, p_body: o.body, p_ref: o.ref, p_kind: o.kind }).catch(async (e) => {
        if (!unsure(e)) throw e;
        const f = await find().catch(() => undefined);
        if (f) return f as Msg & { error?: string };
        throw e;
      });
      if (r?.error) throw new Error(`rpc lm_chat_send 400 ${r.error}`);
      return got(r);
    } catch (e) {
      if (!outHas(code, o.id)) return true; // the chat has already shown it
      outFail(code, o.id, unsure(e));
      const em = String((e as Error).message);
      setError(/ slow$/.test(em) ? _t("Слишком часто. Подожди минуту") : dmErr(em) || _t("Не отправилось. Нажми на сообщение, чтобы повторить"));
      return false;
    }
  };
  const send = async (body: string, ref: MsgRef | null = null, kind: 'text' | 'event' = 'text') => {
    const b = body.trim().slice(0, 2000).trim();
    if (!b || !code) return false;
    return deliver({ id: outId(), uid: me, kind, body: b, ref, sec: null, bars: null, reacts: {}, deleted: false, at: new Date().toISOString(), voice: false, pending: true, after: known.current, ...(live.current ? {} : { loose: true }) }, false);
  };
  const retry = (m: Msg) => { const o = outOf(code).find((x) => x.id === m.id); if (o && !outGoing(o.id)) void deliver(o, true); };
  const drop = (m: Msg) => { if (code && !outGoing(m.id)) outDone(code, m.id); };

  const sendVoice = async (blob: Blob, sec: number, bars: number[], ref: MsgRef | null = null, prog: Prog = {}) => {
    if (!code) return 'error';
    const b64 = await new Promise<string>((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = () => rej(fr.error);
      fr.readAsDataURL(blob);
    });
    try {
      const r = await once(blob, (m) => m.kind === 'voice' && m.sec === Math.max(1, Math.round(sec)), () => meRpcProg<Msg & { error?: string }>('lm_chat_voice_send', { p_code: code, p_mime: blob.type || 'audio/webm', p_b64: b64, p_sec: Math.round(sec), p_bars: bars, p_ref: ref }, { up: prog.up, signal: prog.signal }));
      if (r?.error) return r.error;
      voiceCache.set(r.id, blob);
      picPut('voice', r.id, blob);
      lastVoice.current = r.id;
      setMsgs((m) => merge(m, [r]));
      last.current = Math.max(last.current, r.id);
      return '';
    } catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancel'; const d = dmCode(String((e as Error)?.message)); if (d) setError(dmErr(d)); return d || 'error'; }
  };

  const react = (id: number, e: string) => {
    setMsgs((m) => m.map((x) => {
      if (x.id !== id) return x;
      const r = { ...x.reacts };
      if (r[me] === e) delete r[me]; else r[me] = e;
      return { ...x, reacts: r };
    }));
    meRpc<Msg | null>('lm_chat_react', { p_id: id, p_emoji: e }).then((r) => { if (r) setMsgs((m) => merge(m, [r])); }).catch(() => {});
  };

  const edit = async (id: number, body: string, mn?: string[]) => {
    try {
      const r = await meRpc<(Msg & { error?: string }) | null>('lm_chat_edit', { p_id: id, p_body: body, p_mn: mn ?? null });
      if (!r || r.error) return r?.error || 'net';
      setMsgs((m) => merge(m, [r]));
      setPinned((p) => ({ ...p, pins: p.pins.map((x) => (x.id === id ? { ...x, ...r } : x)) }));
      return '';
    } catch (e) { const t = String((e as Error)?.message); return dmCode(t) || /open_(wait|links|text)/.exec(t)?.[0] || 'net'; }
  };
  const remove = async (id: number) => {
    const ok = await meRpc<boolean>('lm_chat_delete', { p_id: id }).catch(() => false);
    if (ok) setMsgs((m) => m.map((x) => (x.id === id ? { ...x, deleted: true, body: '', reacts: {}, voice: false, file: null } : x)));
    return ok;
  };
  const report = (id: number, reason: string) => meRpc<boolean>('lm_chat_report', { p_id: id, p_reason: reason }).catch(() => false);

  // a deleted message takes its photo or voice off this phone too
  useEffect(() => {
    const gone = msgs.filter((m) => m.deleted && !dropped.has(m.id)).map((m) => m.id);
    gone.forEach((id) => { dropped.add(id); fileCache.delete(id); voiceCache.delete(id); });
    picDrop('chat', gone);
    picDrop('voice', gone);
  }, [msgs]);

  const older = async () => {
    if (!code || !loaded || !msgs.length) return;
    const first = msgs.find((m) => !m.pending)?.id ?? 0;
    const r = await meRpc<ListRes | null>('lm_chat_list', { p_code: code, p_after: 0, p_before: first }).catch(() => null);
    if (!r) return;
    setMore(r.msgs.length >= 60);
    setMsgs((m) => merge(r.msgs, m));
  };

  const reach = async (id: number) => {
    let list = msgs.filter((m) => !m.pending);
    for (let i = 0; i < 30 && !list.some((m) => m.id === id); i++) {
      const first = list[0]?.id ?? 0;
      if (!code || !first || first < id) return false;
      const r = await meRpc<ListRes | null>('lm_chat_list', { p_code: code, p_after: 1, p_before: first }).catch(() => null); // p_after: 200 at a time instead of 60
      if (!r?.msgs.length) return false;
      list = r.msgs;
      setMore(r.msgs.length >= 200);
      setMsgs((m) => merge(r.msgs, m));
    }
    return list.some((m) => m.id === id);
  };
  const pin = async (id: number, on: boolean) => {
    const r = await meRpc<PinsRes | null>('lm_chat_pin', { p_id: id, p_on: on }).catch(() => null);
    if (r) setPinned({ ...r, code });
    return Boolean(r);
  };

  const setVoice = async (on: boolean) => {
    const ok = await meRpc<boolean>('lm_chat_settings', { p_code: code, p_voice: on }).catch(() => false);
    if (ok) setVoiceOn(on);
    return ok;
  };

  const voiceBlob = async (id: number) => {
    const c = voiceCache.get(id);
    if (c) return c;
    const blob = await picKeep('voice', id, async () => {
      const r = await meRpc<{ mime: string; b64: string } | null>('lm_chat_voice', { p_id: id });
      return r?.b64 ? b64Blob(r.b64, r.mime) : null;
    });
    if (!blob) return null;
    voiceCache.set(id, blob);
    return blob;
  };

  const sendFile = async (f: File, caption: string, ref: MsgRef | null = null, prog: Prog & { prep?: (x: number) => void } = {}, ready?: (b: Blob, thumb?: string) => void) => {
    if (!code) return 'error';
    try {
      let photo = /^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name);
      let blob: Blob = f, meta: Record<string, unknown> = { name: f.name.slice(0, 120), mime: f.type || 'application/octet-stream' };
      if (photo) {
        const p = await shrinkPhoto(f).catch(() => null);
        if (p) { blob = p.blob; meta = { name: f.name.replace(/\.[^.]+$/, '') + (p.blob.type === 'image/webp' ? '.webp' : '.jpg'), mime: p.blob.type, thumb: p.thumb, w: p.w, h: p.h }; }
        else photo = false; // a picture this browser cannot open goes as a document
      }
      const film = !photo && isVideo(f);
      if (film) {
        const v = await shrinkOnce(f, FILE_MAX, prog.prep, prog.signal);
        if (v === 'cancel' || v === 'long') return v;
        if (v === 'novideo') { if (f.size > FILE_MAX) return v; } // small enough: goes as it is, as a document
        else { blob = v.blob; meta = { name: v.name.slice(-120), mime: v.blob.type, thumb: v.thumb, w: v.w, h: v.h }; }
      }
      if (blob.size > FILE_MAX) return 'big';
      ready?.(blob, meta.thumb as string | undefined);
      const words = { p_code: code, p_meta: meta, p_body: caption.trim().slice(0, 1000), p_ref: ref };
      const fits = (m: Msg) => (m.kind === 'photo' || m.kind === 'file') && m.file?.name === meta.name;
      let r: Msg & { error?: string };
      if (film && mediaFits(blob) && (await mediaReady())) {
        const stop = () => mediaDrop(blob);
        if (prog.signal?.aborted) { stop(); return 'cancel'; }
        prog.signal?.addEventListener('abort', stop, { once: true });
        const u = await mediaUp(blob, prog.up).finally(() => prog.signal?.removeEventListener('abort', stop));
        if (u.r !== 'ok') return u.r === 'often' ? 'day' : u.r === 'size' ? 'big' : u.r === 'cancel' ? 'cancel' : 'error';
        r = await once(f, fits, () => meRpc<Msg & { error?: string }>('lm_chat_video', { ...words, p_path: u.path }));
        if (!r?.error || r.error === 'file') mediaForget(blob);
      } else { const b64 = await toB64(blob); r = await once(f, fits, () => meRpcProg<Msg & { error?: string }>('lm_chat_file_send', { ...words, p_kind: photo ? 'photo' : 'file', p_b64: b64 }, { up: prog.up, signal: prog.signal })); }
      if (r?.error) return r.error;
      fileCache.set(r.id, URL.createObjectURL(blob));
      if (photo || film) picPut('chat', r.id, blob);
      setMsgs((m) => merge(m, [r]));
      last.current = Math.max(last.current, r.id);
      return '';
    } catch (e) { if ((e as Error)?.name === 'AbortError') return 'cancel'; const d = dmCode(String((e as Error)?.message)); if (d) setError(dmErr(d)); return d || 'error'; }
  };

  const transcribe = async (id: number) => {
    const me = cloudMe();
    if (!me) return { err: 'auth' };
    try {
      const r = await fetch('/api/transcribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: me.uid, token: me.token, id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { err: j.error || 'net' };
      const text = String(j.text ?? '');
      setMsgs((m) => (j.msg?.id ? merge(m, [j.msg]) : m.map((x) => (x.id === id ? { ...x, body: text } : x))));
      return { text };
    } catch { return { err: 'net' }; }
  };

  const askAi = async (body: string, extra: AiAskExtra) => {
    const id = cloudMe();
    if (!code || !id) return { err: 'auth' };
    try {
      const r = await fetch('/api/circle-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: id.uid, token: id.token, code, msg_id: lastSent.current, text: body, ...extra }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { err: j.error || 'net' };
      if (j.off) return { err: 'off' };
      if (j.msg?.id) { setMsgs((m) => merge(m, [j.msg])); last.current = Math.max(last.current, j.msg.id); if (j.msg.ref?.at) setAiState((a) => ({ ...a, mine: { ...a.mine, [j.msg.id]: true } })); }
      return { dua: j.dua || '' };
    } catch { return { err: 'net' }; }
  };
  const aiPing = async (msgId: number, act: 'me' | 'notme' | 'cancel') => {
    const r = await meRpc<{ ok?: boolean; error?: string }>('lm_chat_ai_ping', { p_msg: msgId, p_act: act }).catch(() => null);
    if (!r?.ok) return false;
    if (act !== 'cancel') setAiState((a) => ({ ...a, mine: { ...a.mine, [msgId]: act === 'me' } }));
    if (act === 'cancel') setAiState((a) => { const mine = { ...a.mine }; delete mine[msgId]; return { ...a, mine }; });
    return true;
  };
  const setAi = async (on: boolean, all: 'owner' | 'all') => {
    const ok = await meRpc<boolean>('lm_chat_ai_set', { p_code: code, p_on: on, p_all: all }).catch(() => false);
    if (ok) setAiState((a) => ({ ...a, on, all }));
    return ok;
  };

  const mineP = pinned.code === code;
  return { loaded, voiceMax: pinsOn ? 1200 : 60, pins: mineP ? pinned.pins : [], canPin: pinsOn && mineP && pinned.can, pin, reach, code, ai, askAi, aiPing, setAi, ready, filesOn, msgs: wideMsgs, seenAtOpen, readOf, seen, unread, voiceOn, owner, more, error, send, sendVoice, react, retry, drop, editOn, edit, remove, report, older, setVoice, voiceBlob, lastVoiceId: () => lastVoice.current, sendFile, fileUrl: chatFileUrl, transcribe };
}

/** Unread messages in each of my circles, for the bottom bar and the circle chips. Every 30 s while visible. */
let lastUnread: Record<string, number> = {};
/** The counts have come from the server at least once: only growth after that is a new message. */
let counted = false;
export function useChatUnread(): Record<string, number> {
  const [u, setU] = useState(lastUnread);
  useEffect(() => {
    if (!isCloud) return;
    let alive = true, t: number | undefined;
    const tick = async () => {
      if (!alive) return;
      if (document.visibilityState === 'visible' && cloudMe() && (await chatReady())) {
        const r = await meRpc<Record<string, number> | null>('lm_chat_unread').catch(() => null);
        if (r && alive) {
          if (counted && grew(lastUnread, r, (c) => Boolean(dmOf(c)?.muted))) msgSound();
          counted = true;
          setU(lastUnread = r);
        }
      }
      t = window.setTimeout(tick, 30000);
    };
    tick();
    const now = () => { clearTimeout(t); tick(); };
    window.addEventListener('lm-chat-seen', now);
    window.addEventListener('lm-chat-look', now); // a notification has come: count at once
    document.addEventListener('visibilitychange', now);
    return () => { alive = false; clearTimeout(t); window.removeEventListener('lm-chat-seen', now); window.removeEventListener('lm-chat-look', now); document.removeEventListener('visibilitychange', now); };
  }, []);
  return u;
}

/** Unread messages that call me with «@», by circle, oldest first (supabase/chat-mentions.sql); renewed together with the unread counts. */
let menP: Promise<boolean> | null = null;
let lastMen: Record<string, number[]> = {};
export const menOf = (code: string | undefined): number[] => (code && lastMen[code]) || [];
export function useChatMen(unread: Record<string, number>): Record<string, number[]> {
  const [m, setM] = useState(lastMen);
  useEffect(() => {
    if (!isCloud || !cloudMe()) return;
    let on = true;
    if (!Object.values(unread).some((n) => n > 0)) { lastMen = {}; setM(lastMen); return; }
    void (async () => {
      menP ??= serverHas('lm_chat_men', { p_uid: null, p_token: null });
      if (!(await menP)) { menP = null; return; }
      const r = await meRpc<Record<string, number[]> | null>('lm_chat_men').catch(() => null);
      if (r) { lastMen = r; if (on) setM(r); }
    })();
    return () => { on = false; };
  }, [unread]);
  return m;
}

/** Messages answering someone's dua request: replies to its event card, or tied to it directly. */
export function duaReplies(msgs: Msg[], asker: string, day: string): Msg[] {
  const ev = msgs.filter((m) => m.kind === 'event' && m.ref?.t === 'dua' && m.uid === asker && (m.ref.d ?? '') >= day).map((m) => m.id);
  return msgs.filter((m) => !m.deleted && m.uid !== asker && m.kind !== 'event' && ((m.ref?.r && ev.includes(m.ref.r)) || (m.ref?.t === 'dua' && m.ref.to === asker && (m.ref.d ?? '') >= day)));
}
export const duaEventId = (msgs: Msg[], asker: string, day: string) =>
  [...msgs].reverse().find((m) => m.kind === 'event' && m.ref?.t === 'dua' && m.uid === asker && (m.ref.d ?? '') >= day)?.id;

const fileCache = new Map<number, string>();
const dropped = new Set<number>();

export function toB64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result).split(',')[1] || '');
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

/** Photos are shrunk on the phone: up to 1600 px, WebP (iPhone: JPEG) ~80%, plus a tiny preview for the list. */
export async function shrinkPhoto(f: File): Promise<{ blob: Blob; thumb: string; w: number; h: number }> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const draw = (max: number) => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c;
    };
    const big = draw(1600);
    const blob = await picBlob(big, 0.8);
    const thumb = picUrl(draw(48), 0.6);
    return { blob, thumb, w: big.width, h: big.height };
  } finally { URL.revokeObjectURL(url); }
}

/** Errors from the chat-of-two guard (supabase/dm.sql). They stay on screen until a message goes through. */
const DM_ERRS = () => ['dm_first', 'dm_blocked', 'dm_locked', 'dm_shut'].map(dmErr);
export function dmCode(m: string): string { const x = /dm_(first|blocked|locked|shut)/.exec(m || ''); return x ? x[0] : ''; }
export function dmErr(m: string): string {
  const c = dmCode(m);
  return c === 'dm_first' ? _t("Ссылки, фото и файлы можно после первого ответа собеседника.")
    : c === 'dm_blocked' ? _t("Этот чат закрыт: один из вас заблокировал другого.")
      : c === 'dm_locked' ? _t("Личные сообщения закрыты до проверки жалоб.") : c === 'dm_shut' ? _t("Сестра принимает сообщения только от сестёр.") : '';
}
