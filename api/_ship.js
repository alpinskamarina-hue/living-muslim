// Шаг 7 плана помощников (20.12.2026, макет /mnt/project-files/team-ship, Ильгиз «Утверждаю»):
//  1) after «Выложить» Хаким watches the site for 10 minutes: the shipped pages open, no new error on 2+ phones.
//     Bad → a red card in «Решить» with «Откатить сайт» (Vercel promotes the deployment that was live before).
//  2) once a week the pull requests of Claude older than 7 days: GitHub brings each up to date with main («update
//     branch»), the test link is built again, and the owner decides «Выложить» or «Закрыть».
//     28.12.2026 (макет /mnt/project-files/stale-pr-button, «Утверждаю»): one that conflicts with main cannot be ticked;
//     «Подготовить» (stalePrep) makes it a task of Claude, and staleWatch puts it back when it is merged with main and
//     its test link opens. Before this the card only said «Claude поправит» and nobody was told.
// State lives in Хаким's settings (lm_admin_hakim_set merges top-level keys): ship_watch, stale_prs, stale_at.
// Nothing reaches the site by itself: only the owner's buttons. Not a Vercel function (the «_»).
import { amsterdamNow } from './_ga.js';
import { notify } from './_hakim.js';
import { svcRpc, svcUse } from './_svc_owner.js';
import { gh, ghJson, previewOf, prTasks, PROJECT, rpc, vc, vDeploy } from './_task_pr.js';
import { tasksPatch, tasksWrite } from './_tasks_db.js';

const SITE = 'https://living-muslim.app';
export const WATCH_MIN = 10;
export const STALE_DAYS = 7;
const DAY = 86400000;

/** The production deployment that is live now (READY, newest), or null. */
async function liveDpl() {
  const r = await vc(`/v6/deployments?projectId=${PROJECT}&target=production&state=READY&limit=1`).catch(() => null);
  const d = r?.ok ? (await r.json()).deployments?.[0] : null;
  return d ? { id: d.uid || d.id, at: d.created || d.createdAt || 0 } : null;
}

/** Called by «Выложить» (api/_task_pr.js taskShip) with the owner's token: remember what was live before. */
export async function shipWatchStart(token, { prs, paths }) {
  const prev = await liveDpl().catch(() => null);
  const w = { at: new Date().toISOString(), prs, paths: [...new Set(['/', '/app/', ...(paths || [])])].slice(0, 8), prev: prev?.id || '', st: 'wait' };
  await rpc('lm_admin_hakim_set', { p_settings: { ship_watch: w } }, token).catch(() => null);
  return w;
}

/** «DD.MM HH24:MI» (UTC, from lm_hakim_errs) → ms. */
export function errAt(s, year = new Date().getUTCFullYear()) {
  const m = String(s || '').match(/^(\d\d)\.(\d\d) (\d\d):(\d\d)$/);
  return m ? Date.UTC(year, Number(m[2]) - 1, Number(m[1]), Number(m[3]), Number(m[4])) : 0;
}

/** What went wrong after the ship: errors first seen after it on 2+ phones, shipped pages that do not open. */
export function shipVerdict(w, errs, pages) {
  const since = Date.parse(w.at) - 60000;
  const bad = (errs || []).filter((e) => errAt(e.first) >= since && Number(e.phones) >= 2);
  const down = (pages || []).filter((p) => !p.ok);
  const lines = [
    ...down.map((p) => `${p.path} не открывается (${p.status || 'нет ответа'})`),
    ...bad.slice(0, 3).map((e) => `ошибка у ${e.phones} телефонов${e.path ? ` на ${e.path}` : ''}: ${String(e.msg).slice(0, 80)}`),
  ];
  return { ok: !lines.length, lines };
}

async function pageOk(path) {
  const r = await fetch(`${SITE}${path}`, { redirect: 'follow', signal: AbortSignal.timeout(10000) }).catch(() => null);
  return { path, ok: !!r && r.status < 400, status: r?.status || 0 };
}

const settings = () => svcRpc('lm_admin_hakim_set', { p_settings: {} }).catch(() => null);
const save = (p) => svcRpc('lm_admin_hakim_set', { p_settings: p }).catch(() => null);

/** Minute cron: the check 10 minutes after the site has the new build. */
export async function shipWatchTick(secret, s) {
  const w = s?.ship_watch;
  if (!w || w.st !== 'wait') return '';
  const age = Date.now() - Date.parse(w.at);
  if (age < WATCH_MIN * 60000) return 'ship wait';
  // the site must already run the new build; 40 minutes without it → stop watching quietly
  const live = await liveDpl().catch(() => null);
  if (!live || live.id === w.prev || live.at < Date.parse(w.at) - 60000) {
    if (age > 40 * 60000) { await save({ ship_watch: { ...w, st: 'nobuild' } }); return 'ship nobuild'; }
    return 'ship building';
  }
  if (Date.now() - live.at < WATCH_MIN * 60000) return 'ship wait live';
  const errs = (await rpc('lm_hakim_errs', { p_secret: secret, p_hours: 1 }).catch(() => null)) || [];
  const pages = await Promise.all((w.paths || ['/']).map(pageOk));
  const v = shipVerdict(w, errs, pages);
  const iso = new Date().toISOString();
  await save({ ship_watch: { ...w, st: v.ok ? 'ok' : 'bad', now: live.id, chk: iso, lines: v.lines } });
  if (!v.ok) await notify(secret, 'Хаким · после выкладки', `${v.lines[0]}. Можно откатить сайт одной кнопкой.`, { agent: 'hakim', kind: 'ask', url: '/hq' }).catch(() => 0);
  return v.ok ? 'ship ok' : `ship bad ${v.lines.length}`;
}

/** Open pull requests of Claude older than STALE_DAYS (pure, for the test). */
export function stalePick(prs, now = Date.now()) {
  return (prs || []).filter((p) => p.state === 'open' && String(p.head?.ref || '').startsWith('claude/') && now - Date.parse(p.created_at) > STALE_DAYS * DAY)
    .map((p) => ({ n: p.number, t: String(p.title || '').slice(0, 120), at: p.created_at, br: p.head.ref, url: p.html_url }));
}
/** The test link alias Vercel gives a branch. */
export const branchUrl = (br) => `https://living-muslim-git-${String(br).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-habibi9.vercel.app`;

/** Monday 07–08 Amsterdam (once a week): bring the old pull requests up to date and put one card in «Решить». */
export async function staleTick(s, a) {
  if (a.dow !== 0 || a.hh !== 7) return '';
  if (s?.stale_at && Date.now() - Date.parse(s.stale_at) < 6 * DAY) return '';
  if (!process.env.GITHUB_TOKEN) return 'stale notoken';
  const prs = await ghJson('pulls?state=open&per_page=50');
  if (!prs) return 'stale github';
  const was = new Map((s?.stale_prs || []).map((x) => [x.n, x]));
  const xs = stalePick(prs);
  for (const x of xs) {
    const { tid, prep, ready } = was.get(x.n) || {};
    if (prep) Object.assign(x, { tid, prep, ...(ready ? { ready } : {}) }); // already with Claude
    // GitHub merges main into the branch; 422 = a conflict: «Подготовить» in the card gives it to Claude
    const r = await gh(`pulls/${x.n}/update-branch`, { method: 'PUT', body: '{}' }).catch(() => null);
    x.conf = !r || (r.status !== 202 && r.status !== 200);
    if (!x.conf) await vDeploy(x.br).catch(() => false);
    x.prev = branchUrl(x.br);
  }
  await save({ stale_prs: xs, stale_at: new Date().toISOString() });
  return `stale ${xs.length}`;
}

/** The task «соедини старую заготовку с сайтом» for Claude: Хаким's, already «отдан Claude» (code), like fbTaskNew. */
export const STALE_FROM = 'stale';
export function staleTask(x, now = Date.now()) {
  const iso = new Date(now).toISOString();
  return {
    id: `p${x.n}-${now.toString(36)}`, to: 'hakim', st: 'took', code: true, at: iso, sent: iso, took: iso, from: STALE_FROM, by: 'Claude соединяет с сайтом',
    t: `Подготовить старую заготовку к выкладке: «${x.t}» (PR #${x.n})`,
    why: `Сайт с тех пор изменился, PR #${x.n} конфликтует с main. Слить main в его ветку ${x.br} (не новый PR), убрать конфликты и то, что на сайте уже есть, прогнать сборку и проверки, запушить и собрать тестовую ссылку ветки. Не выкладывать: Ильгиз посмотрит и выложит сам. Карточка «Старые заготовки» увидит готовое сама.`,
  };
}

/**
 * Give old pull requests to Claude: one task each, and `prep` on the card. What Claude already has is not given twice.
 * → the new list, or null when the tasks were not saved (then the card must not promise anything).
 */
export async function stalePrep(xs, nums, token) {
  const want = new Set(nums);
  const add = [];
  const next = xs.map((x) => {
    if (!want.has(x.n)) return x;
    if (x.prep && !x.ready) return { ...x, conf: true };
    const t = staleTask(x);
    add.push(t);
    const { ready: _r, sha: _s, asked: _a, ...y } = x;
    return { ...y, conf: true, prep: t.at, tid: t.id };
  });
  if (add.length) {
    // only what is added is sent; the old way (the whole list) would erase the other tasks
    const n = await tasksWrite([], add, { by: 'Подготовить', token, legacy: async () => { throw new Error('no table'); } }).catch((e) => { console.error('[ship] prep', e.message); return null; });
    if (n === null) return null;
  }
  return next;
}

/** One old pull request as GitHub sees it now: null = gone (merged or closed), the same object = nothing new. */
export async function staleLook(x, p, preview = previewOf) {
  if (p.merged || p.state !== 'open') return null;
  if (p.mergeable === false) {
    if (x.conf && !x.ready) return x;
    const { ready: _r, prep: _p, tid: _t, ...y } = x; // it was ready, and the site has changed again
    return x.ready || !x.prep ? { ...y, conf: true } : { ...x, conf: true };
  }
  if (p.mergeable !== true) return x; // GitHub is still counting
  if (!x.conf && x.sha === p.head.sha && !(x.prep && !x.ready)) return x;
  const v = await preview(p.head.sha, p.head.ref, p.created_at, x.asked === p.head.sha).catch(() => ({ url: '' }));
  if (!v.url || v.url === 'fail') return v.asked ? { ...x, asked: v.asked } : x;
  const { asked: _a, ...y } = x;
  return { ...y, conf: false, sha: p.head.sha, prev: v.url, ...(x.prep && !x.ready ? { ready: new Date().toISOString() } : {}) };
}

/** Every 5 minutes: drop what is merged or closed, show what Claude has prepared, take the tick off a new conflict. */
export async function staleWatch(s, mm) {
  const xs = s?.stale_prs || [];
  if (!xs.length || mm % 5 !== 3 || !process.env.GITHUB_TOKEN) return '';
  const seen = new Map();
  await Promise.all(xs.slice(0, 20).map(async (x) => {
    const p = await ghJson(`pulls/${x.n}`).catch(() => null);
    if (!p) return;
    const y = await staleLook(x, p).catch(() => x);
    if (y === x) return;
    seen.set(x.n, [x, y]);
    // its task closes with the pull request: the hidden line ties them (api/_task_pr.js taskPrCron)
    if (y?.ready && y.tid && !prTasks(p.body)[y.tid]) {
      const ids = { ...prTasks(p.body), [y.tid]: { did: ['Соединил заготовку с сегодняшним сайтом'] } };
      const body = `${String(p.body || '').replace(/\s*<!--\s*lm-tasks[\s\S]*?-->/g, '')}\n\n<!-- lm-tasks ${JSON.stringify(ids)} -->`;
      await gh(`pulls/${x.n}`, { method: 'PATCH', body: JSON.stringify({ body }) }).catch(() => null);
    }
  }));
  if (!seen.size) return 'stale same';
  // on the freshest list: the owner may have pressed a button meanwhile
  const now = (await settings())?.stale_prs || [];
  const next = now.flatMap((x) => {
    const [was, y] = seen.get(x.n) || [];
    if (!was || (was.prep || '') !== (x.prep || '')) return [x];
    return y ? [y] : [];
  });
  await save({ stale_prs: next });
  return `stale changed ${seen.size}`;
}

/** From api/push-tick.js after «prs». */
export async function shipCron(secret) {
  svcUse(secret);
  const s = await settings();
  if (!s) return 'no settings';
  const out = [await shipWatchTick(secret, s), await staleTick(s, amsterdamNow()) || await staleWatch(s, new Date().getUTCMinutes())].filter(Boolean);
  return out.join(', ') || 'quiet';
}

/**
 * POST /api/ask { op: 'site_ship', act: 'rollback'|'keep'|'prep'|'close'|'drop', prs? } — the owner's buttons of step 7.
 * rollback: promote the deployment that was live before the ship; close: close old pull requests of Claude;
 * prep: give them to Claude to merge with today's site.
 */
export async function siteShip(res, b, token) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  const s = (await rpc('lm_admin_hakim_set', { p_settings: {} }, token).catch(() => null)) || {};
  const set = (p) => rpc('lm_admin_hakim_set', { p_settings: p }, token);
  if (b.act === 'rollback' || b.act === 'keep') {
    const w = s.ship_watch;
    if (!w || w.st !== 'bad') return res.status(409).json({ error: 'nothing' });
    if (b.act === 'keep') { await set({ ship_watch: { ...w, st: 'keep' } }); return res.status(200).json({ ok: true }); }
    if (!w.prev) return res.status(409).json({ error: 'noprev' });
    const r = await vc(`/v10/projects/${PROJECT}/promote/${w.prev}`, { method: 'POST', body: '{}' }).catch(() => null);
    if (!r || !r.ok) {
      console.error('[ship] rollback', r?.status, (await r?.text().catch(() => ''))?.slice(0, 200));
      return res.status(502).json({ error: 'vercel', status: r?.status || 0 });
    }
    await set({ ship_watch: { ...w, st: 'rolled', rolled: new Date().toISOString() } });
    return res.status(200).json({ ok: true });
  }
  if (b.act === 'prep') {
    const xs = s.stale_prs || [];
    const nums = (Array.isArray(b.prs) ? b.prs : []).map(Number).filter((n) => xs.some((x) => x.n === n)).slice(0, 10);
    if (!nums.length) return res.status(409).json({ error: 'nothing' });
    // already on the site or closed: nothing to prepare, it only leaves the card
    const gone = (await Promise.all(nums.map((n) => ghJson(`pulls/${n}`).catch(() => null)))).filter((p) => p && p.state === 'closed').map((p) => p.number);
    const next = await stalePrep(xs, nums.filter((n) => !gone.includes(n)), token);
    if (!next) return res.status(502).json({ error: 'tasks' });
    await set({ stale_prs: next.filter((x) => !gone.includes(x.n)) });
    return res.status(200).json({ ok: true });
  }
  if (b.act === 'close' || b.act === 'drop') {
    const known = new Set((s.stale_prs || []).map((x) => x.n));
    const nums = (Array.isArray(b.prs) ? b.prs : []).map(Number).filter((n) => known.has(n)).slice(0, 10);
    const closed = [];
    if (b.act === 'close') {
      if (!process.env.GITHUB_TOKEN) return res.status(409).json({ error: 'notoken' });
      for (const n of nums) {
        const r = await gh(`pulls/${n}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) }).catch(() => null);
        if (r?.ok) closed.push(n);
      }
    }
    const gone = new Set(b.act === 'close' ? closed : nums);
    // Claude must not go on with what is not needed
    const off = Object.fromEntries((s.stale_prs || []).filter((x) => gone.has(x.n) && x.tid).map((x) => [x.tid, { st: 'no', by: 'ты: не нужно' }]));
    await tasksPatch(off, { by: 'Закрыть, не нужно', token }).catch((e) => console.error('[ship] close task', e.message));
    await set({ stale_prs: (s.stale_prs || []).filter((x) => !gone.has(x.n)) });
    return res.status(200).json({ ok: true, closed });
  }
  return res.status(400).json({ error: 'act' });
}
