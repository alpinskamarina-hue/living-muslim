// What the whole class looks at in an online lesson: a page of the Quran or the board, as data and not as a picture, so it is sharp on any phone
// and costs almost nothing. The teacher's phone sends small steps («this word is yellow», «this line»); the same steps
// are kept in a recording. Nothing here knows about the network: src/lesson.ts sends, src/lessonRec.ts plays.
export type Ink = { id: string; c: InkColor; w: number; p: number[]; /** typed words instead of a line: p is their place */ t?: string };
export type InkColor = 'k' | 'r' | 'g';
export type Mark = 'y' | 'r';
export interface Stage {
  /** '' : only the voice */ v: '' | 'quran' | 'board';
  /** surah, first and last ayah on the page */ q?: [number, number, number];
  /** «surah:ayah:word» → yellow (here we are) or red (a mistake) */ m: Record<string, Mark>;
  b: Ink[];
}
export type Op =
  | ['v', Stage['v']] | ['q', number, number, number] | ['m', string, Mark | ''] | ['i', string, InkColor, number, number[]] | ['t', string, InkColor, number, number, string]
  | ['u', string] | ['c'] | ['x'] | ['s', Stage];

export const EMPTY: Stage = { v: '', m: {}, b: [] };
/** The board is 1000 wide and this high; points are whole numbers in it. */
export const BOARD_W = 1000, BOARD_H = 750;
const INK_MAX = 1500;

/** Whatever came over the network becomes a stage that can be drawn. */
export function cleanStage(s: unknown): Stage {
  const x = (s && typeof s === 'object' ? s : {}) as Partial<Stage>;
  return { v: x.v === 'quran' || x.v === 'board' ? x.v : '', q: Array.isArray(x.q) && x.q.length === 3 && x.q.every(Number.isInteger) ? x.q : undefined,
    m: x.m && typeof x.m === 'object' ? x.m : {}, b: Array.isArray(x.b) ? x.b.filter((i) => i && Array.isArray(i.p)) : [] };
}
/** One step. Gives a new stage, the old one stays as it was. */
export function step(s: Stage, o: Op): Stage {
  switch (o[0]) {
    case 's': return cleanStage(o[1]);
    case 'v': return { ...s, v: o[1] };
    case 'q': return { ...s, v: 'quran', q: [o[1], o[2], o[3]] };
    case 'm': { const m = { ...s.m }; if (o[2]) m[o[1]] = o[2]; else delete m[o[1]]; return { ...s, m }; }
    case 'x': return { ...s, m: {} };
    case 'i': {
      const at = s.b.findIndex((i) => i.id === o[1]);
      if (at < 0) return s.b.length >= INK_MAX ? s : { ...s, b: [...s.b, { id: o[1], c: o[2], w: o[3], p: o[4] }] };
      const b = [...s.b]; b[at] = { ...b[at], p: [...b[at].p, ...o[4]] }; return { ...s, b };
    }
    case 't': return { ...s, b: [...s.b.filter((i) => i.id !== o[1]), { id: o[1], c: o[2], w: 0, p: [o[3], o[4]], t: o[5].slice(0, 200) }] };
    case 'u': return { ...s, b: s.b.filter((i) => i.id !== o[1]) };
    case 'c': return { ...s, b: [] };
    default: return s;
  }
}
export const steps = (s: Stage, l: Op[]) => l.reduce(step, s);

/** Pages of a surah: as many ayahs as fit a phone (about `max` letters), never cutting an ayah. [first, last][] */
export function pagesOf(ayahs: string[], max = 420): [number, number][] {
  const out: [number, number][] = [];
  let from = 1, n = 0;
  ayahs.forEach((a, i) => {
    const l = a.replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g, '').length + 4; // the small signs take no room
    if (n && n + l > max) { out.push([from, i]); from = i + 1; n = 0; }
    n += l;
  });
  if (ayahs.length) out.push([from, ayahs.length]);
  return out;
}

/** Fewer points for the same line: the network and the screen both thank us. */
export function thin(p: number[], eps = 2.2): number[] {
  const out = p.slice(0, 2);
  for (let i = 2; i < p.length; i += 2) {
    const l = out.length;
    if (i === p.length - 2 || Math.hypot(p[i] - out[l - 2], p[i + 1] - out[l - 1]) >= eps) out.push(p[i], p[i + 1]);
  }
  return out;
}
export function path(p: number[]): string {
  if (p.length < 4) return p.length ? `M${p[0]} ${p[1]}h.1` : '';
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
}
