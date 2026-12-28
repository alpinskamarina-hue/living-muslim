// The database part of forwarding (supabase/chat-forward.sql) without a browser; everything is rolled back.
// Run: local Postgres lmtest with supabase/*.sql incl. chat-forward.sql, then node tests/chat-forward.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const q = async (s, a) => (await D.query(s, a)).rows;
const J = (x) => (x !== null && typeof x === 'object' ? JSON.stringify(x) : x);
const f = async (fn, ...a) => (await q(`select to_json(public.${fn}(${a.map((x, i) => `$${i + 1}${x !== null && typeof x === 'object' ? '::jsonb' : ''}`).join(',')})) r`, a.map(J)))[0].r;
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await q(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename <> 'lm_admins' loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
    // a, b are brothers, s, z sisters; x is a stranger
    const P = {}; for (const x of ['a', 'b', 's', 'z', 'x']) P[x] = await f('lm_register', x.toUpperCase());
    await q(`update users set gender = case when name in ('S', 'Z') then 'f' else 'm' end, created = now() - interval '9 days'`);
    const as = (x, fn, ...a) => f(fn, P[x].uid, P[x].token, ...a);
    const mix = await as('a', 'lm_create_circle'), bro = await as('a', 'lm_create_circle'), sis = await as('s', 'lm_create_circle'), own = await as('b', 'lm_create_circle');
    for (const [w, c] of [['b', mix], ['s', mix], ['z', mix], ['b', bro], ['z', sis]]) await as(w, 'lm_join', c);
    const put = async (x, code, kind, body, more = {}) => (await q(`insert into chat_msgs(code, uid, kind, body, ref, file, sec, bars, fwd) values ($1, $2, $3, $4, $5, $6, $7, '[]', $8) returning id`, [code, P[x].uid, kind, body, J(more.ref ?? null), J(more.file ?? null), more.sec ?? null, more.fwd ?? 0]))[0].id * 1;
    const photo = async (x, code, body = '') => { const id = await put(x, code, 'photo', body, { file: { name: 'p.jpg', size: 3 } }); await q(`insert into chat_files(id, mime, data) values ($1, 'image/jpeg', 'abc')`, [id]); return id; };
    const voice = async (x, code) => { const id = await put(x, code, 'voice', '', { sec: 5 }); await q(`insert into chat_voice(id, mime, data) values ($1, 'audio/webm', 'vvv')`, [id]); return id; };
    const list = async (code) => q(`select * from chat_msgs where code = $1 order by id`, [code]);
    const fwd = (x, ids, codes, w = '') => as(x, 'lm_chat_forward', ids, codes, w);

    ok(await f('lm_chat_forward', null, null, null, null, null) === null, 'the probe answers null');
    ok((await f('lm_chat_forward', P.a.uid, 'wrong', [1], [mix], '')).error === 'auth', 'a wrong token');
    const t1 = await put('b', mix, 'text', 'Встреча в 18:00', { ref: { r: 1 } }), p1 = await photo('b', mix, 'мечеть'), v1 = await voice('b', mix);
    let r = await fwd('a', [v1, t1, p1], [bro], 'смотрите');
    let l = await list(bro);
    ok(r.done.join() === bro && l.map((m) => m.kind).join() === 'text,photo,voice,text', 'text, photo and voice go in their order, my words last');
    ok(l.every((m) => m.uid === P.a.uid) && l.slice(0, 3).every((m) => m.fwd === 1 && m.src === P.b.uid) && l[3].fwd === 0, 'sent by me, marked as forwarded');
    ok(l[0].ref === null, 'the reply it was is left behind');
    ok((await as('b', 'lm_chat_file', l[1].id * 1)).b64 && (await as('b', 'lm_chat_voice', l[2].id * 1)), 'the copy of the photo and of the voice open');
    const seen = JSON.stringify(await as('b', 'lm_chat_list', bro, 0, 0));
    ok(seen.includes('"fwd":1') || seen.includes('"fwd" : 1'), 'the app gets the mark'); ok(!seen.includes('"src"'), 'but not the author');
    await q(`update chat_msgs set deleted = true where id = $1`, [p1]); await q(`delete from chat_files where id = $1`, [p1]);
    ok((await as('b', 'lm_chat_file', l[1].id * 1)).b64, 'the first one deleted: the copy stays');
    ok((await fwd('a', [p1], [bro])).error === 'gone', 'a deleted message cannot be forwarded');

    ok((await fwd('x', [t1], [mix])).error === 'gone', 'a stranger cannot take messages out');
    r = await fwd('a', [t1], [own, bro]); ok(r.done.join() === bro && r.bad[own] === 'auth', 'nor can I send to a circle I am not in; the other one gets it');
    for (const ref of [{ t: 'dua' }, { t: 'poll', o: ['1'] }, { t: 'pr' }]) ok((await fwd('a', [await put('b', mix, 'event', 'e', { ref })], [bro])).error === 'kind', `${ref.t} is not forwarded`);
    ok((await fwd('a', [await put('b', mix, 'text', 'я тут', { ref: { t: 'loc', la: 1, lo: 2, lv: '2030-01-01' } })], [bro])).error === 'kind', 'live location neither');
    r = await fwd('a', [await put('b', mix, 'text', 'место', { ref: { t: 'loc', la: 1, lo: 2, a: 'ул. 1', m: 'Мечеть', mk: 0.3 } })], [bro]);
    ok(r.done.length === 1 && (await list(bro)).pop().ref.mk === 0.3, 'a place on the map goes whole');
    ok((await fwd('a', [t1], ['1', '2', '3', '4', '5', '6'])).error === 'much', 'six chats are too many');
    const hot = await put('b', mix, 'text', 'срочно всем', { fwd: 5 });
    ok((await fwd('a', [hot], [bro, mix])).error === 'many' && (await fwd('a', [hot], [bro])).done.length === 1, 'passed on five times: one chat only');
    ok((await fwd('a', [await put('b', mix, 'voice', '', { sec: 3 })], [bro])).error === 'old', 'expired voice');
    await q(`update circles set chat_voice = false where code = $1`, [bro]);
    const was = (await list(bro)).length; r = await fwd('a', [t1, v1], [bro]);
    ok(r.bad[bro] === 'voice_off' && (await list(bro)).length === was, 'voice is off there: nothing of it goes, not even the text');
    await q(`update circles set chat_voice = true`);
    ok((await fwd('a', [await put('b', mix, 'text', 'x', { ref: { t: 'upost', u: 'u999', h: 'h' } })], [bro])).bad[bro] === 'closed', 'a post not shown to the world stays');
    ok((await fwd('a', [await put('b', mix, 'text', 'x', { ref: { t: 'blog', u: '/blog/a/', h: 'h' } })], [bro])).done.length === 1, 'an article goes');

    // a video kept in the storage: alive until its last message goes
    const vid = await put('b', mix, 'file', '', { file: { name: 'v.mp4', size: 9 } });
    await q(`insert into media(path, uid, mime, state, size) values ('chat/v1.mp4', $1, 'video/mp4', 'used', 9)`, [P.b.uid]).catch(async (e) => { throw new Error('media: ' + e.message); });
    await q(`insert into chat_files(id, mime, data, path) values ($1, 'video/mp4', '', 'chat/v1.mp4')`, [vid]);
    ok((await fwd('a', [vid], [bro])).done.length === 1, 'a video from the storage goes');
    const st = async () => (await q(`select state from media where path = 'chat/v1.mp4'`))[0].state;
    await q(`delete from chat_files where id = $1`, [vid]); ok(await st() === 'used', 'the first message gone: the video stays for the second');
    await q(`delete from chat_files where path = 'chat/v1.mp4'`); ok(await st() === 'dead', 'the last one gone: the video too');

    // the sisters' switches
    const sp = await photo('s', mix), sv = await voice('s', mix), stx = await put('s', mix, 'text', 'сёстры');
    ok((await fwd('b', [sp, sv, stx], [bro])).done.length === 1, 'by default everything goes, as in WhatsApp');
    r = await as('s', 'lm_fwd_hide', { media: true }); ok(r.sister && r.media && !r.voice && !r.text, 'she ticks photos');
    ok((await fwd('b', [sp], [bro])).bad[bro] === 'sister', 'a brother cannot forward her photo to brothers');
    ok((await fwd('b', [sv, stx], [bro])).done.length === 1, 'voice and text still go');
    ok((await fwd('z', [sp], [sis])).done.join() === sis, 'a sister forwards it to sisters');
    const cp = (await list(sis)).pop().id * 1;
    ok((await fwd('z', [cp], [mix])).bad[mix] === 'sister', 'a copy of it remembers whose it is');
    ok((await fwd('s', [sp], [mix])).bad[mix] === 'sister_me', 'she herself is told about her own tick');
    await as('s', 'lm_fwd_hide', { media: false, voice: true, text: true });
    ok((await fwd('b', [sp], [bro])).done.length === 1 && (await fwd('b', [sv], [bro])).bad[bro] === 'sister' && (await fwd('b', [stx], [bro])).bad[bro] === 'sister', 'voice and words ticked, photos free again');
    ok(await f('lm_fwd_hide', P.s.uid, 'wrong', { text: false }) === null && (await as('s', 'lm_fwd_hide', null)).text === true, 'nobody else can change it');
    ok((await as('a', 'lm_fwd_hide', null)).sister === false, 'a brother has no such switches');

    // personal chats keep their own guard
    await q(`insert into circles(code, owner) values ('dmdmdm01', $1)`, [P.a.uid]);
    await q(`insert into dms(code, a, b, src) values ('dmdmdm01', $1, $2, 'a:job')`, [P.a.uid, P.b.uid]);
    await q(`insert into members(code, uid, title, kind) values ('dmdmdm01', $1, 'B', 'friends'), ('dmdmdm01', $2, 'A', 'friends')`, [P.a.uid, P.b.uid]);
    const ph = await photo('b', mix);
    ok(/^dm_/.test((await fwd('a', [ph], ['dmdmdm01'])).bad.dmdmdm01), 'no photos before the first answer');
    await put('b', 'dmdmdm01', 'text', 'салам');
    ok((await fwd('a', [ph], ['dmdmdm01'])).done.length === 1, 'after the answer it goes');
    ok((await as('a', 'lm_chat_send', bro, 'сам')).id, 'forwards do not use up my own messages');
    console.log(`ALL OK ${n}`);
  } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
  await D.query('rollback'); await D.end();
})();
