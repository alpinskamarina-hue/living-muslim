// «Письма с кодом»: slips in an address, what an event of Brevo means, when Хаким shouts, the short letter.
// Run: node tests/unit-mail-watch.mjs
import { readFileSync } from 'node:fs';
import { eventState, lettersOf, mailTrouble, missedMail } from '../api/_mailwatch.js';
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) { bad++; console.log('✗ FAIL', m, JSON.stringify(x)); } };
const window = {}; new Function('window', readFileSync(new URL('../public/mail-help.js', import.meta.url), 'utf8'))(window);
const T = window.lmMail.typo;
for (const [a, b] of Object.entries({ 'gmail.con': 'gmail.com', 'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmail.ru': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail,com': 'gmail.com', 'gmail..com': 'gmail.com', 'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com', 'hotmil.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yandex.tu': 'yandex.ru', 'yandx.ru': 'yandex.ru', 'mail.tu': 'mail.ru', 'firma.con': 'firma.com' })) ok(T(`Umar@${a}`) === `umar@${b}`, `${a} → ${b}`, T(`Umar@${a}`));
for (const a of ['gmail.com', 'mail.com', 'mail.bg', 'abv.bg', 'ya.ru', 'bk.ru', 'me.com', 'hotmail.es', 'yahoo.com.tr', 'live.nl', 'gmx.de', 'living-muslim.app', 'firma.nl', 'firma.co', 'uni-sofia.bg', 'kpnmail.nl', 'inbox.lv', 'pm.me', 'hey.com']) ok(T(`umar@${a}`) === '', `${a} is left alone`, T(`umar@${a}`));
ok(T('') === '' && T('umar') === '' && T('@gmail.con') === '', 'not an address yet');

for (const [e, r, s] of [['delivered', '', 'ok'], ['opened', '', 'ok'], ['requests', '', 'sent'], ['deferred', 'try later', 'slow'], ['hardBounces', '550 5.1.1 The email account that you tried to reach does not exist', 'noaddr'], ['hardBounces', 'unable to find MX of domain', 'noaddr'], ['softBounces', '452 4.2.2 The recipient\'s inbox is out of storage space', 'full'], ['softBounces', '550 5.7.1 rejected by policy', 'refused'], ['blocked', '', 'refused'], ['invalid', '', 'noaddr'], ['error', '', 'error'], ['whatever', '', '']]) ok(eventState(e, r) === s, `${e} ${r}`, eventState(e, r));
const ev = (id, event, date, o = {}) => ({ messageId: id, email: 'Umar@mail.com', from: 'hello@x.app', subject: '12345678 — код для входа', event, date, ...o });
const xs = lettersOf([ev('1', 'opened', '2026-12-28T10:05:00Z', { subject: '' }), ev('1', 'delivered', '2026-12-28T10:00:04Z'), ev('1', 'requests', '2026-12-28T10:00:00Z'), ev('2', 'requests', '2026-12-28T10:00:00Z', { from: 'shop@other.app' }), ev('3', 'delivered', '2026-12-28T10:00:00Z', { subject: 'Письмо недели' }), ev('4', 'requests', '2026-12-28T11:00:00Z'), ev('4', 'deferred', '2026-12-28T11:00:02Z')], 'Hello@x.app');
ok(xs.length === 2 && xs[0].st === 'ok' && xs[0].at === '2026-12-28T10:00:00.000Z' && xs[0].done === '2026-12-28T10:00:04.000Z' && xs[1].st === 'slow' && xs[0].email === 'umar@mail.com', 'one row per letter with a code, only ours', xs);
ok(!JSON.stringify(xs).includes('12345678'), 'the code is never kept');

const H = { fails: 0, since: null, slow: 0, sent: 11, lost: 0, err: 0 }, t = (o) => mailTrouble({ ...H, ...o })?.title ?? '';
ok(t({}) === '' && mailTrouble(null) === null && t({ fails: 2, lost: 2, err: 1, slow: 1, sent: 240 }) === '', 'one or two: quiet');
ok(/не доходят/.test(t({ fails: 3, since: '2026-12-28T10:00:00Z' })) && /не уходят/.test(t({ lost: 3 })) && /не отправляется/.test(t({ err: 2 })) && /опаздывают/.test(t({ slow: 2 })) && /кончаются/.test(t({ sent: 241 })), 'each trouble has its words');
const ru = missedMail(false), en = missedMail(true);
ok(/living-muslim\.app\/app\//.test(ru.html) && !/[А-Яа-я]/.test(en.subject + en.html) && /[А-Яа-я]/.test(ru.subject), 'the short letter in both languages');
console.log(bad ? `${bad} of ${n} FAILED` : `ALL OK, ${n}`); process.exit(bad ? 1 : 0);
