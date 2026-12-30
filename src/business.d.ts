export type P2 = [string, string];
export type Grade = 'quran' | 'ok' | 'good' | 'mixed' | 'weak' | 'not';
export type Step = [string, P2, P2];
export interface Said { t: P2; src: P2; g: Grade }
export interface Src { t: P2; u?: string }
export interface Dis { q: P2; a: [P2, P2, P2][]; all: P2 }
export interface Card { s: string; g: string; ic: string; t: P2; w: string; say: string[]; yes: P2[]; no: P2[]; src: string[]; dis?: Dis; note?: [string, string, string, string]; do: Step[]; ask: P2; go?: string[] }
export interface Deal { id: string; q: P2; bad: 'yes' | 'no'; t: P2; d: P2; say: string; card?: string; na?: P2; fix: Step[] }
export type FieldKind = 'name' | 'text' | 'sum' | 'pct' | 'int' | 'date' | 'free';
export interface Doc { s: string; ic: string; t: P2; l: P2; card: string; f: [string, P2, FieldKind][] }
export const BIZ_PATH: string;
export const GRADES: Record<Grade, P2>;
export const SAID: Record<string, Said>;
export const SRC: Record<string, Src>;
export const GROUPS: [string, string, string][];
export const CARDS: Card[];
export const CARD: Record<string, Card>;
export const TILES: [string, P2 | null][];
export const CLAIMS: { t: P2; g: Grade; d: P2 }[];
export const DEAL: Deal[];
export const DOCS: Doc[];
export const DOC: Record<string, Doc>;
export function badTerm(s: string, x?: string): P2 | null;
export function lossShare(ma?: string, mb?: string): number | null;
export function payments(price?: string, firstPay?: string, months?: string): { rest: number; n: number; each: number; last: number };
export function docText(s: string, v: Record<string, string>, i?: number, cur?: string): string;
export function bizZakat(x: { goods?: string; cash?: string; owed?: string; debts?: string; minus?: boolean }, nisab: number): { total: number; due: number; over: boolean };
export function findBiz(q: string): Card[];
