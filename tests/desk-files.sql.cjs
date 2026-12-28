// Voice, documents and photos of «Штаб» (supabase/desk-files.sql): who may send and open them. Everything is rolled back.
// Run: local Postgres lmtest with all supabase/*.sql, then node tests/desk-files.sql.cjs
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
let n = 0; const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
async function as(email, fn, args = {}, old = 0) {
  await D.query('savepoint c');
  await D.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) - old * 86400 }] } : { role: 'anon' })]);
  await D.query(`set local role ${email ? 'authenticated' : 'anon'}`);
  try {
    const k = Object.keys(args);
    const r = (await D.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows;
    await D.query('reset role'); await D.query('release savepoint c'); return r[0].r;
  } catch (e) { await D.query('rollback to savepoint c'); await D.query('reset role'); return { err: e.message }; }
}
const O = 'owner@t.dev', K = 'karina@t.dev', M = 'other@t.dev', X = 'stranger@t.dev';
const B = (len) => Buffer.alloc(len, 7).toString('base64');
(async () => {
  await D.connect(); await D.query('begin');
  try {
    await D.query('delete from lm_team');
    for (const [e, name, role] of [[O, 'Ильгиз', 'super'], [K, 'Карина', 'smm'], [M, 'Другой', 'mod']]) await D.query('insert into lm_team(email, name, role, joined_at) values ($1, $2, $3, now())', [e, name, role]);
    const send = (who, att, b64 = B(500), body = '', member = null) => as(who, 'lm_desk_file_send', { p_member: member, p_att: att, p_b64: b64, p_body: body });
    const v = await send(K, { k: 'voice', mime: 'audio/webm;codecs=opus', sec: 95, bars: [1, 2, 9] });
    ok(v.id, 'she sends a voice message');
    const f = await send(O, { k: 'file', name: '../До<b>говор\u202e.pdf', mime: 'application/pdf' }, B(3000), 'Посмотри', K);
    ok(f.id, 'he sends a document');
    const p = await send(K, { k: 'photo', name: 'a.webp', mime: 'image/webp', w: 800, h: 600, thumb: 'data:image/webp;base64,AAAA' }); ok(p.id, 'a photo');
    const g = await as(O, 'lm_desk_get', { p_member: K }); const by = (id) => g.msgs.find((m) => m.id === id);
    ok(by(v.id).body === '🎙 Голосовое сообщение, 1:35' && by(v.id).att.sec === 95 && by(v.id).att.bars.length === 3 && by(v.id).own === false, 'the voice in the room');
    ok(by(f.id).att.name === '..Доbговор.pdf' && by(f.id).att.cap === 'Посмотри' && by(f.id).att.size === 3000 && by(f.id).body.endsWith(': Посмотри'), `the document, a clean name: ${by(f.id).att.name}`);
    ok(by(p.id).att.w === 800 && by(p.id).att.thumb && !JSON.stringify(g).includes(B(300)), 'the list carries no files');
    ok(g.unread === 2, 'both are unread for him');
    for (const id of [v.id, f.id, p.id]) {
      ok((await as(O, 'lm_desk_file', { p_id: id })).b64 && (await as(K, 'lm_desk_file', { p_id: id })).b64, 'both open it');
      ok((await as(M, 'lm_desk_file', { p_id: id })) === null && (await as(X, 'lm_desk_file', { p_id: id })) === null && /permission/.test((await as(null, 'lm_desk_file', { p_id: id })).err), 'another person of the team, a stranger, no sign-in: closed');
      ok((await as(K, 'lm_desk_file', { p_id: id }, 31)) === null, 'an old sign-in: closed');
    }
    ok((await as(O, 'lm_desk_file', { p_id: f.id })).b64 === B(3000), 'the same bytes come back');
    ok((await as(K, 'lm_desk_file', { p_id: null })) === null, 'the probe');
    ok((await send(X, { k: 'file', name: 'a.pdf' })) === null && (await send(M, { k: 'file', name: 'a.pdf' }, B(9), '', K)) === null && (await send(O, { k: 'file', name: 'a.pdf' })) === null, 'nobody writes into a room that is not theirs');
    for (const [a, b, e] of [[{ k: 'file', name: 'x.EXE' }, B(9), 'type'], [{ k: 'file', name: 'x.html' }, B(9), 'type'], [{ k: 'photo', name: 'x', mime: 'image/svg+xml' }, B(9), 'mime'], [{ k: 'voice', mime: 'video/mp4' }, B(500), 'mime'], [{ k: 'x' }, B(9), 'kind'], [{}, B(9), 'kind'], [{ k: 'file', name: 'a' }, '', 'empty'], [{ k: 'file', name: 'a' }, '***', 'empty'], [{ k: 'file', name: 'a' }, B(10485761), 'big']]) { const r = await send(K, a, b); ok(r.error === e, `refused: ${e} (${JSON.stringify(r).slice(0, 60)})`); }
    ok((await send(K, { k: 'file', name: 'ten.zip' }, B(10485760))).id, '10 MB goes');
    ok((await as(K, 'lm_desk_say', { p_member: null, p_body: 'просто текст' })).id, 'text goes as before');
    const r = await as(K, 'lm_desk_ping', { p_id: v.id }); ok(r.to === 'owner' && r.body.startsWith('🎙 Голосовое'), 'the push');
    await D.query('savepoint t'); await D.query('set local role authenticated');
    ok(await D.query('select * from lm_desk_files').then(() => false, () => true), 'the table itself is closed'); await D.query('rollback to savepoint t');
    await D.query('update lm_team set active = false where email = $1', [K]);
    ok((await as(K, 'lm_desk_file', { p_id: f.id })) === null && (await send(K, { k: 'file', name: 'a.pdf' })) === null && (await as(O, 'lm_desk_file', { p_id: v.id })).b64, 'switched off: closed to her, open to him');
    console.log(`\n${n} checks passed`);
  } finally { await D.query('rollback'); await D.end(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
