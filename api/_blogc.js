// Comments of the blog without signing in (01.01.2027, supabase/blog-views.sql, макет /mnt/project-files/blog-comments утверждён Ильгизом).
// POST /api/hit?blog=comment {slug, lang, name, body, parent, ts}: «not a robot» is checked with Cloudflare, then the database adds
// the comment as «waiting»; only the server may do it (the push secret). Nobody sees it until Ильгиз presses «Показать».
// blogCommentsCron: the push about new comments, at most one an hour, silent at night.
import { createHash } from 'node:crypto';
import { pushNow } from './_hakim.js';
import { isPaused } from './_pause.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const PROD = /^(www\.)?living-muslim\.(app|vercel\.app)$/;
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const ipOf = (req) => String(req.headers?.['x-real-ip'] || req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (!r.ok) { const e = new Error(`${fn} ${r.status}`); e.status = r.status; throw e; }
  return r.json();
}

/** Without the key, or when Cloudflare does not answer, a guest is not let in: the form then offers to sign in. */
async function human(token, ip) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret || typeof token !== 'string' || !token || token.length > 2048) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }), signal: AbortSignal.timeout(8000) });
    return r.ok && !!(await r.json()).success;
  } catch { return false; }
}

export async function blogComment(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const p = { slug: str(b.slug, 80), lang: b.lang === 'en' ? 'en' : 'ru', name: str(b.name, 40), body: str(b.body, 2000), parent: Number.isSafeInteger(b.parent) ? String(b.parent) : '' };
  if (p.body.length < 2) return res.status(400).json({ error: 'empty' });
  if (!p.name) return res.status(400).json({ error: 'name' });
  const ip = ipOf(req), secret = process.env.PUSH_SECRET;
  if (!(await human(b.ts, ip))) {
    // A test link is not among the addresses of the Cloudflare key: the form shows how it looks, nothing is written.
    const host = str(req.headers['x-forwarded-host'] || req.headers.host, 80).toLowerCase();
    if (process.env.VERCEL_ENV !== 'production' && !PROD.test(host)) return res.status(200).json({ id: 0, status: 'wait', test: true });
    return res.status(403).json({ error: 'robot' });
  }
  try {
    const r = await rpc('lm_blog_comment_guest', { p_secret: secret, p: { ...p, who: createHash('sha256').update(`${secret}|${ip}`).digest('hex').slice(0, 32) } });
    return res.status(200).json(r || { error: 'off' });
  } catch (e) {
    console.error('blog comment', String(e?.message || e).slice(0, 160));
    return res.status(200).json({ error: e?.status === 404 ? 'off' : 'err' }); // off: blog-views.sql has not been run yet
  }
}

const hourAms = (at) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(at));
const many = (n) => { const a = n % 10, c = n % 100; return a === 1 && c !== 11 ? 'новый комментарий' : a >= 2 && a <= 4 && (c < 10 || c >= 20) ? 'новых комментария' : 'новых комментариев'; };
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** The words of the push: [title, body]. */
export function newsText(list) {
  const x = list[0];
  if (list.length === 1) return ['Новый комментарий в блоге', `${x.name}: «${clip(x.body, 120)}»`];
  return [`В блоге ${list.length} ${many(list.length)}`, `${x.name}: «${clip(x.body, 80)}» и ещё ${list.length - 1}`];
}

/** Every minute. At night (23–7 in Amsterdam) the new ones stay untold and go out as one push in the morning. */
export async function blogCommentsCron(secret, targets, now = Date.now()) {
  const h = hourAms(new Date(now));
  if (h >= 23 || h < 7) return 'night';
  let r;
  // While the assistants' pushes are paused the cards stay, no push.
  try { r = await rpc('lm_blog_comment_news', { p_secret: secret, p_take: !isPaused(targets?.settings || {}, 'katiba', now) }); } catch (e) { if (e.status === 404) return 'no sql'; throw e; }
  const list = r?.new || [];
  if (!list.length) return `wait ${r?.wait ?? 0}`;
  const [title, body] = newsText(list);
  return `told ${list.length}, phones ${await pushNow(secret, targets, title, body, { url: '/hq' })}`;
}
