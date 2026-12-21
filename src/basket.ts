// «Корзина»: shopping with a budget. Prices, deals, categories, the voice parser and month totals. Everything lives on the phone.
import type { AppState, BasketItem, BasketState, BasketTrip } from './types';
import { _t } from './i18n';
import { trackList, myName, myUid } from './basketCloud';

export const basketOf = (s: AppState): BasketState => ({
  cur: '€', budget: 50, shops: [], dua: true, useList: true, trip: null, history: [], list: [], prices: {}, ...(s.basket ?? {}),
});
export const patchBasket = (s: AppState, fn: (b: BasketState) => Partial<BasketState>): AppState => {
  const b = basketOf(s);
  const next = { ...b, ...fn(b) };
  return { ...s, basket: next.shared ? trackList(b, next, { name: myName(s), uid: myUid() }) : next };
};

export const r2 = (n: number) => Math.round(n * 100) / 100;

/** What the line costs at the till, with the deal applied. */
export function lineTotal(it: BasketItem): number {
  const n = Math.max(0, it.qty), p = Math.max(0, it.price);
  switch (it.deal) {
    case '2for1': return r2((n - Math.floor(n / 2)) * p);
    case '3for2': return r2((n - Math.floor(n / 3)) * p);
    case '2nd50': return r2((n - Math.floor(n / 2) * 0.5) * p);
    case 'pct': return r2(n * p * (1 - Math.min(100, Math.max(0, it.pct ?? 0)) / 100));
    default: return r2(n * p);
  }
}
export const lineFull = (it: BasketItem) => r2(Math.max(0, it.qty) * Math.max(0, it.price));

export function tripSums(items: BasketItem[]) {
  const total = r2(items.reduce((a, x) => a + lineTotal(x), 0));
  const full = r2(items.reduce((a, x) => a + lineFull(x), 0));
  const spont = r2(items.filter((x) => !x.planned).reduce((a, x) => a + lineTotal(x), 0));
  return { total, saved: r2(full - total), spont };
}

export const DEALS: { k: BasketItem['deal']; t: () => string }[] = [
  { k: undefined, t: () => _t("Без акции") },
  { k: '2for1', t: () => _t("2 по цене 1") },
  { k: '3for2', t: () => _t("3 по цене 2") },
  { k: '2nd50', t: () => _t("2-й за полцены") },
  { k: 'pct', t: () => _t("Скидка %") },
];
export function dealLabel(it: BasketItem): string {
  if (it.deal === 'pct') return `−${it.pct ?? 0}%`;
  return DEALS.find((d) => d.k === it.deal && d.k)?.t() ?? '';
}

/** Categories for the month view; guessed from the name (Russian, English, Dutch, German, French, Turkish words). */
export const CATS: { k: string; t: () => string; ic: string; re: RegExp }[] = [
  { k: 'meat', t: () => _t("Мясо и рыба"), ic: '🍗', re: /мяс|кур|говя|баран|фарш|филе|колбас|сосис|рыб|лосос|тунец|chicken|steak|beef|lamb|meat|mince|fish|salmon|tuna|kip|rund|lam|gehakt|vis|zalm|huhn|rind|fleisch|poulet|viande|tavuk|\bet\b|balık/i },
  { k: 'dairy', t: () => _t("Молочное и яйца"), ic: '🥛', re: /молок|кефир|йогурт|сыр|творог|сметан|масло сл|яйц|milk|yog|cheese|butter|egg|melk|kaas|boter|ei(e)?r|milch|käse|lait|fromage|œuf|süt|peynir|yumurta/i },
  { k: 'kids', t: () => _t("Для детей"), ic: '🧸', re: /подгуз|детск|пюре|смесь|салфетк.*дет|diaper|nappy|baby|kids|luier|kinder|windel|couche|bebek|bez/i },
  { k: 'home', t: () => _t("Для дома"), ic: '🧴', re: /мыл|шампун|порош|бумаг|салфет|губк|средств|паста зуб|soap|shampoo|detergent|paper|tissue|sponge|toothpaste|zeep|wasmiddel|papier|seife|savon|sabun|deterjan|peçete/i },
  { k: 'sweet', t: () => _t("Сладкое"), ic: '🍫', re: /шокол|конфет|мармелад|haribo|gumm|bären|печень|торт|пирож|морожен|сладк|чипс|choc|candy|sweet|cookie|biscuit|cake|ice cream|chips|snoep|koek|taart|ijs|süß|kuchen|bonbon|gâteau|çikolata|tatlı|cips/i },
  { k: 'drinks', t: () => _t("Напитки"), ic: '🧃', re: /сок|вода|чай|кофе|лимонад|напит|juice|water|tea|coffee|soda|drink|sap|thee|koffie|saft|wasser|kaffee|jus|eau|café|su\b|çay|kahve|meyve suyu/i },
  { k: 'bread', t: () => _t("Хлеб и крупы"), ic: '🍞', re: /хлеб|лаваш|батон|рис|греч|макарон|паст|мук|овсян|круп|bread|rice|pasta|flour|oat|brood|rijst|meel|brot|reis|pain|riz|ekmek|pirinç/i },
  { k: 'veg', t: () => _t("Овощи и фрукты"), ic: '🥕', re: /овощ|фрукт|лук|картош|морков|помид|томат|огур|яблок|банан|апельс|лимон|финик|зелен|капуст|перец|veg|fruit|onion|potato|carrot|tomato|cucumber|apple|banana|orange|lemon|date|groente|fruit|ui\b|aardappel|wortel|appel|banaan|dadel|gemüse|obst|légume|sebze|meyve|hurma/i },
];
export const OTHER = { k: 'other', t: () => _t("Другое"), ic: '🛍️' };
export const guessCat = (name: string) => CATS.find((c) => c.re.test(name))?.k ?? 'other';
export const catOf = (k?: string) => CATS.find((c) => c.k === k) ?? OTHER;
export const catIc = (it: BasketItem) => catOf(it.cat ?? guessCat(it.name)).ic;

const WORDS: Record<string, number> = {
  'одна': 1, 'один': 1, 'одну': 1, 'две': 2, 'два': 2, 'три': 3, 'четыре': 4, 'пять': 5, 'шесть': 6,
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'полтора': 1.5, 'полторы': 1.5,
};

/**
 * «молоко 1,49 две штуки», «курица 7 евро 99», «bread 2.10 x3» → name, price, qty.
 * The result only fills the add form; the person checks it before adding.
 */
export function parseSaid(text: string): { name: string; price?: number; qty: number } {
  let t = ` ${text.toLowerCase().replace(/€/g, ' евро ').replace(/\s+/g, ' ')} `;
  let price: number | undefined, qty = 1;
  const q = /\s(\d{1,2}|одн[ау]|один|две|два|три|четыре|пять|шесть|one|two|three|four|five|six)\s*(шт[а-яё]*|пачк[а-яё]*|упаков[а-яё]*|pcs|pieces?|packs?|x)\s/.exec(t) || /\s[xх×]\s?(\d{1,2})\s/.exec(t);
  if (q) { const v = q[1]; qty = Number(v) || WORDS[v] || 1; t = t.replace(q[0], ' '); }
  const eur = /\s(\d+)\s*(?:евро|euro|eur|доллар[а-яё]*|dollars?)\s*(?:и\s)?(\d{1,2})?\s*(?:цент[а-яё]*|cents?)?\s/.exec(t);
  const dec = /\s(\d+)[.,](\d{1,2})\s/.exec(t);
  const words = /\s(полтора|полторы)\s*(?:евро|euro)?\s/.exec(t);
  if (dec) { price = Number(`${dec[1]}.${dec[2].padEnd(2, '0')}`); t = t.replace(dec[0], ' '); }
  else if (eur) { price = Number(eur[1]) + (eur[2] ? Number(eur[2]) / 100 : 0); t = t.replace(eur[0], ' '); }
  else if (words) { price = 1.5; t = t.replace(words[0], ' '); }
  else { const n = /\s(\d+)\s/.exec(t); if (n) { price = Number(n[1]); t = t.replace(n[0], ' '); } }
  const name = t.replace(/\s(евро|euro|eur|цент[а-яё]*|cents?|за|по|for|at)\s/g, ' ').replace(/\s+/g, ' ').trim();
  return { name: name ? name[0].toUpperCase() + name.slice(1) : '', price: price !== undefined ? r2(price) : undefined, qty };
}

/** Things to put back to fit the budget: unplanned first, newest first; stops as soon as it fits. */
export function toPutBack(items: BasketItem[], budget: number): string[] {
  let over = tripSums(items).total - budget;
  if (over <= 0) return [];
  const order = [...items].reverse().sort((a, b) => Number(Boolean(a.planned)) - Number(Boolean(b.planned)));
  const out: string[] = [];
  for (const it of order) {
    if (over <= 0) break;
    out.push(it.id); over -= lineTotal(it);
  }
  return out;
}

/** Rounding up for sadaqa: to the next 5 (or 10 above 100) and to the next whole unit. */
export function roundUps(total: number): number[] {
  const step = total >= 100 ? 10 : 5;
  const a = Math.ceil(total + 0.0001) , b = Math.ceil((total + 0.0001) / step) * step;
  return [...new Set([b, a])].filter((x) => x - total >= 0.1).map((x) => r2(x - total)).sort((x, y) => y - x);
}

/** Finished trips by month («2026-12»). */
export function monthTrips(b: BasketState, ym: string): BasketTrip[] {
  return b.history.filter((t) => t.date.slice(0, 7) === ym);
}
export function monthSum(b: BasketState, ym: string) {
  const ts = monthTrips(b, ym);
  const cats: Record<string, number> = {};
  let spont = 0;
  for (const t of ts) for (const it of t.items) {
    const v = lineTotal(it);
    const k = it.cat ?? guessCat(it.name);
    cats[k] = r2((cats[k] ?? 0) + v);
    if (!it.planned) spont += v;
  }
  return {
    trips: ts.length,
    total: r2(ts.reduce((a, t) => a + (t.total ?? 0), 0)),
    saved: r2(ts.reduce((a, t) => a + (t.saved ?? 0), 0)),
    sadaqa: r2(ts.reduce((a, t) => a + (t.sadaqa ?? 0), 0)),
    spont: r2(spont),
    cats: Object.entries(cats).sort((x, y) => y[1] - x[1]),
  };
}
export const prevYm = (ym: string, back = 1) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 - back, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const money = (v: number, cur: string) => {
  const s = (Math.round(v * 100) / 100).toFixed(2);
  return cur === '€' || cur === '$' || cur === '£' ? `${cur}${s}` : `${s} ${cur}`;
};

/** The market dua (at-Tirmidhi 3428, Ibn Majah 2235). */
export const MARKET_DUA = {
  ar: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، يُحْيِي وَيُمِيتُ وَهُوَ حَيٌّ لَا يَمُوتُ، بِيَدِهِ الْخَيْرُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
  tr: 'Lā ilāha illā-llāhu waḥdahu lā sharīka lah, lahu-l-mulku wa lahu-l-ḥamd, yuḥyī wa yumītu wa huwa ḥayyun lā yamūt, bi-yadihi-l-khayr, wa huwa ʿalā kulli shayʾin qadīr',
};
