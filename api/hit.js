// Anonymous visit counter. The browser sends a random id, the page and where it came from;
// country and city come from Vercel's edge headers. The IP address is only compared with the list of data centres
// (api/_dcnet.js) and is not stored anywhere.
import { halalImage, halalPage } from './_halal.js';
import { posterPrint, svcGo, svcImage, svcManifest, svcPage, metalPrices, bingSitemap } from './_svc.js';
import { jobsFeed } from './_jobs.js';
import { newsPage } from './_news.js';
import { tzCountry } from './_tz.js';
import { mcp } from './_mcp.js';
import { isServerNet } from './_dcnet.js';
import { blogComment } from './_blogc.js';
import { blogReviewLive, rashidBlogTasks } from './_rashid_tasks.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse/i;

// Production addresses. Anything else (test links, local copies) is counted apart as 'test'.
const PROD = /^(www\.)?living-muslim\.(app|vercel\.app)$/;
// Towns that are mostly data centres (Amazon, Google, Microsoft, Meta): a visit from there is almost always a robot.
const DC = new Set(['ashburn', 'boardman', 'council bluffs', 'the dalles', 'prineville', 'moses lake', 'luleå', 'lulea',
  'middenmeer', 'eemshaven', 'saint-ghislain', 'hamina', 'clonee']);
// Data centres of Facebook in towns where people live too: only a visit from Facebook without a touch is its link check.
const FB = new Set(['forest city', 'fort worth', 'altoona', 'springfield', 'gallatin']);

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

// GET ?wx=1&lat=&lng=: is it raining here now? Rain radar (Buienradar, Netherlands/Belgium, 5-minute steps)
// plus the Open-Meteo model for everywhere else. Coordinates come rounded to ~1 km; nothing is stored.
async function wx(req, res) {
  const lat = Math.round(Number(req.query.lat) * 100) / 100;
  const lng = Math.round(Number(req.query.lng) * 100) / 100;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return res.status(400).json({ error: 'bad point' });
  const get = async (u, ms = 5000) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); try { return await fetch(u, { signal: c.signal }); } finally { clearTimeout(t); } };
  const out = { radar: null, om: null };
  const tasks = [];
  // Radar covers roughly the Benelux; elsewhere it answers with zeros, so ask only inside its box.
  if (lat > 49.3 && lat < 54.0 && lng > 2.3 && lng < 7.4) {
    tasks.push(get(`https://gpsgadget.buienradar.nl/data/raintext?lat=${lat}&lon=${lng}`).then(async (r) => {
      if (!r.ok) return;
      const v = (await r.text()).trim().split(/\r?\n/).map((l) => Number(l.split('|')[0])).filter((n) => Number.isFinite(n));
      if (!v.length) return;
      const mm = (x) => (x > 0 ? Math.round(10 ** ((x - 109) / 32) * 100) / 100 : 0);
      out.radar = { now: Math.max(mm(v[0]), mm(v[1] ?? 0)), soon: Math.max(...v.slice(0, 6).map(mm)) };
    }).catch(() => {}));
  }
  tasks.push(get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,precipitation&minutely_15=precipitation&past_minutely_15=4&forecast_minutely_15=1&timezone=auto`).then(async (r) => {
    if (!r.ok) return;
    const j = await r.json();
    out.om = { code: Number(j.current?.weather_code ?? 0), p: Number(j.current?.precipitation ?? 0), temp: j.current?.temperature_2m ?? null, time: j.current?.time ?? '', m: j.minutely_15 ?? null };
  }).catch(() => {}));
  await Promise.all(tasks);
  res.setHeader('Cache-Control', 'public, s-maxage=300, max-age=120');
  return res.status(200).json(out);
}

// GET ?ip=1: roughly where this visitor is (city level), from Vercel's edge headers. Used when the browser
// gives no location, so a new person does not start in Amsterdam. Nothing is stored.
function ip(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const h = req.headers;
  const lat = Number(h['x-vercel-ip-latitude']);
  const lng = Number(h['x-vercel-ip-longitude']);
  let city = '';
  try { city = decodeURIComponent(str(h['x-vercel-ip-city'], 120)); } catch { /* keep empty */ }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return res.status(200).json({ ok: false });
  return res.status(200).json({ ok: true, lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100, city: city.slice(0, 60), country: str(h['x-vercel-ip-country'], 2) });
}

export default async function handler(req, res) {
  // living-muslim.app/mcp: the server for ChatGPT and Claude (api/_mcp.js).
  if (req.query?.mcp) return mcp(req, res);
  if (req.method === 'GET' && req.query?.wx) return wx(req, res);
  if (req.method === 'GET' && req.query?.ip) return ip(req, res);
  // living-muslim.app/halal and /halal/<barcode> (rewrites in vercel.json): the scanner page and its link preview.
  if (req.method === 'GET' && req.query?.halal === 'page') return halalPage(req, res);
  if (req.method === 'GET' && req.query?.halal === 'img') return halalImage(req, res);
  // /prayer, /qibla, /zakat, /test/<k>, /circle/<code> (wave 1 of services on their own addresses).
  if (req.method === 'GET' && req.query?.svc === 'page') return svcPage(req, res);
  if (req.method === 'GET' && req.query?.svc === 'img') return svcImage(req, res);
  // /s/<id>: a friend's link to a service that lives only in the app
  if (req.method === 'GET' && req.query?.svc === 'go') return svcGo(req, res);
  if (req.method === 'GET' && req.query?.svc === 'man') return svcManifest(req, res);
  if (req.method === 'GET' && req.query?.svc === 'bingmap') return bingSitemap(req, res);
  if (req.method === 'GET' && req.query?.svc === 'poster') return posterPrint(req, res);
  // «Работа»: open ads of the platforms (api/_jobs.js)
  if (req.method === 'GET' && req.query?.svc === 'jobs') return jobsFeed(req, res);
  if (req.method === 'GET' && req.query?.svc === 'metal') return metalPrices(req, res);
  // Living Muslim News on the open site: /news, /news/<id>-<slug>, /en/news…, /news-sitemap.xml (api/_news.js).
  if (req.method === 'GET' && req.query?.news) return newsPage(req, res);
  // Tasks of Рашид for the authors of «SEO Geo»: the workflow blog-review puts them into blog/_review.json (api/_rashid_tasks.js).
  if (req.method === 'GET' && req.query?.rashid === 'blog') return rashidBlogTasks(req, res);
  // The live list of articles with Ильгиз's and Рашид's notes for the authors (blog/README.md), not hours late like the branch file.
  if (req.method === 'GET' && req.query?.blog === 'review') return blogReviewLive(req, res);
  // A comment under an article, without signing in (api/_blogc.js).
  if (req.method === 'POST' && req.query?.blog === 'comment') return blogComment(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (BOTS.test(req.headers['user-agent'] || '')) return res.status(204).end();
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  let city = '';
  try { city = decodeURIComponent(str(req.headers['x-vercel-ip-city'], 120)); } catch { /* keep empty */ }
  const host = str(req.headers['x-forwarded-host'] || req.headers.host, 80).toLowerCase();
  // Real visitors go to `visits`; the rest is kept apart with the reason (supabase/visits-clean.sql).
  const why = !PROD.test(host) ? 'test' : b.wd ? 'robot' : b.me ? 'me' : DC.has(city.toLowerCase()) ? 'dc'
    : !b.act && req.headers['x-vercel-ip-country'] === 'US' && FB.has(city.toLowerCase()) && /(^|\.)facebook\.com$/.test(str(b.ref, 80)) ? 'fb'
    : isServerNet(req.headers['x-real-ip'] || req.headers['x-forwarded-for']) ? 'net' : '';
  const args = {
    p_vid: str(b.vid, 40), p_page: str(b.page, 20), p_ref: str(b.ref, 80), p_utm: str(b.utm, 60),
    p_country: str(req.headers['x-vercel-ip-country'], 2), p_city: city.slice(0, 60),
    p_device: str(b.device, 10), p_lang: str(b.lang, 5),
  };
  // «Сейчас в приложении» (supabase/online.sql): this page is on screen now. Only people, so nothing with a reason;
  // from a server network the database lets in only a browser it already knows as a person.
  const online = () => (b.on && (!why || why === 'net') ? rpc('lm_online_ping', { p: { vid: args.p_vid, app: !!b.app, sec: str(b.sec, 48), country: args.p_country } }) : null);
  const rpc = (fn, body) => fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // Every article a person opens, read to the end, went on to the app (supabase/blog-views.sql). visits keeps one article a day.
  const article = () => (b.art && !/^(test|robot|me)$/.test(why) ? rpc('lm_blog_view', { p: { vid: args.p_vid, art: str(b.art, 90), ref: args.p_ref, utm: args.p_utm, own: !!b.own, read: !!b.read, app: !!b.toapp } }) : null);
  try {
    if (b.read || b.toapp) { await article(); return res.status(204).end(); }
    if (b.now) { await online(); return res.status(204).end(); }
    const r = await rpc('lm_hit3', { p: { vid: args.p_vid, page: args.p_page, ref: args.p_ref, utm: args.p_utm, country: args.p_country, city: args.p_city,
      device: args.p_device, lang: args.p_lang, host, why, act: !!b.act, up: !!b.up, tzc: tzCountry(b.tz) } });
    // Before visits-live.sql is run the new function is missing: count the old way (it knows no «touched after all»).
    if (r.status === 404 && !b.up) await rpc('lm_hit2', { ...args, p_host: host, p_why: why });
    await Promise.all([online(), article()]);
  } catch { /* counting must never break the page */ }
  res.status(204).end();
}
