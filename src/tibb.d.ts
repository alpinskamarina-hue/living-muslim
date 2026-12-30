export type P2 = [string, string];
export type Grade = 'ok' | 'good' | 'quran' | 'weak' | 'not';
export interface Said { t: P2; src: P2; g: Grade }
export interface TDua { t: P2; ar: string; tr: P2; m: P2; src: P2; g: Grade; n: number; how: P2 }
export interface Ask { id: string; q: P2; o: [string, string, string][] }
export interface Danger { l: 'now' | 'today'; t: P2; d: P2 }
export type Ans = Record<string, string>;
export interface Card { s: string; g: string; ic: string; t: P2; w: string; red: P2 | null; doc: P2; ask?: Ask[]; danger?: (a: Ans) => Danger | null; say: string[]; do: [string, P2, P2, string?][]; note?: [P2, P2]; duas: string[]; rem: string[] }
export interface Rem { s: string; ic: string; t: P2; l: P2; no: P2; say: string[]; use: [string, string, string, string][]; note?: P2 }
export const TIBB_PATH: string;
export const GRADES: Record<Grade, P2>;
export const SAID: Record<string, Said>;
export const TDUA: Record<string, TDua>;
export const GROUPS: [string, string, string, 'kid' | 'adult'][];
export const CARDS: Card[];
export const CARD: Record<string, Card>;
export const TILES: { kid: string[]; adult: string[] };
export const REMS: Rem[];
export const REM: Record<string, Rem>;
export const CLAIMS: { t: P2; g: Grade; dis?: boolean; d: P2 }[];
export const SOS: P2[];
export function under1(a: Ans): boolean;
export function findTibb(q: string, i?: number): { cards: Card[]; rems: Rem[] };
