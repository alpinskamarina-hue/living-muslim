// Никах v2 (mockup approved 05.12.2026): a deeper profile in 5 steps, a sister decides herself whether she searches
// with a wali, «Рядом с тобой» (profiles of the other gender nearby after filling one's own and agreeing to the rules),
// a photo by the person's choice, «Интересна/Интересен» → «да» → contacts. Server: supabase/nikah-open.sql.
import { useEffect, useState } from 'react';
import { isCloud, meRpc, serverHas } from './cloud';
import { _t } from './i18n';
import type { NkData } from './nikah';

type G = 'm' | 'f' | '';
export interface Opt { v: string; m: string; f?: string }
/** Choice fields kept as codes, labelled by the person's gender (m = brother, f = sister). */
const O = (v: string, m: string, f?: string): Opt => ({ v, m, f });

export const OPTS = (): Partial<Record<keyof NkData, Opt[]>> => ({
  marital: [O('never', _t("не был женат"), _t("не была замужем")), O('divorced', _t("разведён"), _t("разведена")), O('widow', _t("вдовец"), _t("вдова")), O('married', _t("женат, ищу вторую жену"))],
  have: [O('none', _t("нет")), O('yes', _t("есть")), O('with', _t("есть, живут со мной"))],
  prayer: [O('five', _t("5 раз в день")), O('try', _t("стараюсь 5 раз")), O('start', _t("начинаю"))],
  quran: [O('learn', _t("учусь читать")), O('read', _t("читаю")), O('hifz', _t("знаю наизусть часть")), O('hafiz', _t("хафиз"), _t("хафиза"))],
  madhab: [O('hanafi', _t("ханафи")), O('shafii', _t("шафии")), O('maliki', _t("малики")), O('hanbali', _t("ханбали")), O('any', _t("не важно"))],
  dress: [O('hijab', _t("хиджаб")), O('niqab', _t("никаб")), O('notyet', _t("пока без хиджаба"))],
  move: [O('yes', _t("возможен")), O('country', _t("в пределах страны")), O('no', _t("нет"))],
  kids: [O('want', _t("хочу")), O('discuss', _t("обсудим")), O('no', _t("не хочу"))],
  wDist: [O('city', _t("мой город")), O('100', _t("до 100 км")), O('country', _t("моя страна")), O('world', _t("весь мир"))],
  wWork: [O('home', _t("жена дома"), _t("буду дома")), O('work', _t("жена работает"), _t("буду работать")), O('discuss', _t("обсудим"))],
  wPoly: [O('first', _t("ищу первую жену")), O('second', _t("ищу вторую жену")), O('yes', '', _t("готова")), O('no', '', _t("не готова")), O('maybe', '', _t("можно обсудить"))],
  wChild: [O('yes', _t("приму ребёнка")), O('discuss', _t("обсудим")), O('no', _t("нет"))],
});
/** The answers a brother or a sister can pick for a field. */
export const optsFor = (k: keyof NkData, g: G): Opt[] => {
  const l = OPTS()[k] ?? [];
  if (k === 'wPoly') return l.filter((o) => (g === 'f' ? ['yes', 'no', 'maybe'] : ['first', 'second']).includes(o.v));
  if (k === 'marital' && g === 'f') return l.filter((o) => o.v !== 'married');
  return l;
};
export const optLabel = (o: Opt, g: G) => (g === 'f' && o.f ? o.f : o.m || o.f || o.v);

// Multi-choice fields: codes joined with ','.
export const MULTI = {
  langs: (): Opt[] => [O('ru', _t("русский")), O('en', _t("английский")), O('ar', _t("арабский")), O('tr', _t("турецкий")), O('tt', _t("татарский")), O('uz', _t("узбекский")), O('de', _t("немецкий")), O('nl', _t("нидерландский")), O('fr', _t("французский"))],
  traits: (): Opt[] => [O('calm', _t("спокойный"), _t("спокойная")), O('caring', _t("заботливый"), _t("заботливая")), O('humor', _t("с юмором")), O('active', _t("активный"), _t("активная")), O('home', _t("домашний"), _t("домашняя")), O('reliable', _t("надёжный"), _t("надёжная")), O('patient', _t("терпеливый"), _t("терпеливая")), O('open', _t("открытый"), _t("открытая"))],
  wValues: (): Opt[] => [O('prayer', _t("намаз")), O('kind', _t("доброта")), O('knowledge', _t("знание")), O('resp', _t("ответственность")), O('humor', _t("чувство юмора")), O('family', _t("семья"))],
};
export const multiOf = (v?: string) => (v ? v.split(',').filter(Boolean) : []);

/** What a stored value means for people: a code from the lists above, or the old free text as it was written. */
export function show(k: keyof NkData, v: string | undefined, g: G): string {
  if (!v) return '';
  const m = (MULTI as Record<string, (() => Opt[]) | undefined>)[k];
  if (m) { const l = m(); return multiOf(v).map((c) => { const o = l.find((x) => x.v === c); return o ? optLabel(o, g) : c; }).join(', '); }
  const o = (OPTS()[k] ?? []).find((x) => x.v === v);
  return o ? optLabel(o, g) : v;
}

/** «Готова быть второй женой?» / «Ищу» (Nasim 05.12: a sister always answers it, it is required). */
export const polyQ = (g: G) => (g === 'f' ? _t("Готова быть второй женой?") : _t("Какую жену ищу"));

// ── «Кого ищу»: how many of my wishes the other profile meets («8 из 9 совпало»). ──
const DIST: Record<string, number> = { city: 30, '100': 100, country: 800, world: 0 };
export const distKm = (d?: string) => DIST[d ?? ''] ?? 100;
export function match(me: NkData, o: NkData, km: number, myG: G): { n: number; of: number; hits: string[] } {
  const hits: string[] = [];
  let of = 0;
  const t = (k: string, ok: boolean | null) => { if (ok === null) return; of++; if (ok) hits.push(k); };
  const age = Number(o.age); const lo = Number(me.wAgeFrom); const hi = Number(me.wAgeTo);
  t('age', age && (lo || hi) ? (!lo || age >= lo) && (!hi || age <= hi) : null);
  t('dist', me.wDist ? (me.wDist === 'world' || !km || km <= distKm(me.wDist)) : null);
  t('prayer', me.prayer && o.prayer ? o.prayer === me.prayer || o.prayer === 'five' : null);
  t('madhab', me.madhab && o.madhab ? me.madhab === 'any' || o.madhab === 'any' || me.madhab === o.madhab : null);
  t('kids', me.kids && o.kids ? me.kids === 'discuss' || o.kids === 'discuss' || me.kids === o.kids : null);
  t('work', me.wWork && o.wWork ? me.wWork === 'discuss' || o.wWork === 'discuss' || me.wWork === o.wWork : null);
  const second = myG === 'm' ? me.wPoly === 'second' : o.wPoly === 'second';
  const herAns = myG === 'm' ? o.wPoly : me.wPoly;
  t('poly', me.wPoly && o.wPoly ? !second || herAns !== 'no' : null);
  t('child', o.have ? o.have === 'none' || me.wChild !== 'no' : null);
  t('move', me.move && o.move ? km <= 30 || me.move !== 'no' || o.move !== 'no' : null);
  const want = multiOf(me.wValues); const tr = multiOf(o.traits);
  t('values', want.includes('prayer') && o.prayer ? o.prayer !== 'start' : want.includes('humor') && tr.length ? tr.includes('humor') : null);
  return { n: hits.length, of, hits };
}

/** How full my profile is (the 5 steps), and the first step that still has gaps. */
export const STEP_KEYS: (keyof NkData)[][] = [
  ['age', 'height', 'marital', 'have', 'country', 'city', 'langs'],
  ['prayer', 'quran', 'madhab'],
  ['edu', 'work', 'move', 'traits'],
  ['wAgeFrom', 'wAgeTo', 'wDist', 'wValues', 'kids', 'wWork', 'wPoly', 'wChild'],
];
export function fullness(d: NkData): { pct: number; gap: number } {
  const all = STEP_KEYS.flat();
  const n = all.filter((k) => d[k]).length;
  const gap = STEP_KEYS.findIndex((l) => l.some((k) => !d[k]));
  return { pct: Math.round((n / all.length) * 100), gap };
}

// ── server ──
export interface NkMine2 { self_wali: boolean; open: boolean; photo: 'none' | 'blur' | 'open'; pic: string | null; contact: string; consent: boolean; place: boolean; listed: boolean;
  /** Мухтасиб's check (supabase/nikah-mh.sql): wait → ok, or hold (with what to fix), or fake. Absent before that SQL. */
  mh?: 'wait' | 'ok' | 'hold' | 'fake'; mh_fix?: string | null; mh_at?: string;
  /** The photo was confirmed by a selfie (supabase/nikah-app.sql). */ selfie?: boolean }
export interface NkOpen { uid: string; gender: 'm' | 'f'; data: NkData; about: string; km: number; wali: boolean; photo: 'none' | 'blur' | 'open'; pic: string | null; blur: string | null; like: 'new' | 'yes' | 'no' | null; contact: string }
export type NkNear = { state: 'ok'; left: number; list: NkOpen[] } | { state: 'profile' | 'place' | 'consent' | 'auth' };
export interface NkLikeIn { id: string; status: 'new' | 'yes'; photo_ok: boolean; created: string; for: string; card: NkOpen }
export interface NkLikeOut { id: string; status: 'new' | 'yes'; created: string; card: NkOpen }

let openP: Promise<boolean> | null = null;
/** true once nikah-open.sql is in the base. */
export function nikahOpenReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  openP ??= serverHas('lm_nikah_mine2', { p_uid: null, p_token: '' });
  return openP;
}
export function useNikahOpenReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { nikahOpenReady().then(setOk); }, []);
  return ok;
}

let mine2: NkMine2 | null = null;
const subs = new Set<(x: NkMine2 | null) => void>();
export async function refreshMine2() {
  if (!(await nikahOpenReady())) return null;
  try { mine2 = await meRpc<NkMine2 | null>('lm_nikah_mine2'); } catch { return mine2; }
  subs.forEach((f) => f(mine2));
  return mine2;
}
export function useMine2(on = true) {
  const [x, setX] = useState(mine2);
  useEffect(() => { if (!on) return; subs.add(setX); void refreshMine2(); return () => { subs.delete(setX); }; }, [on]);
  return x;
}

export const nikahPic = (full: string | null, blur: string | null) => meRpc<string>('lm_nikah_pic', { p_full: full, p_blur: blur }).catch(() => 'error');
export const nikahConsent = () => meRpc<boolean>('lm_nikah_consent').catch(() => false);
export const nikahNear = (km: number) => meRpc<NkNear | null>('lm_nikah_near', { p_km: km }).catch(() => null);
export const nikahLike = (to: string) => meRpc<string>('lm_nikah_like', { p_to: to }).catch(() => 'error');
export const nikahLikeAnswer = (id: string, act: 'yes' | 'no' | 'photo') => meRpc<string>('lm_nikah_like_answer', { p_id: id, p_act: act }).catch(() => 'error');
export const nikahLikes = () => meRpc<{ in: NkLikeIn[]; out: NkLikeOut[] } | null>('lm_nikah_likes').catch(() => null);
export const nikahHide = (o: string) => meRpc<boolean>('lm_nikah_hide', { p_other: o }).catch(() => false);
export const nikahReport = (o: string, reason: string) => meRpc<boolean>('lm_nikah_report', { p_other: o, p_reason: reason }).catch(() => false);

/** My place for «≈ км»: the city the app already knows (settings), rounded on the server to ~1 km. */
export function myPlace(): { lat: number; lng: number; place: string } | null {
  try {
    const s = JSON.parse(localStorage.getItem('qadam.v1') || 'null')?.settings;
    if (s && typeof s.lat === 'number' && typeof s.lng === 'number') return { lat: s.lat, lng: s.lng, place: s.place || '' };
  } catch { /* */ }
  return null;
}

/** A photo from the phone → a small picture (≈480 px) and a tiny one that is shown blurred. */
export async function makePics(file: File): Promise<{ full: string; blur: string } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const draw = (w: number, q: number) => {
      const s = Math.min(1, w / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    };
    let full = draw(520, 0.72);
    if (full.length > 150000) full = draw(400, 0.6);
    const blur = draw(28, 0.5);
    return full.length <= 160000 && blur.length <= 8000 ? { full, blur } : null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}
