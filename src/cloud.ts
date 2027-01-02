// Circle backend for the standalone site (Vercel). Inside claude.ai the page runtime provides
// window.claude; everywhere else this module installs a small stand-in with the same db/user
// surface, backed by Supabase RPC functions. Identity is an anonymous id + secret kept on the device.

import { needConsent } from './consent';
import { avatarUrl, type AvatarPick } from './avatar';
import { authMe, accessToken } from './auth';
import { _t, isEn, own } from './i18n';
import { snapDrop, snapGet, snapPut, snapReady } from './snap';

const URL_ = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
/** The file storage of the same Supabase project (src/media.ts). */
export const STORE = { url: `${URL_}/storage/v1`, headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } };
const LS = 'lm.cloud';
const POLL_MS = 8000;

export type CircleKind = 'umrah' | 'family' | 'brothers' | 'sisters' | 'biz' | 'startup' | 'friends' | 'masjid' | 'study' | 'work' | 'other';
export interface CircleRef { code: string; title: string; kind?: CircleKind }
export interface CloudId { uid: string; token: string; name: string; circle?: string; circles?: CircleRef[] }

export const CIRCLE_KINDS: { id: CircleKind; ru: string; ic: string; hint: string; old?: boolean; fresh?: boolean }[] = [
  { id: 'umrah', ru: _t("Умра"), ic: '🕋', hint: _t("Поехать на умру вместе: даты, билеты, жильё, общая касса и чат группы. Друзей позовёшь по ссылке или по нику"), fresh: true },
  { id: 'family', ru: _t("Семья"), ic: '🏡', hint: _t("Намаз вместе дома, детские профили, семейный сад") },
  { id: 'brothers', ru: _t("Братья"), ic: '🤝', hint: _t("Держать друг друга в намазе и делах") },
  { id: 'sisters', ru: _t("Сёстры"), ic: '🌸', hint: _t("Закрытый круг только для своих") },
  { id: 'biz', ru: _t("Бизнес"), ic: '💼', hint: _t("Дело рядом с намазом: деловые привычки, шура по четвергам, дуа за сделки. Суммы денег не видны никогда"), fresh: true },
  { id: 'startup', ru: _t("Стартап"), ic: '🚀', hint: _t("Проверить идею и запустить своё дело командой"), fresh: true },
  { id: 'friends', ru: _t("Друзья"), ic: '👥', hint: _t("Близкие люди, которые поддержат") },
  { id: 'masjid', ru: _t("Мечеть, халака"), ic: '🕌', hint: _t("Община, уроки, общий хатм") },
  { id: 'study', ru: _t("Учёба"), ic: '📚', hint: _t("Коран, арабский, общий курс") },
  { id: 'work', ru: _t("Работа"), ic: '💼', hint: _t("Коллеги-мусульмане"), old: true },
  { id: 'other', ru: _t("Своё"), ic: '✨', hint: _t("Любая другая цель") },
];
export const kindOf = (k?: CircleKind) => CIRCLE_KINDS.find((x) => x.id === k);
/** Under each kind on «Новый круг»: a few words on the tile, and what is inside when it is picked. */
export const KIND_INFO: Record<CircleKind, { sub: string; caps: string[] }> = {
  umrah: { sub: _t("поездка вместе"), caps: [_t("🗓 Даты, билеты и жильё в одном месте"), _t("✅ Задачи группы и общая касса"), _t("💬 Чат группы, зов «Еду / Думаю»"), _t("📖 Подготовка: обряды, дуа, вещи"), _t("🧭 Найти попутчиков в «Ищут людей»")] },
  family: { sub: _t("намаз дома"), caps: [_t("🕌 Намаз вместе и итог дня семьи"), _t("🧒 Детские профили и семейный сад"), _t("📖 Общий хатм, ифтары в Рамадан"), _t("🤲 Дуа друг за друга и чат")] },
  brothers: { sub: _t("держаться вместе"), caps: [_t("👀 Видно, кто сегодня в деле: только итог дня"), _t("🎯 Цель недели и вызов на 7 дней"), _t("🤲 Просьба о дуа, амир недели"), _t("💬 Чат с голосом, фото и опросами")] },
  sisters: { sub: _t("только сёстры"), caps: [_t("🔒 Закрытый круг, только для своих"), _t("🎯 Цель недели и вызовы"), _t("🤲 Дуа друг за друга и чат"), _t("💍 Никах только через вали")] },
  biz: { sub: _t("дело и намаз"), caps: [_t("📋 Дела команды: кто, что и к какому сроку"), _t("📅 Календарь встреч вокруг намаза, без Джума"), _t("🧭 План: ниййат, цели года и квартала"), _t("🤝 Шура по четвергам и журнал решений"), _t("⏰ Деловые привычки после намазов. Суммы денег не видны")] },
  startup: { sub: _t("от идеи до запуска"), caps: [_t("🪜 Путь из 5 ступеней: от идеи до роста"), _t("📄 Идея на одной странице, помощник ищет слабые места"), _t("⏱ Проверка идеи за 7 дней и разговоры с клиентами"), _t("🤲 Истихара и голос команды перед большим решением"), _t("🎙 Демо-день по четвергам и пульс недели"), _t("📋 Дела и календарь команды вокруг намаза")] },
  friends: { sub: _t("поддержка"), caps: [_t("👀 Итог дня друг друга, без подробностей"), _t("🎯 Цель недели и вызовы"), _t("🤲 Дуа и чат")] },
  masjid: { sub: _t("община, уроки"), caps: [_t("📖 Общий хатм: каждый берёт свой джуз"), _t("🍲 Ифтары в Рамадан"), _t("💬 Чат общины и опросы"), _t("🤲 Просьбы о дуа")] },
  study: { sub: _t("учиться вместе"), caps: [_t("📅 План учёбы: что учим, темп, кто где"), _t("🎙 Хифз: сдача голосом, устаз отмечает ошибки, повторение"), _t("📝 Устаз и домашка со сроком «до Иши»"), _t("⏱ «Сажусь учить»: учимся вместе по 25 минут"), _t("❓ Вопросы устазу, конспекты уроков, пятничный квиз")] },
  work: { sub: _t("коллеги"), caps: [_t("👀 Итог дня, цель недели"), _t("💬 Чат")] },
  other: { sub: _t("своя цель"), caps: [_t("🎯 Итог дня, цель недели и вызовы"), _t("🤲 Дуа, чат и опросы")] },
};

/** Our kinds are the root of a circle's name: «Бизнес · Мойка». Only «Своё» is named freely. */
const RU_ROOT: Partial<Record<CircleKind, string>> = { umrah: 'Умра', family: 'Семья', brothers: 'Братья', sisters: 'Сёстры', biz: 'Бизнес', startup: 'Стартап', friends: 'Друзья', masjid: 'Мечеть, халака', study: 'Учёба', work: 'Работа' };
export function rootOf(kind?: CircleKind): string { return kind && kind !== 'other' ? kindOf(kind)?.ru ?? '' : ''; }
/** The part people wrote themselves, without the root (Russian or the current language) in front. */
export function suffixOf(title: string, kind?: CircleKind): string {
  let t = (title || '').trim();
  for (const r of [rootOf(kind), RU_ROOT[kind as CircleKind] ?? ''].filter(Boolean)) {
    if (t.toLowerCase() === r.toLowerCase()) return '';
    if (t.toLowerCase().startsWith(r.toLowerCase()) && /^[\s·:|—–-]/.test(t.slice(r.length))) { t = t.slice(r.length).replace(/^[\s·:|—–-]+/, ''); break; }
  }
  return t;
}
export const SUFFIX_MAX = (kind?: CircleKind) => Math.max(10, 40 - (rootOf(kind) ? rootOf(kind).length + 3 : 0));
/** The full name of a circle: root · own part. */
export function circleTitle(kind: CircleKind | undefined, part: string): string {
  const root = rootOf(kind);
  const o = own(part.trim());
  return (root ? (o ? `${root} · ${o}` : root) : o || _t("Мой круг")).slice(0, 40);
}
const fixTitle = (c: CircleRef): CircleRef => (c.kind && c.kind !== 'other' && !isDm(c.code) ? { ...c, title: circleTitle(c.kind, suffixOf(c.title, c.kind)) } : isEn ? { ...c, title: own(c.title) } : c);

function load(): CloudId | null {
  try {
    const x: CloudId | null = JSON.parse(localStorage.getItem(LS) || 'null');
    if (!x?.uid || !x?.token) return null;
    const list = (x.circles ?? []).filter((c) => c?.code);
    if (x.circle && !list.some((c) => c.code === x.circle)) list.unshift({ code: x.circle, title: _t("Мой круг") });
    return { ...x, name: own(x.name), circles: list.map(fixTitle) };
  } catch { return null; }
}
function save(x: CloudId | null) {
  try { if (x) localStorage.setItem(LS, JSON.stringify(x)); else localStorage.removeItem(LS); } catch { /* private mode */ }
}

/** A request that got stuck on the way (a lift, the metro, from Wi-Fi to mobile) used to wait for ever, and everything that
 *  waited for its answer stood still (29.12.2026). Now it is given up when nothing at all has come for `quiet` ms; an answer
 *  that is coming, however slowly, is waited for. Long requests (photos, sound) are not counted: they take time to go up. */
const QUIET = 20_000, SMALL = 20_000;
/** «Участник» is the name the app gave to somebody who wrote none: in the English app it is «Member». */
const parse = <T,>(s: string): T => JSON.parse(isEn ? s.replace(/("(?:name|by|who|tn|n|nm|author)"\s*:\s*)"Участник"/g, (_, k) => `${k}${JSON.stringify(_t("Участник"))}`) : s) as T;
async function rpc<T>(fn: string, args: Record<string, unknown>, bearer?: string, quiet = QUIET): Promise<T> {
  const body = JSON.stringify(args), ac = new AbortController();
  let t: number | undefined, stuck = false;
  const wait = () => { clearTimeout(t); if (body.length < SMALL) t = window.setTimeout(() => { stuck = true; ac.abort(); }, quiet); };
  wait();
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body,
      signal: ac.signal,
    });
    wait();
    if (!r.ok) { let m = ''; try { m = String((await r.json())?.message || ''); } catch { /* */ } throw new Error(`rpc ${fn} ${r.status}${m ? ` ${m}` : ''}`); }
    if (!r.body?.getReader) return parse<T>(await r.text());
    const rd = r.body.getReader(), dec = new TextDecoder();
    let s = '';
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      s += dec.decode(value, { stream: true });
      wait();
    }
    return parse<T>(s + dec.decode());
  } catch (e) {
    if (stuck) throw new Error(`rpc ${fn} net`);
    throw e;
  } finally { clearTimeout(t); }
}

/** Progress of a long call: 0..1 while sending, then 0..1 while the answer comes back. */
export interface Prog { up?: (f: number) => void; down?: (f: number) => void; expect?: number; signal?: AbortSignal }

/** Same as rpc(), over XHR so the bytes going up and coming down can be counted (fetch cannot count uploads). */
function rpcX<T>(fn: string, args: Record<string, unknown>, p: Prog, bearer?: string): Promise<T> {
  return new Promise<T>((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', `${URL_}/rest/v1/rpc/${fn}`);
    x.setRequestHeader('apikey', KEY);
    x.setRequestHeader('Content-Type', 'application/json');
    if (bearer) x.setRequestHeader('Authorization', `Bearer ${bearer}`);
    if (p.up) x.upload.onprogress = (e) => { if (e.lengthComputable && e.total) p.up!(Math.min(1, e.loaded / e.total)); };
    if (p.up) x.upload.onload = () => p.up!(1);
    if (p.down) x.onprogress = (e) => {
      // a gzipped answer has no total: then guess from the size we expect, and never claim more than 97%
      const tot = e.lengthComputable && e.total ? e.total : p.expect ?? 0;
      if (tot) p.down!(Math.min(e.lengthComputable ? 1 : 0.97, e.loaded / tot));
    };
    x.onload = () => {
      let j: unknown = null;
      try { j = x.responseText ? JSON.parse(x.responseText) : null; } catch { /* */ }
      if (x.status < 200 || x.status >= 300) { const m = String((j as { message?: string } | null)?.message || ''); rej(new Error(`rpc ${fn} ${x.status}${m ? ` ${m}` : ''}`)); return; }
      p.down?.(1);
      res(j as T);
    };
    x.onerror = () => rej(new Error(`rpc ${fn} net`));
    x.onabort = () => rej(new DOMException('aborted', 'AbortError'));
    if (p.signal) { if (p.signal.aborted) { rej(new DOMException('aborted', 'AbortError')); return; } p.signal.addEventListener('abort', () => x.abort(), { once: true }); }
    x.send(JSON.stringify(args));
  });
}

/** True on the standalone site, false inside claude.ai (which has its own runtime). */
export const isCloud = typeof window !== 'undefined' && !window.claude && !/claude|anthropic/.test(location.hostname);

/** Invite code from ?c=… in the address, remembered until used. */
export function pendingInvite(): string {
  try {
    const c = new URLSearchParams(location.search).get('c');
    if (c) sessionStorage.setItem('lm.invite', c.toLowerCase());
    return sessionStorage.getItem('lm.invite') || '';
  } catch { return ''; }
}

export function cloudMe(): CloudId | null { return load(); }

export function inviteLink(code: string, extra: Record<string, string> = {}) {
  const c = load()?.circles?.find((x) => x.code === code);
  // /circle/<code> (api/_svc.js) only adds a nice preview in WhatsApp / Telegram and opens the circle in the app.
  const q = new URLSearchParams();
  if (c?.title) q.set('n', c.title);
  if (c?.kind) q.set('k', c.kind);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  const qs = q.toString();
  return `${location.origin}/circle/${encodeURIComponent(code)}${qs ? `?${qs}` : ''}`;
}

/** Title, kind and who invites, as they came with the invite link (?n=…&k=…&by=…). */
export function pendingInviteMeta(): { title: string; kind?: CircleKind; by?: string } {
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('c')) sessionStorage.setItem('lm.inviteMeta', JSON.stringify({ title: u.get('n') || '', kind: u.get('k') || undefined, by: u.get('by') || undefined }));
    const m = JSON.parse(sessionStorage.getItem('lm.inviteMeta') || 'null');
    return { title: String(m?.title || '').slice(0, 40), kind: CIRCLE_KINDS.some((k) => k.id === m?.kind) ? m.kind : undefined, by: String(m?.by || '').trim().slice(0, 30) || undefined };
  } catch { return { title: '' }; }
}

export function myCircles(): CircleRef[] { return load()?.circles ?? []; }
/** My circles without the chats of two. */
export function realCircles(): CircleRef[] { return myCircles().filter((c) => !isDm(c.code)); }
export function currentCircle(): CircleRef | null { const me = load(); return me?.circles?.find((c) => c.code === me.circle) ?? null; }

/** Makes another of my circles the current one; `to` opens that page instead of the Circle tab (e.g. the umrah). */
export function switchCircle(code: string, to?: string) {
  const me = load();
  if (!me || !me.circles?.some((c) => c.code === code)) return;
  if ((to || !soft.go) && !callGuard.ask()) return; // only a new page cuts a talk, another chat does not
  save({ ...me, circle: code });
  if (to) { location.assign(to); return; }
  try { sessionStorage.setItem('lm.tab', 'circle'); } catch { /* */ }
  reopen();
}

/** Builds the app anew without reloading the page; set by boot.tsx. `opened`: the circle was opened this way (Circle.tsx reads it once). */
export const soft: { go: (() => void) | null; opened: boolean; /** it is being built anew right now: the live talk goes on (components/LiveTalk.tsx) */ moving: boolean } = { go: null, opened: false, moving: false };
/** Connects to the circle that is current now and opens the app again from the start, as a reload would, only at once.
 *  A call or a talk in a circle goes on meanwhile (01.01.2027): it lives in calls.ts and room.ts, outside the screens. */
export function reopen() {
  if (!soft.go) { location.reload(); return; }
  // a moment later, so what was changed in the same tap is saved first
  setTimeout(() => { soft.opened = true; connect(); if (soft.go) { soft.moving = true; soft.go(); } else location.reload(); }, 0);
}

/** A voice call is a live connection of this page: a reload or another page cuts it, another chat (reopen) does not. Filled in by calls.ts. */
export const callGuard: { ask: () => boolean; live: () => boolean } = { ask: () => true, live: () => false };

const DM = 'lm.dm';
/** Chats of two opened by an ask: joined without the «Присоединиться» card. */
export function isDm(code?: string): boolean { try { return Boolean(code) && (JSON.parse(localStorage.getItem(DM) || '[]') as string[]).includes(code!); } catch { return false; } }
function markDm(code: string) { markDms([code]); }
/** Marks chats of two (from the server list, supabase/dm.sql). */
export function markDms(codes: string[]) { try { const l = JSON.parse(localStorage.getItem(DM) || '[]') as string[]; const add = codes.filter((c) => !l.includes(c)); if (add.length) localStorage.setItem(DM, JSON.stringify([...l, ...add].slice(-500))); } catch { /* */ } }
/** Adds a circle to my list without opening it (a chat of two that someone accepted). */
export function addCircleQuiet(ref: CircleRef) {
  const me = load();
  if (!me) return;
  markDm(ref.code);
  if (me.circles?.some((c) => c.code === ref.code)) return;
  save({ ...me, circle: me.circle ?? ref.code, circles: [...(me.circles ?? []), ref] });
}
/** Adds a circle and opens its chat. */
export function openCircleChat(ref: CircleRef) {
  const me = load();
  if (!me) return;
  markDm(ref.code);
  if (!me.circles?.some((c) => c.code === ref.code)) save({ ...me, circles: [...(me.circles ?? []), ref] });
  try { sessionStorage.setItem('lm.chat', ref.code); } catch { /* */ }
  switchCircle(ref.code);
}

/** What another device of mine changed in the list (src/circlesSync.ts): new circles, other names, circles I left there. */
export function applyCircles(add: CircleRef[], named: CircleRef[], gone: string[]): boolean {
  gone.forEach(forgetCopies);
  const me = load();
  if (!me) return false;
  const was = JSON.stringify(me.circles ?? []), by = new Map(named.map((c) => [c.code, c]));
  const circles = [...(me.circles ?? []).filter((c) => !gone.includes(c.code)).map((c) => { const n = by.get(c.code); return n ? { ...c, title: n.title, kind: n.kind ?? c.kind } : c; }),
    ...add.map((c) => ({ ...c, title: c.title || _t("Круг") }))].map(fixTitle);
  if (JSON.stringify(circles) === was) return false;
  save({ ...me, circles, circle: circles.some((c) => c.code === me.circle) ? me.circle : circles[0]?.code });
  return true;
}

/** Renames a circle for me (the name travels with new invite links). */
export function renameCircle(code: string, title: string, kind?: CircleKind) {
  const me = load();
  if (!me) return;
  const circles = (me.circles ?? []).map((c) => (c.code === code ? { ...c, title: title.trim().slice(0, 40) || c.title, kind: kind ?? c.kind } : c));
  save({ ...me, circles });
  const c = circles.find((x) => x.code === code);
  if (c) pushMeta(me, c);
}

/** Keeps my title and kind of a circle on the server, so another phone gets the same list. Best effort. */
function pushMeta(me: CloudId, c: CircleRef) {
  rpc('lm_circle_meta', { p_uid: me.uid, p_token: me.token, p_code: c.code, p_title: c.title, p_kind: c.kind ?? '' }).catch(() => { /* older server */ });
}

/** `byUser`: the person typed this name themselves (Profile, circle form). Only then is an existing name changed:
 *  a name from Google or the email account must never overwrite the one the person chose (07.12). */
async function ensureId(name: string, byUser = false): Promise<CloudId> {
  let me = load();
  if (!me) {
    // GDPR (07.12.2026): a circle identity is the first thing on the server for many people: ask consent once.
    if (!(await needConsent('circle'))) throw new Error('consent');
    const r = await rpc<{ uid: string; token: string }>('lm_register', { p_name: name });
    me = { uid: r.uid, token: r.token, name };
  } else if (name && name !== me.name && (byUser || !me.name)) {
    await rpc('lm_set_name', { p_uid: me.uid, p_token: me.token, p_name: name });
    me = { ...me, name };
  }
  save(me);
  return me;
}

const addCircle = (me: CloudId, ref: CircleRef): CloudId => ({ ...me, circle: ref.code, circles: [...(me.circles ?? []).filter((c) => c.code !== ref.code), ref] });

/** «Почта в нужный момент»: after creating or joining a circle (once, see emailAsk.ts). Loaded lazily: cloud.ts is imported by EmailSheet. */
function circleMoment() { setTimeout(() => { void import('./emailAsk').then((m) => m.askEmail('circle')); }, 1200); }

/** The circle forms are prefilled; a prefilled name that is just the Google one is not the person's own choice. */
const typed = (name: string) => Boolean(name.trim()) && name.trim() !== (authMe()?.name || '').trim();

/** «1 действие = 1 день» (src/rewards.ts): a circle or a message is worth asking the server about. */
export const did = () => { try { window.dispatchEvent(new Event('lm:did')); } catch { /* */ } };

export async function createCircle(name: string, title = _t("Мой круг"), kind?: CircleKind): Promise<string> {
  const me = await ensureId(name, typed(name));
  const code = await rpc<string>('lm_create_circle', { p_uid: me.uid, p_token: me.token });
  const ref = { code, title: title.trim().slice(0, 40) || _t("Мой круг"), kind };
  save(addCircle(me, ref));
  pushMeta(me, ref);
  circleMoment();
  did();
  return code;
}

export async function joinCircle(name: string, code: string, title = '', kind?: CircleKind): Promise<boolean> {
  const me = await ensureId(name, typed(name));
  const c = code.toLowerCase().trim();
  const ok = await rpc<boolean>('lm_join', { p_uid: me.uid, p_token: me.token, p_code: c });
  if (ok) {
    const old = me.circles?.find((x) => x.code === c);
    const ref = { code: c, title: title.trim().slice(0, 40) || old?.title || _t("Круг друзей"), kind: kind ?? old?.kind };
    save(addCircle(me, ref));
    pushMeta(me, ref);
    did();
    try { sessionStorage.removeItem('lm.invite'); sessionStorage.removeItem('lm.inviteMeta'); } catch { /* */ }
    circleMoment();
  }
  return ok;
}

export async function setName(name: string) { await ensureId(name, true); }

/** Makes sure I have an identity (open circles, the common circle). */
export async function ensureMe(name: string): Promise<CloudId> { return ensureId(name || load()?.name || signupName() || _t("Участник")); }
/** A circle the server already let me into (an open circle): add it, open its chat. */
export function enterCircle(ref: CircleRef) {
  const me = load();
  if (!me || (!soft.go && !callGuard.ask())) return;
  save(addCircle(me, ref));
  pushMeta(me, ref);
  try { sessionStorage.setItem('lm.chat', ref.code); sessionStorage.setItem('lm.autojoin', '1'); sessionStorage.setItem('lm.tab', 'circle'); } catch { /* */ }
  reopen();
}

/** What this phone kept of a circle (src/snap.ts): gone when I am no longer in it. */
const forgetCopies = (code: string) => snapDrop(`state.${code}`, `chat.${code}`, `out.${code}`, `draft.${code}`, `posts.${code}.`, 'rows', 'uposts.');

/** Leaves the circle on the server and forgets it here. */
export async function leaveCircle() {
  const me = load();
  if (!me?.circle) return;
  try { await rpc('lm_leave', { p_uid: me.uid, p_token: me.token, p_code: me.circle }); } catch { /* still forget locally */ }
  forgetCircle(me.circle);
}

/** Takes a circle out of the list on this phone. True when it was the current one. */
export function forgetCircle(code: string): boolean {
  const me = load();
  if (!me?.circles?.some((c) => c.code === code)) return false;
  forgetCopies(code);
  const rest = me.circles.filter((c) => c.code !== code);
  save({ ...me, circle: me.circle === code ? rest[0]?.code : me.circle, circles: rest });
  return me.circle === code;
}
/** A deleted circle its owner brought back: it is in my list again, nothing opens. */
export function keepCircle(ref: CircleRef) {
  const me = load();
  if (!me || me.circles?.some((c) => c.code === ref.code)) return;
  save({ ...me, circle: me.circle ?? ref.code, circles: [...(me.circles ?? []), { ...ref, title: ref.title || _t("Круг") }] });
}
export const kindId = (k: string): CircleKind | undefined => (CIRCLE_KINDS.some((x) => x.id === k) ? (k as CircleKind) : undefined);

export async function cloudSummaries(): Promise<any[]> {
  try { return await rpc<any[]>('lm_summaries', {}); } catch { return []; }
}

// ---- profile: nick, picture, privacy; invites by nick ----

export interface Profile {
  name: string; nick: string | null; bio: string; avatar: AvatarPick; photo: string; color: string;
  findable: boolean; invite_from: 'all' | 'circles' | 'none'; gender: '' | 'm' | 'f'; sisters_only: boolean; show_photo: boolean; email: boolean;
}
export interface Found {
  uid: string; name: string; nick: string; bio: string; avatar: AvatarPick; color: string; gender: string; photo: string;
  shared: string[]; can: 'ok' | 'closed' | 'circles_only';
}
export interface Invite {
  id: string; code: string; title: string; kind: string; count: number; created: string;
  from: { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; photo: string };
}

/** True once the nick SQL is on the server; until then nick screens stay hidden. Cached per session. */
let nicksP: Promise<boolean> | null = null;
export function nicksReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.nicks') === '1') return Promise.resolve(true); } catch { /* */ }
  nicksP ??= rpc<string>('lm_nick_free', { p_uid: null, p_nick: 'zz_probe' }).then(() => { try { sessionStorage.setItem('lm.nicks', '1'); } catch { /* */ } return true; }, () => false);
  return nicksP;
}

export const NICK_RE = /^[a-z0-9_.]{3,20}$/;
export const cleanNick = (s: string) => s.trim().replace(/^@/, '').toLowerCase();

/** My profile from the server; null when I have no circle identity yet or the server is older. */
export async function getProfile(): Promise<Profile | null> {
  const me = load();
  if (!me) return null;
  try { return await rpc<Profile | null>('lm_profile', { p_uid: me.uid, p_token: me.token }); } catch { return null; }
}

/** 'ok' | 'bad' | 'taken' | 'error' */
export async function nickFree(nick: string): Promise<string> {
  try { return await rpc<string>('lm_nick_free', { p_uid: load()?.uid ?? null, p_nick: cleanNick(nick) }); } catch { return 'error'; }
}

/** Saves profile fields; creates my identity on first use. Returns 'ok' or a reason (nick_taken, nick_bad, photo_big, error). */
export async function saveProfile(p: Partial<Profile>, name: string): Promise<string> {
  try {
    const me = await ensureId(p.name ?? name, p.name !== undefined);
    const r = await rpc<string>('lm_profile_set', { p_uid: me.uid, p_token: me.token, p });
    if (r === 'ok' && p.name) save({ ...me, name: p.name });
    return r;
  } catch { return 'error'; }
}

export async function findNick(nick: string): Promise<Found | null | 'error'> {
  const me = load();
  if (!me) return 'error';
  try { return await rpc<Found | null>('lm_find', { p_uid: me.uid, p_token: me.token, p_nick: cleanNick(nick) }); } catch { return 'error'; }
}

/** Nicks that start with q (2+ characters), privacy rules applied on the server. 'old' when the server lacks lm_find_many. */
export async function findNicks(q: string): Promise<Found[] | 'old' | 'error'> {
  const me = load();
  if (!me) return 'error';
  try { return (await rpc<Found[] | null>('lm_find_many', { p_uid: me.uid, p_token: me.token, p_q: cleanNick(q) })) ?? []; }
  catch (e) { return / 404$/.test(String((e as Error)?.message ?? e)) ? 'old' : 'error'; }
}

/** People from my other circles who are not yet in this one and accept invites. */
export async function circleMates(code: string): Promise<Found[]> {
  const me = load();
  if (!me) return [];
  try { return (await rpc<Found[] | null>('lm_circle_mates', { p_uid: me.uid, p_token: me.token, p_code: code })) ?? []; } catch { return []; }
}

/** 'ok' | 'closed' | 'already_in' | 'wrong_kind' | 'limit' | 'full' | 'not_member' | 'error' */
export async function sendInvite(code: string, to: string): Promise<string> {
  const me = load();
  const c = me?.circles?.find((x) => x.code === code);
  if (!me || !c || isDm(code)) return 'error';
  try { return await rpc<string>('lm_invite', { p_uid: me.uid, p_token: me.token, p_code: code, p_to: to, p_title: c.title, p_kind: c.kind ?? '' }); } catch { return 'error'; }
}

export async function inbox(): Promise<Invite[]> {
  const me = load();
  if (!me) return [];
  try { return (await rpc<Invite[]>('lm_inbox', { p_uid: me.uid, p_token: me.token })) ?? []; } catch { return []; }
}

/** Accepting adds the circle here and opens it. */
export async function answerInvite(inv: Invite, accept: boolean): Promise<boolean> {
  const me = load();
  if (!me) return false;
  try {
    const r = await rpc<{ ok: boolean; code?: string; title?: string; kind?: string } | null>('lm_answer', { p_uid: me.uid, p_token: me.token, p_id: inv.id, p_accept: accept });
    if (!r?.ok) return false;
    if (accept && r.code) {
      const kind = CIRCLE_KINDS.some((k) => k.id === r.kind) ? (r.kind as CircleKind) : undefined;
      save(addCircle(me, { code: r.code, title: r.title || _t("Круг"), kind }));
      try { sessionStorage.setItem('lm.tab', 'circle'); sessionStorage.setItem('lm.autojoin', '1'); } catch { /* */ }
      reopen();
    }
    return true;
  } catch { return false; }
}

export async function blockUser(uid: string): Promise<boolean> {
  const me = load();
  if (!me) return false;
  try {
    const ok = await rpc<boolean>('lm_block', { p_uid: me.uid, p_token: me.token, p_other: uid });
    if (ok) snapDrop('chat.', 'rows', 'posts.', 'uposts.'); // their messages are not shown from the copies either
    return ok;
  } catch { return false; }
}

/**
 * Signed in by email: ties this device's profile to the email, or, on a new phone, takes over the profile
 * already tied to it (with its circles). Runs once per sign-in; reloads if the identity changed.
 */
// v2: re-run once everywhere after the fix that stopped a second email from taking over a profile tied to another email.
export const CLAIMED = 'lm.claimed2';
export async function claimByEmail(accessToken: string, authId: string, name: string) {
  try {
    if (localStorage.getItem(CLAIMED) === authId) return;
    const me = load();
    const r = await rpc<{ uid: string; token: string; name?: string; same: boolean } | null>('lm_claim', { p_uid: me?.uid ?? null, p_token: me?.token ?? null, p_name: name }, accessToken);
    if (!r?.uid) return;
    localStorage.setItem(CLAIMED, authId);
    const list = await rpc<{ code: string; title: string; kind: string }[]>('lm_circles', { p_uid: r.uid, p_token: r.token }).catch(() => []);
    const local = r.same ? me?.circles ?? [] : [];
    const merged: CircleRef[] = [...local];
    for (const c of list ?? []) {
      const kind = CIRCLE_KINDS.some((k) => k.id === c.kind) ? (c.kind as CircleKind) : undefined;
      const i = merged.findIndex((x) => x.code === c.code);
      if (i < 0) merged.push({ code: c.code, title: c.title || _t("Круг"), kind });
      else if (!c.title) pushMeta({ uid: r.uid, token: r.token, name }, merged[i]);
    }
    const next: CloudId = { uid: r.uid, token: r.token, name: r.name || (r.same ? me?.name : '') || name, circles: merged, circle: (r.same && me?.circle) || merged[0]?.code };
    save(next);
    if (!r.same) {
      try {
        localStorage.removeItem('lm.profile');
        // A returning person on a new phone: greet them by the name their profile already has.
        const rec = JSON.parse(localStorage.getItem('lm.signup') || 'null');
        if (r.name && !rec?.name) localStorage.setItem('lm.signup', JSON.stringify({ ...(rec ?? {}), name: r.name, pending: false }));
      } catch { /* */ }
      location.reload();
    }
  } catch { /* server not updated yet: try again next start */ }
}

// ---- stand-in for window.claude ----

interface State { owner: string; members: { uid: string; name: string; color: string; nick?: string; avatar?: AvatarPick; photo?: string; gender?: string }[]; docs: { coll: string; key: string; data: any }[] }
type Listener = { coll: string; next: (snap: any) => void; err: (e: any) => void };

function makeRuntime(me: CloudId & { circle: string }) {
  const copy = `state.${me.circle}`;
  // what this phone saw last is shown at once; `old` until the server has answered
  let state: State | null = snapGet<State>(copy);
  let old = Boolean(state);
  let stopped = false;
  const listeners = new Set<Listener>();
  let timer: number | undefined;
  let failing = false;

  const snapOf = (coll: string) => ({
    metadata: { fromCache: old },
    docs: (state?.docs ?? []).filter((d) => d.coll === coll).map((d) => ({ id: d.key, exists: true, data: () => d.data })),
  });
  const emit = () => listeners.forEach((l) => l.next(snapOf(l.coll)));

  async function refresh() {
    try {
      const s = await rpc<State | null>('lm_state', { p_uid: me.uid, p_token: me.token, p_code: me.circle });
      if (stopped) return;
      if (!s) {
        // I am not in this circle any more: what the copy showed goes off the screen too
        forgetCopies(me.circle);
        if (state) { state = { owner: '', members: [], docs: [] }; old = false; emit(); }
        throw new Error('not a member');
      }
      state = s; old = false; failing = false; emit();
      snapPut(copy, s);
    } catch (e) {
      if (!failing && !stopped) { failing = true; listeners.forEach((l) => l.err(e)); }
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (stopped) return;
    timer = window.setTimeout(async () => { if (document.visibilityState === 'visible') await refresh(); schedule(); }, POLL_MS);
  }
  const vis = () => { if (document.visibilityState === 'visible') refresh(); };
  document.addEventListener('visibilitychange', vis);
  window.addEventListener('online', vis);
  const fresh = refresh().then(schedule);
  const first = old ? Promise.resolve() : fresh;
  const stop = () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', vis); listeners.clear(); };

  async function write(path: string, data: any) {
    const [coll, key] = path.split('/');
    if (key !== me.uid) throw Object.assign(new Error('only own doc'), { code: 'invalid_argument' });
    const ok = await rpc<boolean>('lm_write', { p_uid: me.uid, p_token: me.token, p_code: me.circle, p_coll: coll, p_data: data });
    if (!ok) throw Object.assign(new Error('write refused'), { code: 'invalid_argument' });
    // apply locally right away, then confirm from the server
    if (state) {
      state.docs = state.docs.filter((d) => !(d.coll === coll && d.key === key));
      if (data !== null) state.docs.push({ coll, key, data });
      emit();
      snapPut(copy, state);
    }
    refresh();
  }

  const db = {
    collection(coll: string) {
      return {
        onSnapshot(next: (s: any) => void, err: (e: any) => void = () => {}) {
          const l = { coll, next, err };
          listeners.add(l);
          if (state) next(snapOf(coll));
          return () => listeners.delete(l);
        },
      };
    },
    doc(path: string) {
      return {
        set: (data: any) => write(path, JSON.parse(JSON.stringify(data))),
        delete: () => write(path, null),
      };
    },
  };

  const user = {
    id: async () => me.uid,
    isOwner: async () => { await first; return state?.owner === me.uid; },
    canEdit: async () => false,
    profiles: async (ids: string[]) => {
      await first;
      const out: Record<string, { name: string; avatarUrl: string; color: string; gender?: string }> = {};
      for (const id of ids) {
        const m = state?.members.find((x) => x.uid === id);
        out[id] = { name: m?.name || '', avatarUrl: m ? avatarUrl(m.avatar, m.avatar?.c || m.color, m.photo) : '', color: m?.avatar?.c || m?.color || '#1f7a4d', gender: m?.gender || '' };
      }
      return out;
    },
  };
  // everyone who is in the circle, also those who have not opened it yet and have no totals
  let from: State['members'] | null = null, people: CirclePerson[] = [];
  const all = () => {
    if (state && from !== state.members) { from = state.members; people = from.map((m) => ({ uid: m.uid, name: m.name || '', nick: m.nick || '', color: m.avatar?.c || m.color || '#1f7a4d', avatarUrl: avatarUrl(m.avatar, m.avatar?.c || m.color, m.photo) })); }
    return people;
  };
  return { db, user, stop, code: me.circle, all };
}

export interface CirclePerson { uid: string; name: string; nick: string; color: string; avatarUrl: string }
const NOBODY: CirclePerson[] = [];
/** The people of the circle that is open now (the same array until something changes); empty for any other chat. */
export const circlePeople = (code: string | undefined): CirclePerson[] => (rt && code && rt.code === code ? rt.all() : NOBODY);

let rt: ReturnType<typeof makeRuntime> | null = null;
/** Connects to the circle that is current now. */
function connect() {
  rt?.stop();
  const me = load();
  rt = me?.circle ? makeRuntime(me as CloudId & { circle: string }) : null;
}

/** Sign-up from the landing page: retry sending it if the first attempt failed. */
function flushSignup() {
  try {
    const rec = JSON.parse(localStorage.getItem('lm.signup') || 'null');
    if (!rec?.pending || !rec.email) return;
    rpc('lm_signup', { p_name: rec.name, p_email: rec.email, p_lang: rec.lang, p_source: rec.source || '' })
      .then(() => localStorage.setItem('lm.signup', JSON.stringify({ ...rec, pending: false })))
      .catch(() => { /* try again next time */ });
  } catch { /* */ }
}

/** Name typed on the landing page, used to greet the user in the app. */
export function signupName(): string {
  try { return own(JSON.parse(localStorage.getItem('lm.signup') || 'null')?.name as string) || ''; } catch { return ''; }
}

if (isCloud) {
  flushSignup();
  const a = authMe();
  if (a && localStorage.getItem(CLAIMED) !== a.id) accessToken().then((t) => { if (t) void claimByEmail(t, a.id, signupName() || a.name || ''); });
  const up = snapReady.then(connect);
  window.claude = {
    use: async (name: string) => { await up; return name === 'db' ? rt?.db ?? null : name === 'user' ? rt?.user ?? null : null; },
  };
}

/** Sign-out: forget this device's circle identity so the next email does not inherit it. Signing in again brings it back. */
export function forgetIdentity() {
  try {
    const drop: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || '';
      if (k === LS || k === 'lm.claimed' || k === CLAIMED || k === 'lm.profile' || k === 'lm.signup' || /^lm\.(cg|ask|ch|acc|amir)\./.test(k)) drop.push(k);
    }
    drop.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem('lm.admin');
    localStorage.removeItem('lm.owner');
  } catch { /* */ }
}

/** Any RPC, as anyone or with a bearer token. */
export const cloudRpc = <T,>(fn: string, args: Record<string, unknown>, bearer?: string) => rpc<T>(fn, args, bearer);
/** cloudRpc() with progress of the bytes going up / coming down. */
export const cloudRpcProg = <T,>(fn: string, args: Record<string, unknown>, p: Prog, bearer?: string) => rpcX<T>(fn, args, p, bearer);

/** Calls an RPC as me (uid + token added). Throws when there is no identity or the call fails. */
export async function meRpc<T>(fn: string, args: Record<string, unknown> = {}, quiet?: number): Promise<T> {
  const me = load();
  if (!me) throw new Error('no identity');
  return rpc<T>(fn, { p_uid: me.uid, p_token: me.token, ...args }, undefined, quiet);
}
/** An RPC as me that still leaves when the page is closing. */
export function meBeacon(fn: string, args: Record<string, unknown>) {
  const me = load();
  if (!me) return;
  try { void fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', keepalive: true, headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_uid: me.uid, p_token: me.token, ...args }) }).catch(() => {}); } catch { /* */ }
}
/** meRpc() with progress (uploads and big downloads: files, voice, stories). */
export async function meRpcProg<T>(fn: string, args: Record<string, unknown>, p: Prog): Promise<T> {
  const me = load();
  if (!me) throw new Error('no identity');
  return rpcX<T>(fn, { p_uid: me.uid, p_token: me.token, ...args }, p);
}
const HAS = 'lm.has';
/** Probes for a server function without an identity: true when it exists. A «yes» is remembered on this phone for a month:
 *  functions are only added, and asking again before every first request made the feed and the chats wait. */
export async function serverHas(fn: string, args: Record<string, unknown>): Promise<boolean> {
  const k = `${fn}(${Object.keys(args).sort().join()})`;
  const seen = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(HAS) || '{}') ?? {}; } catch { return {}; } };
  if (Date.now() - (seen()[k] ?? 0) < 30 * 86400000) return true;
  try { await rpc(fn, args); } catch { return false; }
  try { localStorage.setItem(HAS, JSON.stringify({ ...seen(), [k]: Date.now() })); } catch { /* */ }
  return true;
}
