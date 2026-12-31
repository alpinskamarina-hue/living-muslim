// Types of src/kzcalc.js (plain JS, shared with api/_khazin.js and api/_agent_ask.js).
export interface KzService { k: string; name: string; why: string; kind: 'plan' | 'prepaid' | 'usage' | 'fee' | 'year' | 'free'; usd: number | null; cur: '$' | '€'; next_at: string | null; mail: 'hello' | 'gmail' | 'other' | 'none'; auto: boolean; on: boolean; sort: number; note: string; since?: string | null }
export interface KzEntry { id: number; at: string; k: string; kind: 'spend' | 'topup' | 'income'; usd: number; cur: '$' | '€'; every: 'once' | 'month' | 'year'; note: string; pic: boolean }
export interface KzPicItem { k: string; name: string; kind: string; level: string; value: string; sub?: string; note?: string; charge?: number; usage?: number; over?: number; next?: string; cost?: number; budget?: number; balance?: number; used?: number }
export interface KzAlert { id: number; key?: string; at: string; level: 'r' | 'y' | 'i'; title: string; text: string }
export interface KzLim { month?: number | null; team_day?: number | null; app_day?: number | null; pre?: number | null; due?: 'tell' | 'off'; spike?: 'tell' | 'off'; mail?: 'tell' | 'off' }
export interface KzFin {
  now: string; services: KzService[]; entries: KzEntry[];
  ai_m: { m: string; src: string; usd: number; n: number }[]; ai_today: Record<string, number>; ai_avg7: Record<string, number>; ai_days: { d: string; usd: number }[];
  spend: { m: string; k: string; who: string; usd: number }[]; spend_today: Record<string, number>; safir: { m: string; usd: number }[];
  income: { m: string; plan: string; eur: number; n: number }[];
  pic: { day: string; at: string; spent: number; forecast: number; items: KzPicItem[] } | null;
  gw?: { m: string; used: number; counted: number }[]; gw_day?: number;
  months: { m: string; vercel: number | null; maps: number | null }[];
  ai_left: number | null; ai_mark: { at: string; bal: number; kind: string } | null; treg_left: number | null; treg_mark: { at: string; bal: number; kind: string } | null;
  users: number; lim: KzLim; alerts: KzAlert[];
}
export interface KzLine { g: string; k: string; name: string; usd: number; fc: number }
export interface KzTeamRow { k: string; name: string; role: string; ai: number; treg: number; video: number; usd: number; fc: number }
export interface KzMonth {
  m: string; lines: KzLine[]; byGroup: Record<string, { usd: number; fc: number }>; team: KzTeamRow[]; app: { k: string; name: string; usd: number }[];
  topups: { k: string; name: string; usd: number; at: string }[]; inLines: { name: string; eur: number }[]; inEur: number; spent: number; forecast: number; vary: number; varyFc: number;
}
export interface KzDue { k: string; name: string; at: string; usd: number | null; cur: string }
export interface KzBalance { k: string; name: string; left: number | null; day: number; mark: { at: string; bal: number; kind: string } | null; days: number | null }
export const TEAM: Record<string, string>;
export const ROLE: Record<string, string>;
export const APP: Record<string, string>;
export const GROUPS: Record<string, string>;
export function monthKey(d?: Date): string;
export function monthDays(m: string): number;
export function elapsed(m: string, now?: Date): number;
export function entryIn(e: KzEntry, m: string): boolean;
export function monthMoney(d: KzFin, m: string, rate?: number, now?: Date): KzMonth;
export function monthsOf(d: KzFin, now?: Date): string[];
export function nextCharge(s: KzService, now?: Date): Date | null;
export function dueSoon(d: KzFin, days?: number, now?: Date): KzDue[];
export function balances(d: KzFin): KzBalance[];
export function finBrief(d: KzFin, rate?: number, now?: Date): Record<string, unknown>;
export const LIM_DEF: Required<KzLim>;
export function kzChecks(d: KzFin, rate?: number, now?: Date): { key: string; level: "r" | "y" | "i"; title: string; text: string }[];
