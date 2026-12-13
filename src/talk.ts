// The AI partner of the English mini-app (api/_talk.js through api/ask.js op 'talk'): the talk itself stays on the phone.
import { accessToken } from './auth';
import { LANG } from './i18n';
import type { Sit } from './course/enTalk';

export type Fix = { wrong?: string; right: string; why?: string };
export type TMsg = { role: 'user' | 'assistant'; text: string; ru?: string; fix?: Fix; heard?: boolean };
export type TalkAnswer = { text: string; ru: string; fix?: Fix; hints?: string[]; end?: boolean; summary?: { did: string; ok: number; total: number; tips: { en: string; note: string }[] } };

export async function talkTurn(sit: Sit, who: 'adam' | 'sara', msgs: TMsg[], exam: boolean, goals: string[] | undefined): Promise<TalkAnswer | { error: string }> {
  const token = await accessToken().catch(() => null);
  if (!token) return { error: 'signin' };
  try {
    const body = { op: 'talk', lang: LANG, who, exam, goals, sit: { day: sit.i + 1, t: sit.t, goal: sit.goal, role: sit.role, p: sit.p }, msgs: msgs.slice(-16).map((m) => ({ role: m.role, text: m.text })) };
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return { error: 'limit' };
    if (r.status === 401) return { error: 'signin' };
    if (!r.ok) return { error: j.error || 'net' };
    return j as TalkAnswer;
  } catch { return { error: 'net' }; }
}
