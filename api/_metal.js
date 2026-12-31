// Gold and silver per gram and currency rates for the zakat nisab. 31.12.2026: from the Bank of Russia only (its site lets
// its materials be reused with a link to the source); before that from two free APIs whose terms did not say so clearly.
// One request each: the daily rates (RUB for a unit) and the accounting prices of metals (RUB for a gram).
// Neither changes on weekends and Russian holidays (1–10 January too): the date of the price is given with it.
const BASE = 'https://www.cbr.ru/scripts/';
export const METAL_SRC = 'https://www.cbr.ru/hd_base/metall/metall_base_new/';
const KEEP = ['EUR', 'USD', 'RUB', 'GBP', 'KZT', 'UZS', 'TRY', 'AED', 'SAR'];
/** The official pegs to the dollar, when the table has no such currency. */
const PEG = { AED: 3.6725, SAR: 3.75 };
const BACK = 25, OLD = 20; // days asked for; days after which a price is too old to show

const num = (s) => Number(String(s ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.'));
const iso = (d) => { const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(d ?? ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** RUB for one unit of each currency. The names in the file are windows-1251, codes and numbers are plain ASCII. */
export function parseRates(xml) {
  const o = {};
  for (const [, v] of String(xml).matchAll(/<Valute\b[^>]*>([\s\S]*?)<\/Valute>/g)) {
    const g = (t) => new RegExp(`<${t}>([^<]*)</${t}>`).exec(v)?.[1];
    const x = num(g('Value')) / num(g('Nominal'));
    if (x > 0 && Number.isFinite(x)) o[g('CharCode')] = x;
  }
  return o;
}
/** The newest day that has both gold (code 1) and silver (code 2), RUB for a gram. */
export function parseMetals(xml) {
  const days = {};
  for (const [, a, v] of String(xml).matchAll(/<Record\b([^>]*)>([\s\S]*?)<\/Record>/g)) {
    const d = iso(/Date="([^"]*)"/.exec(a)?.[1]), code = /Code="(\d)"/.exec(a)?.[1], x = num(/<Buy>([^<]*)</.exec(v)?.[1]);
    if (d && x > 0) (days[d] ??= {})[code] = x;
  }
  const at = Object.keys(days).filter((d) => days[d][1] && days[d][2]).sort().pop();
  return at ? { at, gold: days[at][1], silver: days[at][2] } : null;
}
/** The shape the pages use: USD for a gram, and units of each currency for one USD. */
export function metalFrom(ratesXml, metalsXml, now = Date.now()) {
  const r = parseRates(ratesXml), m = parseMetals(metalsXml), usd = r.USD;
  if (!usd || !m || now - Date.parse(m.at) > OLD * 864e5) return null;
  const rates = Object.fromEntries(KEEP.map((k) => [k, k === 'USD' ? 1 : k === 'RUB' ? usd : r[k] ? usd / r[k] : PEG[k]]).filter(([, x]) => x > 0));
  return { at: m.at, gold: m.gold / usd, silver: m.silver / usd, rates };
}
async function getText(u, ms = 6000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(u, { signal: c.signal });
    if (!r.ok) { console.log('metal', JSON.stringify({ status: r.status })); return null; }
    return await r.text();
  } catch (e) { console.log('metal', JSON.stringify({ error: String(e?.cause?.code ?? e?.name ?? e) })); return null; } finally { clearTimeout(t); }
}
const dmy = (t) => new Date(t).toISOString().slice(0, 10).split('-').reverse().join('/');

let CACHE = null;
/** Kept for 6 hours; when the bank does not answer, the last known price while it is not too old. */
export async function metalNow() {
  const now = Date.now();
  if (CACHE && now - CACHE.t < 6 * 3600_000) return CACHE.v;
  const [r, m] = await Promise.all([getText(`${BASE}XML_daily.asp`), getText(`${BASE}xml_metall.asp?date_req1=${dmy(now - BACK * 864e5)}&date_req2=${dmy(now + 864e5)}`)]);
  const v = r && m ? metalFrom(r, m, now) : null;
  if (!v) return CACHE && now - Date.parse(CACHE.v.at) < OLD * 864e5 ? CACHE.v : null;
  CACHE = { t: now, v };
  return v;
}
