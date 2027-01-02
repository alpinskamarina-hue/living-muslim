/** Was one of these sections ever opened on this phone (src/usage.ts)? */
export const secOpened = (secs: string[], since = 0) => { try { const x = JSON.parse(localStorage.getItem('lm.secs') || '{}') as Record<string, number>; return secs.some((k) => (x[k] ?? 0) > since); } catch { return false; } };
