// «1 действие = 1 день» (26.12.2026, макет /mnt/project-files/reward-days утверждён Ильгизом): 3 hours of any paid service
// (a day at first, his decision of 26.12.2026) for each first step, so that a newcomer has a reason to come back. The days are counted by the server (supabase/reward-days.sql);
// Only what is really done counts, never a tap (Ильгиз, 26.12.2026): the server checks what it can by itself,
// this file reports what only the phone knows, keeps a copy and tells the screens (components/Rewards.tsx).
// Until the SQL is run nothing of this is shown. No days for prayer, Quran, sadaqa or fasting: that is between a person and Allah.
import { useEffect, useState } from 'react';
import type { AppState } from './types';
import type { GoTo } from './guide';
import { authMe } from './auth';
import { cloudMe, cloudRpc, isCloud, meRpc, serverHas } from './cloud';
import { _t } from './i18n';
import { mailOn } from './mailRemind';
import { localNick } from './nickPick';
import { currentSubscription, isStandalone } from './push';
import { cameCode } from './refLink';
import { storeSync } from './svcStore';
import { hash32, tgOn, tgProof } from './tgRemind';
import { deviceId, track } from './usage';

export type StepKey = 'nick' | 'circle' | 'acct' | 'habit' | 'msg' | 'lesson' | 'remind' | 'install' | 'friend';
/** One reward, in hours (HOURS in supabase/reward-days.sql: default of lm_rewards.hours). */
export const STEP_H = 3;
export interface Got { /** hours it gave: 24 before the change */ h: number; k: StepKey | 'week' | 'invited' | /** a link was opened: given only on 26.12.2026 */ 'ref'; at: string; who?: string | null; uid?: string | null; new?: boolean }
export interface Days { hours: number; got: Got[]; spent: { svc: string; h: number; at: string }[]; week: number; first: number | null; /** a friend's invitation waits until I save the account and begin: the name, or '' */ inv?: string | null }
export interface RewardStep { k: StepKey; ic: string; t: string; sub: string; /** «за круг», after «+3 часа» */ why: string; go: GoTo | 'nick' | 'acct' | 'invite' | 'install' }

/** The most hours in stock: 30 days (the same number in supabase/reward-days.sql). */
export const HOURS_MAX = 720;
/** Services that days open (lm_reward_spend also knows 'nikah', free since 26.12.2026): not «Наставник», not «Умра». */
export const DAY_SVCS = ['arabic', 'english', 'food', 'workout', 'books'];

export const REWARD_STEPS: RewardStep[] = [
  { k: 'nick', ic: 'at', t: _t("Взять ник"), sub: _t("По нему тебя находят друзья"), why: _t("за ник"), go: 'nick' },
  { k: 'circle', ic: 'circle', t: _t("Вступить в круг"), sub: _t("Где есть хотя бы ещё один человек"), why: _t("за круг"), go: { tab: 'circle' } },
  { k: 'acct', ic: 'lock', t: _t("Сохранить аккаунт"), sub: _t("Почта с кодом или Google"), why: _t("за аккаунт"), go: 'acct' },
  { k: 'lesson', ic: 'book', t: _t("Пройти первый урок"), sub: _t("Арабский или английский, до конца"), why: _t("за первый урок"), go: { practice: 'langs' } },
  { k: 'habit', ic: 'leaf', t: _t("Начать привычку"), sub: _t("Добавь и выполни в 3 разных дня"), why: _t("за первую привычку"), go: { add: true } },
  { k: 'msg', ic: 'chat', t: _t("Написать в круге"), sub: _t("Первое сообщение, хватит и салама"), why: _t("за первое сообщение"), go: { tab: 'circle' } },
  { k: 'remind', ic: 'bell', t: _t("Включить напоминания"), sub: _t("На телефон, в Telegram или на почту"), why: _t("за напоминания"), go: { profile: 'remind' } },
  { k: 'install', ic: 'phone', t: _t("Поставить на телефон"), sub: _t("И открыть с главного экрана"), why: _t("за установку"), go: 'install' },
  { k: 'friend', ic: 'plus', t: _t("Посоветовать другу"), sub: _t("Когда друг зарегистрируется и начнёт пользоваться, часы получите оба"), why: _t("за друга"), go: 'invite' },
];
export const gotTitle = (g: Got): string => g.k === 'week' ? _t("Неделя: 5 дней из 7") : g.k === 'invited' ? (g.who ? _t("Тебя позвал друг: {0}", g.who) : _t("Тебя позвал друг"))
  : g.k === 'friend' && g.who ? _t("Пришёл друг: {0}", g.who) : { nick: _t("Ник"), circle: _t("Первый круг"), acct: _t("Аккаунт сохранён"), lesson: _t("Первый урок"), ref: _t("Совет другу"), habit: _t("Первая привычка"), msg: _t("Первое сообщение"), remind: _t("Напоминания"), install: _t("Приложение на телефоне"), friend: _t("Пришёл друг") }[g.k];
export const gotWhy = (k: Got['k']): string => k === 'week' ? _t("за неделю вместе") : k === 'invited' ? _t("за приглашение") : k === 'ref' ? _t("за совет другу") : REWARD_STEPS.find((s) => s.k === k)!.why;

const LS = 'lm.rw';        // what the server said last
const NEWS = 'lm.rw.news'; // days not told yet: they survive a reload (joining a circle opens the app again)
const EV = 'lm:rw';
const get = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null') as T | null; } catch { return null; } };
const put = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const say = () => { try { window.dispatchEvent(new Event(EV)); } catch { /* */ } };

interface Copy extends Days { uid: string }
/** The answer of a server, or a copy, from before the hours: everything in it is whole days. */
type Old = Omit<Days, 'hours' | 'got' | 'spent'> & { left?: number; hours?: number; got: (Omit<Got, 'h'> & { h?: number })[]; spent: { svc: string; days?: number; h?: number; at: string }[] };
const inHours = (r: Old): Days => ({ hours: r.hours ?? (r.left ?? 0) * 24, got: r.got.map((g) => ({ ...g, h: g.h ?? 24 })), spent: r.spent.map((x) => ({ svc: x.svc, at: x.at, h: x.h ?? (x.days ?? 0) * 24 })), week: r.week, first: r.first, inv: r.inv });
/** My days as this phone knows them; null for someone without a profile on the server. */
export function myDays(): Days | null { const c = get<Copy>(LS); return c && c.uid === cloudMe()?.uid ? inHours(c) : null; }
export const daysNews = (): Got[] => (myDays() ? (get<Got[]>(NEWS) ?? []).map((g) => ({ ...g, h: g.h ?? 24 })) : []);
/** The person has already been told what the days are for. */
export const daysMet = () => { try { return localStorage.getItem('lm.rw.met') === '1'; } catch { return true; } };
export const daysTold = () => { try { localStorage.setItem('lm.rw.met', '1'); } catch { /* */ } put(NEWS, null); say(); };

let ready = false;
let readyP: Promise<boolean> | null = null;
/** True once reward-days.sql is on the server. */
export function daysReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_reward_ready', {}).then((x) => { ready = x; if (x) say(); return x; });
  return readyP;
}

/** What is done on this phone, as bare codes: no names of habits, no lesson, nothing else leaves the phone. */
export function claims(s: AppState): string[] {
  const out: string[] = [];
  if (Object.values(s.log).filter((day) => Object.values(day).some((m) => m === 'done' || m === 'min')).length >= 3) out.push('habit3');
  if (s.langs?.real) out.push('lesson3');
  if (s.settings.reminders?.on || tgOn() || mailOn()) out.push('remind');
  if (isStandalone()) out.push('install');
  return out;
}
/** What reminders arrive by, as a hash the server looks up among its subscriptions: the switch alone is not enough. */
async function remindProof(): Promise<string[]> {
  if (!mine.includes('remind')) return [];
  const sub = await currentSubscription().catch(() => null);
  const tg = await tgProof().catch(() => null);
  return [...(sub ? [`push:${await hash32(sub.endpoint)}`] : []), ...(tg ? [`tg:${tg}`] : [])];
}
let mine: string[] = [];
export const setClaims = (c: string[]) => { mine = c; };

/** Steps the server has counted. Without a profile there: what is done on this phone, it gives its days with the nick. */
export function doneSteps(): Set<string> {
  const days = myDays();
  if (days) return new Set<string>(days.got.map((g) => g.k));
  const d = new Set<string>(mine.map((k) => k.replace('3', '')));
  if (localNick()) d.add('nick');
  if (authMe()) d.add('acct');
  return d;
}
export const nextStep = (): RewardStep | undefined => { const d = doneSteps(); return REWARD_STEPS.find((s) => !d.has(s.k)); };

let chain: Promise<unknown> = Promise.resolve();
/** Asks the server to count what is due. One call after another: a call that began before the nick was saved does not know it. */
export function syncDays(): Promise<Got[]> {
  const run = async (): Promise<Got[]> => {
    if (!cloudMe() || !(await daysReady())) return [];
    const uid = cloudMe()!.uid;
    const raw = await meRpc<Old | null>('lm_reward_sync', { p_claims: [...mine, ...await remindProof()], p_vid: deviceId(), p_from: cameCode() ?? '' }).catch(() => null);
    if (!raw || cloudMe()?.uid !== uid) return [];
    const r = inHours(raw);
    const fresh = r.got.filter((g) => g.new);
    put(LS, { ...r, uid } satisfies Copy);
    if (fresh.length) { put(NEWS, [...(get<Got[]>(NEWS) ?? []), ...fresh]); fresh.forEach((g) => track('days', `got_${g.k}`)); }
    say();
    return fresh;
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

/** Opens a service for my hours. The date it is open until, or null when it did not work. */
export async function spendHours(svc: string, hours: number): Promise<string | null> {
  const r = await meRpc<{ until?: string; error?: string } | null>('lm_reward_open', { p_svc: svc, p_hours: hours }).catch(() => null);
  if (!r) return null;
  if (r.until) { track('days', `spent_${svc}`); await storeSync(); }
  void syncDays();
  return r.until ?? null;
}

export interface DaysNow { on: boolean; days: Days | null; news: Got[] }
const now = (): DaysNow => ({ on: ready, days: myDays(), news: daysNews() });
export function useDays(): DaysNow {
  const [v, setV] = useState(now);
  useEffect(() => {
    const f = () => setV(now());
    void daysReady().then(f);
    window.addEventListener(EV, f);
    return () => window.removeEventListener(EV, f);
  }, []);
  return v;
}

/** For the reminder of day 2 (api/push-tick.js): how many hours wait and the code of the next step. */
export function daysPush(): { h: number; next: string } | null {
  const d = myDays();
  return d && d.hours > 0 ? { h: d.hours, next: nextStep()?.k ?? '' } : null;
}

// ───── «Первая тысяча»: the badge next to names ─────
const firsts = new Map<string, number | null>();
let want = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
const wait = new Set<() => void>();
/** Asked for in one batch for all the names on the screen and remembered while the app is open. */
export function useFirst(uid: string): number | null {
  const [n, setN] = useState<number | null>(() => firsts.get(uid) ?? null);
  useEffect(() => {
    if (!uid || !isCloud || !cloudMe()) return;
    const f = () => setN(firsts.get(uid) ?? null);
    f();
    wait.add(f);
    if (!firsts.has(uid)) {
      want.add(uid);
      timer ??= setTimeout(async () => {
        const list = [...want].slice(0, 200); want = new Set(); timer = undefined;
        const me = cloudMe();
        if (!me || !(await daysReady())) return;
        const r = await cloudRpc<Record<string, number> | null>('lm_firsts', { p_uid: me.uid, p_token: me.token, p_uids: list }).catch(() => null);
        if (!r) return;
        list.forEach((x) => firsts.set(x, r[x] ?? null));
        wait.forEach((g) => g());
      }, 300);
    }
    return () => { wait.delete(f); };
  }, [uid]);
  return n;
}
