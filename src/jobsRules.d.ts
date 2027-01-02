export type P2 = [string, string];
export interface Cat { id: string; g: string; hand?: 1; n: P2; re: RegExp; isco?: string[]; up?: string; no?: RegExp }
/** abroad: the employer takes people from outside the EU; house: housing is given. Both only as the ad's own platform says. */
export interface Says { pray: boolean; hijab: boolean; flex: boolean; part: boolean; abroad: boolean; house: boolean }
/** One ad as the server sends it. */
export interface Job {
  id: string; s: string; t: string; c: string; g: string; r: 0 | 1; ty: '' | 'full' | 'part' | 'contract';
  sal: { a: number; b: number; cur: string; per: '' | 'hour' | 'day' | 'month' | 'year'; /** the same in euros, about */ e?: [number, number] } | null; salt?: string;
  cat: string[]; u: string; at: number; ex: number; x: string; f: Partial<Says>; d: string[]; h?: string; l: string;
  /** languages the employer asks for (ISO 639-1) */ lg?: string[]; /** papers and experience the ad names: ids of NEEDS */ n?: string[]; /** the employer's mail for applications, sealed: opened by our server for a ready letter (api/_jobsmail.js) */ ml?: string; /** there is such a mail, and the phone asks for it when the ad is opened (a digest of «Работа по миру») */ m?: 1;
  /** of a company's own site (s: 'site', api/_jobsRound.js): its address and phone, the title in the person's language, its other vacancies, kilometres */ to?: string; tel?: string; tr?: string; more?: string[]; km?: number;
}
export const JOBS_PATH: string;
export const CATS: Cat[];
export const CAT: Record<string, Cat>;
export const catsOf: (t: string) => string[];
export const GROUPS: [string, string, string][];
export const withUp: (l: string[]) => string[];
export const catsOfIsco: (code: unknown) => string[];
export const findCats: (q: string) => string[];
export const catsOfAd: (title: string, extra?: string) => string[];
export const HIDE: { id: string; n: P2; w: string; re: RegExp }[];
export const DOUBT: { id: string; n: P2; re: RegExp }[];
export const jobText: (s: string) => string;
export const saysOf: (t: string) => Says;
export const judge: (head: string, text: string) => { hide: string; doubt: string[] };
export const HIDE_N: Record<string, P2>;
export const DOUBT_N: Record<string, P2>;
export function sharedAd(get: (k: string) => string | null | undefined): { id: string; s: string; cat: string; url: string; q: string[] } | null;
export const SRC: Record<string, { n: string; home: string; where: string; off?: 1; thin?: 1; upd?: 1 }>;
export const SHOWN: { n: string; home: string; where: string }[];
export const SOON: Record<string, P2>;
export const landName: (c: string) => P2;
export const LANDS: Record<string, P2>;
export const fits: (place: string, cc: string) => boolean | null;
export const HOMES: [string, string, string][];
export const ASK_PRAY: Record<string, string>;
export const LANGS: [string, string, string, RegExp][];
export const needsLang: (title: string, langs: string[], little?: string[]) => boolean;
export function shapeOf(kind: string, o: unknown): Record<string, unknown> | null;
export interface Wish { how: string[]; cats: string[]; cc: string; langs: string[]; lands: string[]; lv: Record<string, number>; visa: boolean; house: boolean; pray: boolean; juma: boolean; part: boolean; hijab: boolean }
export interface FitLine { k: 'yes' | 'ask' | 'need'; id: 'cat' | 'place' | 'abroad' | 'house' | 'lang' | 'lang0' | 'paper' | 'part' | 'flex' | 'pray' | 'juma' | 'hijab'; x?: string }
export const NEEDS: [string, P2, RegExp][];
export const NEED_N: Record<string, P2>;
export const needsOf: (text: string) => string[];
export const landsOf: (a: Pick<Wish, 'how' | 'lands'>) => string[];
export function suitsJob(j: { t: string; s: string; cat: string[]; g: string; ty: string }, a: Omit<Wish, 'visa' | 'house' | 'pray' | 'juma' | 'part' | 'hijab'>, words?: string[]): boolean;
export const askLists: (a: Pick<Wish, 'how' | 'lands' | 'cats'>) => string[];
export function fitOf(j: Job, a: Wish, have?: string[]): FitLine[];
