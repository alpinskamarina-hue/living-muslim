// «Отдать авторам» (27.12.2026): a question that already has an article makes it better, one task per article; such a task
// closes only when the files of the article changed.  node tests/unit-questions-plan.mjs
import assert from 'node:assert/strict';
const V = await import('../api/_voice.js');
const T = await import('../api/_task_check.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const art = (lang, slug, pair, o = {}) => ({ lang, slug, pair, title: slug, sha: `${slug}-1`, status: 'approved', ...o });
const rows = [art('en', 'qibla-direction', 'kibla'), art('ru', 'kibla', ''), art('ru', 'namaz', 'how-to-pray'), art('en', 'how-to-pray', ''), art('ru', 'net', '', { status: 'skip' })];
const arts = V.articleSet(rows);
const q = (id, o = {}) => ({ id, q: `Вопрос ${id}?`, q_en: `Question ${id}?`, why: 'почему', src: ['geo'], st: 'pick', ...o });
const picked = [q('q-261227-aaaaa'), q('q-261227-bbbbb'), q('q-261227-ccccc')];
const plan = [{ id: picked[0].id, article: '/blog/kibla' }, { id: picked[1].id, article: '/blog/kibla' }, { id: picked[2].id, article: '' }];

await ok('RU and EN of an article are one entry, whichever file names the pair; a skipped one is not there', () => {
  assert.deepEqual(arts.map((a) => a.pages.map((p) => p.p)), [['/blog/kibla', '/en/blog/qibla-direction'], ['/blog/namaz', '/en/blog/how-to-pray']]);
});
await ok('the plan keeps every question and drops an article that does not exist', async () => {
  const client = { messages: { create: async () => ({ usage: {}, content: [{ type: 'text', text: JSON.stringify({ list: [{ id: picked[0].id, article: '/blog/kibla' }, { id: picked[1].id, article: '/blog/made-up' }] }) }] }) } };
  assert.deepEqual((await V.planQuestions(client, picked, arts)).map((x) => x.article), ['/blog/kibla', '', '']);
});
const tasks = V.questionTasks(picked, plan, arts);
await ok('two questions on one article = one task «усилить»; the third = a new article', () => {
  assert.equal(tasks.length, 2);
  assert.match(tasks[0].t, /^Усилить вышедшую статью \/blog\/kibla и \/en\/blog\/qibla-direction, новую НЕ писать/);
  assert.match(tasks[0].t, /aaaaa.*bbbbb/s);
  assert.match(tasks[1].t, /^Новая статья под реальный вопрос.*question: q-261227-ccccc/s);
  assert.ok(Date.parse(tasks[1].due) > Date.parse(tasks[0].due));
});
await ok('«усилить» waits until both files changed', () => {
  const x = tasks[0];
  assert.ok(T.isUp(x)); assert.ok(!T.isUp(tasks[1]));
  assert.match(T.upState(x, rows).wait, /kibla и .*qibla-direction/);
  const one = rows.map((a) => (a.slug === 'kibla' ? { ...a, sha: 'new' } : a));
  assert.equal(T.upState(x, one).wait, 'ещё не изменилась: /en/blog/qibla-direction');
  assert.equal(T.upState(x, one.map((a) => (a.slug === 'qibla-direction' ? { ...a, sha: 'new' } : a))), null);
});
await ok("Рашид's own «Усилить /blog/…/» notes the version first, then waits", () => {
  const x = { to: 'blog', t: 'Усилить /blog/kibla/: блок «Коротко»' };
  const u = T.upState(x, rows);
  assert.deepEqual(u, { up: [{ p: '/blog/kibla', sha: 'kibla-1' }] });
  assert.ok(T.upState({ ...x, ...u }, rows).wait);
});
await ok('the owner gave them himself: Хадиджа moves the date, never takes them off', () => {
  assert.ok(T.hisTask(tasks[0]));
  const late = { ...tasks[0], st: 'took', due: new Date(Date.now() - 5 * 86400000).toISOString(), ext: 1 };
  assert.notEqual(T.ladderPass([late]).list[0].st, 'no');
});
await ok('send: tasks are saved first; «усилить» does not become a sent question', async () => {
  const real = globalThis.fetch; const calls = [];
  globalThis.fetch = async (u, o) => {
    const fn = String(u).split('/rpc/')[1]; const a = JSON.parse(o.body); calls.push([fn, a]);
    const r = { lm_bq_admin: picked, lm_blog_admin: { list: rows }, lm_rashid_state: { tasks: { list: [] } }, lm_bq_set: {} }[fn];
    return new Response(JSON.stringify(r ?? 1), { status: 200 });
  };
  const run = async (b) => { let out; await V.voiceOwner({ status: (c) => ({ json: (j) => { out = [c, j]; } }) }, b, 'tok', null); return out; };
  assert.deepEqual(await run({ act: 'vq_send' }), [400, { error: 'plan' }]);
  assert.equal((await run({ act: 'vq_send', plan: [{ id: picked[0].id, article: '/blog/x' }] }))[0], 409);
  assert.ok(!calls.some(([f]) => f === 'lm_bq_set'));
  assert.deepEqual(await run({ act: 'vq_send', plan }), [200, { sent: 3, up: 1, fresh: 1 }]);
  globalThis.fetch = real;
  const sets = calls.filter(([f]) => f === 'lm_bq_set').map(([, a]) => a.p_patch);
  assert.deepEqual(sets, [{ st: 'skip', src: ['geo', 'up'] }, { st: 'skip', src: ['geo', 'up'] }, { st: 'sent' }]);
  assert.ok(calls.findIndex(([f]) => /tasks_patch/.test(f)) < calls.findIndex(([f]) => f === 'lm_bq_set'));
});
console.log(`\n${n} ok`);
