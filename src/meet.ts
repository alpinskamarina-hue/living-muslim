// «Встреча голосом» (27.12.2026): when the app opens, the person's own assistant says «Ас-саляму алейкум» and talks by voice
// (the talk itself: src/live.ts).
// For now only for Ильгиз (Хадиджа) and Карина (Марьям): the server decides (api/_meet.js), the device only remembers the answer.
import { accessToken, authMe } from './auth';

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
