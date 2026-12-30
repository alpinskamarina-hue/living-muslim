// Карточка задачи сама показывает, где работа Claude (api/_task_pr.js, 09.12.2026). GitHub and Supabase are fakes.
// Run: node tests/unit-task-pr.mjs
delete process.env.GITHUB_TOKEN;
process.env.VERSEL_TOKEN = 'vt';
let built = [];
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const iso = (m) => new Date(Date.now() - m * 60000).toISOString();
let list = [
  { id: 'a1', to: 'hakim', t: 'Рамадан 2027 EN', st: 'took', code: true, at: iso(700), from: 'rashid' },
  { id: 'a2', to: 'hakim', t: 'Коран 96', st: 'ok', at: iso(700), from: 'rashid' },
  { id: 'a3', to: 'hakim', t: 'чужая', st: 'took', code: true, at: iso(700), from: 'rashid' },
];
let pr = { number: 259, state: 'open', merged_at: null, html_url: 'https://github.com/x/pull/259', created_at: iso(60), head: { ref: 'claude/hakim-fix', sha: 'aaa' }, merge_commit_sha: 'mmm',
  body: 'текст\n<!-- lm-tasks {"a1":{"did":["Блок In short"],"path":"/en/ramadan-2027"},"a2":["Iqra в title"],"zz":[]} -->' };
let preview = '';
let pushes = 0;
process.env.VERCEL_GIT_COMMIT_SHA = 'live1';
global.fetch = async (url, o = {}) => {
  const u = String(url);
  const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s });
  if (u.includes('/rpc/lm_rashid_recent')) return J({ cfg: { hired: true }, tasks: { list } });
  if (u.includes('/rpc/lm_rashid_save')) { list = JSON.parse(o.body).p_kv[0].v.list; return J(null); }
  if (u.includes('/rpc/lm_hakim_targets')) { pushes++; return J(null); }
  if (u.includes('/pulls?state=all')) return J([pr]);
  if (u.includes('api.vercel.com/v6/deployments')) return J({ deployments: preview ? [{ url: preview.replace('https://', ''), state: 'READY' }] : [] });
  if (u.includes('api.vercel.com/v13/deployments')) { built.push(JSON.parse(o.body)); return J({ id: 'dpl' }); }
  if (u.includes('/compare/mmm...live1')) return J({ status: 'ahead' });
  return J({}, 404);
};
const M = await import('../api/_task_pr.js');
const get = (id) => list.find((x) => x.id === id);

console.log('1. Скрытая строка в описании PR');
check(Object.keys(M.prTasks(pr.body)).join() === 'a1,a2,zz', 'id задач читаются');
check(M.prTasks('нет строки') && !Object.keys(M.prTasks('нет')).length, 'без строки — пусто');

console.log('2. Ссылка ещё собирается');
check(await M.taskPrCron('s', 0) === 'skip', 'не в свою минуту — пропуск');
await M.taskPrCron('s', 1);
check(get('a1').pr?.st === 'build' && get('a1').pr.did[0] === 'Блок In short', 'a1: build, что сделано записано');
check(get('a2').st === 'took' && get('a2').pr?.st === 'build', 'a2 из «Ждёт» стал «Взял»');
check(!get('a3').pr, 'a3 не тронут');
check(built.length === 1 && built[0].gitSource.ref === 'claude/hakim-fix' && !built[0].target, 'ссылки нет 10 минут → Vercel собирает ветку сам, один раз');
await M.taskPrCron('s', 1);
check(built.length === 1, 'второй раз не просит');

console.log('3. Тестовая ссылка готова → «Проверь» и одно сообщение');
preview = 'https://lm-git-x.vercel.app';
await M.taskPrCron('s', 6);
check(get('a1').pr.st === 'ready' && get('a1').pr.prev === preview && get('a1').pr.ready_at, 'a1: ready, ссылка');
check(pushes === 0, `шаг 7: пуша на каждую готовую задачу нет, она в «Решить» и в пуше 08:00 (${pushes})`);
await M.taskPrCron('s', 11);
check(pushes === 0, 'повторно тоже не шлёт');

console.log('4. Замечание, потом новый коммит');
get('a1').pr = { ...get('a1').pr, note: 'поменяй дату', note_at: iso(1) };
pr = { ...pr, head: { ...pr.head, sha: 'bbb' } };
await M.taskPrCron('s', 16);
check(!get('a1').pr.note && get('a1').pr.note_done === 'поменяй дату' && get('a1').pr.sha === 'bbb', 'замечание закрыто новым коммитом');

console.log('5. Выложено → На сайте ✓, задача закрыта');
pr = { ...pr, state: 'closed', merged_at: iso(2) };
await M.taskPrCron('s', 21);
check(get('a1').st === 'done' && get('a1').pr.st === 'live' && get('a1').res === 'На сайте ✓', 'a1 закрыта сама');
check(get('a2').st === 'done', 'a2 закрыта сама');
const before = JSON.stringify(list);
await M.taskPrCron('s', 26);
check(JSON.stringify(list) === before, 'дальше ничего не меняется');

console.log('6. «Выложить» без ключа GitHub');
const res = { code: 0, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } };
global.fetch = async (u) => new Response(String(u).includes('lm_is_admin') ? 'true' : '{}', { status: 200 });
await M.taskShip(res, { prs: [259] }, 'jwt');
check(res.code === 409 && res.body.error === 'notoken', 'говорит, что ключа нет');

console.log('7. «Выложить» с ключом: merge + сборка сайта из main');
process.env.GITHUB_TOKEN = 'gt';
const calls = [];
list = [{ id: 'b1', to: 'hakim', t: 'x', st: 'took', code: true, at: iso(9), pr: { n: 300, st: 'ready', url: 'u' } }];
global.fetch = async (url, o = {}) => {
  const u = String(url); calls.push(`${o.method || 'GET'} ${u.split('?')[0]}`);
  const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s });
  if (u.includes('lm_is_admin')) return J(true);
  if (u.endsWith('/pulls/300')) return J({ number: 300, state: 'open', merged: false, head: { ref: 'claude/x', sha: 's1' }, body: '<!-- lm-tasks ["b1"] -->' });
  if (u.endsWith('/pulls/301')) return J({ number: 301, state: 'open', merged: false, head: { ref: 'feature', sha: 's2' }, body: '' });
  if (u.includes('/pulls/300/merge')) return J({ merged: true });
  if (u.includes('api.vercel.com/v13')) { built.push(JSON.parse(o.body)); return J({}); }
  if (u.includes('lm_rashid_state')) return J({ tasks: { list } });
  if (u.includes('lm_rashid_kv_set')) { list = JSON.parse(o.body).p_v.list; return J(null); }
  return J({}, 404);
};
const r2 = { code: 0, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } };
await M.taskShip(r2, { prs: [300, 301] }, 'jwt');
check(r2.body.merged.join() === '300' && r2.body.failed[0].n === 301, 'выложен только PR Claude с задачами');
check(built.at(-1).target === 'production' && built.at(-1).gitSource.ref === 'main', 'сайт собирается из main');
check(list[0].pr.st === 'merged' && list[0].pr.ship_at, 'карточка: «Выкладывается»');

console.log('8. Понятная причина, если не выложилось');
global.fetch = async (url, o = {}) => {
  const u = String(url);
  const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s });
  if (u.includes('lm_is_admin')) return J(true);
  if (u.endsWith('/pulls/310')) return J({ number: 310, state: 'open', merged: false, mergeable: false, head: { ref: 'claude/c', sha: 'c1' }, body: '<!-- lm-tasks ["c"] -->' });
  if (u.endsWith('/pulls/311')) return J({ number: 311, state: 'open', merged: false, mergeable: true, head: { ref: 'claude/d', sha: 'd1' }, body: '<!-- lm-tasks ["d"] -->' });
  if (u.includes('/pulls/311/merge')) return J({ message: 'Resource not accessible by personal access token' }, 403);
  if (u.includes('/merge')) throw new Error('merge при конфликте');
  return J({}, 404);
};
const r3 = { code: 0, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } };
const ce = console.error; console.error = () => {};
await M.taskShip(r3, { prs: [310, 311] }, 'jwt');
console.error = ce;
check(/конфликт/.test(r3.body.failed.find((f) => f.n === 310)?.why), 'конфликт с main называется конфликтом');
check(/Pull requests/.test(r3.body.failed.find((f) => f.n === 311)?.why), 'нет права — говорит, какое право включить');

console.log('9. Пункт «Стратегии» закрывается сам');
{
  const say = (o) => `<!-- lm-strategy ${JSON.stringify(o)} -->`;
  const S = (id, p, o = {}) => ({ id, to: 'hakim', from: 'strategy', t: `Стратегия, пункт ${p}: x`, st: 'took', code: true, at: iso(700), sent: iso(700), ...o });
  let issues = [], prs = [], live = true;
  global.fetch = async (url, o = {}) => {
    const u = String(url); const J = (v, s = 200) => new Response(JSON.stringify(v), { status: s });
    if (u.includes('/rpc/lm_rashid_recent')) return J({ cfg: { hired: true }, tasks: { list } });
    if (u.includes('/rpc/lm_rashid_save')) { list = JSON.parse(o.body).p_kv[0].v.list; return J(null); }
    if (u.includes('/pulls?state=all')) return J(prs);
    if (u.includes('/issues?state=all')) return J(issues);
    if (u.includes('/compare/')) return J({ status: live ? 'ahead' : 'behind' });
    return J({}, 404);
  };
  const start = () => { list = [S('s6', '1.6'), S('s7', '1.7'), S('s1', '1.1'), { ...S('k6', '1.6'), from: 'hakim:rest', parent: 's6', t: 'остаток' }, { ...S('n6', '1.6'), from: 'hakim:note', parent: 's6', t: 'подсказка' }]; };
  const issue = (o = {}) => ({ number: 700, state: 'closed', state_reason: 'completed', closed_at: iso(5), user: { login: 'alpinskamarina-hue' }, body: say({ 1.6: 'Опубликовано', 1.7: { wait: 'ждём OpenAI' }, 5.4: 'Страница есть' }), ...o });
  const by = (id) => list.find((x) => x.id === id);
  start(); issues = [issue({ user: { login: 'stranger' } })]; await M.taskPrCron('s', 1);
  check(by('s6').st === 'took' && list.length === 5, 'чужой issue ничего не закрывает');
  issues = [issue({ state: 'open', closed_at: null })]; await M.taskPrCron('s', 1);
  check(by('s6').st === 'took', 'открытый issue тоже');
  issues = [issue()]; await M.taskPrCron('s', 1);
  check(by('s6').st === 'done' && by('s6').proof.pt === '1.6' && by('s6').res === 'Опубликовано' && by('k6').st === 'done', '1.6 закрыт вместе с остатком');
  check(by('n6').st === 'took' && by('s1').st === 'took', 'подсказка соседу и другой пункт не тронуты');
  check(by('s7').st === 'took' && by('s7').hold === 'ждём OpenAI', '1.7: видно, чего ждём');
  check(by('st5x4n700')?.proof.pt === '5.4', 'пункт без задачи: запись, чтобы план узнал');
  const was = JSON.stringify(list); check(await M.taskPrCron('s', 1) === 'no change' && JSON.stringify(list) === was, 'второй раз ничего не меняет');
  list = list.map((x) => (x.id === 's6' ? S('s6', '1.6', { sent: iso(1) }) : x)); await M.taskPrCron('s', 1);
  check(by('s6').st === 'took', 'начал заново позже: новый круг не закрывается');
  start(); issues = []; prs = [{ number: 701, state: 'closed', merged_at: iso(5), merge_commit_sha: 'q', created_at: iso(60), html_url: 'u', head: { ref: 'claude/x', sha: 's' }, body: say({ 1.6: 'Готово' }) }];
  live = false; await M.taskPrCron('s', 1); check(by('s6').st === 'took', 'PR слит, но ещё не на сайте: ждём');
  live = true; await M.taskPrCron('s', 1); check(by('s6').st === 'done', 'PR на сайте: закрыт');
}

console.log(fails ? `\n${fails} проверок не прошло` : '\nВсё прошло');
process.exit(fails ? 1 : 0);
