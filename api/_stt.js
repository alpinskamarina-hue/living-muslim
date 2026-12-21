// Speech → text through Vercel AI Gateway (shared by api/transcribe.js and the owner's voice for blog articles, api/_voice.js).
// Not a Vercel function (the «_»).
import { transcribe } from 'ai';

const MODELS = ['openai/gpt-transcribe', 'openai/gpt-4o-mini-transcribe', 'openai/whisper-1'];
const HINT = 'Мусульманский круг: намаз, дуа, ИншаАллах, МашаАллах, Альхамдулиллях, стартап, клиенты.';

export async function toText(audio, mime, prompt = HINT) {
  let last;
  for (const model of MODELS) {
    try {
      const r = await transcribe({ model, audio, providerOptions: { openai: { prompt } } });
      console.log(`[stt] ${model} ${mime} ${r.durationInSeconds ?? '?'}s lang=${r.language ?? '?'}`);
      return (r.text || '').trim();
    } catch (e) { last = e; console.log(`[stt] ${model} failed: ${String(e?.message || e).slice(0, 200)}`); }
  }
  throw last;
}
