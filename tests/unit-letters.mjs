// Letters (api/_letters.js): who gets what and when, the text, «Отписаться». Brevo and the database are stubs of fetch.
// node tests/unit-letters.mjs
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
process.env.BREVO_SENDER = 'hello@living-muslim.app'; process.env.BREVO_API_KEY = 'K';
const L = await import('../api/_letters.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const TOK = 'a'.repeat(32);
const base = { email: 'x@y.z', tok: TOK, remind: true, news: false, back: true, friday: true, other: false, lang: 'ru', tz: 'Europe/Moscow', name: 'Тимур Иванов', she: false, seen: '2026-12-28', sent: [] };
const at = (s) => Date.parse(s);
const FRI = '2027-01-01';
let later = true, unread = 404, invited = TOK, list = [], fridays = {}, mails = [], claims = new Set(), clicks = [], admin = true;
const res = (j, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(j), json: async () => j });
globalThis.fetch = async (u, o) => {
  u = String(u); const b = JSON.parse(o?.body || '{}');
  if (u.includes('brevo')) { mails.push(b); return res({}, b.scheduledAt && !later ? 400 : 201); }
  if (u.includes('/auth/v1/user') && o?.headers?.Authorization === 'Bearer NEW') return res({ id: 'n1', email: 'new@x.y', created_at: new Date().toISOString(), user_metadata: { name: 'Тимур Иванов' } });
  if (u.includes('/auth/v1/user')) return res({ email: 'owner@x.y', user_metadata: { name: 'Ильгиз' } });
  const fn = u.split('/rpc/')[1];
  if (fn === 'lm_mail_list') return list === 'none' ? res(null, 404) : res(list);
  if (fn === 'lm_mail_claim') { const k = b.p_email + b.p_key; if (claims.has(k)) return res(false); claims.add(k); return res(true); }
  if (fn === 'lm_mail_friday') { const isNew = b.p_d && !fridays[b.p_day]; if (isNew) fridays[b.p_day] = { d: b.p_d, st: 'wait' }; return res(fridays[b.p_day] ? { ...fridays[b.p_day], day: b.p_day, new: isNew } : null); }
  if (fn === 'lm_mail_click') { clicks.push(b); return res(b.p_tok === TOK ? { remind: false } : null); }
  if (fn === 'lm_mail_circles') return unread === 404 ? res(null, 404) : res(unread);
  if (fn === 'lm_mail_yes') { clicks.push(b); return res(b.p_tok === TOK ? { remind: true } : null); }
  if (fn === 'lm_mail_invite') return invited === 404 ? res(null, 404) : res(invited);
  if (fn === 'lm_is_admin') return res(admin);
  return res(null);
};

await ok('day 2 and day 7, 11:00-20:00 on the person\'s clock, then silence', () => {
  assert.deepEqual(L.dueOf(base, at('2026-12-30T09:00:00Z'), {}), ['back2', 'back2:2026-12-28']);
  assert.equal(L.dueOf(base, at('2026-12-30T07:30:00Z'), {}), null, '10:30 in Moscow'); assert.equal(L.dueOf(base, at('2026-12-30T17:30:00Z'), {}), null, '20:30');
  assert.deepEqual(L.dueOf(base, at('2027-01-04T09:00:00Z'), {}), ['back7', 'back7:2026-12-28']);
  for (const d of ['2026-12-29', '2026-12-31', '2027-01-03', '2027-01-05', '2027-01-20']) assert.equal(L.dueOf(base, at(`${d}T09:00:00Z`), {}), null, d);
  assert.equal(L.dueOf({ ...base, sent: ['back2:2026-12-28'] }, at('2026-12-30T09:00:00Z'), {}), null, 'once');
});
await ok('no letter of return: monthly consent only, phone or Telegram reach the person, switched off, never opened', () => {
  for (const p of [{ remind: false, news: true }, { other: true }, { back: false }, { seen: null }]) assert.equal(L.dueOf({ ...base, ...p }, at('2026-12-30T09:00:00Z'), {}), null, JSON.stringify(p));
});
await ok('Friday: only an approved letter, from 9:00 local; monthly people only on the first Friday', () => {
  const d = L.fridayDraft(FRI), t = at('2027-01-01T06:30:00Z');
  assert.equal(L.dueOf(base, t, {}), null, 'not approved'); assert.deepEqual(L.dueOf(base, t, { [FRI]: d }), ['friday', `fri:${FRI}`]);
  assert.equal(L.dueOf(base, at('2027-01-01T05:30:00Z'), { [FRI]: d }), null, '8:30');
  const m = { ...base, remind: false, news: true }; assert.ok(L.dueOf(m, t, { [FRI]: d })); assert.equal(L.dueOf(m, at('2027-01-08T06:30:00Z'), { '2027-01-08': d }), null);
  assert.equal(L.dueOf({ ...base, friday: false }, t, { [FRI]: d }), null, '«Польза в пятницу» is off');
  assert.equal(L.dueOf({ ...base, seen: '2026-12-30', sent: [`fri:${FRI}`] }, at('2027-01-01T09:00:00Z'), { [FRI]: d }), null, 'one letter a day'); assert.ok(L.dueOf({ ...base, tz: 'bad/zone' }, t + 36e5 * 3, { [FRI]: d }), 'a broken time zone does not stop anyone');
});
const d1 = L.fridayDraft('2027-01-08');
await ok('the draft: every week full in both languages, no Russian in English', () => {
  for (let i = 0; i < 60; i++) { const d = L.fridayDraft(new Date(at(FRI) + i * 7 * 864e5).toISOString().slice(0, 10)); if (d.m || d.r) continue; assert.ok(L.GO.includes(d.go)); for (const l of ['ru', 'en']) { assert.equal(Object.values(d[l]).filter((x) => x && x.length < 200).length, 6); } assert.doesNotMatch(JSON.stringify(d.en), /[А-Яа-я]/); }
});
await ok('the text: name escaped, links counted, both links and the one-click header, no dashes, no Russian in English', () => {
  mkdirSync('tests/shots/letters', { recursive: true });
  for (const k of ['back2', 'back7', 'circle', 'friday']) for (const lang of ['ru', 'en']) for (const she of [false, true]) {
    const m = L.letter(k, { ...base, lang, she, name: lang === 'en' ? 'Tim & Co' : 'Тимур', n: 3 }, L.fridayDraft('2027-01-08'));
    assert.match(m.html, new RegExp(`from=mail_${k}`)); assert.match(m.html, /&a=stop|a=stop/); assert.match(m.html, k === 'friday' ? /a=month/ : /a=fri/);
    assert.doesNotMatch(m.html + m.subject, /—|undefined|null/); if (lang === 'en') assert.doesNotMatch(m.html + m.subject, /[А-Яа-я]/);
    if (she) assert.doesNotMatch(m.html, /намаз|prayer/i, 'a sister is not asked to pray');
    writeFileSync(`tests/shots/letters/${k}-${lang}${she ? '-she' : ''}.html`, m.html);
  }
  assert.doesNotMatch(L.letter('back2', { ...base, name: '<img onerror=1>' }).html, /<img/);
  const pl = L.payload('x@y.z', L.letter('back2', base), 's@s.s'); assert.match(pl.headers['List-Unsubscribe'], /^<https:\/\/living-muslim\.app\/mail\?k=a{32}&a=stop>$/); assert.equal(pl.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.doesNotMatch(L.letter('friday', { ...base, remind: false, news: true }, L.fridayDraft(FRI)).html, /Писать реже/);
});
await ok('«Добро пожаловать»: the button only with a key, no prayer for a sister, no unsubscribe link, sent once with the time zone', async () => {
  for (const lang of ['ru', 'en']) for (const she of [false, true]) {
    const m = L.letter('welcome', { lang, she, name: lang === 'en' ? 'Tim' : 'Тимур', tz: 'Europe/Moscow', tok: TOK });
    assert.match(m.html, /a=yes(&amp;l=en)?&amp;z=Europe%2FMoscow"/); assert.match(m.html, /src=mail-welcome/); assert.doesNotMatch(m.html, /a=stop|a=fri|a=month/); assert.doesNotMatch(m.html + m.subject, /—|undefined|null/);
    if (she) assert.doesNotMatch(m.html, /напоминания о намазе|prayer reminders|Юсуф|Yusuf/i); else assert.doesNotMatch(m.html, /Марьям|Maryam/); if (lang === 'en') assert.doesNotMatch(m.html + m.subject, /[А-Яа-я]/);
    const asks = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => new URL(x[1].replace(/&amp;/g, '&'))).filter((x) => x.pathname === '/app/');
    assert.deepEqual(asks.map((x) => x.searchParams.get('ask')), [...L.welcomeAsks(lang === 'en', she), ''], 'three questions and the button open the assistant'); assert.ok(asks.every((x) => x.searchParams.get('from') === 'mail_welcome'));
    writeFileSync(`tests/shots/letters/welcome-${lang}${she ? '-she' : ''}.html`, m.html);
  }
  assert.doesNotMatch(L.letter('welcome', { lang: 'ru', name: '', tok: '' }).html, /a=yes|Хочешь/);
  const { default: welcome } = await import('../api/_welcome.js'), { Readable } = await import('node:stream');
  const call = async () => { mails = []; const q = Readable.from([JSON.stringify({ lang: 'ru', she: false, tz: 'Asia/Almaty' })]); q.method = 'POST'; q.headers = { authorization: 'Bearer NEW', host: 'living-muslim.app' }; let j; await welcome(q, { setHeader() {}, status() { return this; }, json(x) { j = x; } }); return j; };
  assert.equal((await call()).sent, true); assert.match(mails[0].htmlContent, /z=Asia%2FAlmaty/); assert.equal(mails[0].subject, 'Тимур, рады, что ты с нами');
  assert.equal(mails.length, 1); assert.ok(Math.abs(Date.parse(mails[0].scheduledAt) - Date.now() - 15 * 60_000) < 5000, 'in 15 minutes');
  later = false; assert.equal((await call()).sent, true); assert.deepEqual(mails.map((m) => Boolean(m.scheduledAt)), [true, false], 'not taken for later: sent now'); later = true;
  for (invited of [404, null, 'x"><script>']) { assert.equal((await call()).sent, true, 'without the SQL the letter goes anyway'); assert.doesNotMatch(mails[0].htmlContent, /a=yes|<script/); }
  invited = TOK; mails = [];
});
await ok('the monthly letter: the first Friday, only our own pages, both languages', async () => {
  assert.ok(L.isMonth(FRI) && L.isMonth('2027-02-05') && !L.isMonth('2027-01-08') && !L.isMonth('2027-01-04'));
  for (const day of [FRI, '2027-02-05', '2027-03-05']) for (const lang of ['ru', 'en']) {
    const d = L.fridayDraft(day), m = L.letter('friday', { ...base, lang, name: '' }, d); assert.equal(d.m, 1);
    assert.equal(Object.values(d[lang]).filter((x) => x && x.length < 200).length, 12); assert.match(m.html, /from=mail_month/); assert.doesNotMatch(m.html + m.subject, /—|undefined|null/); if (lang === 'en') assert.doesNotMatch(m.html + m.subject, /[А-Яа-я]/);
    for (const h of m.html.match(/href="[^"]+"/g)) assert.match(h, /^href="https:\/\/living-muslim\.app\//);
    writeFileSync(`tests/shots/letters/month-${day}-${lang}.html`, m.html);
  }
  const d = L.fridayDraft(FRI); d.ru.u1 = '//evil.com'; d.ru.n1 = '<script>'; const m = L.letter('friday', base, d); assert.doesNotMatch(m.html, /evil|<script/);
});
await ok('«Тебя ждут в круге»: once a week, never beside another letter, no names; no more than two letters in seven days', async () => {
  const p = { ...base, seen: '2026-12-27' }, noon = (d) => at(`${d}T09:00:00Z`);
  assert.deepEqual(L.dueOf(p, noon('2026-12-28'), {}, 3), ['circle', 'circle:2026-12-28']); assert.equal(L.dueOf(p, noon('2026-12-28'), {}, 0), null);
  assert.equal(L.dueOf(p, noon('2026-12-29'), {}, 3)[0], 'back2', 'day 2 goes first'); assert.equal(L.dueOf({ ...p, sent: ['back2:2026-12-27'] }, noon('2026-12-30'), {}, 3), null);
  for (const x of [{ remind: false, news: true }, { back: false }, { other: true }, { seen: '2026-12-28' }, { seen: '2026-11-20' }]) assert.equal(L.dueOf({ ...p, ...x }, noon('2026-12-28'), {}, 3), null, JSON.stringify(x));
  assert.equal(L.dueOf(p, noon(FRI), {}, 3), null, 'not on a Friday');
  // three months of absence with a letter every Friday and a circle that always writes
  let q = { ...base, seen: '2026-12-27', sent: [] }; const got = [];
  for (let i = 1; i < 90; i++) { const day = new Date(Date.parse('2026-12-27') + i * 864e5).toISOString().slice(0, 10), x = L.dueOf(q, noon(day), { [day]: d1 }, 2); if (x) { got.push([i, x[0]]); q = { ...q, sent: [...q.sent, x[1]].slice(-30) }; } }
  for (let i = 1; i < 90; i++) assert.ok(got.filter(([n]) => n > i - 7 && n <= i).length <= 2, 'two a week'); assert.ok(got.some((x) => x[1] === 'back7') && got.some((x) => x[1] === 'circle')); assert.equal(got.filter(([n, k]) => n > 28 && k !== 'friday').length, 0);
  assert.match(L.letter('circle', { ...base, n: 1 }).html, /1 новое сообщение/); assert.match(L.letter('circle', { ...base, n: 22 }).html, /22 новых сообщения/); assert.match(L.letter('circle', { ...base, n: 12 }).html, /12 новых сообщений/);
  list = [p]; mails = []; unread = 404; assert.equal(await L.lettersCron('S', noon('2026-12-28')), '0 sent of 1', 'without the SQL'); unread = { [TOK]: 3 }; assert.equal(await L.lettersCron('S', noon('2026-12-28')), '1 sent of 1'); assert.match(mails[0].htmlContent, /3 новых сообщения/); mails = []; unread = 404;
});
await ok('the round: draft on Thursday, nothing before «ok», then once, 25 at a time', async () => {
  list = Array.from({ length: 30 }, (_, i) => ({ ...base, seen: null, email: `p${i}@y.z` })); fridays = {};
  assert.equal(await L.lettersCron('S', at('2026-12-31T09:30:00Z')), '0 sent of 30'); assert.equal(fridays[FRI].st, 'wait');
  assert.equal(await L.lettersCron('S', at('2027-01-01T06:30:00Z')), '0 sent of 30'); assert.equal(mails.length, 0);
  fridays[FRI].st = 'ok'; assert.equal(await L.lettersCron('S', at('2027-01-01T06:33:00Z')), '25 sent of 30'); assert.equal(await L.lettersCron('S', at('2027-01-01T06:38:00Z')), '5 sent of 30'); assert.equal(await L.lettersCron('S', at('2027-01-01T06:43:00Z')), '0 sent of 30');
  assert.equal(new Set(mails.map((m) => m.to[0].email)).size, 30); assert.ok(mails.every((m) => m.to.length === 1), 'nobody sees another address');
  list = 'none'; assert.equal(await L.lettersCron('S', at('2027-01-01T06:33:00Z')), 'no sql');
});
const D = (day) => L.fridayDraft(day), WEEK = '2027-02-01', TEN = '2027-02-27', EID = '2027-03-09', EID2 = '2027-03-10';
await ok('Ramadan: the days, both languages, a sister, the times of the city, only our own pages', () => {
  assert.deepEqual([WEEK, TEN, EID, EID2, '2027-02-05', '2027-02-08'].map(L.occOf), ['week', 'ten', 'eid', 'eid', '', '']);
  for (const day of [WEEK, TEN, EID]) for (const lang of ['ru', 'en']) for (const she of [false, true]) for (const ram of [undefined, '', 'kazan', 'x"><script>']) {
    const m = L.letter('friday', { ...base, lang, she, ram, name: lang === 'en' ? 'Tim' : 'Тимур' }, D(day)), all = m.html + m.subject;
    assert.doesNotMatch(all, /—|undefined|null|<script/); assert.match(m.html, /a=stop/); if (lang === 'en') assert.doesNotMatch(all, /[А-Яа-я]/); if (she) assert.doesNotMatch(all, /намаз|prayer/i, day);
    for (const h of m.html.match(/href="[^"]+"/g)) assert.match(h, /^href="https:\/\/living-muslim\.app\//);
    assert.match(m.html, day === WEEK ? (ram === 'kazan' ? /ramadan-2027\/kazan\?src=mail-ramadan/ : /\/ramadan\?src=mail-ramadan/) : /from=mail_ramadan/);
    if (ram === 'kazan' || ram === undefined) writeFileSync(`tests/shots/letters/ram-${L.occOf(day)}-${lang}${she ? '-she' : ''}${ram ? '-city' : ''}.html`, m.html);
  }
  const k = L.letter('friday', { ...base, ram: 'kazan' }, D(WEEK)); assert.equal(k.subject, 'Рамадан через неделю: сухур и ифтар в Казани'); assert.match(k.html, /8 февраля: сухур до \d\d:\d\d, ифтар в \d\d:\d\d/);
  const late = L.letter('friday', { ...base, ram: 'kazan', late: true }, D(WEEK)); assert.doesNotMatch(late.html + late.subject, /через неделю|Успей|уже близко/);
  const own = D(EID); own.ru.lead = 'Свой текст'; assert.match(L.letter('friday', { ...base, she: true }, own).html, /Свой текст/);
});
await ok('Ramadan: who gets which letter and when', () => {
  const msk = (d, h) => at(`${d}T${String(h - 3).padStart(2, '0')}:10:00Z`), ap = (...x) => Object.fromEntries(x.map((d) => [d, D(d)])), quiet = { ...base, seen: null };
  const news = { ...quiet, remind: false, news: true }, ram = { ...quiet, remind: false, ram: 'kazan' }, rare = { ...quiet, back: false }, noFri = { ...quiet, friday: false };
  for (const [p, w] of [[quiet, 1], [news, 1], [ram, 1], [rare, 1], [noFri, 0]]) { assert.equal(Boolean(L.dueOf(p, msk(WEEK, 9), ap(WEEK))), Boolean(w)); assert.equal(L.dueOf(p, msk(WEEK, 9), {}), null, 'not approved'); }
  for (const [day, h] of [[TEN, 12], [EID, 7]]) { for (const [p, w] of [[quiet, 1], [news, 0], [ram, 1], [rare, 0], [noFri, 0]]) assert.equal(Boolean(L.dueOf(p, msk(day, h), ap(day))), Boolean(w), day); assert.equal(L.dueOf(quiet, msk(day, h - 1), ap(day)), null, 'too early'); }
  assert.equal(L.dueOf({ ...quiet, sent: [`fri:${EID}`] }, msk(EID2, 8), ap(EID, EID2)), null, 'one Eid letter');
  const got = [`fri:${WEEK}`];
  assert.equal(L.dueOf({ ...news, sent: got }, msk('2027-02-05', 10), ap('2027-02-05')), null, 'once a month: the letter about Ramadan is the one of February'); assert.ok(L.dueOf(news, msk('2027-02-05', 10), ap('2027-02-05'))); assert.ok(L.dueOf({ ...news, sent: got }, msk('2027-03-05', 10), ap('2027-03-05')));
  assert.equal(L.dueOf({ ...rare, sent: got }, msk('2027-02-05', 10), ap('2027-02-05')), null, '«Писать реже»: one a week'); assert.ok(L.dueOf({ ...rare, sent: got }, msk('2027-02-12', 10), ap('2027-02-12'))); assert.ok(L.dueOf({ ...quiet, sent: got }, msk('2027-02-05', 10), ap('2027-02-05')));
  assert.equal(L.dueOf(ram, msk('2027-02-12', 10), ap('2027-02-12')), null, 'asked only for Ramadan: no Friday letters');
  assert.deepEqual(L.dueOf(ram, msk('2027-02-10', 10), ap(WEEK)), ['friday', `fri:${WEEK}`], 'asked later'); assert.equal(L.dueOf({ ...ram, sent: got }, msk('2027-02-10', 10), ap(WEEK)), null); assert.equal(L.dueOf(ram, msk('2027-02-27', 10), ap(WEEK)), null);
  // from any day of absence, with every letter approved and a circle that always writes: one a day, two in seven days
  for (let a = 0; a < 60; a++) { let q = { ...base, ram: 'kazan', seen: new Date(at('2027-01-10') + a * 864e5).toISOString().slice(0, 10), sent: [] }; const days = [], sent = {};
    for (let i = 1; i < 80; i++) { const day = new Date(at(q.seen) + i * 864e5).toISOString().slice(0, 10); if (new Date(day).getUTCDay() === 5 || L.occOf(day)) sent[day] = D(day); for (const h of [7, 9, 12, 19]) { const x = L.dueOf(q, msk(day, h), sent, 2); if (x) { days.push(i); q = { ...q, sent: [...q.sent, x[1]].slice(-30) }; } } }
    assert.equal(new Set(days).size, days.length, `one a day ${q.seen} ${q.sent}`); if (q.seen <= WEEK || q.seen > '2027-02-27') for (const i of days) assert.ok(days.filter((n) => n > i - 7 && n <= i).length <= 2, `two a week ${q.seen} ${q.sent}`); }
});
await ok('Ramadan: the draft comes the day before, the second day of Eid only without the first', async () => {
  const people = [{ ...base, seen: null, ram: 'kazan' }]; list = people; mails = []; claims = new Set(); fridays = {};
  await L.lettersCron('S', at('2027-01-31T08:30:00Z')); assert.equal(fridays[WEEK], undefined, '9:30'); await L.lettersCron('S', at('2027-01-31T09:30:00Z')); assert.equal(fridays[WEEK].st, 'wait');
  await L.lettersCron('S', at('2027-02-01T08:30:00Z')); assert.equal(mails.length, 0, 'waits for the owner'); fridays[WEEK].st = 'ok'; await L.lettersCron('S', at('2027-02-01T08:35:00Z')); await L.lettersCron('S', at('2027-02-01T08:40:00Z')); assert.equal(mails.length, 1); assert.match(mails[0].subject, /через неделю.*в Казани/);
  list = [{ ...base, email: 'late@y.z', seen: null, remind: false, ram: 'moscow' }]; await L.lettersCron('S', at('2027-02-10T09:35:00Z')); assert.equal(mails[1].subject, 'Рамадан: время сухура и ифтара в Москве');
  await L.lettersCron('S', at('2027-03-08T09:30:00Z')); assert.equal(fridays[EID].st, 'wait'); await L.lettersCron('S', at('2027-03-09T09:30:00Z')); assert.equal(fridays[EID2].st, 'wait', 'not sent for the 9th: a draft for the 10th');
  delete fridays[EID2]; fridays[EID].st = 'ok'; await L.lettersCron('S', at('2027-03-09T09:30:00Z')); assert.equal(fridays[EID2], undefined, 'sent for the 9th');
  mails = []; fridays = {}; claims = new Set();
});
await ok('/mail: opening the link changes nothing, the button does; the mail program\'s one click too', async () => {
  const call = async (method, query) => { const o = { h: {} }; await L.mailPage({ method, query }, { setHeader(k, v) { o.h[k] = v; }, status(c) { o.code = c; return this; }, send(x) { o.html = x; } }); return o; };
  let r = await call('GET', { k: TOK, a: 'stop' }); assert.equal(clicks.length, 0); assert.match(r.html, /<form method="post"/); assert.match(r.html, /Отписаться/);
  r = await call('POST', { k: TOK, a: 'stop' }); assert.equal(clicks[0].p_act, 'stop'); assert.match(r.html, /больше не пишем/);
  r = await call('POST', { k: 'b'.repeat(32), a: 'stop' }); assert.equal(r.code, 502); assert.match(r.html, /hello@living-muslim\.app/);
  clicks = []; r = await call('GET', { k: TOK, a: 'yes', z: 'Asia/Almaty' }); assert.equal(clicks.length, 0, 'a mail program that opens the link turns nothing on'); assert.match(r.html, /action="[^"]*a=yes&amp;z=Asia%2FAlmaty"/); assert.doesNotMatch(r.html, /Отписаться совсем/); assert.match(r.html, /Да, пишите мне/);
  r = await call('POST', { k: TOK, a: 'yes', z: 'Asia/Almaty' }); assert.deepEqual(clicks, [{ p_tok: TOK, p_tz: 'Asia/Almaty', p_lang: 'ru' }]); assert.match(r.html, /будем писать/);
  r = await call('POST', { k: TOK, a: 'yes', z: "x'; drop" }); assert.equal(clicks[1].p_tz, '');
  r = await call('GET', { k: '"><script>', a: 'x' }); assert.equal(r.code, 404); assert.doesNotMatch(r.html, /<script/);
  r = await call('GET', { k: TOK, a: 'month', l: 'en' }); assert.doesNotMatch(r.html, /[А-Яа-я]/);
});
await ok('test letters: only the owner, only to the owner\'s address', async () => {
  mails = []; assert.deepEqual(await L.lettersTest('J', {}), { sent: 8 }); assert.ok(mails.every((m) => m.to[0].email === 'owner@x.y' && /^\[проба\]/.test(m.subject)));
  admin = false; mails = []; assert.deepEqual(await L.lettersTest('J', {}), { error: 'auth' }); assert.equal(mails.length, 0);
});
console.log(n, 'ok');
