// Helper (not an API function): the title and the picture of a page for a link in a post (24.12.2026, api/ask.js op 'link_card').
// The address comes from a person, so only public web servers are asked: every address, also after a redirect, is checked
// at the moment of connecting, and an answer is cut at a limit.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const HTML_MAX = 600_000, IMG_MAX = 2_500_000;

const bad = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) bad.addSubnet(a, n, 'ipv4');
/** A public address: ordinary IPv4, or global unicast IPv6 (2000::/3) without the ranges that wrap an IPv4 inside. */
export function publicIp(ip) {
  const v = net.isIP(ip);
  if (v === 4) return !bad.check(ip, 'ipv4');
  if (v !== 6) return false;
  const h = ip.toLowerCase();
  return /^[23][0-9a-f]{3}:/.test(h) && !/^(2002|2001:0{0,4}:|2001::|2001:0?db8)/.test(h);
}

const lookup = (host, opts, cb) => dns.lookup(host, { all: true, verbatim: true }, (e, list) => {
  if (e) return cb(e);
  if (!list.length || list.some((x) => !publicIp(x.address))) return cb(new Error('private'));
  return opts?.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
});

function get(url, accept, max, until) {
  return new Promise((ok, no) => {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && !['80', '443'].includes(u.port))) return no(new Error('url'));
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && !publicIp(host)) return no(new Error('private'));
    const left = until - Date.now();
    if (left <= 0) return no(new Error('timeout'));
    const r = (u.protocol === 'https:' ? https : http).get(u, { lookup, agent: false, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LivingMuslimBot/1.0; +https://living-muslim.app)', Accept: accept, 'Accept-Language': 'ru,en;q=0.8', 'Accept-Encoding': 'identity' } }, (s) => {
      if (s.statusCode >= 300 && s.statusCode < 400 && s.headers.location) { r.destroy(); return ok({ to: new URL(s.headers.location, u).href }); }
      if (s.statusCode !== 200) { r.destroy(); return no(new Error(`status ${s.statusCode}`)); }
      const parts = []; let n = 0;
      const end = (cut) => ok({ url: u.href, type: String(s.headers['content-type'] || ''), body: Buffer.concat(parts), cut });
      s.on('data', (d) => { n += d.length; parts.push(d); if (n > max) { end(true); r.destroy(); } });
      s.on('end', () => end(false)); s.on('error', no);
    });
    const t = setTimeout(() => r.destroy(new Error('timeout')), left);
    r.on('close', () => clearTimeout(t)); r.on('error', no);
  });
}
async function follow(url, accept, max, until) {
  let u = url;
  for (let i = 0; i < 5; i++) { const r = await get(u, accept, max, until); if (!r.to) return r; u = r.to; }
  throw new Error('redirects');
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…' };
const code = (n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const text = (s) => String(s || '').replace(/&#(\d+);/g, (_, n) => code(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => code(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();

/** Title, description and picture address of an HTML page. */
export function metaOf(html) {
  const m = {};
  for (const t of html.match(/<meta\b[^>]*>/gi) || []) {
    const at = (k) => { const x = t.match(new RegExp(`\\s${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return x ? x[1] ?? x[2] ?? x[3] : ''; };
    const k = (at('property') || at('name')).toLowerCase();
    if (k && !(k in m)) m[k] = text(at('content'));
  }
  return {
    t: (m['og:title'] || m['twitter:title'] || text((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1])).slice(0, 160),
    s: (m['og:description'] || m['twitter:description'] || m.description || '').slice(0, 240),
    img: m['og:image:secure_url'] || m['og:image'] || m['og:image:url'] || m['twitter:image'] || '',
  };
}

/** {t, s, img: data URL or ''}; throws when the page cannot be read. */
export async function linkCard(url) {
  const until = Date.now() + 9000;
  const p = await follow(url, 'text/html,application/xhtml+xml', HTML_MAX, until);
  if (!/html/i.test(p.type)) throw new Error('not a page');
  const head = p.body.subarray(0, 3000).toString('latin1');
  const cs = (p.type.match(/charset=["']?([\w-]+)/i) || head.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  let html; try { html = new TextDecoder(cs).decode(p.body); } catch { html = p.body.toString('utf8'); }
  const m = metaOf(html);
  let img = '';
  if (m.img) {
    try {
      const r = await follow(new URL(m.img, p.url).href, 'image/webp,image/jpeg,image/png', IMG_MAX, until);
      const mt = (r.type.match(/^image\/(jpeg|png|webp)/i) || [])[0];
      if (mt && !r.cut) img = `data:${mt.toLowerCase()};base64,${r.body.toString('base64')}`;
    } catch { /* a card without a picture */ }
  }
  return { t: m.t, s: m.s, img };
}
