// Previews of links in chats, the server's part (api/_linkCard.js): YouTube addresses and what a page says about itself.
// Run: node tests/unit-link-preview.mjs
import { metaOf, publicIp, ytId } from '../api/_linkCard.js';
let n = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } n++; };
const id = 'jNQXAC9IVRw';
for (const u of [`https://www.youtube.com/watch?v=${id}&t=5`, `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?app=x&v=${id}`, `https://youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}?x=1`, `https://music.youtube.com/watch?v=${id}`]) ok(ytId(u) === id, u);
for (const u of ['https://www.youtube.com/@livingmuslimapp', 'https://www.youtube.com/', `https://notyoutube.com/watch?v=${id}`, 'https://youtu.be/', 'nonsense']) ok(ytId(u) === '', u);
const m = metaOf('<title>x</title><meta property="og:title" content="A &amp; B"><meta content="/p.jpg" property="og:image">');
ok(m.t === 'A & B' && m.img === '/p.jpg', 'og tags');
ok(!publicIp('10.0.0.1') && !publicIp('169.254.169.254') && !publicIp('::1') && publicIp('8.8.8.8'), 'only public servers are asked');
console.log(`✓ ${n} checks`);
