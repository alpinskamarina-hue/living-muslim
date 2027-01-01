// Штаб → «Аналитика» и «Пользователи» (07.12.2026). Server side: supabase/hq-users.sql — rights are checked there:
// numbers for the super-admin and for people of the team with «stats»; the list of people for the super-admin only.
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export async function hqRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (r.status === 204 ? null : await r.json()) as T;
}

const rpc = hqRpc;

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


/** «Пользователи» with more about people (supabase/hq-users-more.sql). Before that SQL the old list answers: `old`. */
export type Step2 = 'code' | 'nick' | 'circle' | 'install' | 'remind' | 'done' | '';
export interface Person2 extends Omit<Person, 'city' | 'seen'> { seen: string | null; inn: boolean; country: string; src: string; lang: string; step: Step2 }
export type Filter2 = Filter | 'in' | 'nocode' | 'nonick' | 'nocircle' | 'away' | 'sis' | 'bro';
export interface People2 {
  old?: boolean; total: number; counts: Partial<Record<Filter2, number>>; rows: Person2[];
  tiles?: { all: number; inn: number; nocode: number; week: number; old: number; back: number }; ccs?: KN[]; srcs?: KN[];
}
export async function hqPeople(q: string, f: Filter2, cc: string, src: string, offset = 0): Promise<People2 | null> {
  try { return await rpc<People2>('lm_hq_people', { p_q: q, p_filter: f, p_cc: cc, p_src: src, p_limit: 50, p_offset: offset }); } catch (e) {
    if ((e as Error).message !== '404') throw e;
    const was: Filter[] = ['all', 'new', 'google', 'email', 'news', 'blocked', 'guests'];
    const d = await hqUsers(q, was.find((x) => x === f) ?? 'all', 50, offset);
    return d && { old: true, total: d.total, counts: d.counts, rows: d.rows.map((r) => ({ ...r, inn: true, country: '', src: '', lang: '', step: '' })) };
  }
}
export interface Portrait { n: number; src: KN[]; cc: KN[]; sex: KN[]; lang: KN[]; way: { mail: number; code: number; nick: number; circle: number; old: number; back: number } }
export const hqPortrait = () => rpc<Portrait>('lm_hq_portrait');

export interface Card {
  key: string; email: string | null; nick: string | null; name: string; city: string; gender: string; provider: Provider; pw: boolean;
  created: string; last_in: string | null; seen: string | null; banned: string | null; lang: string | null;
  mail: { news: boolean; news_at: string | null; why: string } | null;
  consent: { ver: string; faith: boolean; at: string } | null;
  circles: { code: string; kind: string; title: string; owner: boolean; n: number; joined: string }[];
  reports: { dm: number; chat: number; posts: number; stories: number };
  // hq-users-more.sql. known: the phone has told about the account at least once.
  more?: boolean; inn?: boolean; country?: string; src?: string; device?: string; installed?: boolean | null; remind?: boolean; known?: boolean; step?: Step2;
}
export const hqUser = (key: string) => rpc<Card>('lm_hq_person', { p_key: key }).catch((e) => { if ((e as Error).message !== '404') throw e; return rpc<Card>('lm_hq_user', { p_key: key }); });
export const hqBlock = (key: string, days: number, reason = '') => rpc<{ ok?: boolean; banned?: string | null; error?: string; msg?: string }>('lm_hq_user_block', { p_key: key, p_days: days, p_reason: reason });
export type Why = 'gdpr' | 'rules' | 'robot';
export const hqDelete = (key: string, reason: Why, confirm: string) => rpc<{ ok?: boolean; error?: string; msg?: string }>('lm_hq_user_delete', { p_key: key, p_reason: reason, p_confirm: confirm });
export const hqNewsEmails = () => rpc<{ email: string; since: string | null; nick: string | null; name: string }[]>('lm_hq_news_emails');
