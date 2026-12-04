// After the app build: the landing becomes the site root, the app moves to /app/.
import { copyFileSync, mkdirSync, renameSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
mkdirSync('dist/app', { recursive: true });
renameSync('dist/index.html', 'dist/app/index.html');
for (const f of readdirSync('dist')) if (/^quran-.*\.json$/.test(f)) copyFileSync(`dist/${f}`, `dist/app/${f}`);
copyFileSync('landing/index.html', 'dist/index.html');
copyFileSync('landing/privacy.html', 'dist/privacy.html');
mkdirSync('dist/guide', { recursive: true });
copyFileSync('landing/guide.html', 'dist/guide/index.html');
mkdirSync('dist/investors', { recursive: true });
copyFileSync('landing/investors.html', 'dist/investors/index.html');
copyFileSync('landing/investors-deck.pdf', 'dist/investors/LivingMuslim-deck-q7m4x2.pdf');

// Pricing lives on its own page /pricing/ (04.12.2026): hidden while there are no payments.
// Not linked from anywhere, noindex. Built from the landing's head, header, sign-up block and footer
// plus landing/pricing-section.html, so it always matches the landing's look.
{
  const land = readFileSync('landing/index.html', 'utf8');
  const cut = (from, to) => { const i = land.indexOf(from), j = land.indexOf(to, i); if (i < 0 || j < 0) throw new Error(`pricing: not found ${from}`); return land.slice(i, j); };
  const rep = (h, from, to) => { if (!h.includes(from)) throw new Error(`pricing: not found ${from.slice(0, 60)}`); return h.split(from).join(to); };
  let head = land.slice(0, land.indexOf('</header>') + '</header>'.length);
  head = head.replace(/<link rel="(canonical|alternate)"[^>]*>\n/g, '');
  head = rep(head, '<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex, nofollow">');
  head = head.replace(/<title>[^<]*<\/title>/, '<title>Living Muslim · Тарифы · Pricing</title>');
  head = rep(head, "if (q.has('home')) return;", 'return; // the pricing page never redirects to the app');
  head = head.replace(/href="#/g, 'href="/#');
  const join = cut('<section class="final" id="join">', '<footer>');
  let tail = land.slice(land.indexOf('<footer>'));
  tail = rep(tail, 'data-page="landing"', 'data-page="pricing"');
  mkdirSync('dist/pricing', { recursive: true });
  writeFileSync('dist/pricing/index.html', `${head}\n<main id="top">\n${readFileSync('landing/pricing-section.html', 'utf8')}\n${join}</main>\n${tail}`);
}
console.log('landing at /, app at /app/, hidden pricing at /pricing/');
