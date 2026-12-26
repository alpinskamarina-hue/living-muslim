// The person's side of «Рост Никаха» (26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён): where the
// profile came from, signing up for a meeting, the story of a pair, «Ручаюсь». Server: supabase/nikah-grow.sql.
import { useEffect, useState } from 'react';
import { cloudMe, cloudRpc, isCloud, meRpc, serverHas } from './cloud';
import { LANG } from './i18n';
import type { NkMine } from './nikah';
import { getK, setK } from './nikahShare';

let readyP: Promise<boolean> | null = null;
/** true once nikah-grow.sql is in the base. */
export function useNikahGrowReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (isCloud) void (readyP ??= serverHas('lm_nikah_stories', {})).then(setOk); }, []);
  return ok;
}

// public/hit.js writes the mark of the link a person came by («p:amina», «m:<code>», «s12», «r:t.me», «a») and the time.
export const SRC = 'lm.nk.src', SRC_DAYS = 30;
export function srcOf(raw: string, now = Date.now()): string {
  const [s, t] = raw.split('|');
  return s && now - Number(t || 0) < SRC_DAYS * 86400000 ? s : '';
}
/** Once the profile exists: remember its source. The server takes it once, and only for a profile made in the last two days. */
export function useNkSrc(mine: NkMine | null) {
  const ready = useNikahGrowReady();
  useEffect(() => {
    const raw = getK(SRC);
    if (!ready || !raw || !mine?.data.age) return;
    const s = srcOf(raw);
    if (!s) { setK(SRC, ''); return; }
    void meRpc<boolean>('lm_nikah_src', { p_src: s }).then(() => setK(SRC, '')).catch(() => { /* next time */ });
  }, [ready, mine?.data.age]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ===== a meeting for sisters =====
export interface NkMeetPage { state: 'ok' | 'over'; title: string; about: string; host: string; guest: string; at: string; tz: string; dur: number; mine: boolean; open: boolean }
export type NkMeetSt = NkMeetPage | { state: 'off'; title: string } | { state: 'none' };
export const meetPage = (code: string): Promise<NkMeetSt | 'net'> =>
  (cloudMe() ? meRpc<NkMeetSt>('lm_nikah_meet_page', { p_code: code }) : cloudRpc<NkMeetSt>('lm_nikah_meet_page', { p_code: code })).then((x) => x ?? 'net').catch(() => 'net' as const);
export const phoneTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
export type MeetSign = 'ok' | 'auth' | 'over' | 'sisters' | 'contact' | 'many' | 'net';
export const meetSign = (code: string, q: string) => meRpc<MeetSign>('lm_nikah_meet_sign', { p_code: code, p_q: q, p_lang: LANG, p_tz: phoneTz() }).catch(() => 'net' as const);
export const meetLeave = (code: string) => meRpc<boolean>('lm_nikah_meet_leave', { p_code: code }).catch(() => false);
export const meetGo = (code: string) => meRpc<string>('lm_nikah_meet_go', { p_code: code }).then((x) => x || '').catch(() => '');

// ===== the page of a partner: only the numbers of the link =====
export interface NkPartnerPage { name: string; slug: string; opens: number; made: number }
export const partnerPage = (key: string) => cloudRpc<NkPartnerPage | null>('lm_nikah_partner', { p_key: key });

// ===== the story of a pair =====
export interface NkMyStory { id: number; st: 'ask' | 'draft' | 'read' | 'out'; yes: boolean | null; ok: boolean; t: string; mine: boolean }
export const myStory = () => meRpc<NkMyStory | null>('lm_nikah_story').catch(() => null);
export const storyAct = (act: 'yes' | 'no' | 'ok' | 'edit' | 'off', t = '') => meRpc<string>('lm_nikah_story_act', { p_act: act, p_t: t }).catch(() => 'net');

// ===== «Ручаюсь» =====
export type Vouched = Record<string, { n: number; me: boolean }>;
export const vouched = () => meRpc<{ uid: string; n: number; me: boolean }[] | null>('lm_nikah_vouched').then((l) => Object.fromEntries((l ?? []).map((x) => [x.uid, { n: x.n, me: x.me }])) as Vouched).catch(() => ({} as Vouched));
