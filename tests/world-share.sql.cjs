// The database part of «Всему миру» (supabase/world-share.sql) without a browser.
// Run: local Postgres lmtest with supabase/*.sql incl. world-share.sql, then node tests/world-share.sql.cjs
// (on a base where no e2e has run: they leave their settings; LM_DB=<base> chooses another one)
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const f = async (fn, ...a) => (await q(`select to_json(public.${fn}(${a.map((x, i) => `$${i + 1}${typeof x === 'object' && x !== null ? '::jsonb' : ''}`).join(',')})) r`, a.map((x) => (typeof x === 'object' && x !== null ? JSON.stringify(x) : x))))[0].r;
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
    await q(`insert into lm_config(key, val) values ('push_secret', 's3') on conflict (key) do update set val = 's3'`);
    await q(`insert into mh_cfg(id, cfg) values (1, '{}') on conflict (id) do nothing`);
    const P = {}; for (const x of ['a', 'b', 'c', 'd', 's']) P[x] = await f('lm_register', x.toUpperCase());
    await q(`update users set gender = case when name = 'S' then 'f' else 'm' end`);
    const as = (x, fn, ...a) => f(fn, P[x].uid, P[x].token, ...a);
    const ago = (id, h) => q(`update user_posts set created = now() - make_interval(hours => $2), decided = now() - make_interval(hours => $2) where id = $1`, [id, h]);
    const pub = (id) => f('lm_upost_auto_set', 's3', id, 'ok', '');
    const feed = async (x, sort = 'top') => (await as(x, 'lm_world_feed', '', sort, 40)).posts;

    let r = await as('a', 'lm_upost_new', 'Делюсь радостью', [], true, [], { cc: 'nl' });
    ok(r.r === 'ok' && r.status === 'review', 'a post for the world waits for the check'); const p1 = r.id;
    ok((await feed('b')).length === 0, 'nobody sees it before');
    let due = await f('lm_upost_auto_due', 's3', p1);
    ok(due.posts.length === 1 && !due.rich.length && !due.arts.length, 'a plain post goes to the plain list, the country does not matter');
    ok(await pub(p1), 'passed'); r = await feed('b');
    ok(r.length === 1 && r[0].cc === 'nl' && r[0].views === null && r[0].ans === null, 'everyone sees it with the country; the numbers are only for the author');

    // hearts and words
    r = await as('b', 'lm_upost_react', p1, '♥'); ok(r.hm && r.w === null && r.my === '♥' && r.rx['♥'] === 1, 'a heart');
    r = await as('b', 'lm_upost_react', p1, '🤲'); ok(r.hm && r.w === '🤲' && r.my === '🤲' && r.rx['🤲'] === 1 && r.rx['♥'] === 1, 'a word next to the heart');
    r = await as('b', 'lm_upost_react', p1, '✨'); ok(r.w === '✨' && !r.rx['🤲'], 'another word instead of the first');
    r = await as('b', 'lm_upost_react', p1, '♥'); ok(!r.hm && r.w === '✨', 'the heart is taken back, the word stays');
    ok((await q(`select count(*)::int n from soc_notes`))[0].n === 1, 'one note for the author');
    r = await as('b', 'lm_upost_react', p1, '✨'); ok(r.w === null && (await q(`select count(*)::int n from soc_notes`))[0].n === 0, 'nothing left, no note');
    await as('b', 'lm_upost_react', p1, '🤲'); await as('c', 'lm_upost_react', p1, '♥'); await as('c', 'lm_soc_add', 'u', p1, 'Амин', null);
    await q(`update soc_comments set status = 'ok'`);
    r = await as('a', 'lm_soc_who', p1); ok(r.length === 2 && r[0].by === 'B' && r[0].w === '🤲' && r[1].h && r[1].w === null, '«Кто ответил»: words first');
    ok(await as('b', 'lm_soc_who', p1) === null, '«Кто ответил» is not for others');
    ok(await as('b', 'lm_upost_seen', [p1, 'x', 999999]) && await as('b', 'lm_upost_seen', [p1]) && await as('a', 'lm_upost_seen', [p1]) && await as('s', 'lm_upost_seen', [p1]), 'seen');
    r = (await feed('a'))[0]; ok(r.views === 2 && r.ans === 2 && r.lk.length === 2, 'the author: 2 saw, 2 answered, himself not counted');

    // the old hearts move
    await q(`update user_posts set reacts = jsonb_build_object($2::text, '♥') where id = $1`, [p1, P.d.uid]);
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../supabase/world-share.sql'), 'utf8');
    await D.query(sql); r = (await feed('d'))[0]; ok(r.hm && r.w === null && r.rx['♥'] === 1, 'a heart given before stays a heart; the file runs again');

    // articles
    const long = 'Мы начали с трёх аятов. '.repeat(400).trim();
    ok((await as('a', 'lm_upost_new', long, [], true, [], { art: true })).r === 'article', 'an article needs a title');
    ok((await as('a', 'lm_upost_new', long, [], true, [], {})).r === 'long' && (await as('a', 'lm_upost_new', long + long, [], true, [], { art: true, t: 'Х' })).r === 'long', '1 000 and 10 000');
    ok((await as('a', 'lm_upost_new', long, [], true, [], { art: true, t: 'Пиши t.me/xx' })).r === 'link', 'no links in the title');
    r = await as('a', 'lm_upost_new', long, [], true, [], { art: true, t: ' Как мы  учили суру ', cc: 'NL' }); const p2 = r.id;
    due = await f('lm_upost_auto_due', 's3', p2);
    ok(!due.posts.length && !due.rich.length && due.arts[0].body.length === long.length, 'the old server code does not see an article, the new one gets it whole');
    await pub(p2); r = (await feed('b')).find((x) => x.id === p2);
    ok(r.t === 'Как мы учили суру' && r.body.length === 500 && r.cut && r.len === long.length && r.cc === null, 'the feed carries the beginning');
    ok((await as('b', 'lm_soc_open', 'u', p2, '')).post.body.length === long.length, 'the whole text when opened');
    await f('lm_upost_tr', 's3', p2, 'en:head', { t: 'x' }); ok((await f('lm_upost_tr', 's3', p2, 'en:head', null)).t === 'x' && await f('lm_upost_tr', 'no', p2, 'en', null) === null, 'a translation is kept, only for the server');
    ok(!(await as('b', 'lm_upost_article', p2, 'Чужое', long)) && !(await as('a', 'lm_upost_article', p2, 'Т', 'мало')), 'only the author edits, and not to nothing');
    ok(await as('a', 'lm_upost_article', p2, 'Новый заголовок', long) && (await feed('b')).every((x) => x.id !== p2) && await f('lm_upost_tr', 's3', p2, 'en:head', null) === null, 'an edited article is checked again, the old translation goes');
    await pub(p2);

    // sharing
    const sh = (x, all = true) => as(x, 'lm_upost_new', '', [], all, [], { sh: { k: 'b', u: '/blog/umrah/', h: 'Чек-лист' } });
    for (const x of ['a', 'b', 'c']) await pub((await sh(x)).id);
    r = await feed('d'); ok(r.filter((x) => x.sh).every((x) => x.shn === 2), '«поделились ещё 2»');
    ok((await as('d', 'lm_blog_soc', ['/blog/umrah/']))['/blog/umrah/'].shn === 3, 'and at the article itself');
    await as('d', 'lm_blog_react', '/blog/umrah/', '♥'); await as('d', 'lm_blog_react', '/blog/umrah/', '❤'); r = await as('d', 'lm_blog_react', '/blog/umrah/', '✨');
    ok(r.hm && r.w === '✨' && !r.rx['❤'] && r.rx['♥'] === 1, 'an article: a heart and one word');
    for (let i = 0; i < 9; i++) await sh('a'); ok((await sh('a')).r === 'often' && (await as('a', 'lm_upost_new', 'Третий пост', [], true, [], {})).r === 'ok' && (await as('a', 'lm_upost_new', 'Четвёртый', [], true, [], {})).r === 'often', '10 shares and 3 posts a day');

    // the order
    await q(`delete from user_posts`);
    const mk = async (x, t, h) => { const i = (await as(x, 'lm_upost_new', t, [], true, [], {})).id; await pub(i); await ago(i, h); return i; };
    const quiet = await mk('a', 'Тихий', 20), lively = await mk('b', 'Живой', 30), fresh = await mk('c', 'Новый', 0);
    for (const x of ['a', 'c', 'd', 's']) { await as(x, 'lm_upost_react', lively, '🤲'); await as(x, 'lm_soc_add', 'u', lively, 'Амин', null); }
    await q(`update soc_comments set status = 'ok'`);
    const ids = async (s) => (await feed('d', s)).map((x) => x.id).join();
    ok(await ids('top') === [fresh, lively, quiet].join(), 'a new post first, then the lively one, though the quiet one is younger');
    ok(await ids('new') === [fresh, quiet, lively].join(), '«Новое»: by time');
    const pts = async (i) => Number((await q(`select _lm_upost_pts(p) n from user_posts p where id = $1`, [i]))[0].n);
    ok(await pts(lively) === 24, '4 people: 4 × (2 + 4)'); await as('a', 'lm_soc_add', 'u', lively, 'ещё', null); await as('b', 'lm_soc_add', 'u', lively, 'свой', null); await as('b', 'lm_upost_react', lively, '♥'); await q(`update soc_comments set status = 'ok'`);
    ok(await pts(lively) === 24, 'more comments of one person and one’s own add nothing');
    await as('d', 'lm_upost_new', '', [], true, [], { sh: { k: 'u', id: lively } }); ok(await pts(lively) === 30, 'a share: 6');
    await ago(lively, 24 * 6); await q(`delete from user_posts where x ? 'sh'`); ok(await ids('top') === [fresh, quiet, lively].join(), 'an old lively post gives way');
    await q(`update user_posts set status = 'review', mh_at = null where id = $1`, [fresh]); await f('lm_upost_auto_set', 's3', fresh, 'bait', ''); ok((await ids('top')).startsWith(`${quiet},`), 'begging for likes stands lower');
    // a sister's photo
    const ph = (await q(`insert into user_post_files(uid, kind, mime, size, data) values ($1, 'photo', 'image/png', 200, decode(repeat('00', 200), 'hex')) returning id`, [P.s.uid]))[0].id;
    const sp = (await as('s', 'lm_upost_new', long, [], true, [Number(ph)], { art: true, t: 'Статья сестры' })).id; await pub(sp);
    ok(!(await feed('d')).some((x) => x.id === sp) && (await feed('s')).some((x) => x.id === sp), 'a sister’s cover: only sisters');
    // guests
    ok((await f('lm_world_feed', null, null, '', 'top', 1)).posts.length === 0, 'the probe answers');
    for (const fn of ['lm_world_feed', 'lm_soc_who', 'lm_upost_seen', 'lm_upost_article']) ok((await q(`select has_function_privilege('anon', p.oid, 'execute') h from pg_proc p where proname = $1`, [fn]))[0].h, `${fn} is open for the app`);
    ok((await q(`select count(*)::int n from pg_proc where proname in ('_lm_upost_rank', '_lm_upost_pts', '_lm_rx_my', '_lm_upost_json') and has_function_privilege('anon', oid, 'execute')`))[0].n === 0, 'helpers are closed');
    console.log(`\nALL ${n} OK`);
  } catch (e) { console.error('FAIL', e.message, e.where || '', (e.stack || '').split('\n')[1]); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
