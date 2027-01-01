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
import { svcRpc, svcUse } from './_svc_owner.js';
import { asstMorning } from './_asst.js';
import { mentorMorning } from './_mentor_check.js';
import { circleMorning } from './_circle_watch.js';
import { appMorning } from './_app_watch.js';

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
  rules: { break: true, crowd: true, money_bad: true, money_big: true, spend: true, security: true, mail_vip: true, safety: true, answer: true, investor: true, founder: true, tg_copy: true, asst: true, apply: true, repeat: false },
};
export const khCfg = (S) => { const c = { ...KH_DEFAULT, ...((S && S.kh) || {}) }; c.rules = { ...KH_DEFAULT.rules, ...(((S && S.kh) || {}).rules || {}) }; return c; };

export const AGENT_NAME = { site: 'сайта', hakim: 'Хакима', khazin: 'Хазина', amin: 'Амина', khabar: 'Хабара', bashir: 'Башира', safir: 'Сафира', kutubi: 'Кутуби', muallim: 'Муаллима', rashid: 'Рашида', muhtasib: 'Мухтасиба', fb: 'Обращений', katiba: 'Марьям Катибы', asst: 'Юсуфа и Марьям', mentor: 'Наставника' };
export const AGENT_NOM = { site: 'сайт', hakim: 'Хаким', khazin: 'Хазин', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', rashid: 'Рашид', muhtasib: 'Мухтасиб', fb: 'Обращения', katiba: 'Марьям Катиба', asst: 'Юсуф и Марьям', mentor: 'Наставник' };
// answer (08.12): an assistant answered the owner's task (api/_task_run.js).
const URGENT = new Set(['break', 'security', 'crowd', 'money_bad', 'money_big', 'spend', 'mail_vip', 'safety', 'answer', 'investor', 'founder', 'asst', 'apply']);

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
  if (t.startsWith('наставник')) return 'mentor';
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
const WAIT_LABEL = { katiba: 'посты Катибы', khabar: 'новости Хабара', bashir: 'ответы Башира', amin: 'письма', fb: 'обращения', safir: 'ролики Сафира', blog: 'статьи', bcm: 'комментарии блога', claude: 'вопросы Claude', own: 'твои дела', kutubi: 'книги Кутуби', muallim: 'курсы Муаллима', muhtasib: 'решения Мухтасиба', rashid: 'задачи Рашида', khazin: 'недоплаты Хазина', hakim: 'сбои Хакима' };

/** How many questions that is on the screen «Нужно от тебя»: an article, a comment of the blog, a question of Claude
 *  and his own task each apart, the posts, letters and messages of one assistant together (as groupOf in src/components/NeedYou.tsx). */
export const askCount = (wait) => Object.entries(wait || {}).reduce((s, [k, n]) => s + (Number(n) > 0 ? (['blog', 'bcm', 'claude', 'own'].includes(k) ? Number(n) : 1) : 0), 0);
/** The text of a digest from what came since the last one and what waits now (no model: facts as they are). */
export function digestText(slot, d) {
  const items = d.items || [];
  const wait = d.wait || {};
  const waitList = Object.entries(wait).filter(([, n]) => Number(n) > 0);
  const total = askCount(wait);
  const urgent = items.filter((x) => URGENT.has(x.kind) && x.sent);
  // Urgent that could not go at once (night, no phone): told here, not lost (09.12.2026).
  const missed = items.filter((x) => URGENT.has(x.kind) && !x.sent);
  const quiet = items.filter((x) => !URGENT.has(x.kind) && x.kind !== 'fixed');
  const by = {};
  for (const x of quiet) (by[x.agent] ||= []).push(x);
  const morning = items.filter((x) => x.kind === 'morning').pop();
  const head = slot === 'am' ? 'Ас-саляму алейкум, Ильгиз.' : 'Итог дня, Ильгиз.';
  const lines = [];
  lines.push(`${head} ${urgent.length ? `Срочного было: ${urgent.length}.` : 'Срочного нет.'} ${total ? `Нужно от тебя: ${total} (${waitList.map(([k, n]) => `${WAIT_LABEL[k] || k} ${n}`).join(', ')}).` : 'От тебя ничего не нужно.'}`);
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
    ? `Ас-саляму алейкум, Ильгиз. ${total ? `Нужно от тебя: ${total}` : 'От тебя ничего не нужно'}, ${urgent.length ? `срочных было ${urgent.length}` : 'срочного нет'}.${done ? ` От команды ${done} ${plural(done, 'новость', 'новости', 'новостей')}.` : ''}`
    : `Итог дня. ${total ? `Нужно от тебя: ${total}` : 'От тебя ничего не нужно'}${urgent.length ? `, срочных было ${urgent.length}` : ''}.${done ? ` От команды ${done} ${plural(done, 'новость', 'новости', 'новостей')}.` : ''}`;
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
export const ONE_W = { khazin: 30, fb: 25, amin: 22, muhtasib: 20, safir: 18, hakim: 15, bashir: 15, khabar: 12, katiba: 12, muallim: 10, rashid: 8, kutubi: 6, blog: 14, bcm: 17, claude: 13, own: 7 };
// 26.12.2026 (макет /mnt/project-files/hq-clear утверждён): the push carries the question itself, in plain words.
const many = (n, one, few, lots) => `${n} ${plural(n, one, few, lots)}`;
const ONE_Q = {
  khazin: (n) => (n > 1 ? `что делать с недоплатами (${n})` : 'что делать с недоплатой'),
  fb: (n) => (n > 1 ? `что ответить людям (${many(n, 'обращение', 'обращения', 'обращений')})` : 'что ответить человеку из «Обращений»'),
  amin: (n) => (n > 1 ? `отправить ответы на ${many(n, 'письмо', 'письма', 'писем')}` : 'отправить ответ на письмо'),
  muhtasib: (n) => `что решить по ${n > 1 ? `${n} жалобам и анкетам` : 'жалобе или анкете'}`,
  safir: (n, w) => (w?.plan ? 'одобрить посты Сафира на неделю' : `опубликовать ${many(n, 'пост', 'поста', 'постов')} Сафира`),
  hakim: () => 'что делать с поломкой, её нашёл Хаким', bashir: (n) => `ответить людям в сети от твоего имени (${n})`,
  khabar: (n) => `опубликовать ${many(n, 'новость', 'новости', 'новостей')} Хабара`, katiba: (n) => `опубликовать ${many(n, 'пост', 'поста', 'постов')} Катибы в главном круге`,
  muallim: () => 'открыть новый курс Муаллима', rashid: (n) => `отправить команде ${many(n, 'задачу', 'задачи', 'задач')} от Рашида`, kutubi: (n) => `куда поставить ${many(n, 'книгу', 'книги', 'книг')}`,
  blog: (n, w) => (n > 1 ? `выпустить ${many(n, 'статью', 'статьи', 'статей')}` : `выпустить статью${w?.blogT ? ` «${w.blogT}»` : ''}`),
  bcm: (n) => (n > 1 ? `показать ${many(n, 'комментарий', 'комментария', 'комментариев')} под статьями` : 'показать комментарий под статьёй'),
  claude: (n) => (n > 1 ? `ответить Claude на ${many(n, 'вопрос', 'вопроса', 'вопросов')}` : 'ответить Claude на один вопрос'),
  own: (n) => (n > 1 ? `сделать ${many(n, 'дело', 'дела', 'дел')}, которые можешь только ты` : 'сделать дело, которое можешь только ты'),
};
const open = (x) => x.st === 'ok' || x.st === 'took';
/** What really waits for him: without the assistants on a pause, with the articles, the questions of Claude and his own
 *  tasks (the counts of lm_kh_take do not know these). blog = lm_blog_cron, safir = lm_safir_data, fb = lm_fb_admin,
 *  kt = lm_katiba_list. The count of «Обращения» in the base takes the one-tap mood answers and praise too (27.12.2026 the
 *  push asked to answer 7 people who had not written), and a post Катиба puts out herself is not a question. */
export function realWait(wait, tasks, S, { blog = null, bcm = 0, safir = null, fb = null, kt = null, now = Date.now() } = {}) {
  const w = {};
  for (const [k, n] of Object.entries(wait || {})) if (Number(n) > 0 && (k === 'hakim' || k === 'khazin' || !isPaused(S, k, now))) w[k] = Number(n);
  const set = (k, n) => { if (n) w[k] = n; else delete w[k]; };
  if (w.fb && Array.isArray(fb?.items)) set('fb', fb.items.filter((x) => x.status === 'new' && x.kind !== 'praise' && x.kind !== 'mood' && x.trig !== 'mail').length);
  if (w.katiba && Array.isArray(kt?.drafts)) {
    const c = kt.cfg || {}, a = amsterdam(new Date(now)), tom = amsterdam(new Date(now + 86400000)).day;
    const goes = (x) => c.auto && x.day === a.day && c.stop !== a.day && !(c.stop_ids || []).includes(x.id) && a.hh * 60 + a.mm <= 723;
    set('katiba', kt.drafts.filter((x) => x.status === 'draft' && x.day <= tom && !goes(x)).length);
  }
  const list = (tasks || []).filter((x) => open(x) && !(x.later && Date.parse(x.later) > now));
  const q = list.filter((x) => x.ask && !x.ask.ans && x.ask.kind !== 'due').length;
  const own = list.filter((x) => x.to === 'owner').length;
  if (q) w.claude = q;
  if (own) w.own = own;
  if (!isPaused(S, 'katiba', now)) {
    if (bcm > 0) w.bcm = bcm;
    const seen = new Set();
    const arts = [...(blog?.list || [])].sort((a, b) => Number(b.lang === 'ru') - Number(a.lang === 'ru')).filter((a) => { if (!(a.status === 'pending' || a.changed_after)) return false; const k = a.pair || `${a.lang}/${a.slug}`; if (seen.has(k) || seen.has(a.slug)) return false; seen.add(k); seen.add(a.slug); return true; });
    if (arts.length) { w.blog = arts.length; Object.defineProperty(w, 'blogT', { value: String(arts[0].title || '').slice(0, 70), enumerable: false }); }
  }
  if (w.safir && (safir?.items || []).some((x) => x.status === 'plan')) Object.defineProperty(w, 'plan', { value: true, enumerable: false });
  return w;
}
/** «Хадиджа решила сама» since `since`: the lines of the evening digest. */
export function selfDone(tasks, since) {
  const xs = (tasks || []).filter((x) => x.kd && Date.parse(x.kd.at) > since);
  const of = (k) => xs.filter((x) => x.kd.k === k);
  const drop = of('drop'), ext = of('ext');
  const parts = [ext.length && `дала ещё 2 дня: ${ext.length}`, of('once').length && `советы помощников друг другу: ${of('once').length}`, of('give').length && `отдала Хакиму проверить: ${of('give').length}`].filter(Boolean);
  return {
    n: xs.length, drop: drop.length,
    lines: [
      ...drop.map((x) => `Сняла, не сделано за два срока (${AGENT_NOM[x.to] || (x.to === 'blog' ? 'Авторы блога' : x.to)}): «${String(x.t || '').replace(/\s+/g, ' ').slice(0, 140)}». Вернуть: Штаб → «Хадиджа решила сама».`),
      ...(parts.length ? [`Решила сама: ${parts.join(', ')}.`] : []),
    ],
  };
}
/** Groups that wait (agent → count) by points: weight + 5 for each more (≤ 20). */
export function onePick(wait) {
  return Object.entries(wait || {}).filter(([, n]) => Number(n) > 0)
    .map(([k, n]) => ({ k, n: Number(n), pts: (ONE_W[k] ?? 5) + Math.min(20, 5 * (Number(n) - 1)) }))
    .sort((a, b) => b.pts - a.pts);
}
const oneQ = (g, wait) => (ONE_Q[g.k] ? ONE_Q[g.k](g.n, wait) : 'посмотреть, что ждёт тебя в Штабе');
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
  const more = g.length - 1;
  const ship = shipLine(checked?.ship || 0);
  if (slot === 'am') return `Ас-саляму алейкум, Ильгиз. ${g.length ? `Главный вопрос на сегодня: ${oneQ(g[0], wait)}?${more ? ` Есть ещё ${more}, не срочно.` : ''}` : 'От тебя ничего не нужно, команда работает сама.'}${ship}${urgent ? ` Срочного было: ${urgent}.` : ''}`;
  return [
    `Проверено ✓ сегодня: ${checked.n}${checked.line ? ` (${checked.line})` : ''}.${checked.links?.n ? ` Связи за неделю: дали ${checked.links.n}, вышло ${checked.links.out}.` : ''}`,
    urgent ? `Срочного было: ${urgent}.` : 'Срочного не было.',
    checked.drop ? `Сняла несделанное: ${checked.drop}, вернуть можно в Штабе.` : '',
    g.length ? `Главный вопрос на завтра: ${oneQ(g[0], wait)}?` : 'От тебя ничего не нужно.',
  ].filter(Boolean).join(' ') + ship;
}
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
  svcUse(secret);
  const [blog, safir, fb, kt, cm] = await Promise.all([
    rpc('lm_blog_cron', { p_secret: secret }), rpc('lm_safir_data', { p_secret: secret }), svcRpc('lm_fb_admin', { p_days: 180 }), svcRpc('lm_katiba_list', { p_days: 3 }),
    rpc('lm_blog_comment_news', { p_secret: secret, p_take: false }),
  ].map((p) => p.catch(() => null)));
  d.wait = realWait(d.wait, tasks, t.settings, { blog, bcm: Number(cm?.wait) || 0, safir, fb, kt });
  const self = selfDone(tasks, Date.now() - 86400000);
  d.stuck = stuckLine(tasks.filter((x) => x.st === 'ok' || x.st === 'took'));
  // «Польза за неделю» (08.12): on Monday morning, what each assistant did last week (api/_team_use.js).
  if (slot === 'am' && a.dow === 'Mon') d.use = (await teamUse(secret, a.day).catch(() => null))?.head || '';
  const g = digestText(slot, d);
  // «Одно решение в день»: the push carries one decision (morning) or 3 lines (evening); the full text stays in the room.
  // Шаг 6: the evening line carries the links of the week, «дали N, вышло M» (api/_link_use.js).
  const lw = Object.values(linkUse(tasks, 7)).reduce((s, u) => ({ n: s.n + u.n, out: s.out + u.out }), { n: 0, out: 0 });
  if (slot === 'pm' && self.lines.length) g.text += `\n${self.lines.join('\n')}`;
  if (slot === 'pm' && lw.n) g.text += `\nСвязи за неделю: дали ${lw.n} задач, вышло ${lw.out} настоящих вещей.`;
  const ship = shipReady(tasks);
  if (ship) g.text += `\n${shipLine(ship).trim()}`;
  if ((cfg.one ?? 1) !== 0) g.push = onePush(slot, d.wait, g.urgent, { ...checkedToday(tasks, a.day), links: lw, ship, drop: self.drop });
  else if (ship) g.push = `${g.push || ''}${shipLine(ship)}`.trim();
  // «Юсуф и Марьям» (28.12.2026, api/_asst.js): one line about yesterday in the first digest of the day; no push of its own.
  const first = slot === (mins(cfg.am) === null || (cfg.fri && a.dow === 'Fri') ? 'pm' : 'am');
  if (first) {
    // «Круг» (29.12.2026, api/_circle_watch.js): what Хаким's check of 06:30 found.
    // «Приложение» (29.12.2026, api/_app_watch.js): whether the sections and services open.
    const aw = await appMorning(secret).catch(() => []);
    if (aw.length) g.text += `\n${aw.join('\n')}`;
    const cw = await circleMorning(secret).catch(() => []);
    if (cw.length) g.text += `\n${cw.join('\n')}`;
    const asst = await asstMorning(secret, { monday: a.dow === 'Mon', tasks }).catch(() => []);
    if (asst.length) g.text += `\n${asst.join('\n')}`;
    // «Наставник» (30.12.2026, api/_mentor_check.js): how many used it, weak answers, what Хаким's check found.
    const mt = await mentorMorning(secret, { tasks }).catch(() => []);
    if (mt.length) g.text += `\n${mt.join('\n')}`;
  }
  // The people of the team (26.12.2026): what each did today and the questions that wait for him.
  const ppl = deskLines(slot, await deskDay(secret).catch(() => []));
  if (ppl.length) { g.text += `\n${ppl.join('\n')}`; g.push = `${g.push || ''} ${ppl.join(' ')}`.trim(); }
  // «Рост Никаха» (26.12.2026): on Friday three lines, the goal, what worked, what is in the way (api/_nkgrow.js). Not twice: in the evening if the Friday morning is off.
  const nk = a.dow === 'Fri' && slot === (cfg.fri || mins(cfg.am) === null ? 'pm' : 'am') ? await nkWeek(secret) : [];
  if (nk.length) { g.text += `\n${nk.join('\n')}`; g.push = `${g.push || ''} ${nk[0]}`.trim(); }
  let pushed = 0;
  if (nk.length || g.total || g.urgent || ppl.length || ship || !cfg.empty || force) {
    pushed = await pushNow(secret, t, slot === 'am' ? ((cfg.one ?? 1) !== 0 ? 'Хадиджа' : 'Хадиджа · утро') : 'Хадиджа · вечер', g.push, { night: false, url: (cfg.one ?? 1) !== 0 ? '/hq?one=1' : d.stuck ? '/hq?board=1' : '/app/?go=hq' });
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
  if (cfg.one === 3 && m === 13 * 60) { await pushNow(secret, t, 'Хадиджа', 'Следующий вопрос ждёт тебя в Штабе: одна кнопка, ответы готовы.', { url: '/hq?one=1' }); out.push('noon'); }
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
