// «Обращения» закрываются сами, когда исправление на сайте (api/_fb_live.js, 27.12.2026). GitHub and Supabase are fakes.
// Run: node tests/unit-fb-live.mjs
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
process.env.VERCEL_GIT_COMMIT_SHA = 'live';
const pr = (number, title, body, x = {}) => ({ number, title, body, merged_at: '2026-12-27T11:40:42Z', merge_commit_sha: `m${number}`, ...x });
let prs = [], onSite = new Set(), calls = [], db = {};
global.fetch = async (url, o = {}) => {
  const u = String(url);
  const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s });
  if (u.includes('/pulls?')) return J(prs);
  const c = u.match(/compare\/(\w+)\.\.\.live/);
  if (c) return J({ status: onSite.has(c[1]) ? 'ahead' : 'behind' });
  if (u.includes('/rpc/lm_fb_live')) {
    const b = JSON.parse(o.body);
    calls.push(b);
    const r = b.p_items.filter((i) => db[i.id] && i.pr > (db[i.id].ship || 0));
    if (b.p_go) for (const i of r) Object.assign(db[i.id], { ship: i.pr, st: 'done' });
    return J(r);
  }
  return J({}, 404);
};
const { prFeedback, fbLiveCron } = await import('../api/_fb_live.js');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('1. Номер обращения в PR');
check(eq(prFeedback('Книги', 'Обращение №12: в «Книгах» планка'), [12]), 'строка «Обращение №12:» (как в PR 511)');
check(eq(prFeedback('Книги (обращение №12)', ''), [12]), 'в заголовке');
check(eq(prFeedback('x', 'текст\n<!-- lm-fb 12, 15 -->'), [12, 15]), 'скрытая строка, два номера');
check(eq(prFeedback('Починка (обращения №3, №4 и 5)', null), [3, 4, 5]), 'несколько в заголовке');
check(eq(prFeedback('«Обращения»: новость один раз (#507)', 'Причина найдена в обращении №8, но это пример.\n12 проверок'), []), 'упоминание в тексте не закрывает');

console.log('2. Круг');
prs = [pr(511, 'Книги', 'Обращение №12: …'), pr(520, 'Другое', '<!-- lm-fb 13 -->', { merged_at: null }), pr(521, 'Чат', '<!-- lm-fb 14 -->')];
db = { 12: { st: 'plan' }, 13: { st: 'new' }, 14: { st: 'new' } };
check(await fbLiveCron('s', 4) === 'skip', 'не в свою минуту');
check((await fbLiveCron('s', 3)).startsWith('waiting') && db[12].st === 'plan', 'слито, но не на сайте: ждём');
onSite.add('m511');
check(await fbLiveCron('s', 8) === 'closed №12', 'на сайте: закрыто только №12');
check(db[13].st === 'new' && db[14].st === 'new', 'не слитое и не вышедшее не тронуты');
db[12].st = 'new'; // «Вернуть»
await fbLiveCron('s', 13);
check(db[12].st === 'new', '«Вернуть» тем же PR не отменяется');
prs = [];
calls = [];
check(await fbLiveCron('s', 18) === 'nothing' && !calls.length, 'нет номеров: в базу не ходим');
console.log(fails ? `\n${fails} не прошло` : '\nВсё прошло');
process.exit(fails ? 1 : 0);
