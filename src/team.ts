// «Штаб» команды (07.12.2026): living-muslim.app/hq, супер-админ и роли живых людей. Server side: supabase/team.sql
// (rights are checked there, by _lm_can, not by this file). Here: the calls, the sections, the ready-made roles.
import { accessToken, authMe, fetchT, renewToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type Role = 'super' | 'country' | 'mod' | 'journalist' | 'marketer' | 'smm' | 'dev' | 'custom';
export type Lvl = 'none' | 'view' | 'ask' | 'do';
export type Perms = Partial<Record<string, Lvl>>;

export interface Me { fresh: boolean; move?: boolean | { to: string; at: string } | null; email?: string; name?: string; role?: Role; countries?: string[]; perms?: Perms; until?: string | null }
export interface Member { email: string; name: string; role: Role; countries: string[]; perms: Perms; active: boolean; until: string | null; invited_at: string; joined_at: string | null; seen_at: string | null; note: string; nick: string | null }
export interface LogRow { id: number; at: string; actor: string; actor_name: string; kind: string; what: string; target: string; country: string; undone_at: string | null; undone_by: string | null; can_undo: boolean }

/** Sections of the Штаб a person can get. Money, roles, deleting data and the working database are never on this list. */
export const SECTIONS: { k: string; name: string; hint: string; full?: true }[] = [
  // full: the section is a working room, opened whole or not at all (supabase/karina-hq.sql)
  { k: 'safir', name: 'Соцсети (кабинет Сафира)', hint: 'весь кабинет: пишет и публикует', full: true },
  { k: 'nikahdesk', name: 'Никах с Мухтасибом', hint: 'анкеты без имён и контактов, напоминания, вопросы людей; открывай после подписи о защите данных', full: true },
  { k: 'reports', name: 'Жалобы, круги и посты', hint: 'скрыть пост, разобрать жалобу' },
  { k: 'guides', name: 'Гиды и учительницы', hint: 'проверить документы; значок ставит супер-админ' },
  { k: 'nikah', name: 'Никах', hint: 'жалобы на анкеты' },
  { k: 'halal', name: 'Халяль-знаки', hint: 'проверка знаков' },
  { k: 'mosques', name: 'Мечети', hint: 'поправки времени и адресов' },
  { k: 'news', name: 'Новости (Хабар)', hint: 'новости уммы' },
  { k: 'blog', name: 'Блог', hint: 'статьи и комментарии' },
  { k: 'circle', name: 'Главный круг (Катиба)', hint: 'посты Living Muslim' },
  { k: 'marketing', name: 'Башир, лендинг, SEO', hint: 'тексты, страницы городов' },
  { k: 'stats', name: 'Аналитика без имён', hint: 'цифры без почт и имён' },
  { k: 'tech', name: 'Хаким: ошибки и сервисы', hint: 'для программиста' },
];
export const NEVER = 'деньги и выплаты · выдача ролей · удаление данных людей · рабочая база и ключи · настройки супер-админа';

export const ROLES: Record<Exclude<Role, 'super'>, { name: string; about: string; country: boolean; perms: Perms }> = {
  country: { name: 'Админ страны', about: 'Своя страна: жалобы, круги, гиды и учительницы, мечети, новости, статистика', country: true,
    perms: { reports: 'do', guides: 'ask', nikah: 'do', halal: 'do', mosques: 'do', news: 'ask', stats: 'view' } },
  mod: { name: 'Модератор', about: 'Только жалобы: скрыть пост, разобрать жалобу', country: true, perms: { reports: 'do' } },
  journalist: { name: 'Журналист', about: 'Новости, блог, главный круг. Публикует после твоего «утверждаю»', country: false,
    perms: { news: 'ask', blog: 'ask', circle: 'view', stats: 'view' } },
  marketer: { name: 'Маркетолог', about: 'Башир, лендинг и SEO-страницы, аналитика без имён', country: false, perms: { marketing: 'ask', stats: 'view' } },
  smm: { name: 'Соцсети и Никах', about: 'Весь кабинет Сафира: пишет и публикует посты. Никах с Мухтасибом включи отдельно, после подписи о защите данных', country: false, perms: { safir: 'do' } },
  dev: { name: 'Программист', about: 'В Штабе только ошибки Хакима. Код — через GitHub и тестовую базу', country: false, perms: { tech: 'view' } },
  custom: { name: 'Своя роль', about: 'Разделы галочками', country: false, perms: {} },
};
export const roleName = (r: Role) => (r === 'super' ? 'Супер-админ' : ROLES[r]?.name ?? r);

export const COUNTRIES = ['DE', 'NL', 'BE', 'FR', 'GB', 'RU', 'TR', 'KZ', 'UZ', 'AE', 'SA', 'US'];
export const flag = (cc: string) => (/^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐');
let regions: Intl.DisplayNames | null = null;
try { regions = new Intl.DisplayNames(['ru'], { type: 'region' }); } catch { /* old browser */ }
export const countryName = (cc: string) => regions?.of(cc) ?? cc;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

/** A rough name of this device for the journal («iPhone · Safari»), no ids. */
export function deviceName(): string {
  const u = navigator.userAgent;
  const os = /iphone/i.test(u) ? 'iPhone' : /ipad/i.test(u) ? 'iPad' : /android/i.test(u) ? 'Android' : /mac os/i.test(u) ? 'Mac' : /windows/i.test(u) ? 'Windows' : 'Linux';
  const br = /edg\//i.test(u) ? 'Edge' : /chrome|crios/i.test(u) ? 'Chrome' : /firefox|fxios/i.test(u) ? 'Firefox' : /safari/i.test(u) ? 'Safari' : 'браузер';
  return `${os} · ${br}`;
}

let myName = '';
/** The name of the person of the team who is here now (own posts of Сафир are signed with it). */
export const teamName = () => myName;
/** null = the server itself said «not in the team» (or signed out). 'nosql' = team.sql not run yet.
 *  'net' = no answer: nothing is known about the rights, so never show «Нет доступа» for it (28.12.2026). */
export async function teamMe(): Promise<Me | null | 'nosql' | 'net'> {
  const ask = (t: string) => fetchT(`${SB}/rest/v1/rpc/lm_team_me`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_dev: deviceName() }) });
  const none = () => (authMe() ? 'net' : null);
  try {
    let t = await accessToken();
    if (!t) return none();
    let r = await ask(t);
    if (r.status === 401) { t = await renewToken(t); if (!t) return none(); r = await ask(t); }
    if (r.status === 404) return 'nosql';
    if (!r.ok) return 'net';
    const m = (await r.json()) as Me | null;
    myName = m?.name || '';
    return m;
  } catch { return 'net'; }
}
export const teamList = () => rpc<Member[]>('lm_team_list');
export const teamPut = (p: { who: string; name: string; role: Role; countries: string[]; perms: Perms; days: number; note?: string }) =>
  rpc<{ email?: string; new?: boolean; error?: string }>('lm_team_put', { p_who: p.who, p_name: p.name, p_role: p.role, p_countries: p.countries, p_perms: p.perms, p_days: p.days, p_note: p.note ?? '' });
export const teamSwitch = (email: string, on: boolean) => rpc<boolean>('lm_team_switch', { p_email: email, p_on: on });
export const teamFreeze = () => rpc<number>('lm_team_freeze');
export const teamJournal = (limit = 150, kind: string | null = null) => rpc<LogRow[]>('lm_team_journal', { p_limit: limit, p_kind: kind });
export const teamUndo = (id: number) => rpc<boolean>('lm_team_undo', { p_id: id });
export const moveStart = (to: string) => rpc<{ ok?: boolean; error?: string }>('lm_team_move_start', { p_to: to });
export const moveCancel = () => rpc<boolean>('lm_team_move_cancel');
export const moveAccept = () => rpc<boolean>('lm_team_move_accept');

/** The invitation letter (Brevo), sent by the server only right after the super-admin invited this email. */
export async function inviteMail(email: string): Promise<boolean> {
  const t = await accessToken();
  if (!t) return false;
  try {
    const r = await fetch('/api/invest?op=teaminvite', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const j = await r.json().catch(() => ({}));
    return Boolean(j.sent);
  } catch { return false; }
}

/** A person of the team who is not the super-admin: remembered by the Штаб page, so the app can show its «Штаб» button. */
const TEAM_KEY = 'lm.team';
export function rememberTeam(on: boolean) { try { if (on) localStorage.setItem(TEAM_KEY, '1'); else localStorage.removeItem(TEAM_KEY); } catch { /* */ } }
export function inTeamCached(): boolean { try { return localStorage.getItem(TEAM_KEY) === '1'; } catch { return false; } }
