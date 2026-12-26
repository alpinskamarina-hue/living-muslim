// Types of src/safirGroupsRules.js (plain JS, shared with api/_safir_groups.js).
export interface GrpProduct { id: string; ic: string; n: string; en: string; kind: 'free' | 'premium'; path: string; scr: string; shot?: 0 | 1; off?: boolean; lang?: string[]; who: string; where: string; facts: string }
export interface GrpFit { best?: string[]; no?: string[] }
export interface GrpRow {
  id: number; created: string; plat: 'fb' | 'tg'; k: string; url: string; name: string; country: string; city: string; lang: 'ru' | 'en'; people: number | null; people_by: string;
  about: string; status: 'new' | 'in' | 'no'; ads: 'ask' | 'wait' | 'ok' | 'no'; ads_why: string; asked_at: string | null; remind_at: string | null; ru_ok: boolean | null;
  fit: GrpFit; label: string; letter: string; letter_ru: string; rank: number; note: string; clicks: number; opened: number;
}
export interface GrpPost {
  id: number; created: string; gid: number; svc: string; lang: 'ru' | 'en'; day: string | null; text: string; ru: string; why: string; link: string; shot: string; status: 'draft' | 'done' | 'skip';
  done_at: string | null; cost: number; clicks: number;
}
export interface GrpCfg { pause?: number; again?: number; day_max?: number; free_first?: number; cc?: string[]; svc?: Record<string, boolean> }
export type GrpStop = '' | 'gone' | 'ru' | 'ads_no' | 'ads' | 'ru_no' | 'ru_ask';
export type PairStop = '' | 'nofit' | 'paid' | 'again' | 'free' | 'off' | 'season';
type P = Pick<GrpPost, 'gid' | 'svc' | 'status' | 'done_at' | 'day'>;
export const SITE_URL: string;
export const DAY: number;
export const GRP_PAY_ON: boolean;
export function onPause(g: { country: string; plat: string }): boolean;
export function calmFor(g: { country: string; plat: string; lang: string; ru_ok?: boolean | null }): boolean;
export const RU_WORDS: string[];
export const CFG_DEF: Required<Omit<GrpCfg, 'svc'>>;
export const PRODUCTS: GrpProduct[];
export const COUNTRIES: [string, string, string, string, string[], string[]][];
export const HUDA: RegExp;
export function productOf(id: string): GrpProduct | null;
export function isFree(id: string): boolean;
export function adOn(cfg: GrpCfg | null | undefined, id: string): boolean;
export function ramadanFrom(now?: number): string;
export function countryOf(cc: string): [string, string, string, string, string[], string[]] | null;
export function flagOf(cc: string): string;
export function countryName(cc: string): string;
export function parseGroup(raw: string): { plat: 'fb' | 'tg'; k: string; url: string } | null;
export function labelOf(g: { name?: string; country?: string; plat: string; k?: string }, taken?: string[]): string;
export function linkOf(svc: string, lang: string, label: string): string;
export function priceLine(svc: string, lang: string, pr?: { m?: number; once?: number }, payOn?: boolean): string;
export type TplVar = 'ru' | 'calm' | 'en' | 'encalm';
export interface GrpTpl { t: string; ru?: string; at: string }
export const TPL_VARS: TplVar[];
export function tplVar(g: { country: string; plat: string; lang: string; ru_ok?: boolean | null }): TplVar;
export function tplKey(svc: string, v: TplVar, now?: number): string;
export function tplMay(svc: string, v: TplVar): boolean;
export function joinPost(words: string, svc: string, o: { lang: string; calm: boolean; label: string }, pr?: { m?: number; once?: number }): string;
export function dayKey(t: number | string): string;
export function donePosts<X extends P>(posts: X[], gid: number): X[];
export function groupStop(g: GrpRow): GrpStop;
export function nextAt(g: GrpRow, posts: P[], cfg?: GrpCfg): number;
export function inSeason(svc: string, now?: number): boolean;
export function pairStop(g: GrpRow, svc: string, posts: P[], cfg?: GrpCfg, now?: number): PairStop;
export function rankFor(g: GrpRow, posts: P[], cfg?: GrpCfg, o?: { now?: number; busy?: string[]; clicks?: Record<string, number> }): string[];
export function groupsDue(groups: GrpRow[], posts: P[], cfg?: GrpCfg, now?: number): GrpRow[];
export function roomToday(posts: P[], cfg?: GrpCfg, now?: number): number;
