// Никах как мини-приложение «от анкеты до никаха» (Ильгиз 13.12.2026, макет утверждён): rooms inside the app instead of
// a phone number after «да», the stages of a pair, trust badges, filters, «кто смотрел», «поднять», the tariff.
// Server: supabase/nikah-app.sql. The profile itself, likes and the photo stay in src/nikahOpen.ts.
import { useEffect, useState } from 'react';
import { isCloud, cloudMe, meRpc, serverHas } from './cloud';
import { _t, LANG } from './i18n';
import { accessToken } from './auth';
import type { NkOpen } from './nikahOpen';

/** The card of src/nikahOpen.ts plus the trust badges and the room with this person. */
export interface NkCard2 extends NkOpen { selfie?: boolean; vouch?: number; wali_on?: boolean; fresh?: boolean; room?: string | null }
export type NkSort = 'match' | 'km' | 'new';
export interface NkFilter { age_lo?: string; age_hi?: string; country?: string; madhab?: string; have?: '' | 'yes' | 'no'; poly?: '' | 'ok'; selfie?: '' | '1' }
export type NkNear2 = { state: 'ok'; paid: boolean; left: number; list: NkCard2[] } | { state: 'profile' | 'place' | 'consent' | 'auth' };
export type Stage = 'talk' | 'meet' | 'istikhara' | 'nikah';
export interface NkMeet { when?: string; place?: string; by?: string; ok_m?: boolean; ok_f?: boolean; ok_w?: boolean }
export interface NkRoom {
  id: string; status: 'open' | 'closed' | 'done'; stage: Stage; q_idx: number; q_turn: 0 | 1; meet: NkMeet;
  role: 'm' | 'f' | 'wali'; c_me: boolean; c_n: number; contacts: { m: string; f: string } | null;
  wali_on: boolean; wali_name: string | null; wali_read: number | null;
  created: string; last_at: string; closed_at: string | null; closed_why: string; done_at: string | null; closed_me: boolean | null;
  unread: number; last: { body: string; kind: 'text' | 'sys'; me: boolean | null; at: string } | null;
  other: NkCard2; ward: { uid: string; name: string; data: NkOpen['data'] } | null;
}
export interface NkMsg { id: number; uid: string | null; kind: 'text' | 'sys'; body: string; q: number | null; at: string; me: boolean | null; who: '' | 'm' | 'f' | 'wali' }
export interface NkRooms { cap: number; open: number; paid: boolean; list: NkRoom[] }
export interface NkToday {
  has: boolean; paid: boolean; likes_new: number; yes_new: number; unread: number; rooms: NkRoom[]; views7: number;
  pairs: number; listed: number; wards: number; left: number; new_cards: NkCard2[];
}
export interface NkViews { n: number; paid: boolean; list: NkCard2[] }

/** The 10 questions of a room, by turns; the brother answers each one first. */
export const ROOM_QS = (): string[] => [
  _t("Какой ты видишь семью через 5 лет?"),
  _t("Какое место в твоей жизни занимают намаз и Коран?"),
  _t("Где будем жить и как смотришь на переезд?"),
  _t("Дети: когда, сколько и как воспитывать?"),
  _t("Как делим заботы по дому и деньги?"),
  _t("Как ты видишь работу жены после рождения детей?"),
  _t("Отношения с родителями обеих сторон: как часто видимся, кто решает?"),
  _t("Что для тебя важнее всего в муже или жене?"),
  _t("Что тебя сильнее всего огорчает и как ты успокаиваешься?"),
  _t("Как решаем спор, когда не согласны друг с другом?"),
];
export const Q_N = 10;
export const STAGES = (): { k: Stage | 'done'; t: string; s: string }[] => [
  { k: 'talk', t: _t("Знакомство"), s: _t("10 вопросов по очереди, потом свободный разговор") },
  { k: 'meet', t: _t("Встреча семей"), s: _t("Дата и место; вали одобряет") },
  { k: 'istikhara', t: _t("Истихара"), s: _t("Дуа и 2 ракаата (Бухари, 1162)") },
  { k: 'nikah', t: _t("Никах"), s: _t("Чек-лист: махр, вали, 2 свидетеля, имам, валима") },
  { k: 'done', t: _t("Мы заключили никах"), s: _t("Анкеты закрываются, круг получит весточку") },
];
export const stageIdx = (s: Stage | 'done') => STAGES().findIndex((x) => x.k === s);

let readyP: Promise<boolean> | null = null;
/** true once nikah-app.sql is in the base. */
export function nikahAppReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  readyP ??= serverHas('lm_nikah_today', { p_uid: null, p_token: '' });
  return readyP;
}
export function useNikahAppReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { void nikahAppReady().then(setOk); }, []);
  return ok;
}

export const nikahNear2 = (km: number, f: NkFilter, sort: NkSort) => meRpc<NkNear2 | null>('lm_nikah_near2', { p_km: km, p_f: f, p_sort: sort }).catch(() => null);
export const nikahRooms = () => meRpc<NkRooms | null>('lm_nikah_rooms').catch(() => null);
export const nikahRoom = (id: string, after = 0) => meRpc<{ room: NkRoom; msgs: NkMsg[]; reads: Record<string, number> } | null>('lm_nikah_room', { p_id: id, p_after: after }).catch(() => null);
export const nikahSay = (id: string, body: string) => meRpc<string>('lm_nikah_say', { p_id: id, p_body: body }).catch(() => 'error');
export const nikahContact = (id: string) => meRpc<{ state: 'ok' | 'nocontact'; c_n?: number; room?: NkRoom } | null>('lm_nikah_contact', { p_id: id }).catch(() => null);
export const nikahStage = (id: string, stage: Stage | 'done') => meRpc<string>('lm_nikah_stage', { p_id: id, p_stage: stage }).catch(() => 'error');
export const nikahMeet = (id: string, act: 'set' | 'ok', when = '', place = '') => meRpc<NkRoom | null>('lm_nikah_meet', { p_id: id, p_act: act, p_when: when, p_place: place }).catch(() => null);
export const nikahClose = (id: string, why = '') => meRpc<boolean>('lm_nikah_close', { p_id: id, p_why: why }).catch(() => false);
export const nikahVouch = (target: string, on = true) => meRpc<number>('lm_nikah_vouch', { p_target: target, p_on: on }).catch(() => -1);
export const nikahViewsMe = () => meRpc<NkViews | null>('lm_nikah_views_me').catch(() => null);
export const nikahBoost = () => meRpc<string>('lm_nikah_boost').catch(() => 'error');
export const nikahToday = () => meRpc<NkToday | null>('lm_nikah_today').catch(() => null);

/** «Подтвердить фото селфи»: the selfie goes to /api/ask (op nkselfie) next to the profile photo; only the verdict is kept. */
export async function nikahSelfie(file: File): Promise<'yes' | 'no' | 'unsure' | 'nopic' | 'limit' | 'signin' | 'net'> {
  const me = cloudMe();
  const token = await accessToken().catch(() => null);
  if (!me || !token) return 'signin';
  const b64 = await shrink(file);
  if (!b64) return 'net';
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ op: 'nkselfie', me: { uid: me.uid, token: me.token }, image: b64, type: 'image/jpeg' }) });
    if (r.status === 429) return 'limit';
    if (r.status === 401) return 'signin';
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return 'net';
    return j.verdict === 'yes' || j.verdict === 'no' || j.verdict === 'unsure' || j.verdict === 'nopic' ? j.verdict : 'unsure';
  } catch { return 'net'; }
}
async function shrink(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const s = Math.min(1, 640 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75).split(',')[1] ?? null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/** «2 ч назад», «вчера», «3 дек». */
export function ago(iso: string): string {
  const d = new Date(iso); const m = Math.round((Date.now() - d.getTime()) / 60000);
  if (m < 2) return _t("только что");
  if (m < 60) return _t("{0} мин назад", m);
  const h = Math.round(m / 60);
  if (h < 24) return _t("{0} ч назад", h);
  const days = Math.round(h / 24);
  if (days === 1) return _t("вчера");
  if (days < 7) return _t("{0} дн. назад", days);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
/** The day of a room, from 1. */
export const roomDay = (r: NkRoom) => Math.max(1, Math.ceil((Date.now() - new Date(r.created).getTime()) / 86400000));
export const TIPS = (): string[] => [
  _t("«Выбирайте ради религии» (Бухари, 5090). Спроси о намазе раньше, чем о работе."),
  _t("Первая встреча при махраме или в людном месте, без уединения."),
  _t("Истихара не «знак во сне», а дуа и спокойствие в решении."),
  _t("Махр — право жены. Обсудите его прямо, без стеснения."),
  _t("Вопросы семьям лучше задать до никаха, чем выяснять после."),
  _t("Честность в анкете — половина баракята."),
  _t("Тишина 14 дней закрывает комнату сама: лучше сказать «не сложилось», чем молчать."),
];

// ── Юсуф и Марьям в Никахе, вопросы команде (26.12.2026, supabase/nikah-desk2.sql) ──
export interface NkPairM { n: number; of: number; hits: string[] }
export interface NkHelp {
  /** A sister: a fitting profile nobody told him about; a brother: the one who pressed «Интересен» after it. */
  pair: { id: number; m: NkPairM; card: NkCard2 } | null;
  /** off: this person switched suggestions off; on: they work at all; team: agreed that the team may read the profile. */
  off: boolean; on: boolean; team: boolean;
  wards: { name: string; m: NkPairM; age: string | null; country: string | null; city: string | null }[];
  quests: { id: number; t: string; st: 'wait' | 'done' | 'skip'; ans: string; at: string | null; seen: boolean; created: string }[];
}
export const nikahHelp = () => meRpc<NkHelp | null>('lm_nikah_help').catch(() => null);
export const nikahHelpAct = (act: 'open' | 'no' | 'on' | 'off' | 'team' | 'team_no' | 'read', id: number | null = null) => meRpc<boolean>('lm_nikah_help_act', { p_act: act, p_id: id }).catch(() => false);
export const nikahAsk = (text: string) => meRpc<string>('lm_nikah_ask', { p_text: text, p_lang: LANG }).catch(() => 'error');
/** The name this person gave their assistant, else Юсуф or Марьям. */
export function nikahAiName(g: 'm' | 'f'): string {
  try { const n = JSON.parse(localStorage.getItem('qadam.v1') || 'null')?.settings?.aiName; if (typeof n === 'string' && n.trim()) return n.trim().slice(0, 30); } catch { /* */ }
  return g === 'f' ? _t("Марьям") : _t("Юсуф");
}
