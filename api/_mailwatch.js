// «Письма с кодом» (28.12.2026, макет /mnt/project-files/mail-safe/mockup.png утверждён): did the letter with the sign-in
// code arrive? Not a Vercel function (the «_»). Needs supabase/mail-watch.sql; without it everything is as before.
//   • Brevo is asked for its log of letters (GET /v3/smtp/statistics/events). It allows 5 questions a minute, so one answer
//     serves everybody: at most one in 15 seconds (lm_mail_poll_take), while someone waits on the code screen, and every
//     5 minutes from api/push-tick.js.
//   • Only our letters with a code are kept. The Brevo account is shared with other projects, and a subject has the code
//     in it, so subjects are looked at here and never saved or logged.
//   • POST /api/invest?op=mailstate {key}: the code screen asks about its own letter by the random key of its ticket.
//   • POST /api/invest?op=mailmissed {emails}: the owner's «Отправить» in Штаб → «Нужно от тебя».
import { brevoQuiet, esc, rawBody } from './_founders.js';
import { missedLetter } from '../src/mailMissed.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const HOME = 'https://living-muslim.app';
export const MAIL_DAY = 300; // letters a day on the free plan of Brevo, for all projects together
export const MAIL_LOW = 60;

async function rpc(fn, args, jwt) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** What one event says about the letter. The reason is the answer of the person's mail service. */
export function eventState(event, reason = '') {
  const e = String(event || '').toLowerCase(), w = String(reason || '').toLowerCase();
  if (['delivered', 'opened', 'clicks', 'loadedbyproxy', 'unsubscribed', 'spam'].includes(e)) return 'ok';
  if (e === 'requests') return 'sent';
  if (e === 'deferred') return 'slow';
  if (e === 'invalid') return 'noaddr';
  if (e === 'blocked') return 'refused';
  if (e === 'error') return 'error';
  if (!/bounce/.test(e)) return '';
  if (/[45]\.2\.2|mailbox (is )?full|over ?quota|out of storage|insufficient (system )?storage|quota exceeded/.test(w)) return 'full';
  if (/[45]\.1\.[0-3]\b|(does not|doesn't) exist|no such (user|recipient|domain|mailbox)|unknown (user|recipient)|(user|recipient|address|mailbox|domain|host)( \S+)? (not found|unknown|unavailable)|unable to (find|resolve)|nxdomain|dns|\bmx\b|unrouteable|invalid (recipient|mailbox|address)/.test(w)) return 'noaddr';
  if (/[45]\.7\.\d|spam|policy|blocked|blacklist|reputation|denied|rejected/.test(w)) return 'refused';
  return e.startsWith('hard') ? 'noaddr' : 'refused';
}
const RANK = { sent: 0, slow: 1, error: 2, refused: 2, noaddr: 3, full: 3, ok: 4 };

/** The events of Brevo → one row per letter with a code of ours. */
export function lettersOf(events, sender) {
  const from = String(sender || '').toLowerCase(), by = new Map(), code = new Set();
  for (const e of events || []) {
    if (!e?.messageId || !e.email || String(e.from || '').toLowerCase() !== from) continue;
    if (/(^|\D)\d{6,10}(\D|$)/.test(String(e.subject || ''))) code.add(e.messageId);
    const st = eventState(e.event, e.reason), at = Date.parse(e.date);
    if (!st || !at) continue;
    const x = by.get(e.messageId) || { id: e.messageId, email: String(e.email).toLowerCase(), at, st: 'sent', done: 0 };
    x.at = Math.min(x.at, at);
    if (RANK[st] > RANK[x.st]) x.st = st;
    if (st === 'ok') x.done = x.done ? Math.min(x.done, at) : at;
    by.set(e.messageId, x);
  }
  return [...by.values()].filter((x) => code.has(x.id)).map((x) => ({ ...x, at: new Date(x.at).toISOString(), done: x.done ? new Date(x.done).toISOString() : null }));
}

/** Asks Brevo, when nobody asked in the last 15 seconds, and saves what became of the letters. */
export async function mailPoll(secret, now = Date.now()) {
  const key = process.env.BREVO_API_KEY, sender = process.env.BREVO_SENDER;
  if (!secret || !key || !sender) return 'no brevo';
  let days;
  try { days = await rpc('lm_mail_poll_take', { p_secret: secret }); } catch (e) { if (/ 404$/.test(e.message)) return 'no sql'; throw e; }
  if (!days) return 'asked just now';
  const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?days=${days}&limit=2500&sort=desc`, { headers: { 'api-key': key, accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`brevo ${r.status}`);
  const ev = (await r.json().catch(() => ({}))).events || [];
  const today = new Date(now).toISOString().slice(0, 10);
  const sent = new Set(ev.filter((e) => e.event === 'requests' && new Date(e.date).toISOString().slice(0, 10) === today).map((e) => `${e.messageId}|${e.email}`)).size;
  const rows = lettersOf(ev, sender);
  await rpc('lm_mail_put', { p_secret: secret, p_rows: rows, p_sent: sent });
  return `${rows.length} letters`;
}

/** Broken for everybody? The words for Хаким's urgent push, or null. */
export function mailTrouble(h) {
  if (!h) return null;
  const hm = (iso) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
  const no = 'Новые люди не могут войти по почте, вход через Google работает.';
  if (h.fails >= 3) return { title: 'Письма с кодом не доходят', p: `С ${hm(h.since)} не дошло ни одно письмо, людей: ${h.fails}. ${no}` };
  if (h.lost >= 3) return { title: 'Письма с кодом не уходят', p: `За час не ушло писем: ${h.lost}. ${no}` };
  if (h.err >= 2) return { title: 'Код для входа не отправляется', p: `За час код не получили люди: ${h.err}. ${no}` };
  if (h.slow >= 2) return { title: 'Письма с кодом опаздывают', p: 'Два человека подряд ждали дольше трёх минут. Вход через Google работает.' };
  if (h.sent > MAIL_DAY - MAIL_LOW) return { title: 'Письма на сегодня кончаются', p: `Осталось ${Math.max(0, MAIL_DAY - h.sent)} из ${MAIL_DAY}, вместе с Огледко и Veksa. Когда кончатся, коды перестанут приходить.` };
  return null;
}
/** null: mail-watch.sql is not run yet or there is no answer (nothing to say then); { t } otherwise. */
export async function mailHealth(secret) {
  const h = await rpc('lm_mail_health', { p_secret: secret }).catch(() => null);
  return h ? { t: mailTrouble(h) } : null;
}

const bodyOf = async (req) => { try { return JSON.parse((await rawBody(req)).toString('utf8') || '{}'); } catch { return {}; } };

export async function mailState(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const key = String((await bodyOf(req)).key || ''), secret = process.env.PUSH_SECRET;
  if (!/^[0-9a-f]{32}$/.test(key) || !secret) return res.status(200).json({ st: '' });
  const ask = () => rpc('lm_mail_state', { p_secret: secret, p_key: key });
  try {
    let st = await ask();
    if (st !== 'ok') { await mailPoll(secret).catch((e) => console.error('mail poll', e.message)); st = await ask(); }
    return res.status(200).json({ st: st || '' });
  } catch (e) { if (!/ 404$/.test(e.message)) console.error('mail state', e.message); return res.status(200).json({ st: '' }); }
}

export function missedMail(en) {
  const t = missedLetter(en);
  return { subject: t.subject, html: `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px;line-height:1.5"><p>${esc(t.hi)}</p>${t.p.map((x) => `<p>${esc(x)}</p>`).join('')}
<p><a href="${HOME}/app/?go=login" style="display:inline-block;background:#11553a;color:#fbf4e6;text-decoration:none;padding:11px 18px;border-radius:12px;font-weight:bold">${esc(t.btn)}</a></p>
<p>${esc(t.end)}</p><p style="color:#6b5b47;font-size:12px">Living Muslim · living-muslim.app</p></div>` };
}

export async function mailMissed(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), sender = process.env.BREVO_SENDER;
  if (!jwt) return res.status(401).json({ error: 'auth' });
  if (!sender || !process.env.BREVO_API_KEY) return res.status(200).json({ sent: 0, bad: 0, error: 'brevo' });
  const list = [...new Set(((await bodyOf(req)).emails || []).map((x) => String(x).toLowerCase()))].slice(0, 20);
  let sent = 0, bad = 0;
  for (const email of list) {
    // The database checks again, with the owner's own sign-in: only the super-admin, only a person who is still not in, once.
    const p = await rpc('lm_admin_mail_write', { p_email: email }, jwt).catch(() => null);
    if (!p?.email) continue;
    const m = missedMail(p.lang === 'en');
    if (await brevoQuiet({ sender: { email: sender, name: 'Living Muslim' }, replyTo: { email: 'hello@living-muslim.app', name: 'Living Muslim' }, to: [{ email: p.email }], subject: m.subject, htmlContent: m.html }, 'mail missed')) sent++;
    else { bad++; await rpc('lm_admin_mail_write', { p_email: email, p_undo: true }, jwt).catch(() => null); }
  }
  return res.status(200).json({ sent, bad });
}
