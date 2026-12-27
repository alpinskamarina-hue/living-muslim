// The tab inside a section that the live voice has just asked for (src/voiceSections.ts). App.tsx sets it and draws the section
// anew; the section reads it once while it opens. Nobody opened it in time (a slow load, a closed section): it is forgotten.
let want: { app: string; tab: string; at: number } | null = null;
export const askTab = (to?: [string, string]) => { want = to ? { app: to[0], tab: to[1], at: Date.now() } : null; };
export function askedTab<T extends string>(app: string): T | undefined {
  if (!want || want.app !== app || Date.now() - want.at > 15000) return undefined;
  const w = want;
  setTimeout(() => { if (want === w) want = null; }, 0);
  return w.tab as T;
}
