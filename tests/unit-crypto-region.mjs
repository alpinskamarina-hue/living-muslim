// Crypto is not offered in Russia (28.12.2026): the server refuses the coins and a new payment, everything else works as before.
// Run: node tests/unit-crypto-region.mjs
delete process.env.NOWPAYMENTS_API_KEY; // without the key: the demo, nothing is created anywhere
const { default: cryptoOp } = await import('../api/_crypto.js');
let n = 0;
const ok = (c, m) => { if (!c) { console.error('✗', m); process.exit(1); } n++; console.log('✓', m); };
const call = async (op, country, body) => {
  const res = { h: {}, c: 200, setHeader(k, v) { this.h[k] = v; }, status(c) { this.c = c; return this; }, json(j) { this.j = j; return this; }, send(j) { this.j = j; return this; }, end() { return this; } };
  await cryptoOp(op, { method: body ? 'POST' : 'GET', headers: country ? { 'x-vercel-ip-country': country } : {}, query: { op, eur: '10' }, body }, res);
  return res;
};
const pay = { kind: 'sadaqa', sadaqa: { kind: 'support', mode: 'once', eur: 10 }, coin: 'usdttrc20' };

ok((await call('crypto-where', 'RU')).j.ru === true, 'Russia is recognised');
for (const c of ['KZ', 'UZ', 'BG', 'GB', undefined]) ok((await call('crypto-where', c)).j.ru === false, `${c ?? 'unknown country'}: crypto stays`);
const coins = await call('crypto-coins', 'RU'), fresh = await call('crypto-new', 'RU', pay);
ok(coins.c === 451 && fresh.c === 451 && coins.j.error === 'region' && fresh.j.error === 'region', 'Russia: no coins, no new payment');
ok(/no-store/.test(coins.h['Cache-Control']), 'the refusal is not kept in a cache');
for (const c of ['KZ', 'UZ', 'BG', 'GB']) { const r = await call('crypto-coins', c); ok(r.c === 200 && !/public/.test(r.h['Cache-Control']), `${c}: the coins come, and no shared cache hands them on`); }
ok((await call('crypto-new', 'KZ', pay)).c !== 451, 'KZ: a new payment is not refused for the country');
ok((await call('crypto-check', 'RU', { id: 'demo' })).c !== 451, 'Russia: a payment already sent is still checked');
console.log(`${n} OK`);
