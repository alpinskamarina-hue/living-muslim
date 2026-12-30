// «Ты зарегистрирован» (макет 06.12, вариант Б): registration = the profile is filled in + the account is saved
// (Google or email). The person sees it by the ✓ / «!» on their photo, a one-time welcome screen after signing in,
// and a status line at the top of Profile.
import { useEffect, useState } from 'react';
import type { AppState } from './types';
import { accessToken, authMe, signOut } from './auth';
import { forgetIdentity } from './cloud';
import { placeUnset } from './autoPlace';
import { onbState } from './components/Onboard';
import { _t } from './i18n';

const NEW = 'lm.authNew';   // id of a sign-in that has not been welcomed yet (set in auth.ts)
const REG = 'lm.reg';       // { u: user id, at: account created (ms), seen: welcome shown }

const PREV = 'lm.prevIn';   // id of the older account the person has just come back to by «Войти в прежний аккаунт»

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* */ } };

/** The signed-in person, re-rendered on sign-in / sign-out. */
export function useMe() {
  const [me, setMe] = useState(authMe());
  useEffect(() => {
    const f = () => setMe(authMe());
    window.addEventListener('lm:auth', f);
    window.addEventListener('storage', f);
    return () => { window.removeEventListener('lm:auth', f); window.removeEventListener('storage', f); };
  }, []);
  return me;
}

interface Reg { u: string; at?: number; seen?: boolean }
const reg = (): Reg | null => { try { const x = JSON.parse(get(REG) || 'null'); return x?.u === authMe()?.id ? x : null; } catch { return null; } };

/** When the account was created (known after the first call to the server), 0 if unknown. */
export const regAt = (): number => reg()?.at ?? 0;

/** Profile part of registration: the person told who they are and where they live, or finished the intro. */
export function profileFilled(s: AppState): boolean {
  const o = onbState();
  return o === 'done' || (Boolean(s.settings.me) && !placeUnset(s) && s.habits.length > 0);
}

/** A fresh sign-in on this phone that has not been welcomed yet. Old sessions (before 06.12) are not shown the screen. */
export function welcomeDue(): boolean {
  const me = authMe();
  if (!me) return false;
  if (get(NEW) !== me.id) return false;
  return !reg()?.seen;
}

export interface WelcomeInfo { fresh: boolean; sent: boolean; at: number }

/** Asks the server once: when the account was made, and sends «Добро пожаловать» to a new account (only once ever). */
export async function welcomeCall(lang: string, she = false): Promise<WelcomeInfo | null> {
  const t = await accessToken();
  const me = authMe();
  if (!t || !me) return null;
  try {
    const r = await fetch('/api/invest?op=welcome', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ lang, she, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    if (!r.ok) return null;
    const j = await r.json();
    const at = Date.parse(j.created_at || '') || 0;
    put(REG, JSON.stringify({ ...(reg() ?? {}), u: me.id, at }));
    return { fresh: Boolean(j.fresh), sent: Boolean(j.sent), at };
  } catch { return null; }
}

/** «Войти в прежний аккаунт» worked: whatever its age, this account is not a new one. */
export const prevIn = (id: string) => put(PREV, id);
export const cameBack = () => { const me = authMe(); return Boolean(me) && get(PREV) === me!.id; };

export function welcomeSeen() {
  const me = authMe();
  if (!me) return;
  put(REG, JSON.stringify({ ...(reg() ?? {}), u: me.id, seen: true }));
  put(NEW, null); put(PREV, null);
}

/** For signed-in people from before 06.12: learn the registration date once, quietly (no screen, no letter). */
export function regDateOnce(lang: string) {
  const me = authMe();
  if (!me || reg()?.at || get(NEW) === me.id) return;
  void welcomeCall(lang);
}

/** The app shows its own «Ты зарегистрирован» screen (service pages do not): EmailSheet then skips its «Готово» step. */
export let welcomeHere = false;
export const setWelcomeHere = (on: boolean) => { welcomeHere = on; };

export const viaGoogle = () => authMe()?.via === 'google';

/** Same as Profile → Аккаунт → «Выйти». */
export async function signOutAsk() {
  if (!confirm(_t("Выйти из аккаунта на этом устройстве? Круги и профиль вернутся, когда снова войдёшь по этой почте."))) return;
  const wipe = confirm(_t("Удалить с этого телефона и твои привычки, намазы и заметки? Нажми «Отмена», если телефон только твой и их надо оставить."));
  await signOut(); forgetIdentity();
  if (wipe) { try { Object.keys(localStorage).filter((k) => k.startsWith('lm.') || k === 'qadam.v1' || k === 'istiqama.v1').forEach((k) => localStorage.removeItem(k)); } catch { /* */ } }
  location.replace(wipe ? '/?home' : '/app/');
}

/** «6 декабря» in the app's language. */
export function dayMonth(ms: number, lang: string): string {
  try { return new Date(ms).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }); } catch { return ''; }
}
