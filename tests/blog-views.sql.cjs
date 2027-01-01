// Comments of the blog without signing in and readers of every article (supabase/blog-views.sql). Everything is rolled back.
// Run: local Postgres lmtest with admin.sql, blog-comments.sql, visits*.sql, then node tests/blog-views.sql.cjs (LM_DB=<base> chooses another one)
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m, x) => { if (!c) throw new Error(m + (x === undefined ? '' : ` → ${JSON.stringify(x)}`)); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const sql = (f) => fs.readFileSync(path.join(__dirname, '..', 'supabase', f), 'utf8');
const UID = '00000000-0000-4000-8000-000000000009';
/** A call as the browser makes it (email: signed in). An error comes back as {err}. */
async function as(email, fn, args = {}) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, sub: UID, role: 'authenticated' } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const k = Object.keys(args);
    const r = await q(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => args[x]));
    await D.query('reset role'); await D.query('release savepoint c');
    return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
(async () => {
  await D.connect(); await D.query('begin');
  try {
    // the parts of hakim.sql and bot-guard.sql this file needs
    await q('create table if not exists lm_config(key text primary key, val text)');
    await q(`create table if not exists lm_rate(kind text, ip text, hour timestamptz, n int not null default 0, primary key(kind, ip, hour))`);
    for (const f of ['hakim.sql', 'bot-guard.sql']) for (const fn of ['_lm_secret_ok', '_lm_rate_take']) {
      const m = sql(f).match(new RegExp(`create or replace function public\\.${fn}[\\s\\S]*?\\$\\$;`)); if (m) await q(m[0]);
    }
    await q(`insert into lm_config values ('push_secret', 's') on conflict (key) do update set val = 's'`);
    await q('delete from blog_comments'); await q('delete from visits'); await q('delete from visits_other'); await q('delete from lm_rate');
    await q(`insert into lm_admins values ('owner@t.dev') on conflict do nothing`);
    await q(`insert into lm_team(email, name, role) values ('owner@t.dev', 'И', 'super') on conflict do nothing`).catch(() => {});
    await q(`insert into visits(day, vid, page, ref, utm) values (current_date - 3, 'oldreader1', 'blog', 'google.com', 'blog:dua-na-iftar'), (current_date - 3, 'oldreader2', 'blog', '', 'blog:en/iftar-dua'), (current_date - 3, 'oldreader3', 'blog', '', 'threads')`);
    await D.query(sql('blog-views.sql')); await D.query(sql('blog-views.sql'));
    let r = await q('select lang, slug, src from blog_views order by vid');
    ok(JSON.stringify(r) === JSON.stringify([{ lang: 'ru', slug: 'dua-na-iftar', src: 'google' }, { lang: 'en', slug: 'iftar-dua', src: 'none' }]), 'the days before are filled once, by the first article', r);

    const src = async (ref, utm, own) => (await q('select _lm_blog_src($1, $2, $3) s', [ref, utm, own]))[0].s;
    const S = [['www.google.nl', 'blog:x', 0, 'google'], ['gemini.google.com', '', 0, 'ai'], ['', 'chatgpt.com', 0, 'ai'], ['', 'share', 1, 'friends'], ['l.threads.com', '', 0, 'threads'], ['ya.ru', '', 0, 'yandex'], ['t.me', 's12', 0, 'telegram'], ['', 's12', 0, 'safir'], ['example.org', '', 0, 'example.org'], ['', 'flyer', 0, 'm:flyer'], ['', 'blog:x', 1, 'own'], ['', '', 0, 'none']];
    for (const [a, b, c, want] of S) { const g = await src(a, b, !!c); ok(g === want, `source ${a || '-'} ${b || '-'} → ${want}`, g); }

    const view = (vid, art, o = {}) => as(null, 'lm_blog_view', { p: { vid, art, ...o } });
    const visit = (vid) => q(`insert into visits(vid, page) values ($1, 'blog') on conflict do nothing`, [vid]);
    await visit('reader0001'); await visit('reader0002');
    await view('reader0001', 'dua-na-iftar', { ref: 'google.com' }); await view('reader0001', 'dua-na-iftar', { read: true }); await view('reader0001', 'ramadan-2027', { own: true }); await view('reader0001', 'dua-na-iftar', { app: true });
    await view('reader0002', 'dua-na-iftar', { utm: 'share' });
    await view('robot00001', 'dua-na-iftar', { read: true }); // never a visit, or set aside by the sweep
    await visit('ownersphone'); await q(`insert into visits_other(vid, page, why) values ('ownersphone', 'app', 'me')`); await view('ownersphone', 'dua-na-iftar');
    await view("x'; drop", 'dua-na-iftar'); await view('reader0002', '../etc');
    ok((await q('select count(*)::int c from blog_views'))[0].c === 7, 'wrong ids and addresses are not written');

    const guest = (o, s = 's') => as(null, 'lm_blog_comment_guest', { p_secret: s, p: { slug: 'dua-na-iftar', lang: 'ru', name: ' Амина  ', body: 'А если уснул до сухура?', who: 'a', ...o } });
    ok(await guest({}, 'wrong') === null, 'only the server adds a comment of a guest');
    ok((await guest({ name: ' ' })).error === 'name' && (await guest({ body: 'а' })).error === 'empty' && (await guest({ slug: 'A/b' })).error === 'page', 'a name, a text and an article are needed');
    const g = await guest({});
    ok(g.status === 'wait', 'a guest writes without signing in, it waits', g);
    r = (await q('select * from blog_comments where id = $1', [g.id]))[0];
    ok(r.uid === null && r.name === 'Амина' && !JSON.stringify(r).includes('"a"'), 'only the name and the text are kept');
    ok((await as(null, 'lm_blog_comments', { p_slug: 'dua-na-iftar', p_lang: 'ru' })).length === 0, 'nobody sees it yet');
    for (let i = 0; i < 5; i++) await guest({ body: `ещё ${i}` });
    ok((await guest({})).error === 'slow' && (await guest({ who: 'b', parent: String(g.id) })).status === 'wait', 'six an hour from one address, others go on writing');
    ok((await q('select parent from blog_comments order by id desc limit 1'))[0].parent === null, 'no answer under a hidden comment');

    const news = (take) => as(null, 'lm_blog_comment_news', { p_secret: 's', p_take: take });
    let w = await news(false); ok(w.wait === 7 && w.new.length === 0, 'the digest: how many wait', w);
    w = await news(true); ok(w.new.length === 7 && w.new[0].name === 'Амина', 'the push: all the new ones at once', w.new.length);
    await guest({ who: 'c', body: 'Новый' }); ok((await news(true)).new.length === 0, 'within an hour no second push');
    await q(`update blog_comments set told = told - interval '61 minutes'`); ok((await news(true)).new.length === 1, 'an hour later the next one');
    ok(await as(null, 'lm_blog_comment_news', { p_secret: 'x', p_take: true }) === null, 'the push: only the server');

    const O = 'owner@t.dev';
    ok((await as('who@t.dev', 'lm_blog_comment_answer', { p_id: g.id, p_name: 'x', p_body: 'x' })) === false && (await as(null, 'lm_blog_comment_answer', { p_id: g.id, p_name: 'x', p_body: 'x' })).err, 'only the owner answers');
    ok(await as(O, 'lm_blog_comment_answer', { p_id: g.id, p_name: 'Ильгиз', p_body: 'Ва алейкум ас-салям!' }) === true, '«Показать и ответить»');
    let c = await as(null, 'lm_blog_comments', { p_slug: 'dua-na-iftar', p_lang: 'ru' });
    ok(c.length === 2 && c[1].team && c[1].parent === c[0].id && c[1].name === 'Ильгиз', 'both are under the article', c);
    const up = await guest({ who: 'd', parent: String(g.id), body: 'Спасибо!' });
    await as(O, 'lm_blog_comment_answer', { p_id: up.id, p_name: 'Ильгиз', p_body: 'Рад помочь' });
    c = await as(null, 'lm_blog_comments', { p_slug: 'dua-na-iftar', p_lang: 'ru' });
    ok(c.length === 4 && c.slice(1).every((x) => x.parent === g.id), 'an answer to an answer stays under the same comment', c);
    await as(O, 'lm_blog_comment_set', { p_id: up.id, p_status: 'no' });

    ok(await as('who@t.dev', 'lm_hq_blog') === null && (await as(null, 'lm_hq_blog')).err, 'the report: only the owner');
    const all = await as(O, 'lm_hq_blog', { p_days: 30 }); const row = (s) => all.rows.find((x) => x.slug === s);
    ok(all.readers === 4 && all.read === 1, 'readers without robots and his phone', all);
    ok(row('dua-na-iftar').o === 3 && row('dua-na-iftar').r === 1 && row('dua-na-iftar').c === 8 && row('dua-na-iftar').w === 7 && row('ramadan-2027').o === 1 && row('iftar-dua').lang === 'en', 'every article by itself', all.rows);
    const today = await as(O, 'lm_hq_blog', { p_days: 1 }); ok(today.readers === 2, 'the period works', today);
    const one = await as(O, 'lm_hq_blog', { p_days: 7, p_lang: 'ru', p_slug: 'dua-na-iftar' });
    ok(one.o === 3 && one.r === 1 && one.a === 1 && one.series.length === 7 && one.series[6].n === 2 && one.series[3].n === 1, 'one article: days', one);
    ok(JSON.stringify(one.src) === JSON.stringify([{ k: 'google', n: 2 }, { k: 'friends', n: 1 }]), 'one article: where from', one.src);
    ok(one.comments[0].status === 'wait' && one.comments.some((x) => x.team), 'one article: comments, the waiting first');
    const ever = await as(O, 'lm_hq_blog', { p_days: 0, p_lang: 'ru', p_slug: 'dua-na-iftar' }); ok(ever.series.length === 4, 'all the time starts with the first day', ever.series.length);
    await q(`delete from visits where vid = 'reader0002'`); ok((await as(O, 'lm_hq_blog', { p_days: 30 })).readers === 3, 'a robot set aside later leaves the report');
    for (const t of ['blog_views', 'blog_comments']) { await q('savepoint t'); let e = ''; try { await q('set local role anon'); await q(`select * from ${t}`); } catch (x) { e = x.message; } await q('rollback to savepoint t'); ok(/denied/.test(e), `${t} is closed`); }
    console.log(`ALL OK, ${n}`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
