// A new paid service goes to Хазин by itself (31.12.2026): the build check, the receipts on hello@, the card.
// Run: node tests/unit-kzservices.mjs
import { SERVICES, forRegister, unknownBill } from '../src/kzservices.js';
import { envs, hosts, unknown } from '../scripts/check-services.mjs';
import { svcCard } from '../api/_khazin.js';
let fails = 0;
const ok = (c, w) => { console.log(c ? '  ✓' : '  ✗', w); if (!c) fails++; };
ok(envs("const k = process.env.NEW_AI_KEY; env.CF_TURN_KEY_ID; process.env['OTHER_TOKEN']; const { FOO_KEY, BAR_KEY: b } = process.env;").length === 5, 'находит ключ в любой записи');
ok(hosts("fetch('https://api.newthing.com/v1'); 'https://www.aljazeera.com/x'").join() === 'api.newthing.com', 'адрес API, но не сайт новостей');
ok(unknown([['api/x.js', "fetch('https://api.elevenlabs.io', process.env.ELEVEN_KEY)"]]).length === 2, 'новый сервис в коде: сборка встанет');
ok(!unknown([['api/x.js', 'process.env.TREG_TOKEN; process.env.VERCEL_ENV']]).length, 'известный проходит');
const L = (from_name, from_addr, subject) => ({ from_name, from_addr, subject });
ok(unknownBill(L('Runway', 'billing@runwayml.com', 'Your receipt from Runway #123'))?.key === 'runwayml.com', 'чек от незнакомого');
ok(!unknownBill(L('Vercel', 'invoice@vercel.com', 'Your invoice')), 'чек от Vercel знаком');
ok(!unknownBill(L('Runway', 'billing@runwayml.com', 'Your receipt from Runway'), [{ name: 'Runway Standard' }]), 'записан руками: знаком');
ok(!unknownBill(L('Ali', 'ali@mail.com', 'Вопрос о намазе')), 'обычное письмо не чек');
const R = forRegister();
ok(R.length === SERVICES.length && R.every((s) => ['plan', 'prepaid', 'usage', 'fee', 'year', 'free'].includes(s.kind) && ['hello', 'gmail', 'other', 'none'].includes(s.mail) && ['$', '€'].includes(s.cur) && s.name.length <= 60 && s.why.length <= 120 && s.note.length <= 200), 'строки подходят таблице');
ok(SERVICES.filter((s) => s.kind === 'plan' && !s.auto).every((s) => s.usd && s.next), 'у подписок есть цена и дата');
ok(/новые сервисы: 2/.test(svcCard({ added: ['A', 'B'] }).title), 'карточка');
console.log(fails ? `FAIL ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
