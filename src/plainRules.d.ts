// Types of src/plainRules.js (plain JS, shared with api/_plain.js).
import type { RsHum, RsTask } from './rashid';
export interface ArtName { lang: string; slug: string; title: string }
export function cut(s: string, n: number): string;
export function plainKey(s: string): string;
export function plainSrc(x: RsTask): string;
export function humOf(x: RsTask | null | undefined): RsHum | null;
export function refsIn(text: string, list: RsTask[]): RsTask[];
export function named(text: string, list?: RsTask[], arts?: ArtName[]): string;
export function plainBad(h: Partial<RsHum> | null, src?: string): string;
export const PLAIN_LINKS: Record<string, [string, string]>;
export function urlIn(s: string): string;
export function tidyOf(x: RsTask, list: RsTask[]): RsTask[] | null;
