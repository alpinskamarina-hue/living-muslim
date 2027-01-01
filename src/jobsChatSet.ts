// The switch of the chat «Работа» (src/jobsChat.ts): apart, because it needs the professions, and the list of chats does not.
import { meRpc } from './cloud';
import type { Job } from './jobsRules';
import { readJobs, saveJobs, saveJobsPush, wishes, type JobsMine } from './jobs';
import { hasJobChat, putJobChat, type JChat } from './jobsChat';

const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
// The wishes the server has: sent again when the form changed, also when it changed without the internet.
const SENT = 'lm.jobChatA';
export const sentWishes = (m: JobsMine) => { try { localStorage.setItem(SENT, JSON.stringify(wishes(m))); } catch { /* */ } };
export const wishesSent = (m: JobsMine) => { try { return localStorage.getItem(SENT) === JSON.stringify(wishes(m)); } catch { return true; } };
/** Switches the chat on with the wishes of the form (and the best ads of now for an empty chat), or off. False: it did not work. */
export async function setJobChat(on: boolean, m: JobsMine, rows: Job[] = [], n = rows.length): Promise<boolean> {
  if (!(await hasJobChat())) return false;
  const a = wishes(m);
  if (on && !a) return false;
  const r = await meRpc<(JChat & { error?: string }) | null>('lm_job_chat_set', { p_on: on, p_a: on ? a : {}, p_tz: zone(), p_first: on && rows.length ? { k: 'first', n, rows: rows.slice(0, 3) } : null }).catch(() => undefined);
  if (r === undefined || r?.error) return false;
  putJobChat(r);
  sentWishes(m);
  return true;
}
/** «Не присылать» from the chat: the same switch as in «Работа». True: the wishes of the notifications changed too. */
export async function stopJobChat(): Promise<boolean | null> {
  const m = { ...readJobs(), morning: false, chat: false };
  if (!(await setJobChat(false, m))) return null;
  saveJobs(m);
  return saveJobsPush(m);
}
export async function dropJobChat(): Promise<boolean | null> {
  const ok = await meRpc<boolean>('lm_job_chat_del').catch(() => null);
  if (ok === null) return null;
  const m = { ...readJobs(), morning: false, chat: false };
  saveJobs(m); putJobChat(null);
  return saveJobsPush(m);
}
