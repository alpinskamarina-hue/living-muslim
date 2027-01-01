// «Зачем ник» (24.12.2026, макет /mnt/project-files/nick-remind утверждён Ильгизом, вариант «мягко»): Юсуф and Марьям
// explain what the nick is for and offer a free one, ready to take in one tap. Since 26.12.2026 (calls-mockup) a nick is
// required to call and to talk in a circle, and for nothing else; answering a call works without one.
// Places: the first-day guide (onb), the first visit to «Круг» (circle), the bubble at the round button (nudge),
// one line before the first post, circle or message (line), a tap on «Позвонить» (call) or «Войти» (room), joining by an
// invitation (join), «Присылать новые утром» in «Работа» (job), the assistant's button (ai), the text of a review of a service (review).
import { useEffect, useState } from 'react';
import { cleanNick, cloudMe, getProfile, meRpc, NICK_RE, nickFree, nicksReady, saveProfile, signupName, type Profile } from './cloud';
import { authMe } from './auth';
import { consentOk } from './consent';
import { LANG, _t } from './i18n';
import { track } from './usage';
import type { AppState } from './types';

export type NickSrc = 'onb' | 'circle' | 'nudge' | 'line' | 'call' | 'room' | 'join' | 'ai' | 'review' | 'job';
const CACHE = 'lm.profile'; // the same cache as components/Nick.tsx
const EV = 'lm:nick';

const cached = (): Partial<Profile> | null => { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { return null; } };
const store = (p: Partial<Profile>) => { try { localStorage.setItem(CACHE, JSON.stringify(p)); } catch { /* private mode */ } };

/** The nick this phone knows about, '' when none. */
export const localNick = () => cached()?.nick || '';

/** True only when it is certain that the person has no nick (the server was asked if they have an identity there). */
export async function nickMissing(): Promise<boolean> {
  if (localNick() || !(await nicksReady())) return false;
  if (!cloudMe()) return true;
  const p = await getProfile();
  if (!p) return false; // no connection: do not guess
  store(p);
  return !p.nick;
}

/** For the line before a first post / circle / message. */
export function useNickMissing(): boolean {
  const [miss, setMiss] = useState(false);
  useEffect(() => {
    let live = true;
    void nickMissing().then((x) => { if (live) setMiss(x); });
    const f = () => setMiss(false);
    window.addEventListener(EV, f);
    return () => { live = false; window.removeEventListener(EV, f); };
  }, []);
  return miss;
}

const MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ә: 'a', ө: 'o', ү: 'u', ұ: 'u', қ: 'k', ғ: 'g', ң: 'n', һ: 'h', і: 'i', ў: 'o', ҳ: 'h', ҷ: 'j', ї: 'i', є: 'e', ı: 'i', ş: 'sh', ç: 'ch', ğ: 'g',
};
/** Latin letters and digits only: «Тимур» → timur, «Айгүл» → aygul. */
export const toLatin = (s: string) => [...s.toLowerCase()].map((c) => MAP[c] ?? c).join('').normalize('NFD').replace(/[^a-z0-9]/g, '');

export const nickOk = (n: string) => NICK_RE.test(n) && !/^[._]|[._]$/.test(n);

export function myNameNow(state: AppState): string {
  return [state.settings.name, cloudMe()?.name, signupName(), authMe()?.name].map((x) => (x ?? '').trim()).find((x) => x && x !== _t("Участник")) ?? '';
}

/** Nicks to try, best first. A sister's city is never put into her nick. */
export function nickIdeas(name: string, city: string, she: boolean, rnd = () => 10 + Math.floor(Math.random() * 90)): string[] {
  const first = toLatin(name.trim().split(/\s+/)[0] ?? '').slice(0, 14);
  const base = first.length >= 2 ? first : she ? (LANG === 'en' ? 'sister' : 'sestra') : LANG === 'en' ? 'brother' : 'brat';
  const town = she ? '' : toLatin(city.split(/[,(]/)[0]).slice(0, 19 - base.length);
  const out = [first.length >= 3 ? first : '', town.length >= 3 ? `${base}_${town}` : '', `${base}_lm`, `${base}.lm`, `${base}${rnd()}`, `${base}_${rnd()}`, `${base}${rnd()}${rnd()}`];
  return [...new Set(out.filter((x) => x && nickOk(x)))];
}

/** Up to three free nicks for this person; [] when the server cannot be reached. */
export async function freeNicks(state: AppState, n = 3): Promise<string[]> {
  const city = state.settings.placeBy === 'me' || state.settings.placeBy === 'phone' ? state.settings.place : '';
  const ideas = nickIdeas(myNameNow(state), city, state.settings.me === 'f');
  const r = await Promise.all(ideas.map((x) => nickFree(x)));
  return ideas.filter((_, i) => r[i] === 'ok').slice(0, n);
}

/** Takes the nick. Whoever takes one is found by it at once, sisters too (Ильгиз, 24.12.2026); who may find them is changed later
 *  in «Аккаунт и приватность» (27.12.2026: a new nick is always open, whatever was there before). 'ok', or the text to show. */
export async function takeNick(raw: string, state: AppState, src: NickSrc): Promise<'ok' | string> {
  const nick = cleanNick(raw);
  if (!nickOk(nick)) return _t("Ник: от 3 до 20 латинских букв, цифр, «_» или «.».");
  const me = state.settings.me;
  const body: Partial<Profile> = { nick, findable: true, sisters_only: false, ...(me === 'f' || me === 'm' ? { gender: me } : {}) };
  const r = await saveProfile(body, myNameNow(state) || _t("Участник"));
  if (r === 'ok') {
    store({ ...(cached() ?? {}), ...body, name: cached()?.name || cloudMe()?.name || '' });
    track('nick', `took_${src}`);
    try { window.dispatchEvent(new Event(EV)); } catch { /* */ }
    return 'ok';
  }
  if (r === 'nick_taken') return _t("Этот ник уже занят, попробуй другой.");
  if (r === 'nick_bad') return _t("Этот ник не подходит, попробуй другой.");
  if (!cloudMe() && !consentOk()) return _t("Ник хранится на сервере, поэтому без согласия его не взять. Можно вернуться к этому позже.");
  return _t("Не получилось сохранить. Проверь интернет и попробуй ещё раз.");
}

/** «Только сёстры» was switched off for me on 24.12.2026 (supabase/sisters-visible.sql): true while I was not told; null = no connection
 *  or the SQL is not there yet. */
export const openedNotice = (act: '' | 'ok' | 'close') => meRpc<boolean>('lm_opened_notice', { p_act: act }).catch(() => null);

// ───── The sheet (components/NickTake.tsx, mounted once in App) ─────
/** `then`: what the person was doing, it goes on by itself once the nick is taken; `prime` runs in that very tap (sound). */
export interface NickOpen { src: NickSrc; view: 'ask' | 'done'; name?: string; then?: () => void; prime?: () => void }
export const openNick = (src: NickSrc, view: NickOpen['view'] = 'ask', more: Pick<NickOpen, 'name' | 'then' | 'prime'> = {}) => { window.dispatchEvent(new CustomEvent<NickOpen>('lm:nickask', { detail: { src, view, ...more } })); };

let asking = false, pass = false;
/** Calls and circle talks go by nick (Ильгиз, 26.12.2026). True: go on now. False: `then` runs by itself, either at once when
 *  it turns out there is a nick (or the server cannot say), or after the person takes one in the sheet. */
export function nickGate(src: 'call' | 'room' | 'job', name: string, then: () => void, prime?: () => void): boolean {
  if (pass || localNick()) return true;
  if (asking) return false;
  asking = true;
  void nickMissing().catch(() => false).then((miss) => {
    asking = false;
    if (miss) { track('nick', `ask_${src}`); openNick(src, 'ask', { name, then, prime }); return; }
    pass = true;
    try { then(); } finally { pass = false; }
  });
  return false;
}

/** From «ник взят»: find a friend by nick, or make the first circle (Circle.tsx listens; the key covers a closed tab). */
export function nickGo(what: 'find' | 'new') {
  try { sessionStorage.setItem('lm.nickGo', what); } catch { /* */ }
  setTimeout(() => window.dispatchEvent(new Event('lm:nickgo')), 60);
}
export function takeNickGo(): 'find' | 'new' | '' {
  try { const v = sessionStorage.getItem('lm.nickGo'); sessionStorage.removeItem('lm.nickGo'); return v === 'find' || v === 'new' ? v : ''; } catch { return ''; }
}
