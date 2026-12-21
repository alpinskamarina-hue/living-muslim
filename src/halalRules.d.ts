import type { HProduct, Opts, Check } from './halal';
export interface Rule { id: string; level: 'red' | 'yellow'; re?: string; e?: string[]; tags?: string; only?: (o: Opts) => boolean; unless?: string }
export const RULES: Rule[];
export function norm(s: string): string;
export function rx(s: string): RegExp;
export function checkProduct(p: Pick<HProduct, 'ing' | 'tags' | 'adds' | 'cats' | 'label'>, o: Opts, mine?: boolean): Check;
export const OFF_FIELDS: string;
export function fromOff(code: string, x: any, lang: string, unnamed: string): HProduct | null;
