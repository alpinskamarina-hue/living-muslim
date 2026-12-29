// The site as it would be put out, from dist/ and vercel.json, for a trial of the robot (scripts/app-watch.mjs) before a release: test links
// are closed behind a login. Pages of the services come from the real api/hit.js; nothing else of api/ is served. Run: npm run build, then node scripts/app-serve.mjs 5260
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PORT = +(process.argv[2] || 5260), DIST = new URL('../dist', import.meta.url).pathname, HOST = `localhost:${PORT}`;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml' };
// api/hit.js asks its own host over https for the app's page
const real = globalThis.fetch;
globalThis.fetch = (u, o) => real(String(u?.url || u).replace(`https://${HOST}`, `http://${HOST}`), o);
const hit = (await import('../api/hit.js')).default;

// «/test/:k(umrah|salah|hard)» → a regular expression with named groups
const rules = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).rewrites.filter((r) => !r.has && !r.missing).map((r) => {
  const names = [];
  const re = r.source.replace(/:(\w+)(\((?:[^()]|\([^()]*\))*\))?(\*)?/g, (_, n, p, star) => { names.push(n); return p ? `(${p.slice(1, -1).replace(/\((?!\?)/g, '(?:')})` : star ? '(.*)' : '([^/]+)'; });
  return { re: new RegExp(`^${re}$`), names, to: r.destination };
});
const file = (p) => { const f = join(DIST, normalize(p)); return [f, `${f}.html`, join(f, 'index.html')].find((x) => existsSync(x) && statSync(x).isFile()); };

http.createServer(async (q, r) => {
  try {
    const url = new URL(q.url, `http://${HOST}`); let path = decodeURIComponent(url.pathname);
    if (path === '/') path = '/index.html';
    let f = file(path);
    if (!f) for (const x of rules) {
      const m = path.match(x.re); if (!m) continue;
      const to = new URL(x.to.replace(/:(\w+)\*?/g, (_, n) => encodeURIComponent(m[x.names.indexOf(n) + 1] ?? '')), `http://${HOST}`);
      path = to.pathname; for (const [k, v] of to.searchParams) url.searchParams.set(k, v);
      f = file(path); break;
    }
    if (f) { r.setHeader('Content-Type', TYPE[extname(f)] || 'application/octet-stream'); return r.end(q.method === 'HEAD' ? undefined : readFileSync(f)); }
    if (path !== '/api/hit' || q.method !== 'GET') { r.statusCode = 404; return r.end(); }
    q.query = Object.fromEntries(url.searchParams); q.headers.host = HOST;
    r.status = (c) => { r.statusCode = c; return r; };
    r.send = (b) => r.end(b); r.json = (b) => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(b)); };
    r.redirect = (c, to) => { r.statusCode = to ? c : 302; r.setHeader('Location', to || c); r.end(); };
    await hit(q, r);
  } catch (e) { r.statusCode = 500; r.end(String(e?.message)); }
}).listen(PORT, () => console.log(`the site is at http://${HOST}`));
