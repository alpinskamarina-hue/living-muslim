// «Башир · маркетолог» (06.12.2026, mockup /mnt/project-files/bashir approved): data of «Штаб» → Башир
// (supabase/bashir.sql) and his server actions (api/ask.js op 'bashir' → api/_bashir.js).
// He finds questions online and drafts replies; the owner posts them himself. Nothing is posted by the app.
import { accessToken } from './auth';
import { noAi, rdPhase } from './redditPlan.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type BsPlat = 'reddit' | 'x' | 'youtube' | 'telegram' | 'web';
// The same keys as api/_bashir.js PLATS / TOPICS. [name, what he looks at, short sign]
export const BS_PLAT: Record<BsPlat, [string, string, string]> = {
  reddit: ['Reddit', 'r/islam, r/reverts, r/MuslimLounge…', 'r'],
  x: ['X (Twitter)', 'RU и EN по ключевым словам', 'X'],
  youtube: ['YouTube', 'комментарии под исламскими видео', '▶'],
  telegram: ['Telegram-каналы', 'только каналы из твоего списка', '✈'],
  web: ['Блоги, форумы, Quora', 'через поиск Google', '⌕'],
};
export const BS_PLATS = Object.keys(BS_PLAT) as BsPlat[];
export const BS_TOPIC: Record<string, [string, boolean?]> = {
  new: ['Новые мусульмане'], namaz: ['Намаз'], ramadan: ['Рамадан'], umrah: ['Умра'], halal: ['Халяль'], habits: ['Привычки, Коран'], nikah: ['Никах', true],
};
export const BS_OFF: Record<string, string> = { off: 'Не по теме или не вопрос', old: 'Старше недели', promo: 'Реклама и продавцы', dispute: 'Споры и политика', answered: 'Уже хорошо ответили' };

export interface BsItem {
  id: number; created: string; plat: BsPlat; topic: string; url: string; place: string; author: string; title: string; body: string;
  stats: { rank?: number; score?: number; comments?: number; likes?: number; views?: number; ru_post?: string; ru_reply?: string; hints?: string[] }; posted: string | null; lang: 'ru' | 'en';
  why: string; rules: string; link_ok: boolean; reply: string; link_line: string; code: string;
  mode: 'none' | 'end' | 'profile'; status: 'draft' | 'done' | 'skipped'; done_at: string | null; clicks: number;
}
export interface BsCfg {
  hired?: boolean; off?: boolean; topics?: Record<string, boolean>; plats?: Partial<Record<BsPlat, boolean>>; tg?: string[];
  at?: number[]; max?: number; per_plat?: number; link_every?: number; honest?: boolean; push?: boolean; voice?: string[]; keep?: string[];
  /** Reddit (30.12.2026): the day of the first reply and how many since */
  rd?: { start?: string; n?: number };
  /** what he did with a mention (by its key), and the accounts he marked «Это мы» */
  about?: Record<string, 'done' | 'skip'>; own?: string[];
  /** «Площадки» (31.12.2026): his marks on catalogues and communities, src/bashirPlaces.ts */
  places?: Record<string, import('./bashirPlaces').BpMark>;
}
export type BsKind = 'question' | 'praise' | 'complaint' | 'idea' | 'link';
export interface BsAbout { k: string; url: string; plat: BsPlat; place: string; author: string; text: string; kind: BsKind; ru: string; reply: string; ru_reply: string; at: string; posted: string }
export interface BsPost { id: string; sub: string; title: string; body: string; ru_title: string; ru: string; topic: string; check: string; at: string }
export interface BsPostReply { k: string; author: string; text: string; url: string; ru: string; reply: string; ru_reply: string; at: string; s: '' | 'done' | 'skip' }
export interface BsPosted { id: string; sub: string; title: string; ru_title?: string; url: string; at: string; ups?: number; n?: number; seen?: string; err?: string | null; replies?: BsPostReply[] }
export interface BsStory { title: string; body: string; ru: string; at: string }
/** His own opinion as the reply (31.12.2026, api/_bashir_voice.js): what he said, the text to post, is it a translation. */
export interface BsMine { said: string; text: string; tr: boolean; at: string }
export interface BashirState {
  cfg: BsCfg;
  st: { last?: string; read?: number; errors?: Record<string, string>; error?: string | null; week?: { from: string; usd: number }; stopped?: string[];
    about?: BsAbout[]; about_at?: string; about_err?: string | null; about_miss?: string[]; story?: BsStory; post?: BsPost | null; posts?: BsPosted[]; ru?: Record<string, { post?: string; reply?: string }>;
    mine?: Record<string, BsMine>; subs?: Record<string, { ai?: boolean; at?: string }> };
  items: BsItem[];
  week: { found: number; brought: number; done: number; links: number; clicks: number; app: number; by: Partial<Record<BsPlat, { done: number; clicks: number }>>; off: Record<string, number> };
  today: Partial<Record<BsPlat, number>>;
  examples: number;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function bashirOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'bashir', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const bashirLoad = (days = 7) => rpc<BashirState | null>('lm_bashir_state', { p_days: days });
export const bashirCfgSet = (c: BsCfg) => rpc<BsCfg>('lm_bashir_cfg_set', { p_cfg: c });
export const bashirAct = (id: number, act: 'done' | 'skip' | 'back', mode?: BsItem['mode']) => rpc<{ r: string }>('lm_bashir_act', { p_id: id, p_act: act, p_mode: mode ?? null });
export const bashirEdit = (id: number, patch: Partial<Pick<BsItem, 'reply' | 'link_line' | 'mode' | 'lang'>>) => rpc<BsItem | null>('lm_bashir_edit', { p_id: id, p_patch: patch });

/** The text to copy: the reply, and the link sentence at the end only in «Ссылка в конце». */
export const bsText = (x: Pick<BsItem, 'reply' | 'link_line'>, mode: BsItem['mode']) => (mode === 'end' && x.link_line ? `${x.reply.trim()}\n\n${x.link_line.trim()}` : x.reply.trim());
/** What waits for the owner in «Решить»: finds of the last 3 days. */
export const bsWaiting = (s: BashirState | null) => (s?.cfg?.hired ? s.items.filter((x) => x.status === 'draft' && Date.parse(x.created) > Date.now() - 3 * 86400000) : []);
/** Шаг 6 (20.12.2026): «Решить» shows the 3 best (his own mark rank 1–100, then the newest), the rest stay in his room. */
export const BS_TOP = 3;
export const bsTop = (s: BashirState | null) => [...bsWaiting(s)].sort((a, b) => (b.stats?.rank ?? 0) - (a.stats?.rank ?? 0) || b.created.localeCompare(a.created)).slice(0, BS_TOP);
/** The default of the link switch: a link only where the place allows it and the reply has one. */
export const bsMode = (x: BsItem): BsItem['mode'] => (x.mode !== 'none' ? x.mode : x.link_ok && x.link_line ? 'end' : 'none');

// ---------- «Reddit» (30.12.2026): the translation next to the text, the 21 days, mentions ----------
/** The Russian of a find: made with it (stats) or later, after «Поправить» or «По-русски» (st.ru). */
export const bsRu = (x: BsItem, s?: BashirState | null) => {
  const late = s?.st?.ru?.[x.id];
  return { post: late?.post || x.stats?.ru_post || '', reply: late && 'reply' in late ? late.reply || '' : x.stats?.ru_reply || '' };
};
/** In the 21 days a Reddit reply goes without a link and without a word about the app. */
export const bsQuiet = (x: Pick<BsItem, 'plat'>, s?: BashirState | null) => x.plat === 'reddit' && Boolean(s) && rdPhase(s?.cfg).on;
/** r/islam and others forbid text by AI: no text of Башир there. */
export const bsNoAi = (x: Pick<BsItem, 'plat' | 'place'>, s?: BashirState | null) => x.plat === 'reddit' && noAi(x.place, s?.st?.subs);
/** His own words, when the reply that stands now is really his. */
export const bsMine = (x: BsItem, s?: BashirState | null) => { const m = s?.st?.mine?.[x.id]; return m && m.text === x.reply.trim() ? m : null; };
export const bsAboutNew = (s: BashirState | null) => (s?.st?.about ?? []).filter((x) => !s?.cfg?.about?.[x.k]);
/** Remember what he did with a mention; keys of mentions that are gone fall out. */
export const bsAboutMark = (s: BashirState, k: string, v: 'done' | 'skip' | null, own?: string) => {
  const live = new Set((s.st.about ?? []).map((x) => x.k));
  const about = Object.fromEntries(Object.entries(s.cfg.about ?? {}).filter(([x]) => live.has(x) && x !== k));
  if (v) about[k] = v;
  return bashirCfgSet({ about, ...(own ? { own: [...new Set([...(s.cfg.own ?? []), own])].slice(-40) } : {}) });
};
/** «Я ответил» on a Reddit find: the first one begins the 21 days. */
export const bsRdCount = (s: BashirState, d: 1 | -1) => {
  const n = Math.max(0, (s.cfg.rd?.n ?? 0) + d);
  const start = s.cfg.rd?.start || (d > 0 ? new Date().toISOString().slice(0, 10) : undefined);
  return bashirCfgSet({ rd: n ? { start, n } : {} });
};
export const bsPostWait = (p: BsPosted) => (p.replies ?? []).filter((x) => !x.s);
/** What waits in «Посты»: the draft of the week and the answers under his posts. */
export const bsPostsWait = (s: BashirState | null) => (s?.st?.post ? 1 : 0) + (s?.st?.posts ?? []).reduce((n, p) => n + bsPostWait(p).length, 0);
