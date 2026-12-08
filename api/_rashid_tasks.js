// Tasks of Рашид reach the one they are for (07.12.2026, mockup /mnt/project-files/rashid/tasks approved by Ильгиз).
// The list lives in rashid_kv 'tasks' (supabase/rashid.sql, no new SQL): new = his draft → the owner's «Отправить» → ok
// («Ждёт») → took («Взял») → done. Not a Vercel function (the «_»); small on purpose, api/hit.js and api/_hakim.js use it.
//   hakim — in Хаким's room; the morning digest for Claude carries them (api/_hakim.js claudeDigest) and marks «Взял».
//   blog  — GET /api/hit?rashid=blog → the workflow blog-review puts them into blog/_review.json «tasks» for «SEO Geo».
//   khabar, bashir — «Принять» in their rooms or in «Решить» turns them into a rule (src/rashidAccept.ts).
//   owner — «Решить»: Сделал / Позже / Не нужно.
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
  if (!view?.cfg?.hired) return [];
  const list = view?.tasks?.list || [];
  const now = Date.now();
  const mine = list.filter((x) => x.to === to && (x.st === 'ok' || x.st === 'took' || (doneDays && x.st === 'done' && now - Date.parse(x.done || x.at) < doneDays * 86400000)));
  if (take && mine.some((x) => x.st === 'ok')) {
    const iso = new Date().toISOString();
    const next = list.map((x) => (x.to === to && x.st === 'ok' ? { ...x, st: 'took', took: iso, by: take } : x));
    await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list: next } }], p_st: {} }).catch(() => null);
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
    return res.status(200).json({ updated: d?.updated || new Date().toISOString(), to_fix: articles.filter((a) => a.status === 'fix').length, articles, tasks });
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
  muhtasib: 'Мухтасиб (модерация)', amin: 'Амин (почта)', khazin: 'Хазин (казна)', owner: 'сам Ильгиз',
};
export const TASK_NAME = { hakim: 'Хаким', rashid: 'Рашид', blog: 'SEO Geo', khabar: 'Хабар', bashir: 'Башир', katiba: 'Катиба', muhtasib: 'Мухтасиб', amin: 'Амин', khazin: 'Хазин', owner: 'Ты' };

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
  const t = { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, to: x.to, t: String(x.t).slice(0, 1500), why: String(x.why || '').slice(0, 800), st: 'ok', at: iso, sent: iso, from: x.from, url: x.url || undefined };
  await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list: tasksTrim([t, ...list]) } }], p_st: {} });
  return true;
}

/** All open tasks (for Хадиджа). */
export async function teamTasksOpen(secret) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  return (view?.tasks?.list || []).filter((x) => x.st === 'ok' || x.st === 'took');
}
/** Save the whole list after a change (Рашид closing his own tasks). */
export async function teamTasksSave(secret, list) {
  await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list } }], p_st: {} });
}

/** Хадиджа's line about stuck tasks: sent (or taken) more than 3 days ago and not done. '' when none. */
export function stuckLine(list, now = Date.now()) {
  const days = (x) => Math.floor((now - Date.parse(x.sent || x.at || 0)) / 86400000);
  const stuck = (list || []).filter((x) => (x.st === 'ok' || x.st === 'took') && days(x) >= 3).sort((a, b) => days(b) - days(a));
  if (!stuck.length) return '';
  const by = {};
  for (const x of stuck) by[x.to] = (by[x.to] || 0) + 1;
  const old = stuck[0];
  const t = String(old.t || '').replace(/\s+/g, ' ');
  return `Задачи зависли (больше 3 дней): ${Object.entries(by).map(([k, n]) => `${TASK_NAME[k] || k} ${n}`).join(', ')}. Дольше всех: «${t.length > 90 ? `${t.slice(0, 90)}…` : t}» (${TASK_NAME[old.to] || old.to}, ${days(old)} дн., ${old.st === 'took' ? 'взял, не сделал' : 'ещё не взял'}). Все на доске: Штаб → Команда → «Доска задач».`;
}

/** What every assistant is told when a task comes to it (in the language of its prompts). */
// api/_task_run.js (08.12.2026): the one a task is for answers it by itself.
export const taskRules = (accept = false) => `THIS MESSAGE IS A TASK the owner put on your list, not a chat line. Do it now with what you have: your own data and <live_checks> (the server checked them a moment ago, they are facts).
- If it is a question or «проверь и ответь»: check and answer him yourself, in your own voice. First line: the answer in one sentence (да / нет / частично, with the key fact). Then 2–5 short «- » lines: what exactly you checked and what you saw (numbers, dates, names of keys or files). Then, if needed, one line on what he should do and where.
- If it can only be done by changing code, the database or the settings of the site: you do not change them. Say in one or two sentences what you found and that you passed it to Claude for the morning review (07:37 Amsterdam), who will send him a test link. Then put on the very last line exactly «КОД: да».
- If he must press or set something himself (a key in Vercel, a button in «Штаб»), say exactly where.
- Never say you checked something that is not in your data or in <live_checks>. If you cannot see it, say what you do not see.
${accept ? '- If it is a lasting instruction for how you work (always / never / from now on): say in one sentence how you will do it, that it starts once he presses «Принять» in your room, and put on the very last line exactly «ПРИНЯТЬ: да».\n' : ''}- No «ЗАДАЧА:» line, no «ПРАВИЛО:» line, no «подготовлю отчёт» offer. About 120 words.`;
export const TASK_RULES = taskRules(false);
