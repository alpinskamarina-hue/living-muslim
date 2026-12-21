// «Хозяева каналов» (14.12.2026): Амин finds the owner of a letter; Сафир notices reels missing on a network.
// node tests/unit-channel-owners.mjs
import assert from 'node:assert/strict';
import { channelOf, CHANNELS } from '../api/_channels.js';
import { mailTaskText } from '../api/_amin.js';
import { missedOf, missDue, amsterdam } from '../api/_safir.js';
import { readFileSync } from 'node:fs';

let n = 0;
const ok = (name, f) => { f(); n++; console.log('✓', name); };
const ch = (from, subject, body = '', svc = '') => channelOf({ from_addr: from, from_name: '', subject, body }, { svc })?.owner;

ok('YouTube audit reply → Сафир', () => assert.equal(ch('youtube-disputes+2x1@google.com', 'Thank you for your submission', 'YouTube API Services audit'), 'safir'));
ok('Meta → Сафир', () => assert.equal(ch('notification@facebookmail.com', 'Your app Living Muslim Safir'), 'safir'));
ok('Vercel → Хаким (even if YouTube in the footer)', () => assert.equal(ch('notifications@vercel.com', 'Deployment failed', 'follow us on YouTube'), 'hakim'));
ok('Supabase → Хаким', () => assert.equal(ch('noreply@supabase.io', 'Your project is using 80% of disk'), 'hakim'));
ok('Search Console → Рашид', () => assert.equal(ch('sc-noreply@google.com', 'New coverage issue detected for living-muslim.app'), 'rashid'));
ok('Яндекс → Рашид', () => assert.equal(ch('devnull@webmaster.yandex.ru', 'Сайт добавлен'), 'rashid'));
ok('Product Hunt → Башир', () => assert.equal(ch('hello@producthunt.com', 'Your launch is scheduled'), 'bashir'));
ok('NOWPayments → Хазин', () => assert.equal(ch('support@nowpayments.io', 'Payment received'), 'khazin'));
ok('Unknown → none', () => assert.equal(ch('someone@example.org', 'Hello'), undefined));
ok('Amin service name decides when the address says nothing', () => assert.equal(ch('no-reply@accounts.google.com', 'Security alert', '', 'YouTube'), 'safir'));
ok('src/channels.ts mirrors api/_channels.js', () => {
  const src = readFileSync(new URL('../src/channels.ts', import.meta.url), 'utf8');
  for (const c of CHANNELS) assert.ok(src.includes(`id: '${c.id}', name: '${c.name}', owner: '${c.owner}'`), c.id);
});
ok('letter task: data, draft marker, helpers', () => {
  const c = CHANNELS.find((x) => x.id === 'youtube');
  const t = mailTaskText({ from_name: 'YouTube', from_addr: 'y@google.com', subject: 'Audit', body: 'Reply Withdraw' }, { gist: 'автоответ аудита', lang: 'en', act: false }, c);
  assert.match(t, /<letter>Reply Withdraw<\/letter>/);
  assert.match(t, /ЧЕРНОВИК ПИСЬМА:/);
  assert.match(t, /Рашид/);
});

const now = Date.parse('2026-12-14T08:00:00Z');
const cfg = { plats: ['ig', 'yt', 'tg'] };
const tok = { yt: { refresh: 'r' }, ig: { token: 't' }, fb: { token: 'f' } };
const reel = (o = {}) => ({ id: 6, kind: 'reel', status: 'out', at: '2026-12-09T17:00:00Z', plats: ['ig', 'tg', 'fb'], media: { video: 'v.mp4' }, pub: { tg: { id: 5 }, ig: { id: 'a' }, fb: { id: 'b' } }, script: {}, ...o });
ok('reel without YouTube → yt missed', () => assert.deepEqual(missedOf(reel(), cfg, tok, now), ['yt']));
ok('YouTube not connected → nothing', () => assert.deepEqual(missedOf(reel(), cfg, { ...tok, yt: {} }, now), []));
ok('«Не надо» → nothing', () => assert.deepEqual(missedOf(reel({ script: { miss: { yt: { off: true } } } }), cfg, tok, now), []));
ok('already uploaded → nothing', () => assert.deepEqual(missedOf(reel({ script: { miss: { yt: { done: 'x' } } } }), cfg, tok, now), []));
ok('IG switched off for this post is not forced', () => assert.deepEqual(missedOf(reel({ plats: ['tg', 'fb'], pub: { tg: { id: 5 }, fb: { id: 'b' }, yt: { id: 'y' } } }), cfg, tok, now), []));
ok('IG failed (in plats, no id) → ig missed', () => assert.deepEqual(missedOf(reel({ pub: { tg: { id: 5 }, fb: { id: 'b' }, yt: { id: 'y' } } }), cfg, tok, now), ['ig']));
ok('older than 7 days → nothing', () => assert.deepEqual(missedOf(reel({ at: '2026-12-01T10:00:00Z' }), cfg, tok, now), []));
ok('never went out anywhere → nothing', () => assert.deepEqual(missedOf(reel({ pub: {} }), cfg, tok, now), []));
ok('a Telegram post is not a reel → nothing', () => assert.deepEqual(missedOf(reel({ kind: 'tg' }), cfg, tok, now), []));
ok('due in 3 hours by day', () => assert.equal(missDue(new Date('2026-12-14T08:00:00Z')).toISOString(), '2026-12-14T11:00:00.000Z'));
ok('due never at night (→ 09:00 Amsterdam)', () => { const d = missDue(new Date('2026-12-14T20:30:00Z')); const a = amsterdam(d); assert.equal(a.hh, 9); assert.equal(a.day, '2026-12-15'); });
ok('due after midnight → same morning 09:00', () => { const d = missDue(new Date('2026-12-14T23:30:00Z')); const a = amsterdam(d); assert.equal(a.hh, 9); assert.equal(a.day, '2026-12-15'); });
console.log(`ALL OK ${n}`);
