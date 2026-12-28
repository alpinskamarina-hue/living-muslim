// The database part of «Поделиться» everywhere in «Круг» (supabase/share-everywhere.sql) without a browser; everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql incl. share-everywhere.sql, then node tests/share-everywhere.sql.cjs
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
    // a and b share a circle; c is a brother from elsewhere; s and z are sisters from elsewhere
    const P = {}; for (const x of ['a', 'b', 'c', 's', 'z']) P[x] = await f('lm_register', x.toUpperCase());
    await q(`update users set gender = case when name in ('S', 'Z') then 'f' else 'm' end`);
    const as = (x, fn, ...a) => f(fn, P[x].uid, P[x].token, ...a);
    const c1 = await as('a', 'lm_create_circle'), c2 = await as('a', 'lm_create_circle'), cs = await as('s', 'lm_create_circle');
    await as('b', 'lm_join', c1);
    const text = (x, body, circles, pub) => as(x, 'lm_story_add', 'text', body, pub ? { pub: true } : {}, circles).then((r) => r.id);
    const tell = (x, id) => as(x, 'lm_upost_new', '', [], true, [], { sh: { k: 's', id } });
    const pass = (id) => f('lm_upost_auto_set', 's3', id, 'ok', '');
    const world = async (x) => (await as(x, 'lm_world_feed', '', 'new', 40)).posts;
    const sees = async (x, id) => (await as(x, 'lm_story_feed')).some((s) => s.id === id);

    // a story of a circle
    const s1 = await text('a', 'Завтра Фаджр в мечети', [c1], false);
    ok(await sees('b', s1) && !(await sees('c', s1)), 'a story of a circle: only the circle');
    ok((await tell('b', s1)).r === 'share', 'somebody else cannot take it to the world');
    ok(await as('b', 'lm_story_open', s1, true, []) === 'gone' && !(await sees('c', s1)), 'nor open it');
    ok(await as('a', 'lm_story_open', s1, false, [c2, cs]) === 'ok', 'the author adds a circle');
    ok((await q(`select circles, pub from stories where id = $1`, [s1]))[0].circles.sort().join() === [c1, c2].sort().join(), 'only circles he is in');
    ok(await as('a', 'lm_story_open', s1, true, []) === 'ok' && await sees('c', s1), 'the author shows it to the world');
    let r = await tell('a', s1); ok(r.r === 'ok' && r.status === 'review', 'the post about it is checked first');
    await pass(r.id); r = await world('c');
    ok(r.length === 1 && r[0].sh.k === 's' && r[0].sh.id === s1 && r[0].sh.by === 'A' && r[0].sh.h === 'Завтра Фаджр в мечети', 'a card of the story in «Мир»');
    r = await tell('c', s1); ok(r.r === 'ok', 'a common story can be shared by others'); await pass(r.id);
    ok((await world('b')).every((p) => p.shn === 1), 'counted as one story');
    ok(await as('a', 'lm_story_unpub', s1) && (await world('c')).length === 0, 'taken out of the common ones: its posts go too');

    // sisters
    const s2 = await text('s', 'Сёстры, напоминание', [], true);
    ok((await tell('c', s2)).r === 'share', 'a brother cannot share a sister\'s story');
    r = await tell('z', s2); await pass(r.id);
    ok((await q(`select who from user_posts where id = $1`, [r.id]))[0].who === 'sisters' && (await world('s')).length === 1 && (await world('c')).length === 0, 'shared by a sister: only sisters see the post');
    const pic = (await as('b', 'lm_upost_new', 'Смотрите', [c1], false, [], {})).id;
    await q(`update user_posts set x = $2 where id = $1`, [pic, JSON.stringify({ sh: { k: 's', id: s2 } })]);
    ok((await as('a', 'lm_upost_feed', '', 40)).posts[0].sh.gone === true, 'a card of her story is closed for brothers');
    await q(`update stories set pub_hidden = true where id = $1`, [s2]);
    ok((await tell('z', s2)).r === 'share' && await as('s', 'lm_story_open', s2, true, []) === 'hidden', 'after a complaint it goes nowhere');
    await as('s', 'lm_story_delete', s2); ok((await world('s')).length === 0, 'deleted: its posts go too');
    const s3 = await text('a', 'Старая', [], true); await q(`update stories set created = now() - interval '25 hours' where id = $1`, [s3]);
    ok((await tell('c', s3)).r === 'share' && await as('a', 'lm_story_open', s3, true, []) === 'gone', 'after a day it cannot be shared');

    // my post of a circle
    await q(`delete from user_posts`);
    const p1 = (await as('a', 'lm_upost_new', 'Братья, жду на ифтар', [c1], false, [], {})).id;
    ok((await as('b', 'lm_upost_open', p1, true, [], null)).r === 'gone', 'somebody else cannot open my post');
    ok((await as('a', 'lm_upost_open', p1, false, [c2, cs], null)).r === 'ok' && (await q(`select circles, aud from user_posts where id = $1`, [p1]))[0].circles.length === 2, 'one more of my circles');
    r = await as('a', 'lm_upost_open', p1, true, [], 'nl');
    ok(r.status === 'review' && (await world('c')).length === 0 && (await as('b', 'lm_upost_feed', '', 40)).posts.length === 1, 'for the world: checked first, the circle sees it meanwhile');
    await pass(p1); r = await world('c'); ok(r.length === 1 && r[0].cc === 'nl', 'then the world sees it');
    const p2 = (await as('a', 'lm_upost_new', 'Только для своих', [c1], false, [], {})).id;
    await as('b', 'lm_soc_add', 'u', p2, 'Мой личный ответ', null);
    ok((await as('a', 'lm_upost_open', p2, true, [], null)).r === 'talk', 'with answers of the circle it stays in the circle');
    const p3 = (await as('a', 'lm_upost_new', 'Пишите мне https://example.com', [c1], false, [], {})).id;
    ok((await as('a', 'lm_upost_open', p3, true, [], null)).r === 'link', 'links do not go to the world');
    for (let i = 0; i < 2; i++) await as('a', 'lm_upost_open', (await as('b', 'lm_story_feed'), (await q(`insert into user_posts(uid, body, circles) values ($1, 'ещё', array[$2]) returning id`, [P.a.uid, c1]))[0].id), true, [], null);
    const p6 = (await q(`insert into user_posts(uid, body, circles) values ($1, 'четвёртый', array[$2]) returning id`, [P.a.uid, c1]))[0].id;
    ok((await as('a', 'lm_upost_open', p6, true, [], null)).r === 'often', 'three posts of one\'s own a day');

    // posts of circles
    const cp = async (vis) => (await q(`insert into circle_posts(code, uid, body, vis) values ($1, $2, 'Пост круга', $3) returning id`, [c1, P.a.uid, vis]))[0].id;
    const v1 = await cp('members'), v2 = await cp('public');
    const share = (x, id) => as(x, 'lm_upost_new', '', [], true, [], { sh: { k: 'p', id } });
    ok((await share('b', v1)).r === 'share', 'a post for members stays in the circle');
    ok((await share('b', v2)).r === 'ok', 'a post «видят все» can be shared');
    ok((await share('c', v2)).r === 'share', 'not by those who do not see it');
    console.log(`\n${n} checks passed`);
  } catch (e) { console.error('FAIL', e.message, e.where || ''); process.exitCode = 1; } finally { await D.query('rollback'); await D.end(); }
})();
