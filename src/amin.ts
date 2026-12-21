// «Амин», the owner's assistant for the company mail (06.12.2026): data of «Штаб» → Амин (supabase/amin.sql) and
// his server actions (api/ask.js op 'amin' → api/_amin.js). A reply goes out only from the owner's «Отправить».
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type AminCat = 'spam' | 'service' | 'user' | 'owner' | 'info';
export type AminStatus = 'wait' | 'sent' | 'skip' | 'later' | 'done';
export interface AminMail {
  id: number; at: string; from_name: string; from_addr: string; to_addr: string; subject: string; body: string;
  cat: AminCat; tag: string; gist: string; why: string; susp: boolean; act: boolean; svc: string; lang: string;
  status: AminStatus; draft: string; draft_v: number; later_at: string | null; decided: string | null; moved: boolean; fb_id: number | null;
  /** 14.12: who closed it by himself (mail = answered in Zoho, repeat, amin, claude; back = the owner returned it) and why. */
  closed_by?: string; closed_note?: string;
}
export interface AminRules { spam?: 'self' | 'ask'; remind?: number; push?: boolean; on?: boolean }
export interface AminState {
  has_app: boolean; connected: boolean; email: string | null; from: string | null; since: string | null;
  rules: AminRules; st: { last?: string; error?: string; block?: string; n?: Record<string, number> };
  mails: AminMail[];
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

export async function aminOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'amin', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const aminLoad = (days = 7) => rpc<AminState | null>('lm_amin_state', { p_days: days });
export const aminApp = (id: string, secret: string) => rpc<boolean>('lm_amin_app', { p_id: id, p_secret: secret });
export const aminOff = () => rpc<boolean>('lm_amin_off');
export const aminRules = (r: AminRules) => rpc<AminRules>('lm_amin_rules', { p_rules: r });
export const aminAct = (id: number, act: 'skip' | 'later' | 'back' | 'done' | 'owner' | 'draft', text?: string) =>
  rpc<{ r: string }>('lm_amin_act', { p_id: id, p_act: act, p_text: text ?? null });

/** Letters that wait for the owner («Решить»). */
export const aminWaiting = (s: AminState | null) => (s?.mails ?? []).filter((m) => m.status === 'wait');

export const AMIN_REDIRECT = 'https://living-muslim.app/amin/zoho';
