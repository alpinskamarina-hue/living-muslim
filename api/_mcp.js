// The server for ChatGPT and Claude (strategy 1.2, 28.12.2026): living-muslim.app/mcp speaks the Model Context Protocol,
// so an assistant can ask us for prayer times, the qibla, the Ramadan 2027 timetable, the adhkar and zakat, and every answer
// carries the link to the page it comes from. Only open data: no sign-in, no names, no location, nothing is stored; the log
// keeps the name of the tool and nothing a person typed. vercel.json leads /mcp to api/hit.js (12 functions at most).
//
// The protocol without a library, because the server is stateless and only answers: revision 2026-07-28 (each request carries
// its version in _meta and in headers) and, for older clients, 2024-11-05 … 2025-11-25 (with `initialize`).
// https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http
import { CITIES, CITY, COUNTRY_BY_CC } from '../src/cities.js';
import { RM_PATH, fastLen, ramadanTable, rmDatesText } from '../src/ramadanCity.js';
import { AZKAR_ROWS } from '../src/azkarData.js';
import { NO_TIME, cityDay, cityToday, dirOf, qiblaOf } from './_svc.js';
import { METAL_SRC, metalNow } from './_metal.js';

const SITE = 'https://living-muslim.app';
const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'living-muslim', title: 'Living Muslim', version: '1.0.0', websiteUrl: SITE };
const META = 'io.modelcontextprotocol/';
const ABOUT = 'Prayer times, qibla, the Ramadan 2027 timetable, morning and evening adhkar and the zakat nisab from living-muslim.app, in English and Russian. Read-only open data; no account is needed. Use it for questions such as “when is Maghrib in Kazan”, “which way is the qibla”, “when does Ramadan 2027 start”, “what are the evening adhkar” or “how much zakat on 10,000 euros”. Every answer ends with a link to its page: give it to the person, so they can check the method and see the rest.';
// Assistants call from their own servers, without an Origin. In a browser only these may: a stranger's page may not.
// The test links of this project are ours too.
const ORIGINS = /^https:\/\/((www\.)?living-muslim\.app|claude\.ai|claude\.com|chatgpt\.com|platform\.openai\.com|living-muslim-[a-z0-9-]+-habibi9\.vercel\.app)$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/** What went wrong in the arguments, in words the assistant can act on. */
class Bad extends Error {}
const pre = (en) => (en ? `${SITE}/en` : SITE);

// ===== the city =====

const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
/** Other names people use for a listed city. */
const ALSO = { makkah: 'mecca', 'makkah al mukarramah': 'mecca', madinah: 'medina', 'al madinah': 'medina', 'st petersburg': 'saint-petersburg', спб: 'saint-petersburg', питер: 'saint-petersburg', nyc: 'new-york', 'new york city': 'new-york', 'washington dc': 'washington', 'den haag': 'the-hague', munchen: 'munich', koln: 'cologne', kiev: 'kyiv', 'нур султан': 'astana', 'алма ата': 'almaty' };
let NAMES = null;
function names() {
  if (!NAMES) {
    NAMES = new Map();
    const add = (k, c) => { if (!k) return; const l = NAMES.get(k); if (!l) NAMES.set(k, [c]); else if (!l.includes(c)) l.push(c); };
    for (const c of CITIES) for (const k of [c.slug, c.en, c.ru, c.inRu]) add(plain(k), c);
    for (const [k, slug] of Object.entries(ALSO)) if (CITY[slug]) add(k, CITY[slug]);
  }
  return NAMES;
}
/** How many letters differ (Levenshtein), for «did you mean». */
function far(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const land = (c, en) => { const k = COUNTRY_BY_CC[c.cc]; return k ? (en ? k.en : k.ru) : ''; };
const full = (c, en) => [en ? c.en : c.ru, land(c, en)].filter(Boolean).join(', ');

function cityOf(a, en) {
  const raw = typeof a.city === 'string' ? a.city.trim().slice(0, 80) : '';
  if (!raw) throw new Bad(en ? 'Give a city, for example "Istanbul".' : 'Укажи город, например «Казань».');
  // «Tripoli, Lebanon» works as well as city and country apart.
  const [first, ...rest] = raw.split(',');
  const where = plain(typeof a.country === 'string' && a.country.trim() ? a.country.slice(0, 60) : rest.join(' '));
  const q = plain(first);
  let hit = names().get(q) ?? names().get(plain(raw)) ?? [];
  if (where && hit.length > 1) {
    const inside = hit.filter((c) => [land(c, true), land(c, false), c.cc].some((n) => n && plain(n) === where));
    if (inside.length) hit = inside;
  }
  if (hit.length) {
    const c = hit.find((x) => plain(x.slug) === q) ?? hit[0];
    return { c, other: hit.filter((x) => x !== c) };
  }
  const near = [...names()].map(([k, l]) => [far(q, k), l[0]]).filter(([d]) => d <= Math.max(1, Math.floor(q.length / 3))).sort((x, y) => x[0] - y[0]);
  const list = [...new Set(near.map(([, c]) => full(c, en)))].slice(0, 5);
  throw new Bad(en
    ? `"${raw}" is not among our ${CITIES.length} cities.${list.length ? ` Similar names: ${list.join('; ')}.` : ''} Try the nearest larger city.`
    : `Города «${raw}» нет среди наших ${CITIES.length} городов.${list.length ? ` Похожие названия: ${list.join('; ')}.` : ''} Попробуй ближайший крупный город.`);
}
const otherLine = ({ other }, en) => (other.length ? [(en ? 'Other cities with this name: ' : 'Другие города с этим названием: ') + other.map((c) => full(c, en)).join('; ') + '.'] : []);

// ===== the answers =====

const METHOD = {
  MuslimWorldLeague: ['Muslim World League', 'Всемирная исламская лига'], Egyptian: ['Egyptian General Authority', 'Египетское управление'],
  Karachi: ['University of Islamic Sciences, Karachi', 'Университет Карачи'], UmmAlQura: ['Umm al-Qura, Makkah', 'Умм аль-Кура (Мекка)'], Dubai: ['Dubai', 'Дубай'],
  Turkey: ['Diyanet, Turkey', 'Диянет (Турция)'], MoonsightingCommittee: ['Moonsighting Committee', 'Moonsighting Committee'], NorthAmerica: ['ISNA', 'ISNA'],
  Singapore: ['Singapore', 'Сингапур'], Kuwait: ['Kuwait', 'Кувейт'], Qatar: ['Qatar', 'Катар'], Tehran: ['Tehran', 'Тегеран'],
};
const how = (c, en) => {
  const m = (METHOD[c.method] ?? [c.method, c.method])[en ? 0 : 1];
  const z = c.madhab === 'hanafi' ? (en ? 'Hanafi' : 'ханафитский') : (en ? 'Shafi‘i' : 'шафиитский');
  return en ? `Method: ${m}; Asr: ${z}. A local mosque may differ by a few minutes.` : `Метод: ${m}; Аср: ${z} мазхаб. В местной мечети время может отличаться на несколько минут.`;
};
const dayName = (u, en) => new Intl.DateTimeFormat(en ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(u);

/** «2027-02-08» or nothing (today where the city is) → [y, m, d]. */
function dateOf(v, c, en) {
  const now = cityToday(c);
  if (v === undefined || v === null || v === '') return now;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
  const u = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null;
  if (!u || u.toISOString().slice(0, 10) !== m[0]) throw new Bad(en ? 'The date must look like 2027-02-08.' : 'Дата должна быть в виде 2027-02-08.');
  if (Math.abs(+m[1] - now[0]) > 2) throw new Bad(en ? 'The date must be within two years of today.' : 'Дата должна быть не дальше двух лет от сегодня.');
  return [+m[1], +m[2], +m[3]];
}

function prayerTimes(a, en) {
  const f = cityOf(a, en), { c } = f;
  const [y, mo, d] = dateOf(a.date, c, en);
  const t = cityDay(c)(y, mo, d);
  const n = en ? ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] : ['Фаджр', 'Восход', 'Зухр', 'Аср', 'Магриб', 'Иша'];
  return [
    `${en ? 'Prayer times' : 'Время намаза'}: ${full(c, en)}, ${dayName(new Date(Date.UTC(y, mo - 1, d, 12)), en)} (${c.tz})`,
    ...n.map((x, i) => `${x}: ${t[i]}`),
    ...(t.includes(NO_TIME) ? [en ? 'Beyond the polar circle the sun does not rise or does not set at this time of year, so some times cannot be calculated. The local mosque knows which times to follow.'
      : 'За полярным кругом в это время года солнце не восходит или не заходит, поэтому часть времён рассчитать нельзя. По какому времени молиться, подскажут в местной мечети.'] : []),
    how(c, en), ...otherLine(f, en),
    `${en ? 'This month' : 'На весь месяц'}: ${pre(en)}/prayer/${c.slug}`,
  ];
}

function qibla(a, en) {
  const f = cityOf(a, en), { c } = f;
  const q = qiblaOf(c.lat, c.lng);
  const km = q.km.toLocaleString('en-US').replace(/,/g, ' ');
  return [
    en ? `Qibla in ${full(c, en)}: ${q.deg}° clockwise from true north (${dirOf(q.deg, 'en')}).` : `Кибла, ${full(c, en)}: ${q.deg}° по часовой стрелке от истинного севера (${dirOf(q.deg, 'ru')}).`,
    en ? `Distance to the Kaaba: about ${km} km.` : `До Каабы около ${km} км.`,
    ...otherLine(f, en),
    `${en ? 'Compass and map' : 'Компас и карта'}: ${pre(en)}/qibla/${c.slug}`,
  ];
}

function ramadan(a, en) {
  const x = rmDatesText(en ? 'en' : 'ru');
  if (a.city === undefined || a.city === '') return [...x.rows.map(([k, v]) => `${k}: ${v}`), x.note, `${en ? 'Timetables by city' : 'Расписание по городам'}: ${pre(en)}${RM_PATH}`];
  const f = cityOf(a, en), { c } = f;
  const tb = ramadanTable(c);
  const one = a.day === undefined || a.day === null ? 0 : Number(a.day);
  if (one && !(Number.isInteger(one) && one >= 1 && one <= 30)) throw new Bad(en ? 'The day of Ramadan must be from 1 to 30.' : 'День Рамадана должен быть от 1 до 30.');
  const rows = tb.rows.filter((r) => !one || r.n === one);
  return [
    en ? `Ramadan 2027 in ${full(c, en)} (${c.tz})` : `Рамадан 2027, ${full(c, en)} (${c.tz})`,
    en ? 'Day | date | suhoor until (Fajr) | iftar (Maghrib) | length of the fast' : 'День | дата | сухур до (Фаджр) | ифтар (Магриб) | длина поста',
    ...rows.map((r) => `${r.n}${r.maybe ? '*' : ''} | ${r.ymd} | ${r.s} | ${r.i} | ${fastLen(r.len, en)}`),
    ...(rows.some((r) => r.maybe) ? [en ? '* only if the month has 30 days' : '* только если в месяце 30 дней'] : []),
    x.note, how(c, en), ...otherLine(f, en),
    `${en ? 'Page' : 'Страница'}: ${pre(en)}${RM_PATH}/${c.slug}`,
  ];
}

function adhkar(a, en) {
  if (!['morning', 'evening'].includes(a.time)) throw new Bad(en ? 'Choose time: "morning" or "evening".' : 'Выбери время: morning (утренние) или evening (вечерние).');
  const e = a.time === 'evening', i = en ? 1 : 0;
  const list = AZKAR_ROWS.filter((d) => (d.when === 'b' || d.when === (e ? 'e' : 'm')) && (a.full === true || d.short));
  const out = list.map((d, n) => [
    `${n + 1}. ${d.title[i]} (${en ? `${d.n}×` : `${d.n} раз`})`,
    e && d.arE ? d.arE : d.ar, (e && d.trE ? d.trE : d.tr)[i], (e && d.meanE ? d.meanE : d.mean)[i],
    `${en ? 'Source' : 'Источник'}: ${d.src[i]}`,
  ].join('\n'));
  return [
    en ? `${e ? 'Evening' : 'Morning'} adhkar, ${a.full === true ? 'full' : 'short'} set. ${e ? 'Time: from Asr, best before Maghrib.' : 'Time: from Fajr, best before sunrise.'}`
      : `${e ? 'Вечерние' : 'Утренние'} азкары, ${a.full === true ? 'полный' : 'короткий'} набор. ${e ? 'Время: с Асра, лучше до Магриба.' : 'Время: с Фаджра, лучше до восхода.'}`,
    ...out, `${en ? 'Page with a counter' : 'Страница со счётчиком'}: ${pre(en)}/azkar`,
  ];
}

const CUR = ['EUR', 'USD', 'RUB', 'GBP', 'KZT', 'UZS', 'TRY', 'AED', 'SAR'];
const NISAB = { gold: 85, silver: 595 };
async function zakat(a, en) {
  const cur = a.currency === undefined ? 'EUR' : String(a.currency).toUpperCase();
  if (!CUR.includes(cur)) throw new Bad((en ? 'Currencies we have: ' : 'Есть валюты: ') + CUR.join(', ') + '.');
  const w = a.wealth;
  if (w !== undefined && w !== null && !(typeof w === 'number' && Number.isFinite(w) && w >= 0)) throw new Bad(en ? 'wealth must be a number, 0 or more.' : 'wealth должно быть числом от 0.');
  const page = `${en ? 'Calculator' : 'Калькулятор'}: ${pre(en)}/zakat`;
  const m = await metalNow();
  const rate = m?.rates[cur];
  if (!rate) throw new Bad((en ? 'Today’s gold and silver prices are not available right now, try again in a few minutes. The nisab is 85 g of gold or 595 g of silver; zakat is 2.5%. ' : 'Сегодняшняя цена золота и серебра сейчас недоступна, попробуй через несколько минут. Нисаб: 85 г золота или 595 г серебра; закят 2,5%. ') + page);
  const money = (v) => `${(Math.round(v * 100) / 100).toLocaleString(en ? 'en-GB' : 'ru-RU', { maximumFractionDigits: 2 }).replace(/\u00a0/g, ' ')} ${cur}`;
  const line = (k) => {
    const n = m[k] * rate * NISAB[k];
    const name = en ? `Nisab by ${k} (${NISAB[k]} g)` : `Нисаб по ${k === 'gold' ? 'золоту' : 'серебру'} (${NISAB[k]} г)`;
    if (typeof w !== 'number') return `${name}: ${money(n)}`;
    return `${name}: ${money(n)}. ${w >= n ? (en ? `Zakat on ${money(w)}: ${money(w * 0.025)}` : `Закят с ${money(w)}: ${money(w * 0.025)}`) : (en ? `${money(w)} is below it, no zakat is due` : `${money(w)} меньше нисаба, закята нет`)}.`;
  };
  return [
    line('gold'), line('silver'),
    en ? 'Zakat is 2.5% of money, gold, silver, goods for sale and investments, minus debts due now, if held above the nisab for a lunar year. Home, car and personal things are not counted. Hanafis often use silver, most others gold; for a hard case ask a scholar.'
      : 'Закят: 2,5% с денег, золота, серебра, товара для продажи и вложений за вычетом долгов к оплате сейчас, если сумма держалась выше нисаба лунный год. Дом, машина и личные вещи не считаются. Ханафиты чаще берут серебро, большинство других золото; в сложном случае спроси знающего человека.',
    `${en ? 'Metal prices and currency rates: Bank of Russia' : 'Цены металлов и курсы валют: Банк России'}, ${m.at.slice(0, 10)}, ${METAL_SRC}. ${page}`,
  ];
}

// ===== the tools =====

const LANG = { type: 'string', enum: ['en', 'ru'], description: 'Language of the answer: English (default) or Russian.' };
const CITY_ARG = { type: 'string', description: 'City name in English or Russian, for example "Istanbul" or "Казань".' };
const COUNTRY_ARG = { type: 'string', description: 'Country, only when several cities share the name, for example "Lebanon" for Tripoli.' };
const tool = (name, title, description, properties, required, run) => ({
  run,
  def: {
    name, title, description,
    inputSchema: { type: 'object', properties: { ...properties, language: LANG }, required, additionalProperties: false },
    annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
});
const TOOLS = [
  tool('get_prayer_times', 'Prayer times by city', `Use this when someone asks when a prayer (Fajr, Dhuhr, Asr, Maghrib, Isha) is in a city, or for its timetable today or on another day. Returns the six times of one day in one of ${CITIES.length} cities, in the city's local time, with the calculation method and a link to the month's timetable.`,
    { city: CITY_ARG, country: COUNTRY_ARG, date: { type: 'string', description: 'Day as YYYY-MM-DD, within two years of today. Default: today in that city.' } }, ['city'], prayerTimes),
  tool('get_qibla_direction', 'Qibla direction by city', 'Use this when someone asks where the qibla is or which way to face for prayer in a city. Returns the direction of the Kaaba in degrees clockwise from true north, the distance in kilometres and a link to the compass.',
    { city: CITY_ARG, country: COUNTRY_ARG }, ['city'], qibla),
  tool('get_ramadan_2027_timetable', 'Ramadan 2027 dates and timetable', 'Use this when someone asks when Ramadan 2027 (1448 AH) starts or ends, when Eid al-Fitr 2027 is, or for suhoor and iftar times in a city. Returns the expected dates and, for a city, the end of suhoor, iftar and the length of the fast for each day or for one day. Covers 2027 only.',
    { city: { ...CITY_ARG, description: `${CITY_ARG.description} Leave it out for the dates only.` }, country: COUNTRY_ARG, day: { type: 'integer', minimum: 1, maximum: 30, description: 'One day of Ramadan, 1 to 30. Default: all days.' } }, [], ramadan),
  tool('get_adhkar', 'Morning and evening adhkar', 'Use this when someone asks for the morning or evening adhkar, or what to say after Fajr or Asr. Returns the remembrance words (adhkar): Arabic text, transliteration, meaning, how many times to say each and the hadith source.',
    { time: { type: 'string', enum: ['morning', 'evening'], description: 'Which adhkar.' }, full: { type: 'boolean', description: 'true for the full set, false (default) for the short one.' } }, ['time'], adhkar),
  tool('calculate_zakat', 'Zakat nisab and amount', 'Use this when someone asks how much zakat to pay on a sum, whether their savings reach the nisab, or what the nisab is today: it needs that day\'s metal prices. Returns the nisab by gold (85 g) and by silver (595 g) in a currency and, when a total is given, the zakat due on it (2.5%). The total is used for this answer only and is not stored.',
    { currency: { type: 'string', enum: CUR, description: 'Currency code. Default: EUR.' }, wealth: { type: 'number', minimum: 0, description: 'Total of money, gold, silver, goods for sale and investments minus debts due now, in that currency. Leave it out for the nisab only.' } }, [], zakat),
];
const BY = Object.fromEntries(TOOLS.map((t) => [t.def.name, t]));

/** A tool's answer. A mistake in the arguments is an answer too (isError), so the assistant can correct itself. */
export async function callTool(name, args) {
  const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  // Without a language, a city typed in Russian is answered in Russian.
  const en = a.language ? a.language !== 'ru' : !/[а-яё]/i.test(`${a.city ?? ''}`);
  try {
    const known = BY[name].def.inputSchema.properties;
    const odd = Object.keys(a).filter((k) => !Object.hasOwn(known, k));
    if (odd.length) throw new Bad((en ? 'Unknown argument: ' : 'Неизвестный параметр: ') + odd.join(', ').slice(0, 100) + (en ? '. Known: ' : '. Есть: ') + Object.keys(known).join(', ') + '.');
    return { content: [{ type: 'text', text: (await BY[name].run(a, en)).join('\n') }], isError: false };
  } catch (e) {
    if (!(e instanceof Bad)) console.error('mcp', name, e);
    const text = e instanceof Bad ? e.message : en ? 'We could not count this just now. Try again in a minute.' : 'Сейчас не получилось посчитать. Попробуй через минуту.';
    return { content: [{ type: 'text', text }], isError: true };
  }
}

// ===== the protocol =====

const err = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const isReq = (m) => m && typeof m === 'object' && !Array.isArray(m) && m.jsonrpc === '2.0' && typeof m.method === 'string';
/** A header that may be written as =?base64?…?= */
const word = (v) => { const m = /^=\?base64\?(.*)\?=$/.exec(v ?? ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v; };

/** One message → { status, body } (no body for a notification). `h` are the request's headers in lower case. */
export async function answer(m, h = {}) {
  if (!isReq(m)) return { status: 400, body: err(m?.id, -32600, 'Expected one JSON-RPC 2.0 request.') };
  if (m.id === undefined) return { status: 202 };
  const p = m.params && typeof m.params === 'object' ? m.params : {};
  const inBody = p._meta?.[`${META}protocolVersion`];
  const inHead = h['mcp-protocol-version'];
  const modern = inBody !== undefined || (inHead !== undefined && !LEGACY.includes(inHead));
  if (modern) {
    const off = inHead !== inBody ? 'MCP-Protocol-Version' : h['mcp-method'] !== m.method ? 'Mcp-Method' : m.method === 'tools/call' && word(h['mcp-name']) !== p.name ? 'Mcp-Name' : '';
    // An unknown version is named as such even when the body has none: an old client then learns what we speak.
    if (!MODERN.includes(inBody ?? inHead)) return { status: 400, body: err(m.id, -32022, 'Unsupported protocol version', { supported: [...MODERN, ...LEGACY], requested: String(inBody ?? inHead).slice(0, 40) }) };
    if (off) return { status: 400, body: err(m.id, -32020, `Header mismatch: ${off} is missing or does not match the body`) };
  }
  const ok = (result, cache) => ({ status: 200, body: { jsonrpc: '2.0', id: m.id, result: modern
    ? { resultType: 'complete', ...result, ...(cache ? { ttlMs: 3600_000, cacheScope: 'public' } : {}), _meta: { [`${META}serverInfo`]: SERVER } } : result } });
  if (m.method === 'tools/list') return ok({ tools: TOOLS.map((t) => t.def) }, true);
  if (m.method === 'tools/call') {
    if (!Object.hasOwn(BY, p.name)) return { status: modern ? 400 : 200, body: err(m.id, -32602, `Unknown tool: ${String(p.name).slice(0, 64)}`) };
    console.log('[mcp]', p.name);
    return ok(await callTool(p.name, p.arguments));
  }
  if (modern && m.method === 'server/discover') return ok({ supportedVersions: [...MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: ABOUT }, true);
  if (!modern && m.method === 'initialize') return ok({ protocolVersion: LEGACY.includes(p.protocolVersion) ? p.protocolVersion : LEGACY[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: ABOUT });
  if (!modern && m.method === 'ping') return ok({});
  return { status: modern ? 404 : 200, body: err(m.id, -32601, `Method not found: ${m.method.slice(0, 64)}`) };
}

/** living-muslim.app/mcp */
export async function mcp(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (origin) {
    if (!ORIGINS.test(origin)) return res.status(403).json(err(null, -32600, 'This origin is not allowed.'));
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json(err(null, -32600, `This address is for AI assistants (Model Context Protocol, POST). How to add it: ${SITE}/en/ai`));
  }
  let b;
  try { b = req.body; if (typeof b === 'string' || Buffer.isBuffer(b)) b = JSON.parse(String(b)); } catch { return res.status(400).json(err(null, -32700, 'The body is not valid JSON.')); }
  // Only revision 2025-03-26 has batches; the rest send one message at a time.
  if (Array.isArray(b)) {
    if (!b.length || b.length > 10) return res.status(400).json(err(null, -32600, 'A batch holds 1 to 10 messages.'));
    const all = (await Promise.all(b.map((m) => answer(m, req.headers)))).map((r) => r.body).filter(Boolean);
    return all.length ? res.status(200).json(all) : res.status(202).end();
  }
  const r = await answer(b, req.headers);
  return r.body ? res.status(r.status).json(r.body) : res.status(r.status).end();
}
