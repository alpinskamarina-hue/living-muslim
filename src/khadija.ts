// «Хадиджа» (07.12.2026): the owner's own assistant and the secretary of «Штаб». Every push of the team goes through
// her (api/_khadija.js): urgent at once, the rest in two digests a day. Data: supabase/khadija.sql (lm_kh_state).
// Her settings live in hakim_settings.s.kh and are saved through lm_admin_hakim_set.
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type KhRuleKey = 'break' | 'crowd' | 'money_bad' | 'money_big' | 'spend' | 'security' | 'mail_vip' | 'safety' | 'answer' | 'investor' | 'founder' | 'tg_copy' | 'asst' | 'apply' | 'repeat';
export interface KhCfg { on: boolean; am: string; pm: string; empty: boolean; tg: boolean; fri: boolean; big: number; rules: Record<KhRuleKey, boolean>; /** «Одно решение в день» (20.12.2026): 1 = one in the morning, 3 = morning, 13:00 and evening, 0 = the list as before */ one?: 0 | 1 | 3 }
// The same as api/_khadija.js KH_DEFAULT.
export const KH_DEFAULT: KhCfg = {
  on: true, am: '08:00', pm: '20:00', empty: true, tg: false, fri: false, big: 100, one: 1,
  rules: { break: true, crowd: true, money_bad: true, money_big: true, spend: true, security: true, mail_vip: true, safety: true, answer: true, investor: true, founder: true, tg_copy: true, asst: true, apply: true, repeat: false },
};
export interface KhItem { id: number; agent: string; kind: string; title: string; body: string; url: string | null; at: string; sent: string | null; seen: string | null; digest: number | null }
export interface KhDigest { id: number; day: string; slot: 'am' | 'pm'; at: string; text: string; data: { wait?: Record<string, number>; total?: number; urgent?: number; done?: number; push?: string }; pushed: number }
export interface KhState { digests: KhDigest[]; items: KhItem[]; cfg: Partial<KhCfg> | null }

export const URGENT_KINDS = new Set(['break', 'security', 'crowd', 'money_bad', 'money_big', 'spend', 'mail_vip', 'safety', 'answer', 'investor', 'founder', 'asst', 'apply']);
export const khCfg = (c: Partial<KhCfg> | null | undefined): KhCfg => ({ ...KH_DEFAULT, ...(c || {}), rules: { ...KH_DEFAULT.rules, ...((c && c.rules) || {}) } });

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** An owner-only call for the push banner (src/push.ts ownerPushCheck / ownerPushOn). */
export const khCall = (fn: string, a: Record<string, unknown>) => rpc<unknown>(fn, a);

export const khLoad = () => rpc<KhState>('lm_kh_state');
/** He opened «Штаб»: the urgent pushes are seen, so «ещё раз через 30 минут» does not come. */
export const khSeen = () => rpc<number>('lm_kh_seen').catch(() => 0);
/** Save her whole settings (the server merges hakim_settings.s one level deep, so kh goes whole). */
export const khSave = (c: KhCfg) => rpc<{ kh?: Partial<KhCfg> }>('lm_admin_hakim_set', { p_settings: { kh: c } });

/** «Собрать сводку сейчас»: the digest of this half of the day (only on the main site: it needs the push secret). */
export async function khDigestNow(): Promise<{ ok: boolean; r?: string; error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/push-tick?hakim=digest', { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, r: String(j.r ?? '') } : { ok: false, error: String(j.error ?? r.status) };
}

export const AGENT_RU: Record<string, string> = { site: 'сайт', asst: 'Юсуф и Марьям', hakim: 'Хаким', khazin: 'Хазин', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', mentor: 'Наставник', rashid: 'Рашид', muhtasib: 'Мухтасиб', fb: 'Обращения', katiba: 'Марьям Катиба' };
export const hmAms = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
