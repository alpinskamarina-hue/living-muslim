// Сафир: the sound and the captions of a reel (09.12.2026, mockup /mnt/project-files/safir-sound).
// The video model shoots without sound; here ffmpeg lays a quiet sound of nature (or an adhan the owner chose) under it
// and burns in short captions in the language of the reel. The raw video stays, so a new sound or new captions cost nothing.
// Only CC0 recordings (no attribution needed, any use). The adhan of the app (Aaqib Azeez) is CC BY-SA: not used here.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile, access, copyFile, chmod } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const FS = 'https://cdn.freesound.org/previews';
/** kind nature: Сафир picks it by the scene. kind adhan: only the owner puts it, on a scene with a mosque or the time of prayer. */
export const SOUNDS = [
  { id: 'sea', kind: 'nature', name: 'Море, волны', url: `${FS}/425/425632_3683160-hq.mp3`, page: 'https://freesound.org/people/molkko/sounds/425632/', by: 'molkko', when: 'sea, shore, beach, waves' },
  { id: 'sea_wind', kind: 'nature', name: 'Море и ветер', url: `${FS}/610/610292_13519256-hq.mp3`, page: 'https://freesound.org/people/aninaninanina/sounds/610292/', by: 'aninaninanina', when: 'windy coast, open sea, horizon' },
  { id: 'brook', kind: 'nature', name: 'Ручей', url: `${FS}/584/584269_5487341-hq.mp3`, page: 'https://freesound.org/people/SamsterBirdies/sounds/584269/', by: 'SamsterBirdies', when: 'stream, river, wudu water, hands in water, garden water' },
  { id: 'rain', kind: 'nature', name: 'Дождь', url: `${FS}/188/188655_1178799-hq.mp3`, page: 'https://freesound.org/people/yzhamua/sounds/188655/', by: 'yzhamua', when: 'rain, window with drops, umbrella, grey day' },
  { id: 'rain_birds', kind: 'nature', name: 'Дождь и птицы', url: `${FS}/521/521360_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/521360/', by: 'BurghRecords', when: 'light rain in a garden or forest, after rain' },
  { id: 'birds', kind: 'nature', name: 'Птицы утром', url: `${FS}/463/463903_7241289-hq.mp3`, page: 'https://freesound.org/people/BurghRecords/sounds/463903/', by: 'BurghRecords', when: 'morning, dawn, Fajr, garden, trees, nature' },
  { id: 'city_morning', kind: 'nature', name: 'Утро в городе, птицы', url: `${FS}/342/342462_3840537-hq.mp3`, page: 'https://freesound.org/people/nick121087/sounds/342462/', by: 'nick121087', when: 'window over a city at dawn, balcony, rooftops' },
  { id: 'fountain', kind: 'nature', name: 'Фонтан во дворе', url: `${FS}/276/276279_4451798-hq.mp3`, page: 'https://freesound.org/people/blukotek/sounds/276279/', by: 'blukotek', when: 'courtyard of a mosque, fountain, ablution place, tiles' },
  { id: 'wind', kind: 'nature', name: 'Тихий ветер, пустыня', url: `${FS}/697/697217_7678208-hq.mp3`, page: 'https://freesound.org/people/dhallcomposer/sounds/697217/', by: 'dhallcomposer', when: 'desert, dunes, open plain, journey, umrah road' },
  { id: 'crickets', kind: 'nature', name: 'Ночь, сверчки', url: `${FS}/245/245834_4205952-hq.mp3`, page: 'https://freesound.org/people/PhilllChabbb/sounds/245834/', by: 'PhilllChabbb', when: 'night, Isha, tahajjud, stars, quiet evening outside' },
  { id: 'fire', kind: 'nature', name: 'Огонь, костёр', url: `${FS}/350/350757_2472895-hq.mp3`, page: 'https://freesound.org/people/aerror/sounds/350757/', by: 'aerror', when: 'fire, fireplace, tea on fire, winter evening' },
  { id: 'adhan', kind: 'adhan', name: 'Красивый азан', url: 'https://upload.wikimedia.org/wikipedia/commons/b/b0/Beautiful_adhan.ogg', page: 'https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg', by: 'Adam-synagda, Wikimedia Commons' },
  { id: 'adhan_cairo', kind: 'adhan', name: 'Азан в Каире, парк аль-Азхар', url: `${FS}/683/683120_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/683120/', by: 'AhmadAiuby' },
  { id: 'adhan_tr', kind: 'adhan', name: 'Азан, Турция', url: `${FS}/639/639494_12946258-hq.mp3`, page: 'https://freesound.org/people/sonically_sound/sounds/639494/', by: 'sonically_sound' },
  { id: 'adhan_sea', kind: 'adhan', name: 'Азан у моря, Кусейр', url: `${FS}/555/555065_8105512-hq.mp3`, page: 'https://freesound.org/people/AhmadAiuby/sounds/555065/', by: 'AhmadAiuby' },
];
export const NATURE = SOUNDS.filter((s) => s.kind === 'nature').map((s) => s.id);
export const soundOf = (id) => SOUNDS.find((s) => s.id === id) || null;
/** Background about 25 %, the adhan about 60 % (mockup). */
export const volOf = (snd) => { const s = soundOf(snd?.id); const v = Number(snd?.vol); return Number.isFinite(v) && v > 0 ? Math.min(1, v) : s?.kind === 'adhan' ? 0.6 : 0.25; };

// ---------- captions (ASS for libass: ffmpeg-static has no drawtext) ----------
export const FONTS = { manrope: { file: 'Manrope-ExtraBold.ttf', name: 'Manrope ExtraBold', bold: 0, italic: 0 }, lora: { file: 'Lora-SemiBoldItalic.ttf', name: 'Lora SemiBold', bold: 0, italic: -1 }, rubik: { file: 'Rubik-Bold.ttf', name: 'Rubik', bold: -1, italic: 0 } };
export const STYLES = ['calm', 'box', 'title'];
const assText = (t) => String(t || '').replace(/[{}\\]/g, '').replace(/\s*\n\s*/g, '\\N').trim();
const ts = (s) => { const x = Math.max(0, s); const h = Math.floor(x / 3600); const m = Math.floor((x % 3600) / 60); const sec = (x % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${sec}`; };
/** Lines of the captions [{a, b, t}] in seconds, fitted into the video: in order, each at least 1.5 s, the last until the end. */
export function fitLines(lines, dur) {
  const ls = (Array.isArray(lines) ? lines : []).map((l) => ({ a: Number(l.a) || 0, b: Number(l.b) || 0, t: String(l.t || '').trim().slice(0, 84) })).filter((l) => l.t).slice(0, 6);
  if (!ls.length) return [];
  const step = dur / ls.length;
  return ls.map((l, i) => {
    let a = l.b > l.a && l.a >= 0 && l.a < dur ? l.a : i * step;
    let b = l.b > l.a ? Math.min(l.b, dur) : (i + 1) * step;
    if (b - a < 1.5) b = Math.min(dur, a + 1.5);
    if (i === ls.length - 1 && dur - b < 1) b = dur;
    a = +a.toFixed(2); b = +b.toFixed(2);
    return { a, b, t: l.t };
  }).filter((l) => l.b > l.a);
}
export function assOf(subs, dur, W = 720, H = 1280) {
  const f = FONTS[subs?.font] || FONTS.manrope;
  const st = STYLES.includes(subs?.style) ? subs.style : 'box';
  const k = H / 1280;
  // colours are &HAABBGGRR
  const S = {
    calm: { size: 54, fore: '&H00FFFFFF', out: '&H00201810', back: '&H96000000', border: 1, outline: 2.5, shadow: 2, align: 2, mv: 230 },
    box: { size: 48, fore: '&H001C212B', out: '&H14F0F8FF', back: '&H14F0F8FF', border: 3, outline: 10, shadow: 0, align: 2, mv: 240 },
    title: { size: 66, fore: '&H00FFFFFF', out: '&H00201810', back: '&H80000000', border: 1, outline: 1.5, shadow: 3, align: 8, mv: 170 },
  }[st];
  const lines = fitLines(subs?.lines, dur);
  return { lines, text: `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: S,${f.name},${Math.round(S.size * k)},${S.fore},${S.fore},${S.out},${S.back},${f.bold},${f.italic},0,0,100,100,0,0,${S.border},${S.outline},${S.shadow},${S.align},${Math.round(64 * k)},${Math.round(64 * k)},${Math.round(S.mv * k)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.map((l) => `Dialogue: 0,${ts(l.a)},${ts(l.b)},S,,0,0,0,,{\\fad(250,250)}${assText(l.t)}`).join('\n')}
` };
}

// ---------- ffmpeg ----------
export const FONT_DIR = path.join(process.cwd(), 'api', '_safir_fonts');
export async function ffmpegBin() {
  // vercel.json ships node_modules/ffmpeg-static/ffmpeg with api/push-tick.js only (80 MB), not with every function
  for (const p of [process.env.FFMPEG_PATH, path.join(process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg')].filter(Boolean)) {
    try { await access(p, constants.X_OK); return p; } catch { /* not executable? */ }
    try {
      await access(p);
      // the bundle can lose the executable bit: a copy in /tmp
      const t = path.join(tmpdir(), 'ffmpeg');
      try { await access(t, constants.X_OK); return t; } catch { await copyFile(p, t); await chmod(t, 0o755); return t; }
    } catch { /* next */ }
  }
  throw new Error('mix: no ffmpeg');
}
export function run(bin, args, ms = 240000) {
  return new Promise((ok, bad) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('mix: timeout')); }, ms);
    p.on('close', (c) => { clearTimeout(t); c === 0 ? ok(err) : bad(new Error(`mix: ffmpeg ${c} ${err.split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)}`)); });
    p.on('error', (e) => { clearTimeout(t); bad(e); });
  });
}
export async function probe(bin, file) {
  const out = await new Promise((ok) => { const p = spawn(bin, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; p.stderr.on('data', (d) => { e += d; }); p.on('close', () => ok(e)); });
  const m = out.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = out.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  return { dur: m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : 0, w: v ? +v[1] : 720, h: v ? +v[2] : 1280 };
}
async function fetchBuf(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'LivingMuslim/1.0 (+https://living-muslim.app)' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`mix: sound ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Does this item need a mix at all: a sound or captions. */
export const wantsMix = (sc) => Boolean(soundOf(sc?.sound?.id) || (sc?.subs?.on && (sc.subs.lines || []).some((l) => String(l?.t || '').trim())));

/**
 * raw video (Buffer) + script.sound + script.subs → mp4 Buffer (H.264 + AAC).
 * getSound(url) can be swapped in tests; by default the recording is fetched from its CC0 source.
 */
export async function mixVideo(raw, { sound, subs } = {}, { getSound = fetchBuf } = {}) {
  const bin = await ffmpegBin();
  const dir = await mkdtemp(path.join(tmpdir(), 'safir-'));
  try {
    const vin = path.join(dir, 'in.mp4');
    await writeFile(vin, raw);
    const { dur, w, h } = await probe(bin, vin);
    if (!dur) throw new Error('mix: no video');
    const args = ['-hide_banner', '-y', '-i', vin];
    const s = soundOf(sound?.id);
    let af = null;
    if (s) {
      const ain = path.join(dir, 'snd');
      await writeFile(ain, await getSound(s.url));
      if (s.kind === 'nature') args.push('-stream_loop', '-1');
      args.push('-i', ain);
      const v = volOf(sound).toFixed(2);
      const outAt = Math.max(0, dur - (s.kind === 'adhan' ? 1.5 : 1)).toFixed(2);
      // the adhan starts at its first word (silence cut), the nature sound fades in; both fade out at the end
      af = `[1:a]${s.kind === 'adhan' ? 'silenceremove=start_periods=1:start_threshold=-38dB:start_silence=0.1,' : ''}aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:${dur.toFixed(2)},asetpts=N/SR/TB,volume=${v},afade=t=in:d=${s.kind === 'adhan' ? 0.3 : 1},afade=t=out:st=${outAt}:d=${s.kind === 'adhan' ? 1.5 : 1}[a]`;
    }
    const ass = subs?.on ? assOf(subs, dur, w, h) : null;
    let vf = null;
    if (ass?.lines.length) {
      const af2 = path.join(dir, 'subs.ass');
      await writeFile(af2, ass.text);
      vf = `[0:v]ass=${af2}:fontsdir=${FONT_DIR}[v]`;
    }
    const filters = [vf, af].filter(Boolean);
    if (filters.length) args.push('-filter_complex', filters.join(';'));
    args.push('-map', vf ? '[v]' : '0:v:0');
    if (af) args.push('-map', '[a]');
    args.push(...(vf ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p'] : ['-c:v', 'copy']));
    if (af) args.push('-c:a', 'aac', '-b:a', '128k');
    args.push('-t', dur.toFixed(2), '-movflags', '+faststart', path.join(dir, 'out.mp4'));
    await run(bin, args);
    return await readFile(path.join(dir, 'out.mp4'));
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
