// Generated cities for Yandex, step by step (31.12.2026, Ильгиз: «давайте и для Яндекса откроем… потихонечку»).
// Since 17.12 the ~1 100 generated cities (extra) carry noindex because of the fall in Google; Yandex dropped them too
// (30.12: 1 688 pages «Запрещено элементом noindex»). Google keeps noindex, exactly as before; Bing has its own steps
// (src/bingOpen.js). Yandex is for Russian speakers (14.12), so only the Russian pages open (never /en/…), and only the
// cities they look for: Russia and its neighbours first, then where they travel (Turkey, Saudi Arabia, the Emirates, Egypt).
// The other cities stay closed: Yandex drops pages nobody searches for («Малоценная или маловостребованная страница»).
// The rule of 26.12 («не туда-обратно»): this order and pace stay fixed; more countries only go to the END of the list.
import { CITIES } from './cities.js';
import { amsDay } from './bingOpen.js';

export const YA_START = '2027-01-02';
export const YA_PER_DAY = 10;
const COUNTRIES = ['RU', 'KZ', 'UZ', 'BY', 'KG', 'TJ', 'TM', 'AM', 'GE', 'TR', 'SA', 'AE', 'EG'];

/** The cities in the order they open for Yandex. */
export const YA_ORDER = COUNTRIES.flatMap((cc) => CITIES.filter((c) => c.extra && c.cc === cc).map((c) => c.slug));
const RANK = new Map(YA_ORDER.map((s, i) => [s, i]));

const dayNo = (day) => Math.floor((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${YA_START}T12:00:00Z`)) / 864e5);
/** How many of them are open for Yandex on this day (0 before the start). */
export const yaCount = (day = amsDay()) => Math.max(0, Math.min(YA_ORDER.length, (dayNo(day) + 1) * YA_PER_DAY));
/** Is the Russian page of this generated city open for Yandex on this day? */
export const yaOpen = (slug, day = amsDay()) => RANK.has(slug) && RANK.get(slug) < yaCount(day);
/** The cities that open on this day (Рашид sends them to Yandex's recrawl). */
export const yaBatch = (day = amsDay()) => (dayNo(day) < 0 ? [] : YA_ORDER.slice(dayNo(day) * YA_PER_DAY, yaCount(day)));
