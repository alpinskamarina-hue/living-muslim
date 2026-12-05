import { useEffect, useState } from 'react';
import { isCloud, meRpc, serverHas, cloudMe } from './cloud';
import { _t, LANG } from './i18n';
import { COUNTRIES } from './places';
import { show } from './nikahOpen';

// «Никах через свои круги»: a short profile without photo or contacts, seen only by chosen circles and trusted people;
// proposals come through someone who knows a family and asked them first; families talk through the wali.
// Server: supabase/nikah.sql. Until it is run, every nikah screen stays hidden.

export interface NkData {
  /** By choice (05.12.2026, Nasim): a first name or nothing; without it the profile is «Сестра, 31». */
  name?: string;
  age?: string; country?: string; city?: string; prayer?: string; madhab?: string; kids?: string; move?: string; work?: string;
  // v2 (05.12.2026, supabase/nikah-open.sql): a deeper profile and «Кого ищу». Choices are kept as codes (see nikahOpen.ts).
  height?: string; marital?: string; have?: string; origin?: string; langs?: string; quran?: string; dress?: string; edu?: string; traits?: string;
  wAgeFrom?: string; wAgeTo?: string; wDist?: string; wValues?: string; wKids?: string; wWork?: string; wPoly?: string; wChild?: string;
}
export interface NkMine {
  gender: 'm' | 'f'; data: NkData; about: string; circles: string[]; shared: { uid: string; name: string; nick: string | null }[];
  wali: string | null; wali_name: string | null; wali_rel: string; wali_ok: boolean; active: boolean;
}
export interface NkWard { uid: string; name: string; gender: 'm' | 'f'; data: NkData; about: string; rel: string; ok: boolean }
export type NkStatus = 'new' | 'interested' | 'contacts' | 'meet' | 'done' | 'declined';
export interface NkProp { id: string; to: string; to_name: string; from_name: string; code: string; data: NkData; note: string; status: NkStatus; created: string; contact: string }
export interface NkSent { id: string; to_name: string; status: NkStatus; created: string }
export interface NkMe { mine: NkMine | null; wards: NkWard[]; inbox: NkProp[]; sent: NkSent[] }
export interface NkCard { uid: string; name: string; color: string; gender: 'm' | 'f'; data: NkData; about: string; wali_rel: string; wali_name: string; props: number; sent: boolean }
export interface NkPerson { uid: string; name: string; nick: string | null; color: string }

export const FIELDS: { k: keyof NkData; label: string; opts?: string[]; ph?: string }[] = [
  { k: 'age', label: _t("Возраст"), ph: '27' },
  { k: 'country', label: _t("Страна") },
  { k: 'city', label: _t("Город"), ph: _t("Амстердам") },
  { k: 'prayer', label: _t("Намаз"), opts: [_t("5 раз в день"), _t("стараюсь 5 раз"), _t("начинаю")] },
  { k: 'madhab', label: _t("Мазхаб"), opts: [_t("ханафи"), _t("шафии"), _t("малики"), _t("ханбали"), _t("не важно")] },
  { k: 'kids', label: _t("Дети"), opts: [_t("хочу"), _t("есть, хочу ещё"), _t("есть"), _t("обсудим")] },
  { k: 'move', label: _t("Переезд"), opts: [_t("возможен"), _t("только в своём городе"), _t("обсудим")] },
  { k: 'work', label: _t("Дело или учёба"), ph: _t("IT, своё дело") },
];
export const STEPS: { s: NkStatus; title: string; sub: string }[] = [
  { s: 'new', title: _t("Анкета пришла"), sub: _t("Вали и ты смотрите, подходит ли") },
  { s: 'interested', title: _t("Истихара"), sub: _t("Два ракаата и дуа истихары (Бухари, 1162). Обычно до трёх ночей") },
  { s: 'contacts', title: _t("Контакт вали"), sub: _t("Связаться с семьёй, договориться о встрече") },
  { s: 'meet', title: _t("Встреча семей"), sub: _t("При махраме, с вопросами для встречи") },
  { s: 'done', title: _t("Решение"), sub: _t("Если да, дальше никах: дата, имам, свидетели, валима") },
];
export const NEXT: Partial<Record<NkStatus, { to: NkStatus; label: string }>> = {
  new: { to: 'interested', label: _t("✓ Интересно") },
  interested: { to: 'contacts', label: _t("✓ Истихара сделана, открыть контакт") },
  contacts: { to: 'meet', label: _t("✓ Семьи договорились о встрече") },
  meet: { to: 'done', label: _t("✓ Решение принято") },
};
export const MEET_QUESTIONS = [
  _t("Какое место в жизни занимают намаз и Коран?"),
  _t("Где будем жить и как смотришь на переезд?"),
  _t("Работа, учёба и как делим заботы по дому"),
  _t("Дети: когда и сколько, как воспитывать"),
  _t("Отношения с родителями обеих сторон"),
  _t("Что для тебя важно в муже или жене?"),
];
/** A country is kept as its code from our list (shown in the reader's language) or as typed when it is not in the list. */
export const countryName = (c?: string) => (c ? COUNTRIES.find((x) => x.id === c)?.name ?? c : '');
/** «Амстердам, Нидерланды». */
export const where = (d: NkData) => [d.city, countryName(d.country)].filter(Boolean).join(', ');
export const brief = (d: NkData, g: 'm' | 'f' | '' = '') => [d.age && _t("{0} лет", d.age), where(d), d.prayer && _t("намаз {0}", show('prayer', d.prayer, g)), show('madhab', d.madhab, g), d.kids && _t("дети: {0}", show('kids', d.kids, g)), d.move && _t("переезд: {0}", show('move', d.move, g)), d.work].filter(Boolean).join(' · ');

let readyP: Promise<boolean> | null = null;
export function nikahReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.nikah') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_nikah_feed', { p_uid: null, p_token: '', p_code: '' }).then((ok) => { if (ok) try { sessionStorage.setItem('lm.nikah', '1'); } catch { /* */ } return ok; });
  return readyP;
}
export function useNikahReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { nikahReady().then(setOk); }, []);
  return ok;
}

// ── my nikah state, shared by Profile, Today and Circle ──
let cur: NkMe | null = null;
const subs = new Set<(x: NkMe | null) => void>();
export async function refreshNikah(): Promise<NkMe | null> {
  if (!cloudMe() || !(await nikahReady())) return null;
  try { cur = await meRpc<NkMe | null>('lm_nikah_me'); } catch { return cur; }
  subs.forEach((f) => f(cur));
  return cur;
}
export function useNikahMe(on = true): NkMe | null {
  const [x, setX] = useState(cur);
  useEffect(() => {
    if (!on) return;
    subs.add(setX);
    refreshNikah();
    const t = setInterval(() => { if (document.visibilityState === 'visible') refreshNikah(); }, 120000);
    return () => { subs.delete(setX); clearInterval(t); };
  }, [on]);
  return x;
}

export const saveNikah = (p: Omit<NkMine, 'shared' | 'wali_name' | 'wali_ok'> & { shared: string[] }) => meRpc<string>('lm_nikah_save', { p }).catch(() => 'error');
export const deleteNikah = () => meRpc<boolean>('lm_nikah_delete').catch(() => false);
export const answerWali = (owner: string, ok: boolean) => meRpc<boolean>('lm_nikah_wali', { p_owner: owner, p_ok: ok }).catch(() => false);
export const nikahFeed = (code: string) => meRpc<NkCard[] | null>('lm_nikah_feed', { p_code: code }).then((x) => x ?? []).catch(() => [] as NkCard[]);
export const nikahPeople = () => meRpc<NkPerson[] | null>('lm_nikah_people').then((x) => x ?? []).catch(() => [] as NkPerson[]);
export const propose = (to: string, code: string, p: { data: NkData; note: string; contact: string; agreed: boolean }) =>
  meRpc<string>('lm_nikah_propose', { p_to: to, p_code: code, p }).catch(() => 'error');
export const answerProp = (id: string, status: NkStatus) => meRpc<string>('lm_nikah_answer', { p_id: id, p_status: status }).catch(() => 'error');
export const withdrawProp = (id: string) => meRpc<boolean>('lm_nikah_withdraw', { p_id: id }).catch(() => false);

/** What needs my attention: new proposals to me or my wards, and wali requests. */
export function nikahTodo(x: NkMe | null): { props: number; wali: NkWard[] } {
  if (!x) return { props: 0, wali: [] };
  return { props: x.inbox.filter((p) => p.status === 'new').length, wali: x.wards.filter((w) => !w.ok) };
}

// ── «Позвать вали по ссылке» (сервис /nikah, 05.12.2026; supabase/nikah-wali-link.sql) ──
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
let linkP: Promise<boolean> | null = null;
/** true once nikah-wali-link.sql is in the base. */
export function waliLinkReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  linkP ??= waliPeek('x').then((r) => r !== 'nosql');
  return linkP;
}
export function useWaliLinkReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { waliLinkReady().then(setOk); }, []);
  return ok;
}
/** A new link code for my wali ('' = not allowed now: no profile yet or too many links today). */
export const waliLink = (rel: string) => meRpc<string>('lm_nikah_wali_link', { p_rel: rel }).then((x) => x || '').catch(() => '');
export type WaliPeek = { state: 'ok'; name: string; rel: string; gender: 'm' | 'f' } | { state: 'used' | 'old' | 'none' };
/** What the link says before signing in: only the first name and the relation. */
export async function waliPeek(code: string): Promise<WaliPeek | 'nosql' | 'net'> {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_nikah_wali_peek`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }) });
    if (r.status === 404) return 'nosql';
    if (!r.ok) return 'net';
    const j = await r.json();
    return j && typeof j.state === 'string' ? j : 'net';
  } catch { return 'net'; }
}
/** The signed-in person who opened the link becomes the wali (to confirm with the profile in front of them). */
export const waliClaim = (code: string) => meRpc<string>('lm_nikah_wali_claim', { p_code: code }).catch(() => 'net');
export const waliUrl = (code: string) => `https://living-muslim.app${LANG === 'en' ? '/en' : ''}/nikah/wali/${code}`;
