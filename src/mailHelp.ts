// The letter with the code: a slip in the address and what became of the letter. All of it lives in public/mail-help.js,
// which both the landing and the app load; without it the forms work as before.
export type MailSt = 'ok' | 'slow' | 'noaddr' | 'full' | 'refused' | 'error';
interface Help { typo(e: string): string; ask(e: string): Promise<string>; ev(key: string, what: 'err' | 'bad'): void; watch(key: string, cb: (st: MailSt) => void): () => void }
declare global { interface Window { lmMail?: Help } }

export const mailTypo = (e: string) => window.lmMail?.typo(e) ?? '';
export const mailAsk = (e: string) => window.lmMail?.ask(e) ?? Promise.resolve('');
export const mailEv = (key: string, what: 'err' | 'bad') => window.lmMail?.ev(key, what);
export const mailWatch = (key: string, cb: (st: MailSt) => void) => window.lmMail?.watch(key, cb) ?? (() => {});
/** The letter will not come: the person needs another address or another way in. */
export const mailLost = (st: MailSt | '') => st === 'noaddr' || st === 'full' || st === 'refused' || st === 'error';
