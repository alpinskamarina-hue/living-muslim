import { hasVoice, hush, speak } from '../speech';
import { playClip, stopClip } from './arAudio';

// Recorded English clips of the A1 course (public/app/en/<id>.mp3, two voices: A lines of dialogs female,
// everything else male). Course phrases play these; anything else falls back to the phone voice.
let map: Promise<Map<string, string>> | null = null;
const key = (s: string) => s.trim().toLowerCase().replace(/[\s,.!?]+/g, ' ').trim();

/** Clip id for an English phrase from the course, if there is one. */
export function enClipFor(text: string): Promise<string | null> {
  map ??= import('./a1').then(({ A1 }) => {
    const m = new Map<string, string>();
    A1.forEach((l, i) => {
      l.p.forEach(([en], j) => { if (!m.has(key(en))) m.set(key(en), `l${i}p${j}`); });
      l.d.forEach(([, en], j) => { if (!m.has(key(en))) m.set(key(en), `l${i}d${j}`); });
    });
    return m;
  }).catch(() => new Map());
  return map.then((m) => m.get(key(text)) ?? null);
}

/** Say an English phrase: the recorded clip when the course has it, else the phone voice. False when nothing could play. */
export async function sayEn(text: string, slow = false): Promise<boolean> {
  hush();
  const id = await enClipFor(text);
  if (id && (await playClip(id, slow, 'en'))) return true;
  if (hasVoice('en-US') === false) return false;
  await speak(text, slow, 'en-US');
  return true;
}

export { stopClip };
