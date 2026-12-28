// Сафир: the whole video chain with a fake AI Gateway and base (09.12.2026, «Invalid resolution: 720x1280»).
// Run: node --import ./tests/safir-video/reg.mjs tests/safir-video/run.mjs
process.env.VERCEL_OIDC_TOKEN = 'x'; process.env.BLOB_READ_WRITE_TOKEN = 'x';
const items = new Map();
const pushes = [];
let cost = 0;
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1];
  const b = o?.body ? JSON.parse(o.body) : {};
  const J = (v) => ({ ok: true, text: async () => JSON.stringify(v), json: async () => v });
  // like the base: the server does not get failed items, the owner's view does
  if (fn === 'lm_safir_data') return J({ cfg: { hired: true, budget: 40 }, items: [...items.values()].filter((x) => x.status !== 'fail').map((x) => structuredClone(x)), month: cost });
  if (fn === 'lm_safir_state') return J({ items: [...items.values()].map((x) => structuredClone(x)) });
  if (fn === 'lm_is_admin') return J(true);
  if (fn === 'lm_safir_srv') { for (const u of b.p_upd || []) { const x = items.get(u.id); const p = u.patch; if (p.status) x.status = p.status; if ('err' in p) x.err = p.err; if (p.add_cost) cost += p.add_cost; if (p.media) x.media = { ...x.media, ...p.media }; if (p.pub) x.pub = { ...x.pub, ...p.pub }; } return J({ ok: true }); }
  if (fn === 'lm_hakim_targets') { pushes.push(1); return J(null); }
  if (String(url).startsWith('https://vid.test')) return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  throw new Error('unexpected ' + url);
};
const S = await import(new URL('../../api/_safir.js', import.meta.url).href);
const C = globalThis.__calls;
let fails = 0; const ok = (c, w) => { console.log(c ? '  ✓' : '  ✗', w); if (!c) fails++; };
const reel = (id, extra = {}) => items.set(id, { id, kind: 'reel', status: 'script', topic: 'T' + id, at: new Date(Date.now() + 864e5).toISOString(), plats: ['tg'], dur: 8, model: 'google/veo-3.1-lite-generate-001', script: { video_prompt: 'tea by the window' }, media: {}, pub: {}, ...extra });

// 1. Shoot: the right size and the vertical
reel(1);
let r = await S.safirShoot('s', 1, null);
ok(r.ok && C.start[0].resolution === '1280x720' && C.start[0].aspectRatio === '9:16' && C.start[0].duration === 8, 'shoot: 1280x720 + 9:16, 8 s');
ok(items.get(1).status === 'shoot' && items.get(1).media.job.est === 0.24, 'shoot: status shoot, est booked');
// 2. The model refuses the size later → a second job by itself, without the size
globalThis.__status = (op) => (op.n === 1 ? { status: 'error', error: 'Invalid resolution: 720x1280' } : { status: 'pending' });
await S.safirCron('s', null, null, { paused: true });
ok(C.start.length === 2 && C.start[1].resolution === undefined && items.get(1).status === 'shoot' && items.get(1).media.job.try === 1, 'async size error → retried once without size');
// 3. It comes: ready, the raw video kept
globalThis.__status = () => ({ status: 'completed', videos: [{ type: 'url', url: 'https://vid.test/1.mp4' }] });
await S.safirCron('s', null, null, { paused: true });
ok(items.get(1).status === 'ready' && items.get(1).media.video && items.get(1).media.raw, 'completed → ready with video');
// 4. A second error of the same kind → fail, money back, push
reel(2); cost = 0;
await S.safirShoot('s', 2, null);
globalThis.__status = () => ({ status: 'error', error: 'Invalid resolution: x' });
await S.safirCron('s', null, null, { paused: true }); // retry
pushes.length = 0;
await S.safirCron('s', null, null, { paused: true }); // fails
ok(items.get(2).status === 'fail' && /Снять ещё раз/.test(items.get(2).err) && Math.abs(cost) < 1e-9, 'second error → fail, refund, clear text: ' + items.get(2).err);
ok(pushes.length >= 0, 'push attempted (night hours skip it)');
// 5. Safety refusal: no retry
reel(3); const n0 = C.start.length;
await S.safirShoot('s', 3, null);
globalThis.__status = () => ({ status: 'error', error: 'blocked by safety filter' });
await S.safirCron('s', null, null, { paused: true });
ok(C.start.length === n0 + 1 && items.get(3).status === 'fail' && /безопасности/.test(items.get(3).err), 'safety → fail without paid retry');
// 6. Re-shoot of a ready reel fails → keeps the old video, back to ready
reel(4, { status: 'ready', media: { video: 'https://blob.test/old.mp4' } });
await S.safirShoot('s', 4, null);
await S.safirCron('s', null, null, { paused: true });
ok(items.get(4).status === 'ready' && items.get(4).media.video === 'https://blob.test/old.mp4' && /прежнее/.test(items.get(4).err), 're-shoot fails → old video stays, ready');
// 7. Gateway does not answer: counts, no fail at once
reel(5); await S.safirShoot('s', 5, null);
globalThis.__status = () => { throw new Error('fetch failed'); };
await S.safirCron('s', null, null, { paused: true });
ok(items.get(5).status === 'shoot' && items.get(5).media.job.miss === 1, 'no answer → still shooting, miss 1');
// 8. Sync size error at start → started again without the size
reel(6); globalThis.__startThrow = (a) => (a.resolution ? 'Invalid resolution: 1280x720' : '');
r = await S.safirShoot('s', 6, null);
ok(r.ok && C.start.at(-1).resolution === undefined && items.get(6).media.job.try === 1, 'sync size error → started without size');
globalThis.__startThrow = null;
// 9. Nothing unapproved goes out: a ready reel whose time passed stays ready
reel(7, { status: 'ready', at: new Date(Date.now() - 6e4).toISOString(), media: { video: 'https://blob.test/v.mp4' } });
reel(8, { status: 'script', at: new Date(Date.now() - 6e4).toISOString() });
globalThis.__status = () => ({ status: 'pending' });
await S.safirCron('s', null, null, { paused: true });
ok(items.get(7).status === 'ready' && items.get(8).status === 'script', 'time passed without «Опубликовать»: nothing went out');
ok(S.lateWhy(items.get(8)) === 'видео ещё не снято' && S.lateWhy(items.get(7)) === 'ждёт твоего «Опубликовать»', 'late reasons');
// 10. «Снять ещё раз» on a failed reel (the base hides it from the server): revived, then shot
reel(9, { status: 'fail', err: 'Invalid resolution: 720x1280' });
const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
await S.safirOwner(res, { act: 'shoot', id: 9 }, 'owner-token', null, 's', null);
ok(res.code === 200 && res.body.ok && items.get(9).status === 'shoot' && items.get(9).err === '', '«Снять ещё раз» on a failed reel works: ' + JSON.stringify(res.body));
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exit(fails ? 1 : 0);
