// Сафир · a reel in scenes (14.12.2026): the whole chain with a fake AI Gateway and base, real ffmpeg.
// Run: node --import ./tests/safir-video/reg.mjs tests/safir-video/scenes.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
process.env.VERCEL_OIDC_TOKEN = 'x'; process.env.BLOB_READ_WRITE_TOKEN = 'x';
const M = await import(new URL('../../api/_safir_mix.js', import.meta.url).href);
const bin = await M.ffmpegBin();
const tmp = mkdtempSync(path.join(tmpdir(), 'sc-'));
const vid = (name, c, d) => { const f = path.join(tmp, name); execFileSync(bin, ['-y', '-f', 'lavfi', '-i', `color=c=${c}:s=720x1280:d=${d}:r=24`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', f], { stdio: 'ignore' }); return readFileSync(f); };
const files = { 'https://vid.test/a.mp4': vid('a.mp4', '0x334455', 6), 'https://vid.test/b.mp4': vid('b.mp4', '0x886644', 6) };
const jpg = await (await import('sharp')).default({ create: { width: 720, height: 1280, channels: 3, background: '#c98a5a' } }).jpeg().toBuffer();
const items = new Map();
let cost = 0;
const kept = new Map();
globalThis.fetch = async (url, o) => {
  const u = String(url);
  const fn = u.split('/rpc/')[1];
  const b = o?.body ? JSON.parse(o.body) : {};
  const J = (v) => ({ ok: true, text: async () => JSON.stringify(v), json: async () => v });
  if (fn === 'lm_safir_data') return J({ cfg: { hired: true, budget: 40, brand: { logo: 'tr', end: true } }, items: [...items.values()].filter((x) => x.status !== 'fail').map((x) => structuredClone(x)), month: cost });
  if (fn === 'lm_safir_state') return J({ items: [...items.values()].map((x) => structuredClone(x)) });
  if (fn === 'lm_is_admin') return J(true);
  if (fn === 'lm_budget_check' || fn === 'lm_khazin_video_ok') return J(null);
  if (fn === 'lm_safir_srv') { for (const p of b.p_upd || []) { const x = items.get(p.id); const q = p.patch; if (q.status) x.status = q.status; if ('err' in q) x.err = q.err; if (q.add_cost) cost += q.add_cost; if (q.model) x.model = q.model; if (q.script) x.script = { ...x.script, ...q.script }; if (q.media) x.media = { ...x.media, ...q.media }; } return J({ ok: true }); }
  if (fn) return J(null);
  if (files[u]) return { ok: true, arrayBuffer: async () => files[u].buffer.slice(files[u].byteOffset, files[u].byteOffset + files[u].length) };
  if (u.startsWith('https://img.test')) return { ok: true, arrayBuffer: async () => jpg.buffer.slice(jpg.byteOffset, jpg.byteOffset + jpg.length) };
  if (u.startsWith('https://blob.test/')) { const k = kept.get(u); if (k) return { ok: true, arrayBuffer: async () => k }; if (/-s\d+-v\d+\.mp4$/.test(u)) { const f = files['https://vid.test/a.mp4']; return { ok: true, arrayBuffer: async () => f.buffer.slice(f.byteOffset, f.byteOffset + f.length) }; } }
  throw new Error('unexpected ' + url);
};
const S = await import(new URL('../../api/_safir.js', import.meta.url).href);
const Sc = await import(new URL('../../api/_safir_scenes.js', import.meta.url).href);
const C = globalThis.__calls;
let fails = 0; const ok = (c, w) => { console.log(c ? '  ✓' : '  ✗', w); if (!c) fails++; };
// Blob put → keep the bytes so the mix can read the assembled raw video back
const blob = await import('@vercel/blob');
const keepFile = async (p, data) => { const url = 'https://blob.test/' + p; kept.set(url, data.buffer.slice(data.byteOffset, data.byteOffset + data.length)); return url; };

// the helpers
ok(JSON.stringify(Sc.labelOf('КОРАН · Сура Аль-Мульк')) === '{"k":"КОРАН","t":"Сура Аль-Мульк"}' && Sc.labelOf('none') === null && Sc.labelOf('') === null, 'labelOf parses «КАТЕГОРИЯ · название»');
ok(Sc.sceneDurs(S.VIDEO['google/veo-3.1-lite-generate-001'], 3, 12).join() === '4,4,4' && Sc.sceneDurs(S.VIDEO['bytedance/seedance-2.5-flash'], 5, 30).join() === '6,6,6,6,6', 'scene durations fit the model');
const frames = [
  { t: '0–6 с', d: 'Тёмная кухня, телефон светится', prompt: 'dark kitchen', move: 'slow push-in', img: 'https://img.test/1.jpg', label: null, screen: '' },
  { t: '6–12 с', d: 'Экран приложения: время намаза', prompt: 'phone', img: '', label: null, screen: 'prayer' },
  { t: '12–18 с', d: 'Открытый Коран на подставке', prompt: 'quran on a stand', img: 'https://img.test/3.jpg', label: { k: 'КОРАН', t: 'Сура Аль-Мульк' }, screen: '' },
];
const reel = { id: 1, kind: 'reel', status: 'script', topic: 'Один стол', at: new Date(Date.now() + 864e5).toISOString(), plats: ['tg'], dur: 18, model: 'bytedance/seedance-2.5-flash', script: { video_prompt: 'warm kitchen light', frames, subs: { on: true, lines: [{ a: 0, b: 3, t: 'Фаджр скоро' }] } }, media: {}, pub: {} };
items.set(1, structuredClone(reel));
ok(Sc.sceneOn(reel) === true, '18 s reel with 3 frames → in scenes');
const chk = Sc.checkOf({ ...reel, script: { ...reel.script, frames: [{ ...frames[0], d: 'Телефон на столе и Коран' }] } }, {}, S.VIDEO[reel.model]);
ok(chk.some((c) => !c.ok && /Коран без подписи/.test(c.t)) && chk.some((c) => !c.ok && /экран телефона/.test(c.t)) && chk.some((c) => c.ok && /логотип/.test(c.t)), 'check: names a missing label and an AI phone screen');

// 1. «Снимать»: only the AI scenes are paid (6 + 6 s), the screen is free
let r = await S.safirShoot('s', 1, null);
ok(r.ok && Math.abs(r.est - 1.8) < 1e-9 && items.get(1).status === 'shoot', `shoot books 12 filmed seconds: $${r.est}`);
ok(items.get(1).script.frames.filter((f) => f.st === 'todo').length === 2 && !items.get(1).script.frames[1].st, 'two scenes wait, the screen scene does not');
// 2. The cron starts both with their first frame
globalThis.__status = () => ({ status: 'pending' });
const n0 = C.start.length;
await S.sceneTick('s', [...items.values()], null);
ok(C.start.length === n0 + 2 && C.start.slice(n0).every((a) => a.frameImages?.[0]?.frameType === 'first_frame' && a.duration === 6), 'two jobs, each from its drawn first frame, 6 s');
ok(/Animate|One shot of 6 seconds/.test(C.start[n0].prompt) && /No text, no letters/.test(C.start[n0].prompt), 'scene prompt: its shot, no letters');
ok(items.get(1).script.frames.filter((f) => f.st === 'job').length === 2, 'both in work');
// 3. Scene 1 comes, scene 3 is refused by safety → refund of that scene only
globalThis.__status = (op) => (op.n === n0 + 1 ? { status: 'completed', videos: [{ type: 'url', url: 'https://vid.test/a.mp4' }] } : { status: 'error', error: 'blocked by safety filter' });
const c0 = cost;
await S.sceneTick('s', [...items.values()], null);
let it = items.get(1);
ok(it.script.frames[0].st === 'ok' && it.script.frames[0].video && it.script.frames[2].st === 'err' && Math.abs(cost - (c0 - 0.9)) < 1e-9, 'scene 1 ok, scene 3 refused, $0.9 back');
ok(it.media.asm === 'todo', 'nothing in work → assemble');
// 4. Assembly: scene 1 + the real screen (scene 3 failed) → raw, then the mix with the brand
r = await S.asmDue('s', [...items.values()], { brand: { logo: 'tr', end: true } }, { keepFile, screen: async () => readFileSync(new URL('../../public/safir-screens/prayer.png', import.meta.url)) });
it = items.get(1);
ok(it.status === 'ready' && it.media.asm === 'ok' && it.media.raw && /Сцена 3/.test(it.err), `assembled without the failed scene: ${r}`);
ok(it.media.marks.length === 2 && it.media.marks[1].a === 6 && it.media.marks[1].b === 12 && it.media.len === 12, 'marks: 0–6 scene, 6–12 screen');
ok(it.media.mix === 'ok' && it.media.video, 'mixed with captions, logo and end card: ' + it.media.mix);
const out = path.join(tmp, 'out.mp4');
const { writeFileSync } = await import('node:fs');
writeFileSync(out, Buffer.from(kept.get(it.media.video)));
const p = await M.probe(bin, out);
ok(Math.abs(p.dur - 14) < 0.3 && p.w === 720 && p.h === 1280, `final reel 12 s + 2 s end card, 720×1280: ${p.dur}s`);

// 5. «↻ Переснять» scene 3 with «свет как в соседней»: from the last frame of scene 1, old status kept
items.get(1).status = 'ready';
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 2, do: 'redo', ask: '', from: 'prev' });
it = items.get(1);
ok(r.ok && Math.abs(r.est - 0.9) < 1e-9 && it.status === 'ready' && it.script.frames[2].st === 'todo' && it.script.frames[2].from === 'prev', 'redo one scene: $0.9, the reel stays ready');
const n1 = C.start.length;
globalThis.__status = () => ({ status: 'pending' });
await S.sceneTick('s', [...items.values()], null);
ok(C.start.length === n1 + 1 && C.start[n1].frameImages?.[0]?.image?.length > 1000, 'started from the last frame of scene 1');
// 6. The model does not take a first frame → from the words alone, once
globalThis.__startThrow = (a) => (a.frameImages ? 'frameImages not supported by this model' : '');
const j = await S.startJob('google/veo-3.1-lite-generate-001', 8, 'x', 0, jpg, (await import('ai')).experimental_startVideo);
globalThis.__startThrow = null;
ok(j.fr === false && j.op, 'a refused first frame → the job starts without it');
// 7. Free changes: cut, hide, back → assemble again; label → mix only
items.get(1).script.frames[2].st = 'ok'; items.get(1).script.frames[2].video = 'https://vid.test/b.mp4'; items.get(1).script.frames[2].prev = 'https://vid.test/a.mp4';
items.get(1).media.asm = 'ok';
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 0, do: 'cut', cut: [1, 0.5] });
ok(r.ok && items.get(1).script.frames[0].cut.join() === '1,0.5' && items.get(1).media.asm === 'todo', 'cut → assemble again');
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 2, do: 'back' });
ok(r.ok && items.get(1).script.frames[2].video === 'https://vid.test/a.mp4' && items.get(1).script.frames[2].prev === 'https://vid.test/b.mp4', '⟲ back swaps the versions');
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 1, do: 'off' });
ok(r.ok && items.get(1).script.frames[1].off === true, 'hide a scene');
items.get(1).media.asm = 'ok'; items.get(1).media.mix = 'ok';
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 0, do: 'label', label: 'АЗКАРЫ · Утренние' });
ok(r.ok && items.get(1).script.frames[0].label.k === 'АЗКАРЫ' && items.get(1).media.mix === 'todo', 'a label → only a new mix');
r = await S.sceneAct('s', null, null, { act: 'scene', id: 1, n: 2, do: 'up' });
ok(r.ok && items.get(1).script.frames[1].t === '12–18 с', 'move a scene up');
// 8. Assemble again after the changes: hidden screen out, cut applied
items.get(1).media.asm = 'todo';
r = await S.asmDue('s', [...items.values()], {}, { keepFile });
it = items.get(1);
ok(it.media.asm === 'ok' && it.media.marks.length === 2 && Math.abs(it.media.len - 10.5) < 0.01, `cut 1.5 s off scene 1 and the screen hidden: ${it.media.len} s`);
// 9. Redo before the first shooting → «noshot»; labels on a one-shot reel are spread over its frames
items.set(2, { ...structuredClone(reel), id: 2 });
r = await S.sceneAct('s', null, null, { act: 'scene', id: 2, n: 0, do: 'redo' });
ok(r.error === 'noshot', 'one scene again only after the reel is shot');
const ls = Sc.labelsOf({ script: { frames } }, 9);
ok(ls.length === 1 && ls[0].a > 6 && ls[0].b <= 9, 'a one-shot reel: the label sits in its frame\'s third');
console.log(fails ? `${fails} FAILED` : 'ALL OK');
process.exit(fails ? 1 : 0);
