// Tasks of Рашид reach the one they are for (07.12.2026, mockup /mnt/project-files/rashid/tasks approved by Ильгиз).
// The list lives in rashid_kv 'tasks' (supabase/rashid.sql, no new SQL): new = his draft → the owner's «Отправить» → ok
// («Ждёт») → took («Взял») → done. Not a Vercel function (the «_»); small on purpose, api/hit.js and api/_hakim.js use it.
//   hakim — in Хаким's room; the morning digest for Claude carries them (api/_hakim.js claudeDigest) and marks «Взял».
//   blog  — GET /api/hit?rashid=blog → the workflow blog-review puts them into blog/_review.json «tasks» for «SEO Geo».
//   khabar, bashir — «Принять» in their rooms or in «Решить» turns them into a rule (src/rashidAccept.ts).
//   owner — «Решить»: Сделал / Позже / Не нужно.
import { ARTICLE_RULE } from '../src/articleRule.js';
import { tasksWrite } from './_tasks_db.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** The list keeps every open task and the closed ones for 30 days (the board «Сделано», 08.12.2026), at most 200. */
export const tasksTrim = (list) => (list || []).filter((x) => (x.st !== 'done' && x.st !== 'no') || Date.now() - Date.parse(x.done || x.ans_at || x.at) < 30 * 86400000).slice(0, 200);

/** Sent tasks for one of the team; take = mark «Ждёт» ones as «Взял» with a note where they went. */
export async function rashidTasksFor(secret, to, { take = '', doneDays = 0 } = {}) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 });
  // 09.12.2026: the team board no longer depends on Рашид being hired (it only lives in his table).
  const list = view?.tasks?.list || [];
  const now = Date.now();
  const mine = list.filter((x) => x.to === to && (x.st === 'ok' || x.st === 'took' || (doneDays && x.st === 'done' && now - Date.parse(x.done || x.at) < doneDays * 86400000)));
  if (take && mine.some((x) => x.st === 'ok')) {
    const iso = new Date().toISOString();
    const next = list.map((x) => (x.to === to && x.st === 'ok' ? { ...x, st: 'took', took: iso, by: take } : x));
    await tasksWrite(list, next, { by: take, secret }).catch(() => null);
  }
  return mine;
}

/** GET /api/hit?rashid=blog: tasks for the authors of «SEO Geo» (public like blog/_review.json, no names of people). */
export async function rashidBlogTasks(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const list = await rashidTasksFor(process.env.PUSH_SECRET, 'blog', { take: 'авторы «SEO Geo» получили в blog/_review.json', doneDays: 14 });
    const tasks = list.map((x) => ({ id: x.id, from: 'Рашид (SEO и GEO)', task: x.t, why: x.why || '', status: x.st === 'done' ? 'done' : 'todo', sent: x.sent || x.at, result: x.res || '' }));
    return res.status(200).json({ tasks });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}

/** GET /api/hit?blog=review: the same list as blog/_review.json, but live (08.12.2026). GitHub runs the 20-minute
 *  workflow only 2–3 times a day, so the file on the branch blog-review can be hours behind Ильгиз's «Поправить».
 *  The authors read this first and the file only as a fallback. Public, like the file. */
export async function blogReviewLive(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const d = await rpc('lm_blog_review', {});
    const list = await rashidTasksFor(process.env.PUSH_SECRET, 'blog', { take: 'авторы «SEO Geo» получили в /api/hit?blog=review', doneDays: 14 }).catch(() => []);
    const tasks = list.map((x) => ({ id: x.id, from: 'Рашид (SEO и GEO)', task: x.t, why: x.why || '', status: x.st === 'done' ? 'done' : 'todo', sent: x.sent || x.at, result: x.res || '' }));
    const articles = d?.articles || [];
    // «Вопросы недели» and the owner's own words for them (17.12.2026, supabase/author-voice.sql); optional
    const voices = (await rpc('lm_bq_public', {}).catch(() => []) || []).map((v) => ({ id: v.id, question: v.q, question_en: v.q_en, tag: v.tag, article_ru: v.slug, article_en: v.slug_en, voice: v.voice, author_words_ru: v.ru, author_words_en: v.en }));
    return res.status(200).json({ updated: d?.updated || new Date().toISOString(), to_fix: articles.filter((a) => a.status === 'fix').length, articles, tasks, voices, rule: ARTICLE_RULE });
  } catch (e) {
    return res.status(502).json({ error: String(e?.message || e).slice(0, 120) });
  }
}

// ---------- tasks between the team (07.12.2026, Ильгиз «давай»: any assistant can give a task by his word; by
// themselves only in their own area: Рашид → Хаким technical SEO breakages, Хаким → Рашид pages fixed again; Хадиджа
// watches the stuck ones). The same list as Рашид's tasks.
export const TASK_TO = {
  hakim: 'Хаким (техника, код сайта)', rashid: 'Рашид (Google и ИИ-поиск)', blog: 'авторы «SEO Geo» (статьи блога)',
  khabar: 'Хабар (новости)', bashir: 'Башир (маркетинг, соцсети)', katiba: 'Марьям Катиба (главный круг, посты)',
  muhtasib: 'Мухтасиб (модерация)', amin: 'Амин (почта)', khazin: 'Хазин (казна)', safir: 'Сафир (Reels, Shorts, Telegram-канал)', kutubi: 'Кутуби (книги, библиотека)', muallim: 'Муаллим (свои видеокурсы)', owner: 'сам Ильгиз',
};
export const TASK_NAME = { hakim: 'Хаким', rashid: 'Рашид', blog: 'SEO Geo', khabar: 'Хабар', bashir: 'Башир', katiba: 'Катиба', muhtasib: 'Мухтасиб', amin: 'Амин', khazin: 'Хазин', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', owner: 'Ты' };

/** The words for a chat system prompt: a task for another assistant only when the owner asks for it. */
export const taskPrompt = (self) => `If (and only if) the owner asks you to give a task to another assistant («дай Рашиду задание…», «поручи Хакиму…», «передай Хабару…»), answer briefly that you prepared it, and put on its own line at the very end: «ЗАДАЧА: <who> | <the task in one or two clear sentences, in Russian, with the page or detail he named>». <who> is one of: ${Object.entries(TASK_TO).filter(([k]) => k !== self).map(([k, v]) => `${k} = ${v}`).join('; ')}. He confirms it with a button; never claim it is already sent.`;

/** Take the «ЗАДАЧА:» line off an answer. */
export function taskOf(text) {
  const s = String(text || '');
  const m = s.match(/(^|\n)[«"*\s]*ЗАДАЧА:\s*([a-z]+)\s*\|\s*([^\n]+)/);
  if (!m || !TASK_TO[m[2]]) return { text: s, task: null };
  const t = m[3].replace(/[»"*\s]+$/, '').trim().slice(0, 1500);
  return { text: (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim(), task: t ? { to: m[2], t } : null };
}

/** An assistant gives a task by itself (own area only). Sent at once («Ждёт»); the same open task is not added twice. */
export async function teamTaskAdd(secret, x) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 });
  const list = view?.tasks?.list || [];
  const key = x.url || x.t;
  if (list.some((y) => y.to === x.to && (y.st === 'ok' || y.st === 'took' || y.st === 'new') && (y.url || y.t) === key)) return false;
  const iso = new Date().toISOString();
  const t = { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, to: x.to, t: String(x.t).slice(0, 1500), why: String(x.why || '').slice(0, 800), st: 'ok', at: iso, sent: iso, from: x.from, url: x.url || undefined, link: x.link || undefined, ...(x.extra || {}) };
  await tasksWrite(list, tasksTrim([JSON.parse(JSON.stringify(t)), ...list]), { by: String(x.from || 'команда'), secret });
  return true;
}

/** All open tasks (for Хадиджа). */
/** The whole list (open and closed of 30 days), for Хадиджа's evening «проверено ✓ сегодня» (20.12.2026). */
export async function teamTasksAll(secret) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  return view?.tasks?.list || [];
}
export async function teamTasksOpen(secret) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  return (view?.tasks?.list || []).filter((x) => x.st === 'ok' || x.st === 'took');
}
/** Save the change after work on the list read as `before` (20.12: only the changes go, api/_tasks_db.js). */
export async function teamTasksSave(secret, before, list, by = 'server') {
  await tasksWrite(before, list, { by, secret });
}

/** Хадиджа's line about stuck tasks: sent (or taken) more than 3 days ago and not done. '' when none. */
export function stuckLine(list, now = Date.now()) {
  const days = (x) => Math.floor((now - Date.parse(x.sent || x.at || 0)) / 86400000);
  // «Готово = проверено» (20.12): a task with a date is late when the date passed; the old ones without a date after 3 days.
  const stuck = (list || []).filter((x) => (x.st === 'ok' || x.st === 'took') && x.to !== 'owner' && (x.due ? Date.parse(x.due) < now : days(x) >= 3)).sort((a, b) => days(b) - days(a));
  if (!stuck.length) return '';
  const by = {};
  for (const x of stuck) by[x.to] = (by[x.to] || 0) + 1;
  const old = stuck[0];
  const t = String(old.t || '').replace(/\s+/g, ' ');
  return `Задачи просрочены: ${Object.entries(by).map(([k, n]) => `${TASK_NAME[k] || k} ${n}`).join(', ')}. Дольше всех: «${t.length > 90 ? `${t.slice(0, 90)}…` : t}» (${TASK_NAME[old.to] || old.to}, ${days(old)} дн., ${old.st === 'took' ? 'взял, не сделал' : 'ещё не взял'}). Все на доске: Штаб → Команда → «Доска задач».`;
}

/**
 * What each assistant can really do (08.12.2026, разбор команды: Хабар accepted «каждую новость сначала Рашиду» and
 * answered «буду помечать», but nothing in his code sends anything to Рашид). An assistant promises only from this
 * list; anything else is «нужно встроить» and goes to Claude («КОД: да»). Keep it in step with the code.
 */
export const CAN = {
  khadija: 'gather what the team brings into two digests a day (08:00 and 20:00 Amsterdam) and push urgent things at once; show tasks stuck more than 3 days. You approve, publish and change nothing.',
  hakim: 'check every page and outside service every 15 minutes (site, sign-in, base, mail, maps, payments, deployments, SQL files run or not, errors of people); write the morning summary at 07:00 and a report for Claude\'s morning review; give Рашид a task when a page works again; mute or soften an alarm by an accepted rule. You change no code, base or settings.',
  katiba: 'draft 2–3 posts a day for the main circle at 07:30 (the owner publishes them, or they go out at 12:00 only if auto-publishing is on); bring blog articles of «SEO Geo» for his «Утвердить», each with the check by the one rule for all articles (answer in the first two sentences, «Мнение автора», sources, date of update), and put this rule into the tasks for the authors. You write no articles and change no pages.',
  amin: 'read admin@ and hello@ every 15 minutes, sort letters (spam to a folder, service letters, people, investors, partners, press), write draft replies, pass people\'s questions to «Обращения», send a reply only after the owner\'s «Отправить».',
  khazin: 'watch payments (crypto through NOWPayments; Stripe is not set yet): stuck and underpaid ones to «Решить», the letter «Pro заканчивается через 3 дня», money by month, spending on services, export for the accountant. You never move money.',
  khabar: 'read the news feeds every few hours, write news drafts in his own words with two sources and «Что это значит для тебя», «Умма за день» at 18:30; the owner publishes them. Accepted rules change how you write and pick news. You cannot send a draft to another assistant or wait for anyone\'s check before it reaches the owner.',
  bashir: 'at the chosen hours find questions of people (Reddit, X, YouTube, Telegram, blogs) through Treg where Living Muslim helps, and draft a short reply in the owner\'s voice; the owner posts it himself. You never post or write to people.',
  rashid: 'every day read Search Console, Bing and Yandex numbers; every Monday places in Google and the weekly report; every week ask AI search engines 30 questions; check blog articles before they go out by the one rule for all articles (answer in the first two sentences, «Мнение автора», sources, date of update); send pages to re-crawl (IndexNow, Yandex); give tasks to Хаким, the authors of «SEO Geo» and the others; close your page tasks yourself when Google sees the page.',
  muhtasib: 'check new posts, chats, nikah profiles, guides and teachers, halal signs and complaints; hide clearly bad content yourself at once; propose warn / mute / ban, which only the owner decides.',
  safir: 'make the weekly plan of the social accounts (Instagram Reels, YouTube Shorts, the Telegram channel) for the owner\'s «Утвердить план», write the texts, make pictures and short videos within the week\'s video budget, and post them by the trust level (by default after the owner\'s «Опубликовать»). You never post without his rule or button.',
  kutubi: 'find books in open libraries (IslamHouse, Wikisource, Internet Archive, Open Library, Gutenberg) and in the owner\'s Telegram through the bot, check the rights, put a book on the shelf «Только мне» or, if free, offer it for «Для всех» (the owner decides), and give Катиба a book for a post when he wants. Never pirate channels.',
  muallim: 'make our own short video courses when the owner orders a topic in his room (or from his three ideas of the week): read the sources he chose (books of «Обучение» and Кутуби, subtitles of expert YouTube videos), write the plan and lessons, voice, pictures, one live scene per lesson, assemble the video and keep the course hidden until the owner presses «Опубликовать». He cannot publish by himself, cannot start a course without the owner\'s order, cannot change prices or payments.',
  fb: 'collect what people pass through Юсуф and Марьям (bugs, questions, ideas, thanks), group the same problem, show who got stuck.',
};

/** The honesty rule (08.12.2026): promise only what you can do. */
export const canLine = (agent) => (CAN[agent] ? `WHAT YOU REALLY CAN DO (nothing else): ${CAN[agent]}
Never promise an action that is not in this list («буду пересылать», «отправлю Рашиду», «прослежу», «опубликую»). If his request needs it, say honestly in one sentence «этого я пока не умею, это нужно встроить» and that you pass it to Claude.` : '');

/** What every assistant is told when a task comes to it (in the language of its prompts). */
// api/_task_run.js (08.12.2026): the one a task is for answers it by itself.
export const taskRules = (accept = false, agent = '') => `THIS MESSAGE IS A TASK the owner put on your list, not a chat line. Do it now with what you have: your own data and <live_checks> (the server checked them a moment ago, they are facts).
${canLine(agent)}
- If it is a question or «проверь и ответь»: check and answer him yourself, in your own voice. First line: the answer in one sentence (да / нет / частично, with the key fact). Then 2–5 short «- » lines: what exactly you checked and what you saw (numbers, dates, names of keys or files). Then, if needed, one line on what he should do and where.
${agent === 'hakim' ? `- You are the technical director: every code task of the team reaches Claude only through you (09.12.2026). If it can only be done by changing code, the database or the settings of the site: say in one or two sentences what exactly must be done and that you passed it to Claude for the nearest review (07:37 or 18:07 Amsterdam, twice a day), who will send him a test link. Then put on the very last line exactly «КОД: да».
- If the same work is already on the list (<open_tasks> below, same page or the same fix): say so in one sentence and put on the very last line exactly «ДУБЛЬ: <that id>». No Claude.
- If it needs no code (a key in Vercel, a button, a check that is fine now): answer and close it yourself, no «КОД».` : `- If it can only be done by changing code, the database or the settings of the site: you do not change them. Say in one or two sentences what you found and that you passed it to Хаким, the technical director (he decides whether Claude takes it). Then put on the very last line exactly «КОД: да».`}
- If he must press or set something himself (a key in Vercel, a button in «Штаб»), say exactly where.
- «Хозяева каналов» (14.12): if a part of it belongs to another assistant (Хаким: tech of the site; Рашид: Google, Bing, Yandex, search; Сафир: YouTube, Instagram, Facebook, Telegram channel; Башир: Product Hunt and launch sites, discussions; Хазин: payments and money; Амин: mail; Хабар: news; Катиба: the main circle; Мухтасиб: moderation; Кутуби: books; Муаллим: courses), add a separate line «СОСЕДУ: <имя> — <what exactly they should do or know>» (at most 2 such lines, only real work, before any last-line marker). It becomes their task.
- Never say you checked something that is not in your data or in <live_checks>. If you cannot see it, say what you do not see.
${accept ? '- If it is a lasting instruction for how you work (always / never / from now on) and you CAN do it with the list above: say in one sentence how you will do it, that it starts once he presses «Принять» in your room, and put on the very last line exactly «ПРИНЯТЬ: да». If it needs something not in the list (for example sending your drafts to another assistant first): no «ПРИНЯТЬ», say it must be built and put «КОД: да».\n' : ''}- No «ЗАДАЧА:» line, no «ПРАВИЛО:» line, no «подготовлю отчёт» offer. About 120 words.`;
export const TASK_RULES = taskRules(false, 'hakim');

/**
 * What Claude takes in the morning review (09.12.2026, схема команды: only Хаким passes work to Claude):
 * tasks Хаким marked «КОД: да» (code: true), and Хаким's own tasks he has not answered for 12 hours (answers off
 * or a failure) — those are marked «Взял» here. Legacy code tasks of other assistants (before 09.12) are kept too.
 */
export async function claudeTasks(secret, now = Date.now()) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 });
  const list = view?.tasks?.list || [];
  const stale = (x) => x.to === 'hakim' && x.st === 'ok' && !x.ans && now - Date.parse(x.sent || x.at || 0) > 12 * 3600000;
  const out = list.filter((x) => (x.st === 'ok' || x.st === 'took') && (x.code || stale(x)));
  if (list.some(stale)) {
    const iso = new Date(now).toISOString();
    const next = list.map((x) => (stale(x) ? { ...x, st: 'took', took: iso, code: true, by: 'Claude получил в разборе (Хаким не ответил за 12 ч)' } : x));
    await tasksWrite(list, next, { by: 'Claude', secret }).catch(() => null);
  }
  return out;
}
