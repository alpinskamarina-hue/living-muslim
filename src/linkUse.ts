// Шаг 6 «Счётчик пользы связей» (20.12.2026): the same logic as api/_link_use.js (kept in step by tests/unit-team-links.mjs).
import type { RsTask } from './rashid';

const DAY = 86400000;
export const LINK_KEEP = new Set(['amin_hakim', 'fb_hakim', 'khazin_hakim']);
export const IDLE_N = 5;
export type LinkOut = 'open' | 'wait' | 'out' | 'none';
export interface LinkUseN { n: number; out: number; wait: number; open: number }
export interface LinkIdle { at?: string; n?: number; keep?: string }

export const linkOf = (x: Pick<RsTask, 'link'> | null | undefined) => String(x?.link || '').split(':')[0];

export function linkOut(x: RsTask, now = Date.now()): LinkOut {
  if (!x || x.st === 'ok' || x.st === 'took' || x.st === 'new') return 'open';
  if (x.made) return 'out';
  if (x.pr?.st === 'live') return 'out';
  if (x.proof?.st === 'ok' && x.proof.note !== 'ответ есть') return 'out';
  if (x.st === 'done' && x.item && (!x.proof || x.proof.st === 'wait')) return now - Date.parse(x.done || x.at || '') < 3 * DAY ? 'wait' : 'none';
  return 'none';
}

export function linkUse(list: RsTask[], days = 14, now = Date.now()): Record<string, LinkUseN> {
  const out: Record<string, LinkUseN> = {};
  for (const x of list || []) {
    const k = linkOf(x);
    if (!k || now - Date.parse(x.sent || x.at || '') > days * DAY) continue;
    const u = (out[k] ||= { n: 0, out: 0, wait: 0, open: 0 });
    u.n++;
    const o = linkOut(x, now);
    if (o === 'out') u.out++; else if (o === 'wait') u.wait++; else if (o === 'open') u.open++;
  }
  return out;
}

export const linkIdle = (idle: Record<string, LinkIdle> | undefined, k: string) => !!idle?.[k] && !idle[k].keep;
/** Colour of the counter: green half or more came out, yellow some, red none (from 2 finished). */
export const linkTone = (u: LinkUseN | undefined) => {
  if (!u || !u.n) return '';
  const fin = u.n - u.open - u.wait;
  if (fin < 2) return 'y';
  return u.out * 2 >= fin ? 'g' : u.out > 0 ? 'y' : 'r';
};
/** The week for Хадиджа's evening: «дали N, вышло M». */
export const linksWeek = (list: RsTask[], now = Date.now()) => Object.values(linkUse(list, 7, now)).reduce((s, u) => ({ n: s.n + u.n, out: s.out + u.out }), { n: 0, out: 0 });
