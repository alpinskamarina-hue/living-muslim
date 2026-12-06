// Оплата криптой через NOWPayments (06.12.2026, supabase/crypto-pay.sql). Served by api/invest.js:
//   GET  /api/invest?op=crypto-coins            the coins a person can pay with (+ the estimate for a plan)
//   POST /api/invest?op=crypto-new              {uid, token, plan, coin, email, lang} → address, amount, QR data
//   POST /api/invest?op=crypto-check            {uid, token, id} → asks NOWPayments for the status, saves it
//   POST /api/invest?op=crypto-ipn              NOWPayments' instant payment notification (signed with the IPN secret)
// Env (Vercel → Settings → Environment Variables, Production): NOWPAYMENTS_API_KEY, NOWPAYMENTS_IPN_SECRET, PUSH_SECRET.
// Without NOWPAYMENTS_API_KEY (test links) everything answers in demo mode: the screens work, nothing is charged
// and no Pro is given. Every coin is converted by NOWPayments to the owner's main payout wallet (USDT TRC20).
import crypto from 'node:crypto';
import { str, rpc, siteOf, rawBody, telegram, brevo, esc, isEmail } from './_founders.js';

const NP = 'https://api.nowpayments.io/v1';
const PLANS = { month: 3.99, year: 29.99, family: 44.99 };
const NAME = { month: 'Pro · месяц', year: 'Pro · год', family: 'Family · год' };
// Shown first, in this order; the rest come from the account's coin list (search «Другая монета»).
const TOP = [
  { code: 'usdttrc20', name: 'USDT · Tron (TRC20)', note: 'fee1', tk: 'USDT', net: 'Tron (TRC20)' },
  { code: 'usdterc20', name: 'USDT · Ethereum', note: 'feehi', tk: 'USDT', net: 'Ethereum (ERC20)' },
  { code: 'eth', name: 'Ethereum (ETH)', note: '', tk: 'ETH', net: 'Ethereum' },
  { code: 'btc', name: 'Bitcoin (BTC)', note: 'slow', tk: 'BTC', net: 'Bitcoin' },
  { code: 'usdtbsc', name: 'USDT · BNB Chain', note: '', tk: 'USDT', net: 'BNB Smart Chain (BEP20)' },
];
// Demo rates (only for test links, so the screens show believable numbers).
const DEMO_RATE = { usdttrc20: 1.082, usdterc20: 1.082, usdtbsc: 1.082, eth: 0.000313, btc: 0.0000113, sol: 0.0071, ton: 0.205, ltc: 0.0118, trx: 4.05, bnb: 0.0016, usdcsol: 1.082 };

export const key = () => process.env.NOWPAYMENTS_API_KEY || '';
export const np = async (path, init = {}) => {
  const r = await fetch(`${NP}${path}`, { ...init, headers: { 'x-api-key': key(), 'Content-Type': 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`np ${path} ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j;
};
async function body(req) {
  let b = req.body;
  if (b === undefined) b = await rawBody(req);
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  return b || {};
}
const round = (n, coin) => {
  const d = /^usd|trx|ton/.test(coin) ? 2 : coin === 'btc' ? 6 : 5;
  return Math.ceil(n * 10 ** d) / 10 ** d;
};

let coinsCache = null;
async function coins() {
  if (!key()) return Object.keys(DEMO_RATE);
  if (coinsCache && coinsCache.at > Date.now() - 3600_000) return coinsCache.list;
  const j = await np('/merchant/coins');
  const list = (j.selectedCurrencies || j.currencies || []).map((c) => String(c).toLowerCase());
  coinsCache = { at: Date.now(), list };
  return list;
}

// NOWPayments limits parallel /estimate calls: ask one coin at a time, keep each answer 2 minutes.
const estCache = new Map();
async function estimate(eur, coin) {
  if (!key()) return round(eur * (DEMO_RATE[coin] ?? 1), coin);
  const k = `${eur}:${coin}`;
  const hit = estCache.get(k);
  if (hit && hit.at > Date.now() - 120_000) return hit.v;
  const j = await np(`/estimate?amount=${eur}&currency_from=eur&currency_to=${encodeURIComponent(coin)}`);
  const v = Number(j.estimated_amount) || null;
  if (v) estCache.set(k, { at: Date.now(), v });
  return v;
}

async function coinsOp(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=300');
  const plan = PLANS[req.query?.plan] ? req.query.plan : 'year';
  try {
    const all = await coins();
    const top = TOP.filter((c) => all.includes(c.code));
    const est = [];
    for (const c of top) est.push(await estimate(PLANS[plan], c.code).catch((e) => { console.error('crypto-estimate', c.code, e?.message); return null; }));
    return res.status(200).json({ demo: !key(), plan, eur: PLANS[plan], top: top.map((c, i) => ({ ...c, amount: est[i] })), other: all.filter((c) => !TOP.some((t) => t.code === c)).slice(0, 400) });
  } catch (e) { console.error('crypto-coins', e?.message); return res.status(502).json({ error: 'np' }); }
}

async function newOp(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const b = await body(req);
  const plan = PLANS[b.plan] ? b.plan : '';
  const coin = str(b.coin, 20).toLowerCase();
  const uid = str(b.uid, 40), token = str(b.token, 80), lang = b.lang === 'en' ? 'en' : 'ru';
  if (!plan || !/^[a-z0-9]{2,20}$/.test(coin) || !uid || !token) return res.status(400).json({ error: 'input' });
  if (!key()) {
    // Demo: a believable address and amount, nothing saved, nothing charged.
    const amount = round(PLANS[plan] * (DEMO_RATE[coin] ?? 1), coin);
    const addr = coin.endsWith('trc20') || coin === 'trx' ? 'TDemo7xQ4v2LmN8pRk3WsYbHc9JfUe5Ag1' : coin === 'btc' ? 'bc1qdemo7x4v2lmn8prk3wsybhc9jfue5ag1x0' : '0xDem0000000000000000000000000000000c0FFEE';
    return res.status(200).json({ ok: true, demo: true, id: `demo-${Date.now()}`, plan, eur: PLANS[plan], pay_currency: coin, pay_amount: amount, pay_address: addr, extra: null, expires: new Date(Date.now() + 20 * 60000).toISOString(), status: 'waiting' });
  }
  const secret = process.env.PUSH_SECRET;
  if (!secret) return res.status(503).json({ error: 'noenv' });
  let p = null;
  try { p = await rpc('lm_crypto_prepare', { p_uid: uid, p_token: token, p_plan: plan, p_email: str(b.email, 120), p_lang: lang }); }
  catch (e) { console.error('crypto-new: prepare', e?.message); }
  if (!p || p.error) return res.status(p?.error === 'many' ? 429 : 400).json({ error: p?.error || 'prepare' });
  try {
    const site = siteOf(req);
    const j = await np('/payment', {
      method: 'POST',
      body: JSON.stringify({
        price_amount: PLANS[plan], price_currency: 'eur', pay_currency: coin, order_id: p.id,
        order_description: `Living Muslim ${NAME[plan]}`, ipn_callback_url: `${site}/api/invest?op=crypto-ipn`, is_fee_paid_by_user: false,
      }),
    });
    // The buyer's country for the accountant (EU VAT on digital services goes by it); khazin.sql, best-effort.
    const country = String(req.headers['x-vercel-ip-country'] || '').slice(0, 2);
    if (country) await rpc('lm_khazin_country', { p_secret: secret, p_id: p.id, p_country: country }).catch(() => null);
    const saved = await rpc('lm_crypto_attach', { p_secret: secret, p_id: p.id, p_np_id: String(j.payment_id), p_cur: j.pay_currency, p_amount: Number(j.pay_amount), p_address: j.pay_address, p_status: j.payment_status || 'waiting' });
    return res.status(200).json({ ok: true, id: p.id, no: saved?.no ?? p.no, plan, eur: PLANS[plan], pay_currency: j.pay_currency, pay_amount: Number(j.pay_amount), pay_address: j.pay_address, extra: j.payin_extra_id || null, expires: j.expiration_estimate_date || null, status: j.payment_status || 'waiting' });
  } catch (e) {
    console.error('crypto-new: np', e?.message);
    return res.status(502).json({ error: /amountTo is too small|less than minimal/i.test(String(e?.message)) ? 'small' : 'np' });
  }
}

export async function save(np_id, j) {
  return rpc('lm_crypto_update', {
    p_secret: process.env.PUSH_SECRET, p_np_id: String(np_id), p_status: j.payment_status || null,
    p_paid: j.actually_paid != null ? Number(j.actually_paid) : null, p_out: j.outcome_amount != null ? Number(j.outcome_amount) : null, p_out_cur: j.outcome_currency || null,
  });
}

async function checkOp(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const b = await body(req);
  const uid = str(b.uid, 40), token = str(b.token, 80), id = str(b.id, 40);
  if (!uid || !token || !/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'input' });
  if (!key() || !process.env.PUSH_SECRET) return res.status(503).json({ error: 'noenv' });
  try {
    const npId = await rpc('lm_crypto_np', { p_uid: uid, p_token: token, p_id: id });
    if (!npId) return res.status(404).json({ error: 'none' });
    const j = await np(`/payment/${encodeURIComponent(npId)}`);
    const p = await save(npId, j);
    if (p?.fresh) await notifyOwner(p).catch(() => false);
    return res.status(200).json({ ok: true, ...p });
  } catch (e) { console.error('crypto-check', e?.message); return res.status(502).json({ error: 'np' }); }
}

// NOWPayments signs the IPN: HMAC-SHA512 over the JSON with keys sorted (also inside), with the IPN secret.
const sortDeep = (o) => (Array.isArray(o) ? o.map(sortDeep) : o && typeof o === 'object' ? Object.keys(o).sort().reduce((a, k) => { a[k] = sortDeep(o[k]); return a; }, {}) : o);
// The receipt letter (Brevo, from hello@living-muslim.app): what was paid, until when, the number. No automatic renewal.
async function receipt(p) {
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY || !isEmail(String(p.email || ''))) return;
  const en = p.lang === 'en';
  const plan = en ? { month: 'Pro · 1 month', year: 'Pro · 1 year', family: 'Family · 1 year' }[p.plan] : NAME[p.plan];
  const until = p.until ? new Date(p.until).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const paid = `${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`;
  const rows = en
    ? [['Receipt', p.no], ['Plan', plan], ['Price', `€${p.eur}`], ['Paid', paid], ['Active until', until]]
    : [['Чек', p.no], ['Тариф', plan], ['Цена', `€${p.eur}`], ['Оплачено', paid], ['Действует до', until]];
  const html = `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px">
<h2 style="font-family:Georgia,serif;color:#11553a">${en ? 'Thank you! Your plan is active' : 'Спасибо! Тариф включён'}</h2>
<table style="border-collapse:collapse;width:100%">${rows.map(([a, b]) => `<tr><td style="padding:6px 0;color:#6b5b47">${esc(a)}</td><td style="padding:6px 0;text-align:right"><b>${esc(String(b))}</b></td></tr>`).join('')}</table>
<p>${en ? 'Nothing renews by itself. Three days before the end the assistant will remind you, and you decide.' : 'Ничего не продлится само. За 3 дня до конца помощник напомнит, а решишь ты.'}</p>
<p style="font-style:italic">${en ? 'BarakAllahu feek.' : 'БаракаЛлаху фика.'}</p>
<p style="color:#6b5b47;font-size:12px">Living Muslim · living-muslim.app</p></div>`;
  await brevo({ sender: { email: sender, name: 'Living Muslim' }, to: [{ email: p.email }], subject: en ? `Living Muslim receipt ${p.no}` : `Чек Living Muslim ${p.no}`, htmlContent: html }, 'crypto');
}
export async function notifyOwner(p) {
  await receipt(p).catch((e) => console.error('crypto: receipt', e?.message));
  await telegram([`<b>Оплата криптой</b> 💚`, `${NAME[p.plan] || p.plan} · €${p.eur}`, `${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`, p.until ? `Pro до ${new Date(p.until).toLocaleDateString('ru-RU')}` : '', '', 'Все: Штаб → Хазин'].filter(Boolean).join('\n'), 'crypto');
}

async function ipnOp(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!ipnSecret || !process.env.PUSH_SECRET) { console.error('crypto-ipn: no NOWPAYMENTS_IPN_SECRET or PUSH_SECRET'); return res.status(503).json({ error: 'noenv' }); }
  const raw = await rawBody(req);
  let j = {};
  try { j = JSON.parse(typeof raw === 'string' ? raw : String(raw)); } catch { return res.status(400).json({ error: 'json' }); }
  const sig = String(req.headers['x-nowpayments-sig'] || '');
  const want = crypto.createHmac('sha512', ipnSecret).update(JSON.stringify(sortDeep(j))).digest('hex');
  if (!sig || sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) { console.error('crypto-ipn: bad signature'); return res.status(401).json({ error: 'sig' }); }
  if (!j.payment_id) return res.status(200).json({ ok: true, skipped: 'no id' });
  try {
    const p = await save(j.payment_id, j);
    if (p?.fresh) await notifyOwner(p).catch(() => false);
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('crypto-ipn: save', e?.message); return res.status(500).json({ error: 'save' }); }
}

export default async function cryptoOp(op, req, res) {
  if (op === 'crypto-coins') return coinsOp(req, res);
  if (op === 'crypto-new') return newOp(req, res);
  if (op === 'crypto-check') return checkOp(req, res);
  if (op === 'crypto-ipn') return ipnOp(req, res);
  return res.status(404).json({ error: 'op' });
}
