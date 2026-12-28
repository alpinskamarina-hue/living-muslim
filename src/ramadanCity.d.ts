import type { City } from './cities';
export interface RmRow { n: number; ymd: string; utc: Date; s: string; i: string; len: number; maybe: boolean }
export interface RmTable { year: number; hy: number; n: number; rows: RmRow[]; eid: Date }
export const RM_YEAR: number;
export const RM_PATH: string;
export function ramadanSpan(year?: number): { start: Date; n: number; hy: number } | null;
export function ramadanTable(c: City, year?: number): RmTable | null;
export function ramadanNow(tb: RmTable, tz: string, now?: Date): { state: 'next' | 'now' | 'past'; daysTo: number; day: number };
export const fastLen: (m: number, en: boolean) => string;
export function ramadanDates(year?: number): { hy: number; start: Date; eve: Date; last: Date; last2: Date; eid: Date; eid2: Date } | null;
export function rmDatesText(lang: string): { short: string; note: string; rows: [string, string][]; faq: [string, string][] } | null;
