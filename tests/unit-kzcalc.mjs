// src/kzcalc.js: the month's money, due charges, balances and the limit checks of Хазин (08.12.2026).
// Run: node tests/unit-kzcalc.mjs
import { monthMoney, dueSoon, balances, kzChecks, finBrief, entryIn } from '../src/kzcalc.js';
let fails = 0;
const ok = (c, w) => { console.log(c ? '  ✓' : '  ✗', w); if (!c) fails++; };
const now = new Date('2026-12-10T12:00:00Z');
const d = {
  services: [
    { k: 'vercel', name: 'Vercel Pro', kind: 'plan', usd: 20, cur: '$', next_at: '2027-01-02', mail: 'hello', auto: true, on: true },
    { k: 'treg', name: 'Treg', kind: 'prepaid', usd: null, cur: '$', next_at: null, mail: 'gmail', auto: true, on: true },
    { k: 'domain', name: 'Домен', kind: 'year', usd: 24, cur: '$', next_at: '2027-12-02', mail: 'hello', auto: false, on: true },
    { k: 'max', name: 'Claude Max', kind: 'plan', usd: 100, cur: '$', next_at: '2026-12-12', mail: 'gmail', auto: false, on: true },
  ],
  entries: [{ id: 1, at: '2026-11-05', k: '', kind: 'spend', usd: 12, cur: '€', every: 'month', note: 'Canva' }, { id: 2, at: '2026-12-03', k: 'anthropic', kind: 'topup', usd: 50, cur: '$', every: 'once', note: '' }, { id: 3, at: '2026-12-04', k: '', kind: 'income', usd: 100, cur: '€', every: 'once', note: 'грант' }],
  ai_m: [{ m: '2026-12', src: 'rashid', usd: 9 }, { m: '2026-12', src: 'app', usd: 4 }, { m: '2026-11', src: 'rashid', usd: 20 }],
  ai_today: { rashid: 3.2, app: 0.5 }, ai_avg7: { rashid: 0.8, app: 0.4 }, ai_days: [{ d: '2026-12-08', usd: 2 }, { d: '2026-12-09', usd: 2 }, { d: '2026-12-10', usd: 3 }],
  spend: [{ m: '2026-12', k: 'treg', who: 'bashir', usd: 1.5 }], spend_today: { 'treg:rashid': 0.2 }, safir: [{ m: '2026-12', usd: 7 }],
  income: [{ m: '2026-12', plan: 'year', eur: 29.99, n: 1 }, { m: '2026-12', plan: 'f100', eur: 100, n: 1 }],
  pic: { items: [{ k: 'vercel', charge: 46, usage: 28, next: '2027-01-02T08:00:00Z' }, { k: 'maps', cost: 1, budget: 10 }] },
  months: [{ m: '2026-11', vercel: 31, maps: 0 }], ai_left: 3, ai_mark: { at: '2026-12-01', bal: 20, kind: 'balance' }, treg_left: 1.2, treg_mark: null,
  users: 10, lim: { month: 100, team_day: 3 }, alerts: [],
};
const x = monthMoney(d, '2026-12', 0.86, now);
const nov0 = monthMoney(d, '2026-11', 0.86, now);
const line = (k) => x.lines.find((l) => l.k === k);
ok(line('ai-team').usd === 9 && Math.abs(line('ai-team').fc - 9 * 31 / 9.5) < 0.01, `команда: $9, прогноз ${line('ai-team').fc.toFixed(2)}`);
ok(line('vercel').fc === 46 && line('vercel').usd > 8, 'Vercel: к списанию $46');
ok(line('safir').usd === 7 && line('safir').fc === 7, 'видео Сафира без прогноза по дням');
ok(Math.abs(line('e1').usd - 12 / 0.86) < 0.01, 'Canva €12 каждый месяц в долларах');
ok(line('domain')?.usd === 24 && !nov0.lines.some((l) => l.k === 'domain'), 'домен раз в год: в декабре (02.12), не в ноябре');
ok(x.topups.length === 1 && !x.lines.some((l) => l.k === 'e2'), 'пополнение отдельно');
ok(Math.abs(x.inEur - 229.99) < 0.01 && x.inLines.some((i) => i.name === 'Круг основателей'), `пришло €${x.inEur}`);
ok(x.team[0].k === 'rashid' && x.team.some((t) => t.k === 'bashir' && t.treg === 1.5), 'команда по людям, Башир с Treg');
ok(entryIn(d.entries[0], '2026-11') && entryIn(d.entries[0], '2027-03') && !entryIn(d.entries[0], '2026-10'), 'ежемесячная запись с её месяца');
const nov = monthMoney(d, '2026-11', 0.86, now);
ok(nov.lines.find((l) => l.k === 'vercel').usd === 31, 'прошлый месяц: Vercel из последней картины');
const due = dueSoon(d, 3, now);
ok(due.some((x) => x.k === 'max') && !due.some((x) => x.k === 'vercel'), 'скоро спишут: Claude Max через 2 дня');
const b = balances(d);
ok(b.find((x) => x.k === 'anthropic').days > 1 && b.find((x) => x.k === 'anthropic').days < 2, 'Anthropic: $3 хватит на ~1,3 дня');
const c = kzChecks(d, 0.86, now);
const keys = c.map((a) => a.key);
ok(keys.includes('team:2026-12-10'), 'лимит команды на день');
ok(keys.includes('spike:rashid:2026-12-10'), 'Рашид вдвое больше обычного');
ok(keys.some((k) => k.startsWith('month:2026-12')), 'бюджет месяца');
ok(c.find((a) => a.key === 'pre:anthropic:2026-12-10')?.level === 'r', 'Anthropic кончается: срочно');
ok(keys.includes('due:max:2026-12-12'), 'списание через 3 дня');
ok(keys.includes('mail:2026-12'), 'не на hello@');
const f = finBrief(d, 0.86, now);
ok(JSON.stringify(f).length < 30000 && f.months[0].current, `сводка для чата ${JSON.stringify(f).length} знаков`);
console.log(fails ? `FAIL ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
