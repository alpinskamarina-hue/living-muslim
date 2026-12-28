// Шаг 7: проверка после выкладки (shipVerdict, errAt), старые PR (stalePick, branchUrl), строка «Claude сделал N» у Хадиджи.
import assert from 'node:assert/strict';

globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '', json: async () => null });
const { errAt, shipVerdict, stalePick, branchUrl, STALE_DAYS } = await import('../api/_ship.js');
const { shipReady, onePush } = await import('../api/_khadija.js');
let ok = 0;
const t = (name, fn) => { fn(); ok++; console.log('ok', name); };

t('errAt читает «DD.MM HH:MI» по UTC', () => {
  assert.equal(errAt('20.12 14:12', 2026), Date.UTC(2026, 11, 20, 14, 12));
  assert.equal(errAt('', 2026), 0);
});
const w = { at: '2026-12-20T14:10:00.000Z' };
t('старая ошибка и ошибка у одного телефона не считаются', () => {
  const v = shipVerdict(w, [{ msg: 'old', first: '20.12 13:00', phones: 9 }, { msg: 'one', first: '20.12 14:15', phones: 1 }], [{ path: '/', ok: true }]);
  assert.equal(v.ok, true);
});
t('новая ошибка на 2+ телефонах = плохо', () => {
  const v = shipVerdict(w, [{ msg: 'TypeError x', path: '/halal', first: '20.12 14:15', phones: 5 }], [{ path: '/', ok: true }]);
  assert.equal(v.ok, false);
  assert.match(v.lines[0], /5 телефонов на \/halal/);
});
t('страница не открывается = плохо', () => {
  const v = shipVerdict(w, [], [{ path: '/blog/x/', ok: false, status: 500 }]);
  assert.deepEqual(v.lines, ['/blog/x/ не открывается (500)']);
});
const now = Date.parse('2026-12-21T06:00:00Z');
const pr = (n, ref, days, state = 'open') => ({ number: n, state, title: `PR ${n}`, created_at: new Date(now - days * 86400000).toISOString(), html_url: `u${n}`, head: { ref } });
t(`старые PR: только claude/, открытые, старше ${STALE_DAYS} дней`, () => {
  const xs = stalePick([pr(52, 'claude/a', 28), pr(53, 'feature/b', 30), pr(54, 'claude/c', 3), pr(55, 'claude/d', 20, 'closed')], now);
  assert.deepEqual(xs.map((x) => x.n), [52]);
});
t('ссылка ветки как у Vercel', () => {
  assert.equal(branchUrl('claude/project-thread-31jelr'), 'https://living-muslim-git-claude-project-thread-31jelr-habibi9.vercel.app');
});
t('shipReady: только готовые без замечания и открытые', () => {
  assert.equal(shipReady([
    { st: 'took', pr: { st: 'ready' } }, { st: 'took', pr: { st: 'ready', note: 'x' } }, { st: 'done', pr: { st: 'ready' } }, { st: 'ok', pr: { st: 'build' } },
  ]), 1);
});
t('пуш утром и вечером несёт «Claude сделал N»', () => {
  assert.match(onePush('am', {}, 0, { n: 0, ship: 3 }), /Claude сделал 3: «Выложить все»/);
  assert.match(onePush('pm', {}, 0, { n: 0, ship: 2 }), /Claude сделал 2/);
  assert.doesNotMatch(onePush('pm', {}, 0, { n: 0 }), /Claude сделал/);
});

// «Старые заготовки» (28.12.2026): что нельзя выложить, уходит Claude задачей и возвращается само.
const { staleLook, stalePrep, staleTick, staleWatch, siteShip } = await import('../api/_ship.js');
const { taskShip } = await import('../api/_task_pr.js');
const { svcUse } = await import('../api/_svc_owner.js');
const ta = async (name, fn) => { await fn(); ok++; console.log('ok', name); };
const X = { n: 52, t: 'С возвращением', at: '2026-11-23T08:00:00Z', br: 'claude/a', url: 'u', conf: true, prev: 'old' };
const P = (o = {}) => ({ number: 52, state: 'open', merged: false, mergeable: true, created_at: X.at, body: 'Текст', head: { sha: 's2', ref: 'claude/a' }, ...o });
const link = async () => ({ url: 'https://new' }), building = async () => ({ url: '' });
await ta('staleLook: слитый и закрытый уходят, конфликт снимает галочку, пока GitHub считает — ничего', async () => {
  assert.equal(await staleLook(X, P({ merged: true }), link), null);
  assert.equal(await staleLook(X, P({ state: 'closed' }), link), null);
  assert.equal((await staleLook({ ...X, conf: false }, P({ mergeable: false }), link)).conf, true);
  assert.equal(await staleLook(X, P({ mergeable: null }), link), X);
  assert.equal(await staleLook(X, P({ mergeable: false }), link), X);
});
await ta('staleLook: готово только с тестовой ссылкой; новый конфликт возвращает «Подготовить»', async () => {
  const p = { ...X, prep: '2026-12-28T08:00:00Z', tid: 'p52-x' };
  assert.equal(await staleLook(p, P(), building), p);
  const y = await staleLook(p, P(), link);
  assert.ok(y.ready && !y.conf && y.prev === 'https://new' && y.sha === 's2');
  assert.equal(await staleLook(y, P(), link), y);
  const z = await staleLook(y, P({ mergeable: false }), link);
  assert.ok(z.conf && !z.ready && !z.prep);
});
// сервер: GitHub, Vercel и база сыграны здесь
process.env.GITHUB_TOKEN = 'g'; process.env.VERCEL_TOKEN = 'v';
let S, pulls, tasks, added, patched, bodies, merges, base405;
const reset = (list, ps) => { S = { stale_prs: list }; pulls = ps; tasks = []; added = []; patched = {}; bodies = {}; merges = []; base405 = 0; };
globalThis.fetch = async (url, o = {}) => {
  const u = String(url), b = o.body ? JSON.parse(o.body) : {};
  const J = (v, st = 200) => new Response(JSON.stringify(v), { status: st });
  if (u.includes('lm_is_admin')) return J(true);
  if (u.includes('lm_tasks_patch')) { added.push(...b.p_add); assert.equal(b.p_del.length, 0); Object.assign(patched, b.p_patch); return J(1); }
  if (u.includes('lm_rashid_state')) return J({ tasks: { list: tasks } });
  if (u.includes('lm_admin_hakim_set') || JSON.stringify(b).includes('lm_admin_hakim_set')) { const p = b.p_settings || b.p_args?.p_settings || {}; Object.assign(S, p); return J({ ...S }); }
  const m = u.match(/pulls\/(\d+)(\/merge|\/update-branch)?$/);
  if (m) {
    const n = Number(m[1]);
    if (m[2] === '/merge') { merges.push(n); if (base405-- > 0) return J({ message: 'Base branch was modified' }, 405); return J({ merged: true }); }
    if (m[2]) return J({}, 422);
    if (o.method === 'PATCH') { if (b.body) bodies[n] = b.body; if (b.state) pulls[n].state = b.state; return J({}); }
    return pulls[n] ? J(pulls[n]) : J({}, 404);
  }
  if (u.includes('/pulls?')) return J(Object.values(pulls));
  if (u.includes('/v6/deployments')) return J({ deployments: [{ url: 'prev.vercel.app', state: 'READY' }] });
  return J({});
};
const res = () => ({ code: 0, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } });
await ta('«Подготовить»: одна задача Claude, второе нажатие новой не даёт', async () => {
  reset([X], {});
  let r = res(); await siteShip(r, { act: 'prep', prs: [52, 999] }, 'jwt');
  assert.equal(r.code, 200); assert.equal(added.length, 1);
  assert.ok(added[0].code && added[0].st === 'took' && added[0].to === 'hakim' && /#52/.test(added[0].why));
  assert.equal(S.stale_prs[0].tid, added[0].id);
  r = res(); await siteShip(r, { act: 'prep', prs: [52] }, 'jwt'); assert.equal(added.length, 1);
});
await ta('«Подготовить» на уже выложенном: просто уходит с карточки, задачи нет', async () => {
  reset([X], { 52: P({ state: 'closed', merged: true }) });
  const r = res(); await siteShip(r, { act: 'prep', prs: [52] }, 'jwt');
  assert.equal(r.code, 200); assert.equal(added.length, 0); assert.equal(S.stale_prs.length, 0);
});
await ta('«Подготовить» не обещает, если задача не записалась', async () => {
  const f = globalThis.fetch, e = console.error; console.error = () => {};
  globalThis.fetch = async (u, o) => (String(u).includes('lm_tasks_patch') ? new Response('x', { status: 500 }) : f(u, o));
  assert.equal(await stalePrep([X], [52], 'jwt'), null);
  globalThis.fetch = f; console.error = e;
});
await ta('«Выложить» при конфликте: старая заготовка уходит Claude сама, новая получает замечание', async () => {
  reset([{ ...X, conf: false }], { 52: P({ mergeable: false }), 60: P({ number: 60, mergeable: false, body: '<!-- lm-tasks ["a"] -->' }) });
  tasks = [{ id: 'a', st: 'took', pr: { n: 60, st: 'ready' } }];
  const r = res(); await taskShip(r, { prs: [52, 60] }, 'jwt');
  assert.deepEqual(r.body.merged, []); assert.equal(merges.length, 0);
  assert.ok(r.body.failed.every((f) => f.prep && /Передал Claude/.test(f.why)));
  assert.equal(added.length, 1); assert.ok(S.stale_prs[0].prep && S.stale_prs[0].conf);
  assert.match(patched.a.pr.note, /^Соединить с сайтом/);
});
await ta('405 сразу после прошлой выкладки — ещё не конфликт: повтор', async () => {
  reset([{ ...X, conf: false }], { 52: P() }); base405 = 1;
  const r = res(); await taskShip(r, { prs: [52] }, 'jwt');
  assert.deepEqual(r.body.merged, [52]); assert.equal(merges.length, 2); assert.equal(S.stale_prs.length, 0);
});
await ta('«Закрыть» снимает задачу с Claude', async () => {
  reset([{ ...X, prep: 'x', tid: 'p52-x' }], { 52: P() });
  const r = res(); await siteShip(r, { act: 'close', prs: [52] }, 'jwt');
  assert.equal(pulls[52].state, 'closed'); assert.equal(patched['p52-x'].st, 'no'); assert.equal(S.stale_prs.length, 0);
});
await ta('каждые 5 минут: слитые уходят, готовое возвращается, задача связана с PR', async () => {
  svcUse('sec');
  reset([{ ...X, prep: '2026-12-28T08:00:00Z', tid: 'p52-x' }, { ...X, n: 100 }], { 52: P({ body: 'Текст\n<!-- lm-tasks {"old":{"did":["б"]}} -->' }), 100: P({ number: 100, state: 'closed', merged: true }) });
  assert.equal(await staleWatch(S, 1), '');
  await staleWatch({ ...S }, 3);
  assert.deepEqual(S.stale_prs.map((x) => x.n), [52]);
  assert.ok(S.stale_prs[0].ready && !S.stale_prs[0].conf && S.stale_prs[0].prev === 'https://prev.vercel.app');
  assert.match(bodies[52], /^Текст/); assert.match(bodies[52], /"p52-x"/); assert.match(bodies[52], /"old"/); assert.equal(bodies[52].match(/lm-tasks/g).length, 1);
});
await ta('понедельник не забывает, что уже отдано Claude', async () => {
  reset([{ ...X, prep: '2026-12-28T08:00:00Z', tid: 'p52-x' }], { 52: P() });
  await staleTick({ ...S }, { dow: 0, hh: 7 });
  assert.equal(S.stale_prs[0].tid, 'p52-x'); assert.equal(S.stale_prs[0].conf, true);
});
console.log(`Всё прошло: ${ok}/18`);
