// node tests/unit-kzbudget.mjs — «Доли бюджета» (src/kzbudget.js): who may spend now.
import { budDecide, budView, autoShares, isExtra, askMore, SHARE_DEF } from '../src/kzbudget.js';

let ok = 0, bad = 0;
const t = (name, cond) => { if (cond) ok++; else { bad++; console.log('FAIL', name); } };
const now = new Date('2026-12-09T12:00:00Z');
const base = (o = {}) => ({
  day: '2026-12-09', hired: true, src: {}, src7: {}, days7: 3, treg: {}, treg7: {}, task: {}, task7: {}, safir: { week: '2026-12-07', media: 0, planned: 0 },
  rules: { lim: { month: 250, team_day: 5, app_day: 3 }, bud: {} }, st: {}, ...o,
});

// reserve = 5 − sum of the start shares
const sum = Object.entries(SHARE_DEF).reduce((a, [k, b]) => a + (k === 'mentor' ? 0 : b), 0); // his exam days are apart
t('reserve', Math.abs(budView(base(), now).reserve - (5 - sum)) < 0.001);
t('under share ok', budDecide(base({ src: { rashid: 1 } }), 'rashid', 'rashid.day', now) === null);
// over the share, reserve left → ok
t('reserve takes', budDecide(base({ src: { rashid: 1.6 } }), 'rashid', 'rashid.day', now) === null);
// over share and reserve → stop
const over = base({ src: { rashid: 1.5 + 0.7 + 0.01 } });
const d = budDecide(over, 'rashid', 'rashid.day', now);
t('stop share', d && d.why === 'share' && d.block && d.a === 'rashid');
// treg counts
t('treg counts', budDecide(base({ src: { rashid: 1.5 }, treg: { rashid: 0.75 } }), 'rashid', 'rashid.day', now)?.why === 'share');
// take: no → stop right at the share
t('take no', budDecide(base({ src: { rashid: 1.55 }, rules: { lim: {}, bud: { take: { rashid: 'no' } } } }), 'rashid', 'rashid.day', now)?.why === 'share');
// take: plan → extra stops at the share, plan goes on
const tp = base({ src: { rashid: 1.55 }, rules: { lim: {}, bud: { take: { rashid: 'plan' } } } });
t('take plan extra', budDecide(tp, 'rashid', 'rashid.chat', now)?.why === 'share');
t('take plan plan', budDecide(tp, 'rashid', 'rashid.day', now) === null);
// plan first: the plan usually needs 0.9 a day and spent nothing yet → a chat may not eat it
const pf = base({ src: { rashid: 0.7 }, task: { 'rashid.chat': 0.7 }, task7: { 'rashid.day': 2.7 }, rules: { lim: {}, bud: { take: { rashid: 'no' } } } });
t('plan first holds', budDecide(pf, 'rashid', 'rashid.chat', now)?.why === 'share');
t('plan first plan ok', budDecide(pf, 'rashid', 'rashid.day', now) === null);
t('plan first off', budDecide({ ...pf, rules: { lim: {}, bud: { take: { rashid: 'no' }, plan_first: false } } }, 'rashid', 'rashid.chat', now) === null);
// guards never stop
t('guard', budDecide(base({ src: { hakim: 9 } }), 'hakim', 'hakim.morning', now) === null);
t('guard blog', budDecide(base({ src: { blog: 9 } }), 'blog', 'hakim.blog', now) === null);
// the app: tell by default, limit when chosen
t('app tell', budDecide(base({ src: { app: 9 } }), 'app', null, now) === null);
t('app limit', budDecide(base({ src: { app: 3.5 }, rules: { lim: { app_day: 3 }, bud: { app: 'limit' } } }), 'app', null, now)?.why === 'app');
t('app limit extra', budDecide(base({ src: { app: 3.5 }, rules: { lim: { app_day: 3 }, bud: { app: 'limit', extra: { day: '2026-12-09', app: 1 } } } }), 'app', null, now) === null);
// «Разрешить ещё» today; yesterday's does not count
t('extra today', budDecide(base({ src: { rashid: 2.3 }, rules: { lim: {}, bud: { extra: { day: '2026-12-09', rashid: 0.5 } } } }), 'rashid', 'rashid.day', now) === null);
t('extra yesterday', budDecide(base({ src: { rashid: 2.3 }, rules: { lim: {}, bud: { extra: { day: '2026-12-08', rashid: 0.5 } } } }), 'rashid', 'rashid.day', now)?.why === 'share');
// month 100 %: all stop but guards; «tell» keeps them; «add» raises the cap
const mon = (bud = {}) => base({ st: { month: { m: '2026-12', spent: 251 } }, rules: { lim: { month: 250 }, bud } });
t('month stop', budDecide(mon(), 'khabar', 'khabar.write', now)?.why === 'month');
t('month guard', budDecide(mon(), 'muhtasib', 'muhtasib.urgent', now) === null);
t('month app', budDecide(mon(), 'app', null, now) === null);
t('month tell', budDecide(mon({ m100: 'tell' }), 'khabar', 'khabar.write', now)?.block === false);
t('month add', budDecide(mon({ add: { '2026-12': 50 } }), 'khabar', 'khabar.write', now) === null);
// off / not hired
t('off', budDecide({ ...over, rules: { lim: {}, bud: { on: false } } }, 'rashid', 'rashid.day', now) === null);
t('not hired', budDecide({ ...over, hired: false }, 'rashid', 'rashid.day', now) === null);
t('out tell', budDecide({ ...over, rules: { lim: {}, bud: { out: 'tell' } } }, 'rashid', 'rashid.day', now)?.block === false);
// manual share
t('own share', budDecide(base({ src: { amin: 0.9 }, rules: { lim: {}, bud: { own: { amin: true }, shares: { amin: 1 } } } }), 'amin', 'amin.sort', now) === null);
// auto shares by last week
const as = autoShares(base({ days7: 3, src7: { rashid: 3, khabar: 0.3 }, treg7: { rashid: 0.3 } }));
t('auto rashid', as && as.rashid === 1.45); // (3.3/3)*1.3 = 1.43 → 1.45
t('auto safir min', as && as.safir === 0.5);
t('auto none', autoShares(base({ days7: 2 })) === null);
// video week
const v = budView(base({ safir: { week: '2026-12-07', media: 4, planned: 4.5 }, rules: { lim: {}, bud: { vid_week: 10, add: { 'vid:2026-12-07': 5 } } } }), now);
t('vid cap', v.vid.cap === 15 && v.vid.spent === 4);
t('extra tasks', isExtra('rashid.chat') && isExtra('agent.ask') && isExtra('safir.fix') && !isExtra('khabar.rv') && !isExtra('rashid.day') && !isExtra(null));
t('askMore', askMore(1.5) === 0.8 && askMore(0.1) === 0.5);
console.log(`unit-kzbudget: ${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
