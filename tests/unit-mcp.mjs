// api/_mcp.js: the server for ChatGPT and Claude at /mcp: both generations of the protocol, every tool, bad input, and that
// the times are the ones the site's own pages show. Run: node tests/unit-mcp.mjs
import handler from '../api/hit.js';
import { svcPage } from '../api/_svc.js';
import { ramadanTable } from '../src/ramadanCity.js';
import { metalFrom, worldFrom } from '../api/_metal.js';
import { CITY, CITIES } from '../src/cities.js';
let fails = 0;
const check = (ok, what, more) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) { fails++; if (more !== undefined) console.log('     ', typeof more === 'string' ? more : JSON.stringify(more)); } };

// Gold 100 $/g, silver 1 $/g, 1 $ = 0.5 € = 100 ₽ (no network): the two files of the Bank of Russia.
let metalDown = false;
const D = (back) => new Date(Date.now() - back * 864e5).toISOString().slice(0, 10).split('-').reverse().join('.');
const val = (c, n, v) => `<Valute ID="R1"><NumCode>1</NumCode><CharCode>${c}</CharCode><Nominal>${n}</Nominal><Name>x</Name><Value>${v}</Value></Valute>`;
const RATES = `<?xml version="1.0" encoding="windows-1251"?><ValCurs>${val('USD', 1, '100,0000')}${val('EUR', 1, '200,0000')}${val('UZS', 10000, '80,0000')}</ValCurs>`;
const rec = (d, c, p) => `<Record Date="${d}" Code="${c}"><Buy>${p}</Buy><Sell>${p}</Sell></Record>`;
const metals = (d) => `<Metall>${rec(D(d + 1), 1, '9 000,00')}${rec(D(d + 1), 2, '90,00')}${rec(D(d), 1, '10 000,00')}${rec(D(d), 2, '100,00')}${rec(D(d - 1), 1, '11 000,00')}${rec(D(d), 3, '1,00')}</Metall>`;
const ECB = `<Cube><Cube time='2026-12-31'><Cube currency='USD' rate='2.0000'/><Cube currency='GBP' rate='0.8'/><Cube currency='TRY' rate='60'/></Cube></Cube>`;
globalThis.fetch = async (u) => {
  if (metalDown) return { ok: false, status: 503 };
  if (String(u).includes('api.gold-api.com')) return { ok: true, text: async () => JSON.stringify({ price: String(u).endsWith('XAU') ? 3110.34768 : 31.1034768 }) };
  if (String(u).includes('ecb.europa.eu')) return { ok: true, text: async () => ECB };
  if (!String(u).startsWith('https://www.cbr.ru/scripts/')) throw new Error(`unexpected ${u}`);
  return { ok: true, text: async () => (String(u).includes('metall') ? metals(2) : RATES) };
};
const log = console.log; const said = [];
const quiet = async (f) => { console.log = (...a) => said.push(a.join(' ')); try { return await f(); } finally { console.log = log; } };
async function http(method, body, headers = {}, query = { mcp: '1' }) {
  const r = { status: 0, head: {}, body: undefined };
  const res = { setHeader: (k, v) => { r.head[k.toLowerCase()] = v; }, status: (s) => { r.status = s; return res; }, json: (b) => { r.body = JSON.parse(JSON.stringify(b)); return res; }, send: (b) => { r.body = b; return res; }, end: (b) => { r.body ??= b; return res; } };
  await quiet(() => handler({ method, query, headers, body }, res));
  return r;
}
let id = 0;
const old = (method, params, h = { 'mcp-protocol-version': '2025-11-25' }) => http('POST', { jsonrpc: '2.0', id: ++id, method, params }, h);
const V = '2026-07-28';
const now = (method, params = {}, h = {}) => http('POST', { jsonrpc: '2.0', id: ++id, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': V, 'io.modelcontextprotocol/clientCapabilities': {} } } },
  { 'mcp-protocol-version': V, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...h });
const say = async (name, args) => { const r = await old('tools/call', { name, arguments: args }); return { t: r.body.result?.content[0].text ?? '', bad: r.body.result?.isError, r }; };

console.log('older clients (initialize)');
const i1 = await old('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }, {});
check(i1.status === 200 && i1.body.result.protocolVersion === '2025-06-18' && i1.body.result.serverInfo.name === 'living-muslim' && i1.body.result.capabilities.tools, 'initialize answers in the client’s version', i1);
check((await old('initialize', { protocolVersion: '1999-01-01' }, {})).body.result.protocolVersion === '2025-11-25', 'an unknown version gets the newest older one');
const nt = await http('POST', { jsonrpc: '2.0', method: 'notifications/initialized' });
check(nt.status === 202 && nt.body === undefined, 'a notification: 202, no body');
check(JSON.stringify((await old('ping')).body.result) === '{}', 'ping');
const l1 = await old('tools/list');
const defs = l1.body.result.tools;
check(defs.length === 5 && defs.every((t) => t.title && t.description && t.name.length <= 64 && t.annotations.readOnlyHint === true && t.annotations.title && t.inputSchema.type === 'object'), '5 tools, each with a title, readOnlyHint and a schema');
check(!('resultType' in l1.body.result), 'no new fields for an older client');
check((await old('resources/list')).body.error.code === -32601, 'an unknown method: -32601');
const bt = await http('POST', [{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }]);
check(Array.isArray(bt.body) && bt.body.length === 1, 'a batch');

console.log('clients of 2026-07-28');
const d = await now('server/discover');
check(d.status === 200 && d.body.result.supportedVersions[0] === V && d.body.result.resultType === 'complete' && d.body.result.ttlMs > 0 && d.body.result.cacheScope === 'public', 'server/discover', d);
const l2 = await now('tools/list');
check(l2.body.result.tools.length === 5 && l2.body.result.cacheScope === 'public' && l2.body.result._meta['io.modelcontextprotocol/serverInfo'].version, 'tools/list with caching');
const c2 = await now('tools/call', { name: 'get_qibla_direction', arguments: { city: 'London' } });
check(c2.status === 200 && c2.body.result.resultType === 'complete' && /119°/.test(c2.body.result.content[0].text), 'tools/call', c2.body);
check((await now('tools/call', { name: 'get_adhkar', arguments: { time: 'morning' } }, { 'mcp-name': `=?base64?${Buffer.from('get_adhkar').toString('base64')}?=` })).status === 200, 'Mcp-Name in base64');
const e1 = await now('tools/list', {}, { 'mcp-method': 'tools/call' });
check(e1.status === 400 && e1.body.error.code === -32020, 'a header that does not match: 400, -32020');
const e2 = await now('tools/list', {}, { 'mcp-protocol-version': undefined });
check(e2.status === 400 && e2.body.error.code === -32020, 'no version header: 400, -32020');
const e3 = await http('POST', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } }, { 'mcp-protocol-version': '1900-01-01' });
check(e3.status === 400 && e3.body.error.code === -32022 && e3.body.error.data.supported.includes(V), 'an unknown version: 400, -32022 with ours');
check((await now('initialize')).status === 404 && (await now('nope')).body.error.code === -32601, 'an unknown method: 404, -32601');
check((await now('tools/call', { name: 'nope' })).body.error.code === -32602, 'an unknown tool: -32602');

console.log('the door');
check((await http('GET')).status === 405 && (await http('GET')).head.allow.includes('POST'), 'GET: 405');
check((await http('POST', {}, { origin: 'https://evil.example' })).status === 403, 'a stranger’s page in a browser: 403');
const op = await http('OPTIONS', undefined, { origin: 'https://claude.ai' });
check(op.status === 204 && op.head['access-control-allow-origin'] === 'https://claude.ai', 'claude.ai in a browser may');
check((await http('POST', '{bad')).body.error.code === -32700, 'broken JSON: -32700');
check((await http('POST', { hello: 1 })).body.error.code === -32600 && (await http('POST', undefined)).status === 400, 'not a request: -32600');

console.log('the answers');
const page = async (q) => { let html = ''; const res = { setHeader() {}, status: () => res, send: (b) => { html = String(b); return res; }, end: (b) => { html = String(b ?? html); return res; }, json: () => res }; await svcPage({ method: 'GET', query: { svc: 'page', ...q }, headers: { host: 'living-muslim.app' } }, res); return html; };
for (const [slug, name] of [['kazan', 'Kazan'], ['istanbul', 'Istanbul'], ['new-york', 'New York'], ['jakarta', 'Jakarta'], ['reykjavik', 'Reykjavik']]) {
  if (!CITY[slug]) continue;
  const { t } = await say('get_prayer_times', { city: name });
  const times = t.match(/^\w+: (\d\d:\d\d|—)$/gm).map((x) => x.split(': ')[1]);
  const html = await page({ s: 'prayer', city: slug, en: '1' });
  const shown = html.slice(html.indexOf('<noscript>'), html.indexOf('<table>', html.indexOf('<noscript>')));
  check(times.length === 6 && shown.length > 50 && times.every((x) => shown.includes(x)), `${name}: the same times as on /en/prayer/${slug} (${times.join(' ')})`, shown.slice(0, 600));
  check(t.includes(`https://living-muslim.app/en/prayer/${slug}`), `${name}: the link`);
}
const kz = await say('get_prayer_times', { city: 'казань', date: '2027-02-08' });
const rk = ramadanTable(CITY.kazan).rows[0];
check(kz.t.includes('Время намаза: Казань, Россия, 8 февраля 2027') && kz.t.includes(`Фаджр: ${rk.s}`) && kz.t.includes(`Магриб: ${rk.i}`) && kz.t.includes('living-muslim.app/prayer/kazan'), 'Russian city → Russian answer; the day agrees with the Ramadan page', kz.t);
check((await say('get_prayer_times', { city: 'в Казани' })).t.includes('Казань') && (await say('get_prayer_times', { city: 'СПб' })).t.includes('Санкт-Петербург'), '«в Казани», «СПб»');
const mu = await say('get_prayer_times', { city: 'Murmansk', date: '2026-12-28' });
check(!mu.bad && mu.t.includes('polar circle'), 'Murmansk in December: said plainly', mu.t);
const tr = await say('get_qibla_direction', { city: 'Tripoli', country: 'Lebanon' });
check(tr.t.includes('Lebanon') && tr.t.includes('/qibla/tripoli-lb') && (await say('get_qibla_direction', { city: 'Tripoli, Lebanon' })).t.includes('tripoli-lb'), 'two Tripolis: by country', tr.t);
check((await say('get_qibla_direction', { city: 'London' })).t.includes('Other cities with this name: London, Canada'), 'the other London is named');
const un = await say('get_prayer_times', { city: 'Istambul' });
check(un.bad && un.t.includes('Istanbul'), 'a slip: «Istambul» → Istanbul', un.t);
check((await say('get_prayer_times', { city: 'Qwertyville' })).bad && (await say('get_prayer_times', {})).bad && (await say('get_prayer_times', { city: 'constructor' })).bad, 'no such city, no city: a clear answer');
for (const date of ['2027-02-30', 'tomorrow', '2050-01-01']) check((await say('get_prayer_times', { city: 'Kazan', date })).bad, `date ${date} is refused`);
check((await say('get_prayer_times', { city: 'Kazan', lat: 1 })).t.includes('Unknown argument: lat'), 'an extra argument is named');
const rm = await say('get_ramadan_2027_timetable', { city: 'Moscow' });
check(ramadanTable(CITY.moscow).rows.every((r) => rm.t.includes(`${r.ymd} | ${r.s} | ${r.i}`)) && rm.t.includes('/en/ramadan-2027/moscow'), 'Ramadan 2027 in Moscow: 30 days as on the page');
const r5 = await say('get_ramadan_2027_timetable', { city: 'Moscow', day: 5 });
check((r5.t.match(/\| 2027-/g) ?? []).length === 1 && (await say('get_ramadan_2027_timetable', { city: 'Moscow', day: 31 })).bad, 'one day; day 31 is refused');
check(/Eid al-Fitr/.test((await say('get_ramadan_2027_timetable', {})).t), 'dates without a city');
const az = await say('get_adhkar', { time: 'evening', language: 'ru' }), af = await say('get_adhkar', { time: 'evening', full: true });
check(az.t.includes('Вечерние азкары') && az.t.includes('Аят аль-Курси') && af.t.length > az.t.length && af.t.includes('أَمْسَيْنَا وَأَمْسَى') && !af.t.includes('undefined') && af.t.includes('Source: Muslim, 2709'), 'evening adhkar: short, full, the evening wording');
const mo = await say('get_adhkar', { time: 'morning', full: true });
check(mo.t.includes('أَصْبَحْنَا وَأَصْبَحَ') && !mo.t.includes('Muslim, 2709') && (await say('get_adhkar', { time: 'noon' })).bad, 'morning adhkar; «noon» is refused');
metalDown = true;
const zd = await say('calculate_zakat', { wealth: 1000 });
check(zd.bad && zd.t.includes('85 g of gold') && zd.t.includes('/en/zakat'), 'no metal prices: the rule and the page instead of a number', zd.t);
metalDown = false;
const z = await say('calculate_zakat', { wealth: 1000 });
check(z.t.includes('Nisab by gold (85 g): 4,250 EUR. 1,000 EUR is below it') && z.t.includes('Nisab by silver (595 g): 297.5 EUR. Zakat on 1,000 EUR: 25 EUR'), 'zakat by both nisabs', z.t);
check(z.t.includes('gold-api.com') && z.t.includes('European Central Bank') && !z.t.includes('Russia') && /\/en\/zakat\s*$/.test(z.t), 'English names its own sources, our page is still last', z.t);
const zu = await say('calculate_zakat', { currency: 'KZT' }), zd2 = await say('calculate_zakat', { currency: 'SAR' }), zr = await say('calculate_zakat', { language: 'ru' });
check(!zd2.t.includes('Exchange rate') && zd2.t.includes('31,875 SAR') && zu.bad, 'the riyal by its peg; a currency nobody gives is refused', [zd2.t, zu.t]);
check(zr.t.includes('Банк России, https://www.cbr.ru/hd_base/metall/') && zr.t.includes(`(${D(2).split('.').reverse().join('-')})`) && !zr.t.includes('gold-api'), 'Russian: the Bank of Russia and the day of its price', zr.t);
check(worldFrom(3000, 30, ECB, null).rates.RUB === undefined && worldFrom(3000, 30, ECB, null).rates.GBP === 0.4 && worldFrom(0, 30, ECB, null) === null && worldFrom(3000, 30, '', null) === null, 'without the rouble the rest works; without a metal or the ECB there is no number');
const mf = metalFrom(RATES, metals(2));
check(mf.gold === 100 && mf.silver === 1 && mf.rates.RUB === 100 && mf.rates.EUR === 0.5 && mf.rates.UZS === 12500 && mf.rates.SAR === 3.75 && !('KZT' in mf.rates), 'the bank files: the newest day with both metals, nominals, the peg of the riyal', mf);
check(metalFrom(RATES, metals(12)) !== null && metalFrom(RATES, metals(25)) === null && metalFrom(RATES, '<html>') === null && metalFrom('', metals(2)) === null, 'the holidays of January pass; a price older than 20 days or a broken file gives nothing');
check(!(await say('calculate_zakat', { currency: 'rub', language: 'ru' })).t.includes('undefined') && (await say('calculate_zakat', { currency: 'BTC' })).bad && (await say('calculate_zakat', { wealth: -5 })).bad && (await say('calculate_zakat', { wealth: '5' })).bad, 'other currencies; bad numbers are refused');
let miss = 0; for (const c of CITIES) for (const n of [c.en, c.ru]) { const r = await say('get_qibla_direction', { city: n, country: '' }); if (r.bad || /undefined|NaN/.test(r.t)) miss++; }
check(miss === 0, `all ${CITIES.length} cities are found by both names`, miss);
check(said.filter((x) => x.startsWith('[mcp]')).every((x) => /^\[mcp\] [a-z0-9_]+$/.test(x)), 'the log has only the names of tools');
console.log(fails ? `${fails} failed` : 'all ok'); process.exit(fails ? 1 : 0);
