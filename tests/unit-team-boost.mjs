// «Команда: доверие, навыки, связи, польза» (08.12.2026) against local Postgres lmtest (supabase/team-boost.sql loaded).
// Fakes Supabase REST through the local base and Claude through api.anthropic.com. Checks:
//   Хабар's trust (what goes out by itself, what always waits), «Связи» (auto tasks: switch, 3 a day, once a week per
//   occasion; the server answers a task as the owner through lm_team_owner_call), «Польза за неделю» (marks, saved week).
// Run: PUSH_SECRET=test-secret-kh ANTHROPIC_API_KEY=x PG_NM=/tmp/nm/node_modules node tests/unit-team-boost.mjs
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
let claude = [];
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
    claude.push(body);
    return json({ id: 'm', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: 'Проверил: ключ NOWPayments задан, оплаты проходят.' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 } });
  }
  return new Response('', { status: 404 });
};

// ---------- trust ----------
console.log('Доверие Хабара');
const { whyAsk, goesAt, trustCron } = await import('../api/_trust.js');
const good = { kind: 'news', tag: 'culture', body: 'Казань: новая мечеть на 2000 человек открылась в центре\nТекст', en: 'e'.repeat(60), mean: 'м'.repeat(50), srcs: [{ n: 'a', u: 'https://a' }, { n: 'b', u: 'https://b' }], link: { u: '/mosques' }, official: false };
check(whyAsk(good, { lvl: 'hour' }) === '', 'обычная новость может выйти сама');
check(/помощ/.test(whyAsk({ ...good, tag: 'help' }, { lvl: 'hour' })), 'помощь и деньги всегда ждут');
check(/войн/i.test(whyAsk({ ...good, body: 'Обстрел города: погибли люди\nТекст' }, { lvl: 'hour' })), 'войны и погибшие ждут');
check(/источник/.test(whyAsk({ ...good, srcs: [good.srcs[0]] }, { lvl: 'hour' })), 'один источник ждёт');
check(whyAsk({ ...good, srcs: [good.srcs[0]], official: true }, { lvl: 'hour' }) === '', 'официальный источник один: может выйти');
check(/Рашид/.test(whyAsk({ ...good, link: null }, { lvl: 'hour' })), 'проверка Рашида с ⚠ ждёт');
check(whyAsk({ ...good, tag: 'help' }, { lvl: 'hour', ask: { help: false } }) === '', 'исключение можно выключить');
const made = new Date(Date.now() - 30 * 60000).toISOString();
check(goesAt({ ...good, id: 1, created: made }, { lvl: 'ask' }, '2026-12-08') === 0, '«Всегда спрашивать»: ничего само');
check(goesAt({ ...good, id: 1, created: made }, { lvl: 'hour' }, '2026-12-08') === Date.parse(made) + 3600000, '«Через час»: через час после прихода');
check(goesAt({ ...good, id: 1, created: made }, { lvl: 'hour', stop: '2026-12-08' }, '2026-12-08') === 0, '«Остановить всё на сегодня»');
check(goesAt({ ...good, id: 1, created: made }, { lvl: 'hour', stop_ids: [1] }, '2026-12-08') === 0, 'остановленная одна');

await q(`delete from khabar_items where k like 'tb-%'`);
await q(`update khabar_cfg set cfg = cfg || '{"hired": true, "off": false, "trust": {"lvl": "hour"}}'::jsonb where id = 1`);
const ins = (k, tag, body, ago, srcs = 2) => q(`insert into khabar_items(day, kind, tag, body, en, mean, srcs, official, link, status, k, created)
  values (current_date, 'news', $1, $2, $3, $4, $5::jsonb, false, '{"l":"x","u":"/mosques"}'::jsonb, 'draft', $6, now() - $7::interval) returning id`,
  [tag, body, 'e'.repeat(60), 'м'.repeat(50), JSON.stringify(good.srcs.slice(0, srcs)), k, ago]).then((r) => r[0].id);
const a1 = await ins('tb-1', 'culture', 'Казань: новая мечеть на 2000 человек открылась в центре\nТекст', '2 hours');
const a2 = await ins('tb-2', 'help', 'Сбор помощи пострадавшим от наводнения в Пакистане\nТекст', '2 hours');
const a3 = await ins('tb-3', 'culture', 'Стамбул: реставрация старой мечети завершилась к зиме\nТекст', '10 minutes');
const r1 = await trustCron(SECRET);
const st = Object.fromEntries((await q(`select id, status, meta->>'auto' auto from khabar_items where id = any($1)`, [[a1, a2, a3]])).map((x) => [x.id, x]));
check(r1 === 'trust: out 1' && st[a1].status === 'published' && st[a1].auto === 'true', `спокойная новость через час вышла сама (${r1})`);
check(st[a2].status === 'draft', 'сбор помощи ждёт тебя');
check(st[a3].status === 'draft', 'свежая (10 мин) ещё ждёт часа');
await q(`update khabar_cfg set cfg = jsonb_set(cfg, '{trust,lvl}', '"ask"') where id = 1`);
check(await trustCron(SECRET) === 'trust: ask', '«Всегда спрашивать»: сервер ничего не публикует');

// ---------- links ----------
console.log('Связи');
await q(`delete from rashid_kv where k = 'tasks'`);
await q(`update hakim_settings set s = s - 'links' where id = 1`);
const { linkTask } = await import('../api/_link_task.js');
const add = (k, key) => linkTask(SECRET, k, { t: `Задача ${k} ${key}`, why: 'тест', key });
check(await add('amin_hakim', 'm1') === true, 'Амин → Хаким: задача поставлена');
check(await add('amin_hakim', 'm1') === false, 'тот же повод второй раз не ставится');
check(await add('amin_hakim', 'm2') && await add('amin_hakim', 'm3'), 'ещё две за день');
check(await add('amin_hakim', 'm4') === false, 'четвёртая за день от Амина не ставится');
check(await add('muhtasib_katiba', 'x') === false, 'Мухтасиб → Катиба выключен по умолчанию');
await q(`update hakim_settings set s = s || '{"links": {"fb_hakim": false}}'::jsonb where id = 1`);
const tasks0 = (await q(`select v from rashid_kv where k = 'tasks'`))[0]?.v?.list || [];
check(tasks0.length === 3 && tasks0.every((x) => x.from === 'amin:auto' && x.to === 'hakim' && x.st === 'ok' && x.link), `в списке 3 задачи Хакиму от «amin:auto» (${tasks0.length})`);

// the server answers a task as the owner (lm_team_owner_call)
const iso = new Date(Date.now() - 20 * 60000).toISOString();
const tk = { id: 'tbk1', to: 'khazin', t: 'Подключена ли оплата криптой?', why: '', st: 'ok', at: iso, sent: iso, from: 'chat:khazin' };
await q(`update rashid_kv set v = jsonb_build_object('list', $1::jsonb) where k = 'tasks'`, [JSON.stringify([tk])]);
await q(`update hakim_settings set s = s || '{"links": {}}'::jsonb where id = 1`);
const { linksAnswer } = await import('../api/_links.js');
claude = [];
const ra = await linksAnswer(SECRET, null);
const after = (await q(`select v from rashid_kv where k = 'tasks'`))[0].v.list.find((x) => x.id === 'tbk1');
check(/^answered khazin/.test(ra), `ответ без входа владельца (${ra})`);
check(after?.st === 'done' && /NOWPayments/.test(after.ans || ''), 'ответ Хазина сохранён в задаче, задача закрыта');
check(claude.length === 1 && /YOUR DATA/.test(JSON.stringify(claude[0].system)), 'Хазин отвечал со своими данными (прочитаны от имени владельца)');
check(await linksAnswer(SECRET, null) === 'none', 'отвеченную задачу второй раз не трогает');
await q(`update hakim_settings set s = s || '{"links": {"answer": false}}'::jsonb where id = 1`);

// ---------- week ----------
console.log('Польза за неделю');
const { marks, teamUse } = await import('../api/_team_use.js');
const rows = marks({ from: '2026-11-30', to: '2026-12-06', cost: { khabar: 1.1, 'rashid-geo': 2, rashid: 3.2 },
  khabar: { published: 16, views: 1240, dua: 38, opens: 21, auto: 4 }, katiba: { published: 9, views: 300, opens: 32 }, bashir: { found: 11, done: 0 },
  amin: { letters: 4, people: 0 }, muhtasib: { cases: 0 }, hakim: { red: 3, yellow: 2, closed: 4 }, khazin: { payments: 0 }, khadija: { items: 20, seen: 5 }, tasks: [] });
const by = Object.fromEntries(rows.map((r) => [r.id, r]));
check(by.khabar.mark === 'use' && by.khabar.usd === 1.1, 'Хабар: польза, $1.10');
check(by.rashid.usd === 5.2, 'Рашид: расходы всех его частей вместе ($5.20)');
check(by.bashir.mark === 'low' && /ответил 0/.test(by.bashir.line), 'Башир: мало толку, 0 ответов');
check(by.amin.mark === 'low' && by.muhtasib.mark === 'idle', 'Амин мало толку, Мухтасиб простаивает');
const v = await teamUse(SECRET, '2026-12-07');
const saved = (await q(`select v from rashid_kv where k = 'use:2026-12-07'`))[0]?.v;
check(v && saved && saved.rows.length === 9 && /Неделя 30\.11–06\.12/.test(saved.head), `неделя сохранена: «${saved?.head?.slice(0, 80)}»`);
await q(`delete from rashid_kv where k like 'use:%'`);
await q(`delete from khabar_items where k like 'tb-%'`);

await db.end();
console.log(fails ? `FAILS: ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
