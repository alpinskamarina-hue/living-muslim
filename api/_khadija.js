// «Хадиджа» — the owner's personal assistant and the secretary of «Штаб» (07.12.2026, Ильгиз approved the mockup
// /mnt/project-files/khadija/mockup.png). Every assistant's push comes through notify() → khRoute(): urgent things go
// at once under her name, the rest wait in kh_items for her two digests (08:00 and 20:00 Amsterdam by default).
// She approves nothing by herself. Settings: hakim_settings.s.kh (supabase/khadija.sql), edited in «Штаб» → Хадиджа.
import { nkWeek } from './_nkgrow.js';
import { pushNow } from './_hakim.js';
import { isPaused } from './_pause.js';
import { teamTasksAll, stuckLine } from './_rashid_tasks.js';
import { linkUse } from './_link_use.js';
import { teamUse } from './_team_use.js';
import { deskDay, deskLines } from './_desk.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export const KH_DEFAULT = {
  on: true, am: '08:00', pm: '20:00', empty: true, tg: false, fri: false, big: 100,
  // «Срочное сразу»: each switch of the mockup's screen 4.
  // investor / founder (09.12.2026, схема команды шаг 3): a request from /investors and a payment to «Круг основателей»;
  // tg_copy: the old Telegram message of those as well (as before 09.12), on by default.
  rules: { break: true, crowd: true, money_bad: true, money_big: true, spend: true, security: true, mail_vip: true, safety: true, answer: true, investor: true, founder: true, tg_copy: true, repeat: false },
};
export const khCfg = (S) => { const c = { ...KH_DEFAULT, ...((S && S.kh) || {}) }; c.rules = { ...KH_DEFAULT.rules, ...(((S && S.kh) || {}).rules || {}) }; return c; };

export const AGENT_NAME = { site: 'сайта', hakim: 'Хакима', khazin: 'Хазина', amin: 'Амина', khabar: 'Хабара', bashir: 'Башира', safir: 'Сафира', kutubi: 'Кутуби', muallim: 'Муаллима', rashid: 'Рашида', muhtasib: 'Мухтасиба', fb: 'Обращений', katiba: 'Марьям Катибы' };
export const AGENT_NOM = { site: 'сайт', hakim: 'Хаким', khazin: 'Хазин', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', rashid: 'Рашид', muhtasib: 'Мухтасиб', fb: 'Обращения', katiba: 'Марьям Катиба' };
// answer (08.12): an assistant answered the owner's task (api/_task_run.js).
const URGENT = new Set(['break', 'security', 'crowd', 'money_bad', 'money_big', 'spend', 'mail_vip', 'safety', 'answer', 'investor', 'founder']);

function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, dow: p.weekday };
}
const hm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const mins = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null; };

/** Who sent it, when the caller did not say: the first word of the old title («Хаким · срочно» → hakim). */
export function guessAgent(title) {
  const t = String(title || '').toLowerCase();
  if (t.startsWith('хазин')) return 'khazin';
  if (t.startsWith('амин')) return 'amin';
  if (t.startsWith('хабар')) return 'khabar';
  if (t.startsWith('башир')) return 'bashir';
  if (t.startsWith('сафир')) return 'safir';
  if (t.startsWith('кутуби')) return 'kutubi';
  if (t.startsWith('муаллим')) return 'muallim';
  if (t.startsWith('рашид')) return 'rashid';
  if (t.startsWith('мухтасиб')) return 'muhtasib';
  if (t.includes('катиба')) return 'katiba';
  return 'hakim';
}

/** UTC instant of a wall-clock time in Amsterdam on a day (YYYY-MM-DD). */
function zoned(day, minutes) {
  const [y, mo, d] = day.split('-').map(Number);
  const guess = Date.UTC(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60);
  const p = amsterdam(new Date(guess));
  const off = Date.UTC(+p.day.slice(0, 4), +p.day.slice(5, 7) - 1, +p.day.slice(8, 10), p.hh, p.mm) - guess;
  return new Date(guess - off);
}

/** The next digest time after now (a Date), with the owner's times and the Friday rule. */
export function nextDigest(cfg, now = new Date()) {
  let best = null;
  for (let k = 0; k < 3; k++) {
    const a = amsterdam(new Date(now.getTime() + k * 86400000));
    for (const slot of ['am', 'pm']) {
      const t = mins(cfg[slot]);
      if (t === null || (slot === 'am' && cfg.fri && a.dow === 'Fri')) continue;
      const at = zoned(a.day, t);
      if (at > now && (!best || at < best)) best = at;
    }
  }
  return best || new Date(now.getTime() + 12 * 3600000);
}

/**
 * The route of one push. Returns how many phones got it now, or 1 when it waits for the digest (so the callers that
 * mark «already told» do so: Хадиджа will tell him).
 */
export async function khRoute(secret, t, title, body, opts = {}) {
  const S = t.settings || {};
  const cfg = khCfg(S);
  const { night = false, url } = opts;
  // Хадиджа off or on a pause (Штаб → Команда): the team writes to him directly, as before her.
  if (cfg.on === false || isPaused(S, 'khadija')) return pushNow(secret, t, title, body, { night, url });
  const agent = opts.agent || guessAgent(title);
  let kind = opts.kind || (/срочно/i.test(title) ? 'break' : 'info');
  if (kind === 'money') kind = Number(opts.eur) >= Number(cfg.big || 100) ? 'money_big' : 'info';
  const from = AGENT_NAME[agent] || 'команды';
  const add = (sent) => rpc('lm_kh_add', { p_secret: secret, p: { agent, kind, title, body, url, due: opts.due || null, sent } }).catch(() => null);

  const urgent = URGENT.has(kind) && cfg.rules[kind] !== false;
  // «Починилось» goes at once only after a «сломалось» that went at once.
  const fixed = kind === 'fixed' && cfg.rules.break !== false;
  if (urgent || fixed) {
    const n = await pushNow(secret, t, fixed ? `Хадиджа · от ${from}` : `Хадиджа · срочно · от ${from}`, body, { night: night || kind === 'security', url });
    await add(n > 0);
    return n || 1;
  }
  // An «утверди до …» that would miss its time if it waited for the digest.
  if (kind === 'ask' && opts.due && Date.parse(opts.due) < nextDigest(cfg).getTime()) {
    const n = await pushNow(secret, t, `Хадиджа · ждёт до ${hm(new Date(opts.due))} · от ${from}`, body, { night: false, url });
    await add(n > 0);
    return n || 1;
  }
  await add(false);
  return 1;
}

// ===== the digest =====

const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
const WAIT_LABEL = { katiba: 'посты Катибы', khabar: 'новости Хабара', bashir: 'ответы Башира', amin: 'письма', fb: 'обращения', safir: 'ролики Сафира', kutubi: 'книги Кутуби', muallim: 'курсы Муаллима', muhtasib: 'решения Мухтасиба', rashid: 'задачи Рашида', khazin: 'недоплаты Хазина', hakim: 'сбои Хакима' };

/** The text of a digest from what came since the last one and what waits now (no model: facts as they are). */
export function digestText(slot, d) {
  const items = d.items || [];
  const wait = d.wait || {};
  const waitList = Object.entries(wait).filter(([, n]) => Number(n) > 0);
  const total = waitList.reduce((s, [, n]) => s + Number(n), 0);
  const urgent = items.filter((x) => URGENT.has(x.kind) && x.sent);
  // Urgent that could not go at once (night, no phone): told here, not lost (09.12.2026).
  const missed = items.filter((x) => URGENT.has(x.kind) && !x.sent);
  const quiet = items.filter((x) => !URGENT.has(x.kind) && x.kind !== 'fixed');
  const by = {};
  for (const x of quiet) (by[x.agent] ||= []).push(x);
  const morning = items.filter((x) => x.kind === 'morning').pop();
  const head = slot === 'am' ? 'Ас-саляму алейкум, Ильгиз.' : 'Итог дня, Ильгиз.';
  const lines = [];
  lines.push(`${head} ${urgent.length ? `Срочного было: ${urgent.length}.` : 'Срочного нет.'} ${total ? `Ждут тебя ${total}: ${waitList.map(([k, n]) => `${WAIT_LABEL[k] || k} ${n}`).join(', ')}.` : 'Ничего не ждёт тебя.'}`);
  if (morning) lines.push(`Хаким: ${morning.body}`);
  for (const [k, xs] of Object.entries(by)) {
    if (k === 'hakim' && xs.every((x) => x.kind === 'morning')) continue;
    const rest = xs.filter((x) => x.kind !== 'morning');
    lines.push(`${AGENT_NOM[k] || k}: ${rest.slice(-2).map((x) => x.body).join(' ')}${rest.length > 2 ? ` (и ещё ${rest.length - 2})` : ''}`);
  }
  if (d.stuck) lines.push(d.stuck);
  if (d.use) lines.push(`${d.use} Карточка: Штаб → Решить → «Польза за неделю».`);
  for (const x of urgent) lines.push(`Срочно было (${AGENT_NOM[x.agent] || x.agent}, ${hm(new Date(x.at))}): ${x.body}`);
  for (const x of missed) lines.push(`Пришло, пока ты отдыхал (${AGENT_NOM[x.agent] || x.agent}, ${hm(new Date(x.at))}): ${x.body}`);
  const done = quiet.length;
  const push = slot === 'am'
    ? `Ас-саляму алейкум, Ильгиз. ${total ? `Ждут тебя ${total}` : 'Ничего не ждёт тебя'}, ${urgent.length ? `срочных было ${urgent.length}` : 'срочного нет'}.${done ? ` От команды ${done} ${plural(done, 'новость', 'новости', 'новостей')}.` : ''}`
    : `Итог дня. ${total ? `Ждут тебя ${total}` : 'Ничего не ждёт тебя'}${urgent.length ? `, срочных было ${urgent.length}` : ''}.${done ? ` От команды ${done} ${plural(done, 'новость', 'новости', 'новостей')}.` : ''}`;
  return { text: lines.join('\n'), push, total, urgent: urgent.length, done };
}

async function telegram(text) {
  if (!process.env.TG_BOT_TOKEN || !process.env.TG_CHAT_ID) return 0;
  const chats = String(process.env.TG_CHAT_ID).split(',').map((x) => x.trim()).filter(Boolean);
  const ok = await Promise.all(chats.map((chat_id) => fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id, text: text.slice(0, 3900), disable_web_page_preview: true }),
  }).then((r) => r.ok).catch(() => false)));
  return ok.filter(Boolean).length;
}

// ===== «Одно решение в день» (20.12.2026, шаг 4, макет /mnt/project-files/team-one утверждён Ильгизом) =====
// The same weights as src/dayOne.ts ONE_W: the morning push names one group, the screen «Решить» opens on it.
export const ONE_W = { khazin: 30, fb: 25, amin: 22, muhtasib: 20, safir: 18, hakim: 15, bashir: 15, khabar: 12, katiba: 12, muallim: 10, rashid: 8, kutubi: 6 };
const ONE_LABEL = { khazin: 'недоплаты Хазина', fb: 'обращения людей', amin: 'письма Амина', muhtasib: 'решения Мухтасиба', safir: 'ролики и посты Сафира', hakim: 'сбои Хакима', bashir: 'ответы Башира от твоего имени', khabar: 'новости Хабара', katiba: 'посты Катибы', muallim: 'курсы Муаллима', rashid: 'шаги недели Рашида', kutubi: 'книги Кутуби' };
/** Groups that wait (agent → count) by points: weight + 5 for each more (≤ 20). */
export function onePick(wait) {
  return Object.entries(wait || {}).filter(([, n]) => Number(n) > 0)
    .map(([k, n]) => ({ k, n: Number(n), pts: (ONE_W[k] ?? 5) + Math.min(20, 5 * (Number(n) - 1)) }))
    .sort((a, b) => b.pts - a.pts);
}
const oneLine = (g) => `${ONE_LABEL[g.k] || g.k}${g.n > 1 ? ` (${g.n})` : ''}`;
/** Today's tasks checked ✓ (api/_task_check.js), by assistant: «11 · Сафир 4, Рашид 3». */
export function checkedToday(list, day) {
  const by = {};
  for (const x of list || []) {
    if (x.st !== 'done' || !(x.proof?.st === 'ok' || x.pr?.st === 'live')) continue;
    if (amsterdam(new Date(x.done || x.ans_at || x.at)).day !== day) continue;
    by[x.to] = (by[x.to] || 0) + 1;
  }
  const n = Object.values(by).reduce((s, v) => s + v, 0);
  return { n, line: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${AGENT_NOM[k] || (k === 'blog' ? 'Блог' : k)} ${v}`).join(', ') };
}
/** Шаг 7: tasks Claude made that wait for «Выложить» (test link ready, no note of the owner). */
export const shipReady = (list) => (list || []).filter((x) => x.pr?.st === 'ready' && !x.pr.note && (x.st === 'ok' || x.st === 'took')).length;
const shipLine = (n) => (n ? ` Claude сделал ${n}: «Выложить все» в «Решить».` : '');
/** The pushes of «одно решение»: the morning one decision, the evening 3 lines. */
export function onePush(slot, wait, urgent, checked) {
  const g = onePick(wait);
  const total = g.reduce((s, x) => s + x.n, 0);
  const ship = shipLine(checked?.ship || 0);
  if (slot === 'am') return g.length ? `Ас-саляму алейкум, Ильгиз. Одно решение на сегодня: ${oneLine(g[0])}, ${ONE_WHY_SRV[g[0].k] || 'ждёт тебя'}. Остальное подождёт.${ship}${urgent ? ` Срочного было: ${urgent}.` : ''}` : `Ас-саляму алейкум, Ильгиз. ${ship ? ship.trim() : 'Сегодня решать нечего, команда работает сама.'}${urgent ? ` Срочного было: ${urgent}.` : ''}`;
  return [
    `Проверено ✓ сегодня: ${checked.n}${checked.line ? ` (${checked.line})` : ''}.${checked.links?.n ? ` Связи за неделю: дали ${checked.links.n}, вышло ${checked.links.out}.` : ''}`,
    urgent ? `Срочного было: ${urgent}.` : 'Срочного не было.',
    g.length ? `Ждут тебя ${total}, завтра первым: ${oneLine(g[0])}.` : 'Ничего не ждёт тебя.',
  ].join(' ') + ship;
}
const ONE_WHY_SRV = { khazin: 'это деньги', fb: 'люди ждут ответа', amin: 'письмо ждёт ответа', muhtasib: 'люди ждут решения', safir: 'к сроку', hakim: 'сайт или сервис', bashir: 'от твоего имени', khabar: 'новость устаревает', katiba: 'пост в главный круг', muallim: 'курс ждёт', rashid: 'шаги недели', kutubi: 'книги на полку' };

/** One digest now (cron at the owner's times, or ?khadija=am|pm from «Собрать сводку сейчас»). */
export async function khadijaDigest(secret, slot, { force = false } = {}) {
  const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  if (!t) return 'no secret';
  const cfg = khCfg(t.settings);
  const a = amsterdam();
  const d = await rpc('lm_kh_take', { p_secret: secret, p_day: a.day, p_slot: slot }).catch((e) => ({ error: String(e?.message || e) }));
  if (!d) return 'have';
  if (d.error) return `error ${d.error.slice(0, 120)}`;
  const tasks = await teamTasksAll(secret).catch(() => []);
  d.stuck = stuckLine(tasks.filter((x) => x.st === 'ok' || x.st === 'took'));
  // «Польза за неделю» (08.12): on Monday morning, what each assistant did last week (api/_team_use.js).
  if (slot === 'am' && a.dow === 'Mon') d.use = (await teamUse(secret, a.day).catch(() => null))?.head || '';
  const g = digestText(slot, d);
  // «Одно решение в день»: the push carries one decision (morning) or 3 lines (evening); the full text stays in the room.
  // Шаг 6: the evening line carries the links of the week, «дали N, вышло M» (api/_link_use.js).
  const lw = Object.values(linkUse(tasks, 7)).reduce((s, u) => ({ n: s.n + u.n, out: s.out + u.out }), { n: 0, out: 0 });
  if (slot === 'pm' && lw.n) g.text += `\nСвязи за неделю: дали ${lw.n} задач, вышло ${lw.out} настоящих вещей.`;
  const ship = shipReady(tasks);
  if (ship) g.text += `\n${shipLine(ship).trim()}`;
  if ((cfg.one ?? 1) !== 0) g.push = onePush(slot, d.wait, g.urgent, { ...checkedToday(tasks, a.day), links: lw, ship });
  else if (ship) g.push = `${g.push || ''}${shipLine(ship)}`.trim();
  // The people of the team (26.12.2026): what each did today and the questions that wait for him.
  const ppl = deskLines(slot, await deskDay(secret).catch(() => []));
  if (ppl.length) { g.text += `\n${ppl.join('\n')}`; g.push = `${g.push || ''} ${ppl.join(' ')}`.trim(); }
  // «Рост Никаха» (26.12.2026): on Friday three lines, the goal, what worked, what is in the way (api/_nkgrow.js). Not twice: in the evening if the Friday morning is off.
  const nk = a.dow === 'Fri' && slot === (cfg.fri || mins(cfg.am) === null ? 'pm' : 'am') ? await nkWeek(secret) : [];
  if (nk.length) { g.text += `\n${nk.join('\n')}`; g.push = `${g.push || ''} ${nk[0]}`.trim(); }
  let pushed = 0;
  if (nk.length || g.total || g.urgent || ppl.length || ship || !cfg.empty || force) {
    pushed = await pushNow(secret, t, slot === 'am' ? ((cfg.one ?? 1) !== 0 ? 'Хадиджа · решение дня' : 'Хадиджа · утро') : 'Хадиджа · вечер', g.push, { night: false, url: (cfg.one ?? 1) !== 0 ? '/hq?one=1' : d.stuck ? '/hq?board=1' : '/app/?go=hq' });
  }
  if (cfg.tg) pushed += await telegram(`Хадиджа · ${slot === 'am' ? 'утро' : 'вечер'}\n${g.text}`);
  await rpc('lm_kh_digest_save', { p_secret: secret, p_id: d.id, p_text: g.text, p_data: { wait: d.wait, total: g.total, urgent: g.urgent, done: g.done, push: g.push }, p_pushed: pushed });
  return `digest ${slot} ${g.total}/${g.urgent}/${g.done} pushed ${pushed}`;
}

/** Minute cron from api/push-tick.js: the digests at the owner's times, «ещё раз» for unopened urgent pushes. */
export async function khadijaCron(secret) {
  const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  if (!t) return 'no secret';
  const cfg = khCfg(t.settings);
  if (cfg.on === false) return 'off';
  const a = amsterdam();
  const m = a.hh * 60 + a.mm;
  const out = [];
  for (const slot of ['am', 'pm']) {
    const at = mins(cfg[slot]);
    if (at === null || m < at || m >= at + 15) continue;
    if (slot === 'am' && cfg.fri && a.dow === 'Fri') continue;
    out.push(await khadijaDigest(secret, slot));
  }
  // «3 решения в день»: at 13:00 the next one (by what waits now), once.
  // (the counts of what waits are read only by the digest itself, so this push does not name the group: the screen does)
  if (cfg.one === 3 && m === 13 * 60) { await pushNow(secret, t, 'Хадиджа · решение', 'Следующее решение ждёт тебя в «Решить». Одна кнопка, ответы готовы.', { url: '/hq?one=1' }); out.push('noon'); }
  if (cfg.rules.repeat) {
    const list = await rpc('lm_kh_repeat', { p_secret: secret }).catch(() => []);
    for (const x of list || []) {
      await pushNow(secret, t, `Хадиджа · ещё раз · от ${AGENT_NAME[x.agent] || 'команды'}`, x.body, { night: x.kind === 'security', url: x.url || '/app/?go=hq' });
      out.push('repeat');
    }
  }
  return out.join('; ') || 'skip';
}

/**
 * Things that used to go to Telegram straight (09.12.2026, схема команды шаг 3): a request of an investor, a payment
 * to «Круг основателей», a supporter. Now through Хадиджа as urgent (her switches «Заявка инвестора», «Взнос
 * основателя»); the old Telegram message goes too while «Копия в Telegram» is on. tg(): the caller's own sender.
 * Returns { pushed, tg } (tg = whether the caller should send its Telegram copy).
 */
export async function khImportant(secret, { kind, agent, title, body, url, eur, tg }) {
  let cfg = khCfg(null);
  let pushed = 0;
  if (secret) {
    const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
    if (t) {
      cfg = khCfg(t.settings);
      pushed = await khRoute(secret, t, title, body, { kind, agent, url, eur }).catch(() => 0);
    }
  }
  const copy = !secret || pushed === 0 || cfg.rules.tg_copy !== false;
  if (copy && tg) await tg().catch(() => false);
  return { pushed, tg: copy };
}
