// The room of the owner and a person of the team («Штаб» → Команда → Карина, 26.12.2026): one push for a new message,
// a question or an answer. The text is written by the page itself (lm_desk_say / lm_desk_answer, supabase/karina-hq.sql);
// here only its id comes, and the base says once to whom and what. Not a Vercel function (the «_»); api/ask.js op 'desk'.
import webpush from 'web-push';
import { dropSub, pushNow } from './_hakim.js';

const SITE = 'https://living-muslim.app';
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  return r.json();
}

/** What the phone shows. */
export function deskPush(d) {
  if (d.to === 'owner') return { title: d.kind === 'ask' ? `${d.name}: вопрос к тебе` : `${d.name} пишет`, body: d.body, url: '/hq?v=people&chat=1' };
  return { title: d.ans ? 'Ильгиз ответил' : 'Ильгиз пишет', body: d.body, url: '/hq?v=desk' };
}

/** The lines of the digest: what each person did today (evening), and the questions that wait for him. */
export function deskLines(slot, people) {
  const out = [];
  for (const p of people || []) {
    const pub = p.pub || [];
    const did = [
      pub.length && `на публикацию ${pub.length} (${pub.slice(0, 3).map((t) => `«${t}»`).join(', ')}${pub.length > 3 ? ' и ещё' : ''})`,
      p.groups && `в группы ${p.groups}`, p.nikah && `решений по Никаху ${p.nikah}`, p.done && `дел сделано ${p.done}`,
    ].filter(Boolean);
    const asks = p.asks ? `Ждёт твоего ответа вопросов: ${p.asks}.` : '';
    if (slot === 'pm' && did.length) out.push(`${p.name} сегодня: ${did.join(', ')}.${asks ? ` ${asks}` : ''}`);
    else if (asks) out.push(`${p.name}. ${asks}`);
  }
  return out;
}
export const deskDay = (secret) => rpc('lm_desk_day', { p_secret: secret });

export async function deskOp(res, b, token, secret) {
  if (b.act !== 'ping') return res.status(400).json({ error: 'act' });
  const d = await rpc('lm_desk_ping', { p_id: Number(b.id) || 0 }, token).catch(() => null);
  if (!d || !secret) return res.status(200).json({ sent: 0 });
  const p = deskPush(d);
  if (d.to === 'owner') return res.status(200).json({ sent: await pushNow(secret, null, p.title, p.body, { night: false, url: p.url }).catch(() => 0) });
  let sent = 0;
  if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) {
    webpush.setVapidDetails(SITE, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
    for (const s of (await rpc('lm_desk_phones', { p_secret: secret, p_member: d.member }).catch(() => [])) || []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: p.title, body: String(p.body).slice(0, 180), tag: `desk-${Date.now() % 100000}`, url: p.url }), { TTL: 24 * 3600, urgency: 'high' });
        sent++;
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await dropSub(secret, s.endpoint, e.statusCode, 'desk');
        else console.error('desk push', e?.statusCode || '', String(e?.message || e).slice(0, 120));
      }
    }
  }
  return res.status(200).json({ sent });
}
