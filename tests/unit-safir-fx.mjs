// Короткие звуки и новая библиотека звуков Сафира (14.12.2026). node tests/unit-safir-fx.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const M = await import('../api/_safir_mix.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// the same list in the app (src/safir.ts) and on the server, every one CC0 from a known page
const cli = readFileSync(new URL('../src/safir.ts', import.meta.url), 'utf8');
const ids = [...cli.matchAll(/\{ id: '([a-z0-9_]+)', kind: '(nature|adhan|fx)'/g)].map((m) => m[1]);
ok(JSON.stringify(ids) === JSON.stringify(M.SOUNDS.map((s) => s.id)), 'списки звуков в приложении и на сервере одинаковые');
ok(new Set(ids).size === ids.length, 'id без повторов');
ok(M.SOUNDS.length >= 70, `звуков ${M.SOUNDS.length}`);
ok(M.FX.length >= 30 && M.NATURE.length >= 35, `фон ${M.NATURE.length}, короткие ${M.FX.length}`);
ok(M.SOUNDS.every((s) => /^https:\/\/(cdn\.freesound\.org|upload\.wikimedia\.org)\//.test(s.url) && /^https:\/\/(freesound\.org|commons\.wikimedia\.org)\//.test(s.page)), 'источники');
ok(M.SOUNDS.filter((s) => s.kind === 'fx').every((s) => s.url.includes(s.page.match(/sounds\/(\d+)/)[1])), 'ссылка = страница звука');
// fxOf: only fx ids, inside the reel, sorted, at most 8
const f = M.fxOf({ fx: [{ id: 'page', at: 5 }, { id: 'tap', at: 1 }, { id: 'sea', at: 2 }, { id: 'nope', at: 1 }, { id: 'whoosh', at: 9 }] }, 8);
ok(JSON.stringify(f.map((x) => x.id)) === '["tap","page"]', 'fxOf отбирает');
ok(M.wantsMix({ fx: [{ id: 'tap', at: 0 }] }), 'короткий звук = нужна склейка');
const { fxClean } = await import('../api/_safir.js');
ok(fxClean([{ id: 'tap', at: 99 }, { id: 'sea', at: 1 }], 8)[0].at === 7.7 && fxClean([{ id: 'sea', at: 1 }]).length === 0, 'fxClean');
// writer: the fx of the beats → script.fx
const W = await import('../api/_safir_writer.js');
ok(JSON.stringify(W.fxOfBeats([{ t: '0–2 с', fx: 'tap' }, { t: '2–4 с', fx: 'none' }, { t: '4,5–8 с', fx: 'page' }], 8)) === '[{"id":"tap","at":0},{"id":"page","at":4.5}]', 'кадры → короткие звуки');
// a real mix with ffmpeg: a 4 s video, a bed and two fx (tones instead of the recordings)
const bin = await M.ffmpegBin();
const tmp = '/tmp/safir-fx-test';
spawnSync('mkdir', ['-p', tmp]);
spawnSync(bin, ['-y', '-f', 'lavfi', '-i', 'color=c=blue:s=320x568:d=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', `${tmp}/v.mp4`]);
spawnSync(bin, ['-y', '-f', 'lavfi', '-i', 'anoisesrc=d=2:a=0.1', `${tmp}/bed.mp3`]);
spawnSync(bin, ['-y', '-f', 'lavfi', '-i', 'sine=f=880:d=0.3', `${tmp}/fx.mp3`]);
const raw = readFileSync(`${tmp}/v.mp4`);
const getSound = async (url) => readFileSync(url.includes('/463/') ? `${tmp}/bed.mp3` : `${tmp}/fx.mp3`);
const out = await M.mixVideo(raw, { sound: { id: 'birds' }, fx: [{ id: 'tap', at: 1 }, { id: 'page', at: 2.5 }] }, { getSound });
const probe = await M.probe(bin, (await import('node:fs')).writeFileSync(`${tmp}/o.mp4`, out) || `${tmp}/o.mp4`);
ok(Math.abs(probe.dur - 4) < 0.2, `длина ${probe.dur}`);
const info = spawnSync(bin, ['-i', `${tmp}/o.mp4`, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
ok(/Audio: aac/.test(info) && /max_volume/.test(info), 'есть звук');
// only fx, no bed
const out2 = await M.mixVideo(raw, { fx: [{ id: 'tap', at: 0.5 }] }, { getSound });
(await import('node:fs')).writeFileSync(`${tmp}/o2.mp4`, out2);
ok(/Audio: aac/.test(spawnSync(bin, ['-i', `${tmp}/o2.mp4`], { encoding: 'utf8' }).stderr), 'только короткие звуки, без фона');
console.log(`unit-safir-fx: ${n}/${n} ok`);
