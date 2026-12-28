// «Письма с кодом» of the Штаб (28.12.2026, supabase/mail-watch.sql, api/_mailwatch.js): the super-admin only.
import { rpc } from './steps';
import { accessToken } from './auth';

export type CodeSt = 'sent' | 'slow' | 'ok' | 'noaddr' | 'full' | 'refused' | 'error';
export interface CodeRow { email: string; at: string; n: number; st: CodeSt; secs: number | null; bad: number; came: string | null; fixed: boolean }
export interface CodeDay { day: string; list: CodeRow[]; week: { n: number; ok: number } }
export interface Missed { email: string; at: string; st: CodeSt; bad: number; lang: string }

export const amsDay = (back = 0) => new Date(Date.now() - back * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });
export const mailCodes = (day: string) => rpc<CodeDay | null>('lm_admin_mail_codes', { p_day: day });
export const mailMissed = () => rpc<Missed[] | null>('lm_admin_mail_missed', {}).catch(() => null); // mail-watch.sql not run yet
export const mailMissedOk = () => rpc<Missed[] | null>('lm_admin_mail_missed', { p_act: 'ok' });
/** His «Отправить»: the short letter to these people. */
export async function mailMissedWrite(emails: string[]): Promise<{ sent: number; bad: number } | null> {
  const t = await accessToken();
  const r = await fetch('/api/invest?op=mailmissed', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ emails }) }).catch(() => null);
  return r?.ok ? (await r.json()) as { sent: number; bad: number } : null;
}

const pl = (n: number, a: string, b: string, c: string) => { const x = n % 10, y = n % 100; return `${n} ${x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 10 || y >= 20) ? b : c}`; };
const span = (s: number) => (s < 60 ? pl(Math.max(1, s), 'секунду', 'секунды', 'секунд') : pl(Math.round(s / 60), 'минуту', 'минуты', 'минут'));
const LOST: Partial<Record<CodeSt, string>> = { noaddr: 'Такого адреса нет, письмо вернулось', full: 'Ящик переполнен, письмо не принято', refused: 'Почта не приняла письмо', error: 'Письмо не ушло', sent: 'Письмо ушло, ответа от почты нет', slow: 'Почта задерживает письмо' };
/** What happened to one person, for the list in «Аналитика». */
export function codeLine(r: CodeRow): string {
  if (r.came) {
    if (r.fixed) return 'Сначала опечатка в адресе, потом исправлено';
    if (r.st !== 'ok') return `${LOST[r.st]}, но вход есть`;
    const in_ = (Date.parse(r.came) - Date.parse(r.at)) / 1000;
    return `Письмо за ${span(r.secs ?? 1)}${in_ > 0 && in_ < 3600 ? `, вход через ${span(in_)}` : ''}`;
  }
  if (r.st !== 'ok') return LOST[r.st] ?? '';
  return r.bad ? `Доставлено, ${pl(r.bad, 'неверный код', 'неверных кода', 'неверных кодов')}` : 'Доставлено, код не введён';
}
/** The same for the card «не смогли войти». */
export const missedLine = (r: Missed) => (r.st !== 'ok' ? `${LOST[r.st]}.` : r.bad ? `Письмо доставлено, ${pl(r.bad, 'неверный код', 'неверных кода', 'неверных кодов')}.` : 'Письмо доставлено, код не введён. Возможно, оно в «Спаме».');
const WORD = ['', 'Один человек', 'Двое', 'Трое', 'Четверо', 'Пятеро', 'Шестеро', 'Семеро'];
export function missedTitle(xs: Missed[]): string {
  const y = amsDay(1), all = xs.every((x) => new Date(x.at).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }) === y);
  const n = xs.length, when = all ? 'вчера' : 'за три дня';
  return `${WORD[n] ?? pl(n, 'человек', 'человека', 'человек')} ${when} не ${n === 1 || (n > 7 && n % 10 === 1 && n % 100 !== 11) ? 'смог' : 'смогли'} войти`;
}
