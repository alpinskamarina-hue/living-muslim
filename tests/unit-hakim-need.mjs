// Хаким gets only the data a task needs (22.12.2026). ANTHROPIC_API_KEY=test node tests/unit-hakim-need.mjs
import assert from 'node:assert/strict';
process.env.ANTHROPIC_API_KEY ||= 'test';
const N = await import('../api/_hakim_need.js');
const { hakimAnswer } = await import('../api/_hakim.js');
let n = 0; const ok = (c, t) => { assert.ok(c, t); n++; };

// words → parts (real tasks of 20–21.12)
const p = (t) => [...N.pickParts(t)].sort().join();
ok(p('Найти страницы с noindex, сверить со списком sitemap.xml') === 'blog', 'noindex → blog');
ok(p('Встроить возможность отправлять сообщения команде, это много работы') === '', 'код команды → ядро');
ok(p('Достать список и добавили ли его') === '', 'no hits inside other words');
ok(N.pickParts('Сколько заявок никаха ждёт?').has('nikah'), 'никах');
ok(N.pickParts('Почему упал трафик?').has('traffic') && N.pickParts('Почему упал трафик?').has('analytics'), 'трафик');
ok(N.pickParts('Проверь оплату и расход Claude').has('billing'), 'оплаты');

// the service line
ok(N.parseNeed('ДАННЫЕ: blog, nikah, secret', new Set(['blog'])).join() === 'nikah', 'known and not given only');
ok(N.parseNeed('Вот данные: всё хорошо', new Set()).length === 0, 'plain text is not a request');
ok(N.dropNeed('Да.\n**ДАННЫЕ: blog**\n') === 'Да.', 'the line never reaches the owner');

// the whole answer with a fake base and a fake model
const calls = [];
const big = 'x'.repeat(5000);
globalThis.fetch = async (url) => {
  const u = String(url); const fn = u.split('/rpc/')[1] || (u.includes('lm_courses') ? 'courses' : u);
  calls.push(fn);
  const v = fn === 'lm_is_admin' ? true : fn === 'lm_admin_hakim_stats' ? { from: '2026-10-24', daily: [{ d: 1, people: 777001 }], incidents: [{ k: 'site', title: 'INC' }], errors_top: [], state: { last: [], open: [], settings: { models_log: 'MLOG' } }, reports: [{ text: 'REPORT' }] } : fn === 'courses' ? [] : { fn, big };
  return new Response(JSON.stringify(v), { status: 200 });
};
const model = (answers) => { const seen = []; return { seen, messages: { create: async (q) => { seen.push(JSON.parse(JSON.stringify(q))); return { content: [{ type: 'text', text: answers[seen.length - 1] }], usage: {} }; } } }; };
const size = (q) => q.system.length + q.messages.at(-1).content.length;
const ask = async (q, answers, via) => { calls.length = 0; const c = model(answers); const r = await hakimAnswer('t', [{ role: 'user', content: q }], c, { via }); return { r, c, fns: [...calls] }; };

const full = await ask('Проверь noindex', ['ok'], undefined);
ok(full.fns.includes('lm_admin_nikah') && full.c.seen[0].messages.at(-1).content.includes('777001') && !full.c.seen[0].system.includes('«ДАННЫЕ:'), 'a chat still gets everything');

const t = await ask('Проверь noindex на страницах', ['Да, проверил.'], 'task');
const m = t.c.seen[0].messages.at(-1).content;
ok(t.c.seen.length === 1 && t.r.text === 'Да, проверил.', 'one call');
ok(t.fns.includes('lm_blog_admin') && !t.fns.includes('lm_admin_nikah'), 'only the blog tab is read');
ok(m.includes('INC') && !m.includes('777001') && !m.includes('REPORT') && !m.includes('MLOG'), 'core without the rest');
ok(m.endsWith('Проверь noindex на страницах'), 'the task is last');
ok(size(t.c.seen[0]) < size(full.c.seen[0]) * 0.5, `at least half as long (${size(t.c.seen[0])} of ${size(full.c.seen[0])})`);

const a = await ask('Сколько людей ждёт ответа?', ['ДАННЫЕ: nikah, traffic', 'Ждут 3.\nДАННЫЕ: blog'], 'task');
ok(a.c.seen.length === 2 && a.fns.includes('lm_admin_nikah'), 'asks once, the part is read');
const m2 = a.c.seen[1].messages.at(-1).content;
ok(m2.includes('lm_admin_nikah') && m2.includes('777001') && m2.split('<live_data').length === 2, 'the second request has the new parts and is not doubled');
ok(a.r.text === 'Ждут 3.' && !a.c.seen[1].system.includes('«ДАННЫЕ:'), 'no third round, the line is cut');
console.log(`✓ unit-hakim-need ${n}/${n}`);
