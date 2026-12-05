// «Делать вместе» (step 1 of the services' growth, mockup approved 05.12.2026): from a service (azkar first) one tap
// makes a small circle with a shared deed, or adds the deed to a circle I already have, and gives a personal link.
// The circle stays whole in the app; the service only starts it and invites.
// No new server table: the deed and the days each person did it travel in the member docs of the circle
// (like the weekly goal and challenges, src/cweek.ts). Only «did it today» is shared, never how much.
import type { AppState } from './types';
import type { Member } from './circle';
import { addDays } from './dates';
import { azkarOf } from './azkar';
import { cloudMe, cloudRpc, inviteLink, myCircles } from './cloud';
import { _t } from './i18n';

export type TgKind = 'azkar';
/** A shared deed: what, from which day, for how many days (0 = no end), who started it. */
export interface Together { k: TgKind; s: string; n: number; by?: string; at: string }
/** Days (last 31) each part of the deed was done: azkar m = morning, e = evening. */
export type TgDays = Record<string, string[]>;

export const TG_KINDS: Record<TgKind, { title: () => string; what: () => string; parts: { id: string; label: () => string; ic: string }[]; href: string; worship: boolean }> = {
  azkar: {
    title: () => _t("Азкары вместе"),
    what: () => _t("утренние и вечерние азкары"),
    parts: [{ id: 'm', label: () => _t("Утренние"), ic: '☀️' }, { id: 'e', label: () => _t("Вечерние"), ic: '🌙' }],
    href: '/azkar',
    worship: true,
  },
};
export const isTgKind = (k: unknown): k is TgKind => typeof k === 'string' && k in TG_KINDS;

const LS = 'lm.tg';
type Map_ = Record<string, Together>;
const read = (): Map_ => { try { return JSON.parse(localStorage.getItem(LS) || '{}') as Map_; } catch { return {}; } };
const write = (m: Map_) => { try { localStorage.setItem(LS, JSON.stringify(m)); } catch { /* */ } };

/** The deed I keep for a circle (set when I started it or joined by its link). */
export const myTogether = (code?: string | null): Together | null => (code ? read()[code] ?? null : null);
export function setTogether(code: string, t: Together | null) {
  const m = read();
  if (t) m[code] = t; else delete m[code];
  write(m);
}
/** Codes of my circles that have a deed. */
export const togetherCodes = () => Object.keys(read()).filter((c) => myCircles().some((x) => x.code === c));

/** The circle's deed: the newest one anybody set (mine counts too). */
export function tgOf(members: Member[], code?: string | null): Together | null {
  let best = myTogether(code);
  for (const m of members) if (m.tg && isTgKind(m.tg.k) && (!best || m.tg.at > best.at)) best = m.tg;
  return best;
}
/** Last day of the deed ('' when it has no end). */
export const tgEnd = (t: Together) => (t.n > 0 ? addDays(t.s, t.n - 1) : '');
/** Day number of the deed, 1-based. */
export function tgDay(t: Together, today: string): number {
  let n = 1;
  for (let d = t.s; d < today && n < 400; d = addDays(d, 1)) n++;
  return n;
}
export const tgOver = (t: Together, today: string) => t.n > 0 && today > tgEnd(t);

/** My days for the deed, last 31. */
export function tgDays(s: AppState, k: TgKind, today: string): TgDays {
  const from = addDays(today, -30);
  if (k === 'azkar') {
    const a = azkarOf(s);
    return { m: a.m.filter((d) => d >= from && d <= today).sort(), e: a.e.filter((d) => d >= from && d <= today).sort() };
  }
  return {};
}
export const tgHit = (m: Member | undefined, part: string, d: string) => Boolean(m?.td?.[part]?.includes(d));

/** What goes into my member doc of a circle with a deed. */
export function tgFields(s: AppState, members: Member[], code: string | null | undefined, today: string): { tg?: Together; td?: TgDays } {
  const t = tgOf(members, code);
  if (!t) return {};
  return { tg: t, td: tgDays(s, t.k, today) };
}

// ── The invite link ──
export function tgLink(code: string, t: Together): string {
  return inviteLink(code, { t: t.k, d: String(t.n), ts: t.s, ...(t.by ? { by: t.by.slice(0, 30) } : {}) });
}
/** The deed that came with an invite link (?t=…&d=…&s=…&by=…), kept until the person joins. */
export function pendingTogether(): Together | null {
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('c') && isTgKind(u.get('t'))) {
      const n = Math.max(0, Math.min(365, parseInt(u.get('d') || '7', 10) || 0));
      const s = /^\d{4}-\d{2}-\d{2}$/.test(u.get('ts') || '') ? u.get('ts')! : '';
      sessionStorage.setItem('lm.inviteTg', JSON.stringify({ k: u.get('t'), n, s, by: (u.get('by') || '').slice(0, 30), at: '' }));
    }
    const t = JSON.parse(sessionStorage.getItem('lm.inviteTg') || 'null');
    return t && isTgKind(t.k) ? (t as Together) : null;
  } catch { return null; }
}
/** After joining by the link: keep the deed for that circle. */
export function takePendingTogether(code: string, today: string) {
  const t = pendingTogether();
  try { sessionStorage.removeItem('lm.inviteTg'); } catch { /* */ }
  if (t) setTogether(code, { ...t, s: t.s || today, at: t.at || new Date().toISOString() });
}

// ── Keeping my days in circles that are not open right now ──
// The app writes my member doc only for the open circle. For other circles with a deed (and on the service's own
// page, where the app is not running) my doc there is read, the deed fields are merged in, and it is written back.
const SENT = 'lm.tg.sent';
type State = { docs: { coll: string; key: string; data: any }[] } | null;
export async function tgSync(s: AppState, today: string, skip?: string | null) {
  const me = cloudMe();
  if (!me) return;
  let sent: Record<string, string> = {};
  try { sent = JSON.parse(localStorage.getItem(SENT) || '{}'); } catch { /* */ }
  for (const code of togetherCodes()) {
    if (code === skip) continue;
    const t = myTogether(code)!;
    const fields = { tg: t, td: tgDays(s, t.k, today) };
    const key = JSON.stringify(fields);
    if (sent[code] === key) continue;
    try {
      const st = await cloudRpc<State>('lm_state', { p_uid: me.uid, p_token: me.token, p_code: code });
      if (!st) continue;
      const mine = st.docs.find((d) => d.coll === 'circle' && d.key === me.uid)?.data ?? { day: today, done: 0, total: 0, prayers: 0, ontime: 0 };
      // a newer deed set by someone else wins over mine
      const theirs = st.docs.filter((d) => d.coll === 'circle' && d.key !== me.uid && d.data?.tg?.at > t.at).map((d) => d.data.tg as Together).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (theirs && isTgKind(theirs.k)) { setTogether(code, theirs); fields.tg = theirs; fields.td = tgDays(s, theirs.k, today); }
      const ok = await cloudRpc<boolean>('lm_write', { p_uid: me.uid, p_token: me.token, p_code: code, p_coll: 'circle', p_data: { ...mine, ...fields, updated: new Date().toISOString() } });
      if (ok) sent[code] = JSON.stringify(fields);
    } catch { /* next time */ }
  }
  try { localStorage.setItem(SENT, JSON.stringify(sent)); } catch { /* */ }
}
