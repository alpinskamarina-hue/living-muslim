// «Готово = проверено» (20.12.2026): dates by kind, the check of the site, «частично» split, the deadline ladder.
// node tests/unit-team-done.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { DUE, taskKind, dueFor, partialAns, pathOf, checkOne, ladderPass, taskCheckTick, redoText } = await import('../api/_task_check.js');

let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const H = 3600000; const DAY = 24 * H;
const now = Date.parse('2026-12-20T10:00:00Z');
const iso = (t) => new Date(t).toISOString();

await ok('kind of a task', () => {
  assert.equal(taskKind({ to: 'blog', t: 'Статья про дуа' }), 'page');
  assert.equal(taskKind({ to: 'safir', t: 'Пост про азкар', item: 14 }), 'post');
  assert.equal(taskKind({ to: 'hakim', t: 'Рашид: нужен код. …' }), 'code');
  assert.equal(taskKind({ to: 'katiba', t: 'Подготовь пост', code: true }), 'code');
  assert.equal(taskKind({ to: 'amin', t: 'Ответь', mail: 3 }), 'mail');
  assert.equal(taskKind({ to: 'rashid', t: 'Связать ссылками /quran/2' }), 'links');
  assert.equal(taskKind({ to: 'katiba', t: 'Книга недели' }), 'answer');
});
await ok('the date: sent + days of the kind, never in the past for an old task', () => {
  const fresh = { to: 'hakim', t: 'нужен код', sent: iso(now) };
  assert.equal(Date.parse(dueFor(fresh, now)), now + DUE.code * DAY);
  const old = { to: 'blog', t: 'статья', sent: iso(now - 13 * DAY) };
  assert.equal(Date.parse(dueFor(old, now)), now + DAY);
});
await ok('«частично» / «не умею» are not «done»', () => {
  for (const s of ['Частично: посты просмотрел', '**Частично:** …', 'Нет, этого я пока не умею', 'Пока не видно: данных нет', 'Нет, дописывать замечания я не умею']) assert.ok(partialAns(s), s);
  for (const s of ['Да, текст готов', 'Сделал: пост в плане на 20 декабря', 'Нетрудно: вот план']) assert.ok(!partialAns(s), s);
});
await ok('page path from url or text', () => {
  assert.equal(pathOf({ url: 'https://living-muslim.app/blog/dua/' }), '/blog/dua/');
  assert.equal(pathOf({ t: 'Статья вышла: https://living-muslim.app/en/blog/first-umrah-checklist' }), '/en/blog/first-umrah-checklist');
  assert.equal(pathOf({ t: 'без ссылки' }), '');
});

const realFetch = globalThis.fetch;
await ok('page: opens and is in sitemap → ok; not in sitemap → fail', async () => {
  globalThis.fetch = async (u) => {
    if (String(u).endsWith('/sitemap.xml')) return new Response('<loc>https://living-muslim.app/blog/dua</loc>', { status: 200 });
    if (String(u).endsWith('/blog/dua')) return new Response('ok', { status: 200 });
    return new Response('no', { status: 404 });
  };
  assert.deepEqual((await checkOne({ to: 'blog', t: 'x', url: '/blog/dua' }, {})).ok, true);
  const r = await checkOne({ to: 'blog', t: 'x', url: '/blog/none' }, {});
  assert.equal(r.ok, false); assert.match(r.why, /404/);
  globalThis.fetch = realFetch;
});
await ok('post: a link in every network of it, else what is missing', async () => {
  const ctx = { safir: [{ id: 14, status: 'out', plats: ['tg', 'fb', 'yt'], pub: { tg: { url: 't.me/x' }, fb: { id: '1' } } }, { id: 15, status: 'script', plats: ['tg'] }] };
  const r = await checkOne({ to: 'safir', t: 'пост', item: 14 }, ctx);
  assert.equal(r.ok, false); assert.match(r.why, /YouTube/);
  assert.equal(await checkOne({ to: 'safir', t: 'пост', item: 15 }, ctx), null);
  ctx.safir[0].pub.yt = { id: 'v' };
  assert.equal((await checkOne({ to: 'safir', t: 'пост', item: 14 }, ctx)).ok, true);
});
await ok('ladder: on the date redo 1, +1 day redo 2, +2 days Хадиджа gives 2 days more, then takes it off', () => {
  const base = { id: 'a', to: 'katiba', t: 'Книга недели', st: 'took', at: iso(now - 5 * DAY), sent: iso(now - 5 * DAY) };
  let p = ladderPass([{ ...base, due: iso(now - H) }], now);
  assert.equal(p.list[0].lad, 1); assert.equal(p.list[0].redo, 1);
  p = ladderPass([{ ...base, due: iso(now - DAY - H), lad: 1 }], now);
  assert.equal(p.list[0].lad, 2); assert.equal(p.list[0].redo, 2);
  p = ladderPass([{ ...base, due: iso(now - 2 * DAY - H), lad: 2 }], now);
  assert.equal(p.list[0].ask, undefined); assert.equal(p.list[0].ext, 1); assert.equal(p.list[0].kd.k, 'ext'); assert.equal(p.list[0].st, 'took');
  assert.equal(Date.parse(p.list[0].due), now + 2 * DAY);
  assert.deepEqual(p.self, ['a']);
  assert.equal(ladderPass(p.list, now + H).self.length, 0);
  // not done again → off, told in the evening
  const q = ladderPass(p.list, now + 3 * DAY + H).list[0];
  assert.equal(q.st, 'no'); assert.equal(q.kd.k, 'drop'); assert.equal(q.kd.was.st, 'took');
  // not on owner tasks, drafts, put-off ones
  assert.equal(ladderPass([{ ...base, to: 'owner', due: iso(now - 3 * DAY) }], now).list[0].lad, undefined);
  assert.equal(ladderPass([{ ...base, st: 'new' }], now).list[0].due, undefined);
  assert.equal(ladderPass([{ ...base, due: iso(now - 3 * DAY), later: iso(now + DAY) }], now).list[0].lad, undefined);
  // a task without a date gets one, not late at once
  const g = ladderPass([{ ...base, due: undefined }], now).list[0];
  assert.ok(Date.parse(g.due) > now); assert.equal(g.lad, undefined);
  assert.match(redoText({ redo: 2, due: iso(now) }), /СОСЕДУ/);
});
await ok('the 5-minute pass: checks a page, splits «частично», saves on the fresh list, a late task is not a card', async () => {
  const list = [
    { id: 'p1', to: 'rashid', t: 'Статья', url: '/blog/dua', st: 'took', at: iso(now - DAY), sent: iso(now - DAY), due: iso(Date.now() + DAY), proof: { st: 'wait', at: '' } },
    { id: 's1', to: 'safir', t: 'Проверить соцсети', st: 'done', at: iso(Date.now() - DAY), done: iso(Date.now() - H), ans: 'Частично: Telegram проверил, Instagram править не могу' },
    { id: 'l1', to: 'katiba', t: 'Книга', st: 'took', at: iso(Date.now() - 9 * DAY), sent: iso(Date.now() - 9 * DAY), due: iso(Date.now() - 3 * DAY), lad: 2 },
  ];
  let saved = null; const pushes = [];
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.includes('/rpc/lm_rashid_recent')) return new Response(JSON.stringify({ tasks: { list } }), { status: 200 });
    if (u.includes('/rpc/lm_tasks_patch')) return new Response('{}', { status: 404 }); // before team-runs.sql: the whole list
    if (u.includes('/rpc/lm_rashid_save')) { saved = JSON.parse(o.body).p_kv[0].v.list; return new Response('null', { status: 200 }); }
    if (u.endsWith('/sitemap.xml')) return new Response('<loc>https://living-muslim.app/blog/dua</loc>', { status: 200 });
    if (u.endsWith('/blog/dua')) return new Response('ok', { status: 200 });
    if (u.includes('/rpc/')) { pushes.push(u); return new Response('[]', { status: 200 }); }
    return new Response('', { status: 404 });
  };
  const client = { messages: { create: async () => ({ content: [{ type: 'tool_use', input: { done: 'Telegram проверен', rest: 'Поправить подпись в Instagram вручную', who: 'owner' } }] }) } };
  const r = await taskCheckTick('s', client);
  globalThis.fetch = realFetch;
  assert.ok(saved, r);
  const p1 = saved.find((y) => y.id === 'p1');
  assert.equal(p1.st, 'done'); assert.equal(p1.proof.st, 'ok');
  const s1 = saved.find((y) => y.id === 's1');
  assert.equal(s1.proof.st, 'part');
  const rest = saved.find((y) => y.parent === 's1');
  assert.equal(rest.to, 'owner'); assert.equal(rest.st, 'ok'); assert.match(rest.t, /Instagram/);
  const l1 = saved.find((y) => y.id === 'l1');
  assert.equal(l1.ask, undefined); assert.equal(l1.kd.k, 'ext');
  assert.ok(!pushes.some((u) => /lm_kh_add/.test(u)), 'no card and no push to the owner about a late task');
});
await ok('src/teamTasks.ts has the same days and kinds', () => {
  const s = readFileSync(new URL('../src/teamTasks.ts', import.meta.url), 'utf8');
  assert.ok(s.includes("TK_DUE: Record<TkKind, number> = { page: 2, post: 1, news: 1, mail: 1, code: 3, links: 2, answer: 1 }"));
  assert.deepEqual(DUE, { page: 2, post: 1, news: 1, mail: 1, code: 3, links: 2, answer: 1 });
});
console.log(`\n${n} ok`);
