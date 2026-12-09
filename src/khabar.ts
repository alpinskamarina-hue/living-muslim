// «Хабар», Living Muslim News (06.12.2026): data of «Штаб» → Хабар (supabase/khabar.sql) and his server actions
// (api/ask.js op 'khabar' → api/_khabar.js). Nothing goes to the common circle without the owner's «Опубликовать».
import { accessToken } from './auth';
import type { NewsLook } from './newsLook';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type KhTag = 'ummah' | 'umrah' | 'help' | 'mosque' | 'culture' | 'science';
export const KH_TAG: Record<KhTag, [string, string, string]> = {
  // Russian, English, css class
  ummah: ['Умма', 'Ummah', 'um'], umrah: ['Умра и хадж', 'Umrah & Hajj', 'hj'], help: ['Помощь', 'Help', 'hu'],
  mosque: ['Мечети', 'Mosques', 'ms'], culture: ['Культура', 'Culture', 'cu'], science: ['Наука', 'Science', 'sc'],
};
export interface KhSrc { n: string; u: string }
export interface KhDua { ar: string; ru?: string; en?: string }
export interface KhItem {
  id: number; day: string; kind: 'news' | 'digest'; tag: KhTag; body: string; en: string; mean: string; mean_en: string; dua: KhDua | null;
  srcs: KhSrc[]; official: boolean; link: { l: string; l_en?: string; u: string } | null; status: 'draft' | 'held' | 'published' | 'skipped'; why: string;
  at: string | null; created: string; post_id: number | null;
  post: { views: number; opens: number; pushed: boolean; rx: number; dua: number } | null;
  u?: KhUseful | null;
  look?: NewsLook | null; has_photo?: boolean;
  meta?: KhMeta | null;
}
/** What Хабар did on an item (07.12): the owner's rules he applied, the article he read whole, or only the feed's teaser. */
/** Рашид's check of a draft («После Рашида», 08.12, api/_khabar_rv.js). */
export interface KhRv { st: 'ok' | 'back' | 'fixed' | 'owner' | 'err'; at: string; sent?: boolean; checks?: { ok: boolean; t: string }[]; notes?: string[]; changed?: { f: string; from: string; to: string }[]; n?: number; tries?: number; err?: string; key?: string; hist?: { st: string; at: string }[] }
export interface KhMeta { rules?: { id: string; t: string }[]; full?: { n: string; w: number } | null; snip?: boolean; rv?: KhRv | null; auto?: boolean }
/** One of the owner's lasting rules («Навыки»). */
export interface KhRule { id: string; t: string; on?: boolean; at?: string; from?: string }
/** «Новости с пользой»: what a reader can do with the news (api/_khabar.js usefulOf). */
export interface KhUseful { topic: KhUTopic; country: string | null; city: string | null; fact: string; fact_en: string; todo: string[]; todo_en: string[] }
export type KhUTopic = 'ramadan' | 'umrah' | 'mosque' | 'halal' | 'study';
// The same as api/_khabar.js USEFUL / COUNTRIES (names only).
export const KH_UTOPIC: Record<KhUTopic, [string, string, string, boolean?]> = {
  // Russian, English, what he looks for, off by default
  ramadan: ['Рамадан и праздники', 'Ramadan and Eid', 'даты поста и праздников по странам'],
  umrah: ['Умра и хадж', 'Umrah and Hajj', 'визы, квоты, правила для паломников'],
  mosque: ['Мечети в городах', 'Mosques in cities', 'новые мечети, открытия, пятничный намаз'],
  halal: ['Халяль', 'Halal', 'сертификаты, правила, продукты'],
  study: ['Учёба и курсы', 'Learning', 'конкурсы чтецов, медресе, хафизы', true],
};
export const KH_COUNTRY: Record<string, [string, string]> = {
  RU: ['Россия', 'Russia'], KZ: ['Казахстан', 'Kazakhstan'], UZ: ['Узбекистан', 'Uzbekistan'], KG: ['Кыргызстан', 'Kyrgyzstan'], TJ: ['Таджикистан', 'Tajikistan'],
  AZ: ['Азербайджан', 'Azerbaijan'], TR: ['Турция', 'Turkey'], DE: ['Германия', 'Germany'], NL: ['Нидерланды', 'Netherlands'], BG: ['Болгария', 'Bulgaria'],
  FR: ['Франция', 'France'], GB: ['Великобритания', 'United Kingdom'], BE: ['Бельгия', 'Belgium'], AT: ['Австрия', 'Austria'], SE: ['Швеция', 'Sweden'],
  US: ['США', 'USA'], SA: ['Саудовская Аравия', 'Saudi Arabia'], AE: ['ОАЭ', 'UAE'], EG: ['Египет', 'Egypt'],
};
export const KH_COUNTRIES_ON = ['RU', 'KZ', 'DE', 'NL', 'BG', 'TR'];
export interface KhUseCfg { on?: Partial<Record<KhUTopic, boolean>>; countries?: string[]; per?: number }
export interface KhCfg { len?: 's' | 'm' | 'l'; full?: boolean; full_off?: boolean; rules?: KhRule[]; hired?: boolean; off?: boolean; every?: number; max?: number; src?: Record<string, boolean>; digest?: boolean; digest_at?: string; per_day?: number; week?: boolean; digest_daily?: boolean; push?: boolean; useful?: KhUseCfg; trust?: import('./trust').Trust }
export interface KhabarState {
  cfg: KhCfg; st: { rule_n?: Record<string, number>; last?: string; errors?: Record<string, string>; read?: number; error?: string | null };
  items: KhItem[];
  day: { read: number; brought: number; published: number; off: Record<string, number> };
  week: { views: number; opens: number; dua: number; posts: number };
}
export interface KhFeed { k: string; n: string; on: boolean; items: number; error: string | null; url: string | null }

// The same list as api/_khabar.js SOURCES (names and groups only), for «Источники».
export const KH_SOURCES: { k: string; n: string; g: 'en' | 'ru' | 'off' | 'more' }[] = [
  { k: 'aljazeera', n: 'Al Jazeera', g: 'en' }, { k: 'anadolu', n: 'Anadolu', g: 'en' }, { k: 'trt', n: 'TRT World', g: 'en' },
  { k: 'arabnews', n: 'Arab News', g: 'en' }, { k: 'mee', n: 'Middle East Eye', g: 'en' }, { k: '5pillars', n: '5Pillars', g: 'en' },
  { k: 'islamnews', n: 'Islamnews', g: 'ru' }, { k: 'ansar', n: 'Ансар', g: 'ru' }, { k: 'muslimru', n: 'Muslim.ru', g: 'ru' }, { k: 'islamtoday', n: 'Islam-Today', g: 'ru' },
  { k: 'saudigazette', n: 'Saudi Gazette', g: 'off' }, { k: 'spa', n: 'SPA, агентство Саудовской Аравии', g: 'off' },
  { k: 'aboutislam', n: 'AboutIslam', g: 'more' }, { k: 'mntv', n: 'Muslim Network TV', g: 'more' },
];
export const KH_GROUP: Record<string, string> = { en: 'Мировые, на английском', ru: 'Россия и СНГ, на русском', off: 'Саудовская Аравия: хадж, умра, Две Святыни', more: 'Ещё (больше общих новостей)' };
export const khSrcOn = (cfg: KhCfg | undefined, k: string, g: string) => (cfg?.src && k in cfg.src ? cfg.src[k] !== false : g !== 'more');
export const KH_OFF: Record<string, string> = { off: 'Не про умму', politics: 'Политика и мнения без фактов', dup: 'Повторы одной новости', weak: 'Только пересказ, нечего сказать мусульманину', fiqh: 'Споры между течениями, фетвы', blood: 'Жестокие подробности', one: 'Только 1 источник' };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

export async function khabarOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string; detail?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'khabar', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const khabarLoad = (days = 7) => rpc<KhabarState | null>('lm_khabar_state', { p_days: days });
export const khabarCfgSet = (c: KhCfg) => rpc<KhCfg>('lm_khabar_cfg_set', { p_cfg: c });
export const khabarAct = (id: number, act: 'publish' | 'skip' | 'back' | 'unpublish') => rpc<{ r: string; push?: boolean; at?: string }>('lm_khabar_act', { p_id: id, p_act: act });
export type KhPatch = Partial<Pick<KhItem, 'body' | 'en' | 'mean' | 'mean_en' | 'dua' | 'link' | 'tag' | 'u' | 'look' | 'srcs'>> & { photo?: { mime: string; b64: string } | null };
export const khabarPhoto = (id: number) => rpc<{ mime: string; b64: string } | null>('lm_khabar_photo', { p_id: id });
export const khabarEdit = (id: number, patch: KhPatch) => rpc<unknown>('lm_khabar_edit', { p_id: id, p_patch: patch });

/** What waits for the owner in «Решить»: news of the last 2 days and today's digest. */
export function khWaiting(s: KhabarState | null): KhItem[] {
  if (!s?.cfg?.hired) return [];
  const since = Date.now() - 2 * 86400000;
  return s.items.filter((x) => x.status === 'draft' && (x.kind === 'digest' ? !x.at || Date.parse(x.at) > Date.now() - 3 * 3600000 : Date.parse(x.created) > since));
}
export const khHeld = (s: KhabarState | null) => (s?.items ?? []).filter((x) => x.status === 'held' && Date.parse(x.created) > Date.now() - 2 * 86400000);
export const khTitle = (body: string) => { const i = body.indexOf('\n'); return i < 0 ? body : body.slice(0, i); };
export const khText = (body: string) => { const i = body.indexOf('\n'); return i < 0 ? '' : body.slice(i + 1); };

/** «Запомнить»: a new lasting rule for Хабар (the list is small, kept in his settings). */
export async function khabarRemember(t: string, from = ''): Promise<KhRule[]> {
  const s = await khabarLoad(1);
  const rules = (s?.cfg.rules ?? []).slice();
  // Рашид's tasks are longer than a rule said in a word (07.12): keep them whole.
  const text = t.trim().slice(0, from === 'от Рашида' ? 600 : 240);
  if (!text || rules.some((r) => r.t.trim().toLowerCase() === text.toLowerCase())) return rules;
  rules.push({ id: `r${Date.now().toString(36)}`, t: text, on: true, at: new Date().toISOString(), from: from.slice(0, 80) });
  await khabarCfgSet({ rules: rules.slice(-30) });
  return rules;
}
