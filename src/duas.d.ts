export interface Dua { slug: string; cat: string; t: [string, string]; ar: string; tr: [string, string]; m: [string, string]; src: [string, string]; note: [string, string] | null }
export const DUA_CATS: [string, string, string, string][];
export const DUAS: Dua[];
export const DUA: Record<string, Dua>;
export const DUA_PATH: string;
export function duaShort(d: Dua, en: boolean): string;
