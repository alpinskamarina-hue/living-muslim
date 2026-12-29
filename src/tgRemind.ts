// Reminders in Telegram through @Living_muslim_bot (25.12.2026, mockup /mnt/project-files/comeback approved; the bot's
// side: api/_remind_tg.js, the table: supabase/tg-remind.sql). This phone makes a random key and keeps it here; the link
// to the bot carries only its hash. What goes to the server is the same as for notifications (push.ts serverPrefs).
import { useEffect, useState } from 'react';
import { isCloud } from './cloud';
import { currentSubscription, DEFAULT_PREFS, serverPrefs } from './push';
import { isOwner } from './plan';
import type { ReminderPrefs, Settings } from './types';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const API = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
export const TG_BOT = 'Living_muslim_bot';
/** false: only the owner and test links see «В Telegram» (he tries everything first). true: everyone. */
const OPEN = true;
export const tgOffered = () => isCloud && (OPEN || isOwner() || tgOn() || !/(^|\.)living-muslim\.app$/.test(location.hostname));

interface Link { k: string; on: boolean }
export interface TgState { on: boolean; over: Partial<ReminderPrefs> }
const STORE = 'lm.tg';
const load = (): Link | null => { try { const x = JSON.parse(localStorage.getItem(STORE) || 'null'); return x && /^[0-9a-f]{32}$/.test(x.k) ? x : null; } catch { return null; } };
const subs = new Set<() => void>();
const keep = (x: Link | null) => { try { if (x) localStorage.setItem(STORE, JSON.stringify(x)); else localStorage.removeItem(STORE); } catch { /* private mode */ } subs.forEach((f) => f()); };
export const tgOn = () => Boolean(load()?.on);
export function useTgOn(): boolean {
  const [on, setOn] = useState(tgOn);
  useEffect(() => { const f = () => setOn(tgOn()); subs.add(f); f(); return () => { subs.delete(f); }; }, []);
  return on;
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export const hash32 = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))).slice(0, 32);

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: true, headers: { apikey: API, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  return r.json();
}

/** The id of my connected chat, as the server keeps it. */
export const tgProof = async (): Promise<string | null> => { const l = load(); return l?.on ? hash32(l.k) : null; };

/** The link for «В Telegram», ready before the tap (Safari opens another app only right from the tap). */
export async function tgLink(): Promise<string> {
  let l = load();
  if (!l) { l = { k: hex(crypto.getRandomValues(new Uint8Array(16))), on: false }; keep(l); }
  return `https://t.me/${TG_BOT}?start=rm${await hash32(l.k)}`;
}

const save = async (l: Link, s: Settings, p: ReminderPrefs, ack: unknown = null) => {
  const sub = await currentSubscription().catch(() => null);
  return rpc<TgState>('lm_tg_save', { p_key: l.k, p_prefs: { ...serverPrefs(s, p), adhan: null, ep: sub ? await hash32(sub.endpoint) : '' }, p_ack: ack });
};

/** Takes over what the person changed in the bot («раз в день», «не пиши о курсах»). Only known fields. */
export function overOf(over: Record<string, unknown> | null | undefined): Partial<ReminderPrefs> {
  const o = over ?? {}, r: Partial<ReminderPrefs> = {};
  if (o.freq === 'all' || o.freq === 'day' || o.freq === 'fri') r.freq = o.freq;
  if (o.habits === false) r.habits = false;
  if (o.azkar === false) r.azkar = false;
  if (o.courses === false) r.courses = false;
  if (o.friday === false) r.friday = false;
  if (o.sadaqa === 'off') r.sadaqa = 'off';
  if (Array.isArray(o.prayers) && !o.prayers.length) r.prayers = [];
  return r;
}

/** Before the bot is opened: the server learns the city, the assistant's name and the rest. False: could not reach it. */
export async function tgPrepare(s: Settings, p?: ReminderPrefs): Promise<boolean> {
  const l = load();
  if (!l) return false;
  return Boolean(await save(l, s, { ...DEFAULT_PREFS, ...p }).catch(() => null));
}

/** Has «Старт» been pressed? Asked while the person comes back from Telegram. */
export async function tgCheck(): Promise<boolean> {
  const l = load();
  if (!l) return false;
  const r = await rpc<TgState>('lm_tg_state', { p_key: l.k }).catch(() => null);
  if (r && r.on !== l.on) keep({ ...l, on: r.on });
  return r ? r.on : l.on;
}

/** With every change of the settings, like syncPush. Returns what was changed in the bot, or null. */
export async function syncTg(s: Settings, p?: ReminderPrefs): Promise<Partial<ReminderPrefs> | null> {
  const l = load();
  if (!l?.on) return null;
  const prefs = { ...DEFAULT_PREFS, ...p };
  const r = await save(l, s, prefs).catch(() => null);
  if (!r) return null;
  if (!r.on) keep({ ...l, on: false }); // «Остановить» in the bot
  const over = overOf(r.over as Record<string, unknown>);
  if (!Object.keys(r.over ?? {}).length) return null;
  await save(l, s, { ...prefs, ...over }, r.over).catch(() => {});
  return Object.keys(over).length ? over : null;
}

/** «Telegram» switched off in the app: the server forgets the chat. */
export async function tgOff(): Promise<boolean> {
  const l = load();
  if (!l) return true;
  const ok = await rpc('lm_tg_off', { p_key: l.k }).then(() => true).catch(() => false);
  if (ok) keep(null);
  return ok;
}
