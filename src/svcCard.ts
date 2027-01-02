// A service sent into a circle or a personal chat (28.12.2026, Ильгиз): a card with «Открыть» instead of a bare link.
// The address travels in the text of the message, so nothing new is needed in the database, a forwarded message keeps
// it, and it stands in «Ссылки» of the chat. The ref carries only what the card shows.
import { callGuard, meRpc } from './cloud';
import type { Msg, MsgRef } from './chat';
import { fwdErr } from './forward';
import { LANG, _t, own } from './i18n';

export interface SvcCard { /** small caps line: the service */ n: string; h: string; /** a line under the title */ a?: string; /** «Фаджр 06:51», … */ o?: string[] }

const NAMES: Record<string, () => string> = {
  prayer: () => _t("Время намаза"), m: () => _t("Время намаза"), qibla: () => _t("Кибла"), mosques: () => _t("Мечети рядом"), zakat: () => _t("Закят"), test: () => _t("Тест"),
  quran: () => _t("Коран"), azkar: () => _t("Азкары"), khutba: () => _t("Перевод хутбы"), courses: () => _t("Курсы"), course: () => _t("Курс"), new: () => _t("Новый путь"),
  food: () => _t("Калории по фото"), umrah: () => _t("Умра"), basket: () => _t("Покупки"), books: () => _t("Книги"), ramadan: () => _t("Рамадан"), 'ramadan-2027': () => _t("Рамадан"),
  arabic: () => _t("Арабский по дням"), english: () => _t("Английский по дням"), workout: () => _t("Тренировка дня"), ask: () => _t("Спроси помощника"), nikah: () => _t("Никах"),
  dua: () => _t("Дуа"), tibb: () => _t("Медицина Пророка ﷺ"), jobs: () => _t("Работа"), business: () => _t("Исламский бизнес"), namaz: () => _t("Как совершать намаз"), 'how-to-pray': () => _t("Как совершать намаз"), halal: () => _t("Халяль-сканер"), services: () => _t("Сервисы"), circle: () => _t("Приглашение"), games: () => _t("Детские игры"), sira: () => _t("Сира"),
};
/** Services that live only in the app: /s/<id> (api/_svc.js svcGo) opens their page in «Сервисы». */
const INAPP: Record<string, () => string> = { sadaqa: () => _t("Садака"), tasbih: () => _t("Тасбих"), safar: () => _t("Сафар"), mentor: () => _t("Наставник"), quit: () => _t("Хочу оставить"), focus: () => _t("Фокус-таймер"), tests: () => _t("Тесты") };
export const nameOf = (s: string) => (NAMES[s] ?? INAPP[s])();
/** Their short address is a page about them; the service itself is at /<name>/app. */
const APPS = ['arabic', 'english', 'food', 'umrah', 'books', 'workout', 'nikah', 'games', 'business', 'tibb', 'jobs'];
const HOSTS = ['living-muslim.app', 'www.living-muslim.app'];

/** The service a link leads to; null = not ours. `to` is always an address of this very site. */
export function svcOf(link: string): { s: string; k: string; to: string } | null {
  try {
    const u = new URL(link);
    if (!/^https?:$/.test(u.protocol) || (!HOSTS.includes(u.host) && u.host !== location.host)) return null;
    const m = /^\/(?:en\/)?([a-z0-9-]+)(?:\/([^?#]*?))?\/?$/.exec(u.pathname);
    if (m?.[1] === 's' && Object.prototype.hasOwnProperty.call(INAPP, m[2] ?? '')) return { s: m[2], k: '', to: `/app/?go=svc&s=${m[2]}` };
    if (!m || !Object.prototype.hasOwnProperty.call(NAMES, m[1])) return null;
    const s = m[1], k = m[2] ?? '';
    if (s === 'circle' && !k) return null;
    u.searchParams.delete('r'); u.searchParams.delete('f'); // the marks of a link sent outside
    const en = s === 'how-to-pray' || (LANG === 'en' && s !== 'english' && s !== 'circle' && s !== 'namaz');
    return { s, k, to: `${en ? '/en' : ''}/${s}${k ? `/${k}` : APPS.includes(s) ? '/app' : ''}${u.search}` };
  } catch { return null; }
}

const URL_RE = /https?:\/\/[^\s<>"«»]+/g;
export interface SvcInMsg { svc: { s: string; k: string; to: string }; card: SvcCard; /** the words around the link */ words: string }
/** The card of a message: sent by «Поделиться», passed on, or a link to a service that somebody pasted. */
export function svcInMsg(m: Pick<Msg, 'kind' | 'body' | 'ref' | 'deleted'>): SvcInMsg | null {
  if (m.kind !== 'text' || m.deleted || (m.ref?.t && m.ref.t !== 'svc') || !m.body.includes('://')) return null;
  for (const [link] of m.body.matchAll(URL_RE)) {
    const svc = svcOf(link.replace(/[.,!?;:)]+$/, ''));
    if (!svc) continue;
    const words = m.body.replace(link, '').trim(), r = m.ref?.t === 'svc' ? m.ref : null;
    const card: SvcCard = r ? { n: own(r.n) || nameOf(svc.s), h: own(r.h) || '', a: own(r.a), o: Array.isArray(r.o) ? r.o.filter((x) => typeof x === 'string').slice(0, 5).map((x) => own(x)) : undefined } : { n: nameOf(svc.s), h: '' };
    return { svc, card, words: r && (words === lineOf(card) || words === lineOf({ n: r.n || '', h: r.h || '' })) ? '' : words };
  }
  return null;
}
const lineOf = (c: SvcCard) => (c.h ? `${c.n}: ${c.h}` : c.n);

export function openLabel(s: string, k: string): string {
  return s === 'prayer' || s === 'm' ? _t("Открыть время намаза") : s === 'quran' && k.includes('/') ? _t("Открыть аят") : s === 'halal' && k ? _t("Открыть проверку")
    : s === 'test' ? _t("Пройти тест") : s === 'course' ? _t("Открыть курс") : s === 'circle' ? _t("Посмотреть приглашение") : s === 'games' ? _t("Открыть игру") : _t("Открыть");
}
export function openSvc(to: string) { if (callGuard.ask()) location.href = to; }

const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
/** The server drops a ref longer than 300 characters. */
export function refOf(c: SvcCard): MsgRef {
  const ref: MsgRef = { t: 'svc', n: cut(c.n, 30), h: cut(c.h, 80), ...(c.o?.length ? { o: c.o.slice(0, 5).map((x) => x.slice(0, 16)) } : c.a ? { a: cut(c.a, 120) } : {}) };
  if (JSON.stringify(ref).length > 270) delete ref.a;
  return ref;
}
/** The address without the marks of a link sent outside; a very long one (points of a chapter) goes without its details. */
function plainUrl(url: string): string {
  const u = new URL(url, location.origin);
  u.searchParams.delete('r'); u.searchParams.delete('f');
  if (u.href.length > 900) u.search = '';
  return u.href;
}
/** '' = sent, else why not. */
export async function sendSvc(code: string, c: SvcCard, url: string, words: string): Promise<string> {
  const ref = refOf(c);
  const body = `${words.trim().slice(0, 500) || lineOf({ n: ref.n!, h: ref.h! })} ${plainUrl(url)}`;
  try {
    const r = await meRpc<{ error?: string } | null>('lm_chat_send', { p_code: code, p_body: body, p_ref: ref, p_kind: 'text' });
    return !r ? fwdErr('net') : r.error ? (r.error === 'slow' ? _t("Слишком часто. Подожди минуту") : fwdErr(r.error)) : '';
  } catch (e) {
    const m = String((e as Error).message);
    return fwdErr(/open_wait/.test(m) ? 'open_wait' : /open_links/.test(m) ? 'open_links' : /dm_/.test(m) ? m : 'net');
  }
}
