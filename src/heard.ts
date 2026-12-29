// Which voice messages of others I have listened to (29.12.2026, Ильгиз: «я одно прослушал и потом не понимаю, какое»).
// A voice message is bright until it was heard to its end (or its text was opened), then it fades.
// The numbers of the messages lie in one key that travels between the person's devices (src/syncExtra.ts). Nobody else sees it.
import { useEffect, useState } from 'react';
import { picIds } from './picCache';
import type { Msg } from './chat';

const KEY = 'lm.heard';
/** Voices live 30 days on the server, so the newest thousand is plenty. */
export const HEARD_MAX = 1000;
/** Heard this much of it: the last seconds are often silence. */
export const HEARD_AT = 0.9;
/** Before this day the phone did not remember which voices were opened: all older ones count as heard. */
const SINCE = Date.parse('2026-12-24T17:00:00Z');

let ids: Set<number> | null = null;
const load = (): Set<number> => {
  if (ids) return ids;
  let l: unknown = null;
  try { l = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { /* broken: start anew */ }
  return (ids = new Set(Array.isArray(l) ? l.filter((x): x is number => typeof x === 'number') : []));
};

function add(more: number[]) {
  ids = null; // another tab may have written meanwhile
  const s = load(), fresh = more.filter((x) => x > 0 && !s.has(x));
  if (!fresh.length) return;
  ids = new Set([...s, ...fresh].sort((a, b) => a - b).slice(-HEARD_MAX));
  try { localStorage.setItem(KEY, JSON.stringify([...ids])); } catch { /* no room: until the app is closed */ }
  window.dispatchEvent(new Event('lm-heard'));
}
export const markHeard = (id: number) => add([id]);
const isHeard = (m: Msg) => Date.parse(m.at) < SINCE || load().has(m.id);

/** Voices opened before this list existed are still on the phone: those were heard. Once for a person on a device. */
let seeding = false;
function seed() {
  const K = 'lm.heard.seed';
  let who = '';
  try { who = String(JSON.parse(localStorage.getItem('lm.cloud') || 'null')?.uid || ''); if (!who || localStorage.getItem(K) === who) return; } catch { return; }
  if (seeding) return;
  seeding = true;
  picIds('voice').then((l) => { add(l); try { localStorage.setItem(K, who); } catch { /* */ } }, () => {}).finally(() => { seeding = false; });
}

export function useHeard(m: Msg): boolean {
  const [h, setH] = useState(() => isHeard(m));
  useEffect(() => {
    const look = () => setH(isHeard(m));
    const came = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { ids = null; look(); } };
    seed();
    look();
    window.addEventListener('lm-heard', look);
    window.addEventListener('storage', came);
    return () => { window.removeEventListener('lm-heard', look); window.removeEventListener('storage', came); };
  }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return h;
}
