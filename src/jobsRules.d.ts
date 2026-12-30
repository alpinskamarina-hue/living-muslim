export type P2 = [string, string];
export interface Cat { id: string; hand?: 1; n: P2; re: RegExp; se?: string; no?: RegExp; az?: [string, string, string]; azr?: RegExp }
export interface Says { pray: boolean; hijab: boolean; flex: boolean; part: boolean }
/** One ad as the server sends it. */
export interface Job {
  id: string; s: string; t: string; c: string; g: string; r: 0 | 1; ty: '' | 'full' | 'part' | 'contract';
  sal: { a: number; b: number; cur: string; per: '' | 'hour' | 'day' | 'month' | 'year' } | null; salt?: string;
  cat: string[]; u: string; at: number; ex: number; x: string; f: Partial<Says>; d: string[]; h?: string; l: string;
}
export const JOBS_PATH: string;
export const CATS: Cat[];
export const CAT: Record<string, Cat>;
export const catsOf: (t: string) => string[];
export const catsOfAd: (title: string, extra?: string) => string[];
export const HIDE: { id: string; n: P2; w: string; re: RegExp }[];
export const DOUBT: { id: string; n: P2; re: RegExp }[];
export const jobText: (s: string) => string;
export const saysOf: (t: string) => Says;
export const judge: (head: string, text: string) => { hide: string; doubt: string[] };
export const HIDE_N: Record<string, P2>;
export const DOUBT_N: Record<string, P2>;
export const SRC: Record<string, { n: string; home: string; where: string }>;
export const LANDS: Record<string, P2>;
export const fits: (place: string, cc: string) => boolean | null;
export const HOMES: [string, string, string][];
export const ASK_PRAY: Record<string, string>;
export const LANGS: [string, string, string, RegExp][];
export const needsLang: (title: string, langs: string[]) => boolean;
export function shapeOf(kind: string, o: unknown): Record<string, unknown> | null;
