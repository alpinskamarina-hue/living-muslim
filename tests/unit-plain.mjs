// «Понятные карточки» (28.12.2026, макет clear-cards): names instead of ids, no jargon, a second try, the text of the
// assistant when the model fails, tidying goes away by itself. node tests/unit-plain.mjs
import assert from 'node:assert/strict';
const { plainBad, named, humOf, plainKey, tidyOf, urlIn, plainSrc } = await import('../src/plainRules.js');
const { plainPass, plainCut } = await import('../api/_plain.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const iso = new Date().toISOString();
const arts = [{ lang: 'ru', slug: 'kak-chitat-namaz', title: 'Как читать намаз: пошагово' }];
const five = { id: 'r53nkev', to: 'blog', st: 'took', t: '5 тем для статей', at: iso };
const dua = { id: 'w2026-12-14-0', to: 'blog', st: 'done', t: 'Статья «Дуа за умершего»', at: iso };
const abc = { id: 'hmxvunuaysxg', to: 'hakim', st: 'done', t: 'Проверить движки', at: iso };
const card = { id: 'c1', to: 'owner', from: 'week:2026-12-28', st: 'ok', at: iso, t: 'Закрыть задачи w2026-12-14-0 и r53nkev. Пятую тему из r53nkev («how to start praying salah as a beginner») не писать заново, а закрыть усилением /blog/kak-chitat-namaz/ (совет уже был).' };
const good = { q: 'Закрой две задачи для блога, нажми «Сделал»', p: '«Дуа за умершего» готова, «5 тем для статей» почти вся.', no: 'задачи повисят в списке', done: ['«Дуа за умершего» готова'], yes: 'Сделал', nope: 'Не надо', link: 'none', link_text: '', first: 'yes' };
const client = (...answers) => { const calls = []; return { calls, messages: { create: async (p) => { calls.push(p); const a = answers[Math.min(calls.length, answers.length) - 1]; if (a instanceof Error) throw a; return { content: [{ type: 'tool_use', name: 'card', id: 't', input: a }] }; } } }; };
const run = (list, c) => plainPass(list, { client: c, arts: async () => arts });

await ok('ids and addresses become names, also an id without digits', () => {
  const t = named(card.t, [five, dua, abc], arts);
  assert.ok(!/w2026|r53nkev|\/blog\//.test(t), t); assert.match(t, /Дуа за умершего/); assert.match(t, /Как читать намаз/);
  assert.equal(named('передать в задачу hmxvunuaysxg.', [abc]), 'передать в задачу «Проверить движки».');
  assert.ok(!/5f0320c|#352/.test(named('на версии 5f0320c, сверить с #352', [])));
});
await ok('real plain words pass, the real old cards do not', () => {
  for (const q of ['Посмотри 2 уведомления в Facebook', 'Включи уведомления Штаба на телефоне', 'Одобрить посты на 28.12–3.01?', 'Проверь вход на github.com']) assert.equal(plainBad({ q }, ''), '', q);
  assert.equal(plainBad({ q: 'Платить AlternativeTo за быструю проверку?' }, 'карточка AlternativeTo'), '');
  for (const q of [card.t.slice(0, 60), 'Открыть Vercel и найти ошибки', 'Проверь sitemap', 'Закрой задачу r53nkev', 'Посмотри /blog/kak-chitat-namaz/', 'Нажми Get it reviewed sooner', 'Сделай deploy']) assert.notEqual(plainBad({ q }, 'Get'), '', q);
  assert.notEqual(plainBad({ q: 'а'.repeat(90) }), '');
});
await ok('a bad answer goes back with the reason; then the words are saved, «Сделал» closes the open one too', async () => {
  const c = client({ ...good, q: 'Закрыть r53nkev' }, good);
  const [x] = await run([card, five, dua], c);
  assert.equal(c.calls.length, 2); assert.match(JSON.stringify(c.calls[1].messages[2]), /номер вместо названия/);
  assert.equal(x.hum.q, good.q); assert.deepEqual(x.hum.closes, ['r53nkev']); assert.equal(humOf(x), x.hum); assert.equal(x.t, card.t);
  const again = client(good); await run([x, five, dua], again); assert.equal(again.calls.length, 0);
  assert.equal(humOf({ ...x, t: 'другой текст' }), null);
});
await ok('two bad answers → the cut text with names; no model or an error → written later, nothing breaks', async () => {
  const [x] = await run([card, five, dua], client({ ...good, q: 'Vercel' }));
  assert.ok(!/r53nkev|w2026/.test(x.hum.q)); assert.ok(x.hum.q.length <= 80);
  const list = [card, five, dua];
  assert.deepEqual(await run(list, null), list);
  const err = console.error; console.error = () => {}; assert.deepEqual(await run(list, client(new Error('529'))), list); console.error = err;
});
await ok('all named tasks closed → goes away by itself, unless he took it back', async () => {
  const c = client(good);
  const [x] = await run([card, { ...five, st: 'done' }, dua], c);
  assert.equal(x.st, 'done'); assert.equal(x.kd.k, 'tidy'); assert.equal(c.calls.length, 0);
  assert.equal((await run([{ ...card, own: true }, { ...five, st: 'done' }, dua], c))[0].st, 'ok');
  assert.equal(tidyOf({ ...card, t: 'Закрыть вход в Brevo r53nkev' }, [five]), null);
});
await ok('the tasks of the others are not touched; a question of Claude is', async () => {
  const c = client(good);
  const q = { ...five, id: 'q1', ask: { q: 'Собрать PR #12 в main?', by: 'Claude', opts: ['Да', 'Нет'], at: iso } };
  const out = await run([five, q], c);
  assert.equal(out[0], five); assert.equal(c.calls.length, 1); assert.equal(out[1].hum.of, plainKey(plainSrc(q)));
});
await ok('a stranger’s link never becomes a button', () => {
  assert.equal(urlIn('нажми https://brevo.com.evil.io/x и https://app.brevo.com'), '');
  assert.equal(urlIn('на https://github.com/settings/security-log.'), 'https://github.com/settings/security-log');
  assert.equal(urlIn('https://github.com@evil.io/'), '');
});
await ok('the cut text is never empty', () => { for (const t of ['Да', card.t, 'a'.repeat(500)]) assert.ok(plainCut({ t }, [], []).q); });
console.log(`\n${n} ok`);
