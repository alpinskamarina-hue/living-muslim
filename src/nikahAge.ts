// Никах «Только 18+» (26.12.2026, макет nikah-age утверждён): the state of my check, the consent and the tasks, sending the
// three pictures, a call instead. Server: supabase/nikah-age.sql, api/_nkage.js. The pictures are never saved on the phone or by us.
import { useCallback, useEffect, useState } from 'react';
import { accessToken } from './auth';
import { cloudMe, meRpc, serverHas } from './cloud';
import { useIsAdmin } from './isAdmin';
import { LANG } from './i18n';

export type AgeTask = 'left' | 'right' | 'smile' | 'up' | 'mouth';
export interface NkAge {
  /** Switched on for everybody. Before that only the owner sees the check. */ on: boolean;
  ok: boolean; st: '' | 'second' | 'call' | 'desk_ok' | 'desk_no' | 'no'; why: '' | 'young' | 'mismatch' | 'bad' | 'fake' | 'choice';
  /** Until this day the profile stays visible without the mark. */ due: string | null;
  slot: string | null; left: number; /** A sister of the team calls. */ sis: boolean; slots: string[];
}
export type AgeRes = 'ok' | 'bad' | 'second' | 'signin' | 'old' | 'net';

/** null: nothing to show (the SQL is not run, the check is off, or not loaded yet). */
export function useNkAge(has: boolean) {
  const admin = useIsAdmin();
  const [a, setA] = useState<NkAge | null>(null);
  const load = useCallback(async () => {
    if (!has || !(await serverHas('lm_nikah_age', { p_uid: null, p_token: '' }))) return null;
    const x = await meRpc<NkAge | null>('lm_nikah_age').catch(() => null);
    if (x) setA(x);
    return x;
  }, [has]);
  useEffect(() => { void load(); }, [load]);
  return { age: a && (a.on || admin) ? a : null, test: Boolean(a && !a.on), load };
}

export const ageStart = () => meRpc<{ tasks?: AgeTask[]; error?: string } | null>('lm_nikah_age_start').catch(() => null);
export const ageCall = (slot: string, contact: string) => meRpc<string>('lm_nikah_age_call', { p_slot: slot, p_contact: contact }).catch(() => 'net');

async function send(body: Record<string, unknown>) {
  const t = await accessToken().catch(() => null);
  if (!t) return { status: 401, j: null };
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'nkage', ...body }) });
  return { status: r.status, j: await r.json().catch(() => null) };
}
export async function ageSend(shots: string[]): Promise<AgeRes> {
  const me = cloudMe();
  if (!me) return 'signin';
  try {
    const { status, j } = await send({ me: { uid: me.uid, token: me.token }, shots });
    if (status === 401) return 'signin';
    if (status === 409) return 'old';
    return j?.res === 'ok' || j?.res === 'bad' || j?.res === 'second' ? j.res : 'net';
  } catch { return 'net'; }
}
/** «Проба на себе» of the owner: what the model saw, nothing is written. */
export interface AgeTry { res: [string, string]; saw: { face: string; live: string; same: string; task1: boolean; task2: boolean; age_low: number; age: number; age_high: number } | null }
export async function ageTry(shots: string[], tasks: AgeTask[]): Promise<AgeTry | null> {
  try { const { status, j } = await send({ try: { tasks }, shots }); return status === 200 && j?.res ? j as AgeTry : null; } catch { return null; }
}
export const someTasks = (): AgeTask[] => [Math.random() < 0.5 ? 'left' : 'right', (['smile', 'up', 'mouth'] as const)[Math.floor(Math.random() * 3)]];

/** «пн, 28 дек., 19:00» in the time of this phone. */
export const slotText = (iso: string) => new Date(iso).toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** The call did not take place an hour after its time: another one may be chosen. */
export const slotPast = (iso: string | null) => Boolean(iso && Date.now() - Date.parse(iso) > 3600000);
