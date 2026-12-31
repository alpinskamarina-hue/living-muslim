// A task card shows by itself where Claude's work is (09.12.2026, mockup /mnt/project-files/task-status approved by
// Ильгиз «Утверждаю»). Until now a task that needed code stopped at «Передал Claude, пришлёт тестовую ссылку» even
// after the morning review had made the change: the owner had to look for the link elsewhere.
//
// How the card knows: Claude writes the ids of the tasks a pull request does into its description, as one hidden line
//   <!-- lm-tasks {"<task id>":{"did":["what was done", …],"path":"/en/ramadan-2027"}} -->
// The minute cron (api/push-tick.js) reads the newest pull requests on GitHub every few minutes and keeps on the task
//   pr: { n, url, br, sha, did, path, at, st, prev, ready_at, ship_at, live_at, note, told }
//   st: build (test link is being built) → ready (test link works: «Проверь», «Выложить») → merged → live («На сайте ✓»,
//   the task closes by itself); closed = the pull request was closed without merging (back to Claude).
// A point of «Стратегия» that is finished closes itself the same way (30.12.2026, Ильгиз: «когда мы какую-то задачу
// выполнили, чтобы она автоматически была выполнена»). Claude writes, in the pull request that finishes it (counts when
// it is live) or, when nothing on the site changes, in an issue closed as completed:
//   <!-- lm-strategy {"1.6":"what is done", "1.7":{"wait":"what we wait for"}} -->
// Its tasks close with proof.pt, and src/strategy.ts stSync puts the tick in the plan. "wait" only says it on the card.
//
// «Выложить» (api/ask.js op 'task_ship') merges the pull request on GitHub and asks Vercel to build the site from main.
// It needs GITHUB_TOKEN on the server (fine-grained, this repo, Pull requests + Contents: read and write). Without it
// the button says so and the owner writes Claude «выложи», as before. Nothing here writes the database by itself
// other than the task list (rashid_kv 'tasks'). Not a Vercel function (the «_»).
import { notify } from './_hakim.js';
import { teamTasksSave } from './_rashid_tasks.js';
import { tasksPatch, tasksWrite } from './_tasks_db.js';
import { shipWatchStart, stalePrep } from './_ship.js';

const REPO = 'alpinskamarina-hue/living-muslim';
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const T10 = () => AbortSignal.timeout(10000);

export async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export const gh = (path, init = {}) => fetch(`https://api.github.com/repos/${REPO}/${path}`, {
  ...init,
  headers: {
    accept: 'application/vnd.github+json', 'user-agent': 'LivingMuslim-Hakim',
    ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    ...(init.body ? { 'content-type': 'application/json' } : {}),
  },
  signal: T10(),
});
export const ghJson = async (path) => { const r = await gh(path); return r.ok ? r.json() : null; };

/** The hidden line of a pull request: { id: { did: string[], path?: string } }. Ids alone also work: ["a1", "a2"]. */
export function prTasks(body) {
  const m = String(body || '').match(/<!--\s*lm-tasks\s+([\s\S]*?)\s*-->/);
  if (!m) return {};
  try {
    const v = JSON.parse(m[1]);
    const out = {};
    if (Array.isArray(v)) for (const id of v) out[String(id)] = {};
    else if (v && typeof v === 'object') for (const [id, x] of Object.entries(v)) out[id] = Array.isArray(x) ? { did: x } : x && typeof x === 'object' ? x : {};
    for (const x of Object.values(out)) {
      x.did = (Array.isArray(x.did) ? x.did : []).map((s) => String(s).slice(0, 200)).slice(0, 6);
      x.path = typeof x.path === 'string' && x.path.startsWith('/') ? x.path.slice(0, 200) : undefined;
      // «Ждёт тебя» (14.12.2026): a question to the owner, «ask»: "…" or { q, opts: ["Давай", "Не надо"] }
      const q = typeof x.ask === 'string' ? x.ask : x.ask && typeof x.ask === 'object' ? x.ask.q : '';
      const opts = x.ask && typeof x.ask === 'object' && Array.isArray(x.ask.opts) ? x.ask.opts.map((o) => String(o).slice(0, 24)).filter(Boolean).slice(0, 3) : [];
      x.ask = q ? { q: String(q).slice(0, 500), ...(opts.length ? { opts } : {}) } : undefined;
    }
    return out;
  } catch { return {}; }
}

/** The points of «Стратегия» a pull request or an issue speaks about: { '1.6': { note } | { wait } }. */
export function prPoints(body) {
  const m = String(body || '').match(/<!--\s*lm-strategy\s+([\s\S]*?)\s*-->/);
  if (!m) return {};
  try {
    const out = {};
    for (const [id, x] of Object.entries(JSON.parse(m[1]) || {})) {
      if (!/^[1-9]\.\d{1,2}$/.test(id)) continue;
      if (typeof x === 'string' && x.trim()) out[id] = { note: x.trim().slice(0, 200) };
      else if (typeof x?.wait === 'string' && x.wait.trim()) out[id] = { wait: x.wait.trim().slice(0, 200) };
    }
    return out;
  } catch { return {}; }
}
/** The tasks of one point: from «Начать» and everything that came out of them, but not the hints to neighbours. */
export function pointTasks(list, id) {
  const ids = new Set(list.filter((x) => x.from === 'strategy' && String(x.t || '').startsWith(`Стратегия, пункт ${id}:`)).map((x) => x.id));
  for (let more = true; more;) {
    const next = list.filter((x) => x.parent && ids.has(x.parent) && !ids.has(x.id) && !String(x.from || '').endsWith(':note'));
    next.forEach((x) => ids.add(x.id));
    more = next.length > 0;
  }
  return list.filter((x) => ids.has(x.id));
}
const OWNER = REPO.split('/')[0];
/** What the finished pull requests and closed issues say about points: { fin: id → proof, hold: id → words, add: [task] }. */
async function pointsDone(list, prs, issues) {
  const fin = new Map(), hold = new Map(), add = [];
  const src = [
    ...prs.filter((p) => p.merged_at).map((p) => ({ p, at: p.merged_at, pr: true })),
    // the repository is public: only an issue of the owner's own account counts
    ...issues.filter((i) => i.state === 'closed' && i.state_reason !== 'not_planned' && i.user?.login === OWNER).map((p) => ({ p, at: p.closed_at })),
  ].filter((s) => Date.now() - Date.parse(s.at) < 14 * DAYMS).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const said = new Set(); // the newest word about a point wins
  for (const { p, at, pr } of src) {
    let live = !pr; // asked once, and only when there is something to change
    for (const [id, v] of Object.entries(prPoints(p.body))) {
      if (said.has(id)) continue;
      const ys = pointTasks(list, id);
      // started again after this was finished: a new round, not touched
      const open = ys.filter((x) => openish(x) && Date.parse(x.sent || x.at) < Date.parse(at));
      const rec = `st${id.replace('.', 'x')}n${p.number}`;
      const known = list.some((x) => x.id === rec || (x.proof?.pt === id && Date.parse(x.proof.at) >= Date.parse(at)));
      const todo = v.wait ? open.filter((x) => x.hold !== v.wait) : open;
      if (!todo.length && (v.wait || known)) { said.add(id); continue; }
      if (!live) live = await isLive(p.merge_commit_sha).catch(() => false);
      if (!live) break;
      said.add(id);
      if (v.wait) { todo.forEach((x) => hold.set(x.id, v.wait)); continue; }
      const proof = { st: 'ok', note: v.note, at: new Date().toISOString(), pt: id };
      if (open.length) open.forEach((x) => fin.set(x.id, proof));
      // nobody pressed «Начать», or his tasks are closed already: a finished line, so that the plan learns of it
      else add.push({ id: rec, to: 'hakim', t: `Стратегия, пункт ${id}: сделано`, why: '', from: 'strategy', st: 'done', code: true, at, sent: at, done: proof.at, by: 'Claude сделал', res: v.note, proof });
    }
  }
  return { fin, hold, add };
}

// The Vercel project is not connected to Git (api/_blog.js rebuild): test links and the site are built through the
// Vercel API with the owner's token (VERSEL_TOKEN, also VERCEL_BILLING_TOKEN).
const TEAM = 'team_5AeV5NIiQQNi3idPkPxlcqCU';
export const PROJECT = 'prj_PK4Ae1JKqTl9THx82rAuYCCUqvsW';
const vtok = () => process.env.VERCEL_TOKEN || process.env.VERSEL_TOKEN || process.env.VERCEL_BILLING_TOKEN || '';
export const vc = (path, init = {}) => fetch(`https://api.vercel.com${path}${path.includes('?') ? '&' : '?'}teamId=${TEAM}`, {
  ...init, headers: { authorization: `Bearer ${vtok()}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000),
});
/** Build a branch (test link) or main (target production). */
export async function vDeploy(ref, production = false) {
  if (!vtok()) return false;
  const r = await vc('/v13/deployments?forceNew=1', { method: 'POST', body: JSON.stringify({ name: 'living-muslim', project: PROJECT, ...(production ? { target: 'production' } : {}), gitSource: { type: 'github', org: 'alpinskamarina-hue', repo: 'living-muslim', ref } }) }).catch(() => null);
  if (r && !r.ok) console.error('[task-pr] deploy', ref, r.status, (await r.text().catch(() => '')).slice(0, 200));
  return !!r?.ok;
}

/**
 * The test link of a commit: its Vercel preview. '' while building or not there yet, 'fail' when the build broke.
 * Claude usually makes it right after the pull request; if there is none after 10 minutes, the cron asks Vercel once.
 */
export async function previewOf(sha, ref, opened, asked) {
  if (!vtok()) return { url: '' };
  const r = await vc(`/v6/deployments?projectId=${PROJECT}&sha=${sha}&limit=5`).catch(() => null);
  const ds = r?.ok ? (await r.json()).deployments || [] : null;
  if (!ds) return { url: '' };
  const pre = ds.filter((d) => d.target !== 'production');
  const ok = pre.find((d) => (d.state || d.readyState) === 'READY');
  if (ok) return { url: `https://${ok.url}` };
  if (pre.some((d) => ['BUILDING', 'QUEUED', 'INITIALIZING'].includes(d.state || d.readyState))) return { url: '' };
  if (pre.some((d) => (d.state || d.readyState) === 'ERROR')) return { url: 'fail' };
  if (!asked && Date.now() - Date.parse(opened) > 10 * 60000 && (await vDeploy(ref))) return { url: '', asked: sha };
  return { url: '' };
}

/** Is the merge commit already on the site? The running deployment knows its own commit. */
export async function isLive(mergeSha) {
  const live = process.env.VERCEL_GIT_COMMIT_SHA || '';
  if (!live || !mergeSha) return false;
  if (live === mergeSha) return true;
  const c = await ghJson(`compare/${mergeSha}...${live}`);
  return c?.status === 'ahead' || c?.status === 'identical';
}

const openish = (x) => x.st === 'ok' || x.st === 'took';
const watched = (x) => (openish(x) && (x.code || x.pr || x.ask)) || (x.pr && x.pr.st === 'merged');
const DAYMS = 86400000;

/**
 * One round: match the newest pull requests to the tasks, move each card on. Returns a short line for the cron log.
 * Every 2 minutes with GITHUB_TOKEN, every 5 without (GitHub allows 60 anonymous requests an hour).
 */
export async function taskPrCron(secret, mm) {
  if (mm % (process.env.GITHUB_TOKEN ? 2 : 5) !== 1) return 'skip';
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 });
  if (!view?.cfg?.hired) return 'skip';
  const list = view?.tasks?.list || [];
  if (!list.some(openish)) return 'nothing';
  const prs = await ghJson('pulls?state=all&sort=updated&direction=desc&per_page=30');
  if (!prs) return 'github no answer';
  // Questions can also come in an issue (no code yet): the same hidden line with «ask».
  const issues = ((await ghJson('issues?state=all&sort=updated&direction=desc&per_page=20').catch(() => null)) || []).filter((i) => !i.pull_request);
  const byId = new Map(list.map((x) => [x.id, x]));
  const ch = new Map(); // id → new pr (and maybe the task closing)
  const fresh = []; // newly ready, for one push
  for (const p of prs) {
    const tasks = prTasks(p.body);
    const ids = Object.keys(tasks).filter((id) => byId.has(id));
    if (!ids.length) continue;
    let st = p.merged_at ? 'merged' : p.state === 'closed' ? 'closed' : 'build';
    let prev = '';
    let asked = '';
    if (st === 'build') {
      // the same commit as last time: keep its link, ask GitHub only once
      const olds = ids.map((id) => byId.get(id).pr).filter((y) => y && y.n === p.number && y.sha === p.head.sha);
      const known = olds.find((y) => y.prev);
      const v = known ? { url: known.prev } : await previewOf(p.head.sha, p.head.ref, p.created_at, olds.some((y) => y.asked === p.head.sha)).catch(() => ({ url: '' }));
      prev = v.url;
      if (v.asked) asked = v.asked;
      if (prev === 'fail') { prev = ''; st = 'fail'; } else if (prev) st = 'ready';
    }
    const live = st === 'merged' ? await isLive(p.merge_commit_sha).catch(() => false) : false;
    for (const id of ids) {
      const x = byId.get(id);
      const old = x.pr && x.pr.n === p.number ? x.pr : null;
      // A newer pull request for the same task wins; an old closed one does not take the card back.
      if (x.pr && x.pr.n !== p.number && Date.parse(x.pr.at || 0) > Date.parse(p.created_at)) continue;
      if (x.st === 'done' && old?.st === 'live') continue;
      if (x.st === 'no') continue;
      const iso = new Date().toISOString();
      const t = tasks[id];
      const pr = {
        ...(old || {}), n: p.number, url: p.html_url, br: p.head.ref, sha: p.head.sha, at: p.created_at,
        did: t.did.length ? t.did : old?.did || [], path: t.path || old?.path, st: live ? 'live' : st, prev: prev || (st === 'merged' ? old?.prev : '') || undefined,
      };
      // a new commit after the owner's note: the note is answered
      if (old?.note && old.sha && old.sha !== p.head.sha) { pr.note_done = old.note; delete pr.note; delete pr.note_at; }
      if (asked) pr.asked = asked;
      if (pr.st === 'ready' && !old?.ready_at) pr.ready_at = iso;
      if (pr.st === 'live') pr.live_at = old?.live_at || iso;
      if (pr.st === 'merged' && !old?.ship_at) pr.ship_at = p.merged_at;
      const same = old && ['st', 'sha', 'prev', 'path', 'note', 'asked'].every((k) => old[k] === pr[k]) && JSON.stringify(old.did) === JSON.stringify(pr.did);
      if (same) continue;
      if (pr.st === 'ready' && !old?.told) { pr.told = iso; fresh.push({ x, pr }); }
      ch.set(id, pr);
    }
  }
  // «Ждёт тебя»: put a new question on the card, take it off when its issue or PR was closed unanswered.
  const asks = new Map(); // id → ask | null
  for (const p of [...issues, ...prs]) {
    const tasks = prTasks(p.body);
    for (const [id, t] of Object.entries(tasks)) {
      const x = byId.get(id);
      if (!x || !openish(x)) continue;
      const old = x.ask;
      const closed = p.state === 'closed';
      if (t.ask && !closed && !(old && old.src === p.number && old.q === t.ask.q) && !(old?.ans && old.src === p.number)) {
        if (!asks.has(id)) asks.set(id, { ...t.ask, by: 'Claude', src: p.number, url: p.html_url, at: new Date().toISOString() });
      } else if (closed && old && !old.ans && old.src === p.number && !asks.has(id)) asks.set(id, null);
    }
  }
  // 24 hours without an answer: one push of Хадиджа (once per question).
  const remind = list.filter((x) => openish(x) && x.ask && !x.ask.ans && !x.ask.told && Date.now() - Date.parse(x.ask.at) > DAYMS && !asks.has(x.id));
  const pts = await pointsDone(list, prs, issues);
  if (!ch.size && !asks.size && !remind.length && !pts.fin.size && !pts.hold.size && !pts.add.length) return 'no change';
  // Save on the freshest list (the owner may have pressed something a moment ago).
  const now = (await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null))?.tasks?.list || list;
  const iso = new Date().toISOString();
  const toldIso = new Date().toISOString();
  const told = new Set(remind.map((x) => x.id));
  const moved = now.map((x0) => {
    let x = x0;
    if (asks.has(x.id) && !x.ask?.ans) { const a = asks.get(x.id); x = { ...x }; if (a) x.ask = a; else delete x.ask; }
    else if (told.has(x.id) && x.ask && !x.ask.ans) x = { ...x, ask: { ...x.ask, told: toldIso } };
    const pr = ch.get(x.id);
    if (!pr) return x;
    const y = { ...x, pr };
    if (pr.st === 'live') return { ...y, st: 'done', done: x.done || iso, by: 'выложено на сайт', res: 'На сайте ✓' };
    if (x.st === 'ok') return { ...y, st: 'took', took: x.took || iso, code: true, by: 'Claude взял' };
    return y;
  });
  const next = [...pts.add.filter((x) => !now.some((y) => y.id === x.id)), ...moved.map((x) => {
    const proof = pts.fin.get(x.id);
    if (proof && x.st !== 'no') { const y = { ...x, st: 'done', done: x.done || iso, by: 'Claude сделал', res: proof.note, proof }; delete y.hold; return y; }
    return pts.hold.has(x.id) && openish(x) ? { ...x, hold: pts.hold.get(x.id), by: pts.hold.get(x.id) } : x;
  })];
  await teamTasksSave(secret, now, next, 'Claude · PR');
  // Шаг 7: no push per ready task. «Claude сделал N → Выложить все» is one card in «Решить» and one line in the
  // 08:00 / evening push of Хадиджа (api/_khadija.js shipReady).
  const newAsks = [...asks.values()].filter(Boolean);
  if (newAsks.length) await notify(secret, 'Ждёт тебя', newAsks.length === 1 ? `Вопрос от Claude: ${newAsks[0].q.slice(0, 140)}` : `Claude спрашивает тебя по ${newAsks.length} задачам. Ответ кнопкой в «Решить».`, { agent: 'khadija', kind: 'ask', url: '/hq?board=1' }).catch(() => 0);
  if (remind.length) await notify(secret, 'Хадиджа · Штаб', remind.length === 1 ? `Ждёт твоего ответа уже сутки: «${remind[0].ask.q.slice(0, 120)}». Нажми кнопку на карточке.` : `${remind.length} вопроса ждут твоего ответа больше суток. Открой «Решить».`, { agent: 'khadija', kind: 'ask', url: '/hq?board=1' }).catch(() => 0);
  return `tasks ${ch.size}${fresh.length ? `, ready ${fresh.length}` : ''}${asks.size ? `, asks ${asks.size}` : ''}${pts.fin.size || pts.add.length ? `, points ${pts.fin.size + pts.add.length}` : ''}${remind.length ? `, remind ${remind.length}` : ''}`;
}

/** GitHub answers 405 both to a conflict and while it still counts after the previous merge: ask again before saying it. */
async function mergeable(n, tries = 4, ms = 1500) {
  let p = null;
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, ms));
    p = await ghJson(`pulls/${n}`).catch(() => null);
    if (typeof p?.mergeable === 'boolean') break;
  }
  return p;
}
/** The note a task gets when its pull request no longer fits the site: the hourly review takes it as a remark. */
export const CONF_NOTE = 'Соединить с сайтом: ветка конфликтует с main. Слить main в неё, прогнать проверки, собрать тестовую ссылку.';
const CONF_WHY = 'сайт с тех пор изменился. Передал Claude, вернётся сюда, когда будет готово';

/**
 * POST /api/ask { op: 'task_ship', prs: [n, …] }: «Выложить» in the Штаб. Only the owner, only pull requests that carry
 * the hidden lm-tasks line and come from a claude/ branch. → { ok, merged: [n], failed: [{ n, why }] } or { error }.
 * A conflict with the site is given to Claude here (28.12.2026): a task for an old one, a remark on the card of a new one.
 */
export async function taskShip(res, b, token) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  if (!process.env.GITHUB_TOKEN) return res.status(409).json({ error: 'notoken' });
  const nums = [...new Set((Array.isArray(b.prs) ? b.prs : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 6);
  if (!nums.length) return res.status(400).json({ error: 'none' });
  const merged = [], failed = [], conf = [];
  // Шаг 7: old pull requests of Claude from the weekly card (api/_ship.js) may go without the hidden line.
  const hs = await rpc('lm_admin_hakim_set', { p_settings: {} }, token).catch(() => null);
  const stale = new Set((hs?.stale_prs || []).map((x) => x.n));
  for (const n of nums) {
    let p = await mergeable(n);
    if (!p) { failed.push({ n, why: 'не найден' }); continue; }
    if (p.merged) { merged.push(n); continue; }
    if (p.state !== 'open' || !String(p.head?.ref || '').startsWith('claude/') || !(Object.keys(prTasks(p.body)).length || stale.has(n))) { failed.push({ n, why: 'не задача Claude' }); continue; }
    // GitHub knows a conflict before the merge: say «конфликт», not «нет права» (09.12, #259 had both).
    if (p.mergeable === false) { conf.push(n); continue; }
    const merge = () => gh(`pulls/${n}/merge`, { method: 'PUT', body: JSON.stringify({ merge_method: 'squash', sha: p.head.sha }) });
    let r = await merge();
    if (r.status === 405 || r.status === 409) {
      p = (await mergeable(n)) || p;
      if (p.mergeable === true) r = await merge();
    }
    if (r.ok) { merged.push(n); continue; }
    const msg = String((await r.json().catch(() => null))?.message || '').slice(0, 160);
    console.error('[task-pr] merge', n, r.status, msg);
    if (p.mergeable === false) { conf.push(n); continue; }
    failed.push({ n, why: r.status === 401 ? 'ключ GitHub не подходит (истёк или вставлен не целиком)'
      : r.status === 403 || r.status === 404 ? 'у ключа GitHub нет права Pull requests: Read and write или не выбран репозиторий living-muslim'
      : `GitHub ${r.status}${msg ? ': ' + msg : ''}` });
  }
  let left = (hs?.stale_prs || []).filter((x) => !merged.includes(x.n));
  if (conf.length) {
    const old = conf.filter((n) => stale.has(n));
    const next = old.length ? await stalePrep(left, old, token) : null;
    if (next) left = next;
    const rest = conf.filter((n) => !stale.has(n));
    const list = rest.length ? (await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null))?.tasks?.list || [] : [];
    const at = new Date().toISOString();
    const back = list.filter((x) => x.pr && rest.includes(x.pr.n));
    const noted = back.length ? await tasksPatch(Object.fromEntries(back.map((x) => [x.id, { pr: { ...x.pr, note: CONF_NOTE, note_at: at } }])), { by: 'Выложить', token }).then(() => true, () => false) : false;
    for (const n of conf) {
      const ok = stale.has(n) ? !!next : noted && back.some((x) => x.pr.n === n);
      failed.push({ n, why: ok ? CONF_WHY : 'конфликт с сайтом, передать Claude не получилось: напиши ему «соедини»', ...(ok ? { prep: true } : {}) });
    }
  }
  // The site is built from main through the Vercel API (the project is not connected to Git).
  // Шаг 7: Хаким remembers what was live, to check the site in 10 minutes and offer «Откатить сайт».
  let paths = [];
  if (merged.length) {
    const v = await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null);
    paths = (v?.tasks?.list || []).filter((x) => x.pr && merged.includes(x.pr.n) && x.pr.path).map((x) => x.pr.path);
    await shipWatchStart(token, { prs: merged, paths }).catch(() => null);
  }
  const built = merged.length ? await vDeploy('main', true) : false;
  if ([...merged, ...conf].some((n) => stale.has(n))) await rpc('lm_admin_hakim_set', { p_settings: { stale_prs: left } }, token).catch(() => null);
  // The cards move to «Выкладывается» at once; «На сайте ✓» comes with the cron when the site has the commit.
  if (merged.length) {
    const view = await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null);
    const list = view?.tasks?.list;
    if (list) {
      const iso = new Date().toISOString();
      const next = list.map((x) => (x.pr && merged.includes(x.pr.n) && x.pr.st !== 'live' ? { ...x, pr: { ...x.pr, st: 'merged', ship_at: iso, ship_by: 'owner' } } : x));
      await tasksWrite(list, next, { by: 'Выложить', token }).catch(() => null);
    }
  }
  return res.status(200).json({ ok: true, merged, failed, built });
}
