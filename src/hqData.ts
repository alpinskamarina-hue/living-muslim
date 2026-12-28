// Штаб → «Аналитика» и «Пользователи» (07.12.2026). Server side: supabase/hq-users.sql — rights are checked there:
// numbers for the super-admin and for people of the team with «stats»; the list of people for the super-admin only.
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (r.status === 204 ? null : await r.json()) as T;
}

export type KN = { k: string; n: number };
/** -1 = fewer than 5 (hidden from everybody but the super-admin). */
export interface Stats {
  from: string; days: number; ccs: string[] | null; super: boolean; mine: string[] | null;
  visitors: number; visitors_prev: number; app: number; new_visitors: number; returning: number; active7: number;
  accounts: number | null; accounts_prev: number | null; accounts_total: number | null; mails: number | null; guests_total: number | null; news_total: number | null;
  series: { d: string; v: number; l?: number; s: number | null }[];
  // supabase/visits-live.sql (25.12.2026): living people, what was set aside, countries by the phone's clock.
  live?: number; live_prev?: number; accounts_ok?: number | null;
  bots?: { n: number; why: KN[]; places: KN[] };
  tz?: { n: number; vpn: number; rows: { k: string; n: number; i: number }[] };
  countries: (KN & { l?: number })[]; cities: KN[]; refs: KN[]; devices: KN[]; langs: KN[]; sections: KN[]; services: KN[];
}
/** Robots recognised by now leave first (supabase/visits-net.sql). The numbers come even if that did not work. */
export const hqStats = async (days: number, cc: string | null) => {
  await rpc('lm_hq_sweep').catch(() => null);
  return rpc<Stats>('lm_hq_stats', { p_days: days, p_cc: cc });
};

/** «Сейчас в приложении» (supabase/online.sql). hours: the most people at one moment in each hour, null for several countries. */
export interface Online { n: number; site: number; last: string | null; secs: KN[]; countries: KN[]; hours: { h: string; n: number }[] | null }
export const hqOnline = (cc: string | null) => rpc<Online>('lm_hq_online', { p_cc: cc });

/** «Источники и сервисы» (supabase/funnel.sql): c came, o opened a service, a has an account, t started the free days, y paid. */
export interface Way { c: number; o: number; a: number; t: number; y: number }
export interface Funnel {
  from: string; all: Way; paid: number; groups: Record<string, number>;
  src: (Way & { kind: string; key: string; name: string | null; posts: number | null })[];
  svc: (Way & { id: string })[];
  cross: (Way & { id: string; kind: string })[];
  mail?: { key: string; c: number }[];
}
export const hqFunnel = (days: number) => rpc<Funnel>('lm_admin_funnel', { p_days: days });

export type Provider = 'google' | 'email' | 'guest';
export interface Person { key: string; email: string | null; nick: string | null; name: string; city: string; gender: string; provider: Provider; created: string; seen: string; news: boolean; banned: string | null }
export type Filter = 'all' | 'new' | 'google' | 'email' | 'news' | 'blocked' | 'guests';
export interface People { total: number; counts: Record<Filter, number>; rows: Person[] }
export const hqUsers = (q: string, filter: Filter, limit = 50, offset = 0) => rpc<People>('lm_hq_users', { p_q: q, p_filter: filter, p_limit: limit, p_offset: offset });

export interface Card {
  key: string; email: string | null; nick: string | null; name: string; city: string; gender: string; provider: Provider; pw: boolean;
  created: string; last_in: string | null; seen: string | null; banned: string | null; lang: string | null;
  mail: { news: boolean; news_at: string | null; why: string } | null;
  consent: { ver: string; faith: boolean; at: string } | null;
  circles: { code: string; kind: string; title: string; owner: boolean; n: number; joined: string }[];
  reports: { dm: number; chat: number; posts: number; stories: number };
}
export const hqUser = (key: string) => rpc<Card>('lm_hq_user', { p_key: key });
export const hqBlock = (key: string, days: number, reason = '') => rpc<{ ok?: boolean; banned?: string | null; error?: string; msg?: string }>('lm_hq_user_block', { p_key: key, p_days: days, p_reason: reason });
export type Why = 'gdpr' | 'rules' | 'robot';
export const hqDelete = (key: string, reason: Why, confirm: string) => rpc<{ ok?: boolean; error?: string; msg?: string }>('lm_hq_user_delete', { p_key: key, p_reason: reason, p_confirm: confirm });
export const hqNewsEmails = () => rpc<{ email: string; since: string | null; nick: string | null; name: string }[]>('lm_hq_news_emails');
