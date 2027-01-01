// «Хаким отвечает за Круг» (29.12.2026, макет утверждён; supabase/circle-watch.sql, src/components/CircleWatch.tsx).
// A real check: two test members write, send a voice message and a photo, open «Чаты» and «Лента» and call each other through
// the same database functions as the phones. They are made for the check and deleted at its end with everything in them.
// Full at 06:30 Amsterdam, short (a message and a call) every hour; what failed is asked again a quarter later, and only a second
// failure counts. At once the owner hears only of messages or calls that do not get through; the rest waits for the morning digest.
// NOT checked: the sound of a call (it is heard only on real phones) and how a phone draws the screen.
import { randomBytes } from 'node:crypto';
import { iceServers } from './_call.js';
import { teamTasksAll } from './_rashid_tasks.js';
import { tasksWrite } from './_tasks_db.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';
const URL_ = '/hq?agent=hakim&tab=circle';
/** The parts in the order of the screen. */
export const PARTS = ['msg', 'circ', 'feed', 'call'];
const WAIT_MS = 10000; // a message or a ring that takes longer has not arrived
const SLOW_X = 3, SLOW_MIN = 1500; // three times slower than usual, and long enough for a person to notice

async function call(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(WAIT_MS),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn} ${r.status} ${t.slice(0, 120)}`);
  return { v: t ? JSON.parse(t) : null, size: t.length };
}
const rpc = async (fn, args) => (await call(fn, args)).v;
const errText = (e) => (/timeout|aborted/i.test(String(e?.name) + String(e?.message)) ? `база не ответила за ${WAIT_MS / 1000} секунд` : String(e?.message || e).slice(0, 140));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute };
};
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d));
export const sec = (ms) => `${(Math.max(ms, 100) / 1000).toFixed(1).replace('.', ',')} с`;
const secs = (ms) => { const s = (Math.max(ms, 100) / 1000).toFixed(1); return s.endsWith('.0') ? `${+s} ${plural(+s, 'секунду', 'секунды', 'секунд')}` : `${s.replace('.', ',')} секунды`; };
const plural = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

// ===== the check itself =====

/** Asks until `find` gives something, or null after WAIT_MS. */
async function until(find) {
  const t0 = Date.now();
  for (;;) {
    const x = await find();
    if (x) return x;
    if (Date.now() - t0 > WAIT_MS) return null;
    await sleep(250);
  }
}
const bad = (title, note) => { throw Object.assign(new Error(note), { title }); };

/** One round with the two members of `w`. Returns {msg, circ, feed, call}: {ok, ms, note, title?, kb?}. The short one has only msg and call. */
export async function probeCircle(w, whole, env = process.env) {
  const as = (m, fn, args = {}) => rpc(fn, { p_uid: m.uid, p_token: m.token, ...args });
  const A = w.a, B = w.b, out = {};
  const part = async (k, title, fn) => {
    try { out[k] = { ok: true, ...(await fn()) }; } catch (e) { out[k] = { ok: false, ms: 0, title: e.title || title, note: e.title ? e.message : errText(e) }; }
  };
  const said = async (r) => { const m = await r; if (!m?.id) bad('Сообщения не доходят', `Сервер не принял сообщение: ${m?.error || 'нет ответа'}.`); return m; };
  const list = (m, code) => as(m, 'lm_chat_list', { p_code: code }).then((r) => r?.msgs || []);
  /** `m` writes, `to` waits for it. */
  const send = async (m, to, code) => {
    const word = `проверка ${randomBytes(6).toString('hex')}`, t0 = Date.now();
    await said(as(m, 'lm_chat_send', { p_code: code, p_body: word }));
    const got = await until(async () => { const l = (await list(to, code)).filter((x) => x.body === word); return l.length ? l : null; });
    if (!got) bad('Сообщения не доходят', `Сервер принял сообщение, но второй участник не увидел его за ${WAIT_MS / 1000} секунд.`);
    if (got.length > 1) bad('Сообщения приходят дважды', 'Одно отправленное сообщение пришло два раза.');
    return Date.now() - t0;
  };

  let sent = 0;
  await part('msg', 'Сообщения не доходят', async () => {
    const ms = await send(A, B, w.circle); sent = 1;
    if (!whole) return { ms, note: 'Сообщение дошло' };
    // a voice message and a photo: the other one gets the very same bytes
    for (const [what, title, go, get] of [
      ['Голосовое', 'Голосовые не доходят', (b64) => as(A, 'lm_chat_voice_send', { p_code: w.circle, p_mime: 'audio/webm', p_b64: b64, p_sec: 1, p_bars: [1, 2, 3] }), 'lm_chat_voice'],
      ['Фото', 'Фото в чатах не доходят', (b64) => as(A, 'lm_chat_file_send', { p_code: w.circle, p_kind: 'photo', p_meta: { name: 'check.jpg', mime: 'image/jpeg', w: 10, h: 10 }, p_b64: b64 }), 'lm_chat_file'],
    ]) {
      const b64 = randomBytes(6000).toString('base64');
      const m = await go(b64).catch((e) => bad(title, `${what} не отправилось: ${errText(e)}.`));
      if (!m?.id) bad(title, `${what} не отправилось: ${m?.error || 'нет ответа'}.`);
      sent++;
      const f = await as(B, get, { p_id: m.id }).catch((e) => bad(title, `${what} не открылось: ${errText(e)}.`));
      if (f?.b64 !== b64) bad(title, `${what} пришло повреждённым или пустым.`);
    }
    return { ms, note: 'Текст, голосовое и фото дошли, двойных нет' };
  });

  if (whole) {
    await part('circ', 'Круги не открываются', async () => {
      const t0 = Date.now();
      const [l, un] = await Promise.all([as(B, 'lm_circles'), as(B, 'lm_chat_unread')]);
      const ms = Date.now() - t0;
      if (!Array.isArray(l) || !l.some((c) => c.code === w.circle)) bad('Круги не открываются', 'Участник не видит свой круг в списке.');
      const n = un?.[w.circle] || 0;
      if (n !== sent) bad('Неверная цифра непрочитанных', `Пришло ${sent}, а цифра показывает ${n}.`);
      const top = (await list(B, w.circle)).at(-1);
      if (top) await as(B, 'lm_chat_seen', { p_code: w.circle, p_id: top.id });
      if ((await as(B, 'lm_chat_unread'))?.[w.circle]) bad('Неверная цифра непрочитанных', 'Чат прочитан, а цифра осталась.');
      return { ms, note: 'Список открылся, цифра непрочитанных верная' };
    });
    await part('feed', 'Лента не открывается', async () => {
      const t0 = Date.now();
      const r = await call('lm_world_feed', { p_uid: B.uid, p_token: B.token, p_gender: '', p_sort: 'top', p_limit: 60 });
      const posts = r.v?.posts;
      if (!Array.isArray(posts)) bad('Лента не открывается', 'Сервер не отдал посты.');
      // the first photos, all at once, as the phone does
      const ids = posts.filter((p) => p.photo).slice(0, 3).map((p) => p.id);
      const pics = await Promise.all(ids.map((id) => call('lm_upost_photo', { p_uid: B.uid, p_token: B.token, p_id: id, p_gender: '' })));
      if (pics.some((x) => !x.v?.b64)) bad('Фото в Ленте не открываются', 'Пост есть, а фото пустое.');
      return { ms: Date.now() - t0, kb: Math.round(r.size / 1024), pic: Math.round(Math.max(0, ...pics.map((x) => x.size)) * 0.75 / 1024), note: !posts.length ? 'Открылась, постов пока нет' : ids.length ? 'Посты и фото на месте' : 'Посты на месте' };
    });
  }

  await part('call', 'Вызов не доходит', async () => {
    // a call is allowed only after each of the two has written
    await Promise.all([A, B].map((m) => said(as(m, 'lm_chat_send', { p_code: w.dm, p_body: 'проверка' }))));
    const t0 = Date.now();
    const s = await as(A, 'lm_call_start', { p_code: w.dm, p_dev: 'check-a' });
    if (!s?.call?.id) bad('Вызов не доходит', `Сервер не начал звонок: ${s?.error || 'нет ответа'}.`);
    const id = s.call.id;
    const ring = await until(async () => (await as(B, 'lm_call_poll', { p_call: null, p_dev: 'check-b', p_after: 0 }))?.call?.id === id);
    if (!ring) bad('Вызов не доходит', `Второй участник не увидел вызов за ${WAIT_MS / 1000} секунд.`);
    const ms = Date.now() - t0;
    if ((await as(B, 'lm_call_answer', { p_call: id, p_dev: 'check-b' }))?.status !== 'talk') bad('На звонок не ответить', 'Ответ на вызов не прошёл.');
    // the details with which the two phones find each other
    for (const [m, dev, o, odev] of [[A, 'check-a', B, 'check-b'], [B, 'check-b', A, 'check-a']]) {
      const x = randomBytes(6).toString('hex');
      await as(m, 'lm_call_signal', { p_call: id, p_dev: dev, p_data: { check: x } });
      const got = await until(async () => ((await as(o, 'lm_call_poll', { p_call: id, p_dev: odev, p_after: 0 }))?.sigs || []).some((q) => q.d?.check === x));
      if (!got) bad('Звонок не соединяется', 'Телефоны не могут передать друг другу данные для связи.');
    }
    if ((await as(A, 'lm_call_end', { p_call: id, p_why: '' }))?.status !== 'end') bad('Звонок не завершается', 'Звонок остался открытым после отбоя.');
    // the relay: without it people on some mobile networks do not hear each other
    if (!env.CF_TURN_KEY_ID || !env.CF_TURN_KEY_TOKEN) return { ms, note: 'Вызов дошёл. Сервер связи здесь не подключён' };
    const turn = async () => (await iceServers(env)).some((q) => [].concat(q.urls).some((u) => /^turns?:/.test(u)));
    if (!(await turn()) && !(await turn())) bad('Сервер связи для звонков молчит', 'Вызов дошёл, но сервер связи не дал пропуск: у части людей не будет звука.');
    return { ms, note: 'Вызов дошёл, сервер связи отвечает' };
  });
  return out;
}

// ===== what it means =====

const SLOW_T = { msg: 'Сообщения доходят медленно', circ: 'Круги открываются медленно', feed: 'Лента открывается медленно', call: 'Вызов доходит медленно' };
const URGENT = { msg: 'Сообщения в Круге не доходят', call: 'Звонки в Круге не проходят' };
const isUrgent = (k, p) => (k === 'msg' ? p.title === 'Сообщения не доходят' : k === 'call');
const addDay = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** The full checks before this one, the newest first. */
const before = (v) => (v?.runs || []).filter((r) => r.whole && r.data?.parts).reverse();
export const usual = (v, k, f = 'ms') => { const l = before(v).filter((r) => r.data.parts[k]?.ok && !r.data.parts[k].slow).slice(0, 7).map((r) => r.data.parts[k][f] || 0); return l.length >= 3 ? median(l) : 0; };
export const isSlow = (ms, u) => u > 0 && ms > SLOW_MIN && ms > u * SLOW_X;

/** Yesterday on the phones against the seven days before: clearly more often, and not two or three times by chance. */
export function peopleWorse(v, day) {
  const y = v?.hits?.[addDay(day, -1)]; if (!y) return null;
  const week = [2, 3, 4, 5, 6, 7, 8].map((n) => v.hits[addDay(day, -n)]).filter(Boolean);
  if (week.length < 5) return null; // two or three days are not «usual» yet
  const sum = (k) => week.reduce((s, x) => s + (x[k] || 0), 0);
  for (const [k, of, title, was] of [['lost', 'open', 'Чат чаще теряет связь у людей', 'открытий'], ['broke', 'call', 'Звонки чаще срываются у людей', 'звонков']]) {
    const n = y[k] || 0, m = y[of] || 0, n0 = sum(k), m0 = sum(of);
    if (n >= 5 && m >= 10 && m0 >= 20 && n / m >= 2 * Math.max(n0 / m0, 0.01)) return { k, title, note: `Вчера ${n} из ${m} ${was}, за неделю до этого ${n0} из ${m0}.` };
  }
  return null;
}

/** Why it is slow, from what the check itself has measured. */
export function why(v, parts, slow) {
  const f = parts.feed, u = usual(v, 'feed', 'kb'), pic = usual(v, 'feed', 'pic');
  if (slow.length >= 3) return { t: 'Медленно отвечает вся база', p: `Дольше обычного сразу: ${slow.length} из ${PARTS.length}. Дело не в одной Ленте или чате.` };
  if (slow.includes('feed') && pic && f.pic > pic * 2 && f.pic > 300) return { t: 'Долго грузятся фото в новых постах', p: `Самое большое весит ${f.pic} КБ, обычно около ${pic} КБ.` };
  if (slow.includes('feed') && u && f.kb > u * 2) return { t: 'Лента стала тяжелее', p: `Список постов весит ${f.kb} КБ, обычно около ${u} КБ.` };
  const k = slow[0];
  return { t: 'Дольше отвечает сам запрос к базе', p: `Обычно ${sec(usual(v, k))}, сейчас ${sec(parts[k].ms)}. Вес ответа прежний.` };
}

/** The verdict of a check: { lvl, title, sub, found, broken: [parts that failed twice], back: [parts of the alarm that work again], alarm }. */
export function judge(v, parts, whole, now = new Date()) {
  const last = v?.last, lp = last?.data?.parts || {}, was = v?.alarm || {};
  const recent = last && now - Date.parse(last.at) < 40 * 60000;
  const failed = PARTS.filter((k) => parts[k] && !parts[k].ok);
  const broken = failed.filter((k) => was[k] || (recent && lp[k] && !lp[k].ok));
  const slow = whole ? PARTS.filter((k) => parts[k]?.ok && parts[k].slow) : [];
  const alarm = { ...was }, back = [];
  for (const k of Object.keys(was)) if (parts[k]?.ok) { back.push(k); delete alarm[k]; }
  for (const k of broken) if (isUrgent(k, parts[k]) && !alarm[k]) alarm[k] = last.at;
  const people = whole ? peopleWorse(v, clock(now).day) : null;
  const rest = (n) => (n < PARTS.length && whole ? 'Остальное работает.' : '');
  if (broken.length) return { lvl: 'bad', title: parts[broken[0]].title, sub: [...broken.slice(1).map((k) => `${parts[k].title}.`), rest(failed.length + slow.length)].join(' ').trim(), broken, back, alarm, slow, found: { t: parts[broken[0]].title, p: parts[broken[0]].note } };
  if (failed.length) return { lvl: 'once', title: parts[failed[0]].title, sub: 'Один сбой. Перепроверю через 15 минут.', broken, back, alarm, slow, found: null };
  if (slow.length) return { lvl: 'warn', title: SLOW_T[slow[0]], sub: [...slow.slice(1).map((k) => `${SLOW_T[k]}.`), rest(slow.length)].join(' ').trim(), broken, back, alarm, slow, found: why(v, parts, slow) };
  if (people) return { lvl: 'warn', title: people.title, sub: 'Сама проверка прошла хорошо.', broken, back, alarm, slow, people: people.k, found: { t: people.title, p: people.note } };
  return { lvl: 'ok', title: 'Круг работает', sub: '', broken, back, alarm, slow, found: null };
}

// ===== a round =====

const openT = (x) => x.st === 'new' || x.st === 'ok' || x.st === 'took';
/** One open task for one trouble. urgent: Хаким looks for the cause at once; else it is Claude's own, the next review takes it. */
async function giveTask(secret, k, t, why_, urgent) {
  const link = `cw:${k}`, all = await teamTasksAll(secret);
  if (all.some((x) => x.link === link && openT(x))) return true;
  const at = new Date().toISOString();
  const x = { id: `cw${Date.now().toString(36)}`, to: 'hakim', at, sent: at, from: 'hakim:auto', link, t, why: why_, ...(urgent ? { st: 'ok' } : { st: 'took', code: true, took: at, by: 'Хаким проверил Круг' }) };
  await tasksWrite([], [x], { by: 'Хаким · Круг', secret });
  return true;
}
const push = async (secret, title, body, kind) => (await import('./_hakim.js')).notify(secret, title, body, { agent: 'hakim', kind, url: URL_ }).catch(() => 0);
const inc = (secret, op, k, title = '', info = null) => rpc('lm_hakim_incident', { p_secret: secret, p_op: op, p_k: `cw:${k}`, p_title: title, p_level: 'red', p_info: info }).catch(() => null);
const CODE = 'Код проверки: api/_circle_watch.js (probeCircle), чат src/chat.ts, звонки src/calls.ts, Лента src/world.ts.';

/** Makes the two members, checks, deletes them, saves what came out and tells whom it concerns. */
export async function circleRound(secret, whole, v = null, env = process.env) {
  v ||= await rpc('lm_cw_get', { p_secret: secret });
  if (!v) return 'no secret';
  let parts = null, err = '';
  try {
    const w = await rpc('lm_cw_open', { p_secret: secret });
    if (w?.busy) return 'busy';
    try {
      parts = await probeCircle(w, whole, env);
      if (whole) {
        // slower than usual: measured once more, so that one hiccup of the network is not a finding
        const slow = PARTS.filter((k) => parts[k]?.ok && isSlow(parts[k].ms, usual(v, k)));
        if (slow.length) {
          await rpc('lm_cw_close', { p_secret: secret });
          const w2 = await rpc('lm_cw_open', { p_secret: secret });
          const again = w2?.a ? await probeCircle(w2, true, env) : {};
          for (const k of slow) if (again[k]?.ok && again[k].ms < parts[k].ms) parts[k] = again[k];
          for (const k of slow) if (isSlow(parts[k].ms, usual(v, k))) parts[k].slow = true;
        }
      }
    } finally { await rpc('lm_cw_close', { p_secret: secret }).catch(() => rpc('lm_cw_close', { p_secret: secret })).catch((e) => console.error('circle check close', errText(e))); }
  } catch (e) { err = errText(e); }
  if (!parts) {
    // the check itself did not run: that says nothing about the circle, and the base has its own alarm (api/_hakim.js)
    await rpc('lm_cw_save', { p_secret: secret, p: { whole, lvl: 'none', title: 'Проверить не получилось', data: { err } }, p_alarm: null }).catch(() => 0);
    return `none ${err}`;
  }
  const j = judge(v, parts, whole);
  const fresh = Object.keys(j.alarm).filter((k) => !(v.alarm || {})[k]);
  let task = false;
  for (const k of j.broken) {
    const u = !!j.alarm[k], since = j.alarm[k] && hm(j.alarm[k]);
    task = await giveTask(secret, k, u ? `${URGENT[k]} с ${since}: найти причину` : `Круг: ${parts[k].title.toLowerCase()}`, `${parts[k].title}. ${parts[k].note} Не прошли две проверки подряд. ${CODE}`, u).catch(() => false) || task;
  }
  if (j.lvl === 'warn') task = await giveTask(secret, j.people || j.slow[0], `Круг: ${j.title.toLowerCase()}`, `${j.found.t}. ${j.found.p} Найти причину и исправить. ${CODE}`, false).catch(() => false);
  const yday = addDay(clock().day, -1), prev = before(v).find((r) => clock(new Date(r.at)).day === yday)?.data.parts || {};
  await rpc('lm_cw_save', { p_secret: secret, p_alarm: j.alarm, p: { whole, lvl: j.lvl, title: j.title, data: {
    parts: Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, p.slow && prev[k]?.ok ? { ...p, was: prev[k].ms } : p])), sub: j.sub, found: j.found, task, urgent: Object.keys(j.alarm).length > 0,
  } } });
  for (const k of fresh) {
    const title = `${URGENT[k]} с ${hm(j.alarm[k])}`;
    await inc(secret, 'open', k, title, { what: 'Круг', who: 'Всех, кто пишет и звонит', checked: parts[k].note, todo: 'Хаким ищет причину. Отчёт: Штаб → Хаким → «Круг».' });
    await push(secret, 'Хаким · срочно', `${title}. Хаким уже ищет причину.`, 'break');
    await inc(secret, 'notified', k);
  }
  for (const k of j.back) {
    const c = await inc(secret, 'close', k);
    await push(secret, 'Хаким', `${k === 'msg' ? 'Сообщения в Круге снова доходят' : 'Звонки в Круге снова проходят'}. Не работало с ${hm(v.alarm[k])}.`, 'fixed');
    if (c) await inc(secret, 'closed_notified', k);
  }
  return `${whole ? 'full' : 'short'} ${j.lvl}${j.lvl === 'ok' ? '' : ` ${j.title}`}`;
}

/** What is due this minute: 'full', 'short', 'again' or ''. */
export function due(v, now = new Date()) {
  const a = clock(now), last = v.last, old = last ? (now - Date.parse(last.at)) / 60000 : Infinity;
  const done = v.full && v.full.lvl !== 'none' && clock(new Date(v.full.at)).day === a.day && clock(new Date(v.full.at)).hh * 60 + clock(new Date(v.full.at)).mm >= 390;
  if (a.mm % 15 === 0) return !done && a.hh * 60 + a.mm >= 390 && a.hh < 12 ? 'full' : '';
  if (last?.lvl === 'once' || Object.keys(v.alarm || {}).length) return old >= 10 ? 'again' : '';
  return a.mm === 27 && a.hh !== 6 ? 'short' : '';
}
/** Every minute from api/push-tick.js: works only at :00, :12, :15, :27, :30, :42, :45, :57. */
export async function circleCron(secret, now = new Date()) {
  const m = clock(now).mm % 15;
  if (m !== 0 && m !== 12) return 'skip';
  const v = await rpc('lm_cw_get', { p_secret: secret }).catch((e) => { if (/ 404 /.test(e.message)) return { nosql: true }; throw e; });
  if (!v || v.nosql) return v ? 'no circle-watch.sql' : 'no secret';
  const d = due(v, now);
  return d ? circleRound(secret, d === 'full' || (d === 'again' && v.last.lvl === 'once' && v.last.whole), v) : 'skip';
}

/** «Круг: …» for the morning digest of Хадиджа. */
export function circleLine(v, day) {
  const f = v?.full;
  if (!f || clock(new Date(f.at)).day !== day) return '';
  // a short check after the full one may know more: something broke, or works again
  const r = v.last && Date.parse(v.last.at) > Date.parse(f.at) && (v.last.lvl === 'bad' || f.lvl === 'bad' || f.lvl === 'once') && v.last.lvl !== 'none' ? v.last : f;
  if (r.lvl === 'none') return 'Круг: проверить утром не получилось, повторю днём.';
  const p = r.data?.parts || {};
  if (r.lvl === 'ok') return `Круг: всё работает, сообщение дошло за ${secs(p.msg?.ms || 0)}.`;
  const s = PARTS.find((k) => p[k]?.slow);
  if (r.lvl === 'warn' && s) return `Круг: ${{ msg: 'сообщение доходит за', circ: 'список кругов открывается', feed: 'Лента открывается', call: 'вызов доходит за' }[s]} ${secs(p[s].ms)}${p[s].was ? `, вчера было ${sec(p[s].was).replace(/(,0)? с$/, '')}` : ''}. ${r.data.sub || ''}`.trim();
  return `Круг: ${/^Лент/.test(r.title) ? r.title : r.title.charAt(0).toLowerCase() + r.title.slice(1)}. ${r.data?.sub || ''}`.trim();
}
export const circleMorning = async (secret) => { const l = circleLine(await rpc('lm_cw_get', { p_secret: secret }), clock().day); return l ? [l] : []; };
