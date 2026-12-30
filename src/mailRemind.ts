// «Почта» in Напоминания (25.12.2026, mockup /mnt/project-files/comeback approved): a letter on Fridays and, if the
// person is away, on day 2 and day 7. The sender: api/_letters.js, the table: supabase/mail-letters.sql. Needs an account
// (the address is confirmed by its code). The server learns the language, the time zone, the name and the day the app was
// opened, and only after the person turned letters on.
import { useEffect, useState } from 'react';
import { accessToken, authMe, mailMe } from './auth';
import { askEmail } from './emailAsk';
import { isCloud } from './cloud';
import { isEn } from './i18n';
import { track } from './usage';
import type { Settings } from './types';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const API = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const STORE = 'lm.mailr', WANT = 'lm.mailr.want';
/** on: as the server said last; news: the monthly letter; said: what this phone sent last. */
interface Kept { id: string; on: boolean; news: boolean; said?: string; back?: boolean; friday?: boolean }
const load = (): Kept | null => { try { const x = JSON.parse(localStorage.getItem(STORE) || 'null'); return x && x.id === authMe()?.id ? x : null; } catch { return null; } };
const subs = new Set<() => void>();
const keep = (x: Kept) => { try { localStorage.setItem(STORE, JSON.stringify(x)); } catch { /* private mode */ } subs.forEach((f) => f()); };

export const mailOffered = () => isCloud;
export const mailOn = () => Boolean(load()?.on);
export function useMailOn(): boolean {
  const [on, setOn] = useState(mailOn);
  useEffect(() => { const f = () => setOn(mailOn()); subs.add(f); f(); return () => { subs.delete(f); }; }, []);
  return on;
}

type Me = { news: boolean; remind?: boolean; back?: boolean };
async function call(fn: string, args: Record<string, unknown>): Promise<Me | null> {
  const t = await accessToken();
  if (!t) return null;
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: API, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
const took = (r: Me, more: Partial<Kept> = {}) => { const me = authMe(); if (me) keep({ ...(load() ?? {}), id: me.id, on: Boolean(r.remind), news: Boolean(r.news), ...more }); };

const about = (s: Settings) => ({ lang: s.lang ?? (isEn ? 'en' : 'ru'), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, name: (s.name ?? '').trim().slice(0, 40), she: s.me === 'f' });
const wants = (s: Settings) => ({ back: s.reminders?.back !== false && s.reminders?.freq !== 'fri', friday: s.reminders?.friday !== false });

/** The switch for a signed-in person. `only`: Fridays alone, when that is what was asked. */
export async function mailRemind(on: boolean, s: Settings, today: string, src: 'sheet' | 'page' | 'nudge' | 'signin', only = false): Promise<boolean> {
  const w = only ? { back: false, friday: true } : { ...wants(s), friday: true };
  const r = await call('lm_mail_remind', { p: on ? { on, src, ...about(s), ...w, seen: today } : { on } });
  if (!r || typeof r.remind !== 'boolean') return false;
  took(r, on ? w : {});
  if (on) track('push', 'mail_yes');
  return r.remind === on;
}

/** «Писать тебе по пятницам?» after signing in (30.12.2026, mockup comeback/6-scenarii-karta.png approved): once for an
 *  account on this phone, never to someone who already gets letters, ticked «раз в месяц» or unsubscribed. */
const ASKED = 'lm.mailr.asked';
export async function mailAskDue(): Promise<boolean> {
  const me = authMe();
  if (!mailOffered() || !me || mailOn()) return false;
  try { if (localStorage.getItem(ASKED) === me.id || localStorage.getItem(WANT)) return false; } catch { return false; }
  const m = await mailMe();
  return Boolean(m) && !m!.news && !m!.remind && !m!.stopped;
}
export function mailAsked() { const me = authMe(); try { if (me) localStorage.setItem(ASKED, me.id); } catch { /* */ } }

/** «На почту»: signs in first when needed. The sign-in may reload the app, so the wish is kept for half an hour. */
export async function mailAsk(s: Settings, today: string, src: 'sheet' | 'page'): Promise<'ok' | 'no' | 'fail'> {
  track('push', 'mail_open');
  if (!authMe()) {
    try { localStorage.setItem(WANT, String(Date.now())); } catch { /* */ }
    const r = await askEmail('remind');
    if (!r?.signedIn) { try { localStorage.removeItem(WANT); } catch { /* */ } return 'no'; }
  }
  const ok = await mailRemind(true, s, today, src);
  try { if (ok) localStorage.removeItem(WANT); } catch { /* */ }
  return ok ? 'ok' : 'fail';
}

/** When the app is open: finishes a wish left by the sign-in, and once a day tells the letters that the person is here. */
export async function mailSync(s: Settings, today: string, other: boolean): Promise<void> {
  if (!mailOffered() || !authMe()) return;
  let want = 0;
  try { want = Number(localStorage.getItem(WANT)) || 0; } catch { /* */ }
  if (want) {
    try { localStorage.removeItem(WANT); } catch { /* */ }
    if (Date.now() - want < 30 * 60_000) { await mailRemind(true, s, today, 'sheet'); return; }
  }
  const was = load(), w = wants(s);
  const said = JSON.stringify([today, about(s), w, other]);
  if (was?.said === said) return;
  // «Только по пятницам» can be pressed in a letter: back and friday go up only when they were changed here.
  const p = { ...about(s), other, seen: today, ...(was?.back !== undefined && was.back !== w.back ? { back: w.back } : {}), ...(was?.friday !== undefined && was.friday !== w.friday ? { friday: w.friday } : {}) };
  const r = await call('lm_mail_remind', { p });
  if (r && typeof r.remind === 'boolean') took(r, { said, ...w });
}

// ───── «Сухур и ифтар на почту» (30.12.2026, mockup comeback/6-scenarii-karta.png): only the three letters of Ramadan ─────
// supabase/ramadan-letters.sql, components/RamadanMail.tsx. Its own consent: it does not turn on Fridays or anything else.
const RAM_WANT = 'lm.ram.want';
export const ramWant = (city: string) => { try { localStorage.setItem(RAM_WANT, JSON.stringify({ city, at: Date.now() })); } catch { /* */ } };
/** The wish left before the sign-in (Google and an older account reload the page). Read once, for half an hour. */
export function ramWanted(): string | null {
  try { const x = JSON.parse(localStorage.getItem(RAM_WANT) || 'null'); localStorage.removeItem(RAM_WANT); return x && Date.now() - x.at < 30 * 60_000 ? String(x.city) : null; } catch { return null; }
}
export async function mailRamadan(city: string, s: Settings): Promise<boolean> {
  const a = about(s);
  const r = await call('lm_mail_ramadan', { p: { city, lang: isEn ? 'en' : 'ru', tz: a.tz, name: a.name, ...(s.me ? { she: a.she } : {}) } }) as { ram?: string | null } | null;
  return typeof r?.ram === 'string';
}
