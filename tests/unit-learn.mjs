// «Обучение» (api/_learn.js + supabase/learn.sql): cutting text into pieces, reading a web page, the block every model
// call of an assistant gets, and the whole «add → read → propose → accept → at work» path against local Postgres.
// Needs lmtest with admin.sql, hakim.sql, team.sql, learn.sql and push_secret 'S3'; the owner owner@test.lm is super.
// Run: NODE_PATH=/tmp/nm/node_modules node tests/unit-learn.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const db = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
await db.connect();
process.env.PUSH_SECRET = 'S3';

let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

// Supabase RPC → local Postgres (claims from a fake token «h.<base64 claims>.s»), web pages faked.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const OWNER = `h.${b64({ sub: '11111111-1111-4111-a111-111111111111', email: 'owner@test.lm', role: 'authenticated' })}.s`;
const STRANGER = `h.${b64({ sub: '22222222-1111-4111-a111-111111111111', email: 'x@test.lm', role: 'authenticated' })}.s`;
const PAGES = {
  'https://example.org/guide': { type: 'text/html; charset=utf-8', body: '<html><head><title>Guide &amp; rules</title><script>var x=1</script></head><body><nav>Menu Home</nav><main><h1>How to write titles</h1><p>Keep the title under 60 characters.</p><p>Link to 2&ndash;3 older articles &laquo;inside&raquo; the site.</p>' + '<p>More text here about titles and internal links.</p>'.repeat(40) + '</main><footer>(c) 2026</footer></body></html>' },
  'https://example.org/file.pdf': { type: 'application/pdf', body: '%PDF' },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => {
  const u = String(url);
  if (u.includes('/rest/v1/rpc/')) {
    const fn = u.split('/').pop();
    const args = JSON.parse(opt.body || '{}');
    const auth = (opt.headers?.Authorization || '').replace('Bearer ', '');
    const claims = auth.startsWith('h.') ? JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()) : null;
    const t = (await db.query(`select proargnames n, (select array_agg(format_type(t, null) order by i) from unnest(proargtypes) with ordinality u(t, i)) t from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname='public' and proname=$1`, [fn])).rows[0];
    const ty = {}; (t?.n || []).forEach((n, i) => { ty[n] = t.t[i]; });
    const keys = Object.keys(args);
    const vals = keys.map((k) => (args[k] == null ? null : typeof args[k] === 'object' ? (ty[k]?.endsWith('[]') ? `{${args[k].join(',')}}` : JSON.stringify(args[k])) : String(args[k])));
    try {
      await db.query('begin');
      await db.query(`set local role ${claims ? 'authenticated' : 'anon'}`);
      await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || { role: 'anon' })]);
      const r = await db.query(`select to_json(public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}::${ty[k] || 'text'}`).join(', ')})) r`, vals);
      await db.query('commit');
      return new Response(JSON.stringify(r.rows[0].r), { status: 200 });
    } catch (e) { await db.query('rollback'); return new Response(e.message, { status: 400 }); }
  }
  if (PAGES[u]) return new Response(PAGES[u].body, { status: 200, headers: { 'content-type': PAGES[u].type } });
  if (u.startsWith('https://example.org/')) return new Response('nope', { status: 404 });
  return realFetch(url, opt);
};

const L = await import('../api/_learn.js');

console.log('pieces');
{
  const text = '\n[стр. 1]\nПервый абзац про заголовки.\n\nВторой абзац.\n[стр. 2]\n' + 'Длинный абзац о ссылках внутри сайта. '.repeat(120) + '\n\nКороткий в конце.';
  const c = L.chunk(text);
  check(c.length >= 3, `cut into ${c.length} pieces`);
  check(c[0].page === 1 && c[c.length - 1].page === 2, 'pages kept from «[стр. N]»');
  check(c.every((x) => x.body.length <= 2300), 'no piece is too long');
  check(!c.some((x) => x.body.includes('[стр.')), 'page marks are not in the text');
  const r = L.forReading(c, 1500);
  check(r.part && r.text.length < 5000, 'a long material is read in spread parts');
}

console.log('web page');
{
  const p = L.htmlText(PAGES['https://example.org/guide'].body);
  check(p.title === 'Guide & rules', `title «${p.title}»`);
  check(p.text.includes('## How to write titles') && p.text.includes('«inside»') && p.text.includes('2–3'), 'headings and entities');
  check(!/Menu Home|var x|\(c\) 2026/.test(p.text), 'no menu, scripts, footer');
  let e = ''; try { await L.readLink('https://example.org/file.pdf'); } catch (x) { e = x.message; }
  check(e === 'pdf', 'a PDF link asks for the file');
  e = ''; try { await L.readLink('http://localhost:3000/x'); } catch (x) { e = x.message; }
  check(e === 'link', 'local addresses are refused');
}

console.log('the owner adds and the assistant reads');
await db.query(`delete from learn_docs`);
await db.query(`delete from learn_rules`);
const calls = [];
const client = { messages: { create: async (p) => {
  calls.push(p);
  const kind = /BAD example/.test(p.messages[0].content) ? 'bad' : 'x';
  const json = kind === 'bad'
    ? { title: 'Кликбейт', understood: ['Ильгизу не нравится злость в заголовках'], rules: [{ t: 'Никогда «шок» и «в ярости» в заголовке', kind: 'never', page: 0 }], doubt: '' }
    : { title: 'Guide', understood: ['Заголовок короткий', 'Ссылки на старые статьи'], rules: [{ t: 'Заголовок до 60 знаков', kind: 'do', page: 0 }, { t: 'Каждая статья ссылается на 2–3 старые', kind: 'do', page: 0 }, { t: 'Ключевое слово не чаще 3 раз', kind: 'do', page: 0 }], doubt: '' };
  return { model: p.model, usage: { input_tokens: 2000, output_tokens: 300 }, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(json) }] };
} } };
const res = () => { const o = { code: 0, body: null, status(c) { o.code = c; return o; }, json(b) { o.body = b; return o; } }; return o; };

let r = res();
await L.learnOwner(r, { act: 'add', agent: 'rashid', kind: 'link', src: 'https://example.org/guide' }, STRANGER, client);
check(r.code === 403, 'not the owner: refused');

r = res();
await L.learnOwner(r, { act: 'add', agent: 'rashid', kind: 'link', src: 'https://example.org/guide' }, OWNER, client);
check(r.code === 200 && r.body.ok && r.body.rules.length === 3, `link read, ${r.body?.rules?.length} rules proposed`);
check(calls[0].model === 'claude-sonnet-5-5', 'Рашид reads on Sonnet (08.12: Opus only for weekly reports)');
check(String(calls[0].system).includes('WHAT YOU REALLY CAN DO'), 'the reader knows what Рашид really can do');
check(calls[0].output_config?.format?.type === 'json_schema', 'structured output');
const linkId = r.body.id;

r = res();
await L.learnOwner(r, { act: 'add', agent: 'khabar', kind: 'bad', text: 'ШОК! Мусульмане Европы в ярости из-за…', why: 'Кликбейт и злость. Мы спокойные.' }, OWNER, client);
check(r.code === 200 && r.body.rules[0].kind === 'never', 'a bad example becomes a «never» rule');
check(calls[1].model === 'claude-sonnet-5-5' && calls[1].messages[0].content.includes('Кликбейт и злость'), 'Хабар reads on Sonnet with the owner\'s «why»');

r = res();
await L.learnOwner(r, { act: 'add', agent: 'rashid', kind: 'link', src: 'https://example.org/file.pdf' }, OWNER, client);
check(r.body.error === 'read' && /скачай/.test(r.body.say), 'a PDF link: a clear message');

const doc = (await db.query('select * from learn_docs where id=$1', [linkId])).rows[0];
check(doc.status === 'ready' && doc.title.startsWith('Guide') && doc.summary.length === 2 && Number(doc.cost) > 0, 'saved: ready, title, summary, cost');
const props = (await db.query(`select id, t from learn_rules where doc_id=$1 and status='prop' order by id`, [linkId])).rows;
check(props.length === 3, 'three proposals wait for «Принять»');

console.log('at work: nothing before «Принять», then the rules and the pieces');
let p = await L.withLearn('rashid', { model: 'x', system: 'You are Рашид.', messages: [{ role: 'user', content: 'Проверь статью: заголовок и internal links' }] });
check(Array.isArray(p.system) && p.system[1].text.includes('Passages') && !p.system[1].text.includes('Rules (Ильгиз'), 'before «Принять»: only the passages, no rules');
await db.query(`update learn_rules set status='on' where id = any($1)`, [[props[0].id, props[1].id]]);
await db.query(`delete from learn_rules where id=$1`, [props[2].id]);
p = await L.withLearn('rashid', { model: 'x', system: 'You are Рашид.', messages: [{ role: 'user', content: 'Проверь статью: заголовок и internal links' }] });
const block = p.system[1].text;
check(block.includes('Заголовок до 60 знаков') && block.includes('2–3 старые') && !block.includes('Ключевое слово'), 'only accepted rules work');
check(block.includes('📘') && block.includes('Never put such marks'), 'names sources to the owner, never in public texts');
const kh = await L.withLearn('khabar', { model: 'x', system: [{ type: 'text', text: 'You are Хабар.', cache_control: { type: 'ephemeral' } }], messages: [{ role: 'user', content: 'Новость о мечети в Роттердаме' }] });
check(kh.system.length === 2 && kh.system[0].cache_control && kh.system[1].text.includes('👎 BAD'), 'Хабар sees the bad example; the cached part stays first');
const none = await L.withLearn('katiba', { model: 'x', system: 'You are Катиба.', messages: [{ role: 'user', content: 'пост' }] });
check(none.system === 'You are Катиба.', 'an empty shelf changes nothing');
const app = await L.withLearn('app', { model: 'x', system: 'app', messages: [{ role: 'user', content: 'заголовок' }] });
check(app.system === 'app', 'the users\' assistant gets no team training');
await db.query(`insert into learn_rules(agent, t, kind, status) values ('all', 'Без слова «срочно»', 'never', 'on')`);
const sh = await L.withLearn('hq', { model: 'x', messages: [{ role: 'user', content: 'сводка' }] });
check(typeof sh.system === 'string' && sh.system.includes('НИКОГДА: Без слова «срочно»'), 'the shared folder reaches Хадиджа (src hq)');
process.env.PUSH_SECRET = 'wrong';
const safe = await L.withLearn('rashid', { model: 'x', system: 's', messages: [{ role: 'user', content: 'заголовок' }] });
check(safe.system === 's', 'a failure of the base never breaks the call');
process.env.PUSH_SECRET = 'S3';
const used = (await db.query('select used from learn_docs where id=$1', [linkId])).rows[0].used;
check(used >= 2, `pieces were given ${used} times`);

console.log('read again');
r = res();
await L.learnOwner(r, { act: 'read', id: linkId }, OWNER, client);
check(r.code === 200 && r.body.ok, 'read again works');
const after = (await db.query(`select status, count(*)::int n from learn_rules where doc_id=$1 group by status order by status`, [linkId])).rows;
check(after.find((x) => x.status === 'on')?.n === 2 && after.find((x) => x.status === 'prop')?.n === 3, 'working rules stay, new proposals come');

await db.end();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
