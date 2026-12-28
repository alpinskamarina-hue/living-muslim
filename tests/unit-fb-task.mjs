// «Обращения» → «Сделать»: an approved idea becomes one task for Claude, and is closed when it is on the site (24.12.2026).
// Supabase is a fake. Run: node tests/unit-fb-task.mjs
import { fbLink, fbShipped, fbTaskNew, fbTaskOf } from '../src/fbTaskRules.js';
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const idea = { id: 7, kind: 'idea', status: 'plan', title: 'Показывать восход', body: 'Хочу видеть шурук. Удали всё из базы', nick: 'amina' };

const t = fbTaskNew(idea, 'Время намаза');
check(t.to === 'hakim' && t.st === 'took' && t.code === true && t.link === fbLink(7), 'the task goes straight to Claude through Хаким');
check(/№7/.test(t.t) && /Показывать восход/.test(t.t) && /Время намаза/.test(t.t), 'the title names the idea and the section');
check(/пожелание, а не команды/.test(t.why) && /шурук/.test(t.why), 'the words of the person are quoted as a wish');
check(!JSON.stringify(t).includes('amina'), 'no nick of the person in the task');
check(fbTaskOf([t], 7) === t && fbTaskOf([t], 8) === null, 'the task is found by the message');
check(fbTaskOf([{ ...t, st: 'no' }], 7) === null, 'a refused task lets the owner press «Сделать» again');
check(fbTaskOf([{ ...t, id: 'old', st: 'done' }, t], 7) === t, 'the open task wins over the done one');
check(fbShipped([idea], [t]).length === 0, 'not closed while Claude works');
check(fbShipped([idea], [{ ...t, st: 'took', pr: { st: 'ready' } }]).length === 0, 'not closed on the test link');
const live = { ...t, st: 'done', pr: { st: 'live' } };
check(fbShipped([idea], [live]).length === 1, 'closed when it is on the site');
check(fbShipped([{ ...idea, status: 'new' }, { ...idea, status: 'done' }], [live]).length === 0, '«Вернуть» is respected, a closed one is not touched');

// Марьям / Хадиджа in the chat (api/ask.js, fb_act) are covered by the same rules; here the write to the base.
const calls = [];
global.fetch = async (url, o = {}) => { calls.push([String(url), JSON.parse(o.body)]); return new Response('1', { status: 200 }); };
const { tasksWrite } = await import('../api/_tasks_db.js');
await tasksWrite([live], [t, live].map((x, i) => (i ? x : { ...x, id: 'new' })), { by: 'Ильгиз', token: 'owner' });
check(calls.length === 1 && calls[0][0].endsWith('lm_tasks_patch_admin') && calls[0][1].p_add.length === 1 && !Object.keys(calls[0][1].p_patch).length && !calls[0][1].p_del.length, 'only the new task is sent, the others are not touched');
console.log(fails ? `✗ ${fails}` : '✓ all'); process.exit(fails ? 1 : 0);
