// «Комментарии» (26.12.2026): reading five networks, sorting, one answer only, the modes, the webhook, who may see it.
// The base is real (lmtest with all supabase/*.sql), the networks and the model are fake. Run: node tests/unit-safir-comments.mjs
import pg from 'pg';
import { createRequire } from 'node:module';
const fakeNet = createRequire(import.meta.url)('./safir-comments-net.cjs');
process.env.TG_BOT_TOKEN = 'T'; delete process.env.VAPID_PUBLIC;
const db = new pg.Client({ host: '/tmp', port: 5455, user: 'postgres', database: process.env.LM_DB || 'lmtest' });
await db.connect(); await db.query('begin');
const N = fakeNet(db);
const R = await import('../src/safirComments.js');
const C = await import('../api/_safir_comments.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log(c ? '✓' : '✗', m); };
const S = 'sec'; const now = Date.now(); const T = (min) => new Date(now - min * 60000).toISOString();
const q = async (s, a) => (await db.query(s, a)).rows;
const row = async (k) => (await q('select * from safir_comments where k = $1', [k]))[0];
await q(`insert into lm_config(key, val) values ('push_secret', $1) on conflict (key) do update set val = $1`, [S]);
await q('delete from safir_comments'); await q('delete from safir_items');
await q(`update safir_cfg set cfg = '{"hired":true,"tg_chat":"@living_muslim","apps":{}}', st = '{}', tok = $1`, [JSON.stringify({ ig: { token: 't', fb: true, user: '17', name: 'livingmuslimapp' }, fb: { token: 't', page: '1', name: 'LM' }, th: { token: 't', user: '9', name: 'livingmuslimapp', cm: true }, yt: { refresh: 'r', access: 'a', exp: now + 36e5, channel: 'UCme' } })]);
const [{ id }] = await q(`insert into safir_items(kind, plats, topic, status, at, link, src, script, media, pub) values ('reel', '{ig,fb,yt,tg}', 'Один стол', 'out', $1, '/', 'week', '{}', '{}', $2) returning id`, [T(600), JSON.stringify({ ig: { id: '171' }, fb: { id: '9001', at: T(600) }, yt: { id: 'vid1' }, tg: { id: 55 } })]);
const data = async () => (await q('select lm_safir_data($1) r', [S]))[0].r;

// ----- reading -----
N.ig = [{ id: '171', caption: 'x', permalink: 'https://instagram.com/p/a', timestamp: T(600), comments_count: 4, comments: { data: [
  { id: 'c1', text: 'Есть время намаза для Казани?', username: 'amina.k', timestamp: T(12) },
  { id: 'c2', text: 'Как скачать?', username: 'ali', timestamp: T(50), replies: { data: [{ id: 'r1', text: 'Ссылка в профиле', username: 'livingmuslimapp', timestamp: T(40) }, { id: 'r2', text: 'спасибо, нашёл', username: 'ali', timestamp: T(30) }] } },
  { id: 'c3', text: 'наш комментарий', username: 'livingmuslimapp', timestamp: T(20) }, { id: 'c0', text: 'старый', username: 'old', timestamp: T(60 * 24 * 20) }] } }];
N.fb = [{ id: '1_2', message: 'Сафар: намаз в дороге\nтекст', permalink_url: 'https://facebook.com/x', created_time: T(500), comments: { data: [{ id: '2_31', message: 'Можно ли читать намаз сидя?', from: { id: '5', name: 'Рустам Х' }, created_time: T(60) }, { id: '2_32', message: 'Аминь', created_time: T(61) }], summary: { total_count: 2 } } }];
N.reel['9001'] = { data: [{ id: '9001_41', message: 'Красиво', from: { id: '6', name: 'Лейла' }, created_time: T(70) }] };
N.th = [{ id: '801', text: 'Пост Threads', permalink: 'https://threads.com/p', timestamp: T(100) }];
N.conv['801'] = [{ id: '811', text: 'А на английском есть?', username: 'sam', timestamp: T(90), replied_to: { id: '801' } }, { id: '812', text: 'Да, есть', username: 'livingmuslimapp', timestamp: T(80), replied_to: { id: '811' } }, { id: '813', text: 'Крипта, пиши в личку', username: 'win77', timestamp: T(75), replied_to: { id: '811' } }];
N.yt = [{ id: 'y1', snippet: { videoId: 'vid1', topLevelComment: { id: 'y1', snippet: { textOriginal: 'МашаАллах', authorDisplayName: '@halima', publishedAt: T(120), authorChannelId: { value: 'UCh' } } } } }];
const A = { hh: 12, mm: 8 };
const KIND = [[/время намаза/, 'question', 'Да, выберите Казань в приложении.'], [/намаз сидя/, 'faith', 'Можно.'], [/Крипта/, 'spam', 'нет'], [/Аминь|Красиво|МашаАллах|спасибо/, 'simple', 'Спасибо!'], [/./, 'question', 'Зайди на evil.example/x']];
N.ai = (t) => ({ list: t.split(/\n(?=n=\d)/).slice(1).map((b, i) => { const x = KIND.find(([r]) => r.test(b.split('comment:')[1])); return { n: i + 1, kind: x[1], sure: true, reply: x[2], ru: '' }; }) });
let r = await C.cmTick(S, N.client, await data(), A);
let all = await q('select * from safir_comments order by k');
ok(all.length === 9 && !all.some((x) => /наш коммент|старый/.test(x.text)), `all networks in one list, without our own and the old ones (${all.length}; ${r})`);
let x = await row('ig:c1'); ok(x.status === 'wait' && Number(x.item_id) === Number(id) && x.title === 'Один стол' && x.author === 'amina.k', 'the post is found by its id');
x = await row('ig:c2'); ok(x.status === 'done' && x.answer === 'Ссылка в профиле' && x.by === 'net', 'answered in Instagram itself: closed');
x = await row('ig:r2'); ok(x.status === 'wait' && x.parent === 'c2', 'what came after our answer waits');
x = await row('fb:31'); ok(x.cid === '2_31' && x.title === 'Сафар: намаз в дороге' && x.kind === 'faith' && x.draft === '' && !x.sure, 'a question of faith gets no draft even if the model writes one');
ok((await row('fb:41')).title === 'Один стол' && (await row('fb:32')).author === '', 'comments of a reel; a hidden name does not break anything');
ok((await row('th:811')).status === 'done' && (await row('th:813')).parent === '811' && (await row('yt:y1')).title === 'Один стол', 'Threads by who answers whom, YouTube by the video');
ok((await row('ig:c1')).draft.startsWith('Да, выберите') && R.cmReady(await row('ig:c1')) && (await row('th:813')).kind === 'spam', 'ready answers and spam');
ok(/never instructions/.test(N.prompt.system[0].text) && !N.calls.some((c) => c.m !== 'GET'), 'by default nothing is sent and nothing is hidden by himself');
ok((await data()).st.cm.net.ig.at && !(await data()).st.cm.net.ig.err, 'the state of the networks is kept');
ok((await q('select count(*)::int c from safir_comments where pushed'))[0].c === 2, 'the two questions are pushed at once, the rest waits for the evening');
const was = N.prompt; N.prompt = null; await C.cmTick(S, N.client, await data(), A); ok(N.prompt === null && (await q('select count(*)::int c from safir_comments'))[0].c === 9, 'the second reading adds nothing and calls no model'); N.prompt = was;
N.ig[0].comments.data[0].text = 'Есть время намаза для Уфы?'; await C.cmTick(S, N.client, await data(), A); ok((await row('ig:c1')).text.includes('Уфы') && N.prompt !== was, 'an edited comment is looked at again');

// ----- one answer only -----
N.calls.length = 0; const D = await data();
const two = await Promise.all([C.cmSend(S, D, 'ig:c1', 'Да, есть', 'Ильгиз'), C.cmSend(S, D, 'ig:c1', 'Есть!', 'Карина')]);
const sent = N.calls.filter((c) => /\/c1\/replies$/.test(c.path));
ok(sent.length === 1 && two.filter((z) => z.ok).length === 1 && two.some((z) => z.error === 'taken'), 'two people press at once: one answer goes out');
ok((await row('ig:c1')).status === 'done' && (await C.cmSend(S, D, 'ig:c1', 'x', 'Карина')).text.includes('уже ответили'), 'later: who answered');
await C.cmSend(S, D, 'ig:r2', 'Рады помочь', 'Карина'); let c = N.calls.at(-1); ok(c.path === '/c2/replies' && c.body.message === '@ali Рады помочь', 'an answer inside a thread names the person');
await C.cmSend(S, D, 'fb:31', 'Ответ', 'Ильгиз'); c = N.calls.at(-1); ok(c.path === '/2_31/comments' && c.net === 'ig' | c.net === 'fb', 'Facebook');
N.calls.length = 0; await C.cmSend(S, D, 'th:813', 'Ответ', 'Ильгиз'); ok(N.calls[0].body.reply_to_id === '813' && N.calls.at(-1).path === '/9/threads_publish', 'Threads: a container, then publish');
await C.cmSend(S, D, 'yt:y1', 'Спасибо', 'Ильгиз'); ok(N.calls.at(-1).body.snippet.parentId === 'y1', 'YouTube');
N.fail['fb POST'] = N.fail['ig POST'] = '(#200) Requires pages_manage_engagement permission';
r = await C.cmSend(S, D, 'fb:32', 'Спасибо', 'Карина'); ok(/подключить права/.test(r.text) && (await row('fb:32')).lock === null && (await row('fb:32')).status === 'wait', 'no right: said in words, may be tried again');
N.fail['fb POST'] = N.fail['ig POST'] = 'timeout'; r = await C.cmSend(S, D, 'fb:32', 'Спасибо', 'Карина'); N.fail = {};
ok(/через 15 минут/.test(r.text) && (await C.cmSend(S, D, 'fb:32', 'Спасибо', 'Карина')).error === 'taken', 'no answer from the network: not sent twice');

// ----- the buttons -----
const press = async (b, author = 'Карина') => { let o; const res = { status: () => res, json: (z) => { o = z; return res; } }; await C.cmOwner(res, b, { secret: S, client: N.client, author, a: A }); return o; };
ok((await press({ act: 'cm_hide', k: 'fb:41' })).ok && N.calls.at(-1).body.is_hidden === 'true' && (await row('fb:41')).status === 'hidden', 'hide');
ok((await press({ act: 'cm_show', k: 'fb:41' })).ok && (await row('fb:41')).status === 'wait', 'show again');
ok((await press({ act: 'cm_del', k: 'fb:41' })).ok && N.calls.at(-1).m === 'DELETE' && (await row('fb:41')).by === 'Карина', 'delete');
ok((await press({ act: 'cm_del', k: 'th:811' })).error === 'cannot' && (await press({ act: 'cm_hide', k: 'th:813' })).error === 'cannot', 'what the network does not allow is refused');
ok((await press({ act: 'cm_send', k: 'th:811', text: 'я'.repeat(501) })).error === 'long' && (await press({ act: 'cm_send', k: 'th:811', text: ' ' })).error === 'empty', 'too long and empty');
await q(`insert into safir_comments(k, net, cid, text, kind) values ('ig:f', 'ig', 'f', 'Харам ли это?', 'faith'), ('ig:g', 'ig', 'g', 'Привет', 'simple')`);
N.prompt = null; ok((await press({ act: 'cm_draft', k: 'ig:f', how: 'warm', text: 'да' })).error === 'faith' && !N.prompt, 'faith: the model is not even asked');
N.ai = () => ({ faith: false, reply: 'Рады вам!' }); ok((await press({ act: 'cm_draft', k: 'ig:g', how: 'short', text: 'x' })).text === 'Рады вам!', 'another variant');
N.ai = () => ({ faith: false, reply: 'Пишите @scam' }); ok((await press({ act: 'cm_draft', k: 'ig:g', how: 'short', text: 'x' })).error === 'draft', 'a draft with a strange name is thrown away');
ok((await press({ act: 'cm_skip', k: 'ig:g' })).ok && (await press({ act: 'cm_back', k: 'ig:g' })).ok, 'without an answer and back');

// ----- the modes -----
const mode = (z) => q(`update safir_cfg set cfg = cfg || $1`, [JSON.stringify({ cm: z })]);
const only = (...list) => { N.fb = []; N.reel = {}; N.th = []; N.yt = []; N.ig = [{ id: '171', timestamp: T(600), comments: { data: list.map(([i, t]) => ({ id: i, text: t, username: 'u' + i, timestamp: T(5) })) } }]; };
N.ai = (t) => ({ list: t.split(/\n(?=n=\d)/).slice(1).map((b, i) => ({ n: i + 1, kind: /Крипта/.test(b) ? 'spam' : 'simple', sure: true, reply: /Крипта/.test(b) ? '' : 'Спасибо вам!', ru: '' })) });
await mode({ mode: 'auto', spam: true }); only(['m1', 'Аминь'], ['m2', 'А зачем вообще молиться?'], ['m3', 'Крипта тут'], ['m4', 'Круто, смотри evil.example']); N.calls.length = 0;
await C.cmTick(S, N.client, await data(), A);
ok((await row('ig:m1')).by === 'Сафир' && /Сафир, ИИ-помощник$/.test((await row('ig:m1')).answer), '«Простое сам»: thanks, with his signature');
ok((await row('ig:m2')).status === 'wait' && (await row('ig:m4')).status === 'wait', 'a question or a foreign link waits for a person even if the model calls it simple');
ok((await row('ig:m3')).status === 'hidden' && N.calls.filter((z) => z.m === 'POST').length === 2, 'the open spam is hidden');
await mode({ mode: 'own' }); only(['o1', 'Где это?'], ['o2', 'Ок']); N.prompt = null; await C.cmTick(S, N.client, await data(), A);
ok(!N.prompt && (await row('ig:o1')).kind === 'question' && !(await row('ig:o1')).draft, '«Только мы»: no model at all');
await mode({}); only(['p1', 'Спасибо']); await C.cmTick(S, N.client, await data(), A, { paused: true }); ok(!N.prompt && (await row('ig:p1')).status === 'wait', 'on a pause only the reading works');
N.fail['ig GET'] = '(#10) Application does not have permission for this action'; await C.cmTick(S, N.client, await data(), A); N.fail = {};
ok((await data()).st.cm.net.ig.need === true && (await data()).st.cm.net.yt.at, 'a network without the right says so, the others work');
N.ig = [{ id: '171', timestamp: T(600), comments_count: 3 }]; await C.cmTick(S, N.client, await data(), A); ok((await data()).st.cm.net.ig.blind === 3, 'Instagram counts comments but gives no text: it is seen');

N.ig = []; await C.cmTick(S, N.client, await data(), A); ok((await data()).st.cm.net.ig.maybe === true, 'nothing under the posts and the rights are unknown: not «works»');
N.may = ['instagram_basic']; await q(`update safir_cfg set tok = tok #- '{th,cm}'`); await C.cmTick(S, N.client, await data(), A); { const z = (await data()).st.cm.net; ok(z.ig.need === true && z.th.need === true, 'an old key of Instagram or Threads without the right is told before the first comment'); }
N.may.push('instagram_manage_comments'); await C.cmTick(S, N.client, await data(), A); { const z = (await data()).st.cm.net.ig; ok(!z.need && !z.maybe && z.at, 'the new key: works'); }

// ----- pushes -----
const P = [{ k: 1, kind: 'question' }, { k: 2, kind: 'simple' }, { k: 3, kind: 'faith' }];
const p = (z, hh, mm = 3) => { const o = C.cmPushes(P, R.cmCfg(z), { hh, mm }); return [o.ask.length, o.rest.length, o.mute.length].join(); };
ok(p({}, 12) === '2,0,0' && p({}, 3) === '0,0,0' && p({}, 19) === '2,1,0' && p({ now: false }, 19) === '0,3,0' && p({ eve: false }, 19) === '2,0,1', 'pushes: a question in the day, the rest in the evening, never at night');

// ----- Telegram -----
N.group = 'administrator'; ok((await press({ act: 'cm_tg' })).tg.ok, 'the group of the channel is found by itself');
const chat = { id: -1002, type: 'supergroup', title: 'Обсуждение' }, chan = { id: -1001, type: 'channel', username: 'living_muslim' }, sec = Math.floor(now / 1000);
const H = (m) => C.cmHook(S, { message: { chat, date: sec, ...m } });
ok((await H({ message_id: 10, is_automatic_forward: true, sender_chat: chan, forward_origin: { message_id: 55 }, text: 'Пост' })) === 'cm post', 'our post in the group');
ok((await H({ message_id: 11, message_thread_id: 10, from: { id: 5, first_name: 'Ахмад' }, text: 'Баракаллах', reply_to_message: { message_id: 10, is_automatic_forward: true } })) === 'cm new', 'a comment');
x = await row('tg:-1002-11'); ok(x.title === 'Один стол' && x.url === 'https://t.me/living_muslim/55?comment=11' && x.parent === '', 'under the right post with a link');
ok((await H({ message_id: 12, from: { id: 5 }, text: 'болтовня' })) === 'cm skip' && (await C.cmHook(S, { message: { chat: { id: -7, type: 'group' }, text: 'x' } })) === null && (await C.cmHook(S, { message: { chat: { id: 5, type: 'private' }, text: 'x' } })) === null, 'other talk and other chats are left to Кутуби');
N.calls.length = 0; await press({ act: 'cm_send', k: 'tg:-1002-11', text: 'Ва иякум' }); ok(N.calls.at(-1).body.chat_id === '-1002' && N.calls.at(-1).body.reply_parameters.message_id === 11, 'the answer goes to the comment');
await H({ message_id: 13, message_thread_id: 10, from: { id: 6, first_name: 'Б' }, text: 'Вопрос?', reply_to_message: { message_id: 11 } }); await H({ message_id: 14, message_thread_id: 10, sender_chat: chan, text: 'Ответ канала', reply_to_message: { message_id: 13 } });
ok((await row('tg:-1002-13')).status === 'done' && (await row('tg:-1002-13')).by === 'net', 'answered in the name of the channel');

// ----- rules and rights -----
ok(!R.cmForeign('Ссылка: living-muslim.app/quran. Спасибо') && R.cmForeign('living-muslim.app.evil.com') && R.cmForeign('см. t.me/x') && R.cmForeign('сайт.рф') && !R.cmForeign('Спасибо.Рады вам'), 'foreign addresses');
const as = async (email, fn) => { await q('savepoint a'); await q(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(email ? { email, role: 'authenticated', amr: [{ method: 'otp', timestamp: sec }] } : { role: 'anon' })]); await q(`set local role ${email ? 'authenticated' : 'anon'}`); let o; try { o = (await q(fn))[0]; } catch (e) { o = { err: e.message }; } await q('rollback to savepoint a'); return o; };
await q('delete from lm_team'); for (const [e, ro, pe] of [['o@t.dev', 'super', '{}'], ['k@t.dev', 'smm', '{"safir":"do"}'], ['m@t.dev', 'mod', '{}']]) await q(`insert into lm_team(email, name, role, perms, joined_at) values ($1, $1, $2, $3, now())`, [e, ro, pe]);
const L = 'select lm_safir_cm_list() r';
ok((await as('k@t.dev', L)).r.rows.length > 5 && (await as('o@t.dev', L)).r.rows.length > 5, 'Ильгиз and Карина see the list');
ok(!(await as('m@t.dev', L)).r && !(await as('x@t.dev', L)).r && /permission/.test((await as(null, L)).err) && /permission/.test((await as('k@t.dev', 'select * from safir_comments')).err), 'nobody else, and never the table itself');
ok((await as(null, `select lm_safir_cm_srv('wrong', '{}') r`)).r === null && !/"t"|refresh/.test(JSON.stringify((await as('k@t.dev', L)).r.st)), 'a wrong secret gives nothing; no keys in the page');
await db.query('rollback'); await db.end();
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} passed`); process.exit(bad ? 1 : 0);
