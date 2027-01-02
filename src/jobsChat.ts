// The chat «Работа» in «Круг → Чаты → Личные» (supabase/jobs-chat.sql, mockup approved 01.01.2027): the service writes what is new
// every morning, whether the phone allows notifications or not. Not a person: nobody answers there, and only its owner sees it.
import { useEffect, useState } from 'react';
import { cloudMe, isCloud, meRpc, serverHas } from './cloud';
import type { Job } from './jobsRules';
import type { JaInfo } from './jobAgent';

/** first, day: vacancies. The others are of the helper (src/jobAgent.ts) and carry the vacancy they are about, if it is known. */
export interface JBody { k: 'first' | 'day' | 'sent' | 'reply' | 'answered' | 'quiet' | 'eve' | 'hour' | 'near'; n: number; /** how far the round looked */ km?: number; rows: Job[]; app?: number | null; mail?: number; via?: 'mail' | 'site'; talk?: string | null; info?: JaInfo; files?: number }
export interface JMsg { id: number; at: string; b: JBody }
export interface JChat { on: boolean; unread: number; msgs: JMsg[] }

const KEY = 'lm.jobChat';
/** The last known chat of this very account, so that the list and the badge draw at once. */
function kept(): JChat | null { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.uid === cloudMe()?.uid ? (v.c as JChat) : null; } catch { return null; } }
let cur: JChat | null | undefined, of: string | undefined; // whose it is: another account on this phone starts anew
const subs = new Set<() => void>();
export function putJobChat(c: JChat | null) {
  cur = c; of = cloudMe()?.uid;
  try { if (c) localStorage.setItem(KEY, JSON.stringify({ uid: cloudMe()?.uid, c })); else localStorage.removeItem(KEY); } catch { /* full: only memory */ }
  subs.forEach((f) => f());
}
export function jobChatNow(): JChat | null { const me = cloudMe()?.uid; if (cur === undefined || of !== me) { of = me; cur = me ? kept() : null; } return cur; }

export const hasJobChat = () => (isCloud && cloudMe() ? serverHas('lm_job_chat', { p_uid: null, p_token: '' }) : Promise.resolve(false));
/** Is there a place on the server for the chat? Does not ask who the person is. */
export const jobChatReady = () => (isCloud ? serverHas('lm_job_chat', { p_uid: null, p_token: '' }) : Promise.resolve(false));
/** Asks the server. undefined: no connection or not there yet, what was known stays. */
export async function loadJobChat(): Promise<JChat | null | undefined> {
  if (!(await hasJobChat())) return undefined;
  const c = await meRpc<JChat | null>('lm_job_chat').catch(() => undefined);
  if (c !== undefined) putJobChat(c);
  return c;
}
/** always: also when this phone knows of no chat (the list of chats); else only who has one is asked about every minute. */
export function useJobChat(always = false): JChat | null {
  const [, draw] = useState(0);
  useEffect(() => {
    const f = () => draw((n) => n + 1);
    subs.add(f);
    const look = () => { if (document.visibilityState === 'visible' && (always || jobChatNow())) void loadJobChat(); };
    look();
    const t = window.setInterval(() => { if (jobChatNow()) look(); }, 60000);
    document.addEventListener('visibilitychange', look);
    return () => { subs.delete(f); clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, [always]);
  return jobChatNow();
}

export async function seenJobChat() {
  const c = jobChatNow(), id = c?.msgs[c.msgs.length - 1]?.id;
  if (!c?.unread || !id) return;
  putJobChat({ ...c, unread: 0 });
  await meRpc('lm_job_chat_seen', { p_id: id }).catch(() => {});
}
// From the chat into the service and back (App.tsx listens).
const GO = 'lm.jobsGo';
/** post: from a digest of «Работа по миру» («Назад» goes there); like: ads like this closed one. */
export type JobsGo = { v: 'ad'; j: Job; post?: number } | { v: 'like'; j: Job; post?: number } | { v: 'form' } | { v: 'main' } | { v: 'agent' } | { v: 'prep'; ad: { id?: string; t: string; c: string; x: string; l?: string; j?: Job } };
export function openJobs(x: JobsGo) { try { sessionStorage.setItem(GO, JSON.stringify(x)); } catch { /* */ } window.dispatchEvent(new Event('lm-jobs-open')); }
export function takeJobsGo(): JobsGo | null { try { const v = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); return v ? (JSON.parse(v) as JobsGo) : null; } catch { return null; } }
const CH = 'lm.jobChatGo';
export function openJobChat() { try { sessionStorage.setItem(CH, '1'); } catch { /* */ } window.dispatchEvent(new Event('lm-jobchat-open')); }
export const askedJobChat = () => { try { return Boolean(sessionStorage.getItem(CH)); } catch { return false; } };
export const doneJobChat = () => { try { sessionStorage.removeItem(CH); } catch { /* */ } };
