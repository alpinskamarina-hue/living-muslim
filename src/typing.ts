// «печатает…» and «записывает голосовое…» (supabase/chat-typing.sql). A signal goes to the server while I type or record;
// it reaches the other members through their live channel (calls.ts). Nothing is stored: a signal fades by itself.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { isCloud, meRpc, serverHas } from './cloud';
import { listen, onTyping } from './calls';
import { _t } from './i18n';
import { soundHush } from './sounds';

export type TypingKind = 't' | 'v';
export interface Typer { uid: string; name: string; kind: TypingKind }
interface Mark extends Typer { topic: string; till: number }

/** A signal is repeated every AGAIN_MS and fades after FADE_MS without a new one. */
const AGAIN_MS = 4000, FADE_MS = 7000, HERE_MS = 60000;

let readyP: Promise<boolean> | null = null;
const ready = () => (isCloud ? readyP ??= serverHas('lm_chat_typing', { p_uid: null, p_token: null }) : Promise.resolve(false));

// ---------- who types now ----------
let marks: Record<string, Mark[]> = {};
let fadeT = 0;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
function fade() {
  clearTimeout(fadeT);
  const now = Date.now(), all = Object.entries(marks), next: typeof marks = {};
  let soon = Infinity, gone = false;
  for (const [c, l] of all) {
    const live = l.filter((m) => m.till > now);
    if (live.length < l.length) gone = true;
    if (live.length) next[c] = live;
    for (const m of live) soon = Math.min(soon, m.till);
  }
  if (gone) { marks = next; tell(); }
  if (soon < Infinity) fadeT = window.setTimeout(fade, soon - now + 20);
}
onTyping((p) => {
  const { c, u, k } = p;
  if (!c || !u) return;
  const l = (marks[c] ?? []).filter((m) => m.uid !== u);
  if (k === 't' || k === 'v') l.push({ uid: u, name: p.n || '', kind: k, topic: p.tr || '', till: Date.now() + FADE_MS });
  marks = { ...marks, [c]: l };
  tell();
  fade();
  // stopped: most often the message has just been sent, so the open chat looks at once
  if (!k) window.dispatchEvent(new CustomEvent('lm-chat-sent', { detail: c }));
});

const NONE: Mark[] = [];
/** Who types in this chat now; `topic` undefined: anywhere in it, '': its main chat, else that trip's chat. */
export function useTypers(code: string | undefined, topic?: string): Typer[] {
  const l = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (code && marks[code]) || NONE);
  return useMemo(() => (topic === undefined ? l : l.filter((m) => m.topic === topic)), [l, topic]);
}
/** «печатает…» in a chat of two; «Юсуф печатает…», «Юсуф и Али печатают…», «Печатают: 3…» in a circle. '' = nobody. */
export function typingLine(l: Typer[], two = false): string {
  if (!l.length) return '';
  const nm = (x: Typer) => x.name || _t("Участник");
  if (l.length > 2) return _t("Печатают: {0}…", l.length);
  if (l.length === 2) return l.every((x) => x.kind === 'v') ? _t("{0} и {1} записывают голосовое…", nm(l[0]), nm(l[1])) : _t("{0} и {1} печатают…", nm(l[0]), nm(l[1]));
  if (two) return l[0].kind === 'v' ? _t("записывает голосовое…") : _t("печатает…");
  return l[0].kind === 'v' ? _t("{0} записывает голосовое…", nm(l[0])) : _t("{0} печатает…", nm(l[0]));
}

/** Chats are on the screen: this phone wants to know who types. */
export function useTypingHere(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let alive = true, t = 0;
    const here = () => {
      clearTimeout(t);
      if (!alive || document.visibilityState !== 'visible') return;
      void meRpc('lm_chat_typing').catch(() => {});
      t = window.setTimeout(here, HERE_MS);
    };
    void ready().then((ok) => { if (!ok || !alive) return; listen(); here(); document.addEventListener('visibilitychange', here); });
    return () => { alive = false; clearTimeout(t); document.removeEventListener('visibilitychange', here); };
  }, [on]);
}

// ---------- I type ----------
let mine: { key: string; kind: TypingKind; at: number } | null = null;
const signal = (code: string, topic: string | undefined, kind: TypingKind | '') => { void meRpc('lm_chat_typing', { p_code: code, p_kind: kind, p_topic: topic ?? null }).catch(() => {}); };
export function iType(code: string | undefined, topic: string | undefined, kind: TypingKind) {
  if (!code) return;
  const key = `${code}|${topic ?? ''}`, now = Date.now();
  if (mine && mine.key === key && mine.kind === kind && now - mine.at < AGAIN_MS - 200) return;
  mine = { key, kind, at: now };
  void ready().then((ok) => { if (ok && mine?.key === key) signal(code, topic, kind); });
}
/** `sent`: a message has gone, so tell it even when the last signal has faded. */
export function iStop(code: string | undefined, topic: string | undefined, sent = false) {
  if (!code || (!sent && mine?.key !== `${code}|${topic ?? ''}`)) return;
  mine = null;
  void ready().then((ok) => { if (ok && !mine) signal(code, topic, ''); });
}
/** Repeats «записывает голосовое…» for as long as the recording goes on. */
export function useIRecord(code: string | undefined, topic: string | undefined, on: boolean) {
  useEffect(() => { if (!on) return; soundHush('rec', true); return () => soundHush('rec', false); }, [on]);
  useEffect(() => {
    if (!on) return;
    iType(code, topic, 'v');
    const t = window.setInterval(() => iType(code, topic, 'v'), AGAIN_MS);
    return () => { clearInterval(t); iStop(code, topic); };
  }, [on, code, topic]);
}
