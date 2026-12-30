// Types of src/rashidBase.js (plain JS, shared with api/_rashid.js).
export interface RsBaseGroup { id: string; icon: string; t: string; rules: string[] }
export const BASE: RsBaseGroup[];
export const DEFAULT_QS: string[];
export function ownName(q: string): boolean;
export interface RsTrack { q: string; lang: string; loc: number }
export const DEFAULT_TRACK: RsTrack[];
export const LOC: Record<number, string>;
export function secOf(url: string): 'news' | 'blog' | 'cities' | 'quran' | 'pages';
export const SEC: Record<'news' | 'blog' | 'cities' | 'quran' | 'pages', string>;
export const BRANDS: [string, RegExp][];
export const ENGINES: Record<'chatgpt' | 'perplexity' | 'google' | 'claude', string>;
