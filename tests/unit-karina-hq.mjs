// Who may use the rooms of «Штаб» through the server, the pushes of the chat, the digest (26.12.2026). node tests/unit-karina-hq.mjs
import assert from 'node:assert/strict';
const calls = []; let ping = null, due = null;
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1] || String(url); const b = JSON.parse(o?.body || '{}');
  const who = String(o?.headers?.Authorization || '').replace('Bearer ', ''); calls.push([fn, b, who]);
  const J = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (fn === 'lm_is_admin') return J(who === 'owner');
  if (fn === 'lm_can') return who === 'old' ? J({}, 404) : J(who === 'karina' && ['safir', 'nikahdesk'].includes(b.p_section));
  if (fn === 'lm_safir_state') return J({ cfg: { hired: true }, items: [{ id: 5, topic: 'Вали', status: 'script' }], conn: {}, st: {} });
  if (fn === 'lm_nk_desk_state') return J({ shown: 9, items: [{ id: 1, pic: 'data:image/blur', t: 'текст' }] });
  if (fn === 'lm_desk_get') return J({ name: 'Карина', msgs: [] });
  if (fn === 'lm_safir_data') return J({ cfg: { apps: { yt: { id: 'i', secret: 's' } } }, items: [], oauth_state: 'yt.hq.1', oauth_at: new Date().toISOString() });
  if (fn === 'lm_desk_ping') { const x = ping; ping = null; return J(x); }
  if (fn === 'lm_hakim_targets') return J({ settings: { night: false }, subs: [] });
  if (fn === 'lm_ideas_due') return due ? J(due) : J({}, 404);
  return J(null);
};
const sent = [];
const client = { messages: { create: async (p) => { sent.push(p); return { usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Стоит один пост.\nПРАВИЛО: писать короче\nЗАДАЧА: hakim | проверь' }] }; } } };
const AI = { safir: client, muhtasib: client, khazin: client, hq: client };
const res = () => ({ code: 200, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; } });
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const { whoCan } = await import('../api/_who_can.js');
ok((await whoCan('safir', 'owner')) === 'owner' && (await whoCan('safir', 'karina')) === 'member' && (await whoCan('safir', 'x')) === '' && (await whoCan('safir', '')) === '', 'whoCan');
ok((await whoCan('safir', 'old')) === '', 'before the SQL only the owner');

const { agentAsk } = await import('../api/_agent_ask.js');
let r = res(); await agentAsk(r, { agent: 'safir', q: 'Что стоит?' }, 'karina', AI);
ok(r.code === 200 && r.body.task === null && r.body.rule === null, 'Сафир answers her, gives no tasks to others');
ok(/Карина/.test(sent[0].system) && !/The owner is Ильгиз, a brother/.test(sent[0].system) && !/ЗАДАЧА/.test(sent[0].system), 'the prompt is for her');
r = res(); await agentAsk(r, { agent: 'muhtasib', q: 'Что ждёт?' }, 'karina', AI);
ok(r.code === 200 && sent[1].system.includes('"shown":9') && !sent[1].system.includes('data:image') && !calls.some(([f]) => f === 'lm_mh_state'), 'Мухтасиб sees only the desk');
for (const a of ['khazin', 'khadija', 'amin', 'hakim', 'fb']) { r = res(); await agentAsk(r, { agent: a, q: 'x' }, 'karina', AI); ok(r.code === 403 || r.code === 400, `${a} is closed`); }
r = res(); await agentAsk(r, { agent: 'safir', q: 'Что стоит?' }, 'owner', AI);
ok(/The owner is Ильгиз, a brother/.test(sent.at(-1).system) && /ЗАДАЧА/.test(sent.at(-1).system) && r.body.task, 'the owner as before');

const S = await import('../api/_safir.js');
for (const act of ['auth', 'tg']) { r = res(); await S.safirOwner(r, { act, p: 'yt', chat: '@x' }, 'karina', client, 's'); ok(r.code === 403 && /только Ильгиз/.test(r.body.text), `she does not connect networks: ${act}`); }
r = res(); await S.safirOwner(r, { act: 'auth', p: 'yt' }, 'owner', client, 's'); ok(/^yt\.(?!hq)/.test(new URL(r.body.url).searchParams.get('state')), 'the owner connects as before');
ok((await S.safirCallback('s', 'yt', { error: 'access_denied', state: 'yt.hq.1' })) === 'https://living-muslim.app/hq?v=safir&safir=yt-denied', 'back to her');
ok((await S.safirCallback('s', 'yt', { error: 'access_denied', state: 'yt.1' })).includes('/app/?go=safir'), 'back to the owner');
r = res(); await S.safirOwner(r, { act: 'plan' }, 'x', client, 's'); ok(r.code === 403, 'a stranger is refused');
const { muhtasibOwner } = await import('../api/_muhtasib.js'); r = res(); await muhtasibOwner(r, { act: 'run' }, 'karina', client, 's'); ok(r.code === 403, 'Мухтасиб himself is only the owner’s');

const D = await import('../api/_desk.js');
ok(D.deskPush({ to: 'owner', kind: 'ask', name: 'Карина', body: 'Можно?' }).title === 'Карина: вопрос к тебе' && D.deskPush({ to: 'member', ans: true, body: 'Да. ' }).url === '/hq?v=desk', 'pushes');
r = res(); await D.deskOp(r, { act: 'ping', id: 1 }, 'karina', 's'); ok(r.body.sent === 0, 'nothing to push');
const ppl = [{ name: 'Карина', pub: ['Вали', 'Фаджр'], groups: 0, nikah: 4, done: 1, asks: 1 }];
ok(D.deskLines('pm', ppl)[0] === 'Карина сегодня: на публикацию 2 («Вали», «Фаджр»), решений по Никаху 4, дел сделано 1. Ждёт твоего ответа вопросов: 1.', 'evening');
ok(D.deskLines('am', ppl)[0] === 'Карина. Ждёт твоего ответа вопросов: 1.' && D.deskLines('am', [{ name: 'Карина', pub: [], asks: 0 }]).length === 0 && D.deskLines('pm', null).length === 0, 'morning');
// «Идеи»: the words of the push, the link to the idea itself, the reminder the day before
const { ideaPush, ideasCron } = await import('../api/_desk.js');
const i1 = ideaPush({ to: 'owner', name: 'Карина', t: 'Марафон', body: 'Марафон', idea: 'x1', fresh: true }), i2 = ideaPush({ to: 'member', name: 'Карина', t: 'Марафон', body: 'Берём', idea: 'x1' });
ok(i1.title === 'Карина: новая идея' && i1.url === '/hq?v=people&idea=x1' && i2.title === 'Ильгиз · идея «Марафон»' && i2.url === '/hq?v=ideas&idea=x1', 'the push of an idea');
ok((await ideasCron('s')) === 0, 'before desk-ideas.sql the tick is quiet');
const vk = (await import('web-push')).default.generateVAPIDKeys(); process.env.VAPID_PUBLIC = vk.publicKey; process.env.VAPID_PRIVATE = vk.privateKey;
due = [{ idea: 'x1', t: 'Марафон', name: 'Карина', member: 'karina' }]; ok((await ideasCron('s')) === 1 && calls.some(([f, b]) => f === 'lm_desk_phones' && b.p_member === 'karina'), 'the reminder goes to both');
console.log(`ok ${n}`);
