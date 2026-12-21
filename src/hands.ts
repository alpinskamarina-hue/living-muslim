// «Руки помощникам» (20.12.2026, макет /mnt/project-files/team-hands): what each of the first wave may do by itself,
// the journal of its steps with «Откатить» (24 hours) and «Применить» for a change of something already published.
// The list of hands is the same as HANDS in api/_hands.js (keep both in step).
import { accessToken } from './auth';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type HandRisk = 'read' | 'auto' | 'wait';
export interface Hand { name: string; risk: HandRisk; ru: string }
export type HandAgent = 'safir' | 'rashid' | 'hakim' | 'katiba' | 'khabar' | 'bashir';
export const HANDS: Record<HandAgent, Hand[]> = {
  safir: [
    { name: 'safir_post_edit', risk: 'auto', ru: 'Поправить черновик поста' },
    { name: 'safir_post_move', risk: 'auto', ru: 'Перенести время' },
    { name: 'safir_post_skip', risk: 'auto', ru: 'Снять из плана (в «Пропущено»)' },
    { name: 'safir_post_add', risk: 'auto', ru: 'Добавить пост в план' },
    { name: 'safir_out_fix', risk: 'wait', ru: 'Правка вышедшего поста (Telegram, YouTube, Instagram, Facebook)' },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче' },
  ],
  rashid: [
    { name: 'page_check', risk: 'read', ru: 'Проверить страницу (ответ, noindex, sitemap)' },
    { name: 'page_ping', risk: 'auto', ru: 'Сообщить поисковикам (IndexNow: Bing, Яндекс)' },
    { name: 'task_close', risk: 'auto', ru: 'Закрыть задачу, когда проверил' },
    { name: 'task_later', risk: 'auto', ru: 'Перепроверить через N дней' },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче' },
  ],
  hakim: [
    { name: 'page_check', risk: 'read', ru: 'Проверить сервис или страницу вживую' },
    { name: 'task_find', risk: 'read', ru: 'Найти похожие задачи (дубли)' },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче' },
  ],
  katiba: [
    { name: 'katiba_edit', risk: 'auto', ru: 'Переписать черновик, поставить время' },
    { name: 'katiba_skip', risk: 'auto', ru: 'Убрать черновик' },
  ],
  khabar: [
    { name: 'khabar_edit', risk: 'auto', ru: 'Переписать черновик новости' },
    { name: 'khabar_skip', risk: 'auto', ru: 'Убрать новость' },
  ],
  bashir: [
    { name: 'bashir_edit', risk: 'auto', ru: 'Переписать ответ' },
    { name: 'bashir_archive', risk: 'auto', ru: 'Убрать старые черновики в архив' },
  ],
};
export const NEVER: Record<HandAgent, string[]> = {
  safir: ['Удалить вышедший пост', 'Видео сверх бюджета', 'Писать людям в комментариях'],
  rashid: ['Менять тексты статей', 'Удалять страницы'],
  hakim: ['Менять код и базу (это Claude после твоего «Выложить»)'],
  katiba: ['Опубликовать пост'], khabar: ['Опубликовать новость'], bashir: ['Опубликовать ответ от твоего имени'],
};
export const HAND_AGENTS = Object.keys(HANDS) as HandAgent[];

export interface HandsCfg { off?: Partial<Record<HandAgent, boolean>>; tool?: Record<string, boolean>; trust?: TrustCfg }
export const handOn = (cfg: HandsCfg | null | undefined, agent: HandAgent, name: string) => !(cfg?.off?.[agent]) && cfg?.tool?.[`${agent}.${name}`] !== false;

export type ActSt = 'done' | 'wait' | 'applied' | 'undone' | 'manual' | 'no' | 'fail';
export interface TeamAct {
  id: number; at: string; agent: HandAgent; task?: string; kind: string; title: string; risk: 'auto' | 'wait'; status: ActSt;
  data: { id?: number; net?: string; topic?: string; link?: string; before?: string; text?: string; title?: string; why?: string; [k: string]: unknown };
  undo?: unknown; note: string; done_at?: string;
}
export interface HandsState { cfg: HandsCfg; list: TeamAct[] }
/** A step of a task, kept on the task card (api/_task_run.js). */
export interface TaskStep { k: string; t: string; ok: boolean; wait?: boolean; act?: number }

export const UNDO_H = 24;
export const canUndo = (a: TeamAct, now = Date.now()) => a.status === 'done' && !!a.undo && Date.parse(a.done_at || a.at) > now - UNDO_H * 3600000;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
/** The journal of N days and the switches; null when supabase/team-hands.sql is not run. */
export const handsLoad = (days = 7) => rpc<HandsState | null>('lm_team_actions_list', { p_days: days });
export interface HandsRes { ok?: boolean; error?: string; text?: string; manual?: string; link?: string; rule?: boolean; cfg?: HandsCfg }
export async function handsOp(body: Record<string, unknown>): Promise<HandsRes> {
  const t = await accessToken();
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'hands', ...body }) });
    return (await r.json().catch(() => ({ error: 'net' }))) as HandsRes;
  } catch { return { error: 'net' }; }
}
/** Changes of published posts that wait for «Применить» (cards in «Решить»). */
export const handsWaiting = (s: HandsState | null) => (s?.list || []).filter((a) => a.status === 'wait');
/** «Сделали сами» line: steps done in the last day. */
export const handsDoneDay = (s: HandsState | null, now = Date.now()) => (s?.list || []).filter((a) => (a.status === 'done' || a.status === 'applied') && Date.parse(a.at) > now - 86400000).length;
export const actTime = (iso: string) => new Date(iso).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ===== «Доверие по риску» (шаг 2, 20.12.2026, api/_team_trust.js) =====
export type TrustKey = 'safir_tg' | 'safir_typo' | 'rashid_week' | 'bashir_old';
export const TRUST: Record<TrustKey, { agent: HandAgent; ru: string; sub: string; undo: string }> = {
  safir_tg: { agent: 'safir', ru: 'Пост в Telegram-канал из утверждённого плана', sub: 'выходит в своё время, за 30 мин видно в «Выйдет само»; ночью ждёт утра; до 3 в день', undo: 'Снять' },
  safir_typo: { agent: 'safir', ru: 'Исправить опечатку в вышедшем посте', sub: 'только мелкая правка в Telegram, до 3% текста', undo: 'Откатить' },
  rashid_week: { agent: 'rashid', ru: 'Недельные задачи команде без «Поставить»', sub: 'это внутри команды, людям не видно', undo: 'Отменить' },
  bashir_old: { agent: 'bashir', ru: 'Черновики старше 3 дней сами в архив', sub: 'отвечать уже поздно', undo: 'Вернуть' },
};
export interface TrustCfg { all_off?: boolean; stop_ids?: number[]; back?: Partial<Record<TrustKey, { at: string; why: string }>>; up?: Partial<Record<TrustKey, string>>; safir_tg?: boolean; safir_typo?: boolean; rashid_week?: boolean; bashir_old?: boolean }
export const trustOn = (cfg: HandsCfg | null | undefined, k: TrustKey) => !cfg?.trust?.all_off && cfg?.trust?.[k] !== false;
/** The button that takes back what went out by itself. */
export const undoLabel = (kind: string) => (/_pub$|^safir_auto$/.test(kind) ? 'Снять' : kind === 'bashir_old' ? 'Вернуть' : kind === 'rashid_week' ? 'Отменить' : 'Откатить');

const amsParts = (ms: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute };
};
/** 22:00–07:00 Amsterdam → 07:30 of the morning (the same as api/_team_trust.js nightMove). */
export function nightMove(ms: number) {
  const a = amsParts(ms);
  if (a.hh >= 7 && a.hh < 22) return ms;
  const day = a.hh >= 22 ? new Date(Date.parse(`${a.day}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : a.day;
  const guess = Date.parse(`${day}T07:30:00Z`);
  const g = amsParts(guess);
  return guess - (Date.parse(`${g.day}T${String(g.hh).padStart(2, '0')}:${String(g.mm).padStart(2, '0')}:00Z`) - guess);
}
/** When Сафир's post goes out by itself (ms), 0 if it waits for the owner. The same as api/_team_trust.js sfAutoAt. */
export function sfAutoAt(x: { id: number; kind: string; status: string; at?: string | null; script?: { text?: string } | null }, cfg: HandsCfg | null | undefined, now = Date.now()) {
  if (!trustOn(cfg, 'safir_tg') || x.kind !== 'tg' || x.status !== 'script' || !String(x.script?.text || '').trim()) return 0;
  if ((cfg?.trust?.stop_ids || []).includes(x.id)) return 0;
  const at = Date.parse(x.at || '');
  if (!Number.isFinite(at) || at < now - 6 * 3600000) return 0;
  return nightMove(Math.max(at, now));
}
