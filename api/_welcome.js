// «Ты зарегистрирован» (06.12.2026): the app calls this once after a sign-in on a phone.
// Answers when the account was created; a NEW account (made in the last 2 days) gets the letter «Добро пожаловать»
// 15 minutes later, when the person has looked around (02.01.2027; Brevo keeps it until then),
// once ever (the mark lives in the person's own user_metadata.lm_welcomed, so no table is needed).
import { brevo, esc, rawBody, siteOf } from './_founders.js';
import { letter } from './_letters.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const FRESH = 2 * 864e5;
const WAIT = 15 * 60_000;

/** The key for «Да, пишите мне» (supabase/mail-yes.sql). Null: not run yet, or the person already chose. The letter goes anyway. */
async function invite(token) {
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/lm_mail_invite`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(5000) });
    const k = r.ok ? await r.json() : null;
    return /^[0-9a-f]{32}$/.test(k || '') ? k : '';
  } catch { return ''; }
}

export default async function welcome(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'auth' });
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return res.status(401).json({ error: 'auth' });
  const u = await r.json().catch(() => null);
  if (!u?.id) return res.status(401).json({ error: 'auth' });
  let b = {};
  try { b = JSON.parse((await rawBody(req)).toString('utf8') || '{}'); } catch { /* */ }
  const en = b.lang === 'en';
  const created = u.created_at || '';
  const fresh = Date.now() - (Date.parse(created) || 0) < FRESH;
  let sent = false;
  const sender = process.env.BREVO_SENDER;
  if (fresh && !u.user_metadata?.lm_welcomed && u.email && sender && process.env.BREVO_API_KEY) {
    // mark first, so two phones at once do not both send
    const mark = await fetch(`${SB}/auth/v1/user`, { method: 'PUT', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { lm_welcomed: new Date().toISOString() } }) });
    if (mark.ok) {
      const m = letter('welcome', { lang: en ? 'en' : 'ru', name: u.user_metadata?.name || u.user_metadata?.full_name || '', she: b.she === true, tz: /^[A-Za-z0-9_+/-]{2,40}$/.test(b.tz || '') ? b.tz : '', tok: await invite(token) });
      const mail = { sender: { email: sender, name: 'Living Muslim' }, replyTo: { email: 'hello@living-muslim.app', name: 'Living Muslim' }, to: [{ email: u.email }], subject: m.subject, htmlContent: m.html };
      // Brevo did not take it for later: better now than never.
      sent = await brevo({ ...mail, scheduledAt: new Date(Date.now() + WAIT).toISOString() }, 'welcome') || await brevo(mail, 'welcome');
    } else console.error('welcome: mark', mark.status);
  }
  return res.status(200).json({ created_at: created, fresh, sent });
}

// «Пароль изменён» (07.12.2026): after the person sets or changes a password, one letter to the account's own address.
// Sent only when user_metadata.lm_pw_at (set together with the password) is under 10 minutes old and not mailed yet.
export async function pwDone(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'auth' });
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return res.status(401).json({ error: 'auth' });
  const u = await r.json().catch(() => null);
  const at = u?.user_metadata?.lm_pw_at;
  if (!u?.email || !at || Date.now() - (Date.parse(at) || 0) > 10 * 60_000 || u.user_metadata?.lm_pw_mailed === at) return res.status(200).json({ sent: false });
  let b = {};
  try { b = JSON.parse((await rawBody(req)).toString('utf8') || '{}'); } catch { /* */ }
  const en = b.lang === 'en';
  const out = b.others !== false; // the person may keep the other devices signed in
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY) return res.status(200).json({ sent: false });
  const m = await fetch(`${SB}/auth/v1/user`, { method: 'PUT', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { lm_pw_mailed: at } }) });
  if (!m.ok) return res.status(200).json({ sent: false });
  const site = siteOf(req);
  const when = new Date(at).toLocaleString(en ? 'en-GB' : 'ru-RU', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }) + ' UTC';
  const html = `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px;line-height:1.5">
<h2 style="font-family:Georgia,serif;color:#11553a;margin:0 0 6px">${en ? 'Your password was changed' : 'Пароль изменён'}</h2>
<p>${en ? `The password for your Living Muslim account (${esc(u.email)}) was set or changed on ${when}.${out ? ' Other devices were signed out.' : ''}` : `Пароль аккаунта Living Muslim (${esc(u.email)}) задан или изменён ${when}.${out ? ' На других устройствах выполнен выход.' : ''}`}</p>
<p>${en ? 'If it was you, nothing else to do.' : 'Если это был ты, больше ничего делать не нужно.'}</p>
<p><b>${en ? 'If it was not you:' : 'Если это был не ты:'}</b> ${en ? 'open the sign-in page, choose «Forgot password?», set a new password with a code from this email, and write to us at hello@living-muslim.app.' : 'открой вход, нажми «Забыл пароль?», задай новый пароль по коду из письма и напиши нам на hello@living-muslim.app.'}</p>
<p><a href="${site}/?home&login" style="display:inline-block;background:#11553a;color:#fbf4e6;text-decoration:none;padding:11px 18px;border-radius:12px;font-weight:bold">${en ? 'Sign in' : 'Войти'}</a></p>
<p style="color:#6b5b47;font-size:12px">Living Muslim · living-muslim.app</p></div>`;
  const sent = await brevo({ sender: { email: sender, name: 'Living Muslim' }, to: [{ email: u.email }], subject: en ? 'Living Muslim: password changed' : 'Living Muslim: пароль изменён', htmlContent: html }, 'pwdone');
  return res.status(200).json({ sent });
}

// «Штаб» команды (07.12.2026): the invitation letter. The server asks Supabase, as the super-admin who called,
// for this invite (lm_team_invite_info answers only to a super-admin and only for 10 minutes after the invite).
const ROLE_RU = { country: 'админ страны', mod: 'модератор', journalist: 'журналист', marketer: 'маркетолог', smm: 'соцсети и Никах', dev: 'программист', custom: 'своя роль' };
export async function teamInvite(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'auth' });
  let b = {};
  try { b = JSON.parse((await rawBody(req)).toString('utf8') || '{}'); } catch { /* */ }
  const r = await fetch(`${SB}/rest/v1/rpc/lm_team_invite_info`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_email: String(b.email || '') }) });
  const inv = r.ok ? await r.json().catch(() => null) : null;
  if (!inv?.email) return res.status(200).json({ sent: false });
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY) return res.status(200).json({ sent: false });
  const site = siteOf(req);
  const where = (inv.countries || []).length ? ` (${inv.countries.join(', ')})` : '';
  const till = inv.until ? `<p>Доступ до ${new Date(inv.until).toLocaleDateString('ru-RU', { timeZone: 'UTC' })}.</p>` : '';
  const html = `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px;line-height:1.5">
<h2 style="font-family:Georgia,serif;color:#13294b;margin:0 0 6px">Приглашение в команду Living Muslim</h2>
<p>Ассаляму алейкум${inv.name ? `, ${esc(inv.name)}` : ''}!</p>
<p>Тебя пригласили в Штаб Living Muslim. Роль: <b>${esc(ROLE_RU[inv.role] || inv.role)}${esc(where)}</b>.</p>
${till}
<p><b>Как войти в первый раз:</b></p>
<ol style="padding-left:20px;margin:0 0 14px"><li>Открой Штаб и введи эту почту: ${esc(inv.email)}</li><li>Нажми «Первый вход», код придёт отдельным письмом</li><li>Придумай свой пароль</li></ol>
<p>Потом вход по почте и паролю, а на новом устройстве ещё и код из письма. Если пароль забудется, нажми «Забыли пароль?».</p>
<p><a href="${site}/hq" style="display:inline-block;background:#13294b;color:#fbf4e6;text-decoration:none;padding:11px 18px;border-radius:12px;font-weight:bold">Открыть Штаб</a></p>
<p style="color:#6b5b47;font-size:12px">Всё, что ты делаешь в Штабе, пишется в журнал. Данные людей не выносятся из Штаба и не пересылаются никому. Если ты не ждал этого письма, просто удали его.</p>
<p style="color:#6b5b47;font-size:12px">Living Muslim · living-muslim.app</p></div>`;
  const sent = await brevo({ sender: { email: sender, name: 'Living Muslim' }, to: [{ email: inv.email }], subject: 'Приглашение в Штаб Living Muslim', htmlContent: html }, 'teaminvite');
  return res.status(200).json({ sent });
}
