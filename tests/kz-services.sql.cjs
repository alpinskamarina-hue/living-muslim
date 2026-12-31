// supabase/kz-services.sql: the list of the code reaches the register of Хазин, his own edits stay, the gateway by month.
// Run: local Postgres lmtest with khazin-all.sql, kz-budget.sql, kz-services.sql, then node tests/kz-services.sql.cjs
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let fails = 0;
const ok = (c, w) => { console.log(c ? '  ✓' : '  ✗', w); if (!c) fails++; };
(async () => {
  const { forRegister } = await import('../src/kzservices.js');
  await db.connect();
  const q = async (s, a) => (await db.query(s, a)).rows;
  await q('begin');
  await q("insert into lm_config(key, val) values ('push_secret', 's') on conflict (key) do update set val = 's'");
  await q("insert into khazin_cfg(id) values (1) on conflict do nothing");
  await q("update khazin_cfg set st = '{\"keep\":1}' where id = 1");
  const L = forRegister();
  const seed = ['vercel', 'anthropic', 'gateway', 'treg', 'maps', 'domain', 'nowpay', 'stripe', 'supabase', 'brevo', 'zoho', 'cloudflare', 'github', 'google'];
  await q('delete from kz_services where not (k = any($1))', [seed]);
  await q("update kz_services set usd = 12 where k = 'domain'"); // he filled the price in
  const sync = async (l) => (await q('select lm_kz_svc_sync($1, $2::jsonb) r', ['s', JSON.stringify(l)]))[0].r;
  ok((await q("select lm_kz_svc_sync('x', '[]') r"))[0].r === null, 'чужой секрет: ничего');
  const a = await sync(L);
  console.log('   ', JSON.stringify(a));
  ok(a.added.length === L.length - seed.length && a.added.includes('Claude Max') && a.added.includes('ElevenLabs Creator'), `новые: ${a.added.length}`);
  ok(a.changed.includes('Supabase Pro') && !a.changed.some((x) => /Домен/.test(x)), 'Supabase обновился, домен не тронут');
  const s = (await q("select * from kz_services where k = 'supabase'"))[0];
  ok(s.kind === 'plan' && +s.usd === 35 && !s.auto, 'Supabase: $35 в месяц');
  ok(+(await q("select usd from kz_services where k = 'domain'"))[0].usd === 12, 'его цена осталась');
  const b = await sync(L);
  ok(!b.added.length && !b.changed.length, 'второй раз ничего');
  await q("delete from kz_services where k = 'higgsfield'");
  ok(!(await sync(L)).added.length, 'убранное им не возвращается');
  const c = await sync(L.map((x) => (x.k === 'claudemax' ? { ...x, rev: 2, usd: 180 } : x)));
  ok(c.changed.join() === 'Claude Max' && +(await q("select usd from kz_services where k = 'claudemax'"))[0].usd === 180, 'новый rev меняет цену');
  ok((await q('select st from khazin_cfg where id = 1'))[0].st.keep === 1, 'остальное состояние цело');
  await q('delete from hakim_billing'); await q('delete from lm_ai_cost');
  const pic = (used) => JSON.stringify({ items: [{ k: 'gateway', detail: { used, balance: 5 } }] });
  for (const [d, u] of [['2026-12-06', 0], ['2026-12-24', 14], ['2026-12-31', 21], ['2027-01-02', 23]]) await q('insert into hakim_billing(day, data) values ($1, $2)', [d, pic(u)]);
  await q("insert into lm_ai_cost(day, src, model, usd) values ('2026-12-10', 'muallim', 'gateway-media', 2), ('2026-12-10', 'app', 'claude-sonnet-5-5', 9), ('2026-12-10', 'hakim', 'google/gemini', 1)");
  const m = (await q('select _lm_kz_more() r'))[0].r;
  ok(+m.gw[0].used === 21 && +m.gw[0].counted === 3 && +m.gw[1].used === 2, 'шлюз по месяцам');
  ok(+m.gw_day === 1, `шлюз в день: ${m.gw_day}`);
  const raw = (await q("select lm_kz_raw('s') r"))[0].r;
  ok(raw.gw && raw.cfg && raw.services.find((x) => x.k === 'claudemax').since === '2026-12-04', 'Хазин видит всё вместе');
  await q('rollback');
  await db.end();
  console.log(fails ? `FAIL ${fails}` : 'ALL OK');
  process.exit(fails ? 1 : 0);
})();
