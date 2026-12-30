// «Хадиджа на связи» (27.12.2026): a live talk by voice while the person walks around the app (components/LiveTalk.tsx).
// The microphone goes to our own line (api/live.js) as bare PCM16 24 kHz, her voice comes back the same way; nothing is recorded.
// Only for the two people the server names (src/meet.ts, api/_live.js).
import { soundHush } from './sounds';
import { accessToken } from './auth';
import { type AiMsg, ask, loadChat, pushChat } from './assistant';
import { type FbOut, runTool } from './aiActions';
import { splitOffer } from './aiTopics';
import { currentSec } from './aiNudge';
import { dayKey } from './dates';
import { sendFeedback } from './feedback';
import type { GoTo } from './guide';
import { placeOf } from './voiceSections';
import { _t, LANG } from './i18n';
import type { AppState } from './types';
import { logError } from './errlog';
import type { Called } from './ears';
import { shown } from './chat';
import { liveChats } from './liveChats';

export type LiveAt = 'touch' | 'join' | 'listen' | 'think' | 'say' | 'pause' | 'fail';
export interface LiveView { at: LiveAt; /** her words that sound now */ cap: string; note: string; mute: boolean; /** ms on the line */ on: number }
export interface LiveHost {
  state: () => AppState; apply: (s: AppState) => void;
  /** The whole summary for the app's own assistant (/api/ask); it does not go to the voice model. */
  context: (s: AppState) => string;
  /** The clock, the city, the name, the prayers: all the voice model is told about the person. */
  about: () => string;
  go: (t: GoTo) => void;
  /** Opens the chat with this code over whatever is on the screen; false: it cannot now (a call is on). */
  chat: (code: string) => boolean;
  view: (v: LiveView) => void;
  /** Loudness of the microphone, 0…1. */
  level: (v: number) => void;
  /** The talk is over: by a word, by the button or after a minute of silence. */
  end: () => void;
}
export interface Live { /** `call`: she was called by name (src/ears.ts) */ start: (call?: Called) => void; mute: (on: boolean) => void; stop: () => void; /** the app was built anew: the same talk, another screen */ host: (h: LiveHost) => void }
/** The talk that is on now. Another chat opens by building the app anew, and the talk must not end with that. */
export const kept: { l: Live | null } = { l: null };

const RATE = 24000, QUIET_MS = 60_000;

/** The microphone → 24 kHz PCM16 in pieces of 50 ms, whatever the rate of the device. */
const MIC = `registerProcessor('lm-mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.r = sampleRate / ${RATE}; this.p = 0; this.a = 0; this.c = 0; this.v = 0; this.n = 0; this.b = new Int16Array(1200); }
  process(i) { const x = i[0][0]; if (!x) return true;
    for (let k = 0; k < x.length; k++) { this.a += x[k]; this.c++; this.p++;
      while (this.p >= this.r) { this.p -= this.r; if (this.c) this.v = this.a / this.c; this.a = this.c = 0;
        this.b[this.n++] = Math.max(-1, Math.min(1, this.v)) * 32767;
        if (this.n === 1200) { this.port.postMessage(this.b.buffer, [this.b.buffer]); this.b = new Int16Array(1200); this.n = 0; } } }
    return true; }
});`;

let ctx: AudioContext | null = null;
/** Has to be called inside a tap: after it the phone lets her speak. */
export function wakeSound(): AudioContext | null {
  try { if (!ctx || ctx.state === 'closed') ctx = new AudioContext(); void ctx.resume().catch(() => { /* before a touch */ }); } catch { ctx = null; }
  return ctx;
}
export interface Tap { off: () => void }
/** The microphone in pieces of 50 ms with the loudness of each. The stream itself stays open after off(). */
export async function tapMic(c: AudioContext, s: MediaStream, f: (b: ArrayBuffer, rms: number) => void): Promise<Tap> {
  const url = URL.createObjectURL(new Blob([MIC], { type: 'text/javascript' }));
  try { await c.audioWorklet.addModule(url); } catch (e) { if (!/already registered/i.test(String(e))) throw e; } finally { URL.revokeObjectURL(url); }
  const src = c.createMediaStreamSource(s), node = new AudioWorkletNode(c, 'lm-mic', { numberOfOutputs: 1 }), off = c.createGain();
  off.gain.value = 0;
  src.connect(node); node.connect(off); off.connect(c.destination);
  node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => { const p = new Int16Array(e.data); let q = 0; for (const x of p) q += x * x; f(e.data, Math.sqrt(q / p.length) / 32768); };
  return { off: () => { node.port.onmessage = null; src.disconnect(); node.disconnect(); off.disconnect(); } };
}
/** Two soft notes: she has heard her name. */
function chime() {
  if (!ctx) return;
  [660, 880].forEach((hz, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.11;
    o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
    o.connect(g); g.connect(ctx!.destination); o.start(t); o.stop(t + 0.24);
  });
}
const session = (t: string) => { try { const a = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (a) a.type = t; } catch { /* only Safari */ } };

/** Her words without the marks of the voice model («[warm]»), also one that has not come whole yet. */
const plain = (t: string) => t.replace(/\[[^\]]*(\]|$)/g, ' ').replace(/\s+/g, ' ').trim();
/** The part of `text` that sounds now: its sentence, or a piece of a long one. */
export function captionAt(text: string, part: number): string {
  const t = plain(text);
  const list = (t.match(/[^.!?…]+[.!?…]+["»)]*|[^.!?…]+$/g) ?? []).flatMap((x) => (x.length <= 130 ? [x] : x.match(/.{1,110}(?=\s|$)/g) ?? [x])).map((x) => x.trim()).filter(Boolean);
  let left = Math.min(0.999, Math.max(0, part)) * list.join('').length;
  for (const x of list) { if (left < x.length) return x; left -= x.length; }
  return list[list.length - 1] ?? '';
}

/** A question for the app's own assistant: the same as in the chat, with its tools, without the chat on the screen. */
export async function askApp(q: string, h: Pick<LiveHost, 'state' | 'apply' | 'context' | 'go'>): Promise<string> {
  let hist: AiMsg[] = loadChat().filter((m) => !m.hidden && m.content.trim()).slice(-12).map((m) => ({ role: m.role, content: m.content, at: m.at }));
  hist = [...hist, { role: 'user', content: q, at: Date.now() }];
  let cur = h.state(), context = '', text = '';
  try { context = h.context(cur); } catch { /* answers without it */ }
  const acts: string[] = [], drafts: { to: string; text: string }[] = [];
  for (let round = 0; round < 5; round++) {
    const r = await ask(hist, cur.settings, context, currentSec(), false, true);
    if ('error' in r) { if (!acts.length && !text) text = r.error === 'limit' ? _t("На сегодня вопросы закончились. Завтра можно продолжить.") : _t("Не получилось ответить. Попробуй через минуту."); break; }
    if (r.text.trim()) text = r.text;
    if (!r.calls?.length) break;
    // The person goes on using the app meanwhile: the calls work on what is there now, not on what was at the question.
    const before = h.state();
    cur = before;
    const fbs: { k: number; fb: FbOut }[] = [];
    let go: GoTo | undefined;
    const results = r.calls.map((c, k) => {
      const out = runTool(cur, c, dayKey(new Date()));
      cur = out.s;
      if (out.go) go = out.go;
      if (out.draft) drafts.push(out.draft);
      if (out.fb) fbs.push({ k, fb: out.fb });
      else if (out.done.ok && out.done.line) acts.push(out.done.line);
      return { type: 'tool_result', tool_use_id: c.id, content: out.done.result, ...(out.done.ok ? {} : { is_error: true }) };
    });
    if (cur !== before) h.apply(cur);
    for (const { k, fb } of fbs) {
      const id = await sendFeedback({ kind: fb.kind, sec: fb.sec || currentSec(), title: fb.title, body: fb.body, anon: fb.anon, notify: fb.notify, shot: '' });
      results[k] = id ? { ...results[k], content: `sent to the team, number ${id}` } : { ...results[k], content: 'error: not sent (no connection or the daily limit)', is_error: true };
      if (id) acts.push(_t("Передано команде: «{0}»", fb.title));
    }
    if (go) { h.go(go); if (!text) text = _t("Готово."); break; }
    hist = [...hist, { role: 'assistant', content: r.text, at: Date.now(), raw: r.content }, { role: 'user', content: '', at: Date.now(), raw: results, hidden: true }];
  }
  if (acts.length || drafts.length) pushChat({ role: 'assistant', content: '', at: Date.now(), ...(acts.length ? { acts } : {}), ...(drafts.length ? { drafts } : {}) });
  return [splitOffer(text).text, acts.length ? `[done in the app: ${acts.join('; ')}]` : ''].filter(Boolean).join('\n') || _t("Готово.");
}

export const NO_MIC = () => _t("Нет доступа к микрофону. Разреши его для этого сайта в настройках телефона или браузера.");

export function live(begin: LiveHost): Live {
  let host = begin;
  const h: LiveHost = {
    state: () => host.state(), apply: (s) => host.apply(s), context: (s) => host.context(s), about: () => host.about(), go: (t) => host.go(t),
    chat: (c) => host.chat(c), view: (x) => host.view(x), level: (x) => host.level(x), end: () => host.end(),
  };
  const v: LiveView = { at: 'touch', cap: '', note: '', mute: false, on: 0 };
  const show = (p: Partial<LiveView>) => { let ch = false; for (const k of Object.keys(p) as (keyof LiveView)[]) if (v[k] !== p[k]) { (v as unknown as Record<string, unknown>)[k] = p[k]; ch = true; } if (ch) h.view({ ...v }); };
  let ws: WebSocket | null = null, stream: MediaStream | null = null, tap: Tap | null = null;
  // Called by name: what was said before the line is ready goes there first.
  let called: Called | null = null, early: ArrayBuffer[] | null = null;
  let run = 0;                    // every start and stop takes a number: what comes back late sees it is not its turn
  let on = false, tries = 0, last = Date.now(), t0 = 0, spent = 0, tick = 0, busy = 0, waiting = false;
  let lock: { release: () => Promise<void> } | null = null;
  // her voice: pieces put one after another on the clock of the sound
  let next = 0, first = 0, her = '', shut = 0, out: GainNode | null = null;
  const playing = new Set<AudioBufferSourceNode>();
  // the last words, for the line when it is joined again
  const words: string[] = [];

  const hush = () => { playing.forEach((s) => { s.onended = null; try { s.stop(); } catch { /* not started */ } }); playing.clear(); next = first = 0; };
  const sound = (b: ArrayBuffer) => {
    if (!ctx || b.byteLength < 2) return;
    const pcm = new Int16Array(b, 0, b.byteLength >> 1), a = ctx.createBuffer(1, pcm.length, RATE), d = a.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768;
    const s = ctx.createBufferSource(); s.buffer = a; s.connect(out ?? ctx.destination);
    const now = ctx.currentTime;
    if (next < now) { next = now + 0.05; if (!playing.size) first = next; }
    s.start(next); next += a.duration;
    playing.add(s); s.onended = () => playing.delete(s);
    last = Date.now(); waiting = false;
    show({ at: 'say' });
  };
  /** The person began to speak: she goes quieter at once, and stops when the line says it is a real interruption. */
  const duck = (d: boolean) => { if (out && ctx) out.gain.setTargetAtTime(d ? 0.25 : 1, ctx.currentTime, 0.05); };
  const tell = (o: unknown) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
  const keep = (role: 'user' | 'assistant', text: string) => {
    const x = text.trim(); if (!x) return;
    words.push(`${role === 'user' ? 'Person' : 'You'}: ${x}`); if (words.length > 40) words.shift();
    pushChat({ role, content: x, at: Date.now(), ...(role === 'user' ? { voice: true } : {}) });
  };
  const herDone = () => { keep('assistant', plain(her)); shut = Date.now(); };

  const mic = async (n: number) => {
    const s = called?.stream ?? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (run !== n || !ctx) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const t = await tapMic(ctx, s, (b, rms) => {
      h.level(v.mute ? 0 : Math.min(1, rms * 9));
      if (!on || ws?.readyState !== 1) { if (early && early.length < 400) early.push(b); return; }
      // While she speaks, the faint rest of her own voice from the loudspeaker is not sent back to her.
      if (v.mute || (playing.size && rms < 0.012)) new Int16Array(b).fill(0);
      ws.send(b);
    });
    if (run !== n) { t.off(); s.getTracks().forEach((x) => x.stop()); return; }
    tap = t;
    if (called) { early = [...called.take(), ...(early ?? [])]; called = null; }
    s.getAudioTracks()[0]?.addEventListener('ended', () => { if (run === n) pause(); });
  };
  const micOff = () => { called?.drop(); called = early = null; tap?.off(); stream?.getTracks().forEach((t) => t.stop()); tap = stream = null; h.level(0); };

  // the chats of the person by voice: only the owner's line offers these tools (api/_live.js)
  const openChat = async (code: string) => {
    if (!h.chat(code)) return false;
    for (let i = 0; i < 60 && shown.code !== code; i++) await new Promise((r) => setTimeout(r, 100));
    return shown.code === code;
  };
  const chats = liveChats((line) => pushChat({ role: 'assistant', content: '', at: Date.now(), acts: [line] }), openChat);

  const act = async (id: string, name: string, args: string) => {
    const n = run;
    let a: Record<string, unknown> = {}; try { a = JSON.parse(args || '{}'); } catch { /* empty */ }
    let out = 'ok';
    if (name === 'open_section') {
      const s = String(a.screen || ''), g = placeOf(s, a.surah);
      if (g) h.go(g);
      out = g ? `Open on the screen: ${s}.` : 'error: there is no such section in the map; nothing was opened';
    } else if (name === 'ask_app') {
      busy++; waiting = true; if (!playing.size) show({ at: 'think' });
      out = await askApp(String(a.question || '').slice(0, 1500), h).catch(() => _t("Не получилось ответить. Попробуй через минуту."));
      busy--; last = Date.now();
    } else if (name === 'open_chat' || name === 'read_chats' || name === 'write_message' || name === 'send_message') {
      busy++; waiting = true; if (!playing.size) show({ at: 'think' });
      out = await chats.run(name, a);
      busy--; last = Date.now();
    } else if (name === 'end_talk') { shut = Date.now(); leaving = true; return; }
    if (run === n) tell({ t: 'did', id, out });
  };
  let leaving = false, loud = 0;

  const join = async (n: number) => {
    const token = await accessToken();
    if (run !== n) return;
    if (!token) { fail(_t("Чтобы говорить с помощником, войди по почте.")); return; }
    on = false; her = '';
    const w = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`);
    w.binaryType = 'arraybuffer';
    let why = '';
    const slow = window.setTimeout(() => { why = 'busy'; w.close(); }, 15000);
    w.onopen = () => tell({ t: 'hi', token, lang: LANG === 'en' ? 'en' : 'ru', about: h.about(), greet: !words.length && !early, called: Boolean(early), before: words.join('\n').slice(-5900) });
    w.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
      if (ws !== w) return;
      if (typeof e.data !== 'string') { sound(e.data); return; }
      let m: { t: string; [k: string]: string }; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'ready') { clearTimeout(slow); on = true; tries = 0; last = Date.now(); if (!t0) t0 = last; waiting = Boolean(early) || !words.length; early?.splice(0).forEach((b) => w.send(b)); early = null; show({ at: waiting ? 'think' : 'listen', note: '' }); }
      else if (m.t === 'you') { chats.spoke(); last = Date.now(); waiting = false; leaving = false; if (playing.size) { duck(true); clearTimeout(loud); loud = window.setTimeout(() => duck(false), 2500); } else show({ at: 'listen', cap: '' }); }
      else if (m.t === 'hush') { hush(); duck(false); last = Date.now(); show({ at: waiting ? 'think' : 'listen', cap: '' }); }
      else if (m.t === 'think') { duck(false); last = Date.now(); waiting = true; if (!playing.size) show({ at: 'think' }); }
      else if (m.t === 'said') { chats.said(m.text || ''); keep('user', m.text || ''); }
      else if (m.t === 'her') { if (shut) { her = ''; shut = 0; } her += m.d || ''; }
      else if (m.t === 'end') { if (!shut) herDone(); if (!busy) waiting = false; }
      else if (m.t === 'do') void act(m.id, m.name, m.args);
      else if (m.t === 'bye') why = m.why;
    };
    w.onclose = () => {
      clearTimeout(slow);
      if (run !== n || ws !== w) return;
      ws = null; on = false;
      if (why === 'quiet') { stop(); return; }
      if (why === 'limit') { fail(_t("На сегодня живой разговор закончился. Завтра продолжим, а писать можно в чат.")); return; }
      if (why === 'closed' || why === 'origin') { fail(_t("Живой разговор здесь пока не открыт.")); return; }
      if (tries++ < 3) { show({ at: 'join' }); setTimeout(() => { if (run === n) void join(n); }, why === 'again' ? 50 : 700 * tries); return; }
      logError(`live line: ${why || 'lost'}`, 'live');
      fail(_t("Связь прервалась. Коснись меня, и попробуем ещё раз."));
    };
  };

  const clean = () => {
    run++; on = false; clearTimeout(loud); waiting = leaving = false; busy = 0;
    if (her && !shut) herDone();
    her = ''; shut = 0;
    const w = ws; ws = null; try { w?.close(1000); } catch { /* */ }
    soundHush('live', false);
    clearInterval(tick); micOff(); hush(); out?.disconnect(); out = null; session('auto');
    if (t0) { spent += Date.now() - t0; t0 = 0; }
    void lock?.release().catch(() => { /* */ }); lock = null;
  };
  const fail = (note: string) => { clean(); show({ at: 'fail', note, cap: '' }); };
  const pause = () => { if (v.at === 'touch' || v.at === 'fail' || v.at === 'pause') return; clean(); show({ at: 'pause', cap: '', note: _t("Разговор на паузе. Коснись меня, и продолжим.") }); };
  const hidden = () => { if (document.hidden) pause(); };

  const beat = () => {
    if (!ctx) return;
    if (t0) show({ on: Math.floor((spent + Date.now() - t0) / 1000) * 1000 });
    const talks = playing.size > 0;
    if (talks) { last = Date.now(); const all = next - first; show({ at: 'say', cap: captionAt(her, all > 0 ? (ctx.currentTime - first) / all : 0) }); return; }
    if (leaving) { stop(); return; }
    if (on) show({ at: waiting ? 'think' : 'listen' });
    if (v.cap && Date.now() - last > 2500) show({ cap: '' });
    if (on && !busy && Date.now() - last > QUIET_MS) stop();
  };

  const start = (call?: Called) => {
    if (v.at !== 'touch' && v.at !== 'pause' && v.at !== 'fail') { call?.drop(); return; }
    wakeSound(); // inside the tap
    clean();
    if (call) { called = call; early = []; chime(); }
    const n = run;
    if (ctx) { out = ctx.createGain(); out.connect(ctx.destination); }
    tries = 0; last = Date.now();
    show({ at: 'join', note: '', cap: '' });
    session('play-and-record'); soundHush('live', true);
    tick = window.setInterval(beat, 200);
    void (async () => {
      try { await mic(n); } catch (e) {
        if (run !== n) return;
        const no = (e as Error)?.name === 'NotAllowedError';
        if (!no) logError(String((e as Error)?.message || e), 'live-mic');
        fail(no ? NO_MIC() : _t("Не получилось включить микрофон. Нажми и попробуй ещё раз."));
        return;
      }
      if (run !== n) return;
      // the screen does not go dark in the middle of a talk
      try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* not everywhere */ }
      if (run === n) await join(n);
    })();
  };
  const stop = () => { clean(); document.removeEventListener('visibilitychange', hidden); h.end(); };
  document.addEventListener('visibilitychange', hidden);
  return { start, stop, mute: (m) => { last = Date.now(); show({ mute: m }); }, host: (x) => { host = x; h.view({ ...v }); } };
}
