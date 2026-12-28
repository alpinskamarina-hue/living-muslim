// Схема команды (09.12.2026, макет /mnt/project-files/team-structure утверждён): code tasks only through Хаким,
// Сафир and Кутуби answer tasks, investors and founders urgent through Хадиджа, the digest keeps night urgent things,
// Claude takes only what Хаким passed on. No database: the RPCs are answered from memory.
// Run: node tests/unit-team-structure.mjs
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });

const db = { list: [], kh: [], settings: {}, tg: 0, pushes: 0 };
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('api.telegram.org')) { db.tg++; return json({ ok: true }); }
  if (u.includes('api.github.com')) return json([]);
  const fn = u.split('/rpc/')[1];
  const b = o.body ? JSON.parse(o.body) : {};
  if (fn === 'lm_is_admin') return json(true);
  if (fn === 'lm_rashid_state' || fn === 'lm_rashid_recent') return json({ cfg: { hired: false }, tasks: { list: db.list } });
  if (fn === 'lm_rashid_kv_set') { db.list = b.p_v.list; return json({}); }
  if (fn === 'lm_rashid_save') { db.list = b.p_kv[0].v.list; return json({}); }
  if (fn === 'lm_hakim_targets') return json({ subs: [], settings: db.settings });
  if (fn === 'lm_kh_add') { db.kh.push(b.p); return json({}); }
  if (fn === 'lm_agent_pauses_srv' || fn === 'lm_admin_hakim_set') return json({});
  return json(null);
};
process.env.PUSH_SECRET = 's';
const said = [];
let answer = '';
const client = { messages: { create: async (p) => { said.push(p); return { content: [{ type: 'text', text: answer }], usage: { input_tokens: 10, output_tokens: 10 } }; } } };
const AI = new Proxy({}, { get: () => client });

const { taskRun, ANSWERS } = await import('../api/_task_run.js');
const { claudeTasks, CAN, TASK_TO, taskRules } = await import('../api/_rashid_tasks.js');
const { digestText, khImportant, KH_DEFAULT } = await import('../api/_khadija.js');
const { LINKS } = await import('../api/_link_task.js');
const res = () => ({ code: 0, body: null, status(c) { this.code = c; return this; }, json(x) { this.body = x; return this; } });
const iso = new Date().toISOString();

console.log('Сафир и Кутуби в команде');
check(ANSWERS.has('safir') && ANSWERS.has('kutubi'), 'оба отвечают на задачи');
check(!!CAN.safir && !!CAN.kutubi && !!TASK_TO.safir && !!TASK_TO.kutubi, 'знают, что умеют, им можно дать задачу');
check(LINKS.khabar_safir?.to === 'safir' && LINKS.kutubi_katiba?.to === 'katiba', 'связи Хабар→Сафир и Кутуби→Катиба');
check(/Хаким/.test(taskRules(false, 'safir')) && !/Claude for the morning/.test(taskRules(false, 'safir')), 'не-Хаким передаёт код Хакиму, не Claude');
check(/ДУБЛЬ/.test(taskRules(false, 'hakim')), 'Хаким умеет «ДУБЛЬ»');

console.log('Код только через Хакима');
db.list = [{ id: 's1', to: 'safir', t: 'Добавь кнопку «Опубликовать в Facebook»', why: '', st: 'ok', at: iso, sent: iso, from: 'board' }];
answer = 'Это нужно встроить в код, передал Хакиму.\nКОД: да';
let r = res(); await taskRun(r, { id: 's1' }, 'tok', AI, 's');
const s1 = db.list.find((x) => x.id === 's1');
const h = db.list.find((x) => x.to === 'hakim');
check(r.code === 200 && r.body.code === false && r.body.hakim, 'ответ: не Claude, а Хакиму');
check(s1.st === 'took' && !s1.code && s1.hakim === h?.id, 'задача Сафира «Взял», ссылка на задачу Хакима');
check(h && h.from === 'safir:code' && h.parent === 's1' && h.st === 'ok' && /Сафир: нужен код/.test(h.t), 'у Хакима новая техзадача');
check(db.kh.some((x) => x.kind === 'answer' && /Передано Хакиму/.test(x.body)), 'Хадиджа: «Передано Хакиму»');
let ct = await claudeTasks('s');
check(!ct.some((x) => x.id === 's1' || x.id === h.id), 'Claude пока ничего не берёт');

answer = 'Нужна правка в api/_safir.js, отдал Claude.\nКОД: да';
r = res(); await taskRun(r, { id: h.id }, 'tok', AI, 's');
const h2 = db.list.find((x) => x.id === h.id);
check(r.body.code === true && h2.code === true && h2.st === 'took', 'Хаким «КОД: да» → у Claude');
check(/Хаким передал Claude/.test(db.list.find((x) => x.id === 's1').by), 'задача Сафира знает, что Хаким передал Claude');
const sys = said[said.length - 1]?.messages?.at(-1)?.content || '';
check(/open_tasks/.test(sys), 'Хаким видит открытые техзадачи (для дубля)');
ct = await claudeTasks('s');
check(ct.some((x) => x.id === h.id) && !ct.some((x) => x.id === 's1'), 'Claude берёт только задачу Хакима');

console.log('Дубль и «закрыто без Claude»');
db.list.unshift({ id: 'k1', to: 'kutubi', t: 'Бот не принимает файл 25 МБ', why: '', st: 'ok', at: iso, sent: iso, from: 'board' });
answer = 'Это в коде бота.\nКОД: да';
r = res(); await taskRun(r, { id: 'k1' }, 'tok', AI, 's');
const hk = db.list.find((x) => x.parent === 'k1');
answer = `То же, что задача ${h.id}.\nДУБЛЬ: ${h.id}`;
r = res(); await taskRun(r, { id: hk.id }, 'tok', AI, 's');
const hk2 = db.list.find((x) => x.id === hk.id);
check(hk2.st === 'done' && hk2.dup === h.id && !hk2.code, 'Хаким: дубль закрыт без Claude');
check(db.list.find((x) => x.id === 'k1').st === 'done', 'задача Кутуби закрылась вслед');
db.list.unshift({ id: 'k2', to: 'kutubi', t: 'Почему не скачалась книга', why: '', st: 'ok', at: iso, sent: iso, from: 'board' });
answer = 'Telegram даёт ботам до 20 МБ, кода не нужно.';
r = res(); await taskRun(r, { id: 'k2' }, 'tok', AI, 's');
check(db.list.find((x) => x.id === 'k2').st === 'done' && !db.list.some((x) => x.parent === 'k2'), 'без «КОД» Кутуби закрывает сам');

console.log('Claude берёт молчащие задачи Хакима через 12 ч');
const old = new Date(Date.now() - 13 * 3600000).toISOString();
db.list.unshift({ id: 'old1', to: 'hakim', t: 'Проверь /quran/96', why: '', st: 'ok', at: old, sent: old, from: 'rashid' });
ct = await claudeTasks('s');
check(ct.some((x) => x.id === 'old1') && db.list.find((x) => x.id === 'old1').st === 'took', 'молчащая задача Хакима → Claude, «Взял»');

console.log('Инвесторы и основатели через Хадиджу');
check(KH_DEFAULT.rules.investor && KH_DEFAULT.rules.founder && KH_DEFAULT.rules.tg_copy, 'по умолчанию: сразу + копия в Telegram');
process.env.TG_BOT_TOKEN = 'x'; process.env.TG_CHAT_ID = '1';
db.kh = []; db.tg = 0;
let tgCalls = 0;
await khImportant('s', { kind: 'investor', agent: 'site', title: 'Заявка инвестора', body: 'Новая заявка инвестора: Нидерланды', tg: async () => { tgCalls++; } });
check(db.kh.some((x) => x.kind === 'investor'), 'заявка записана у Хадиджи');
check(tgCalls === 1, 'копия в Telegram, пока включена');
db.settings = { kh: { rules: { tg_copy: false } } };
await khImportant('s', { kind: 'founder', agent: 'khazin', title: 'Взнос основателя', body: '€100', tg: async () => { tgCalls++; } });
check(tgCalls === 1 && db.kh.some((x) => x.kind === 'founder'), 'копия выключена → только Хадиджа');
await khImportant('', { kind: 'founder', agent: 'khazin', title: 'x', body: 'x', tg: async () => { tgCalls++; } });
check(tgCalls === 2, 'без секрета (тестовая ссылка) Telegram как раньше');

console.log('Сводка не теряет ночное срочное');
const g = digestText('am', { items: [{ agent: 'site', kind: 'investor', body: 'Новая заявка инвестора: Нидерланды', at: iso, sent: null }], wait: { safir: 2, muhtasib: 1 } });
check(/пока ты отдыхал/.test(g.text) && /Нидерланды/.test(g.text), 'ночная заявка в утренней сводке');
check(/ролики Сафира 2/.test(g.text) && /решения Мухтасиба 1/.test(g.text), '«Ждут тебя» по новым помощникам');

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
