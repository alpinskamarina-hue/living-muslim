// «Полный доступ к данным» (05.12.2026, Nasim): the assistant can read the person's whole history in any section
// for any period, not only the short summary of today. The data stays on the phone: the model asks with the read_data
// tool, the phone cuts the asked slice out of the app state and sends it back as the tool result, for this question only.
// Generic on purpose: a section added later is readable without changes here (every top-level key of the state is).
// Never: a sister's days without prayer («Для сестёр», «period» marks), app settings, files and photos.
import type { AppState } from './types';
import { addDays } from './dates';

/** Sections the assistant can ask for, and the parts of the state behind each. */
export const DATA_SECTIONS: Record<string, string[]> = {
  prayers: ['prayers', 'sunnah'],
  habits: ['habits', 'log', 'hard', 'started'],
  muhasaba: ['notes'],
  goals: ['goals', 'goalReview'],
  plans: ['plans'],
  ideas: ['ideas', 'pings'],
  health: ['health', 'masah'],
  food: ['food'],
  sadaqa: ['sadaqa'],
  azkar: ['azkar'],
  quran: ['quran'],
  learning: ['videos', 'course', 'courseAr', 'langs', 'books', 'summaryNotes', 'summaryRead', 'studyDone', 'tests', 'bookAiMonth'],
  basket: ['basket'],
  ramadan: ['ramadan'],
  umrah: ['umrah'],
  trips: ['trip', 'pastTrips', 'tripBack'],
  quit: ['quits'],
  family: ['family'],
  newpath: ['newpath'],
  khutba: ['khutba'],
  mosque: ['mosque'],
};
/** Never sent, whatever is asked. */
const NEVER = new Set(['settings', 'sis', 'version', 'practiceFav', 'sunnahSet', 'sunnahFav', 'plansSet']);

const DAY = /^\d{4}-\d{2}-\d{2}/;
const MONTH = /^\d{4}-\d{2}$/;
const EVENT_KEYS = ['day', 'date', 'at', 'doneAt', 'd'];
const LIMIT = 15000;

const dayOf = (v: unknown): string | null => {
  if (typeof v === 'string' && DAY.test(v)) return v.slice(0, 10);
  if (typeof v === 'number' && v > 1e12 && v < 1e13) return new Date(v).toISOString().slice(0, 10);
  return null;
};

/** The part of a value that falls between from and to (YYYY-MM-DD), with dated keys and dated list items cut. */
function prune(v: unknown, from: string, to: string, depth = 0): unknown {
  if (v === 'period') return undefined; // a sister's day without prayer stays on the phone
  if (typeof v === 'string') return v.startsWith('data:') ? '[file]' : v.length > 400 ? `${v.slice(0, 300)}…` : v;
  // Moments kept in ms become readable dates for the model.
  if (typeof v === 'number' && v > 1e12 && v < 1e13) return new Date(v).toISOString().slice(0, 16).replace('T', ' ');
  if (v === null || typeof v !== 'object') return v;
  if (depth > 6) return '…';
  if (Array.isArray(v)) {
    let a = v;
    if (a.length && a.every((x) => typeof x === 'string' && DAY.test(x))) a = a.filter((x) => (x as string).slice(0, 10) >= from && (x as string).slice(0, 10) <= to);
    else a = a.filter((x) => {
      if (!x || typeof x !== 'object' || Array.isArray(x)) return true;
      const k = EVENT_KEYS.find((e) => dayOf((x as Record<string, unknown>)[e]));
      if (!k) return true;
      const d = dayOf((x as Record<string, unknown>)[k])!;
      return d >= from && d <= to;
    });
    return a.slice(-400).map((x) => prune(x, from, to, depth + 1)).filter((x) => x !== undefined);
  }
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  const dated = keys.filter((k) => DAY.test(k) || MONTH.test(k)).length;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (depth === 0 && NEVER.has(k)) continue;
    if (dated && dated >= keys.length / 2) {
      if (DAY.test(k) && (k.slice(0, 10) < from || k.slice(0, 10) > to)) continue;
      if (MONTH.test(k) && (k < from.slice(0, 7) || k > to.slice(0, 7))) continue;
    }
    const p = prune(o[k], from, to, depth + 1);
    if (p === undefined) continue;
    if (p && typeof p === 'object' && !Array.isArray(p) && !Object.keys(p).length && typeof o[k] === 'object') continue;
    out[k] = p;
  }
  return out;
}

/** Every dated thing in a value: how many days have data and the earliest one. */
function dates(v: unknown, acc: Set<string>, depth = 0) {
  if (depth > 6 || v === null || typeof v !== 'object') { const d = dayOf(v); if (d) acc.add(d); return; }
  if (Array.isArray(v)) { for (const x of v.slice(-2000)) dates(x, acc, depth + 1); return; }
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) { if (DAY.test(k)) acc.add(k.slice(0, 10)); dates(x, acc, depth + 1); }
}

/** What read_data answers. `on` false: the person turned full access off in Profile → Помощник. */
export function readData(s: AppState, input: Record<string, unknown>, today: string, on: boolean): { ok: boolean; result: string } {
  if (!on) return { ok: false, result: 'error: the person turned off «Полный доступ к данным» in Профиль → Помощник. Use only person_data and say they can turn it on there.' };
  const sec = String(input.section || 'overview');
  const st = s as unknown as Record<string, unknown>;
  if (sec === 'overview') {
    const lines = Object.entries(DATA_SECTIONS).map(([name, keys]) => {
      const acc = new Set<string>();
      for (const k of keys) dates(prune(st[k], '1900-01-01', '2999-12-31'), acc);
      const all = [...acc].filter((d) => d <= today).sort();
      const has = keys.some((k) => st[k] !== undefined && st[k] !== null);
      return has ? `${name}: ${all.length ? `${all.length} dated day(s), from ${all[0]} to ${all[all.length - 1]}` : 'kept, no dates'}` : `${name}: empty`;
    });
    return { ok: true, result: `Today ${today}. What the app keeps (call read_data with a section and from/to to read it):\n${lines.join('\n')}` };
  }
  const keys = sec === 'all' ? Object.keys(st).filter((k) => !NEVER.has(k)) : DATA_SECTIONS[sec];
  if (!keys) return { ok: false, result: `error: unknown section; use one of overview, all, ${Object.keys(DATA_SECTIONS).join(', ')}` };
  const okDay = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const to = okDay(input.to) ? (input.to as string) : today;
  const from = okDay(input.from) ? (input.from as string) : addDays(to, -30);
  const part: Record<string, unknown> = {};
  for (const k of keys) { const p = prune(st[k], from, to); if (p !== undefined && p !== null) part[k] = p; }
  let text = JSON.stringify(part);
  let cut = '';
  if (text.length > LIMIT) { text = text.slice(0, LIMIT); cut = '\n[CUT: too much for one read. Ask again with a shorter period or one section.]'; }
  return { ok: true, result: `Section ${sec}, ${from} to ${to} (keys by local day YYYY-MM-DD; ids as in the app):\n${text}${cut}` };
}
