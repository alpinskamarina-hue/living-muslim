// «Помощник сам обходит компании» on the phone (mockup approved 02.01.2027; supabase/jobs-round.sql, api/_jobsRound.js): the switch
// with the wishes the server needs at night, the week in numbers, and the letters written one after another.
import { useEffect, useState } from 'react';
import { cloudMe, isCloud, meRpc, serverHas } from './cloud';
import type { Job } from './jobsRules';
import { help, readJobs, saveJobs, type Answers, type Fail, type JobsMine } from './jobs';

export interface NearWish { cats: string[]; cc: string; lat: number; lng: number; city: string; km: number }
/** first: switched on, and the first round is not done yet. found: companies that look for people, 30 days. */
export interface Near { near: NearWish | null; first: boolean; seen: number; seek: number; sent: number; got: number; found: Job[] }

export const nearReady = () => (isCloud ? serverHas('lm_ja_near', { p_uid: null, p_token: '' }) : Promise.resolve(false));
/** The town to about a kilometre: the server needs no more. */
export const nearWish = (a: Answers | null, km?: number): NearWish | null => (a?.city && a.cats.length ? { cats: a.cats.slice(0, 12), cc: a.cc, lat: Math.round(a.city.lat * 100) / 100, lng: Math.round(a.city.lng * 100) / 100, city: a.city.name.slice(0, 60), km: Math.min(50, (km ?? a.km ?? 25) || 50) } : null);

let cur: Near | null | undefined, of: string | undefined;
const subs = new Set<() => void>();
const put = (x: Near | null) => { cur = x; of = cloudMe()?.uid; subs.forEach((f) => f()); };
export async function loadNear(): Promise<void> {
  if (!cloudMe() || !(await nearReady())) return;
  const x = await meRpc<Near | null>('lm_ja_near').catch(() => undefined);
  if (x === undefined) return;
  put(x);
  // the form changed since: the same switch with the new trade or town
  const w = x?.near ? nearWish(readJobs().a, x.near.km) : null;
  const k = (v: NearWish) => [v.cc, v.city, v.lat, v.lng, ...v.cats].join('|');
  if (w && k(w) !== k(x!.near!)) await setNear(w);
}
/** undefined: not known, or this server has no rounds yet. `beat`: asked again when it changes. */
export function useNear(beat: unknown = 0): Near | null | undefined {
  const [, draw] = useState(0);
  useEffect(() => { const f = () => draw((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => { void loadNear(); }, [beat]);
  return of === cloudMe()?.uid ? cur : undefined;
}
export async function setNear(w: NearWish | null): Promise<boolean> {
  const x = await meRpc<Near & { error?: string }>('lm_ja_near_set', { p_near: w }).catch(() => null);
  if (!x || x.error) return false;
  put(x); return true;
}

// ----- the letters -----
const ON = new Map<string, Promise<{ letter: string; gloss: string } | Fail>>();
const same = (m: JobsMine, j: Job) => m.letters.find((x) => x.full && x.t === j.t && x.c === j.c);
/** The ready letter for an ad: what this phone has, the one being written, or a new one. The next is written while one reads this one. */
export function letterFor(j: Job, name: string): Promise<{ letter: string; gloss: string } | Fail> {
  const m = readJobs(), old = same(m, j), on = ON.get(j.id);
  if (old) return Promise.resolve({ letter: old.text, gloss: old.gl ?? '' });
  if (on) return on;
  const p = help('letter', { ad: { id: j.id, t: j.t, c: j.c, x: j.x, l: j.l }, me: [m.me, m.cv, `My name: ${name}`].filter(Boolean).join('\n'), langs: m.a?.langs, mood: '', full: true, fix: '' }).then((r) => {
    ON.delete(j.id);
    if (typeof r === 'object') keepLetter(j, r);
    return r;
  });
  ON.set(j.id, p);
  return p;
}
export function keepLetter(j: Job, r: { letter: string; gloss: string }) {
  const y = readJobs();
  saveJobs({ ...y, letters: [{ t: j.t, c: j.c, text: r.letter, gl: r.gloss, full: 1 as const, at: Date.now() }, ...y.letters.filter((x) => x.t !== j.t || x.c !== j.c)].slice(0, 20) });
}
/** Of the companies of one morning: those that wait for a letter. */
export const waiting = (rows: Job[], sent: string[], gone: string[]) => rows.filter((j) => j.to && !sent.includes(j.id) && !gone.includes(j.id));
