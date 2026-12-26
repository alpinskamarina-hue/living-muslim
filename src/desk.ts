// The room of the owner and a person of the team (26.12.2026, макет /mnt/project-files/karina-hq/mockup.png утверждён):
// chat, questions with an answer, tasks; the desk of Никах without names. Base: supabase/karina-hq.sql.
import { accessToken } from './auth';
import { adminCall } from './isAdmin';

export interface DeskRef { k: 'safir' | 'nikah'; id: string; t: string }
export interface DeskMsg { id: number; own: boolean; kind: 'msg' | 'ask'; body: string; ref: DeskRef | null; ans: 'yes' | 'no' | 'text' | null; ans_text: string; ans_at: string | null; seen: string | null; ans_seen: string | null; created: string }
export interface DeskTask { id: number; own: boolean; t: string; due: string | null; done: string | null; created: string }
export interface DeskState { member: string; name: string; unread: number; msgs: DeskMsg[]; tasks: DeskTask[] }
export interface DeskAsk { id: number; member: string; name: string; body: string; ref: DeskRef | null; created: string }
export interface DeskInbox { asks: DeskAsk[]; unread: Record<string, number> }

/** One push for a message or an answer. The text is already saved: a failed push loses nothing. */
async function ping(id: number) {
  try {
    const t = await accessToken();
    await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'desk', act: 'ping', id }) });
  } catch { /* */ }
}

/** member: whose room (the owner); null: my own room (a person of the team). */
export const deskGet = (member: string | null) => adminCall<DeskState>('lm_desk_get', { p_member: member });
export async function deskSay(member: string | null, body: string, kind: 'msg' | 'ask' = 'msg', ref: DeskRef | null = null): Promise<boolean> {
  const r = await adminCall<{ id?: number; error?: string }>('lm_desk_say', { p_member: member, p_body: body, p_kind: kind, p_ref: ref }).catch(() => null);
  if (!r?.id) return false;
  void ping(r.id);
  return true;
}
export async function deskAnswer(id: number, ans: 'yes' | 'no' | 'text', text = ''): Promise<boolean> {
  const ok = await adminCall<boolean>('lm_desk_answer', { p_id: id, p_ans: ans, p_text: text }).catch(() => false);
  if (ok) void ping(id);
  return Boolean(ok);
}
export const deskSeen = (member: string | null) => adminCall<boolean>('lm_desk_seen', { p_member: member }).catch(() => false);
export const deskTask = (member: string | null, act: 'add' | 'done' | 'undone' | 'del', x: { id?: number; t?: string; due?: string | null }) =>
  adminCall<{ id?: number; error?: string }>('lm_desk_task', { p_member: member, p_act: act, p_id: x.id ?? null, p_t: x.t ?? '', p_due: x.due || null }).catch(() => null);
export const deskInbox = () => adminCall<DeskInbox>('lm_desk_inbox', {});

/** src/push.ts (ownerPushCheck, ownerPushOn) asks these two of the owner's base; a person of the team has their own. */
export async function deskPushCall(fn: string, a: Record<string, unknown>): Promise<unknown> {
  const r = await adminCall<string>('lm_desk_push', { p_endpoint: a.p_endpoint, p_on: fn === 'lm_admin_hakim_has_sub' ? null : true });
  return fn === 'lm_admin_hakim_has_sub' ? r === 'ok' : r;
}

// ===== Никах =====
export interface NkItem { id: number; src: 'nikah' | 'nikah_rep'; label: string; did: string; propose: string; created: string; g: string | null; age: string | null; country: string | null; t: string; reason: string; note: string; fix: string; pic: string | null }
export interface NkDesk { shown: number; shown_f: number; shown_m: number; new7: number; ok7: number; fix7: number; rep7: number; own: number; items: NkItem[] }
export const nkDesk = () => adminCall<NkDesk>('lm_nk_desk_state', {});
export const nkDecide = (id: number, act: 'ok' | 'fix' | 'warn' | 'restore', note = '') => adminCall<{ ok?: boolean; error?: string }>('lm_nk_desk_decide', { p_id: id, p_act: act, p_note: note });
