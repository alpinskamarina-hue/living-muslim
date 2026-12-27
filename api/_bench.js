// temporary, removed before the pull request
import WebSocket from 'ws';
import { gateway } from 'ai';
import { VOICES, speakWith, wavOf, named, NAME_HINT } from './_meet.js';
import { toText } from './_stt.js';
import { persona, about, TOOLS, VOICE } from './_live.js';
const P = ['Хадиджа!', 'Хадиджа, открой мне Коран.', 'Слушай, Хадиджа, сколько времени до Асра?', 'Марьям!', 'Марьям, какие у меня планы на сегодня?', 'Мария пришла вчера вечером домой.', 'Ходили мы вчера в магазин, купили хлеб.', 'Салям алейкум, как у тебя дела?', 'Ходит же он каждый день на работу.'];
const live = async (pcm) => {
  const conf = await gateway.experimental_realtime(VOICE.model, { api: 'realtime' }).getServerWebSocketConfig();
  const ws = new WebSocket(conf.url, { headers: conf.headers, ...(conf.protocols ? { protocols: conf.protocols } : {}) });
  const o = { said: '', her: '', first: 0, tools: [] }; let t0 = 0, iv;
  const F = { type: 'audio/pcm', rate: 24000 }, send = (e) => ws.readyState === 1 && ws.send(JSON.stringify(e));
  ws.on('open', () => send({ type: 'session-update', config: { instructions: persona('Хадиджа', 'ru') + about({ about: 'Name of the person: Тест. Time 16:40.', called: true }), voice: VOICE.khadija, inputAudioFormat: F, outputAudioFormat: F, inputAudioTranscription: {}, outputAudioTranscription: {}, turnDetection: VOICE.turn, tools: TOOLS } }));
  await new Promise((ok) => {
    setTimeout(ok, 9000); ws.on('close', (c, w) => { o.closed = `${c} ${w}`; ok(); });
    ws.on('message', (d) => { const e = JSON.parse(d);
      if (e.type === 'session-created' && !t0) { t0 = Date.now(); for (let i = 0; i < pcm.length; i += 2400) send({ type: 'input-audio-append', audio: pcm.subarray(i, i + 2400).toString('base64') }); iv = setInterval(() => send({ type: 'input-audio-append', audio: Buffer.alloc(2400).toString('base64') }), 50); }
      if (e.type === 'audio-delta' && !o.first) o.first = Date.now() - t0;
      if (e.type === 'input-transcription-completed') o.said += e.transcript;
      if (e.type === 'audio-transcript-delta') o.her += e.delta;
      if (e.type === 'function-call-arguments-done') o.tools.push(e.name + e.arguments); });
  });
  clearInterval(iv); ws.close(); return o;
};
export async function bench(res) {
  const out = [];
  const wavs = await Promise.all(P.map(async (t) => { try { return (await speakWith(VOICES[2], 'khadija', t)).bytes; } catch (e) { return String(e.message); } }));
  await Promise.all(wavs.map(async (w, i) => {
    if (typeof w === 'string') { out.push([P[i], w]); return; }
    const pcm = w.subarray(44), clip = wavOf(pcm.subarray(0, 144000), 24000), t0 = Date.now();
    const text = await toText(clip, 'audio/wav', NAME_HINT).catch((e) => String(e.message)), ms = Date.now() - t0;
    out.push([P[i], (pcm.length / 48000).toFixed(1), text, ms, named(text, 'owner'), named(text, 'member')]);
  }));
  for (const [n, a] of [['hiss', 600], ['hum', 2500]]) { const b = Buffer.alloc(96000); for (let i = 0; i < 48000; i++) b.writeInt16LE(Math.round(n === 'hiss' ? (Math.random() - 0.5) * 2 * a : Math.sin(i / 30) * a), i * 2); out.push([n, await toText(wavOf(b, 24000), 'audio/wav', NAME_HINT).catch((e) => String(e.message))]); }
  const l = await Promise.all([0, 1, 2].map((i) => typeof wavs[i] === 'string' ? null : live(Buffer.concat([wavs[i].subarray(44), Buffer.alloc(48000)]))));
  console.log('[bench]', JSON.stringify({ out, l }));
  return res.status(200).json({ out, l });
}
