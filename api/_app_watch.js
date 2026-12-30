// «Хаким следит за всем приложением» (29.12.2026, макет утверждён; supabase/app-watch.sql, src/components/AppWatch.tsx).
// A robot (scripts/app-watch.mjs, started on GitHub through .github/workflows/app-watch.yml) opens «Сегодня», «Развитие», «Цели»,
// «Сервисы» and every service in a real browser as a new person and looks whether the RIGHT screen came. Here: when it is sent, what its
// answer means, whom it concerns. Full at 06:30 Amsterdam, every hour the two main screens; what failed is asked again a quarter later,
// and only a second failure in a row counts: then the owner hears at once. Three times slower than usual waits for the morning digest.
import { randomBytes } from 'node:crypto';
import { gh, ghJson } from './_task_pr.js';
import { teamTasksAll } from './_rashid_tasks.js';
import { tasksWrite } from './_tasks_db.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';
const URL_ = '/hq?agent=hakim&tab=app';
const SLOW_X = 3, SLOW_MIN = 1500; // three times slower than usual, and long enough for a person to notice
const LOST = 18; // minutes: the robot has not answered (GitHub stops it after 14)
const PAIR = 45; // minutes: two failures further apart are not two in a row

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(12000),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} ${r.status} ${t.slice(0, 120)}`);
  return t ? JSON.parse(t) : null;
}
const clock = (at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, t: +p.hour * 60 + +p.minute };
};
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d));
const plural = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };
const secs = (ms) => { const s = (Math.max(ms, 100) / 1000).toFixed(1); return s.endsWith('.0') ? `${+s} ${plural(+s, 'секунду', 'секунды', 'секунд')}` : `${s.replace('.', ',')} секунды`; };
const secsAre = (ms) => secs(ms).replace('секунду', 'секунда'); // «Медленнее всех Корзина, 1 секунда»
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// ===== what it means =====

const MANY = ['goals', 'services', 's:azkar', 's:mosques', 's:videos', 's:books', 's:tests', 's:games', 'c:games'];
const nameOf = (k, p) => (k === 'services' ? '«Сервисы»' : `«${p?.t || k}»`);
const opens = (k) => (MANY.includes(k) ? 'открываются' : 'открывается');
/** «Закят» не открывается, or how many when there are more than three. */
function what(ks, parts) {
  if (ks.length === 1) return `${nameOf(ks[0], parts[ks[0]])} не ${opens(ks[0])}`;
  if (ks.length > 3) return ks.includes('today') && ks.includes('services') ? 'Приложение не открывается' : `Не открываются разделы и сервисы: ${ks.length}`;
  return `Не открываются ${ks.map((k) => nameOf(k, parts[k])).join(', ')}`;
}
const services = (parts) => Object.keys(parts).filter((k) => k.startsWith('s:'));
export const count = (parts) => { const l = services(parts); return { n: l.length, ok: l.filter((k) => parts[k].ok).length }; };

/** What it usually takes: the middle of the last seven full checks; 0 before there are three. */
export const usual = (v, k) => { const l = (v?.runs || []).filter((r) => r.whole && r.data?.ms?.[k] && !(r.data.slow || []).includes(k)).slice(-7).map((r) => r.data.ms[k]); return l.length >= 3 ? median(l) : 0; };
export const isSlow = (ms, u) => u > 0 && ms > SLOW_MIN && ms > u * SLOW_X;

/** The verdict over some parts: { lvl, title, sub, found }. A part that failed knows how many times in a row (n). */
export function verdict(parts, yday = null) {
  const ks = Object.keys(parts), fail = ks.filter((k) => !parts[k].ok), bad = fail.filter((k) => parts[k].n > 1), slow = ks.filter((k) => parts[k].ok && parts[k].slow);
  const c = count(parts), rest = !fail.length || c.n < 5 ? 'Остальное работает.' : `Остальное работает, сервисов ${c.ok} из ${c.n}.`;
  const also = slow.length ? ` Медленно: ${slow.map((k) => nameOf(k, parts[k])).join(', ')}.` : '';
  if (bad.length) {
    const p = parts[bad[0]], t = p.odd && bad.length === 1;
    const seen = `${p.link ? `По ссылке ${p.link}: ${low(p.note)}` : p.note}`;
    return {
      lvl: 'bad', title: t ? `${nameOf(bad[0], p)}: ${low(p.note)}` : what(bad, parts), sub: fail.length === ks.length ? '' : rest + also, keys: bad,
      found: { t: bad.length === 1 && !p.link ? `${nameOf(bad[0], p)}: ${low(seen)}` : seen, p: `Проверил дважды, в ${hm(p.since)} и в ${hm(p.at)}.${yday?.ms?.[bad[0]] ? ' Вчера всё было хорошо.' : ''}`, k: bad[0] },
    };
  }
  if (fail.length) return { lvl: 'once', title: what(fail, parts), sub: 'Один сбой. Перепроверю через 15 минут.', keys: fail, found: null };
  if (slow.length) {
    const k = slow[0], p = parts[k], all = slow.length >= 8;
    return { lvl: 'warn', title: all ? 'Всё открывается медленно' : `${nameOf(k, p)} ${opens(k)} медленно`, sub: all ? '' : `${slow.length > 1 ? `Ещё: ${slow.slice(1).map((x) => nameOf(x, parts[x])).join(', ')}. ` : ''}Остальное работает.`, keys: slow,
      found: { t: all ? 'Дело не в одном сервисе' : `Открывается ${secs(p.ms)}`, p: all ? `Дольше обычного сразу: ${slow.length} из ${ks.length}. Скорее всего, медленно отвечает сам сайт.` : `Обычно ${secs(p.was)}. Проверил дважды подряд.`, k } };
  }
  return { lvl: 'ok', title: 'Всё открывается', sub: '', keys: [], found: null };
}

/** The new state after the robot's answer: { cur, alarm, run, fresh: newly broken, back: works again }. */
export function judge(v, res, now = new Date()) {
  const was = v?.cur?.parts || {}, alarm = { ...(v?.alarm || {}) }, whole = res.mode === 'full', at = now.toISOString(), mine = {}, back = [], fresh = [];
  for (const [k, r] of Object.entries(res.parts || {})) {
    const p = { t: String(r.t || k).slice(0, 60), ok: !!r.ok, ms: Math.round(+r.ms || 0), note: String(r.note || '').slice(0, 160), at }, o = was[k];
    if (p.ok) {
      const u = usual(v, k); if (isSlow(p.ms, u)) { p.slow = true; p.was = u; }
      if (alarm[k]) { back.push(k); delete alarm[k]; }
    } else {
      for (const f of ['link', 'err']) if (r[f]) p[f] = String(r[f]).slice(0, 200);
      if (r.odd) p.odd = true;
      const again = alarm[k] || (o && !o.ok && now - Date.parse(o.at) < PAIR * 60000);
      p.n = again ? (o?.n || 1) + 1 : 1; p.since = again ? o?.since || alarm[k] || at : at;
      // closed sections and «other words than usual» are for the morning
      if (p.n > 1 && !p.odd && !k.startsWith('c:') && !alarm[k]) { alarm[k] = p.since; fresh.push(k); }
    }
    mine[k] = p;
  }
  // what is no longer on the shelves is no longer broken
  if (whole) for (const k of Object.keys(alarm)) if (!mine[k]) delete alarm[k];
  const parts = whole ? mine : { ...was, ...mine };
  const day = clock(now).day, yd = (v?.runs || []).filter((r) => r.whole && clock(r.at).day < day).at(-1)?.data || null;
  const all = verdict(parts, yd), own = verdict(mine, yd);
  const shots = Object.fromEntries(Object.entries({ ...(v?.cur?.shots || {}), ...(res.shots || {}) }).filter(([k, s]) => parts[k] && !parts[k].ok && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 170000).slice(-3));
  const pick = (f) => Object.fromEntries(Object.entries(mine).filter(([, p]) => f(p)));
  return {
    alarm, fresh, back, keys: all.keys,
    cur: { at, parts, shelves: whole && res.shelves?.length ? res.shelves : v?.cur?.shelves || res.shelves || [], shots, lvl: all.lvl, title: all.title, sub: all.sub, found: all.found, task: false, urgent: Object.keys(alarm).length > 0 },
    run: { whole, lvl: own.lvl, title: own.title, data: { ms: Object.fromEntries(Object.entries(pick((p) => p.ok)).map(([k, p]) => [k, p.ms])), bad: Object.fromEntries(Object.entries(pick((p) => !p.ok)).map(([k, p]) => [k, p.note])), slow: Object.keys(pick((p) => p.slow)) } },
  };
}

// ===== a round =====

const openT = (x) => x.st === 'new' || x.st === 'ok' || x.st === 'took';
/** One open task for one trouble. urgent: Хаким looks for the cause at once; else it is Claude's own, the next review takes it. */
async function giveTask(secret, k, t, why, urgent) {
  const link = `aw:${k}`, all = await teamTasksAll(secret);
  if (all.some((x) => x.link === link && openT(x))) return true;
  const at = new Date().toISOString();
  await tasksWrite([], [{ id: `aw${Date.now().toString(36)}${randomBytes(1).toString('hex')}`, to: 'hakim', at, sent: at, from: 'hakim:auto', link, t, why, ...(urgent ? { st: 'ok' } : { st: 'took', code: true, took: at, by: 'Хаким проверил приложение' }) }], { by: 'Хаким · Приложение', secret });
  return true;
}
const push = async (secret, title, body, kind) => (await import('./_hakim.js')).notify(secret, title, body, { agent: 'hakim', kind, url: URL_ }).catch(() => 0);
const inc = (secret, op, title = '', info = null) => rpc('lm_hakim_incident', { p_secret: secret, p_op: op, p_k: 'aw:app', p_title: title, p_level: 'red', p_info: info }).catch(() => null);
const CODE = 'Проверяет робот scripts/app-watch.mjs (слова экранов в WANT). Если экран в порядке, а слова на нём изменили нарочно, поправить WANT.';

/** Sends the robot. Returns '' or why it did not go. */
export async function send(secret, mode, only = null, v = null) {
  v ||= await rpc('lm_aw_get', { p_secret: secret });
  if (!v) return 'no secret';
  const id = randomBytes(8).toString('hex');
  if (!(await rpc('lm_aw_ask', { p_secret: secret, p: { id, mode, only } }))) return 'busy';
  const times = Object.fromEntries(Object.keys(v.cur?.parts || {}).map((k) => [k, usual(v, k)]).filter(([, u]) => u));
  let err = '';
  try {
    const r = await gh('dispatches', { method: 'POST', body: JSON.stringify({ event_type: 'app-watch', client_payload: { id, mode, only, usual: times } }) });
    if (!r.ok) err = `GitHub ${r.status}`;
  } catch (e) { err = `GitHub: ${String(e?.message || e).slice(0, 100)}`; }
  if (err) await none(secret, { id, mode }, err);
  return err;
}
/** The robot itself did not run: that says nothing about the app. */
const none = (secret, req, err) => rpc('lm_aw_save', { p_secret: secret, p_id: req.id, p: { whole: req.mode === 'full', lvl: 'none', title: 'Проверить не получилось', data: { err } }, p_alarm: null, p_cur: null });

/** The answer of the robot, or null while it is not there. */
async function answer(id) {
  const f = await ghJson('contents/result.json?ref=app-watch').catch(() => null);
  if (!f?.content) return null;
  try { const r = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8')); return r.id === id && r.parts ? r : null; } catch { return null; }
}

/** The answer has come: what it means is saved, and told to whom it concerns. */
export async function take(secret, req, res, now = new Date()) {
  if (!Object.keys(res.parts).length) return none(secret, req, 'робот вернулся с пустыми руками').then(() => 'none empty');
  const v = await rpc('lm_aw_get', { p_secret: secret });
  const j = judge(v, { ...res, mode: req.mode }, now), P = j.cur.parts;
  const title = j.fresh.length ? `${what(j.fresh, P)} с ${hm(P[j.fresh[0]].since)}` : '';
  if (j.cur.lvl === 'bad' || j.cur.lvl === 'warn') {
    const ks = j.keys, urgent = ks.some((k) => j.alarm[k]), notes = ks.slice(0, 8).map((k) => `${nameOf(k, P[k])}: ${P[k].ok ? `${secs(P[k].ms)}, обычно ${secs(P[k].was)}` : `${P[k].note}${P[k].link ? ` (${P[k].link})` : ''}${P[k].err ? ` [${P[k].err}]` : ''}`}`).join('; ');
    j.cur.task = await giveTask(secret, ks.length > 3 ? 'many' : ks[0], urgent ? `${j.cur.title}: найти причину` : `Приложение: ${j.cur.title}`, `${notes}. ${j.cur.lvl === 'bad' ? 'Не прошли две проверки подряд.' : 'Втрое дольше обычного.'} ${CODE}`, urgent).catch(() => false);
  }
  if (!(await rpc('lm_aw_save', { p_secret: secret, p_id: req.id, p: j.run, p_alarm: j.alarm, p_cur: j.cur }))) return 'already saved';
  if (j.fresh.length) {
    await inc(secret, 'open', title, { what: 'Приложение', who: 'Всех, кто открывает этот раздел', checked: j.cur.found?.t || '', todo: 'Хаким ищет причину. Отчёт: Штаб → Хаким → «Приложение».' });
    await push(secret, 'Хаким · срочно', `${title}. Хаким уже ищет причину.`, 'break');
    await inc(secret, 'notified');
  }
  if (j.back.length) {
    const left = Object.keys(j.alarm), since = j.back.map((k) => v.alarm[k]).sort()[0];
    await push(secret, 'Хаким', `${j.back.length > 3 ? `Снова открываются: ${j.back.length}` : j.back.length > 1 ? `Снова открываются ${j.back.map((k) => nameOf(k, P[k])).join(', ')}` : `${nameOf(j.back[0], P[j.back[0]])} снова ${opens(j.back[0])}`}. Не работало с ${hm(since)}.${left.length ? ` Ещё нет: ${left.slice(0, 3).map((k) => nameOf(k, P[k])).join(', ')}.` : ''}`, 'fixed');
  }
  if (!Object.keys(j.alarm).length && Object.keys(v.alarm || {}).length && await inc(secret, 'close')) await inc(secret, 'closed_notified');
  return `${req.mode} ${j.run.lvl}${j.run.lvl === 'ok' ? '' : ` ${j.run.title}`}`;
}

/** What is due this minute: 'full', 'short', 'again' or ''. */
export function due(v, now = new Date()) {
  const a = clock(now), ago = (r) => (r ? (now - Date.parse(r.at)) / 60000 : Infinity), f = v.full && clock(v.full.at);
  const today = f && f.day === a.day && f.t >= 390;
  if (a.t >= 390 && a.hh < 12 && (!today || (v.full.lvl === 'none' && ago(v.full) >= 15))) return 'full';
  const lvl = v.lvl || v.cur?.lvl;
  if (lvl === 'once' || Object.keys(v.alarm || {}).length) return ago(v.last) >= 13 ? 'again' : '';
  return a.mm === 20 && a.hh !== 6 ? (lvl === 'bad' ? 'again' : 'short') : '';
}
/** Every minute from api/push-tick.js: takes the answer of the robot, or sends it when it is time. */
export async function appCron(secret, now = new Date()) {
  const s = await rpc('lm_aw_get', { p_secret: secret, p_light: true }).catch((e) => { if (/ 404 /.test(e.message)) return { nosql: true }; throw e; });
  if (!s || s.nosql) return s ? 'no app-watch.sql' : 'no secret';
  if (s.req) {
    const old = (now - Date.parse(s.req.at)) / 60000;
    const r = old >= 0.7 ? await answer(s.req.id) : null;
    if (r) return take(secret, s.req, r, now);
    if (old < LOST) return 'skip';
    await none(secret, s.req, 'робот не ответил'); return 'none no answer';
  }
  const d = due(s, now);
  if (!d) return 'skip';
  const v = await rpc('lm_aw_get', { p_secret: secret });
  // again: what failed and what is broken, and always the two main screens
  const only = d !== 'again' ? null : [...new Set(['today', 'services', ...Object.keys(v.alarm || {}), ...Object.entries(v.cur?.parts || {}).filter(([, p]) => !p.ok).map(([k]) => k)])];
  return `${d} ${(await send(secret, d, only, v)) || 'sent'}`;
}

/** «Приложение: …» for the morning digest of Хадиджа. */
export function appLine(v, day) {
  if (!v?.full || clock(v.full.at).day !== day) return '';
  const c = v.cur || {}, P = c.parts || {};
  if (v.full.lvl === 'none' || !Object.keys(P).length) return 'Приложение: проверить утром не получилось, повторю днём.';
  const { n, ok } = count(P);
  if (c.lvl === 'bad') return `Приложение: ${low(c.title).replace(/^приложение /, '')}.${Object.values(P).some((p) => p.ok) ? ' Остальное работает.' : ''}`;
  if (c.lvl === 'once') return `Приложение: ${low(c.title)} с первого раза, перепроверяю.`;
  const ks = Object.keys(P).filter((k) => P[k].ok && !k.startsWith('c:')).sort((a, b) => P[b].ms - P[a].ms);
  if (c.lvl === 'warn') { const k = ks.filter((x) => P[x].slow)[0]; return k ? `Приложение: ${nameOf(k, P[k])} ${opens(k)} ${secs(P[k].ms)}, обычно ${secs(P[k].was)}. Остальное работает.` : ''; }
  return `Приложение: всё открывается, сервисов ${ok} из ${n}.${ks[0] ? ` Медленнее всех ${nameOf(ks[0], P[ks[0]])}, ${secsAre(P[ks[0]].ms)}.` : ''}`;
}
export const appMorning = async (secret) => { const l = appLine(await rpc('lm_aw_get', { p_secret: secret }), clock().day); return l ? [l] : []; };
