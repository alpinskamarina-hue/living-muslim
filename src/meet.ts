// «Встреча голосом» (27.12.2026): when the app opens, the person's own assistant says «Ас-саляму алейкум» and talks by voice.
// For now only for Ильгиз (Хадиджа) and Карина (Марьям): the server decides (api/_meet.js), the device only remembers the answer.
import { accessToken, authMe } from './auth';
import { _t } from './i18n';
import { splitOffer } from './aiTopics';

export type MeetWho = '' | 'owner' | 'member';
const K = 'lm.meet.me', OFF = 'lm.meet.off', LAST = 'lm.meet.at';
const AGAIN = 6 * 3600_000;

async function call<T>(body: Record<string, unknown>, ms = 30000): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'meet', ...body }), signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.json() as T : null;
  } catch { return null; }
}

type Known = { u: string; who: MeetWho; at: number };
function known(): Known | null {
  const u = authMe()?.id;
  if (!u) return null;
  try { const k = JSON.parse(localStorage.getItem(K) || 'null') as Known | null; return k && k.u === u ? k : null; } catch { return null; }
}
/** Is the voice meeting open for this person, as far as the device knows. */
export const meetWho = (): MeetWho => known()?.who ?? '';
/** Asks the server (every 6 hours at most) and answers with what is true now. null: no answer yet. */
export async function askMeet(): Promise<MeetWho | null> {
  const u = authMe()?.id;
  if (!u) return '';
  const k = known();
  if (k && Date.now() - k.at < AGAIN) return k.who;
  const r = await call<{ who: MeetWho }>({ act: 'me' }, 15000);
  if (!r) return k?.who ?? null;
  try { localStorage.setItem(K, JSON.stringify({ u, who: r.who, at: Date.now() })); } catch { /* full */ }
  return r.who;
}

const day = () => new Date().toLocaleDateString('sv');
export const meetOffToday = () => { try { localStorage.setItem(OFF, day()); } catch { /* */ } };
export const meetIsOff = () => { try { return localStorage.getItem(OFF) === day(); } catch { return false; } };
export const meetShown = () => { try { localStorage.setItem(LAST, String(Date.now())); } catch { /* */ } };
export const meetAgo = () => { try { return Date.now() - Number(localStorage.getItem(LAST) || 0); } catch { return 0; } };

/** What is said aloud: no markdown, no buttons, no emoji, no links. */
export function spoken(text: string): string {
  return splitOffer(text).text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '')
    .replace(/[*#_`>«»]+/g, '').replace(/^\s*[-•]\s*/gm, '')
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
    .replace(/([^.!?…:;,\n])\s*\n+/g, '$1. ').replace(/\s+/g, ' ').trim().slice(0, 1700);
}
/** The first sentence goes to the voice on its own, so she starts talking sooner; the rest follows while it sounds. */
export function pieces(text: string): string[] {
  const s = text.match(/[^.!?…]+[.!?…]+(?=\s|$)|[^.!?…]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [];
  const out: string[] = [];
  for (const x of s) {
    const last = out[out.length - 1];
    if (last === undefined || (out.length === 1 ? last.length >= 40 : last.length + x.length > 800)) out.push(x.slice(0, 880));
    else out[out.length - 1] = `${last} ${x}`;
  }
  return out;
}

export const salam = () => _t("Ас-саляму алейкум! Я тебя слушаю.");

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** The voice for one piece, as an address the player can open. null: no voice now (the phone's own voice speaks). `keep`: the salam is the same every day, so it stays on the device. */
export async function voiceOf(text: string, keep = false): Promise<string | null> {
  const key = `/lm-meet/1/${meetWho()}/${encodeURIComponent(text)}`;
  if (keep) try { const hit = await (await caches.open('lm-meet')).match(key); if (hit) return URL.createObjectURL(await hit.blob()); } catch { /* no cache here */ }
  const r = await call<{ mime: string; audio: string }>({ act: 'say', text });
  if (!r?.audio) return null;
  const blob = new Blob([bytes(r.audio)], { type: r.mime });
  if (keep) try { await (await caches.open('lm-meet')).put(key, new Response(blob, { headers: { 'Content-Type': r.mime } })); } catch { /* */ }
  return URL.createObjectURL(blob);
}

/** Speech → text. null: did not work, '': nothing was said. */
export async function hearOf(blob: Blob): Promise<string | null> {
  const audio = await new Promise<string>((ok, bad) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => bad(f.error); f.readAsDataURL(blob); }).catch(() => '');
  if (!audio) return null;
  const r = await call<{ text: string }>({ act: 'hear', audio, mime: blob.type.split(';')[0] || 'audio/webm' });
  return r ? r.text : null;
}

// ───── The microphone: records one turn and finds its end by itself ─────
const QUIET_MS = 1300, WAIT_MS = 12000, MAX_MS = 60000;
export interface Turn { /** the person pressed «Готово» */ done: () => void; /** throw it away */ drop: () => void }
/** One turn of the person. `end` gets the recording, or null when nothing was said. */
export async function recordTurn(ctx: AudioContext | null, level: (v: number) => void, end: (b: Blob | null) => void): Promise<Turn> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
  const parts: Blob[] = [];
  let keep = false, over = false, timer = 0;
  let src: MediaStreamAudioSourceNode | null = null, an: AnalyserNode | null = null;
  if (ctx) { try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]); } catch { /* */ } }
  // Without a running sound context there are no levels: then only «Готово» ends the turn.
  if (ctx?.state === 'running') { src = ctx.createMediaStreamSource(stream); an = ctx.createAnalyser(); an.fftSize = 1024; src.connect(an); }
  const stop = (k: boolean) => {
    if (over) return;
    over = true; keep = k; clearInterval(timer);
    try { mr.stop(); } catch { end(null); }
    src?.disconnect(); level(0);
    stream.getTracks().forEach((t) => t.stop());
  };
  mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  mr.onstop = () => { if (!over) { over = true; clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); keep = true; } end(keep && parts.length ? new Blob(parts, { type: mr.mimeType || type || 'audio/webm' }) : null); };
  mr.start();
  const t0 = Date.now(), buf = new Float32Array(1024);
  let floor = 0.02, loud = 0, said = false, last = t0;
  timer = window.setInterval(() => {
    const now = Date.now();
    if (now - t0 > MAX_MS) { stop(true); return; }
    if (!an) return;
    an.getFloatTimeDomainData(buf);
    let s = 0; for (const v of buf) s += v * v;
    const rms = Math.sqrt(s / buf.length);
    level(Math.min(1, rms * 9));
    // the noise of the room: follows quiet quickly and loud sounds slowly
    floor = rms < floor ? floor * 0.8 + rms * 0.2 : floor * 0.997 + rms * 0.003;
    if (rms > Math.max(0.01, floor * 2.6)) { loud++; if (loud >= 3) { said = true; last = now; } } else loud = 0;
    if (said ? now - last > QUIET_MS : now - t0 > WAIT_MS) stop(said);
  }, 50);
  return { done: () => stop(true), drop: () => stop(false) };
}

/** Half a second of silence: played inside the tap, it lets the player speak later without one (iPhone). */
export const SILENCE = (() => {
  const n = 4000, a = new Uint8Array(44 + n).fill(128), v = new DataView(a.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) a[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  let s = ''; a.forEach((x) => { s += String.fromCharCode(x); });
  return `data:audio/wav;base64,${btoa(s)}`;
})();
