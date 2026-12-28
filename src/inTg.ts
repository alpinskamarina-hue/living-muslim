// The browser inside Telegram: found and left by public/tg-bar.js, which both the landing and the app load.
interface Tg { ios: boolean; in(): boolean; free(): boolean; out(path?: string): void }
declare global { interface Window { __lmTg?: Tg } }

export const inTg = () => Boolean(window.__lmTg?.in());
/** Nothing of the person is kept in this browser yet, so they may be sent to another one. */
export const tgFree = () => Boolean(window.__lmTg?.free());
export const tgIos = () => Boolean(window.__lmTg?.ios);
/** Opens the sign-in in the real browser. */
export const tgOut = () => window.__lmTg?.out('/app/?go=login');
