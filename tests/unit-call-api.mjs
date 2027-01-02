// api/_call.js without the network: who gets what, the relay's servers, the texts. Run: node tests/unit-call-api.mjs
import webpush from 'web-push';
import { AGAIN, callApi, callText, iceServers, roomText } from '../api/_call.js';
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } console.log('✓', m); };
const U = '00000000-0000-4000-a000-000000000001', C = '00000000-0000-4000-a000-0000000000aa';
let call = { status: 'ring', out: true }, pushed = [], marks = 0, turn = null;
const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
globalThis.fetch = async (u, o) => {
  u = String(u); const b = JSON.parse(o.body || '{}');
  if (u.includes('rtc.live')) { if (!turn) return json({}, 500); return json(turn, 201); }
  if (u.endsWith('lm_call_poll')) return json(b.p_token === 'good' ? { call } : null);
  if (u.endsWith('lm_call_push')) return json({ code: 'abc', msg: 7, from: 'Абдуллах', quiet: true, muted: false, subs: [{ endpoint: 'e1', p256dh: 'x', auth: 'y', prefs: { lang: 'ru' } }, { endpoint: 'e2', p256dh: 'x', auth: 'y', prefs: { quiet: true } }] });
  if (u.endsWith('lm_chat_push_mark')) marks++;
  return json(null);
};
AGAIN.every = 20; // 7 seconds in life
webpush.setVapidDetails = () => {}; webpush.sendNotification = async (s, t, o) => { pushed.push([s.endpoint, JSON.parse(t), o]); };
const run = async (op, body, secret = 's', pray = false) => { const r = { h: {}, setHeader() {}, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; }, end() { return this; } }; await callApi({ method: 'POST', query: { call: op }, body }, r, secret, () => pray); return r; };
const me = { uid: U, token: 'good', call: C };
ok((await run('ice', { ...me, token: 'bad' })).c === 403, 'a wrong token gets nothing');
ok((await run('ice', { ...me, call: 'x' })).c === 400, 'a wrong call id gets nothing');
ok((await run('ice', me)).j.ice[0].urls[0].startsWith('stun:'), 'without the relay keys: the free helpers');
const env = { CF_TURN_KEY_ID: 'k', CF_TURN_KEY_TOKEN: 't' };
ok((await iceServers(env))[0].urls[0].startsWith('stun:'), 'the relay is down: the free helpers');
turn = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] }, { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'], username: 'u', credential: 'c' }] };
const l = await iceServers(env);
ok(l.length === 2 && l[1].username === 'u' && !JSON.stringify(l).includes(':53?') && l[1].urls.length === 2 && l[0].urls.length === 1, 'the relay is added, port 53 is left out');
ok((await run('ring', me, '')).c === 204, 'a test link without the push keys stays silent');
process.env.VAPID_PRIVATE = 'x';
const r = await run('ring', me);
ok(r.j.n === 2 && pushed[0][1].title === 'Абдуллах звонит' && pushed[0][1].url === '/app/?chat=abc' && pushed[0][1].silent === false && pushed[0][2].urgency === 'high', 'the call reaches both phones of the person');
ok(!/Абдуллах|звон/i.test(pushed[1][1].title + pushed[1][1].body), 'the discreet mode names nobody');
pushed = []; await run('ring', me, 's', true); ok(pushed[0][1].silent === true, 'after the adhan it comes without sound');
call = { status: 'ring', out: false }; pushed = []; ok((await run('ring', me)).j.n === 0 && !pushed.length, 'the one being called cannot send the push');
pushed = []; await run('end', me); ok(pushed[0][1].title === 'Пропущенный звонок' && marks >= 2, 'a missed call replaces it and the cron does not repeat it');
// nobody answers: the phone sounds again and again, like a call
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
await nap(200); call = { status: 'ring', out: true }; pushed = []; await run('ring', me); ok(pushed.length === 2, 'the answer does not wait for the repeats');
await nap(300); ok(pushed.length === 12 && pushed.every((p) => p[1].tag === 'chat-abc' && p[1].id === C) && pushed[11][2].TTL === 6, 'then five more to each phone, in the same notification');
pushed = []; await run('ring', me); call = { status: 'talk', out: true }; await nap(150); ok(pushed.length === 2, 'answered: no more');
call = { status: 'ring', out: true }; pushed = []; await run('ring', me, 's', true); await nap(150); ok(pushed.length === 2, 'after the adhan it does not repeat');
ok(callText('ring', 'Али', {}, true).title === 'Али звонит с видео' && callText('end', 'Али', {}, true).title === 'Пропущенный видеозвонок' && !/видео/.test(callText('ring', 'Али', { quiet: true }, true).title), 'a video call says so, unless the person hides it');
ok(callText('ring', 'Ali', { lang: 'en' }).title === 'Ali is calling', 'English');

// ---------- conversations in circles ----------
let room = { over: false, starter: U }, asked = 0;
const f0 = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  u = String(u); const b = JSON.parse(o.body || '{}');
  if (u.endsWith('lm_room_poll')) return json(b.p_token === 'good' ? { room } : null);
  if (u.endsWith('lm_room_push')) { asked++; return json(asked > 1 ? null : { code: 'abc', from: 'Ильгиз', subs: [{ endpoint: 'e1', p256dh: 'x', auth: 'y', title: 'Братья · Фаджр', prefs: { lang: 'ru' } }, { endpoint: 'e2', p256dh: 'x', auth: 'y', title: 'Братья · Фаджр', prefs: { quiet: true } }] }); }
  return f0(u, o);
};
const inn = { uid: U, token: 'good', room: C };
ok((await run('ice', { ...inn, token: 'bad' })).c === 403 && (await run('ice', { ...inn, room: 'x' })).c === 400, 'a conversation: a stranger gets no servers');
ok((await run('ice', inn)).j.ice.length > 0, 'a member gets them');
pushed = []; const rr = await run('room', inn);
ok(rr.j.n === 2 && pushed[0][1].title === 'Братья · Фаджр' && pushed[0][1].body === 'Ильгиз начал разговор. Нажми, чтобы войти' && pushed[0][1].call === 'room' && pushed[0][1].silent === false && pushed[0][1].url === '/app/?chat=abc', 'the notification opens the chat of the circle');
ok(!/Ильгиз|Братья|разговор/i.test(pushed[1][1].title + pushed[1][1].body), 'the discreet mode names nobody');
pushed = []; ok((await run('room', inn)).j.n === 0 && !pushed.length, 'the second time nothing goes out');
asked = 0; pushed = []; await run('room', inn, 's', true); ok(pushed[0][1].silent === true, 'after the adhan it comes without sound');
asked = 0; pushed = []; room = { over: false, starter: 'x' }; ok((await run('room', inn)).j.n === 0 && !pushed.length, 'only the one who started can send it');
room = { over: true, starter: U }; ok((await run('ice', inn)).c === 410, 'the conversation is over: nothing');
ok(roomText('', 'Ali', { lang: 'en' }).body === 'Ali started a talk. Tap to come in', 'English');

// ---------- the check of the connection (/svyaz/) ----------
const probe = async (code) => { const r = { setHeader() {}, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; } }; await callApi({ method: 'POST', query: { call: 'probe' }, headers: { 'x-vercel-ip-country': 'RU' }, body: { code } }, r, 's', () => false); return r; };
ok((await probe('x')).c === 403 && (await probe()).c === 403 && !(await probe('x')).j.ice, 'the check of the connection: no passes to the relay without the code from the link');
