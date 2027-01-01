// Install as an app (PWA) and prayer reminders by Web Push. Only on the standalone site.
import { aiName } from './assistant';
import { isCloud } from './cloud';
import type { Anchor, AppState, Ping, RamadanPush, ReminderPrefs, Settings } from './types';
import { adhanServer } from './adhan';
import { _t, isEn, LANG } from './i18n';
import type { PlanRing } from './plans';
export type { ReminderPrefs, RamadanPush };

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
export const VAPID_PUBLIC = 'BInevmSIw4VHEgjfRCrc-xKV6X0nKv07nM_TOuX9VwJcatbnTqQ73he5q6gRerEzwXnMQuYKFEbDetXklS74W7I';

export const DEFAULT_PREFS: ReminderPrefs = { on: false, prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], before: 0, muhasaba: '' };
/** Ramadan reminders are on by default for anyone with reminders on; the server uses the same defaults. */
export const RPUSH_DEFAULT: RamadanPush = { suhoor: 45, iftar: 15, tarawih: false, nights: true, fitr: true };
export const rpushOf = (p?: ReminderPrefs): RamadanPush => ({ ...RPUSH_DEFAULT, ...(p?.ramadan ?? {}) });

// ---- install ----
// main.tsx keeps an install prompt that fired before this module loaded.
interface Inst { open(o: { en?: boolean; close?: () => void }): void; drop(): void; lines(en: boolean): string[] }
declare global { interface Window { __lmInst?: Inst } }
let deferred: any = typeof window !== 'undefined' ? (window as any).__lmInstall ?? null : null;
const listeners = new Set<() => void>();
if (isCloud && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
  window.addEventListener('lm-inst-used', () => { deferred = null; listeners.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((f) => f()); });
  // The app code loads after the page, so the load event may already be over.
  const reg = () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); };
  if ('serviceWorker' in navigator) { if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg); }
}
export const onInstallChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const isStandalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
/** iPad calls itself a Mac; the touch screen gives it away. */
export const isIOS = () => typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
/** The two steps of «На экран „Домой“» for this very Safari, as words (public/install.js draws the same with pictures). */
export const iosSteps = (): string[] => window.__lmInst?.lines(isEn) ?? [_t("Нажми «Поделиться» в Safari"), _t("Пролистай и выбери «На экран \"Домой\"»")];
export const canPrompt = () => !!deferred;
export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => null);
  deferred = null; (window as any).__lmInstall = null; listeners.forEach((f) => f());
  return r?.outcome === 'accepted';
}

// ---- push ----
export const pushSupported = () => isCloud && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function b64ToBytes(s: string) {
  const b = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  return r;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Open habits per prayer: counts only (n) and whether one is Quran (q). Never names. */
export type NudgeCounts = Partial<Record<Anchor, { n: number; q?: 1 }>>;
export interface Nudge { d: string; b: NudgeCounts; p: NudgeCounts }
const QURAN_RE = /коран|quran|qur'an|сур[аыу]|аят|джуз|juz|хифз|hifz|тафсир|tafsir|мусхаф/i;

/** What the server needs for habit nudges: for each prayer, how many active habits sit after it (b) and how many are still open today (p). */
export function nudgeOf(st: AppState, today: string): Nudge {
  const b: NudgeCounts = {}, p: NudgeCounts = {};
  const marks = st.log[today] ?? {};
  for (const h of st.habits) {
    if (h.status !== 'active' || h.ramadan) continue;
    const q = QURAN_RE.test(h.action);
    const add = (o: NudgeCounts) => { const v = (o[h.anchor] ??= { n: 0 }); v.n++; if (q) v.q = 1; };
    add(b);
    const m = marks[h.id];
    if (m !== 'done' && m !== 'min') add(p);
  }
  return { d: today, b, p };
}
let nudge: Nudge | null = null;
/** Today's adhkar already read (src/App.tsx): no reminder about them. */
let az: { d: string; m: 0 | 1; e: 0 | 1 } | null = null;
export const setAzkarPush = (x: typeof az) => { az = x; };
let tips: string[] = [];
/** Topic codes for the assistant's message of the day (src/tips.ts); they go to the server with the next save. */
export const setTips = (list: string[]) => { tips = list; };
/** The app keeps this current; it goes to the server with the next save. */
let days: { h: number; next: string } | null = null;
/** «Мои часы» (src/rewards.ts): how many wait and the code of the next step, for the message of day 2. */
export const setDaysPush = (d: typeof days) => { days = d; };
export const setNudge = (n: Nudge) => { nudge = n; };

/** Server copy of what it needs to compute prayer times: place, method, offsets, time zone, and counts for habit nudges. No habit names or notes. */
let pings: { k: string; at: number; t: string; pl?: string; d?: string; a?: string; w?: 1; m?: 1 }[] = [];
/** Upcoming reminders the server should send (next 14 days, at most 30): the person's own and those of plans (⏰). */
export function setPings(list: Ping[] | undefined, plans: PlanRing[] = [], workouts: { k: string; at: number; t: string; w: 1 }[] = [], extra: { k: string; at: number; t: string; m?: 1 }[] = []) {
  const now = Date.now();
  const own = (list ?? []).filter((x) => x.at > now - 15 * 60000 && x.at < now + 14 * 864e5).map((x) => ({ k: x.id, at: x.at, t: x.text.slice(0, 160) }));
  const pl = plans.map((x) => ({ k: x.id, at: x.at, t: x.text.slice(0, 160), pl: x.plan, d: x.day, ...(x.prayer ? { a: x.prayer } : {}) }));
  const ex = extra.filter((x) => x.at > now - 15 * 60000 && x.at < now + 14 * 864e5).map((x) => ({ ...x, t: x.t.slice(0, 200) }));
  pings = [...own, ...ex, ...pl, ...workouts.slice(0, 7)].sort((a, b) => a.at - b.at).slice(0, 30);
  return pings;
}
// «Без звука» in the main circle «Living Muslim»: no pushes of its posts on this phone (api/push-tick.js postPush).
const COMMON_MUTE = 'lm.commonMute';
export const commonMuted = () => { try { return localStorage.getItem(COMMON_MUTE) === '1'; } catch { return false; } };
/** «Работа» (src/jobs.ts saveJobsPush): the wishes for the morning message and the interviews, only after the person asked for them. */
const jobsPush = () => { try { return JSON.parse(localStorage.getItem('lm.jobsPush') || 'null') as unknown; } catch { return null; } };
let lastPrefs: [Settings, ReminderPrefs] | null = null;
export async function setCommonMuted(on: boolean) {
  try { if (on) localStorage.setItem(COMMON_MUTE, '1'); else localStorage.removeItem(COMMON_MUTE); } catch { /* */ }
  if (lastPrefs) await syncPush(...lastPrefs);
}
export function serverPrefs(s: Settings, p: ReminderPrefs) {
  lastPrefs = [s, p];
  return {
    common: !commonMuted(),
    lat: s.lat, lng: s.lng, method: s.method, madhab: s.madhab, offsets: s.offsets ?? {},
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone, prayers: p.prayers, before: p.before, muhasaba: p.muhasaba,
    ramadan: rpushOf(p), chat: p.chat !== false, quiet: Boolean(s.quiet), lang: s.lang ?? LANG,
    adhan: adhanServer(s),
    freq: p.freq ?? 'all', tips: p.tips !== false ? tips : [], back: p.back !== false, friday: p.friday !== false,
    seen: nudge?.d ?? '', she: s.me === 'f', city: s.placeBy && s.place !== _t("Моё место") ? (s.place ?? '').slice(0, 40) : '', ok: p.since ?? '',
    azkar: p.azkar === true, az: p.azkar === true ? az : null,
    habits: p.habits !== false, courses: p.courses !== false, sadaqa: p.sadaqa ?? 'fri', nudge: p.habits !== false ? nudge : null, jobs: jobsPush(), pings, days, ainame: aiName(s).slice(0, 30),
  };
}

const saveSub = (sub: PushSubscription, prefs: Record<string, unknown>) => {
  const j = sub.toJSON();
  return rpc('lm_push_save', { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_prefs: prefs });
};
/** Does the server still have this phone? null: could not ask (offline, or supabase/push-heal.sql not run yet). */
async function known(endpoint: string): Promise<boolean | null> {
  try { return (await (await rpc('lm_push_known', { p_endpoint: endpoint })).json()) === true; } catch { return null; }
}

let healed = ''; // the endpoint already checked since the app was opened
let healing: Promise<PushSubscription | null> | null = null;
/**
 * A living subscription of this phone, saved on the server (24.12.2026: all 6 subscriptions ever made were gone and
 * the app kept saying «on»). The push service can drop a phone (404/410): the server then deletes it, but the browser
 * may still return the dead one, so saving it again helps nobody. Unknown to the server → subscribe anew; none at all
 * but notifications are allowed → subscribe quietly. Never asks for permission. One at a time.
 */
function healSub(prefs: () => Record<string, unknown>): Promise<PushSubscription | null> {
  healing ??= (async () => {
    if (!pushSupported() || Notification.permission !== 'granted') return null;
    const reg = (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'));
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.endpoint === healed) return sub;
    if (sub && (await known(sub.endpoint)) !== false) { healed = sub.endpoint; return sub; }
    if (sub) await sub.unsubscribe().catch(() => {});
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) });
    await saveSub(sub, prefs());
    healed = sub.endpoint;
    // The new subscription must belong to the person again, or circle messages would not come.
    void import('./chat').then((m) => m.linkPush(true)).catch(() => {});
    return sub;
  })().finally(() => { healing = null; });
  return healing;
}

/** Can reminders reach this phone now? 'off': allowed, but there is no subscription; 'denied': blocked or never allowed here. */
export async function pushState(): Promise<'on' | 'off' | 'denied' | 'no'> {
  if (!pushSupported()) return 'no';
  if (Notification.permission !== 'granted') return 'denied';
  const sub = await currentSubscription().catch(() => null);
  return sub && (await known(sub.endpoint)) !== false ? 'on' : 'off';
}

/** Asks permission if needed, subscribes and saves preferences on the server. Returns '' or an error message. */
export async function enablePush(s: Settings, p: ReminderPrefs): Promise<string> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const sub = await healSub(() => serverPrefs(s, p));
  if (!sub) return 'unsupported';
  await saveSub(sub, serverPrefs(s, p));
  return '';
}

/** «Включить» of the first-run screen and of «Напомнить тебе?»: the ready set, nothing to configure. What the person chose before stays. */
export function baseSet(r?: ReminderPrefs): ReminderPrefs {
  if (r?.on) return r; // on already on another device: only this phone joins
  // Садака can leave an empty list of prayers behind without the person ever having switched them off.
  const old = r && (r.since || r.prayers.length) ? r : { ...r, prayers: DEFAULT_PREFS.prayers };
  return { ...DEFAULT_PREFS, azkar: true, ...old, on: true, since: new Date().toISOString() };
}

/** «Работа» turned the notifications on and nothing else was ever chosen: only what was asked for comes. What was chosen before stays. */
export function onlySet(r?: ReminderPrefs): ReminderPrefs {
  if (r?.on) return r;
  if (r?.since) return { ...r, on: true };
  return { ...DEFAULT_PREFS, ...r, prayers: [], azkar: false, habits: false, courses: false, tips: false, back: false, friday: false, sadaqa: 'off', ramadan: { suhoor: 0, iftar: -1, tarawih: false, nights: false, fitr: false }, on: true, since: new Date().toISOString() };
}

/** The first notification, right after «Разрешить»: the phone shows it itself, so it comes at once. */
export async function welcomePush(title: string, body: string) {
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    await reg?.showNotification(title, { body, icon: '/icon-192.png', badge: '/badge-96.png', tag: 'welcome', data: { url: '/app/' } });
  } catch { /* the reminders work without it */ }
}

/** Re-sends preferences after a settings change (city, offsets, toggles). A lost subscription is made again on the way. */
export async function syncPush(s: Settings, p: ReminderPrefs) {
  const sub = p.on ? await healSub(() => serverPrefs(s, p)).catch(() => null) : await currentSubscription();
  if (!sub) return;
  await saveSub(sub, serverPrefs(s, p)).catch(() => {});
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await rpc('lm_push_delete', { p_endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/**
 * The owner's phone and the team's pushes (08.12.2026, разбор команды: since 07.12 no push of Хадиджа reached
 * Ильгиз, his phone's subscription was gone and nothing said so). On every visit to «Штаб» this links a living
 * subscription of this phone to the team's pushes (hakim_subs), quietly. Returns 'on' (pushes come here),
 * 'off' (this phone has no subscription: show «Включить»), 'denied' (notifications blocked in the browser's settings),
 * 'no' (this browser cannot get pushes).
 */
export async function ownerPushCheck(call: (fn: string, a: Record<string, unknown>) => Promise<unknown>): Promise<'on' | 'off' | 'denied' | 'no'> {
  if (!pushSupported()) return 'no';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'off';
  // Штаб links only a phone that already gets pushes: with no subscription at all the owner decides («Включить»).
  const old = await currentSubscription().catch(() => null);
  if (!old) return 'off';
  const prefs = () => (lastPrefs ? serverPrefs(...lastPrefs) : {});
  const sub = await healSub(prefs).catch(() => null);
  if (!sub) return 'off';
  const linked = sub.endpoint === old.endpoint && Boolean(await call('lm_admin_hakim_has_sub', { p_endpoint: sub.endpoint }).catch(() => true));
  if (!linked) {
    if (sub.endpoint === old.endpoint) await saveSub(sub, prefs()).catch(() => {});
    const r = await call('lm_admin_hakim_sub', { p_endpoint: sub.endpoint, p_on: true }).catch(() => 'err');
    if (r !== 'ok') return 'off';
  }
  return 'on';
}

/** «Включить» on the owner's banner: ask, subscribe this phone and link it to the team's pushes. '' or an error. */
export async function ownerPushOn(call: (fn: string, a: Record<string, unknown>) => Promise<unknown>): Promise<string> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'На iPhone пуши работают только из установленного приложения (Поделиться → На экран «Домой»).' : 'Этот браузер не умеет пуши.';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'Телефон не разрешил уведомления. Разреши их для living-muslim.app в настройках браузера.';
  const prefs = () => (lastPrefs ? serverPrefs(...lastPrefs) : {});
  const sub = await healSub(prefs);
  if (!sub) return 'Телефон не дал подписку. Попробуй ещё раз.';
  await saveSub(sub, prefs());
  const r = await call('lm_admin_hakim_sub', { p_endpoint: sub.endpoint, p_on: true }).catch(() => 'err');
  return r === 'ok' ? '' : 'Подписка есть, но не привязалась к Штабу. Попробуй ещё раз.';
}
