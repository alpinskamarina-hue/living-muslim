// «Мои идеи для плана» Сафира (14.12.2026): идеи Ильгиза попадают в план и помечаются. node tests/unit-safir-ideas.mjs
import assert from 'node:assert/strict';
const calls = [];
let st = { ideas_used: { old1: { week: '2026-12-07', ids: [3] } } };
const cfg = { hired: true, reels: 1, tgs: 2, ideas: [{ id: 'a1', t: 'Пост про Корзину' }, { id: 'e1', t: 'Хадис о Джуме', every: true }, { id: 'old1', t: 'Уже было' }] };
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1]; const b = JSON.parse(o.body || '{}'); calls.push([fn, b]);
  if (fn === 'lm_safir_data') return new Response(JSON.stringify({ cfg, st, items: [], tok: {} }));
  if (fn === 'lm_safir_srv') { if (b.p_st) st = { ...st, ...b.p_st }; return new Response(JSON.stringify({ ids: (b.p_new || []).map((_, i) => 100 + i) })); }
  return new Response('null');
};
let prompt = '';
const client = { messages: { create: async (p) => { prompt = JSON.stringify(p.messages); return { usage: {}, content: [{ type: 'tool_use', name: 'save_plan', input: { say: 'ok', items: [
  { kind: 'tg', day: 4, hh: 8, topic: 'Хадис о Джуме', idea: 'x', src: 'hadith', link: '/', from_idea: 2 },
  { kind: 'reel', day: 2, hh: 19, topic: 'Корзина', idea: 'x', src: 'svc', link: '/', from_idea: 1 },
  { kind: 'tg', day: 3, hh: 8, topic: 'Аят', idea: 'x', src: 'ayah', link: '/' }] } }] }; } } };
const { safirPlan } = await import('../api/_safir.js');
const r = await safirPlan('sec', client, { force: true });
assert.match(r, /planned 3/);
assert.ok(prompt.includes('Пост про Корзину') && prompt.includes('Хадис о Джуме'), 'идеи в запросе');
assert.ok(!prompt.includes('Уже было'), 'использованная разовая идея не повторяется');
const wk = Object.values(st.ideas_used).find((u) => u.ids.includes(101))?.week;
assert.deepEqual(st.ideas_used.a1.ids, [101], 'Корзина → item 101');
assert.deepEqual(st.ideas_used.e1.ids, [100], 'Джума → item 100');
assert.deepEqual(st.ideas_used.old1.ids, [3], 'старая отметка осталась');
// «Составить заново» той же недели: разовая идея снова идёт в план
prompt = '';
await safirPlan('sec', client, { force: true });
assert.ok(prompt.includes('Пост про Корзину'), 'та же неделя → идея снова в плане');
assert.ok(wk);
// the plan costs money, so only the owner's button makes it, never the minute cron (02.01.2027)
const src = (await import('node:fs')).readFileSync(new URL('../api/_safir.js', import.meta.url), 'utf8');
const cron = src.slice(src.indexOf('export async function safirCron'), src.indexOf('export async function robotTick'));
assert.ok(cron.length > 1000 && !cron.includes('safirPlan('), 'the cron must not make the plan');
console.log('unit-safir-ideas: 8/8 ok');
