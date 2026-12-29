// «Почему у Рашида 31 решение» (23.12.2026): technical work does not go to Ильгиз; an article written for a question of the
// week closes its task by itself; an article that waits for its day does not become «срок прошёл».
// node tests/unit-owner-pile.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { techWork, articlePages, articlesPass, ladderPass, splitPartial } = await import('../api/_task_check.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const DAY = 86400000;
const now = Date.now();
const iso = (t) => new Date(t).toISOString();

await ok('technical work is told from what only the owner can do', () => {
  for (const t of ['Открыть Vercel → Logs, найти запросы 504', 'Открыть отчёт «Страницы» в Search Console и прислать список', 'Проверить, в каком разделе меню лежит полка «Книги»', 'Запустить проверку по 12 запросам в Treg', 'Посмотреть логи сервера']) assert.ok(techWork(t), t);
  for (const t of ['Зайди в Brevo: смени пароль и включи двойную защиту', 'Проверить, запрашивал ли код ты сам, на https://github.com/settings/security-log', 'Посмотреть сумму и решить, стоит ли платить', 'Поправить подпись в Instagram вручную', 'Найти аналоги приложения', 'Утвердить план недели']) assert.ok(!techWork(t), t);
});
await ok('the rest of «частично»: technical → Хаким even when the model says owner', async () => {
  const client = (rest) => ({ messages: { create: async () => ({ content: [{ type: 'tool_use', name: 'split', input: { done: 'x', rest, who: 'owner' } }] }) } });
  assert.equal((await splitPartial(client('Открыть Vercel и проверить ключи'), { to: 'hakim', t: 'a', ans: 'Частично' })).who, 'hakim');
  assert.equal((await splitPartial(client('Сменить пароль GitHub'), { to: 'hakim', t: 'a', ans: 'Частично' })).who, 'owner');
});
const qs = [{ id: 'q-261217-aaaaa', slug: 'sura', slug_en: 'surah' }, { id: 'q-261217-bbbbb', slug: 'budet', slug_en: '' }];
const task = (id, q, o = {}) => ({ id, to: 'blog', st: 'took', t: `Новая статья. В шапке поставь question: ${q}. Голос автора…`, at: iso(now - 6 * DAY), due: iso(now - 3 * DAY), lad: 3, ask: { q: 'Срок прошёл', kind: 'due', at: iso(now) }, ...o });
await ok('the pages of an article by its question id', () => {
  assert.deepEqual(articlePages(task('a', 'q-261217-aaaaa'), qs), ['/blog/sura', '/en/blog/surah']);
  assert.deepEqual(articlePages(task('a', 'q-261217-zzzzz'), qs), []);
  assert.deepEqual(articlePages({ to: 'hakim', t: 'q-261217-aaaaa' }, qs), []);
});
await ok('out → closed with proof, the card goes; waits for its day → no card; not written → the card stays', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => {
    u = String(u);
    if (u.endsWith('/sitemap.xml')) return new Response('https://living-muslim.app/blog/sura https://living-muslim.app/en/blog/surah', { status: 200 });
    return new Response('', { status: /\/(sura|surah)$/.test(u) ? 200 : 404 });
  };
  const own = task('d', 'q-261217-aaaaa', { ask: { q: 'Другой вопрос Claude', at: iso(now) } });
  const out = await articlesPass([task('a', 'q-261217-aaaaa'), task('b', 'q-261217-bbbbb'), task('c', 'q-261217-zzzzz'), own], qs, {}, now);
  globalThis.fetch = real;
  assert.equal(out[0].st, 'done'); assert.equal(out[0].proof.st, 'ok'); assert.equal(out[0].ask, null);
  assert.equal(out[1].st, 'took'); assert.equal(out[1].ask, null); assert.ok(Date.parse(out[1].due) > now);
  assert.equal(ladderPass([out[1]], now).self.length, 0);
  assert.ok(out[2].ask); assert.deepEqual(out[3], own);
});
await ok('«Решить»: each card is of its own assistant, not all of Рашид', () => {
  const a = readFileSync(new URL('../src/components/AdminRashid.tsx', import.meta.url), 'utf8');
  assert.match(a, /rs-q-\$\{x\.id\}`, agent: cardOf\(x\.to\)/);
  assert.match(readFileSync(new URL('../src/components/OwnerHQ.tsx', import.meta.url), 'utf8'), /agent: c\.agent \?\? 'rashid'/);
});
console.log(`\n${n} ok`);
