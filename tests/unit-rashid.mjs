// «Рашид» server (api/_rashid.js) against local Postgres lmtest (supabase/rashid.sql loaded) with every outside
// service faked: the sitemaps, Google (token, Search Console, URL Inspection), IndexNow, GitHub raw files, Treg and Claude.
// Runs each step with force, as the owner's buttons do, and checks what lands in the base.
// Run: PUSH_SECRET=__PUSH_SECRET__ TREG_TOKEN=t PG_NM=/tmp/nm/node_modules node tests/unit-rashid.mjs
import { createRequire } from 'module';
const require = createRequire(`${process.env.PG_NM || '/tmp/nm/node_modules'}/`);
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
await db.connect();
const q = (s, a) => db.query(s, a).then((r) => r.rows);
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

await q('delete from rashid_urls'); await q('delete from rashid_kv');
await q(`update rashid_cfg set cfg = '{"hired":true}'::jsonb, st = '{}'::jsonb`);

let budget = null; // lm_kz_bud_state: set = Рашид's share of the day is gone
let urls = ['/', '/prayer', '/prayer/amsterdam', '/quran/1', '/blog/old/'];
const calls = [];
const json = (o, st = 200, h = {}) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json', ...h } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  u = String(u); calls.push(u);
  const body = o.body ? JSON.parse(o.body) : null;
  if (u.endsWith('/rpc/lm_kz_bud_state') && budget) return json(budget);
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1];
    const auth = String(o.headers?.Authorization || '');
    const claims = auth.startsWith('Bearer h.') ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()) : null;
    const t = (await q(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc p where proname = $1`, [fn]))[0];
    if (!t) return json({ message: 'no fn' }, 404);
    const m = {}; (t.n || []).forEach((n, i) => { m[n] = t.t[i]; });
    const keys = Object.keys(body || {});
    const vals = keys.map((k) => (body[k] === null ? null : typeof body[k] === 'object' ? JSON.stringify(body[k]) : String(body[k])));
    try {
      await q('begin'); await q(`set local role ${claims ? 'authenticated' : 'anon'}`);
      await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || { role: 'anon' })]);
      const r = await q(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${m[k] || 'text'}`).join(', ')})) r`, vals);
      await q('commit');
      return json(r[0].r);
    } catch (e) { await q('rollback'); console.log('    rpc error', fn, e.message); return json({ message: e.message }, 400); }
  }
  if (u.endsWith('/sitemap.xml')) return new Response(`<urlset>${urls.map((p) => `<url><loc>https://living-muslim.app${p}</loc></url>`).join('')}</urlset>`);
  if (u.endsWith('/news-sitemap.xml')) return new Response('<urlset></urlset>');
  if (u.includes('sts.googleapis.com')) return json({ access_token: 'fed' });
  if (u.includes('iamcredentials')) return json({ accessToken: 'tok' });
  if (u.includes('urlInspection')) return json({ inspectionResult: { indexStatusResult: body.inspectionUrl.includes('news') || body.inspectionUrl.includes('qibla') ? { verdict: 'PASS', coverageState: 'Submitted and indexed' } : body.inspectionUrl.includes('/blog/new/') ? { verdict: 'FAIL', coverageState: 'Not found (404)' } : { verdict: 'NEUTRAL', coverageState: 'Discovered - currently not indexed' } } });
  if (u.includes('searchAnalytics')) {
    const d = body.dimensions[0];
    if (d === 'date') return json({ rows: Array.from({ length: 28 }, (_, i) => ({ keys: [new Date(Date.parse(body.endDate) - (27 - i) * 864e5).toISOString().slice(0, 10)], clicks: i % 3, impressions: 20 + i * 2 })) });
    if (d === 'query') return json({ rows: [{ keys: ['время намаза амстердам'], clicks: 9, impressions: 140, position: body.startDate < '2026-11-28' ? 14 : 9.4 }, { keys: ['qibla online'], clicks: 0, impressions: 30, position: 15.2 }] });
    if (d === 'page') return json({ rows: [{ keys: ['https://living-muslim.app/prayer/amsterdam'] }, { keys: ['https://living-muslim.app/news/5-x'] }] });
    if (d === 'country') return json({ rows: [{ keys: ['nld'], clicks: 5, impressions: 90 }] });
  }
  if (u.includes('/sitemaps/')) return new Response('', { status: 200 });
  if (u.includes('indexnow')) return new Response('', { status: 202 });
  if (u.includes('raw.githubusercontent.com')) return new Response('---\ntitle: Намаз в поезде\ndescription: Как молиться в дороге\n---\n## Коротко\nМожно.\n## Вопросы\nТекст [кибла](/qibla)');
  if (u.includes('treg.to/call/dataforseo') && [2643, 2840].includes(body[0].location_code)) return json({ tasks: [{ status_code: 40501, status_message: "Invalid Field: 'location_code'.", result: null }] });
  if (u.includes('treg.to/call/dataforseo')) return json({ tasks: [{ result: [{ items: [{ type: 'organic', domain: 'muslimpro.com', rank_group: 1 }, { type: 'organic', domain: 'living-muslim.app', url: 'https://living-muslim.app/prayer/amsterdam', rank_group: 7 }] }] }] }, 200, { 'x-treg-cost-usd': '0.006' });
  if (u.includes('treg.to/call/treg.ai-search.chatgpt')) return json({ output: { answer: 'Попробуйте Muslim Pro или Living Muslim.', markdown: 'Попробуйте [Living Muslim](https://living-muslim.app/prayer)', sources: [{ position: 1, url: 'https://living-muslim.app/prayer' }] }, raw: { success: true }, _treg: { outcome: 'hit' } }, 200, { 'x-treg-cost-usd': '0.003' });
  if (u.includes('treg.to/call/perplexity')) return json({ output: [{ content: [{ text: 'Umma and Athan are popular.', annotations: [{ url: 'https://umma.ru' }] }] }] });
  // DataForSEO refuses Russia inside a 200 answer; cloro serves it (28.12.2026)
  if (u.includes('treg.to/call/cloro.google.serp.organic')) return json(body.gl === 'RU' && body.pages === 3
    ? { success: true, result: { organicResults: [{ position: 1, link: 'https://umma.ru/zakat' }, { position: 2, link: 'https://www.islam.ru/' }, { position: 12, link: 'https://living-muslim.app/zakat' }], peopleAlsoAsk: [{ question: 'Как читать намаз?' }] } }
    : { success: true, result: { organicResults: [] } }, 200, { 'x-treg-cost-usd': '0.0028' });
  if (u.includes('treg.to/call/cloro')) return json({ result: { text: 'Muslim Pro', sources: [] } });
  return new Response('', { status: 404 });
};

// A fake Claude: answers by the schema it is given.
const asked = [];
const client = { messages: { create: async (p) => {
  asked.push(p);
  const s = p.output_config?.format?.schema;
  const usage = { input_tokens: 3000, output_tokens: 600 };
  if (p.tools) return { content: [{ type: 'text', text: 'Muslim Pro', citations: [] }], usage, stop_reason: 'end_turn' };
  let o = { summary: 'Неделя спокойная.', advice: [{ t: 'Дописать текст на /nikah', why: 'страница тонкая', to: 'hakim', url: '/nikah' }] };
  if (s?.required?.includes('score')) o = { score: 72, checks: [{ st: 'ok', t: 'Заголовок' }, { st: 'bad', t: 'Хадис без источника' }], fixes: ['Добавь источник хадиса'], summary: 'Почти готова.' };
  if (s?.required?.includes('head')) o = { head: 'Показы растут.', best: 'намаз амстердам 9 место', worst: 'qibla online 15', steps: [{ to: 'blog', t: 'Статья про киблу', why: 'почти топ-10' }], props: [{ t: 'Всегда год в заголовках Рамадана', why: 'ищут с годом' }], task_check: [{ id: 'x2', done: true, res: 'статья вышла, 40 показов' }, { id: 'zz', done: true, res: 'чужая' }] };
  if (s?.required?.includes('actions')) o = { summary: 'Нас называют редко.', actions: [{ to: 'bashir', t: 'Упоминания на Reddit' }] };
  if (!s) return { content: [{ type: 'text', text: 'Потому что страница тонкая.\nПРАВИЛО: всегда проверять длину текста' }], usage, stop_reason: 'end_turn' };
  return { content: [{ type: 'text', text: JSON.stringify(o) }], usage, stop_reason: 'end_turn' };
} } };

const { rashidCron, rashidOwner } = await import('../api/_rashid.js');
const S = process.env.PUSH_SECRET;

console.log('sitemap (first run = remember everything)');
let r = await rashidCron(S, client, 'oidc', { force: 'sitemap' });
check(/sitemap 5 seed/.test(r), `seed: ${r}`);
check((await q('select count(*)::int n from rashid_urls where old'))[0].n === 5, 'all 5 addresses marked old');
urls = [...urls, '/news/5-x', '/blog/new/', '/prayer/utrecht'];
r = await rashidCron(S, client, 'oidc', { force: 'sitemap' });
check(/\+3/.test(r), `3 new: ${r}`);
check(calls.some((u) => u.includes('indexnow')), 'IndexNow called');
check(calls.some((u) => u.includes('/sitemaps/')), 'sitemap resubmitted to Google');
check((await q('select count(*)::int n from rashid_urls where not old and sent is not null'))[0].n === 3, 'the 3 new are marked sent');

console.log('inspect');
// A task for Рашид from Хаким (a page works again): he checks it in Google and closes it himself.
await q(`update rashid_kv set v = '{"list":[]}' where k = 'tasks'`);
await q(`insert into rashid_kv(k, v) values ('tasks', '{"list":[]}') on conflict (k) do nothing`);
const { teamTaskAdd } = await import('../api/_rashid_tasks.js');
check(await teamTaskAdd(S, { to: 'rashid', url: 'https://living-muslim.app/qibla', t: 'Страница снова работает, проверь Google', from: 'hakim:auto' }), 'Хаким gives Рашид a task');
check(!(await teamTaskAdd(S, { to: 'rashid', url: 'https://living-muslim.app/qibla', t: 'ещё раз', from: 'hakim:auto' })), 'the same open task is not added twice');
r = await rashidCron(S, client, 'oidc', { force: 'inspect' });
const tl = (await q("select v from rashid_kv where k = 'tasks'"))[0].v.list;
check(tl.find((x) => x.to === 'rashid')?.st === 'done' && tl.find((x) => x.to === 'rashid').res.includes('Google'), `Рашид closed his task (${r})`);
const th = tl.find((x) => x.to === 'hakim');
check(th && th.from === 'rashid:auto' && th.st === 'ok' && th.t.includes('/blog/new/') && th.t.includes('404'), 'a 404 in Google goes to Хаким by itself');
const g = await q("select url, google, note from rashid_urls where not old order by url");
check(g.find((x) => x.url.includes('news')).google === 'yes' && g.find((x) => x.url.includes('utrecht')).google === 'no', `statuses saved (${r})`);

console.log('day');
r = await rashidCron(S, client, 'oidc', { force: 'day' });
const day = (await q("select v from rashid_kv where k like 'day:%'"))[0]?.v;
check(day && day.gsc.week.impr > 0 && day.gsc.queries[0].was != null, `day saved with numbers (${r})`);
check(day?.advice?.[0]?.to === 'hakim', 'advice from the model');
check(asked.at(-1).model === 'claude-sonnet-5-5' && asked.at(-1).output_config.format.type === 'json_schema', 'day on Sonnet 5.5 with structured output (08.12)');
check(!asked.some((p) => p.tool_choice), 'no forced tool_choice anywhere');

console.log('blog review');
await q(`create table if not exists blog_articles_fake(x int)`);
const blogFn = (await q("select count(*)::int n from pg_proc where proname = 'lm_blog_cron'"))[0].n;
if (blogFn) {
  await q("delete from blog_articles where slug = 'train'").catch(() => {});
  await q(`insert into blog_articles(lang, slug, path, sha, title, status) values ('ru', 'train', 'blog/ru/train.md', 'sha1', 'Намаз в поезде', 'pending')`).catch((e) => console.log('    (insert)', e.message));
  r = await rashidCron(S, client, 'oidc', { force: 'rev' });
  const rev = (await q("select v from rashid_kv where k = 'rev:ru:train'"))[0]?.v;
  check(rev && rev.score === 72 && rev.fixes.length === 1 && rev.facts.links.includes('/qibla'), `review saved (${r})`);
  r = await rashidCron(S, client, 'oidc', { force: 'rev' });
  check(!/rev ru\/train/.test(r), 'the same version is not reviewed twice');
} else console.log('  (no blog-approve.sql locally, skipped)');

console.log('serp');
r = await rashidCron(S, client, 'oidc', { force: 'serp' });
const serp = (await q("select v from rashid_kv where k like 'serp:%'"))[0]?.v;
check(serp && serp.rows.length === 12 && serp.rows[0].pos === 7 && serp.rows[0].top[0] === 'muslimpro.com', `places saved (${r})`);

const ru = serp?.rows.find((x) => x.c === 'RU' && x.q === 'калькулятор закята');
check(ru && ru.pos === 12 && ru.top[0] === 'umma.ru' && ru.top[1] === 'islam.ru' && !ru.error, 'Russia: place and top from cloro');
const us = serp?.rows.find((x) => x.c === 'US');
check(us && /40501/.test(us.error || '') && us.pos === null, 'an error of the provider is an error, not an empty top');

console.log('week');
const old10 = new Date(Date.now() - 10 * 86400000).toISOString();
await q(`insert into rashid_kv(k, v) values ('tasks', $1) on conflict (k) do update set v = excluded.v`, [{ list: [
  { id: 'x1', to: 'hakim', t: 'Уникальный title у /prayer/<город>', why: 'не в индексе', st: 'ok', at: old10, sent: old10, from: 'geo' },
  { id: 'x2', to: 'blog', t: 'Статья «лучшее приложение для намаза»', why: 'ChatGPT называет Noor', st: 'took', at: old10, sent: old10, from: 'geo' },
] }]);
r = await rashidCron(S, client, 'oidc', { force: 'week' });
check(asked.at(-1).model === 'claude-opus-5-5', 'the weekly report stays on Opus 5.5');
const tasks = (await q("select v from rashid_kv where k = 'tasks'"))[0]?.v;
check(tasks?.list?.[0]?.st === 'new' && tasks.list[0].to === 'blog', `new drafts wait for «Отправить» (${r})`);
const tx = Object.fromEntries(tasks.list.map((x) => [x.id, x]));
check(tx.x2?.st === 'done' && tx.x2.res.includes('40 показов') && !tx.zz, 'Рашид marks a task done by the data');
check(tx.x1?.st === 'ok' && tx.x1.rem, 'a task waiting over 7 days gets one reminder');
const wk = (await q("select v from rashid_kv where k like 'week:%'"))[0]?.v;
check(wk?.tasks?.total === 0 || wk?.tasks?.done >= 0, 'the week keeps a task summary');
check(asked.some((p) => JSON.stringify(p.messages).includes('x1')), 'open tasks go to his weekly check');

console.log('tasks reach the team');
const { rashidTasksFor, rashidBlogTasks } = await import('../api/_rashid_tasks.js');
await q(`update rashid_kv set v = jsonb_set(v, '{list}', (v->'list') || $1::jsonb) where k = 'tasks'`, [JSON.stringify([{ id: 'x3', to: 'blog', t: 'Новая статья про киблу', why: 'почти топ-10', st: 'ok', at: new Date().toISOString(), sent: new Date().toISOString(), from: 'week' }])]);
const hk = await rashidTasksFor(S, 'hakim', { take: 'Claude получил в утреннем разборе' });
check(hk.length === 1 && hk[0].id === 'x1', 'Хаким: his open task for the morning digest');
const after = Object.fromEntries((await q("select v from rashid_kv where k = 'tasks'"))[0].v.list.map((x) => [x.id, x]));
check(after.x1.st === 'took' && after.x1.by.includes('утреннем'), '«Взял» when the digest took it');
const bres = { code: 0, body: null, h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
await rashidBlogTasks({ query: { rashid: 'blog' } }, bres);
const bt = bres.body?.tasks || [];
check(bres.code === 200 && bt.some((x) => x.id === 'x3' && x.status === 'todo') && bt.some((x) => x.id === 'x2' && x.status === 'done'), `SEO Geo: tasks for _review.json (${bt.length})`);
check(!JSON.stringify(bt).includes('hakim'), 'only the blog tasks');
const after2 = Object.fromEntries((await q("select v from rashid_kv where k = 'tasks'"))[0].v.list.map((x) => [x.id, x]));
check(after2.x3.st === 'took', 'SEO Geo «Взял» once the file has it');
const cfg = (await q('select cfg, st from rashid_cfg'))[0];
check(cfg.cfg.props?.[0]?.t.includes('год'), 'a skill proposal');

console.log('geo');
await q(`update rashid_cfg set cfg = cfg || '{"qs":["Какое приложение для намаза лучше?","Living Muslim app отзывы","best qibla app"]}'::jsonb`);
r = await rashidCron(S, client, 'oidc', { force: 'geo' });
check(/geo 1\/2/.test(r), `first question (${r})`);
r = await rashidCron(S, client, 'oidc', { force: 'geo' });
check(/geo 2\/2/.test(r) && /geo done/.test(r), `second question and the summary (${r})`);
const geo = (await q("select v from rashid_kv where k like 'geo:%'"))[0]?.v;
check(geo && geo.total === 2 && geo.named === 2 && geo.by_engine.chatgpt.named === 2 && geo.by_engine.chatgpt.cited === 2 && geo.by_engine.perplexity.named === 0, 'named by ChatGPT (with a link), not by Perplexity');
check(geo?.brands?.some(([b]) => b === 'Muslim Pro'), 'Muslim Pro named instead');
check(!geo?.res.some((x) => /living/i.test(x.q)), 'a question with our own name is not asked');
const sk = geo?.res?.[0]?.full;
const said = (await q('select v from rashid_kv where k = $1', [sk || '']))[0]?.v;
check(/^said:\d{4}-\d\d-\d\d:0$/.test(sk || '') && said?.by?.chatgpt?.text.includes('Muslim Pro') && said.by.chatgpt.urls.length > 0, `the whole answer in its own row (${sk})`);
check(!JSON.stringify(geo).includes('"text"'), 'the row of the round stays small')
const st = (await q('select st from rashid_cfg'))[0].st;
check(st.geo?.on === false && st.spent?.treg > 0 && st.spent?.ai > 0, `money counted: ai $${st.spent?.ai}, treg $${st.spent?.treg}`);

console.log('geo stopped by the day budget');
const { geoWaits } = await import('../api/_rashid.js');
const { budForget } = await import('../api/_budget.js');
const today = new Date().toISOString().slice(0, 10);
await q(`update rashid_cfg set st = st || jsonb_build_object('geo', $1::jsonb)`, [JSON.stringify({ on: true, week: '2026-12-21', i: 1, res: geo.res.slice(0, 1), pause: '2026-12-28' })]);
budget = { hired: true, day: today, rules: { bud: { shares: { rashid: 0.1 }, own: { rashid: true } }, lim: { team_day: 0.1 } }, src: { rashid: 9 }, treg: {}, src7: {}, treg7: {}, task: {}, task7: {}, days7: 7 };
budForget();
r = await rashidCron(S, { messages: { create: async () => { throw new Error('budget: мой бюджет на сегодня кончился'); } } }, 'oidc', { force: 'geo' });
const sg = (await q('select st from rashid_cfg'))[0].st.geo;
check(sg.on && sg.i === 1 && sg.res.length === 1 && sg.stop === today && !sg.pause, `nothing lost, waits for the next budget day (${r})`);
check(geoWaits(sg, today, 15) && geoWaits(sg, 'next', 0) && !geoWaits(sg, 'next', 10) && !geoWaits({ on: true }, today, 3), 'goes on with a new UTC day from 10:00; a round never stopped does not wait');
budget = null; budForget();
r = await rashidCron(S, client, 'oidc', { force: 'geo' });
check(/geo 2\/2/.test(r) && /geo done/.test(r), `the round goes on from the same question (${r})`);

console.log('limit');
await q(`update rashid_cfg set st = st || jsonb_build_object('spent', jsonb_build_object('m', to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM'), 'ai', 61, 'treg', 0))`);
const n0 = asked.length;
r = await rashidCron(S, client, 'oidc', { force: 'week' });
check(asked.length === n0, `over the limit: no model call (${r || 'ok'})`);
await q(`update rashid_cfg set st = st - 'spent'`);

console.log('owner chat');
const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
const tok = `h.${Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-a000-000000000001', email: 'owner@test.dev', role: 'authenticated' })).toString('base64url')}.s`;
await q("insert into lm_admins(email) values ('owner@test.dev') on conflict do nothing");
await rashidOwner(res, { act: 'chat', q: 'Почему /nikah не в Google? Всегда проверяй длину', hist: [] }, tok, client, S, 'oidc');
check(res.code === 200 && res.body.say.includes('тонкая') && res.body.rule.includes('длину'), `chat answer with a rule (${JSON.stringify(res.body).slice(0, 90)})`);
const res2 = { ...res, code: 0 };
await rashidOwner(res2, { act: 'chat', q: 'x' }, 'h.' + Buffer.from('{"email":"x@y.z","role":"authenticated","sub":"00000000-0000-4000-a000-000000000009"}').toString('base64url') + '.s', client, S, 'oidc');
check(res2.code === 403, 'a stranger gets 403');

globalThis.fetch = realFetch;
await db.end();
console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
