// Voice calls in chats of two (24.12.2026, supabase/dm-calls.sql, src/calls.ts). Lives inside api/push-tick.js as
// POST /api/push-tick?call=ice|ring|end with { uid, token, call }: the person's own token is checked by the database.
//   ice  — the servers that help two phones find each other. With CF_TURN_KEY_ID and CF_TURN_KEY_TOKEN (Cloudflare
//          Realtime → TURN) a relay is added: mobile networks often do not let phones connect directly.
//   ring — a push to the person being called, at once (the minute cron would be too late).
//          Nobody answers: the same push goes out again every 7 seconds, so the phone sounds like a call, not like a message.
//   end  — nobody answered: the same notification turns into «Пропущенный звонок».
// Conversations in circles (supabase/circle-calls.sql, src/room.ts) come with { uid, token, room } instead of call:
//   ice  — the same servers for somebody who is inside or may come in.
//   room — one push per conversation to the circle: «Ильгиз начал разговор».
// Lessons for 50 (call=lesson): see api/_lesson.js.
// And call=probe with { code }: see PROBE, the check of the connection from Russia at /svyaz/.
import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { later } from './_asst.js';
import { dropSub } from './_hakim.js';
import { createHmac } from 'node:crypto';
import { lessonApi, lessonSweep } from './_lesson.js';
import { ipOf, take } from './_rl.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** One-hour passes to the relay, made for this call. Any trouble: only the free helpers, the call may still work. */
/** Our own relay (coturn with use-auth-secret) for places where Cloudflare is slowed down: LM_TURN_HOST, LM_TURN_SECRET. The phone tries
 *  every road at once and takes the one that works, so nothing has to be switched by hand. Port 443 looks like an ordinary site. */
export function spare(env, ttl) {
  if (!env.LM_TURN_HOST || !env.LM_TURN_SECRET) return [];
  const username = `${Math.floor(Date.now() / 1000) + ttl}:lm`;
  return [{ urls: [`turn:${env.LM_TURN_HOST}:3478?transport=udp`, `turns:${env.LM_TURN_HOST}:443?transport=tcp`], username, credential: createHmac('sha1', env.LM_TURN_SECRET).update(username).digest('base64') }];
}
export async function iceServers(env = process.env, ttl = 14400) { return [...(await ofCloudflare(env, ttl)), ...spare(env, ttl)]; }
async function ofCloudflare(env, ttl) {
  if (!env.CF_TURN_KEY_ID || !env.CF_TURN_KEY_TOKEN) return STUN;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.CF_TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl }), signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    // browsers block port 53, and waiting for it only slows the call down
    const list = [].concat(j.iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    return list.length ? list : STUN;
  } catch (e) { console.error('turn', e?.message); return STUN; }
}

/** What the notification says. `quiet`: the person hides everything religious and personal on the lock screen. */
export function callText(what, from, prefs, video = false) {
  const en = prefs.lang === 'en';
  if (prefs.quiet) return { title: en ? 'New message' : 'Новое сообщение', body: en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.' };
  const who = from || (en ? 'Someone' : 'Собеседник');
  return what === 'ring' ? { title: en ? `${who} is calling${video ? ' with video' : ''}` : `${who} звонит${video ? ' с видео' : ''}`, body: en ? 'Tap to answer' : 'Нажми, чтобы ответить' }
    : { title: en ? (video ? 'Missed video call' : 'Missed call') : video ? 'Пропущенный видеозвонок' : 'Пропущенный звонок', body: en ? `${who} · tap to call back` : `${who} · нажми, чтобы перезвонить` };
}

/** «Ильгиз начал разговор» for the people of the circle. */
export function roomText(title, from, prefs) {
  const en = prefs.lang === 'en';
  if (prefs.quiet) return { title: en ? 'New message' : 'Новое сообщение', body: en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.' };
  const who = from || (en ? 'Someone' : 'Участник');
  return { title: title || (en ? 'Your circle' : 'Круг'), body: en ? `${who} started a talk. Tap to come in` : `${who} начал разговор. Нажми, чтобы войти` };
}

async function pushRoom(secret, room, inPrayer) {
  const p = await rpc('lm_room_push', { p_secret: secret, p_room: room });
  if (!p) return 0;
  let n = 0;
  await Promise.all((p.subs || []).map(async (s) => {
    const prefs = s.prefs || {};
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...roomText(s.title, p.from, prefs), call: 'room', silent: Boolean(inPrayer(prefs, Date.now())), tag: `chat-${p.code}`, url: `/app/?chat=${p.code}` }),
        { TTL: 900, urgency: 'high' });
      n++;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, s.endpoint, err.statusCode, 'room');
    }
  }));
  return n;
}

/** The call rings for 45 seconds (src/calls.ts RING_MS): the first push and up to five more. */
export const AGAIN = { every: 7000, times: 5 };
/** `rings()`: does it still ring? Asked before every push, so an answered or declined call is quiet at once. */
async function ringAgain(list, rings) {
  for (let i = 0; i < AGAIN.times && list.length; i++) {
    await new Promise((r) => setTimeout(r, AGAIN.every));
    if (!(await rings())) return;
    const ok = await Promise.all(list.map(([s, text]) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, text, { TTL: 6, urgency: 'high' }).then(() => true, () => false)));
    list = list.filter((_, k) => ok[k]);
  }
}

async function push(secret, call, what, inPrayer, rings) {
  const p = await rpc('lm_call_push', { p_secret: secret, p_call: call, p_what: what });
  if (!p) return null;
  let n = 0;
  const loud = [];
  await Promise.all((p.subs || []).map(async (s) => {
    const prefs = s.prefs || {};
    const silent = p.muted || (p.quiet && inPrayer(prefs, Date.now()));
    const t = callText(what, p.from, prefs, Boolean(p.video));
    const text = JSON.stringify({ ...t, call: what, id: call, silent: Boolean(silent), tag: `chat-${p.code}`, url: `/app/?chat=${p.code}` });
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        text, { TTL: what === 'ring' ? 40 : 3600 * 12, urgency: 'high' });
      n++;
      if (what === 'ring' && !silent) loud.push([s, text]);
      // the minute cron does not repeat the missed call
      if (what !== 'ring' && p.msg) await rpc('lm_chat_push_mark', { p_secret: secret, p_endpoint: s.endpoint, p_code: p.code, p_id: p.msg }).catch(() => {});
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, s.endpoint, err.statusCode, 'call');
    }
  }));
  if (rings && loud.length) void later(ringAgain(loud, rings));
  return n;
}

/** /svyaz/#<code> (02.01.2027): does the road to Cloudflare carry a lesson from this country? For a few people with the link,
 *  before lessons for 50 are built. The passes live 10 minutes and the link dies by itself; then this and public/svyaz go. */
const PROBE = { hash: 'f0e7bef74f608058f555aa09934b5b2c6e319f51d7e2626a74d42ea0b3461c6d', till: Date.parse('2027-01-20') };
async function probeApi(req, res, b) {
  if (Date.now() > PROBE.till || createHash('sha256').update(String(b.code || '')).digest('hex') !== PROBE.hash) return res.status(403).json({ error: 'no' });
  if (!(await take('call_probe', ipOf(req), 20))) return res.status(429).json({ error: 'slow' });
  return res.status(200).json({ ice: await iceServers(process.env, 600), country: String(req.headers?.['x-vercel-ip-country'] || '') });
}

export async function callApi(req, res, secret, inPrayer) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  if (req.query.call === 'probe') return probeApi(req, res, b);
  if (req.query.call === 'lesson') return lessonApi(req, res, b, { rpc, ice: () => iceServers(), secret, inPrayer });
  if (b.room) return roomApi(req, res, b, secret, inPrayer);
  const id = String(b.call || '');
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(String(b.uid || ''))) return res.status(400).json({ error: 'bad' });
  const poll = () => rpc('lm_call_poll', { p_uid: b.uid, p_token: String(b.token || ''), p_call: id, p_dev: '', p_after: -1 }).catch(() => null);
  const r = await poll();
  const c = r?.call;
  if (!c) return res.status(403).json({ error: 'no' });
  const op = req.query.call;
  if (op === 'ice') return c.status === 'end' ? res.status(410).json({ error: 'end' }) : res.status(200).json({ ice: await iceServers() });
  // A test link has no keys for pushes: say nothing about them
  if (!secret || !process.env.VAPID_PRIVATE) return res.status(204).end();
  webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  if (op === 'ring') return res.status(200).json({ n: c.out ? (await push(secret, id, 'ring', inPrayer, async () => (await poll())?.call?.status === 'ring').catch(() => null)) ?? 0 : 0 });
  if (op === 'end') return res.status(200).json({ n: (await push(secret, id, 'miss', inPrayer).catch(() => null)) ?? 0 });
  return res.status(400).json({ error: 'op' });
}

async function roomApi(req, res, b, secret, inPrayer) {
  const id = String(b.room);
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(String(b.uid || ''))) return res.status(400).json({ error: 'bad' });
  const r = (await rpc('lm_room_poll', { p_uid: b.uid, p_token: String(b.token || ''), p_room: id, p_dev: '', p_after: 0, p_muted: null }).catch(() => null))?.room;
  if (!r) return res.status(403).json({ error: 'no' });
  if (r.over) return res.status(410).json({ error: 'end' });
  if (req.query.call === 'ice') return res.status(200).json({ ice: await iceServers() });
  if (req.query.call !== 'room') return res.status(400).json({ error: 'op' });
  if (!secret || !process.env.VAPID_PRIVATE) return res.status(204).end();
  webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  return res.status(200).json({ n: r.starter === b.uid ? (await pushRoom(secret, id, inPrayer).catch(() => 0)) : 0 });
}

/** Every minute: closes calls and conversations whose phones went silent. Before the SQL files are run: nothing. */
export const callSweep = (secret, inPrayer) => Promise.all([...['lm_call_sweep', 'lm_room_sweep'].map((f) => rpc(f, { p_secret: secret }).catch(() => null)), lessonSweep(rpc, secret, inPrayer).catch(() => null)]);
