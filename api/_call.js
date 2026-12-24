// Voice calls in chats of two (24.12.2026, supabase/dm-calls.sql, src/calls.ts). Lives inside api/push-tick.js as
// POST /api/push-tick?call=ice|ring|end with { uid, token, call }: the person's own token is checked by the database.
//   ice  — the servers that help two phones find each other. With CF_TURN_KEY_ID and CF_TURN_KEY_TOKEN (Cloudflare
//          Realtime → TURN) a relay is added: mobile networks often do not let phones connect directly.
//   ring — a push to the person being called, at once (the minute cron would be too late).
//   end  — nobody answered: the same notification turns into «Пропущенный звонок».
import webpush from 'web-push';
import { dropSub } from './_hakim.js';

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
export async function iceServers(env = process.env) {
  if (!env.CF_TURN_KEY_ID || !env.CF_TURN_KEY_TOKEN) return STUN;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.CF_TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${env.CF_TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 14400 }), signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    // browsers block port 53, and waiting for it only slows the call down
    const list = [].concat(j.iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    return list.length ? list : STUN;
  } catch (e) { console.error('turn', e?.message); return STUN; }
}

/** What the notification says. `quiet`: the person hides everything religious and personal on the lock screen. */
export function callText(what, from, prefs) {
  const en = prefs.lang === 'en';
  if (prefs.quiet) return { title: en ? 'New message' : 'Новое сообщение', body: en ? 'Open the app to read it.' : 'Открой приложение, чтобы прочитать.' };
  const who = from || (en ? 'Someone' : 'Собеседник');
  return what === 'ring' ? { title: en ? `${who} is calling` : `${who} звонит`, body: en ? 'Tap to answer' : 'Нажми, чтобы ответить' }
    : { title: en ? 'Missed call' : 'Пропущенный звонок', body: en ? `${who} · tap to call back` : `${who} · нажми, чтобы перезвонить` };
}

async function push(secret, call, what, inPrayer) {
  const p = await rpc('lm_call_push', { p_secret: secret, p_call: call, p_what: what });
  if (!p) return null;
  let n = 0;
  await Promise.all((p.subs || []).map(async (s) => {
    const prefs = s.prefs || {};
    const silent = p.muted || (p.quiet && inPrayer(prefs, Date.now()));
    const t = callText(what, p.from, prefs);
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...t, call: what, silent: Boolean(silent), tag: `chat-${p.code}`, url: `/app/?chat=${p.code}` }),
        { TTL: what === 'ring' ? 40 : 3600 * 12, urgency: 'high' });
      n++;
      // the minute cron does not repeat the missed call
      if (what !== 'ring' && p.msg) await rpc('lm_chat_push_mark', { p_secret: secret, p_endpoint: s.endpoint, p_code: p.code, p_id: p.msg }).catch(() => {});
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await dropSub(secret, s.endpoint, err.statusCode, 'call');
    }
  }));
  return n;
}

export async function callApi(req, res, secret, inPrayer) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'post' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const id = String(b.call || '');
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(String(b.uid || ''))) return res.status(400).json({ error: 'bad' });
  const r = await rpc('lm_call_poll', { p_uid: b.uid, p_token: String(b.token || ''), p_call: id, p_dev: '', p_after: -1 }).catch(() => null);
  const c = r?.call;
  if (!c) return res.status(403).json({ error: 'no' });
  const op = req.query.call;
  if (op === 'ice') return c.status === 'end' ? res.status(410).json({ error: 'end' }) : res.status(200).json({ ice: await iceServers() });
  // A test link has no keys for pushes: say nothing about them
  if (!secret || !process.env.VAPID_PRIVATE) return res.status(204).end();
  webpush.setVapidDetails('mailto:admin@living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  if (op === 'ring') return res.status(200).json({ n: c.out ? (await push(secret, id, 'ring', inPrayer).catch(() => null)) ?? 0 : 0 });
  if (op === 'end') return res.status(200).json({ n: (await push(secret, id, 'miss', inPrayer).catch(() => null)) ?? 0 });
  return res.status(400).json({ error: 'op' });
}

/** Every minute: closes calls whose phones went silent. Before dm-calls.sql is run: nothing. */
export const callSweep = (secret) => rpc('lm_call_sweep', { p_secret: secret }).catch(() => null);
