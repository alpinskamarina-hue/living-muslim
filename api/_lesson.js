// Online lessons in circles «Учёба», up to 50 people (02.01.2027, supabase/lessons.sql, src/lesson.ts). Lives inside
// api/_call.js as POST /api/push-tick?call=lesson with { uid, token, lesson, dev, op }.
// The voice goes through Cloudflare Realtime SFU: a phone sends its voice there once, and Cloudflare gives it to everybody.
//   new    — a fresh connection for this seat, with the servers that help to reach Cloudflare
//   push   — { sdp, mid, kind: 'mic' | 'scr', n }: starts sending. Who may is decided by the database (lm_less_gate), with the person's own token
//   pull   — { want: [{ u, k, n }] }: gives me the voice or the screen of these people. Answers with an offer
//   answer — { sdp }: my answer to that offer
//   close  — { mids }: stop sending or receiving these
//   start  — the push to the circle «Начался урок», once · rec — the push about a recording to those who were not there
// Names of connections at Cloudflare are told to nobody: whoever knew one could take the voice without coming in.
// Needs CF_SFU_APP_ID and CF_SFU_APP_TOKEN (Cloudflare → Realtime → SFU). Without them: 503 «keys».
import webpush from 'web-push';
import { dropSub } from './_hakim.js';
import { take } from './_rl.js';

const CF = 'https://rtc.live.cloudflare.com/v1/apps';

async function sfu(env, path, body, method = 'POST') {
  const r = await fetch(`${env.CF_SFU_URL || CF}/${env.CF_SFU_APP_ID}${path}`, {
    method, headers: { Authorization: `Bearer ${env.CF_SFU_APP_TOKEN}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(9000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errorCode) { const e = new Error(`sfu ${method} ${path.split('/').pop()} ${r.status} ${j.errorCode || ''}`); e.gone = r.status === 410 || r.status === 404; throw e; }
  return j;
}
const S = (v, n) => (typeof v === 'string' && v.length > 0 && v.length <= n ? v : null);
const sdpOf = (type, v) => { const s = S(v, 200000); return s && { type, sdp: s }; };

/** What the notification says. */
export function lessonText(what, p, title, prefs, teacher) {
  const en = prefs.lang === 'en';
  if (prefs.quiet) return { title: en ? 'New message' : 'Новое сообщение', body: en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.' };
  const t = p.topic ? (en ? ` “${p.topic}”` : ` «${p.topic}»`) : '';
  const day = p.till ? new Date(p.till).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : '';
  const head = title || (en ? 'Your circle' : 'Круг');
  if (what === 'start') return { title: head, body: en ? `The lesson${t} has started. Tap to come in` : `Начался урок${t}. Нажми, чтобы войти` };
  if (what === 'rec') return { title: head, body: en ? `You missed the lesson${t}. The recording is here until ${day}` : `Ты пропустил урок${t}. Запись доступна до: ${day}` };
  return teacher ? { title: head, body: en ? `The recording of the lesson${t} goes on ${day}. Download it if you need it` : `Запись урока${t} скоро удалится: ${day}. Скачай её, если нужна` }
    : { title: head, body: en ? `The recording of the lesson${t} goes on ${day}. Watch it while it is here` : `Запись урока${t} скоро удалится: ${day}. Успей посмотреть` };
}

async function send(secret, what, p, inPrayer) {
  if (!process.env.VAPID_PRIVATE) return 0;
  webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  let n = 0;
  await Promise.all((p.subs || []).map(async (s) => {
    const prefs = s.prefs || {};
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...lessonText(what, p, s.title, prefs, s.uid === p.teacher), ...(what === 'start' ? { call: 'room' } : {}), silent: Boolean(inPrayer(prefs, Date.now())), tag: what === 'start' ? `chat-${p.code}` : `lesson-${p.code}`, url: `/app/?chat=${p.code}` }),
        { TTL: what === 'start' ? 1800 : 86400, urgency: what === 'start' ? 'high' : 'normal' });
      n++;
    } catch (err) { if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, s.endpoint, err.statusCode, 'lesson'); }
  }));
  return n;
}

export async function lessonApi(req, res, b, { rpc, ice, secret, inPrayer, env = process.env }) {
  const uuid = /^[0-9a-f-]{36}$/;
  if (!uuid.test(String(b.lesson || '')) || !uuid.test(String(b.uid || '')) || !/^[\w-]{8,40}$/.test(String(b.dev || ''))) return res.status(400).json({ error: 'bad' });
  const me = { p_uid: b.uid, p_token: String(b.token || ''), p_lesson: b.lesson }, seat = { ...me, p_dev: b.dev };
  if (b.op === 'rec') { // after the lesson nobody is inside: the teacher is known by the recording itself
    const r = await rpc('lm_less_rec_get', me);
    if (!r?.mine || !r.shown) return res.status(403).json({ error: 'no' });
    if (!secret || !(await take('less_rec', b.lesson, 1))) return res.status(200).json({ n: 0 });
    const p = await rpc('lm_less_rec_push', { p_secret: secret, p_what: 'new', p_lesson: b.lesson });
    return res.status(200).json({ n: p ? await send(secret, 'rec', p, inPrayer) : 0 });
  }
  const g = await rpc('lm_less_gate', { ...seat, p_sess: null });
  if (!g) return res.status(403).json({ error: 'no' });
  if (b.op === 'start') {
    if (!g.scr || !secret) return res.status(200).json({ n: 0 }); // only the teacher may show a screen, so this is the teacher
    const p = await rpc('lm_less_push', { p_secret: secret, p_lesson: b.lesson });
    return res.status(200).json({ n: p ? await send(secret, 'start', p, inPrayer) : 0 });
  }
  if (!env.CF_SFU_APP_ID || !env.CF_SFU_APP_TOKEN) return res.status(503).json({ error: 'keys' });
  try {
    if (b.op === 'new') {
      if (!(await take('less_new', b.uid, 120))) return res.status(429).json({ error: 'slow' });
      const [s, servers] = await Promise.all([sfu(env, '/sessions/new'), ice()]);
      if (!S(s.sessionId, 100) || !(await rpc('lm_less_gate', { ...seat, p_sess: s.sessionId }))) return res.status(403).json({ error: 'no' });
      return res.status(200).json({ ice: servers });
    }
    if (!g.sess) return res.status(410).json({ error: 'gone' });
    const at = `/sessions/${encodeURIComponent(g.sess)}`;
    if (b.op === 'push') {
      const kind = b.kind === 'scr' ? 'scr' : 'mic', n = Number(b.n), sd = sdpOf('offer', b.sdp), mid = S(b.mid, 16);
      if (!g[kind]) return res.status(403).json({ error: 'floor' });
      if (!sd || !mid || !Number.isInteger(n) || n < 1 || n > 2e9) return res.status(400).json({ error: 'bad' });
      const r = await sfu(env, `${at}/tracks/new`, { sessionDescription: sd, tracks: [{ location: 'local', mid, trackName: `${kind}${n}` }] });
      if (r.tracks?.some((t) => t.errorCode) || !r.sessionDescription?.sdp) throw new Error(`sfu push ${r.tracks?.[0]?.errorCode}`);
      return res.status(200).json({ sdp: r.sessionDescription.sdp });
    }
    if (b.op === 'pull') {
      const want = (Array.isArray(b.want) ? b.want : []).slice(0, 12).map((w) => ({ w, o: g.list.find((o) => o.u === w?.u && (w.k === 'mic' || w.k === 'scr') && o[w.k] > 0) })).filter((x) => x.o);
      if (!want.length) return res.status(200).json({ tracks: [] });
      const names = want.map(({ w, o }) => ({ u: o.u, k: w.k, n: o[w.k], s: o.s }));
      const r = await sfu(env, `${at}/tracks/new`, { tracks: names.map((x) => ({ location: 'remote', sessionId: x.s, trackName: `${x.k}${x.n}` })) });
      const tracks = names.map((x) => { const t = r.tracks?.find((y) => y.sessionId === x.s && y.trackName === `${x.k}${x.n}`); return { u: x.u, k: x.k, n: x.n, mid: t && !t.errorCode ? String(t.mid) : null }; });
      return res.status(200).json({ tracks, sdp: r.requiresImmediateRenegotiation !== false ? r.sessionDescription?.sdp ?? null : null });
    }
    if (b.op === 'answer') {
      const sd = sdpOf('answer', b.sdp); if (!sd) return res.status(400).json({ error: 'bad' });
      await sfu(env, `${at}/renegotiate`, { sessionDescription: sd }, 'PUT');
      return res.status(200).json({ ok: true });
    }
    if (b.op === 'close') {
      const mids = (Array.isArray(b.mids) ? b.mids : []).filter((m) => S(m, 16)).slice(0, 30);
      if (mids.length) await sfu(env, `${at}/tracks/close`, { tracks: mids.map((mid) => ({ mid })), force: true }, 'PUT');
      return res.status(200).json({ ok: true });
    }
  } catch (e) {
    console.error('lesson', b.op, e?.message);
    return res.status(e?.gone ? 410 : 502).json({ error: e?.gone ? 'gone' : 'sfu' });
  }
  return res.status(400).json({ error: 'op' });
}

/** Every minute: closes lessons left without a teacher, removes recordings older than a month, and reminds 3 days before that. */
export async function lessonSweep(rpc, secret, inPrayer) {
  await rpc('lm_less_sweep', { p_secret: secret });
  for (let i = 0; i < 20; i++) {
    const p = await rpc('lm_less_rec_push', { p_secret: secret, p_what: 'soon', p_lesson: null });
    if (!p) break;
    await send(secret, 'soon', p, inPrayer);
  }
}
