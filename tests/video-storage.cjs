// Who may do what with videos in the file storage (supabase/video-storage.sql), against the real Supabase Storage server.
// Run: local Postgres lmtest with supabase/*.sql and the storage schema, github.com/supabase/storage on port 5000 with
// STORAGE_BACKEND=file and AUTH_JWT_SECRET=$LM_JWT, then LM_JWT=… node tests/video-storage.cjs
const crypto = require('crypto');
const { Client } = require('pg');
const D = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: 'lmtest' });
const S = process.env.LM_STORAGE || 'http://localhost:5000';
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ role: 'anon', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
const ANON = `${head}.${crypto.createHmac('sha256', process.env.LM_JWT).update(head).digest('base64url')}`;
let n = 0;
const ok = (c, m) => { if (!c) throw new Error(m); n++; console.log('OK', m); };
const st = async (method, path, body, h = {}) => {
  const r = await fetch(S + path, { method, headers: { Authorization: `Bearer ${ANON}`, ...(body && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}), ...h }, body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body });
  const t = Buffer.from(await r.arrayBuffer()); let j = null; try { j = JSON.parse(t); } catch { /* bytes */ }
  return { s: r.status, j, t, h: r.headers };
};
/** As the phone calls: role anon. */
const rpc = async (fn, a) => {
  await D.query('begin'); await D.query('set local role anon');
  try { const k = Object.keys(a); const r = await D.query(`select to_json(public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')})) r`, k.map((x) => (a[x] && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x]))); await D.query('commit'); return r.rows[0].r; } catch (e) { await D.query('rollback'); throw e; }
};
const denied = async (sql) => { await D.query('begin'); await D.query('set local role anon'); try { await D.query(sql); return false; } catch (e) { return /permission denied/.test(e.message); } finally { await D.query('rollback'); } };
const film = crypto.randomBytes(300000), V = { 'Content-Type': 'video/mp4' };
const up = (p, body = film, h = V) => st('POST', `/object/media/${p}`, body, h);
const sign = async (p) => { const r = await st('POST', `/object/sign/media/${p}`, { expiresIn: 600 }); return r.j?.signedURL || ''; };

(async () => {
  await D.connect();
  await D.query(`do $$ declare r record; begin for r in select tablename from pg_tables where schemaname = 'public' and tablename not in ('lm_admins', 'lm_config') loop execute format('truncate public.%I cascade', r.tablename); end loop; end $$`);
  await D.query(`insert into lm_config(key, val) values ('push_secret', 'sec') on conflict (key) do update set val = 'sec'`);
  const reg = async (x) => { const r = (await D.query(`select public.lm_register($1) r`, [x])).rows[0].r; return { p_uid: r.uid, p_token: r.token }; };
  const [A, B, C] = [await reg('A'), await reg('B'), await reg('C')];
  const code = (await D.query(`select public.lm_create_circle($1, $2) r`, [A.p_uid, A.p_token])).rows[0].r;
  await D.query(`select public.lm_join($1, $2, $3)`, [B.p_uid, B.p_token, code]);
  const open = async (who, size = film.length, mime = 'video/mp4') => rpc('lm_media_open', { ...who, p_mime: mime, p_size: size });

  // ---------- sending ----------
  ok((await rpc('lm_media_open', { p_uid: null, p_token: null, p_mime: '', p_size: 0 })).r === 'auth', 'nobody: no place');
  ok((await open({ ...A, p_token: 'x' })).r === 'auth', 'a wrong token: no place');
  ok((await open(A, 6000000)).r === 'size' && (await open(A, 5000, 'text/html')).r === 'file', 'only a video, up to 5 MB');
  ok((await up('someone.mp4')).s >= 400, 'the storage takes nothing without a place');
  const p1 = (await open(A)).path;
  ok(/^[0-9a-f]{32}\.mp4$/.test(p1), 'a random name');
  ok((await rpc('lm_upost_video', { ...A, p_path: p1, p_meta: {} })).r === 'file', 'not uploaded yet: cannot be used');
  ok((await up(p1, Buffer.from('<script>'), { 'Content-Type': 'text/html' })).s >= 400, 'not a video: refused by the storage');
  ok((await up(p1, Buffer.alloc(5300000))).s >= 400, 'too big: refused by the storage');
  const r1 = await up(p1); ok(r1.s === 200, `uploaded: ${r1.s} ${r1.t.toString().slice(0, 100)}`);
  const again = await up(p1); ok(again.s >= 400 && String(again.j?.statusCode) === '409', `the same again: ${again.s} ${again.t}`);
  ok((await up(p1, film, { ...V, 'x-upsert': 'true' })).s >= 400 && (await st('PUT', `/object/media/${p1}`, film, V)).s >= 400, 'it cannot be replaced');
  ok(!(await sign(p1)), 'no link while it is not in a post');
  ok((await rpc('lm_story_video', { ...B, p_path: p1, p_body: '', p_card: { sec: 9 }, p_circles: [code] })).error === 'file', 'another person cannot use my upload');

  // ---------- a story ----------
  const s1 = await rpc('lm_story_video', { ...A, p_path: p1, p_body: 'привет', p_card: { sec: 9 }, p_circles: [code], p_w: 720, p_h: 1280, p_thumb: null });
  ok(s1.id, 'a story');
  ok((await rpc('lm_story_video', { ...A, p_path: p1, p_body: '', p_card: {}, p_circles: [code] })).error === 'file', 'one upload is used once');
  const seen = await rpc('lm_story_photo', { ...B, p_id: s1.id });
  ok(seen.path === p1 && !seen.b64, 'a member of the circle gets its name');
  ok(!(await rpc('lm_story_photo', { ...C, p_id: s1.id })), 'a stranger does not');
  const link = await sign(p1); ok(link, 'a link for who knows the name');
  const got = await fetch(S + link); ok(got.status === 200 && Buffer.from(await got.arrayBuffer()).equals(film), 'the link gives the video');
  const part = await fetch(S + link, { headers: { Range: 'bytes=1000-1999' } });
  ok(part.status === 206 && (await part.arrayBuffer()).byteLength === 1000, 'and any piece of it (playing before it is whole)');
  ok((await fetch(S + link.replace(/.$/, (x) => (x === 'A' ? 'B' : 'A')))).status >= 400, 'a changed link does not work');

  // ---------- closed doors ----------
  const list = await st('POST', '/object/list/media', { prefix: '', limit: 100 }); ok(!(list.j?.length), 'no list of files: ' + list.t.toString().slice(0, 80));
  const l2 = await st('POST', '/object/list-v2/media', { prefix: '', limit: 100 }); ok(!(l2.j?.objects?.length), 'nor the other list');
  ok((await st('GET', `/object/authenticated/media/${p1}`)).s >= 400 && (await st('GET', `/object/public/media/${p1}`)).s >= 400 && (await st('GET', `/object/info/media/${p1}`)).s >= 400, 'no reading without a link');
  ok((await st('POST', '/object/copy', { bucketId: 'media', sourceKey: p1, destinationKey: 'x.mp4' })).s >= 400 && (await st('POST', '/object/move', { bucketId: 'media', sourceKey: p1, destinationKey: 'x.mp4' })).s >= 400, 'no copying or moving');
  const many = await st('POST', '/object/sign/media', { expiresIn: 600, paths: [p1] }); ok(!many.j?.[0]?.signedURL, 'no links in bulk');
  await st('DELETE', '/object/media', { prefixes: [p1] }); ok(await sign(p1), 'nobody can delete a live one');
  ok((await st('DELETE', '/bucket/media')).s >= 400 && !((await st('GET', '/bucket')).j?.length), 'the bucket itself is closed');
  ok(await denied('select * from media') && await denied(`select _lm_media_take('${A.p_uid}', 'x')`) && await denied(`update media set state = 'dead'`), 'the table is closed');

  // ---------- a chat and a post ----------
  const p2 = (await open(A)).path; await up(p2);
  const m = await rpc('lm_chat_video', { ...A, p_code: code, p_path: p2, p_meta: { name: 'x.exe', thumb: 'javascript:1', w: 720, h: 1280 }, p_body: 'смотри' });
  ok(m.id && m.file.ok && m.file.mime === 'video/mp4' && m.file.name === 'video.mp4' && !m.file.thumb && m.file.size === film.length, 'a chat message: ' + JSON.stringify(m.file));
  ok(!JSON.stringify(m).includes(p2), 'the name is not in the message');
  ok((await rpc('lm_chat_file', { ...B, p_id: m.id })).path === p2 && !(await rpc('lm_chat_file', { ...C, p_id: m.id })), 'only members open it');
  const p3 = (await open(A)).path; await up(p3);
  const f = await rpc('lm_upost_video', { ...A, p_path: p3, p_meta: { name: 'a.mp4', sec: 12, w: 720, h: 1280 } }); ok(f.r === 'ok', 'an attachment');
  const po = await rpc('lm_upost_new', { ...A, p_body: 'пост', p_circles: [code], p_all: false, p_files: [f.id], p_x: {} }).catch((e) => ({ r: e.message }));
  ok(po.r === 'ok', 'a post: ' + JSON.stringify(po));
  ok((await rpc('lm_upost_file', { ...B, p_id: f.id, p_gender: 'm' })).path === p3 && !(await rpc('lm_upost_file', { ...C, p_id: f.id, p_gender: 'm' })), 'only the circle opens it');
  ok((await rpc('lm_soc_file', { p_secret: 'sec', p_id: f.id })).path === p3 && !(await rpc('lm_soc_file', { p_secret: 'no', p_id: f.id })), 'Мухтасиб opens it by the secret');
  ok(!JSON.stringify(await rpc('lm_upost_feed', { ...B, p_gender: 'm' }).catch(() => '')).includes(p3), 'the name is not in the feed');

  // ---------- removing ----------
  const p4 = (await open(A)).path; await up(p4);
  ok(!(await rpc('lm_media_drop', { ...B, p_path: p4 })) && await rpc('lm_media_drop', { ...A, p_path: p4 }) && !(await rpc('lm_media_drop', { ...A, p_path: p3 })), 'I drop what I did not publish, nobody else does');
  await rpc('lm_story_delete', { ...A, p_id: s1.id }); await rpc('lm_chat_delete', { ...A, p_id: m.id });
  ok(!(await sign(p1)) && !(await sign(p2)) && await sign(p3), 'deleted ones give no more links');
  ok(!(await rpc('lm_media_dead', { p_secret: 'no' })), 'the list of dead ones only by the secret');
  const dead = await rpc('lm_media_dead', { p_secret: 'sec' }); ok([...dead].sort().join() === [p1, p2, p4].sort().join(), 'three to remove');
  const del = await st('DELETE', '/object/media', { prefixes: [...dead, p3] }); ok(del.j?.length === 3, 'they are removed, the live one is not: ' + del.j?.length);
  ok((await fetch(S + link)).status >= 400, 'the old link is dead too');
  ok((await rpc('lm_media_dead', { p_secret: 'sec' })).length === 0 && await sign(p3), 'nothing more to remove');
  await D.query(`delete from users where uid = $1`, [A.p_uid]).catch(() => {});
  await D.query(`delete from user_posts where uid = $1`, [A.p_uid]);
  ok((await rpc('lm_media_dead', { p_secret: 'sec' })).join() === p3, 'an account goes, its videos go');
  const p5 = (await open(B)).path; await up(p5); await D.query(`update media set created = now() - interval '26 hours' where path = $1`, [p5]);
  ok((await rpc('lm_media_dead', { p_secret: 'sec' })).includes(p5), 'an abandoned upload goes after a day');
  await st('DELETE', '/object/media', { prefixes: [p3, p5] });
  let last = ''; for (let i = 0; i < 61 && !last; i++) { const r = await open(B, 3000000); if (r.r !== 'ok') last = `${r.r} ${i}`; } ok(/^often (49|50)$/.test(last), 'the daily limit: ' + last);
  console.log(`ALL OK ${n}`); process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
