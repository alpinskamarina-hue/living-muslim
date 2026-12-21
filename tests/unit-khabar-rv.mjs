// «После Рашида» (08.12.2026) against local Postgres lmtest (supabase/team-boost.sql + khabar-rashid.sql loaded).
// Fakes Supabase REST through the local base and Claude through api.anthropic.com. Checks: the level «rashid» in
// whyAsk/goesAt, Рашид approves (with his own small fix) or returns, Хабар fixes, 2 returns → the owner,
// a failed check 3 times → the owner, and that only approved drafts go out (trustCron).
// Run: PUSH_SECRET=test-secret-kh ANTHROPIC_API_KEY=x PG_NM=/tmp/nm/node_modules node tests/unit-khabar-rv.mjs
import { createRequire } from 'module';
const require = createRequire(`${process.env.PG_NM || '/tmp/nm/node_modules'}/`);
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
await db.connect();
const q = (s, a) => db.query(s, a).then((r) => r.rows);
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const SECRET = process.env.PUSH_SECRET || 'test-secret-kh';
await q(`insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = excluded.val`, [SECRET]);

const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });
// What Claude answers next: a queue of tool inputs by tool name ('fail' = an error).
const answers = { review_news: [], save_news: [] };
const calls = [];
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  const body = o.body ? JSON.parse(o.body) : null;
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1];
    const t = (await q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc p where proname = $1`, [fn]))[0];
    if (!t) return json({ message: 'no fn' }, 404);
    const m = {}; (t.n || []).forEach((n, i) => { m[n] = t.t[i]; });
    const keys = Object.keys(body || {});
    const vals = keys.map((k) => (body[k] === null ? null : typeof body[k] === 'object' ? JSON.stringify(body[k]) : String(body[k])));
    try {
      await q('begin'); await q('set local role anon');
      await q(`select set_config('request.jwt.claims', '{"role":"anon"}', true)`);
      const r = await q(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${m[k] || 'text'}`).join(', ')})) r`, vals);
      await q('commit');
      return json(r[0].r);
    } catch (e) { await q('rollback'); console.log('    rpc error', fn, e.message); return json({ message: e.message }, 400); }
  }
  if (u.includes('api.anthropic.com')) {
    const name = body.tools?.[0]?.name;
    calls.push({ name });
    const a = answers[name]?.shift();
    if (a === 'fail' || !a) return json({ type: 'error', error: { type: 'invalid_request_error', message: 'test failure' } }, 400);
    return json({ id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'tool_use', id: 't1', name, input: a }], stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10 } });
  }
  return new Response('', { status: 404 });
};

const { whyAsk, goesAt, trustCron } = await import('../api/_trust.js');
const { rvTick, rvNext } = await import('../api/_khabar_rv.js');
const { aiClient } = await import('../api/_aicost.js');
const client = aiClient('khabar');
const rs = aiClient('rashid');

console.log('Уровень «После Рашида»');
const good = { kind: 'news', tag: 'culture', body: 'Казань: новая мечеть на 2000 человек открылась в центре\nТекст', en: 'e'.repeat(60), mean: 'м'.repeat(50), srcs: [{ n: 'a', u: 'https://a' }], link: null, official: false };
const T = { lvl: 'rashid' };
check(whyAsk(good, T) === '', 'один источник и ⚠ не ждут Ильгиза: это проверит Рашид');
check(/помощ/.test(whyAsk({ ...good, tag: 'help' }, T)), 'помощь всё равно ждёт Ильгиза');
check(/войн/i.test(whyAsk({ ...good, body: 'Обстрел: погибли люди\nТекст' }, T)), 'войны ждут Ильгиза');
const made = new Date(Date.now() - 30 * 60000).toISOString();
check(goesAt({ ...good, id: 1, created: made }, T, 'x') === 0, 'без ✓ Рашида сама не выходит');
const okAt = new Date(Date.now() - 5 * 60000).toISOString();
check(goesAt({ ...good, id: 1, created: made, meta: { rv: { st: 'ok', at: okAt } } }, T, 'x') === Date.parse(okAt) + 600000, 'с ✓ Рашида: через 10 мин после одобрения');
check(goesAt({ ...good, id: 1, created: made, meta: { rv: { st: 'back', at: okAt } } }, T, 'x') === 0, 'возвращённая не выходит');
check(/вернул 2 раза/.test(whyAsk({ ...good, meta: { rv: { st: 'owner', n: 2, notes: ['a'] } } }, T)), '2 возврата: ждёт Ильгиза');
check(rvNext({ ...good, id: 1 }, T) === 'review' && rvNext({ ...good, id: 1, meta: { rv: { st: 'back' } } }, T) === 'fix' && rvNext({ ...good, id: 1, meta: { rv: { st: 'fixed' } } }, T) === 'review', 'очередь: проверка → правка → снова проверка');
check(rvNext({ ...good, id: 1, tag: 'help' }, T) === '', 'помощь Рашиду не идёт');

console.log('Круг на базе');
await q(`update khabar_items set status = 'skipped' where status in ('draft', 'held')`);
await q(`insert into khabar_cfg(id, cfg) values (1, '{}') on conflict (id) do nothing`);
await q(`update khabar_cfg set cfg = jsonb_build_object('hired', true, 'trust', jsonb_build_object('lvl', 'rashid')) where id = 1`);
const ins = async (body, extra = {}) => (await q(`insert into khabar_items(day, kind, tag, body, en, mean, srcs, link, status) values (current_date, 'news', $1, $2, $3, $4, $5, $6, 'draft') returning id`,
  [extra.tag || 'culture', body, 'Kazan: a new mosque for 2000 people opened in the center\nText in English here, long enough', 'м'.repeat(50), JSON.stringify([{ n: 'a', u: 'https://a' }]), JSON.stringify({ u: '/mosques' })]))[0].id;
const a = await ins('Казань: мечеть\nОткрылась мечеть.');
const b = await ins('Новости из Газы\nТекст.');
const h = await ins('Сбор помощи\nТекст.', { tag: 'help' });
const rv = async (id) => (await q('select meta->\'rv\' rv, body, en from khabar_items where id = $1', [id]))[0];

answers.review_news.push(
  { verdict: 'ok', checks: [{ ok: true, t: 'заголовок с ключом' }], notes: [], key: 'мечеть казань', fix: { title: 'Казань: новая мечеть на 2000 мест открылась в центре' } },
  { verdict: 'back', checks: [{ ok: false, t: 'заголовок общий' }], notes: ['заголовок общий, никто так не ищет', 'нет ответа что значит'], key: 'газа' },
);
let r = await rvTick(SECRET, client, rs);
check(/rv: (ok,back|back,ok)/.test(r), `Рашид проверил две новости (${r})`);
let x = await rv(a);
check(x.rv.st === 'ok' && x.body.startsWith('Казань: новая мечеть на 2000 мест') && x.rv.changed?.[0]?.f === 'заголовок', 'одобрил и сам поправил заголовок');
x = await rv(b);
check(x.rv.st === 'back' && x.rv.n === 1 && x.rv.notes.length === 2, 'вернул с замечаниями, 1 из 2');
check(!(await rv(h)).rv, 'новость про помощь Рашиду не ушла');
check(calls.filter((c) => c.name === 'review_news').length === 2, 'два вызова Рашида');

console.log('Хабар правит, Рашид снова');
answers.save_news.push({ title: 'Газа: открыт гуманитарный коридор для 300 грузовиков', text: 'Текст.', title_en: 'Gaza: humanitarian corridor opened for 300 trucks', text_en: 'Text.', mean: 'Сделай дуа', mean_en: 'Make dua' });
r = await rvTick(SECRET, client, rs);
x = await rv(b);
check(x.rv.st === 'fixed' && x.body.startsWith('Газа: открыт'), `Хабар поправил по замечаниям (${r})`);
answers.review_news.push({ verdict: 'back', checks: [{ ok: false, t: 'один источник' }], notes: ['нет второго источника'], key: 'газа' });
r = await rvTick(SECRET, client, rs);
x = await rv(b);
check(x.rv.st === 'owner' && x.rv.n === 2, `второй возврат: новость идёт Ильгизу (${r})`);
check(/вернул 2 раза/.test(whyAsk({ ...good, meta: { rv: x.rv } }, T)), 'в «Решить» видно почему');
check(rvNext({ ...good, id: b, meta: { rv: x.rv } }, T) === '', 'больше не крутится');

console.log('Сбой Рашида');
const c = await ins('Индонезия: Рамадан 2027\nТекст.');
answers.review_news.push('fail', 'fail', 'fail', 'fail', 'fail', 'fail');
for (let i = 0; i < 3; i++) await rvTick(SECRET, client, rs);
x = await rv(c);
check(x.rv.st === 'owner' && x.rv.err && x.rv.tries === 3, 'после 3 сбоев ждёт Ильгиза');
answers.review_news.length = 0;

console.log('Выходит только одобренное');
await q(`update khabar_items set meta = jsonb_set(meta, '{rv,at}', to_jsonb((now() - interval '11 minutes')::text)) where id = $1`, [a]);
r = await trustCron(SECRET);
const st = Object.fromEntries((await q('select id, status from khabar_items where id = any($1)', [[a, b, c, h]])).map((y) => [y.id, y.status]));
check(st[a] === 'published' && st[b] === 'draft' && st[c] === 'draft' && st[h] === 'draft', `вышла только одобренная Рашидом (${r})`);
await q(`update khabar_cfg set cfg = cfg || '{"trust": {"lvl": "ask"}}' where id = 1`);
check(await rvTick(SECRET, client, rs) === 'rv: off', 'на «Всегда спрашивать» Рашид не проверяет');

console.log('lm_khabar_rv');
check((await q(`select public.lm_khabar_rv('bad', $1, '{}') r`, [b]))[0].r === null, 'чужой секрет: ничего');
check((await q(`select public.lm_khabar_rv($1, $2, '{"body":"xxxxxxxxxxxxxx"}') r`, [SECRET, a]))[0].r === null, 'опубликованную не трогает');

await db.end();
console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
