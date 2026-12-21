// Шаг 7 плана помощников (20.12.2026, макет /mnt/project-files/team-ship, Ильгиз «Утверждаю»):
//  1) after «Выложить» Хаким watches the site for 10 minutes: the shipped pages open, no new error on 2+ phones.
//     Bad → a red card in «Решить» with «Откатить сайт» (Vercel promotes the deployment that was live before).
//  2) once a week the pull requests of Claude older than 7 days: Claude brings each up to date with main (GitHub
//     «update branch»), builds its test link again, and the owner decides «Выложить» or «Закрыть».
// State lives in Хаким's settings (lm_admin_hakim_set merges top-level keys): ship_watch, stale_prs, stale_at.
// Nothing reaches the site by itself: only the owner's buttons. Not a Vercel function (the «_»).
import { amsterdamNow } from './_ga.js';
import { notify } from './_hakim.js';
import { svcRpc, svcUse } from './_svc_owner.js';
import { gh, ghJson, PROJECT, rpc, vc, vDeploy } from './_task_pr.js';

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
  const xs = stalePick(prs);
  for (const x of xs) {
    // GitHub merges main into the branch; 422 = a conflict, Claude has to do it by hand on the next review
    const r = await gh(`pulls/${x.n}/update-branch`, { method: 'PUT', body: '{}' }).catch(() => null);
    x.conf = !r || (r.status !== 202 && r.status !== 200);
    if (!x.conf) await vDeploy(x.br).catch(() => false);
    x.prev = branchUrl(x.br);
  }
  await save({ stale_prs: xs, stale_at: new Date().toISOString() });
  return `stale ${xs.length}`;
}

/** From api/push-tick.js after «prs». */
export async function shipCron(secret) {
  svcUse(secret);
  const s = await settings();
  if (!s) return 'no settings';
  const out = [await shipWatchTick(secret, s), await staleTick(s, amsterdamNow())].filter(Boolean);
  return out.join(', ') || 'quiet';
}

/**
 * POST /api/ask { op: 'site_ship', act: 'rollback'|'keep'|'close'|'drop', prs? } — the owner's buttons of step 7.
 * rollback: promote the deployment that was live before the ship; close: close old pull requests of Claude.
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
    await set({ stale_prs: (s.stale_prs || []).filter((x) => !gone.has(x.n)) });
    return res.status(200).json({ ok: true, closed });
  }
  return res.status(400).json({ error: 'act' });
}
