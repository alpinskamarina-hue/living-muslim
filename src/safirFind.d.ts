// Types of src/safirFind.js (plain JS, shared with api/_safir_find.js).
import type { GrpProduct } from './safirGroupsRules.js';
export type FdLang = 'ru' | 'en';
export type FdWhy = 'off' | 'old' | 'dispute' | 'ad';
export interface FdCfg { auto: boolean; day: number; link: number; topics: string[]; langs: FdLang[]; own: string[] }
export interface FdRow {
  k: string; code: string; url: string; author: string; text: string; tr: string; at: string; seen: string; topic: string; lang: FdLang; replies: number; why: string;
  svc: string; draft: string; pitch: string; link_on: boolean; status: 'wait' | 'done' | 'skip'; no: '' | FdWhy; answer: string; by: string; done_at: string | null; held: string; clicks: number;
}
export const FD_TOPICS: Record<string, { n: string; off?: boolean; q: Record<FdLang, string[]> }>;
export const FD_TOPIC_KEYS: string[];
export const FD_LANGS: FdLang[];
export const FD_WHY: [FdWhy, string][];
export const FD_SVC: GrpProduct[];
export const FD_MAX: number;
export function fdCfg(c?: Partial<FdCfg> | null): FdCfg;
export function fdOwn(t: string): string;
export function fdUrl(raw: string): { k: string; user: string; url: string } | null;
export function fdTime(k: string): number;
export function fdMark(code: string): string;
export function fdLink(x: Pick<FdRow, 'svc' | 'lang' | 'code'>): string;
export function fdText(reply: string, pitch: string, link: string): string;
export function fdLen(t: string): number;
export function fdLinkOk(all: number, linked: number, every: number): boolean;
