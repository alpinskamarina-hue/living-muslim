// «Готово = проверено» (20.12.2026, шаг 3 плана «Почему буксуют помощники Штаба», макет /mnt/project-files/team-done
// утверждён Ильгизом «Утверждаю»). Until now a task closed as soon as its assistant answered, even «Частично…» or
// «Нет, этого я не умею», and a taken task hung without a date (a reminder only after 7 days).
// Now, on the same list (rashid_kv 'tasks', no new SQL):
//   due   — every open task has a date, by its kind (DUE); the owner can move it on the card.
//   proof — «готово» is set by a check, not by the assistant: { st: 'wait' | 'ok' | 'fail' | 'part', note, at, n }.
//           page → the page opens and is in sitemap.xml; post → the item of Сафир has a link in every network of it;
//           code → the pull request reached «На сайте ✓» (api/_task_pr.js); mail → the draft is at Амин's;
//           answer → there is an answer and it is not «частично» / «не умею».
//           Not confirmed → back to its owner with the reason (linksAnswer runs it again).
//   «Частично» → the done part is closed, the rest becomes a new task with its own owner (a short Haiku call).
//   lad   — the deadline ladder: on the date the owner tries again; +1 day Хадиджа asks what is in the way (he can call a
//           neighbour by «СОСЕДУ:»); +2 days Хадиджа decides herself (26.12.2026, макет /mnt/project-files/hq-clear
//           утверждён): once «ещё 2 дня», the second time the task is taken off and named in the evening digest.
//   kd    — what Хадиджа decided on the task, for «Хадиджа решила сама» with «Отменить» (src/khSelf.ts).
// Every 5 minutes from api/_links.js (mm % 5 === 4). Not a Vercel function (the «_»).
import { tasksWrite } from './_tasks_db.js';
import { notify } from './_hakim.js';
import { svcRpc, svcUse } from './_svc_owner.js';
import { pausedEntry, pauseSettings } from './_pause.js';
import { LINKS, linksIdle, linksReset } from './_link_task.js';
import { IDLE_N, linksToPause } from './_link_use.js';
import { PLAIN_RULE, plainPass } from './_plain.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 160)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const H = 3600000;
const DAY = 24 * H;
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const open = (x) => x.st === 'ok' || x.st === 'took';

// «Хвосты» без конца (21.12, разбор Хакима): «частично» → остаток → снова «частично» → остаток… и «СОСЕДУ:» на каждый
// ответ дали за сутки одну цепочку в 44 задачи (Башир ↔ Рашид ↔ Хаким ↔ Сафир спрашивали друг у друга один и тот же
// список, которого ни у кого нет). Правило: продолжение (остаток или подсказка) рождает только первая задача, у
// продолжения своих продолжений нет; у одного помощника в одной цепочке открыта не больше одной задачи; себе остаток
// не ставится. Что не передано, видно в proof.note карточки.
const byId = (list) => new Map(list.map((y) => [y.id, y]));
/** The first task of the chain of `id` (through parent) and how many steps from it. */
export function chainOf(list, id, map = byId(list)) {
  let x = map.get(id); let root = id; let depth = 0; const seen = new Set();
  while (x && !seen.has(x.id)) { seen.add(x.id); root = x.id; depth++; x = x.parent ? map.get(x.parent) : null; }
  return { root, depth };
}
const isFollow = (x) => /:(rest|note)$/.test(String(x?.from || ''));
/** An open task of `to` in the same chain as x (not x itself), or null. */
export function openInChain(list, x, to) {
  const map = byId(list);
  const { root } = chainOf(list, x.id, map);
  return list.find((y) => y.id !== x.id && open(y) && y.to === to && chainOf(list, y.id, map).root === root) || null;
}
/** May the answer to x give a follow-up task (rest / note) to `to`? → '' yes, or the reason why not. */
export function followBlock(list, x, to) {
  if (isFollow(x)) return 'это уже продолжение, дальше не передаю';
  if (!to || to === x.to) return 'остаток у того же помощника';
  if (openInChain(list, x, to)) return 'у него уже есть задача из этой цепочки';
  return '';
}

/** Days for each kind of task (same in src/teamTasks.ts TK_DUE). */
export const DUE = { page: 2, post: 1, news: 1, mail: 1, code: 3, links: 2, answer: 1 };
export const KIND_RU = { page: 'страница открывается и есть в sitemap', post: 'у поста есть ссылка в каждой его сети', news: 'новость вышла', mail: 'черновик письма лежит у Амина', code: 'PR дошёл до «На сайте ✓»', links: 'ссылка стоит на странице', answer: 'ответ есть и он не «частично»' };

export function taskKind(x) {
  if (x.code || x.pr || (x.to === 'hakim' && /нужен код/i.test(x.t || ''))) return 'code';
  if (x.mail) return 'mail';
  if (x.to === 'safir' && (x.item || /\b(пост|ролик|видео|reel)/i.test(x.t || ''))) return 'post';
  if (x.to === 'khabar') return 'news';
  if (x.to === 'blog' || (x.to === 'rashid' && x.url)) return 'page';
  if ((x.to === 'rashid' || x.to === 'hakim') && /ссылк/i.test(x.t || '')) return 'links';
  return 'answer';
}

/** The date of a task: from when it was sent + the days of its kind, never in the past when it is first given
 *  (the old tasks get a fresh day instead of all being late at once). */
export function dueFor(x, now = Date.now()) {
  const base = Date.parse(x.sent || x.at || 0) || now;
  return new Date(Math.max(base + DUE[taskKind(x)] * DAY, now + DAY)).toISOString();
}

/** «Частично: …», «Нет, этого я не умею…», «Пока не могу…» — the first line of an answer that is not «done». */
export const partialAns = (s) => /^[\s*«"]*(частично|нет[,.:]|пока нет\b|пока не (могу|умею|видно)|не могу\b|не умею\b|этого я (пока )?не умею|сам не могу)/i.test(String(s || '').split('\n').find((l) => l.trim()) || '');

/** A page of the site named by the task: its url or a /blog/…, /en/blog/… path in the text. */
export function pathOf(x) {
  if (x.url) { try { const u = new URL(x.url, SITE); if (/living-muslim\.app$/.test(u.hostname)) return u.pathname; } catch { /* not a url */ } }
  const m = `${x.t || ''} ${x.res || ''}`.match(/(?:https?:\/\/(?:www\.)?living-muslim\.app)?(\/(?:en\/)?blog\/[a-z0-9][a-z0-9-]*\/?)/i);
  return m ? m[1] : '';
}

/** 23.12.2026 («почему у Рашида 31 решение»): technical work never goes to Ильгиз. Vercel, Search Console, keys, checks of
 *  places are for Хаким (what he cannot do goes to Claude in the next review). His own: passwords, payments, a decision. */
export const techWork = (t) => /vercel|search console|sitemap|treg|dataforseo|environment|user-agent|noindex|индексир|индексаци|(^|[^а-яё])лог(и|ах|ов)([^а-яё]|$)|в каком разделе|проверку по|\bapi\b/i.test(String(t || ''))
  && !/парол|двухфактор|двойную защит|код подтвержд|запрашивал|оплат|платить/i.test(String(t || ''));

/** 26.12.2026: «проверь, что книга стоит на полке» is not Ильгиз's work either: Хаким looks. Not where only he can sign in. */
export const checkWork = (t) => /^\s*(проверь|проверить|посмотри|посмотреть|убедись|убедиться|сверь|сверить)(?![а-яё])/i.test(String(t || ''))
  && !/парол|двухфактор|код подтвержд|оплат|платить|купи|войди|войти|вход |аккаунт|кабинет|instagram|facebook|threads|youtube|telegram|brevo|банк|play console|app store|реши/i.test(String(t || ''));
/** A task Ильгиз gave himself or said «давай» to: Хадиджа never takes it off, only moves the date. */
export const hisTask = (x) => /^(chat:|board$|mine$|fb:idea$|rashid:questions$)/.test(String(x.from || '')) || !!(x.ask?.ans && x.ask.kind !== 'due');
/** Advice of one assistant to another becomes a rule for ever only by Ильгиз; without him it is taken into account once. */
const ACCEPT = new Set(['khabar', 'bashir', 'muhtasib']);
export const hint = (x) => ACCEPT.has(x.to) && !hisTask(x);

/** «Новая статья под вопрос» carries only the question id (q-…), not an address. → the pages of the article
 *  (author-voice.sql links them), [] when the article is not written yet. */
export function articlePages(x, qs) {
  const id = x.to === 'blog' ? (String(x.t || '').match(/\bq-[a-z0-9-]{3,40}/i) || [])[0] : '';
  const q = id ? (qs || []).find((y) => y.id === id.toLowerCase()) : null;
  return q ? [q.slug && `/blog/${q.slug}`, q.slug_en && `/en/blog/${q.slug_en}`].filter(Boolean) : [];
}
/** The tasks of the blog authors, before the ladder: the article is out → «Проверено ✓»; written and waits for its day →
 *  the date moves on, and Хадиджа's «срок прошёл» card goes away. */
export async function articlesPass(list, qs, ctx, now = Date.now()) {
  const iso = new Date(now).toISOString();
  const out = [];
  for (const x of list) {
    const due = x.ask && !x.ask.ans && x.ask.kind === LADDER_ASK;
    const pages = open(x) && (!x.ask || x.ask.ans || due) && !(x.later && Date.parse(x.later) > now) ? articlePages(x, qs) : [];
    if (!pages.length || (x.art_at && now - Date.parse(x.art_at) < 2 * H)) { out.push(x); continue; }
    const rs = [];
    for (const p of pages) rs.push(await checkOne({ to: 'blog', t: '', url: p }, ctx).catch(() => ({ ok: false })));
    if (rs.every((r) => r?.ok)) {
      const note = `${pages.join(' и ')}: на сайте, есть в sitemap`;
      out.push({ ...x, st: 'done', done: iso, by: 'проверено сайтом', res: note, ask: due ? null : x.ask, redo: null, proof: { st: 'ok', note, at: iso } });
    } else out.push({ ...x, art_at: iso, due: new Date(Math.max(Date.parse(x.due || 0) || 0, now + DAY)).toISOString(), ...(due ? { ask: null } : {}), ...(x.lad ? { lad: 0 } : {}) });
  }
  return out;
}

/** «Усилить статью» (27.12.2026): the page was open before too, so «it opens» proves nothing. The task is done when the
 *  files of the article changed since it was given (sha of blog_articles). x.up = [{ p, sha }]: from «Вопросы недели», or
 *  noted here the first time the task is seen. */
export const isUp = (x) => x.to === 'blog' && (!!x.up || (!!pathOf(x) && /^\s*(усил|дополн|обнов|допис|добав|поправ|исправ|улучш)/i.test(x.t || '')));
const shaOf = (arts, p) => (arts || []).find((a) => `${a.lang === 'en' ? '/en' : ''}/blog/${a.slug}` === p.replace(/\/$/, ''))?.sha || '';
/** → { up } to note the version first | { wait } not changed yet | null all changed: check the pages. */
export function upState(x, arts) {
  if (!x.up) { const p = pathOf(x).replace(/\/$/, ''); return { up: [{ p, sha: shaOf(arts, p) }] }; }
  const left = x.up.filter((u) => { const s = shaOf(arts, u.p); return !s || s === u.sha; });
  return left.length ? { wait: `ещё не изменилась: ${left.map((u) => u.p).join(' и ')}` } : null;
}

/** Check one task. → { ok: true, note } | { ok: false, why } | null (nothing to check yet). */
export async function checkOne(x, ctx) {
  const k = taskKind(x);
  if (k === 'page') {
    const p = pathOf(x);
    if (!p) return null;
    const r = await fetch(`${SITE}${p}`, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (!r || r.status !== 200) return { ok: false, why: `страница ${p} не открывается (${r ? r.status : 'нет ответа'})` };
    if (ctx.sitemap === undefined) ctx.sitemap = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(10000) }).then((y) => (y.ok ? y.text() : '')).catch(() => '');
    const inMap = ctx.sitemap.includes(`${SITE}${p.replace(/\/$/, '')}`);
    return inMap ? { ok: true, note: `${p} открывается, есть в sitemap` } : { ok: false, why: `${p} открывается, но её нет в sitemap.xml` };
  }
  if (k === 'post') {
    if (!x.item) return null;
    if (ctx.safir === undefined) ctx.safir = (await rpc('lm_safir_data', { p_secret: ctx.secret }).catch(() => null))?.items || [];
    const d = ctx.safir.find((y) => Number(y.id) === Number(x.item));
    if (!d) return { ok: false, why: `поста №${x.item} нет в плане Сафира` };
    if (d.status === 'skip') return { ok: false, why: `пост №${x.item} снят` };
    if (d.status !== 'out') return null;
    const NET = { tg: 'Telegram', fb: 'Facebook', th: 'Threads', ig: 'Instagram', yt: 'YouTube' };
    const plats = (d.plats || []).filter((p) => NET[p]);
    const miss = plats.filter((p) => !(d.pub?.[p]?.id || d.pub?.[p]?.url));
    if (miss.length) return { ok: false, why: `пост №${x.item} есть не везде: нет ${miss.map((p) => NET[p]).join(', ')}` };
    return { ok: true, note: `пост №${x.item} вышел: ${plats.map((p) => NET[p]).join(', ')}` };
  }
  return null;
}

/** «Частично» → { done, rest, who } by a short Haiku call; who = an assistant id, 'hakim' for «нужно встроить», 'owner'. */
const WHO = ['hakim', 'rashid', 'katiba', 'khazin', 'amin', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim', 'owner'];
export async function splitPartial(client, x) {
  const r = await client.messages.create({
    model: 'claude-haiku-5-5', max_tokens: 400,
    system: 'Ты разбираешь ответ помощника команды Living Muslim на задачу. Ответ «частично» или «не умею». Раздели: что уже сделано (коротко, одной строкой) и что осталось сделать (одной задачей, повелительно, по-русски). who: кто сделает остаток. hakim — если нужно встроить новую возможность в код («не умею», «нужно встроить»); owner — ТОЛЬКО если это может один Ильгиз: его пароль или код, оплата, правка руками в Instagram или YouTube Studio, его решение. Техника никогда не owner: Vercel, Search Console, логи, ключи, индексация, проверка мест, где что лежит в приложении — это hakim. Если Ильгизу делать ничего не обязательно («если это был ты, ничего не нужно»), rest пустой; иначе id помощника. Если ничего не осталось, rest пустой. ' + PLAIN_RULE,
    messages: [{ role: 'user', content: `Задача (${x.to}): ${clip(x.t, 800)}\n\nОтвет: ${clip(x.ans || x.res, 2500)}` }],
    tools: [{ name: 'split', description: 'Сделанное и остаток', input_schema: { type: 'object', additionalProperties: false, required: ['done', 'rest', 'who'], properties: { done: { type: 'string' }, rest: { type: 'string' }, who: { type: 'string', enum: WHO } } } }],
    tool_choice: { type: 'tool', name: 'split' },
  });
  const u = (r.content || []).find((c) => c.type === 'tool_use')?.input;
  const who = u && WHO.includes(u.who) && !(u.who === 'owner' && (techWork(u.rest) || checkWork(u.rest))) ? u.who : 'hakim';
  return u ? { done: clip(u.done, 200), rest: clip(u.rest, 600), who } : null;
}

const NAME = { hakim: 'Хаким', rashid: 'Рашид', katiba: 'Катиба', khazin: 'Хазин', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', muhtasib: 'Мухтасиб', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', blog: 'Авторы блога', owner: 'ты' };
export const LADDER_ASK = 'due';
const EXT = 2 * DAY;

/** Pure: one pass over the list (no network). S = hakim_settings.s (the pauses). Returns { list, self: [tasks Хадиджа
 *  decided on now], checks: [tasks to check], split: [done tasks to split] }. Kept apart for the test. */
export function ladderPass(list, now = Date.now(), S = {}) {
  const iso = new Date(now).toISOString();
  const self = []; const checks = []; const split = [];
  const decide = (x, k, p, was) => { self.push(x.id); return { ...x, ...p, kd: { k, at: iso, ...(was ? { was } : {}) } }; };
  const out = list.map((x0) => {
    let x = x0;
    if (x.to === 'owner' && open(x) && !x.own && /:rest$/.test(String(x.from || '')) && (checkWork(x.t) || techWork(x.t))) {
      return decide(x, 'give', { to: 'hakim', st: 'ok', sent: iso, due: dueFor({ ...x, to: 'hakim', sent: iso }, now), later: undefined });
    }
    if (x.to === 'owner' || x.st === 'new') return x;
    if (open(x) && !x.due) x = { ...x, due: dueFor(x, now) };
    if (x.st === 'done' && !x.proof && partialAns(x.ans || x.res) && now - Date.parse(x.done || x.ans_at || x.at) < 7 * DAY) split.push(x.id);
    if (!open(x)) return x;
    if (x.later && Date.parse(x.later) > now) return x;
    // an old card «Срок прошёл 2 дня назад» of the time before 26.12: decided by her now
    const old = x.ask && !x.ask.ans && x.ask.kind === LADDER_ASK;
    if (x.ask && !x.ask.ans && !old) return x;
    // The assistant is on a pause: its tasks wait with it, the date moves on (at most twice a day).
    const p = pausedEntry(S, x.to, now);
    if (p) {
      const until = Math.max(Date.parse(p.until || '') || 0, now) + DAY;
      const move = Date.parse(x.due) < now + DAY / 2;
      if (!move && !old) return x;
      return { ...x, ...(move ? { due: new Date(until).toISOString(), lad: 0, redo: undefined } : {}), ...(old ? { ask: undefined, lad: 0 } : {}) };
    }
    if (hint(x) && x.ans) return decide(x, 'once', { st: 'done', done: iso, by: 'Хадиджа: учтено один раз, правилом не стало', ask: undefined, redo: undefined });
    const k = taskKind(x);
    if (((k === 'page' && pathOf(x)) || (k === 'post' && x.item)) && x.st === 'took' && !(x.proof?.at && now - Date.parse(x.proof.at) < 2 * H)) checks.push(x.id);
    const late = now - Date.parse(x.due);
    const lad = x.lad || 0;
    if (old || late >= (x.ext ? DAY : EXT)) {
      const pr = x.pr && x.pr.st !== 'closed';
      if (x.ext && !hisTask(x) && !pr) return decide(x, 'drop', { st: 'no', done: iso, by: 'Хадиджа сняла: срок прошёл второй раз', ask: undefined, redo: undefined }, { st: x.st });
      return decide(x, 'ext', { due: new Date(now + EXT).toISOString(), ext: (x.ext || 0) + 1, lad: 0, lad_at: iso, ask: undefined, redo: undefined });
    }
    if (late >= DAY && lad < 2) return { ...x, lad: 2, lad_at: iso, redo: 2 };
    if (late >= 0 && lad < 1) return { ...x, lad: 1, lad_at: iso, redo: 1 };
    return x;
  });
  return { list: out, self, checks, split };
}

/** The minute cron, every 5 minutes. */
export async function taskCheckTick(secret, client) {
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  const list0 = view?.tasks?.list;
  if (!list0) return 'no list';
  const now = Date.now();
  const iso = new Date(now).toISOString();
  const ctx = { secret };
  const qs = list0.some((x) => open(x) && x.to === 'blog') ? await rpc('lm_bq_cron', { p_secret: secret }).catch(() => null) : null;
  const S = await pauseSettings(secret, { fresh: true }).catch(() => ({}));
  const pass = ladderPass(await articlesPass(list0, qs, ctx, now), now, S);
  let list = pass.list;
  let ok = 0; let fail = 0; let parts = 0;
  for (const id of pass.checks.slice(0, 6)) {
    const x = list.find((y) => y.id === id);
    if (isUp(x)) {
      if (ctx.arts === undefined) ctx.arts = (await rpc('lm_blog_cron', { p_secret: secret }).catch(() => null))?.list || null;
      if (!ctx.arts) continue;
      const u = upState(x, ctx.arts);
      if (u) { list = list.map((y) => (y.id === id ? { ...y, ...(u.up ? { up: u.up } : {}), proof: { st: 'wait', note: u.wait || 'жду правку статьи', at: iso } } : y)); continue; }
    }
    const r = await checkOne(x.up ? { ...x, url: x.up[0].p } : x, ctx).catch((e) => ({ ok: false, why: `проверка не прошла: ${String(e?.message || e).slice(0, 80)}` }));
    if (!r) continue;
    list = list.map((y) => {
      if (y.id !== id) return y;
      if (r.ok) { ok++; return { ...y, st: 'done', done: iso, by: 'проверено сайтом', res: r.note, proof: { st: 'ok', note: r.note, at: iso } }; }
      fail++;
      // Not confirmed → back to its owner: linksAnswer runs the task again with the reason (redo), at most once a day.
      const again = y.proof?.st !== 'fail' || now - Date.parse(y.proof.at) > DAY;
      return { ...y, proof: { st: 'fail', note: r.why, at: iso, n: (y.proof?.n || 0) + 1 }, ...(again ? { redo: 3 } : {}) };
    });
  }
  // Шаг 6: a post Сафир put in the plan by himself for a neighbour's task is «done» at once — check later that it went out.
  const posts = list.filter((y) => y.link && y.st === 'done' && y.item && (!y.proof || y.proof.st === 'wait') && now - Date.parse(y.done || y.at || 0) < 14 * DAY
    && !(y.proof?.at && now - Date.parse(y.proof.at) < 2 * H)).slice(0, 3);
  for (const y0 of posts) {
    const r = await checkOne({ ...y0, st: 'took' }, ctx).catch(() => null);
    const late = now - Date.parse(y0.done || y0.at || 0) > 3 * DAY;
    if (!r && !late) { list = list.map((y) => (y.id === y0.id ? { ...y, proof: { st: 'wait', note: 'пост в плане, ещё не вышел', at: iso } } : y)); continue; }
    list = list.map((y) => (y.id === y0.id ? { ...y, proof: r?.ok ? { st: 'ok', note: r.note, at: iso } : { st: 'fail', note: r?.why || 'пост так и не вышел за 3 дня', at: iso } } : y));
  }
  if (client) {
    for (const id of pass.split.slice(0, 2)) {
      const x = list.find((y) => y.id === id);
      const s = await splitPartial(client, x).catch((e) => { console.error('[task-check] split', e?.message); return null; });
      if (!s) { list = list.map((y) => (y.id === id ? { ...y, proof: { st: 'part', note: 'не разобрано', at: iso } } : y)); continue; }
      parts++;
      const rid = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      list = list.map((y) => (y.id === id ? { ...y, res: s.done || y.res, proof: { st: 'part', note: s.done, at: iso, rest: s.rest ? rid : undefined } } : y));
      const no = s.rest ? (list.some((y) => open(y) && y.to === s.who && y.t === s.rest) ? 'такая задача уже есть' : followBlock(list, x, s.who)) : '';
      if (no) list = list.map((y) => (y.id === id ? { ...y, proof: { ...y.proof, rest: undefined, note: `${s.done || 'частично'} · остаток не передан: ${no}` } } : y));
      if (s.rest && !no) {
        const n = { id: rid, to: s.who, from: `${x.to}:rest`, parent: id, t: s.rest, why: `Остаток задачи ${NAME[x.to] || x.to}: «${clip(x.t, 140)}». Сделано: ${s.done}`.slice(0, 600), st: 'ok', at: iso, sent: iso };
        list = [{ ...n, due: dueFor(n, now) }, ...list].slice(0, 200);
      }
    }
  }
  // «Понятные карточки» (28.12.2026, api/_plain.js): what reaches Ильгиз gets plain words in the same pass it was made.
  list = await plainPass(list, { client, now, arts: async () => { if (ctx.arts === undefined) ctx.arts = (await rpc('lm_blog_cron', { p_secret: secret }).catch(() => null))?.list || null; return ctx.arts; } }).catch((e) => { console.error('[plain]', e?.message); return list; });
  const changed = JSON.stringify(list) !== JSON.stringify(list0);
  if (changed) {
    // Only the fields this pass changed go to the base, task by task (api/_tasks_db.js; an answer may have come meanwhile).
    await tasksWrite(list0, list, { by: 'проверка', secret });
  }
  // Шаг 6: a link that gave IDLE_N tasks in a row with nothing out pauses by itself; Хадиджа asks what to do.
  let idleN = 0;
  try {
    svcUse(secret);
    const idle = await linksIdle(secret);
    // 26.12: only the real links. A letter task has link «mail:<id>» and gave a card with no text and no buttons.
    const ks = linksToPause(list, idle, now).filter((k) => LINKS[k]);
    const known = Object.fromEntries(Object.entries(idle || {}).filter(([k]) => LINKS[k]));
    if (ks.length || Object.keys(known).length < Object.keys(idle || {}).length) {
      const next = known;
      for (const k of ks) next[k] = { at: iso, n: IDLE_N };
      await svcRpc('lm_admin_hakim_set', { p_settings: { links_idle: next } });
      linksReset();
      for (const k of ks) {
        const L = LINKS[k];
        await notify(secret, 'Хадиджа · связь вхолостую', `${NAME[L?.from] || L?.from} → ${NAME[L?.to] || L?.to}: ${IDLE_N} задач подряд, ни одна не дала результата. Связь на паузе. Выключить её или дать ещё неделю?`, { agent: 'khadija', kind: 'ask', url: '/hq' }).catch(() => 0);
      }
      idleN = ks.length;
    }
  } catch (e) { console.error('[task-check] idle', e?.message); }
  return `${idleN ? `idle ${idleN}, ` : ''}tasks: due ${list.filter((y) => y.due && !list0.find((z) => z.id === y.id)?.due).length}, ok ${ok}, fail ${fail}, part ${parts}, self ${pass.self.length}`;
}

/** The recheck words for the owner of a task that came back (redo): 1 = on the date, 2 = +1 day (Хадиджа), 3 = not confirmed. */
export function redoText(x) {
  const d = x.due ? new Date(x.due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }) : '';
  if (x.redo === 3) return `Ты ответил, что сделано, но проверка сайта не подтвердила: ${x.proof?.note || ''}. Сделай недостающее своими руками, если можешь, или скажи прямо, что мешает и кто это сделает.`;
  if (x.redo === 2) return `Хадиджа: срок этой задачи (${d}) прошёл больше суток назад. Что мешает? Если нужен сосед, напиши строку «СОСЕДУ: <имя> — что сделать». Если нужен Ильгиз, скажи одним предложением, какой его шаг.`;
  return `Сегодня срок этой задачи (${d}). Доделай её или скажи прямо, что мешает.`;
}
