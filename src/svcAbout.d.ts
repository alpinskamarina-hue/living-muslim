export interface About { h: string; p: string[]; how: string; steps: string[]; q: [string, string][] }
export const ABOUT: Record<string, { ru: About; en: About }>;
export function aboutKey(s: string, k?: string): string;
