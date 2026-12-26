// «Группы» у Сафира (22.12.2026): the rules without repeats, addresses, links, prices, and the server with a fake base,
// a fake search and a fake model. node tests/unit-safir-groups.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as R from '../src/safirGroupsRules.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// ---- the list = the store ----
const store = readFileSync('src/svcStore.ts', 'utf8');
const meta = [...store.slice(store.indexOf('export const META'), store.indexOf('export const COLLECTIONS')).matchAll(/^ {2}(\w+): \{ kind: '(free|premium)'/gm)].map((m) => `${m[1]}:${m[2]}`).sort();
eq(R.PRODUCTS.map((p) => `${p.id}:${p.kind}`).sort(), meta, 'products are the services of the store');
eq(String(R.GRP_PAY_ON), /export const PAY_ON = (true|false)/.exec(store)[1], 'PAY_ON is the same');
const PR = JSON.parse(readFileSync('src/storePrices.json', 'utf8'));
ok(R.PRODUCTS.filter((p) => p.kind === 'premium').every((p) => PR[p.id]?.m || PR[p.id]?.once), 'every paid one has a price');
for (const p of R.PRODUCTS.filter((x) => x.shot)) ok(existsSync(`public/safir-screens/en/${p.id}.jpg`), `the English screen of ${p.id}`);
const vj = readFileSync('vercel.json', 'utf8');
for (const p of R.PRODUCTS.filter((x) => x.path && !x.path.startsWith('/app/'))) { const base = p.path.startsWith('/test') ? '/test/:k' : p.path; ok(vj.includes(`"source": "${base}`) || vj.includes(`"source":"${base}`), `page ${p.path}`); if (!p.lang) ok(vj.includes(`/en${base}`), `page /en${p.path}`); }

// ---- addresses, marks, links, prices ----
eq(R.parseGroup('https://m.facebook.com/groups/12345/posts/77/?x=1').url, 'https://www.facebook.com/groups/12345', 'fb post → group');
eq(R.parseGroup('@it_muslim').k, 'tg:it_muslim', '@name');
eq(R.parseGroup('https://t.me/joinchat/AAAAAEabcdefgh').url, 'https://t.me/+AAAAAEabcdefgh', 'invite');
for (const bad of ['https://t.me/foo_bot', 'https://facebook.com/groups/feed', 'https://facebook.com/somepage', 'https://evil.com/groups/x', 'https://notfacebook.com/groups/abc', '', 'javascript:alert(1)']) eq(R.parseGroup(bad), null, `not a group: ${bad}`);
const BASHIR = /^b[a-z0-9]{5,8}$/;
const l1 = R.labelOf({ plat: 'fb', name: 'Expat Muslims in Netherlands', country: 'NL' });
const l2 = R.labelOf({ plat: 'fb', name: 'Expat Muslims in Netherlands', country: 'NL' }, [l1]);
ok(l1 !== l2 && /^fb-[a-z0-9-]+$/.test(l1) && l1.length <= 60 && !BASHIR.test(l1), `label ${l1} ${l2}`);
ok(/^tg-/.test(R.labelOf({ plat: 'tg', name: '☪️☪️', country: '', k: 'tg:abc_def' })), 'label without letters');
eq(R.linkOf('prayer', 'en', 'fb-x'), 'https://living-muslim.app/en/prayer?src=fb-x', 'en link');
eq([R.linkOf('tasbih', 'ru', 'tg-x'), R.linkOf('safar', 'en', 'fb-x')], ['https://living-muslim.app/app/?go=tasbih&src=tg-x', 'https://living-muslim.app/app/?go=safar&lang=en&src=fb-x'], 'no own page: in the app');
eq(R.PRODUCTS.filter((p) => p.kind === 'free' && p.id !== 'nikah' && (p.off || !p.path)).length, 0, 'every free service is offered (Nikah only when he switches it on)');
eq(R.priceLine('english', 'ru', PR.english, false), 'Сейчас бесплатно.', 'price now');
eq(R.priceLine('english', 'ru', PR.english, true), 'Стоит 2,99 € в месяц.', 'price when on');
eq(R.priceLine('umrah', 'en', PR.umrah, false), 'It is free now.', 'once');
eq(R.priceLine('prayer', 'ru', undefined), '', 'free: no line');

// ---- the rules ----
const D = 864e5, NOW = Date.parse('2027-03-20T10:00:00Z');
const at = (d) => new Date(NOW - d * D).toISOString();
const G = (o) => ({ id: 1, status: 'in', ads: 'ok', country: 'NL', lang: 'en', fit: {}, plat: 'fb', label: 'fb-x', rank: 50, ...o });
const P = (gid, svc, d, o = {}) => ({ id: Math.random(), gid, svc, status: 'done', done_at: at(d), clicks: 0, ...o });
eq([R.groupStop(G({ country: 'RU', plat: 'fb' })), R.groupStop(G({ country: 'RU', plat: 'tg' }))], ['', 'ru'], 'Russia: Facebook yes, Telegram no');
eq([R.pairStop(G({ country: 'RU', plat: 'fb', lang: 'ru' }), 'arabic', [P(1, 'prayer', 20), P(1, 'halal', 40)], {}, NOW), R.pairStop(G({ country: 'RU', plat: 'fb', lang: 'ru' }), 'quran', [], {}, NOW)], ['paid', ''], 'Russia: only free ones');
eq([[{ country: '' }], [{ country: '', ru_ok: true }], [{ country: 'KZ' }], [{ country: '', lang: 'en' }]].map(([x]) => R.calmFor(G({ plat: 'fb', lang: 'ru', ...x }))), [true, false, false, false], 'Russian without a country in Facebook: calm, until he says it is not Russia');
eq(R.groupStop(G({ plat: 'tg', lang: 'ru', country: '' })), 'ru_ask', 'Russian without a country: asks');
eq(R.groupStop(G({ lang: 'ru', country: '', ru_ok: true })), '', 'he said yes');
eq(R.groupStop(G({ ads: 'ask' })), '', 'the yes of the admin is not needed');
eq(R.groupStop(G({ ads: 'wait' })), 'ads', 'he asked and waits for the answer');
eq(R.groupStop(G({ ads: 'no' })), 'ads_no', 'refused');
eq(R.pairStop(G(), 'arabic', [], {}, NOW), 'free', 'first post: free only');
eq(R.pairStop(G(), 'arabic', [P(1, 'prayer', 20)], {}, NOW), 'free', 'second post: free only');
eq(R.pairStop(G(), 'arabic', [P(1, 'prayer', 20), P(1, 'halal', 40)], {}, NOW), '', 'third: paid may go');
eq(R.pairStop(G(), 'prayer', [P(1, 'prayer', 89)], {}, NOW), 'again', '89 days');
eq(R.pairStop(G(), 'prayer', [P(1, 'prayer', 91)], {}, NOW), '', '91 days');
eq(R.pairStop(G(), 'prayer', [P(2, 'prayer', 1)], {}, NOW), '', 'another group does not count');
eq(R.pairStop(G(), 'english', [], {}, NOW), 'nofit', 'the English course is for Russian speakers');
eq(R.pairStop(G({ fit: { no: ['zakat'] } }), 'zakat', [], {}, NOW), 'nofit', 'not for them');
eq(R.pairStop(G(), 'halal', [], { svc: { halal: false } }, NOW), 'off', 'switched off');
eq(R.pairStop(G({ lang: 'ru' }), 'nikah', [P(1, 'prayer', 20), P(1, 'halal', 40)], {}, NOW), 'off', 'Nikah is off by default');
eq([R.inSeason('ramadan', Date.parse('2026-12-23')), R.inSeason('ramadan', Date.parse('2026-11-20'))], [true, false], 'Ramadan from Rajab');
eq([R.ramadanFrom(Date.parse('2026-12-23')), R.ramadanFrom(Date.parse('2027-02-20'))], ['2027-02-08', ''], 'when it begins');
eq(R.inSeason('ramadan', Date.parse('2027-01-10')), true, 'Ramadan in January');
eq(R.inSeason('ramadan', NOW), false, 'after Ramadan');
ok(R.nextAt(G(), [P(1, 'prayer', 5)], {}) === NOW + 9 * D, 'pause 14 days');
const rk = R.rankFor(G({ fit: { best: ['halal', 'mosques'] } }), [], {}, { now: NOW });
ok(rk[0] === 'halal' && rk.every(R.isFree), 'best first, only free');
ok(R.rankFor(G({ fit: { best: ['halal', 'mosques'] } }), [], {}, { now: NOW, busy: ['halal'] })[0] !== 'halal', 'not the same service twice a day');
eq(R.groupsDue([G(), G({ id: 2 }), G({ id: 3, country: 'RU', plat: 'tg' }), G({ id: 4 })], [P(1, 'prayer', 5), P(2, 'prayer', 30), { gid: 4, svc: 'halal', status: 'draft', day: '2027-03-20' }], {}, NOW).map((g) => g.id), [2], 'due: only the free one');
eq(R.roomToday([P(1, 'prayer', 0), { gid: 2, status: 'draft', day: '2027-03-19' }, { gid: 3, status: 'draft', day: '2027-04-01' }], {}, NOW), 1, 'at most 3 a day');
for (const s of ['Al-Huda TV', 'канал Аль-Худа', 'аль худа']) ok(R.HUDA.test(s), s);
ok(!R.HUDA.test('салям, худайбия и привычки'), 'no false alarm');

// ---- the server ----
process.env.TREG_TOKEN = 'x'; process.env.PUSH_SECRET = '';
const base = { cfg: {}, st: {}, groups: [], off: [], posts: [] };
let results = {}, asked = [], page = '', model = null, saved = [], id = 100, fb = () => ({}), posted = [];
globalThis.fetch = async (url, o = {}) => {
  const J = (x) => new Response(JSON.stringify(x)); url = String(url);
  if (url.includes('/rpc/')) {
    const fn = url.split('/rpc/')[1], b = JSON.parse(o.body || '{}');
    if (fn === 'lm_safir_grp_data') return J(base);
    if (fn === 'lm_safir_grp_srv') {
      const p = b.p; saved.push(p); const gids = [], pids = [];
      for (const g of p.groups || []) { if (g.status === 'off') base.off.push(g.k); else { const x = { id: ++id, letter: '', people_at: null, ru_ok: null, ...g }; base.groups.push(x); gids.push(x.id); } }
      for (const g of p.gupd || []) Object.assign(base.groups.find((x) => x.id === g.id), g);
      for (const q of p.posts || []) { base.posts = base.posts.filter((x) => !(x.gid === q.gid && x.status === 'draft')); const x = { id: ++id, status: 'draft', clicks: 0, day: R.dayKey(Date.now()), ...q }; base.posts.push(x); pids.push(x.id); }
      for (const q of p.pupd || []) Object.assign(base.posts.find((x) => x.id === q.id), q);
      if (p.st) Object.assign(base.st, p.st);
      return J({ groups: gids, posts: pids });
    }
    return J(null);
  }
  if (url.includes('treg.web.search')) { const q = JSON.parse(o.body).q; asked.push(q); return J({ status: 200, body: { output: { results: results[q] || [] } } }); }
  if (url.includes('v1-facebook-group-posts')) { posted.push(url); return J({ success: true, posts: [{ text: 'Assalamu alaikum, where is a mosque?' }] }); }
  if (url.includes('v1-facebook-group?')) { const u = new URL(url).searchParams.get('url'); const f = fb(u); return f ? J({ status: 200, body: { success: true, name: 'Expat Muslims', description: 'd', privacy: { label: 'Public' }, member_count: 3200, activity: { posts_last_day: 3, posts_last_month: 60 }, rules: [], ...f } }) : new Response('{}', { status: 500 }); }
  if (url.startsWith('https://t.me/')) return new Response(typeof page === 'function' ? page(url) : page);
  throw new Error(`network: ${url}`);
};
const calls = [];
const client = { messages: { create: async (p) => { calls.push(p); const name = p.tools[0].name; return { usage: { input_tokens: 100, output_tokens: 50 }, content: [{ type: 'tool_use', name, input: model(name, p) }] }; } } };
const S = await import('../api/_safir_groups.js');
const TG = (name, extra, desc = '') => `<div class="tgme_page_title" dir="auto">\n  <span dir="auto">${name}</span>\n</div>\n<div class="tgme_page_extra">${extra}</div>\n<div class="tgme_page_description" dir="auto">${desc}</div>`;
eq(S.parseTg(TG('IT-Muslim', '1 847 members, 418 online', 'Сообщество<br>правила &amp; работа')), { kind: 'group', name: 'IT-Muslim', people: 1847, desc: 'Сообщество\nправила & работа' }, 'the page of Telegram');
eq(S.parseTg(TG('Канал', '12 400 subscribers')).kind, 'channel', 'a channel');
const qs = S.queries();
ok(qs.length > 40 && new Set(qs.map((q) => q[0])).size === qs.length, 'queries do not repeat');
ok(!qs.some(([q]) => /Russia|России|Москв/.test(q)), 'Russia is not searched until he adds it');
{ const l = S.queries(['RU'], false); ok(l.length === R.RU_WORDS.length && l.every(([q, c]) => q.startsWith('site:facebook.com/groups ') && c === 'RU'), 'Russia: only Facebook'); }

results = { [qs[0][0]]: [{ title: 'Expat Muslims in Netherlands | Facebook', url: 'https://www.facebook.com/groups/expatmuslims/posts/9', snippet: '3.2K members' }, { title: 'x', url: 'https://www.facebook.com/groups/badgroup', snippet: 'war' }],
  [qs[6][0]]: [{ title: 'chat', url: 'https://t.me/muslim_nl', snippet: 's' }, { title: 'ch', url: 'https://t.me/some_channel', snippet: 's' }, { title: 'kzn', url: 'https://t.me/kazan_muslim', snippet: 's' }] };
page = (u) => (u.includes('channel') ? TG('Ch', '100 subscribers') : u.includes('kazan') ? TG('Казань', '500 members') : TG('Мусульмане Нидерландов', '900 members', 'реклама запрещена'));
model = (name, p) => ({ groups: [...p.messages[0].content.matchAll(/^(\d+)\. \[.*?\] (\S+)/gm)].map(([, i, u]) => ({ id: +i, keep: !u.includes('bad'), name: u.includes('expat') ? 'Expat Muslims in Netherlands' : 'x', country: u.includes('kazan') ? 'RU' : 'NL', lang: u.includes('t.me') ? 'ru' : 'en', about: 'о', ads: u.includes('muslim_nl') ? 'no' : 'unknown', ads_why: 'реклама запрещена', best: ['halal', 'prayer'], no: ['new'], rank: 70 })) });
let r = await S.grpFind('s', client);
eq([r.n, r.ru, asked.length], [2, 1, 8], 'found: two and one of Russia, 8 queries');
const nl = base.groups.find((g) => g.k === 'fb:expatmuslims');
eq([nl.people, nl.ads, nl.status, nl.country], [3200, 'ask', 'in', 'NL'], 'fb group: at once in the list');
eq([base.groups.find((g) => g.k === 'tg:muslim_nl').ads, base.groups.find((g) => g.k === 'tg:muslim_nl').people], ['ask', 900], '«без рекламы» in the rules closes nothing: he decides');
ok(base.off.includes('fb:badgroup') && base.off.includes('tg:some_channel'), 'refused ones are remembered');
ok(!calls[0].messages[0].content.includes('some_channel'), 'channels are not sent to the model');
const before = base.groups.length; base.st.q = 0; await S.grpFind('s', client); eq(base.groups.length, before, 'the second search adds nothing twice');

// ---- learning (23.12.2026) ----
{
  const was = { ...base }, wasModel = model;
  const f = S.fbFacts({ name: 'UMRAH &amp; HAJJ  HOTEL', description: null, privacy: { label: 'Private' }, member_count: 5, activity: { posts_last_month: 1 }, rules: [{ title: 'No spam', description: 'x' }] });
  eq([f.name, f.desc, f.open, f.month, f.rules], ['UMRAH & HAJJ  HOTEL', '', false, 1, ['No spam: x']], 'the facts of a Facebook group');
  eq(S.fbFacts({ success: false }), null, 'not read');
  eq(S.fbFacts({ name: 'Muslims in Canada &#x1f1e8;&#x1F1E6; &#x9b9;&#39;' }).name, 'Muslims in Canada 🇨🇦 হ\'', 'letters written as codes');
  const R1 = (o) => { Object.assign(base, { cfg: {}, groups: [], off: [], posts: [], st: { q: 0 }, ...o }); posted = []; calls.length = 0; asked.length = 0; };
  const url = (x) => `https://www.facebook.com/groups/${x}`;
  results = { [qs[0][0]]: ['hotelads', 'deadone', 'closedoor', 'goodone'].map((x) => ({ title: 'DIY Umrah UK', url: url(x), snippet: 'x' })) };
  fb = (u) => (u.includes('closedoor') ? null : u.includes('deadone') ? { activity: { posts_last_month: 1 } } : u.includes('hotel') ? { name: 'HOTEL BOOKING', rules: [{ title: 'r', description: 'Links are blocked' }] } : { name: 'Real Name' });
  model = (n, p) => ({ groups: [...p.messages[0].content.matchAll(/^(\d+)\. \[.*?\] (\S+)/gm)].map(([, i, u]) => ({ id: +i, keep: !u.includes('hotel'), why: u.includes('hotel') ? 'одна реклама отелей' : '', name: 'DIY Umrah UK', country: 'GB', lang: 'en', speak: 'английский', care: '', about: 'о', ads: 'unknown', best: [], no: [], rank: 5 })) });
  R1(); base.st.rules = [{ id: 'a', good: 0, t: 'Не брать турфирмы', q: [] }]; base.st.ex = [{ k: 'fb:z', name: 'Crawley', good: 1, about: 'город', why: 'живые' }];
  await S.grpFind('s', client);
  eq(base.groups.map((g) => g.name), ['Real Name'], 'the real name of the group, not the line of the search');
  eq([...base.off].sort(), ['fb:deadone', 'fb:hotelads'], 'dead and refused are remembered, a group that did not open is tried again');
  const sent = calls[0].messages[0].content;
  ok(!sent.includes('deadone') && !sent.includes('closedoor') && sent.includes('Links are blocked') && sent.includes('where is a mosque'), 'the model reads rules and posts, only of living groups');
  ok(!posted.some((u) => u.includes('deadone')), 'no money for the posts of a dead group');
  ok(calls[0].system.includes('Не брать турфирмы') && calls[0].system.includes('Crawley'), 'his rules and examples are read before the search');
  eq(Object.keys(base.st.chk), ['fb:goodone'], 'the check is kept for groups of the list only');
  // all closed: an error, the same queries next time
  R1(); fb = () => null; await S.grpFind('s', client); eq([base.st.q, base.st.find_err], [0, 'группы не открылись'], 'nothing opened: the turn stays');
  // ⭐
  fb = () => ({}); results = {}; R1({ st: { q: 0, top: ['GB', 'RU', 'FR'] } });
  eq(S.topOf(base.st, {}), ['GB'], '⭐ only of the countries that are searched');
  await S.grpFind('s', client); const gb = new Set(S.queries(['GB'], false).map((q) => q[0]));
  eq([asked.length, asked.filter((q) => gb.has(q)).length, base.st.pq], [12, 8, 8], '⭐: eight of twelve queries'); const one = [...asked]; asked.length = 0;
  await S.grpFind('s', client); ok(!asked.some((q) => one.includes(q)), 'the next search goes on');
  R1({ cfg: { cc: ['GB'] }, st: { top: ['GB'] } }); await S.grpFind('s', client); eq(asked.length, 12, 'only ⭐ countries: all places are theirs');
  // Kazakhstan, Kyrgyzstan, Uzbekistan: found by their own words, their language fits only there, the post is in Russian
  const loc = S.queries(['KZ', 'KG', 'UZ'], false).slice(0, 12).map((q) => q[0]);
  ok(loc.every((q) => /^site:facebook\.com\/groups /.test(q) && /[әғқңөұүһіўҳ]|ислам|ислом|намаз|хадис|муслим|мусулман|баян/i.test(q)), 'the first queries are in the languages of the people', loc);
  { const m0 = model; R1({ cfg: { cc: ['KG'] }, st: { top: ['KG'] } }); results = { [S.queries(['KG'], false)[0][0]]: ['kyrgyz', 'kazakhabroad', 'urdu'].map((x) => ({ title: x, url: url(x), snippet: 'x' })) };
    fb = () => ({ name: 'Аманат инсандарым!' });
    model = (n, p) => ({ groups: [...p.messages[0].content.matchAll(/^(\d+)\. \[.*?\] (\S+)/gm)].map(([, i, u]) => ({ id: +i, keep: true, why: '', name: 'x', country: u.includes('abroad') ? 'NL' : 'KG', lang: u.includes('urdu') ? 'other' : 'local', speak: 'киргизский', care: '', about: 'о', best: [], no: [], rank: 5 })) });
    await S.grpFind('s', client);
    eq(base.groups.map((g) => [g.k, g.country, g.lang, base.st.chk[g.k].bad, base.st.chk[g.k].speak]), [['fb:kyrgyz', 'KG', 'ru', '', 'киргизский, пост на русском']], 'a Kyrgyz group of Kyrgyzstan is taken'); eq(base.off.length, 2, 'the other two are not');
    model = m0; results = {}; fb = () => ({}); }
  R1(); await S.grpTop('s', { cc: 'DE', on: true }); await S.grpTop('s', { cc: 'RU', on: true }); eq(base.st.top, ['DE', 'RU'], 'Russia too'); await S.grpTop('s', { cc: 'RU', on: false }); await S.grpTop('s', { cc: 'DE', on: false }); eq(base.st.top, [], '⭐ away');
  // the vote
  const G = { id: 5, plat: 'fb', k: 'fb:v', name: 'Hotel', url: url('v'), status: 'in', ads: 'ask', country: 'GB', lang: 'en', fit: {}, label: 'x', about: 'отели' };
  R1({ groups: [{ ...G }], st: { chk: { 'fb:v': { bad: 'реклама', topic: 'отели' } } } });
  model = (n) => (n === 'save_rule' ? { good: true, rule: 'Не брать турфирмы', queries: ['site:facebook.com/groups Muslims Leeds', 'evil', 'site:t.me мусульмане Москва чат'] } : {});
  let v = await S.grpVote('s', client, { gid: 5, good: false, tags: ['Одна реклама'], text: 'пакистанцы продают отели' });
  eq([v.rule.good, v.rule.t, v.rule.q, base.st.rules.length, base.st.ex[0].good], [0, 'Не брать турфирмы', [], 1, 0], 'no: a rule and an example, the button decides, not the model');
  ok(calls[0].messages[0].content.includes('Одна реклама. пакистанцы продают отели'), 'his words reach the model');
  calls.length = 0; v = await S.grpVote('s', client, { gid: 5, good: true }); eq([v.rule, calls.length, base.st.ex.length, base.st.chk['fb:v'].bad], [null, 0, 1, ''], 'yes without words: only the example, the last opinion counts');
  v = await S.grpVote('s', client, { gid: 5, good: true, text: 'город' }); eq(v.rule.q, ['site:facebook.com/groups Muslims Leeds'], 'yes: more such queries, never of Russia');
  asked.length = 0; await S.grpFind('s', client); ok(asked.includes('site:facebook.com/groups Muslims Leeds') && asked.length === 8, 'the next search asks it');
  // the list of rules
  const id0 = base.st.rules[0].id; await S.grpRule('s', client, { id: id0, text: 'Мои слова' }); eq([base.st.rules[0].t, base.st.rules[0].id], ['Мои слова', id0], 'his words, word for word');
  await S.grpRule('s', client, { id: id0 }); eq(base.st.rules.some((x) => x.id === id0), false, 'a rule away'); eq((await S.grpRule('s', client, {})).error, 'ask', 'an empty rule');
  // the list again: a reason, nothing is removed; his yes is stronger
  R1({ groups: [{ ...G }, { ...G, id: 6, k: 'fb:w', url: url('w'), country: 'DE' }, { ...G, id: 7, k: 'tg:ru', plat: 'tg', country: 'RU' }], st: { ex: [{ k: 'fb:w', name: 'w', good: 1 }] } });
  model = (n, p) => ({ groups: [...p.messages[0].content.matchAll(/^(\d+)\. /gm)].map(([, i]) => ({ id: +i, keep: false, why: 'урду', name: 'x', country: 'GB', lang: 'other', speak: 'урду', care: '', about: 'о', ads: 'unknown', best: [], no: [], rank: 1 })) });
  r = await S.grpCheck('s', client); eq([r.n, r.bad, base.groups.length, base.st.chk['fb:v'].bad, base.st.chk['fb:w'].bad], [2, 1, 3, 'урду', ''], 'checked again, he decides himself');
  model = (n, p) => (n === 'save_groups' ? { groups: [{ id: 1, keep: true, why: '', name: 'x', country: 'CA', city: '', lang: 'ru', speak: 'русский', care: 'самореклама запрещена', about: 'о', ads: 'no', ads_why: 'x', best: [], no: [], rank: 1 }] } : { text: 'Living Muslim', ru: '', why: '' });
  r = await S.grpCheck('s', client, { gid: 6 }); eq(r.fix, [{ id: 6, patch: { country: 'CA', city: '', lang: 'ru' } }], 'a wrong country and language are told'); eq(base.st.chk['fb:w'].care, 'самореклама запрещена', 'the rule is only shown, a checked group stays open');
  await S.grpMorning('s', client, {}); ok(!base.posts.some((p) => p.gid === 5), 'no post by itself for a group that does not fit');
  // twice a day
  R1({ st: { find_at: 'x', find_day: '2027-03-20', post_day: '2027-03-20' } });
  ok(/^grp found/.test(await S.grpCron('s', client, {}, { day: '2027-03-20', hh: 14, mm: 5 })) && base.st.find_day2 === '2027-03-20', 'the second search after 14:00'); eq(await S.grpCron('s', client, {}, { day: '2027-03-20', hh: 15, mm: 5 }), '', 'and only once');
  Object.assign(base, { cfg: {}, st: {}, groups: [], off: [], posts: [] }, was); base.groups = was.groups; base.off = was.off; model = wasModel; fb = () => ({}); r = null; asked.length = 0;
}

// 40 places a night: every query gets its share, the last ones (Telegram) too
{
  const was = { ...base }; Object.assign(base, { groups: [], off: [], st: { q: 0 } });
  results = Object.fromEntries(qs.slice(0, 8).map(([q], i) => [q, Array.from({ length: 10 }, (_, j) => ({ title: 't', snippet: 's', url: i < 6 ? `https://www.facebook.com/groups/many${i}x${j}` : `https://t.me/many_${i}_${j}` }))]));
  await S.grpFind('s', client);
  ok(base.groups.length === 40 && base.groups.filter((g) => g.plat === 'tg').length === 10, 'Telegram is not cut off by many Facebook results');
  Object.assign(base, was);
}

// no post before the yes; then the post with the link and the mark
model = (name) => (name === 'save_letter' ? { text: 'Assalamu alaikum! https://living-muslim.app/x', ru: 'Ассаляму алейкум!' } : { text: 'Salam! I build Living Muslim.\n\n👉 living-muslim.app/prayer?src=zzz\n\nWhich city?', ru: 'Салям!', why: 'Приезжие.' });
nl.status = 'no'; eq((await S.grpWrite('s', client, {}, { gid: nl.id })).error, 'stop', 'a hidden group gets no post');
nl.status = 'in'; nl.ads = 'wait';
ok(/ждёшь ответ/.test((await S.grpWrite('s', client, {}, { gid: nl.id })).text), 'he asked the admin: no post before the answer');
await S.grpLetter('s', client, {}, nl.id); eq(nl.letter, 'Assalamu alaikum!', 'the letter has no link');
nl.ads = 'ask';
r = await S.grpWrite('s', client, {}, { gid: nl.id });
let post = base.posts[0];
eq([r.ok, post.svc, post.link], [true, 'halal', `https://living-muslim.app/en/halal?src=${nl.label}`], 'the best service, the English page');
ok(post.text.endsWith(`👉 living-muslim.app/en/halal?src=${nl.label}`) && (post.text.match(/living-muslim\.app/g) || []).length === 1 && !post.text.includes('zzz'), 'one link, ours');
ok(post.shot.endsWith('/safir-screens/en/halal.jpg'), 'the English screen');
ok((await S.grpWrite('s', client, {}, { gid: nl.id, svc: 'arabic' })).ok, 'a paid one he chose himself: at once'); await S.grpWrite('s', client, {}, { gid: nl.id }); post = base.posts.find((x) => x.status === 'draft');
eq(post.svc, 'halal', 'Сафир himself starts with a free one');
Object.assign(post, { status: 'done', done_at: new Date(Date.now() - 864e5).toISOString() });
ok(/уже был/.test((await S.grpWrite('s', client, {}, { gid: nl.id, svc: 'halal' })).text), 'no repeat');
r = await S.grpWrite('s', client, {}, { gid: nl.id, svc: 'prayer' });
eq(r.day, R.dayKey(Date.now() + 13 * 864e5), 'in the pause: the post waits for its day');
// paid from the third post, with the price
base.posts = [{ id: 1, gid: nl.id, svc: 'halal', status: 'done', done_at: new Date(Date.now() - 40 * D).toISOString(), clicks: 3, text: 'a' }, { id: 2, gid: nl.id, svc: 'prayer', status: 'done', done_at: new Date(Date.now() - 20 * D).toISOString(), clicks: 9, text: 'b' }];
await S.grpWrite('s', client, {}, { gid: nl.id, svc: 'arabic' }); post = base.posts.find((x) => x.status === 'draft');
ok(post.text.includes('It is free now.') && !post.text.includes('€'), 'it is said to be free, without a price');
// a free one that Сафир finds unfit may still be chosen by him, a paid one not
{ model = () => ({ text: 'Салям, Living Muslim', ru: '', why: 'w' }); base.groups.push({ id: 78, plat: 'fb', k: 'fb:q', name: 'q', url: 'u', status: 'in', ads: 'ok', country: 'NL', lang: 'en', fit: { no: ['tasbih', 'arabic'] }, label: 'fb-q' });
  ok((await S.grpWrite('s', client, {}, { gid: 78, svc: 'tasbih' })).ok && (await S.grpWrite('s', client, {}, { gid: 78, svc: 'arabic' })).error === 'stop', 'his own choice of a free one');
  ok(!R.rankFor(base.groups.at(-1), [], {}).includes('tasbih'), 'Сафир himself does not choose it');
  base.groups = base.groups.filter((g) => g.id !== 78); base.posts = base.posts.filter((p) => p.gid !== 78); }
// Russia: Facebook, free, calm
{ let k = 0; model = () => ({ text: k++ ? 'Салям. Я сделал Living Muslim, там видно время намаза.' : 'Салям. Попробуйте Living Muslim!', ru: '', why: 'w' });
  const f = { id: 77, plat: 'fb', k: 'fb:rus', name: 'Ислам', url: 'u', status: 'in', ads: 'ask', country: 'RU', lang: 'ru', fit: {}, label: 'fb-rus' }; base.groups.push(f); calls.length = 0;
  ok(/бесплатных/.test((await S.grpWrite('s', client, {}, { gid: 77, svc: 'arabic' })).text), 'Russia: a paid one is refused');
  await S.grpWrite('s', client, {}, { gid: 77, svc: 'prayer' }); const x = base.posts.find((p) => p.gid === 77);
  ok(k === 2 && !S.CALLS.test(x.text) && !x.text.includes('👉') && x.text.includes('?src=fb-rus') && /only INFORMS/.test(calls[0].messages[0].content), 'Russia: a call is written again, the link stays without a pointing hand');
  ok(!S.CALLS.test('Можно сохранить город, я открыл страницу, выбирается вручную') && S.CALLS.test('Заходите к нам'), 'only calls are caught');
  model = () => ({ text: 'Скачайте', ru: '', why: '' }); await assert.rejects(() => S.grpFix('s', client, {}, { pid: x.id, ask: 'короче' })); n++;
  base.groups = base.groups.filter((g) => g.id !== 77); base.posts = base.posts.filter((p) => p.gid !== 77); }
const ru = base.groups.find((g) => g.country === 'RU'); Object.assign(ru, { status: 'in', ads: 'ok' });
ok(/России/.test((await S.grpWrite('s', client, {}, { gid: ru.id })).text) && (await S.grpLetter('s', client, {}, ru.id)).error === 'stop', 'Russia: no post, no letter');
// Al-Huda TV: written again, then refused
let t = 0; model = () => ({ text: t++ ? 'Салям, Living Muslim' : 'Я веду Al-Huda TV', ru: '', why: 'w' });
base.posts = []; const kz = { id: 7, plat: 'tg', k: 'tg:kz', name: 'KZ', url: 'u', status: 'in', ads: 'ok', country: 'KZ', lang: 'ru', fit: {}, label: 'tg-kz' }; base.groups.push(kz);
await S.grpWrite('s', client, {}, { gid: 7 }); ok(t === 2 && !R.HUDA.test(base.posts[0].text), 'Al-Huda is written again');
model = () => ({ text: 'Аль-Худа', ru: '', why: '' }); await assert.rejects(() => S.grpWrite('s', client, {}, { gid: 7, svc: 'zakat' })); n++;
// the fix keeps the link and the price
model = () => ({ text: 'Короче. Living Muslim', ru: '', why: '' }); await S.grpFix('s', client, {}, { pid: base.posts[0].id, ask: 'короче' });
ok(base.posts[0].text.startsWith('Короче') && base.posts[0].text.includes('?src=tg-kz'), 'fixed, the link stays');
// the ready posts: written once, the same words with the link of every group
{ const keep = { groups: base.groups, posts: base.posts, st: base.st }; const G = (id, country, lang, plat = 'fb') => ({ id, plat, k: `${plat}:t${id}`, name: `T${id}`, url: 'u', status: 'in', ads: 'ok', country, lang, fit: {}, label: `${plat}-t${id}` });
  Object.assign(base, { posts: [], st: {}, groups: [G(1, 'NL', 'en'), G(2, 'GB', 'en'), G(3, 'KZ', 'ru'), G(4, 'RU', 'ru'), G(5, '', 'ru')] });
  let k = 0; model = () => ({ text: `Салям ${++k}. Living Muslim, время намаза.\n\nВопрос?`, ru: 'перевод', why: '' });
  const P = (g) => base.posts.find((x) => x.gid === g && x.status === 'draft');
  for (const g of [1, 2, 3, 4, 5]) await S.grpWrite('s', client, {}, { gid: g, svc: 'quran' });
  eq([k, Object.keys(base.st).sort()], [3, ['tpl:quran:calm', 'tpl:quran:en', 'tpl:quran:ru']], 'five groups, three texts');
  ok(P(1).text.replace('fb-t1', 'fb-t2') === P(2).text && P(2).text.endsWith('/en/quran?src=fb-t2') && P(2).ru === 'перевод' && P(2).cost === 0, 'the same words, the own link, for nothing');
  ok(P(4).text.split('\n')[0] === P(5).text.split('\n')[0] && !P(4).text.includes('👉') && P(3).text.includes('👉'), 'Russia has its own calm text');
  const sys = calls.at(-1).system; ok(!/THIS group|its own text/.test(sys) && /name no country/.test(sys), 'the text is written for all groups');
  // his own words: the ready text, and the posts that nobody touched
  P(2).text = `Мои слова\n\n👉 living-muslim.app/en/quran?src=fb-t2`;
  await S.grpTpl('s', client, {}, { svc: 'quran', v: 'en', text: 'New words\n\n👉 living-muslim.app/en/quran?src=groups' });
  eq([k, base.st['tpl:quran:en'].t, P(1).text, P(2).text.slice(0, 9)], [3, 'New words', 'New words\n\n👉 living-muslim.app/en/quran?src=fb-t1', 'Мои слова'], 'by hand: no model, no link inside, a post he changed stays');
  await S.grpTpl('s', client, {}, { pid: P(2).id }); eq(base.st['tpl:quran:en'].t, 'Мои слова', 'the words of a post for all groups');
  await S.grpFix('s', client, {}, { svc: 'quran', v: 'en', ask: 'короче' }); eq([k, base.st['tpl:quran:en'].t.slice(0, 7)], [4, 'Салям 4'], 'changed by a word');
  await S.grpTpl('s', client, {}, { svc: 'quran', v: 'en' }); eq(k, 4, 'written already: not again'); await S.grpTpl('s', client, {}, { svc: 'quran', v: 'en', again: true }); eq(k, 5, 'anew when he asks');
  ok(calls.at(-1).messages[0].content.includes('another beginning'), 'anew is another text');
  eq((await S.grpTpl('s', client, {}, { svc: 'arabic', v: 'calm' })).error, 'state', 'no paid one for Russia'); eq((await S.grpTpl('s', client, {}, { svc: 'english', v: 'en' })).error, 'state', 'no English lessons in English');
  // a post he already published is the base
  base.posts = [{ id: 900, gid: 3, svc: 'azkar', status: 'done', done_at: new Date().toISOString(), text: 'Старый пост об азкарах\n\n👉 living-muslim.app/azkar?src=fb-t3' }];
  await S.grpTpl('s', client, {}, { svc: 'azkar', v: 'ru' }); ok(/Старый пост об азкарах$/m.test(calls.at(-1).messages[0].content) && !calls.at(-1).messages[0].content.includes('fb-t3'), 'his old post is the base, without the link');
  ok((await S.grpTpl('s', client, {}, { svc: 'arabic', v: 'ru', text: 'Арабский\n\nСейчас бесплатно.' })).ok && base.st['tpl:arabic:ru'].t === 'Арабский', 'the line about the price is not kept twice');
  // the text for Ramadan is another one when it comes
  ok(R.tplKey('ramadan', 'ru', Date.parse('2027-01-10')) !== R.tplKey('ramadan', 'ru', Date.parse('2027-02-20')), 'before and in Ramadan');
  Object.assign(base, keep); for (const x of Object.keys(base.st)) if (x.startsWith('tpl:')) delete base.st[x]; }
// the morning: at most 3, different services
base.posts = []; base.groups = Array.from({ length: 6 }, (_, i) => ({ id: 10 + i, plat: 'fb', k: `fb:${i}`, name: `G${i}`, url: 'u', status: 'in', ads: i === 5 ? 'ask' : 'ok', country: 'DE', lang: 'en', fit: { best: ['halal', 'prayer', 'quran'] }, label: `fb-g${i}`, letter: '', rank: i }));
model = (name) => ({ text: `hello Living Muslim ${name}`, ru: 'р', why: 'w' });
await S.grpMorning('s', client, {});
eq([base.posts.length, new Set(base.posts.map((p) => p.svc)).size, base.posts.some((p) => p.gid === 15), base.groups[5].letter], [3, 3, true, ''], '3 posts, 3 services, also without the admin, no letter by itself');
await S.grpMorning('s', client, {}); eq(base.posts.length, 3, 'not more on the same day');
// the cron: once a day
base.st = { find_at: 'x', find_day: '2027-03-20', post_day: '' }; saved = [];
eq(await S.grpCron('s', client, {}, { day: '2027-03-20', hh: 5, mm: 15 }), '', 'searched already');
eq(await S.grpCron('s', client, {}, { day: '2027-03-20', hh: 3, mm: 15 }), '', 'not at 3 at night');
ok(/^grp posts/.test(await S.grpCron('s', client, {}, { day: '2027-03-20', hh: 7, mm: 6 })) && base.st.post_day === '2027-03-20', 'the morning runs and is marked');
ok(/не ссылка/.test((await S.grpAdd('s', client, 'hello')).text), 'a wrong link is explained');
// the money of the day is over: an answer in words, not a crash (26.12.2026 the screen said «Нет связи»)
{ const F = globalThis.fetch; globalThis.fetch = async (url, o) => (String(url).endsWith('/lm_is_admin') ? new Response('true') : F(url, o));
  const { safirOwner } = await import('../api/_safir.js');
  const ask = async (err) => { let r = {}; model = () => { throw err; };
    await safirOwner({ status: (c) => ({ json: (j) => { r = { c, j }; } }) }, { act: 'grp_tpl', svc: 'focus', v: 'en', again: true }, 't', client, 's', ''); return r; };
  const day = await ask(Object.assign(new Error('budget: мой бюджет на сегодня кончился.'), { budget: 'safir' })), month = await ask(Object.assign(new Error('budget: месячный бюджет исчерпан.'), { budget: 'safir' }));
  ok(day.c === 402 && /на сегодня кончился/.test(day.j.text) && /Месячный/.test(month.j.text), 'the budget is explained');
  ok((await ask(new Error('boom'))).c === 502, 'another failure is an answer too'); globalThis.fetch = F; }
console.log(`unit-safir-groups: ${n}/${n}`);
process.exit(0);
