// node tests/unit-amin-recheck.mjs — Амин сам убирает выполненные карточки (14.12.2026), без сети.
import assert from 'node:assert/strict';
const { aminRecheck } = await import('../api/_amin.js');
const d = (n) => new Date(Date.now() - n * 86400000).toISOString();
const open = [
  { id: 1, at: d(6), cat: 'service', act: true, svc: 'Product Hunt', from_addr: 'hello@producthunt.com', subject: 'Verify your email', gist: 'подтвердить e-mail', body: 'click', checked: null,
    later: [{ id: 9, at: d(5.9), cat: 'info', from_addr: 'hello@producthunt.com', subject: 'Your email is verified', gist: 'почта подтверждена', body: 'verified' }] },
  { id: 2, at: d(3), cat: 'service', act: true, svc: 'Vercel', from_addr: 'billing@vercel.com', subject: 'Payment failed', gist: 'оплата', body: '', checked: null, later: [] },
  { id: 3, at: d(2), cat: 'service', act: true, svc: 'X', from_addr: 'a@x.io', subject: 'Re: Confirm 123', gist: '', body: '', checked: null, later: [] },
  { id: 4, at: d(1), cat: 'service', act: true, svc: 'X', from_addr: 'a@x.io', subject: 'Confirm 456', gist: '', body: '', checked: null, later: [] },
  { id: 5, at: d(2), cat: 'owner', act: false, svc: '', from_addr: 'p@gmail.com', subject: 'Hi', gist: '', body: '', checked: null, later: [] },
];
const closed = [];
globalThis.fetch = async (url, o) => {
  const u = String(url);
  const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
  if (u.includes('/rpc/lm_amin_open')) return ok(open);
  if (u.includes('/rpc/lm_amin_autoclose')) { closed.push(JSON.parse(o.body)); return ok(true); }
  if (u.includes('/rpc/')) return ok(true);
  if (u.includes('/messages/view')) return ok({ data: [{ toAddress: '&lt;p@gmail.com&gt;', sentDateInGMT: String(Date.now() - 86400000) }] });
  throw new Error('unexpected ' + u);
};
const asked = [];
const client = { messages: { create: async (p) => { asked.push(p.messages[0].content); const yes = p.messages[0].content.includes('verified');
  return { model: 'claude-sonnet-5-5', usage: {}, content: [{ type: 'text', text: JSON.stringify(yes ? { done: true, kind: 'confirmed', why: '8 дек пришло письмо: почта подтверждена' } : { done: false }) }] }; } } };
const cfg = { tok: { access: 't', exp: Date.now() + 3600e3, account: '1', sent: '7', refresh: 'r' }, app: { id: 'x', secret: 'y' } };
const n = await aminRecheck('s', cfg, client);
const by = Object.fromEntries(closed.map((c) => [c.p_id, c.p_by]));
assert.equal(by[5], 'mail', 'ответил сам из Zoho');
assert.equal(by[3], 'repeat', 'повтор: старое закрыто');
assert.equal(by[4], undefined, 'новое осталось');
assert.equal(by[1], 'amin', 'подтверждение закрыло карточку PH');
assert.equal(by[2], undefined, 'неудачная оплата не закрыта');
assert.equal(n, 3);
assert.ok(asked.length <= 4);
console.log('amin recheck ✓', closed.map((c) => `${c.p_id}:${c.p_by} ${c.p_note}`).join(' | '));
