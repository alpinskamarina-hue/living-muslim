// «Рост Никаха» (26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён). Not a Vercel function (the «_»).
//   • A letter about interest: «Твоя анкета кого-то заинтересовала». 15 minutes after the tap, one a day, no name inside.
//   • A meeting for sisters: a day before, an hour before, a new time, a cancelled meeting. By mail and to the phone.
//   • Three lines for the owner on Friday (api/_khadija.js).
// Who and when is decided in supabase/nikah-grow.sql; each row is taken there once. Before that SQL everything is silent.
import webpush from 'web-push';
import { brevoQuiet, esc } from './_founders.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const HOME = 'https://living-muslim.app';
const G = '#11553a';

/** null: the SQL is not in the base yet. */
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
export const nkMailOff = (tok) => rpc('lm_ng_mail_off', { p_tok: tok });

const offUrl = (tok, kind, en) => `${HOME}/mail?k=${tok}&a=${kind}${en ? '&l=en' : ''}`;
function frame({ en, h, body, btn, href, why, off, offText }) {
  const P = (t) => `<p style="margin:0 0 14px">${esc(t)}</p>`;
  return `<!doctype html><html lang="${en ? 'en' : 'ru'}"><body style="margin:0;background:#f4eee2;padding:20px 10px"><table role="presentation" width="100%"><tr><td align="center"><table role="presentation" width="100%" style="max-width:520px;background:#fffdf8;border-radius:16px;text-align:left"><tr><td style="padding:26px 24px;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#2b2219">
<h1 style="font-family:Georgia,serif;font-size:25px;line-height:1.2;color:${G};margin:0 0 14px">${esc(h)}</h1>
${body.map(P).join('')}
<p style="margin:18px 0"><a href="${esc(href)}" style="display:block;text-align:center;background:${G};color:#fffdf8;text-decoration:none;padding:14px 18px;border-radius:14px;font-weight:bold">${esc(btn)}</a></p>
<p style="border-top:1px solid #e7dcc6;margin:18px 0 0;padding-top:12px;font-size:12px;color:#6b5b47">${esc(why)}<br><a href="${esc(off)}" style="color:${G}">${esc(offText)}</a><br>Living Muslim · living-muslim.app</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** p: a row of lm_ng_mail. The other side is not named: a stranger may see the mailbox. */
export function interestLetter(p) {
  const en = p.lang === 'en', f = p.g === 'f', off = offUrl(p.tok, 'nk', en);
  return { subject: en ? 'Someone is interested in your profile' : 'Твоя анкета кого-то заинтересовала', off, html: frame({ en, off,
    h: en ? 'Someone is interested in your profile' : 'Твоя анкета кого-то заинтересовала',
    body: en ? ['As-salamu alaykum!', `A ${f ? 'brother' : 'sister'} tapped “Interested” on your profile. Have a look at the other profile and decide calmly. You can answer “yes” or “no”.`]
      : ['Ассаляму алейкум!', f ? 'Брат нажал «Интересна» на твоей анкете. Посмотри его анкету и реши спокойно, ответить можно «да» или «нет».' : 'Сестра нажала «Интересен» на твоей анкете. Посмотри её анкету и реши спокойно, ответить можно «да» или «нет».'],
    btn: en ? 'Have a look' : 'Посмотреть', href: `${HOME}/app/?go=nikah&from=mail_nikah${en ? '&lang=en' : ''}`,
    why: en ? 'There are no names in this letter in case someone else sees your mail. No more than one such letter a day.' : 'В письме нет имён и подробностей: вдруг почту увидит кто-то ещё. Не больше одного такого письма в день.',
    offText: en ? 'Turn these letters off' : 'Отключить такие письма' }) };
}

export function whenText(iso, tz, en) {
  const o = { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' };
  try { return new Date(iso).toLocaleString(en ? 'en-GB' : 'ru-RU', { ...o, timeZone: tz }); } catch { return new Date(iso).toLocaleString(en ? 'en-GB' : 'ru-RU', { ...o, timeZone: 'Europe/Amsterdam' }); }
}
/** p: a row of lm_ng_meet_due, k: day | hour | moved | off. The letter and the push of one reminder. */
export function meetNote(p) {
  const en = p.lang === 'en', at = whenText(p.at, p.tz, en), t = `«${p.title}»`, off = offUrl(p.tok, 'meet', en);
  const url = `${HOME}${en ? '/en' : ''}/nikah/m/${p.code}`;
  const X = {
    day: en ? ['The meeting is tomorrow', `${t}, ${at}.`, 'The link will appear on the meeting page an hour before the start.'] : ['Встреча уже скоро', `${t}, ${at}.`, 'Ссылка на эфир появится на странице встречи за час до начала.'],
    hour: en ? ['The meeting starts soon', `${t}, ${at}.`, 'Open the meeting page and tap “Join”. You can keep the camera off.'] : ['Встреча скоро начнётся', `${t}, ${at}.`, 'Открой страницу встречи и нажми «Войти в эфир». Камеру можно не включать.'],
    moved: en ? ['The meeting has a new time', `${t} is now on ${at}.`, 'Your place is kept. If the time does not suit you, cancel on the meeting page.'] : ['У встречи новое время', `${t} теперь пройдёт ${at}.`, 'Твоя запись сохранилась. Если время не подходит, отмени её на странице встречи.'],
    off: en ? ['The meeting is cancelled', `${t}, ${at}, will not take place.`, 'We are sorry. We will write about new meetings on social media.'] : ['Встреча отменена', `${t}, ${at}, не состоится.`, 'Просим прощения. О новых встречах напишем в соцсетях.'],
  }[p.k];
  if (!X) return null;
  return { subject: X[0], off, url: url.replace(HOME, ''), push: { title: X[0], body: X[1] }, html: frame({ en, off, h: X[0], body: [en ? 'As-salamu alaykum!' : 'Ассаляму алейкум!', X[1], X[2]], href: url, btn: en ? 'Meeting page' : 'Страница встречи',
    why: en ? 'You get this letter because you signed up for a meeting of sisters.' : 'Письмо пришло, потому что ты записалась на встречу сестёр.', offText: en ? 'Cancel my sign-up' : 'Отменить запись' }) };
}
const mail = (to, m, sender) => ({ sender: { email: sender, name: 'Living Muslim' }, replyTo: { email: 'hello@living-muslim.app', name: 'Living Muslim' }, to: [{ email: to }], subject: m.subject, htmlContent: m.html,
  headers: { 'List-Unsubscribe': `<${m.off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });

/** From the minute round of api/push-tick.js. Letters of interest go only when mail can be sent, so none is taken in vain. */
export async function nkGrowCron(secret, { dropSub } = {}) {
  const sender = process.env.BREVO_API_KEY ? process.env.BREVO_SENDER : '';
  const due = await rpc('lm_ng_meet_due', { p_secret: secret });
  if (due === null) return 'no sql';
  let mails = 0, pushes = 0;
  for (const p of due) {
    const m = meetNote(p);
    if (!m) continue;
    if (sender && p.email && await brevoQuiet(mail(p.email, m, sender), 'nk meet')) mails++;
    const en = p.lang === 'en';
    for (const s of p.subs || []) {
      const msg = s.quiet ? { title: 'Living Muslim', body: en ? 'Open the app to see it.' : 'Открой приложение, чтобы посмотреть.' } : m.push;
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...msg, tag: `nk-meet-${p.code}`, url: m.url }), { TTL: 3600 }); pushes++; }
      catch (e) { if ((e.statusCode === 404 || e.statusCode === 410) && dropSub) await dropSub(secret, s.endpoint, e.statusCode, 'nkmeet').catch(() => {}); }
    }
  }
  const likes = sender ? (await rpc('lm_ng_mail', { p_secret: secret })) || [] : [];
  let sent = 0;
  for (const p of likes) if (await brevoQuiet(mail(p.email, interestLetter(p), sender), 'nk interest')) sent++;
  return `meet ${due.length}/${mails}m/${pushes}p, interest ${sent}/${likes.length}`;
}

// ---------- Friday ----------
const WHO = { f: 'новых сестёр', m: 'новых братьев', any: 'новых анкет' };
const NET = { 'instagram.com': 'Instagram', 'facebook.com': 'Facebook', 'threads.com': 'Threads', 'threads.net': 'Threads', 'youtube.com': 'YouTube', 'tiktok.com': 'TikTok', 'vk.com': 'ВКонтакте' };
const srcName = (s) => (s.k.startsWith('p:') ? `партнёр ${s.t}` : s.k.startsWith('m:') ? `встреча «${s.t}»` : /^s\d/.test(s.k) ? `пост «${s.t}»` : s.k.startsWith('net:') ? NET[s.k.slice(4)] || s.k.slice(4) : { tg: 'Telegram', find: 'поиск', a: 'анкета, которой поделились', mail: 'письмо', app: 'приложение' }[s.k] || 'неизвестно откуда');
/** Three lines: the goal, what worked, what is in the way. w: lm_ng_week. */
export function weekLines(w) {
  if (!w) return [];
  const g = w.goal || {};
  return [
    `Никах, цель: ${g.set ? `${g.got} из ${g.n} ${WHO[g.who]}.` : `на неделю не поставлена. Новых анкет ${w.made}.`} Знакомств начато: ${w.rooms}.`,
    `Что сработало: ${w.best ? `${srcName(w.best)}, анкет: ${w.best.made}.` : 'пока не видно, источников у новых анкет нет.'}`,
    `Что мешает: ${w.block ? `${w.block.t}${w.block.s ? ` (${w.block.s})` : ''}${w.n > 1 ? `, и ещё ${w.n - 1}` : ''}.` : 'ничего не ждёт.'}`,
  ];
}
export const nkWeek = async (secret) => weekLines(await rpc('lm_ng_week', { p_secret: secret }).catch(() => null));
