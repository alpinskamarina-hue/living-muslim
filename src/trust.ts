// «Доверие» (08.12.2026, разбор команды, макет /mnt/project-files/team-boost/mockup.png утверждён). What Хабар may
// publish by himself; the server does it (api/_trust.js, every 5 minutes), the same rules are here for «Выйдет само».
// Stored in khabar_cfg.cfg.trust. «После Рашида» (lvl 'rashid', 08.12, макет /mnt/project-files/khabar-rashid): Рашид
// checks each news first (api/_khabar_rv.js), approved ones go out 10 minutes later. The owner's actions on news are logged (log): if he edits or removes 2 of the last
// 5, Хабар goes back to «Всегда спрашивать» by himself and says why.
import { khabarCfgSet, khabarLoad, khTitle, type KhItem } from './khabar';

export type TrustLvl = 'ask' | 'rashid' | 'hour' | 'now';
export interface TrustAsk { help?: boolean; war?: boolean; one?: boolean; seo?: boolean; digest?: boolean }
export interface TrustLog { a: 'ok' | 'edit' | 'skip'; id: number; at: string }
export interface Trust { lvl?: TrustLvl; ask?: TrustAsk; stop?: string | null; stop_ids?: number[]; log?: TrustLog[]; back?: { at: string; why: string } | null; up_at?: string }

export const ASK_DEFAULT: Required<TrustAsk> = { help: true, war: true, one: true, seo: true, digest: true };
export const ASK_LABEL: [keyof TrustAsk, string][] = [
  ['help', 'Помощь, сборы, деньги'], ['war', 'Войны, политика, погибшие'], ['one', 'Один источник'], ['seo', 'Проверка Рашида с ⚠'], ['digest', 'Сводка «Умма за день»'],
];
// The same as api/_trust.js WAR_RE.
const WAR_RE = /войн|воен|обстрел|удар[аы]? по|погиб|убит|жертв|теракт|взрыв|бомб|ракет|оккупац|геноцид|политик|выбор[ыа]|президент|парламент|санкц|\bwar\b|military|airstrike|strike[sd]? on|killed|dead\b|death toll|terror|bomb|missile|occupation|genocide|election|president|parliament|sanction/i;

export const amsDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function seoBad(x: KhItem): string[] {
  const n = [...khTitle(x.body).trim()].length;
  const bad: string[] = [];
  if (n < 25 || n > 90) bad.push('заголовок');
  if (!((x.mean && x.mean.length >= 40) || x.u?.fact)) bad.push('что значит');
  if (!x.srcs.some((s) => /^https?:\/\//.test(s.u || ''))) bad.push('источник');
  if (!x.link?.u) bad.push('ссылка');
  if (!(x.en && x.en.length > 40)) bad.push('EN');
  return bad;
}

/** The owner sent this news to Рашид himself (09.12). The same as api/_trust.js sentRv. */
export const sentRv = (x: KhItem) => x.kind === 'news' && Boolean(x.meta?.rv?.sent);

/** What always waits for the owner, at any level. The same as api/_trust.js whyOwner. */
export function whyOwner(x: KhItem, t: Trust | undefined): string {
  if (sentRv(x)) return '';
  const ask = { ...ASK_DEFAULT, ...(t?.ask ?? {}) };
  if (x.kind === 'digest') return ask.digest ? 'сводку всегда спрашиваю' : '';
  if (ask.help && (x.tag === 'help' || /sadaqa|donat|сбор/i.test(`${x.link?.u ?? ''} ${khTitle(x.body)}`))) return 'Про деньги и помощь всегда спрашиваю тебя.';
  if (ask.war && WAR_RE.test(`${x.body} ${x.mean ?? ''}`)) return 'Войны и политику всегда спрашиваю тебя.';
  return '';
}

/** «После Рашида»: Рашид did not let it through. The same as api/_trust.js rvOwner. */
export function rvOwner(x: KhItem): string {
  const rv = x.meta?.rv;
  if (rv?.st !== 'owner') return '';
  return rv.err ? 'Рашид не смог проверить эту новость. Решай ты.' : `Рашид вернул ${rv.n ?? 2} раза: ${(rv.notes ?? []).join('; ')}. Решай ты.`;
}

/** Why the news waits for the owner ('' = it may go out by itself, or it is with Рашид). The same as api/_trust.js whyAsk. */
export function whyAsk(x: KhItem, t: Trust | undefined): string {
  const o = whyOwner(x, t);
  if (o) return o;
  if (sentRv(x)) return rvOwner(x);
  if (t?.lvl === 'rashid') return x.kind === 'digest' ? '' : rvOwner(x);
  const ask = { ...ASK_DEFAULT, ...(t?.ask ?? {}) };
  if (x.kind === 'digest') return '';
  if (ask.one && x.srcs.length < 2 && !x.official) return 'Один источник: проверь по ссылке.';
  if (ask.seo && seoBad(x).length) return `Проверка Рашида: ${seoBad(x).join(', ')}.`;
  return '';
}

/** «После Рашида»: the draft is with Рашид now (he checks it, or Хабар fixes it after him). Then it is neither the
 *  owner's nor «выйдет само» yet. '' = not with Рашид. */
export function withRashid(x: KhItem, t: Trust | undefined, day = amsDay()): string {
  if ((t?.lvl !== 'rashid' && !sentRv(x)) || x.kind !== 'news' || x.status !== 'draft' || t?.stop === day || (t?.stop_ids ?? []).includes(x.id) || whyAsk(x, t)) return '';
  if (Date.parse(x.created) < Date.now() - 86400000) return '';
  const rv = x.meta?.rv;
  if (!rv) return 'Рашид проверяет';
  if (rv.st === 'back') return `Рашид вернул · Хабар правит, ${rv.n ?? 1} из 2`;
  if (rv.st === 'fixed') return 'Хабар поправил · Рашид смотрит снова';
  if (rv.st === 'err') return 'Рашид проверяет (повтор)';
  return '';
}

/** When the draft goes out by itself (ms), 0 if it waits (for the owner, or for Рашид). */
export function goesAt(x: KhItem, t: Trust | undefined, day = amsDay()): number {
  const lvl = t?.lvl ?? 'ask';
  if (x.status !== 'draft' || lvl === 'ask' || t?.stop === day || (t?.stop_ids ?? []).includes(x.id) || whyAsk(x, t)) return 0;
  if (Date.parse(x.created) < Date.now() - 86400000) return 0;
  const made = Date.parse(x.created) || Date.now();
  if ((lvl === 'rashid' || sentRv(x)) && x.kind !== 'digest') {
    const rv = x.meta?.rv;
    return rv?.st === 'ok' ? (Date.parse(rv.at) || made) + 10 * 60000 : 0;
  }
  const at = lvl === 'now' ? made : made + 3600000;
  if (x.kind === 'digest' && x.at) return Math.max(at, Date.parse(x.at) - 5 * 60000);
  // the server looks every 5 minutes
  return at;
}

const fresh = async (): Promise<Trust> => ((await khabarLoad(1))?.cfg?.trust ?? {}) as Trust;
export async function trustSet(p: Partial<Trust>): Promise<Trust> {
  const t = { ...(await fresh()), ...p };
  await khabarCfgSet({ trust: t });
  return t;
}

/** Of the last n of his actions: how many he let through as they were. */
export function okOf(t: Trust | undefined, n = 15) {
  const l = (t?.log ?? []).slice(-n);
  return { ok: l.filter((x) => x.a === 'ok').length, n: l.length };
}

// The news he changed on this phone (the next «Опубликовать» counts as an edit, not as «без правок»).
const EK = 'lm-kh-edited';
export function markEdited(id: number) {
  try { const s = new Set<number>(JSON.parse(localStorage.getItem(EK) || '[]')); s.add(id); localStorage.setItem(EK, JSON.stringify([...s].slice(-60))); } catch { /* private mode */ }
}
const wasEdited = (id: number) => { try { return (JSON.parse(localStorage.getItem(EK) || '[]') as number[]).includes(id); } catch { return false; } };

/** Log what the owner did with a news item; roll back to «ask» when 2 of the last 5 were edited or removed. */
export async function trustLog(a: 'publish' | 'skip' | 'unpublish', x: KhItem): Promise<void> {
  if (x.kind === 'digest') return;
  try {
    const t = await fresh();
    const kind: TrustLog['a'] = a === 'publish' ? (wasEdited(x.id) ? 'edit' : 'ok') : 'skip';
    const log = [...(t.log ?? []).filter((y) => y.id !== x.id), { a: kind, id: x.id, at: new Date().toISOString() }].slice(-30);
    const p: Partial<Trust> = { log };
    const last5 = log.filter((y) => !t.up_at || y.at > t.up_at).slice(-5);
    const bad = last5.filter((y) => y.a !== 'ok').length;
    if ((t.lvl ?? 'ask') !== 'ask' && bad >= 2) {
      p.lvl = 'ask';
      p.back = { at: new Date().toISOString(), why: `ты поправил или убрал ${bad} из ${last5.length} последних новостей` };
    }
    await trustSet(p);
  } catch { /* the log is a hint, not a must */ }
}
