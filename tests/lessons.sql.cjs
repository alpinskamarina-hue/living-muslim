// The rules of online lessons, straight on the server (supabase/lessons.sql).
// Run: local Postgres lmtest with supabase/*.sql incl. lessons.sql (stubs of auth, storage, realtime), then node tests/lessons.sql.cjs
// Everything happens in one transaction that is never saved.
const { Client } = require('pg');
const su = new Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
const Q = async (sql, a) => (await su.query(sql, a)).rows;
const ok = (c, m) => { if (!c) throw new Error(m); console.log('✓', m); };
const uid = (n) => `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`;
const C = 'less01', D = (n) => `dev-${n}aaaa`;
const rpc = async (fn, n, ...a) => (await Q(`select ${fn}($1, $2${a.map((_, i) => `, $${i + 3}`).join('')}) r`, [uid(n), `t${n}`, ...a]))[0].r;
const J = JSON.stringify;

async function run() {
  await Q(`create or replace function public._lm_ok(p_uid uuid, p_token text) returns boolean language sql stable security definer set search_path = public as $$ select p_token = 't' || ltrim(right(p_uid::text, 12), '0') $$`);
  await Q(`insert into lm_config(key, val) values ('push_secret', 'sec') on conflict (key) do update set val = 'sec'`);
  await Q(`insert into users(uid, nick, findable, token_hash, name, gender, color, created) select ('00000000-0000-4000-b000-' || lpad(i::text, 12, '0'))::uuid, 'lesson' || i, true, 'x', 'Имя ' || i, 'm', '#2f7f7a', now() - interval '9 days' from generate_series(1, 54) i`);
  await Q(`insert into circles(code, owner) values ($1, $2), ('other1', $2)`, [C, uid(1)]);
  await Q(`insert into members(code, uid, title, kind) select $1, uid, 'Учёба · Таджвид', 'study' from users where nick like 'lesson%' and uid <> $2`, [C, uid(54)]);
  await Q(`insert into members(code, uid, title, kind) values ('other1', $1, 'Своё', 'own')`, [uid(1)]);

  // ---------- who may ----------
  ok((await rpc('lm_less_look', 1, C)).may === 'lead' && (await rpc('lm_less_look', 2, C)).may === 'ok' && (await rpc('lm_less_look', 54, C)).may === 'closed' && (await rpc('lm_less_look', 1, 'other1')).may === 'closed', 'the owner leads, a member may come in, a stranger and other kinds of circles may not');
  ok((await rpc('lm_less_enter', 2, C, D(2), J({ title: 'x' }))).error === 'lead' && (await rpc('lm_less_enter', 2, C, D(2), null)).error === 'over', 'a student does not start a lesson');
  const st = await rpc('lm_less_enter', 1, C, D(1), J({ title: 'Гунна', push: true, key: { kty: 'EC', crv: 'P-256', x: 'aaaaaaa', y: 'bbbbbbbb' } }));
  const L = st.lesson.id;
  ok(st.started && st.lesson.seats.length === 1 && st.lesson.key.x && st.lesson.chat, 'the teacher starts it');
  const rs = [];
  for (let n = 2; n <= 53; n++) rs.push((await rpc('lm_less_enter', n, C, D(n), null)).error || 'in');
  ok(rs.filter((x) => x === 'in').length === 50 && rs[50] === 'full' && rs[51] === 'full', '50 students come in, the 51st is told there is no place');
  const all = await rpc('lm_less_poll', 2, L, D(2), 0, -1);
  ok(all.lesson.seats.length === 51 && J(all).length < 5500, `the whole class in one short answer (${J(all).length} bytes)`);
  ok(!(await rpc('lm_less_poll', 2, L, D(2), all.rev, all.stage_n)).lesson, 'nothing new: nothing is sent again');
  ok((await rpc('lm_less_poll', 2, L, 'dev-zzzzz', 0, -1)).out === 'other' && (await rpc('lm_less_poll', 54, L, D(54), 0, -1)).out === 'kicked', 'another phone and a stranger are out');
  ok((await rpc('lm_less_faces', 2, L, J([uid(1), uid(3)]))).length === 2 && await rpc('lm_less_faces', 54, L, J([uid(1)])) === null, 'names only for those inside');

  // ---------- the quiet class ----------
  const seat = async (n) => (await rpc('lm_less_poll', 1, L, D(1), 0, -1)).lesson.seats.find((s) => s.u === uid(n));
  const gate = (n, sess) => rpc('lm_less_gate', n, L, D(n), sess ?? null);
  const g2 = await gate(2, 'sess2');
  ok(g2.sess === 'sess2' && !g2.mic && !g2.scr && (await gate(1, 'sess1')).mic && await gate(54) === null, 'a student may not send his voice, the teacher may');
  await rpc('lm_less_pub', 2, L, D(2), 1, 1);
  ok(!(await seat(2)).m && !(await seat(2)).s, 'and saying so does not help');
  await rpc('lm_less_pub', 1, L, D(1), 1, null);
  ok((await gate(2)).list.length === 1 && (await gate(2)).list[0].mic === 1, 'the teacher is heard');
  await rpc('lm_less_hand', 3, L, D(3), true); await rpc('lm_less_hand', 2, L, D(2), true);
  ok((await seat(3)).h && (await seat(3)).h <= (await seat(2)).h, 'hands have their order');
  ok(await rpc('lm_less_floor', 2, L, uid(2), true) === 'no', 'nobody gives the floor to himself');
  ok(await rpc('lm_less_floor', 1, L, uid(2), true) === 'ok' && (await seat(2)).f && !(await seat(2)).h && !(await seat(2)).m, 'the floor is given, the microphone is still off');
  ok((await gate(2)).mic && !(await gate(2)).scr && await rpc('lm_less_pub', 2, L, D(2), 1, 5) && (await seat(2)).m === 1 && !(await seat(2)).s, 'now he may speak, but not show a screen');
  for (const n of [4, 5, 6, 7]) await rpc('lm_less_floor', 1, L, uid(n), true);
  ok(await rpc('lm_less_floor', 1, L, uid(8), true) === 'many', 'five speakers at most');
  ok(await rpc('lm_less_draw', 1, L, uid(2), true) && (await seat(2)).d && await rpc('lm_less_ink', 2, L, D(2), J([1, 2])) && !(await rpc('lm_less_ink', 4, L, D(4), J([1, 2]))), 'only the one who was let draws');
  await rpc('lm_less_floor', 1, L, null, false);
  ok(!(await seat(2)).f && !(await seat(2)).m && !(await seat(2)).d && !(await gate(2)).mic, '«Выключить всех»');

  // ---------- the page ----------
  await rpc('lm_less_stage', 2, L, 9, J({ v: 'x' })); await rpc('lm_less_stage', 1, L, 5, J({ v: 'q' })); await rpc('lm_less_stage', 1, L, 3, J({ v: 'old' }));
  ok((await rpc('lm_less_poll', 2, L, D(2), 0, 4)).stage.v === 'q' && (await rpc('lm_less_poll', 2, L, D(2), 0, 5)).stage === null, 'only the teacher turns pages; who missed it gets it, who has it does not');

  // ---------- questions ----------
  ok(await rpc('lm_less_ask', 2, L, D(2), 'Сколько тянуть гунну?', true) === 'ok' && await rpc('lm_less_ask', 54, L, D(54), 'x', false) === 'no', 'a question without a name');
  const q = (await rpc('lm_less_qs', 1, L))[0];
  ok(q.uid === null && q.name === null, 'the teacher does not see whose it is');
  await rpc('lm_less_q', 3, L, q.id, 'too');
  ok((await rpc('lm_less_qs', 1, L))[0].too === 1 && !(await rpc('lm_less_q', 3, L, q.id, 'done')), '«У меня тоже», and only the teacher closes it');
  await rpc('lm_less_ask', 3, L, D(3), 'Это и в середине слова?', false); await rpc('lm_less_q', 1, L, q.id, 'done');
  ok((await rpc('lm_less_qs', 3, L)).filter((x) => !x.done).length === 1, '«Отвечено»');

  // ---------- the quick question ----------
  ok(!(await rpc('lm_less_quiz', 2, L, J({ q: 'a', o: ['1', '2'] }))) && await rpc('lm_less_quiz', 1, L, J({ q: 'Сколько счётов?', o: ['Один', 'Два'], ok: 1 })), 'the teacher asks');
  const quiz = async (n) => (await rpc('lm_less_poll', n, L, D(n), 0, -1)).lesson.quiz;
  let z = await quiz(2);
  ok(z.ok === null && z.all === null, 'the right answer is not told before the end');
  await rpc('lm_less_vote', 2, L, D(2), z.n, 1); await rpc('lm_less_vote', 3, L, D(3), z.n, 0);
  z = await quiz(1); ok(z.all[0] === 1 && z.all[1] === 1 && z.who[uid(3)] === 0, 'the teacher sees who answered what');
  await rpc('lm_less_quiz', 1, L, J({ open: false })); z = await quiz(2);
  ok(z.ok === 1 && z.all[1] === 1 && z.who === null && !(await rpc('lm_less_vote', 4, L, D(4), z.n, 1)), 'then everybody sees the numbers, without names');

  // ---------- the recording ----------
  const part = (n, o) => rpc('lm_less_part', n, L, J({ seg: 0, i: 0, kind: 'a', mime: 'audio/mp4', at: 0, ms: 20000, size: 1000, ...o }));
  ok((await part(1)).r === 'no' && !(await rpc('lm_less_rec', 2, L, true)) && await rpc('lm_less_rec', 1, L, true), 'nothing is recorded until the teacher says so');
  ok((await rpc('lm_less_poll', 2, L, D(2), 0, -1)).lesson.rec === 1, 'and everybody sees it');
  const p1 = await part(1), again = await part(1);
  ok(p1.r === 'ok' && again.path === p1.path && (await part(2)).r === 'no' && (await part(1, { i: 1, size: 9e6 })).r === 'size' && (await part(1, { i: 1, mime: 'text/html' })).r === 'no', 'parts come from the teacher only');
  ok(!(await rpc('lm_less_rec_show', 1, L)), 'an empty recording is not sent to the circle');
  await Q(`insert into storage.objects(bucket_id, name, metadata) values ('media', $1, '{"size": 1000}')`, [p1.path]);
  await rpc('lm_less_log', 1, L, 0, J([[0, { v: 'q' }]]));
  ok(await rpc('lm_less_rec_get', 3, L) === null && (await rpc('lm_less_rec_get', 1, L)).parts.length === 1, 'not shown yet: only the teacher opens it');

  // ---------- the end ----------
  await Q(`update st_lessons set created = now() - interval '40 minutes' where id = $1`, [L]);
  await Q(`update st_less_seats set joined = now() - interval '39 minutes' where lesson = $1 and uid <> $2`, [L, uid(9)]);
  ok(!(await rpc('lm_less_end', 2, L)) && await rpc('lm_less_end', 1, L) && (await rpc('lm_less_poll', 2, L, D(2), 0, -1)).out === 'over' && (await rpc('lm_less_look', 2, C)).lesson === null, 'the teacher ends it for everybody');
  ok((await Q(`select count(*)::int n from chat_msgs where code = $1 and ref->>'t' = 'lesson'`, [C]))[0].n === 1, 'one line in the chat');
  const rep = await rpc('lm_less_report', 1, L);
  ok(rep.who.length === 52 && rep.who.filter((w) => w.sec > 60).length === 49 && rep.who.find((w) => w.uid === uid(2)).spoke && rep.qs === 1 && await rpc('lm_less_report', 2, L) === null, 'who was there, for the teacher only');
  ok(await rpc('lm_less_rec_show', 1, L) && (await rpc('lm_less_rec_get', 3, L)).log.length === 1 && await rpc('lm_less_rec_get', 54, L) === null, 'shown: the circle opens it, a stranger does not');
  const li = (await rpc('lm_less_list', 9, C))[0];
  ok(li.was === false && li.rec.seen === false && (await rpc('lm_less_list', 2, C))[0].was === true, '«Ты пропустил урок» is told to those who were not there');
  const days = (Date.parse(li.rec.till) - Date.now()) / 864e5; ok(days > 29.9 && days < 30.1, 'it lives 30 days');

  // ---------- pushes and the month ----------
  for (const n of [1, 2, 9, 10]) await Q(`insert into push_subs(endpoint, p256dh, auth, prefs, uid) values ($1, 'a', 'b', '{}', $2)`, [`https://push/${n}`, uid(n)]);
  const push = async (what) => (await Q(`select lm_less_rec_push('sec', $1, $2) r`, [what, what === 'new' ? L : null]))[0].r;
  ok((await push('new')).subs.map((s) => s.endpoint).join() === 'https://push/9', 'a push about the recording goes only to those who were not there');
  ok(await push('soon') === null, 'too early to remind');
  await Q(`update st_less_recs set till = now() + interval '2 days' where lesson = $1`, [L]);
  ok((await push('soon')).subs.map((s) => s.endpoint).sort().join() === 'https://push/1,https://push/9' && await push('soon') === null, '3 days before the end: once, to the teacher and to those who have not watched');
  await rpc('lm_less_rec_seen', 9, L); ok((await rpc('lm_less_list', 1, C))[0].rec.seen_n === 1, 'watched');
  await Q(`update st_less_recs set till = now() - interval '1 minute' where lesson = $1`, [L]);
  ok(await rpc('lm_less_rec_get', 9, L) === null, 'after a month it does not open');
  await Q(`select lm_less_sweep('sec')`);
  ok((await Q(`select state from media where path = $1`, [p1.path]))[0].state === 'dead' && (await rpc('lm_less_list', 1, C))[0].rec === null, 'and its files go');

  // ---------- silence ----------
  const L2 = (await rpc('lm_less_enter', 1, C, D(1), J({ title: '' }))).lesson.id; await rpc('lm_less_enter', 2, C, D(2), null);
  await Q(`update st_less_seats set beat = now() - interval '40 seconds' where lesson = $1 and uid = $2`, [L2, uid(1)]); await Q(`update st_lessons set tidied = now() - interval '9 seconds' where id = $1`, [L2]);
  ok((await rpc('lm_less_poll', 2, L2, D(2), 0, -1)).lesson.seats.length === 1, 'the teacher lost the connection: the class waits');
  await Q(`update st_lessons set tidied = now() - interval '9 seconds', seen = now() - interval '6 minutes', created = now() - interval '20 minutes' where id = $1`, [L2]);
  ok((await rpc('lm_less_poll', 2, L2, D(2), 0, -1)).out === 'over', '5 minutes without the teacher: the lesson ends');
}
(async () => {
  await su.connect(); await Q('begin');
  try { await run(); } catch (e) { console.error('FAIL', e.message); process.exitCode = 1; }
  await Q('rollback'); await su.end();
})();
