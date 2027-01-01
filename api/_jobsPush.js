// «Работа» tells by itself (mockup approved by Ильгиз 01.01.2027, screen 8): once a day at 08:30 of the phone, only when there are
// fresh ads that fit the wishes, and the evening before an interview. The phone sends only these wishes (src/jobs.ts jobsPush).
import { CAT, LANDS, SRC, askLists, fitOf, suitsJob } from '../src/jobsRules.js';

export const MORNING = [8, 30];
const SITE = 'https://living-muslim.app';
const DAY = 864e5;
const list = (v, n = 60) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, n) : []);
/** What the phone sent, in a safe shape. null: the person did not ask for the morning message. */
export function wishOf(prefs) {
  const a = prefs?.jobs?.a;
  if (!a || typeof a !== 'object') return null;
  // from the circle «Работа по миру»: «Только где берут не из ЕС», «Только с жильём»; dg: no profession, the ten of the circle themselves
  const only = { ...(a.oa === true ? { oa: true } : {}), ...(a.oh === true ? { oh: true } : {}), ...(a.five === true ? { five: true } : {}) };
  if (a.dg && typeof a.dg === 'object') return { how: [], cats: [], lands: [], langs: list(a.langs, 50), cc: '', lv: {}, visa: a.visa === true, ...only, dg: { r: a.dg.r === true, e: a.dg.e === true } };
  const w = { how: list(a.how, 3), cats: list(a.cats, 66).filter((c) => Object.hasOwn(CAT, c)), lands: list(a.lands, 10), langs: list(a.langs, 50), cc: typeof a.cc === 'string' ? a.cc.slice(0, 2) : '', lv: a.lv && typeof a.lv === 'object' ? a.lv : {}, visa: a.visa === true, ...only };
  return w.cats.length && askLists(w).length ? w : null;
}

const asks = (w) => (w.dg ? ['set=circle'] : askLists(w));

/** Fresh since yesterday's message. Some platforms give only a date: then yesterday's whole day, so that nothing comes twice. */
export const isFresh = (j, now) => {
  const at = j.at * 1000;
  if (at % DAY === 0) return at === Math.floor(now / DAY) * DAY - DAY;
  return at > now - DAY && at <= now;
};

const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };
/** What is fresh and fits, each once. */
function freshFor(rows, w, now) {
  const seen = new Set(), l = [];
  for (const j of rows) { const k = `${j.t}|${j.c}|${j.g}`.toLowerCase(); if (seen.has(k) || !(w.dg ? j.pd * 1000 > now - DAY && j.pd * 1000 <= now && (SRC[j.s].where === 'remote' ? w.dg.r : w.dg.e) : isFresh(j, now) && suitsJob(j, w)) || (w.oa && SRC[j.s].where !== 'remote' && !j.f?.abroad) || (w.oh && SRC[j.s].where !== 'remote' && !j.f?.house)) continue; seen.add(k); l.push(j); }
  return l;
}
/** The words of the morning. null: nothing fresh, no message. */
export function morningText(rows, w, now, en) {
  const l = freshFor(rows, w, now);
  if (!l.length) return null;
  const i = en ? 1 : 0, n = l.length, by = (f) => { const c = {}; for (const j of l) { const k = f(j); if (k) c[k] = (c[k] || 0) + 1; } return Object.keys(c).sort((x, y) => c[y] - c[x]); };
  const cats = by((j) => (w.dg ? j.cat[0] : w.cats.find((c) => j.cat.includes(c)))).slice(0, 3).map((c) => CAT[c].n[i].toLowerCase()).join(', ');
  const lands = by((j) => SRC[j.s].where).map((c) => (LANDS[c] ? LANDS[c][i] : en ? 'remote' : 'удалённо')).join(', ');
  const ab = l.filter((j) => j.f?.abroad).length;
  return { title: en ? `${n} fresh ${n === 1 ? 'job' : 'jobs'} for you` : `${n} ${plural(n, 'свежая вакансия', 'свежие вакансии', 'свежих вакансий')} для тебя`,
    body: `${cats.charAt(0).toUpperCase()}${cats.slice(1)}. ${lands.charAt(0).toUpperCase()}${lands.slice(1)}.${ab ? (en ? ` ${ab} take people from outside the EU.` : ` Берут не из ЕС: ${ab}.`) : ''}` };
}

const MEM = new Map();
/** One list through the site's own cache; the day in the address makes the first asker of the day get a new copy. */
function feed(q, now) {
  const u = `${SITE}/api/hit?svc=jobs&${q}&d=${new Date(now).toISOString().slice(0, q === 'set=circle' ? 15 : 10)}`, old = MEM.get(u);
  if (old) return old;
  if (MEM.size > 400) MEM.clear();
  const p = fetch(u, { signal: AbortSignal.timeout(25000) }).then((r) => { if (!r.ok) throw new Error(`jobs feed ${r.status}`); return r.json(); }).then((j) => j.rows || []);
  MEM.set(u, p);
  p.catch(() => MEM.delete(u));
  return p;
}
/** The morning message of one phone, for api/push-tick.js. null: not asked or not the time; {skip}: looked, nothing to say; an error of every platform: asked again next minute. */
export async function jobsMorning(prefs, day, at, now, done, ask = feed) {
  const key = `${day}:j-new`;
  if (!prefs.jobs || now < at || now - at >= 15 * 60000 || done.includes(key)) return null;
  const w = wishOf(prefs);
  if (!w) return null;
  const got = await Promise.allSettled(asks(w).map((q) => ask(q, now)));
  if (got.every((g) => g.status === 'rejected')) { console.error('jobs morning', String(got[0]?.reason?.message || got[0]?.reason).slice(0, 120)); return null; }
  const t = morningText(got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])), w, at, prefs.lang === 'en');
  return t ? { key, at, ...t, tag: 'jobs', url: prefs.jobs.c ? '/app/?go=jobchat' : '/app/?go=jobs' } : { key, at, skip: true };
}

/** The message of the chat «Работа» in «Личные» (supabase/jobs-chat.sql): how many, and the three that fit best (five for who has the helper, api/_jobsAgent.js). null: nothing fresh. */
export function chatBody(rows, a, now, top = 3) {
  const w = wishOf({ jobs: { a } }), l = w ? freshFor(rows, w, now) : [];
  if (!l.length) return null;
  const pts = (j) => fitOf(j, w).reduce((n, x) => n + (x.k === 'yes' ? 2 : x.k === 'need' ? -2 : 0), 0) + (j.sal || j.salt ? 1 : 0) - (j.d?.length || 0);
  return { k: 'day', n: l.length, rows: l.map((j) => [pts(j), j]).sort((x, y) => y[0] - x[0] || y[1].at - x[1].at).slice(0, top).map((x) => x[1]) };
}
/** Once a minute: whose morning has come gets the message in the chat, with or without notifications on the phone. A platform that does not answer is asked again next minute. */
export async function jobsChatTick(rpc, secret, now = Date.now(), ask = feed) {
  const due = (await rpc('lm_job_chat_due', { p_secret: secret }).catch((e) => { if (/\b404\b/.test(String(e?.message))) return null; throw e; })) || [];
  let sent = 0;
  for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map(async (x) => {
    const w = wishOf({ jobs: { a: x.a } });
    const got = w ? await Promise.allSettled(asks(w).map((q) => ask(q, now))) : [];
    if (got.length && got.every((g) => g.status === 'rejected')) return;
    const b = chatBody(got.flatMap((g) => (g.status === 'fulfilled' ? g.value : [])), x.a, Number(x.at), x.ag || w?.five ? 5 : 3);
    if ((await rpc('lm_job_chat_add', { p_secret: secret, p_uid: x.uid, p_day: x.day, p_body: b })) && b) sent += 1;
  }));
  return sent ? `${sent} sent` : '';
}

/** The evening before an interview (the phone counts the moment: day before at 18:00, or two hours before). */
export function talkEvents(prefs, day, tz) {
  const en = prefs.lang === 'en', out = [];
  for (const t of Array.isArray(prefs.jobs?.t) ? prefs.jobs.t.slice(0, 10) : []) {
    if (typeof t?.at !== 'number' || typeof t.w !== 'number') continue;
    const d = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    if (d(t.at) !== day) continue;
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(t.w)), today = d(t.w) === day;
    out.push({ key: `${day}:j-t${Math.round(t.w / 60000) % 1e7}`, at: t.at, title: en ? `${today ? 'Today' : 'Tomorrow'} at ${time}: a talk about work` : `${today ? 'Сегодня' : 'Завтра'} в ${time} разговор о работе`,
      body: `${String(t.g || '').slice(0, 80)}${t.g ? '. ' : ''}${en ? 'Shall we go over the questions?' : 'Повторим вопросы?'}`, tag: 'jobs-talk', url: '/app/?go=jobs' });
  }
  return out;
}
