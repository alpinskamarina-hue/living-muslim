// Types of src/safirThreads.js (plain JS, shared with api/_safir.js).
export const TH_MAX: number;
export function thLen(t: string): number;
export function thTag(t: string): string;
export function thCut(text: string, max?: number): string;
export function thText(d: { kind: string; script?: object }, link: string, ig?: boolean): { text: string; raw: number; tag: string; own: boolean };
