// Generated cities for Bing, step by step (26.12.2026, Ильгиз: «не все 1100 сразу… постепенно, каждый день по какому-то
// количеству, чтобы не резко»). Since 17.12 the ~1 100 generated cities (extra) carry noindex because Google took
// ~7 000 near-identical pages at once and the site's impressions fell to zero. ChatGPT searches through Bing, and it
// sent people to exactly these pages (Google Analytics 28.11–25.12). So from 26.12 the noindex on them is for Google
// (and Yandex, until src/yandexOpen.js opens it there) only, and Bing gets PER_DAY cities a day: first the cities ChatGPT already sent people to, then the rest
// in list order. Google sees no change at all. The rule of 26.12 («не туда-обратно»): this order and pace stay fixed.
import { CITIES } from './cities.js';

export const BING_START = '2026-12-26';
export const PER_DAY = 40;
/** Cities ChatGPT sent people to before the start (GA): they open on the first day. */
const FIRST = ['arusha', 'dresden', 'funchal', 'odense', 'furth'];

const EXTRA = CITIES.filter((c) => c.extra).map((c) => c.slug);
/** All generated cities in the order they open for Bing. */
export const BING_ORDER = [...FIRST.filter((s) => EXTRA.includes(s)), ...EXTRA.filter((s) => !FIRST.includes(s))];
const RANK = new Map(BING_ORDER.map((s, i) => [s, i]));

const dayNo = (day) => Math.floor((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${BING_START}T12:00:00Z`)) / 864e5);
/** Today in Amsterdam, YYYY-MM-DD. */
export const amsDay = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(at);
/** How many generated cities are open for Bing on this day (0 before the start). */
export const openCount = (day = amsDay()) => Math.max(0, Math.min(BING_ORDER.length, (dayNo(day) + 1) * PER_DAY));
/** Is this generated city open for Bing on this day? */
export const bingOpen = (slug, day = amsDay()) => RANK.has(slug) && RANK.get(slug) < openCount(day);
/** The cities that open on this day (for IndexNow). */
export const bingBatch = (day = amsDay()) => (dayNo(day) < 0 ? [] : BING_ORDER.slice(dayNo(day) * PER_DAY, openCount(day)));
