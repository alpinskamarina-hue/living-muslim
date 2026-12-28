// Оплата криптой через NOWPayments (06.12.2026, supabase/crypto-pay.sql). Served by api/invest.js:
//   GET  /api/invest?op=crypto-coins            the coins a person can pay with (+ the estimate for a plan)
//   POST /api/invest?op=crypto-new              {uid, token, plan, coin, email, lang} → address, amount, QR data
//        kind founder: {kind, tier, name, email, country, wall}; kind sadaqa: {kind, skind gift|support, eur, sign, wall}
//        (one more way to pay next to the card: the pending row is made as for Stripe, supabase/crypto-more.sql)
//   GET  /api/invest?op=crypto-where            {ru}: the person is in Russia, where crypto is not offered (28.12.2026)
//   POST /api/invest?op=crypto-check            {uid, token, id} → asks NOWPayments for the status, saves it
//   POST /api/invest?op=crypto-ipn              NOWPayments' instant payment notification (signed with the IPN secret)
//   GET  /api/invest?op=crypto-stop&s=&k=       «Остановить» from the monthly letter (supabase/crypto-monthly.sql)
// «Каждый месяц криптой» (crypto-monthly.sql): crypto-new with monthly:true makes the monthly row (Pro · месяц, gift,
// support) and its first payment; with sub:<id> it pays the next month of an existing one (amount and kind from the row).
// The reminders on the due day come from Хазин's round (api/_khazin.js → subReminders).
// Env (Vercel → Settings → Environment Variables, Production): NOWPAYMENTS_API_KEY, NOWPAYMENTS_IPN_SECRET, PUSH_SECRET.
// Without NOWPAYMENTS_API_KEY (test links) everything answers in demo mode: the screens work, nothing is charged
// and no Pro is given. Every coin is converted by NOWPayments to the owner's main payout wallet (USDT TRC20).
import crypto from 'node:crypto';
import { notify } from './_hakim.js';
import { khImportant } from './_khadija.js';
import { str, rpc, siteOf, rawBody, telegram, brevo, esc, isEmail, TIERS, eur as eurOf, certificatePdf, founderMail } from './_founders.js';

const NP = 'https://api.nowpayments.io/v1';
const PLANS = { month: 3.99, year: 29.99, family: 44.99 };
const NAME = { month: 'Pro · месяц', year: 'Pro · год', family: 'Family · год', gift: 'Подари Pro', support: 'Поддержка проекта', f100: 'Круг основателей · Основатель', f250: 'Круг основателей · Ансар', f500: 'Круг основателей · Мухсин', f1000: 'Круг основателей · Партнёр' };
// Other amounts a coin list may be asked for (sadaqa €5–50, the founders' levels).
const AMOUNTS = [5, 10, 20, 50, 100, 250, 500, 1000];
const SADAQA_EUR = [5, 10, 20, 50];
// «Сервисы» as a store (supabase/store-pay.sql, prices approved by Ильгиз 13.12.2026): '<service>:<m|y|q>' → €.
// The same table is in the database (_lm_store_eur) and in src/svcStore.ts.
export const STORE = {
  'all:m': 9.99, 'all:y': 79.99, 'family:m': 14.99, 'nikah:m': 1.99, 'nikah:q': 4.99,
  'arabic:m': 2.99, 'arabic:y': 23.99, 'english:m': 2.99, 'english:y': 23.99, 'food:m': 2.99, 'food:y': 23.99,
  'books:m': 1.99, 'books:y': 15.99, 'workout:m': 1.99, 'workout:y': 15.99,
  'mentor:m': 9.99, 'allm:m': 16.99,
  // «Детские игры», every game (27.12.2026, supabase/kids-games-pay.sql)
  'games:m': 2.99, 'games:y': 23.99,
  // the wallet of paid courses (13.12.2026): top up €5, a course costs €1 from it (supabase/muallim.sql)
  'wallet:5': 5,
};
const STORE_NAME = { all: 'Всё включено', family: 'Family · Всё включено', nikah: 'Никах', arabic: 'Арабский', english: 'Английский', food: 'Питание', books: 'Книги с ИИ', workout: 'Тренировки', games: 'Детские игры', mentor: 'Наставник', allm: 'Всё включено + Наставник', wallet: 'Кошелёк курсов' };
const STORE_NAME_EN = { all: 'All inclusive', family: 'Family · All inclusive', nikah: 'Nikah', arabic: 'Arabic', english: 'English', food: 'Food', books: 'Books with AI', workout: 'Workouts', games: 'Kids’ games', mentor: 'Mentor', allm: 'All inclusive + Mentor', wallet: 'Courses wallet' };
const STORE_TERM = { m: ['месяц', '1 month'], y: ['год', '1 year'], q: ['3 месяца', '3 months'], 5: ['пополнить €5', 'top up €5'] };
/** 'arabic:m' → «Арабский · месяц». */
const storeName = (plan, en = false) => { const [s, t] = String(plan || '').split(':'); return `${(en ? STORE_NAME_EN : STORE_NAME)[s] || s} · ${(STORE_TERM[t] || ['', ''])[en ? 1 : 0]}`; };
const NAME_EN = { month: 'Pro · 1 month', year: 'Pro · 1 year', family: 'Family · 1 year', gift: 'Pro as a gift', support: 'Supporter package', f100: 'Founders Circle · Founder', f250: 'Founders Circle · Ansar', f500: 'Founders Circle · Muhsin', f1000: 'Founders Circle · Partner' };
const nameOf = (plan, en = false) => (String(plan || '').includes(':') ? storeName(plan, en) : (en ? NAME_EN : NAME)[plan] || plan);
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

/** Not offered in Russia (28.12.2026, Ильгиз): no coins and no new payments. A payment already sent is still checked and given. */
const inRussia = (req) => String(req.headers?.['x-vercel-ip-country'] || '').toUpperCase() === 'RU';
const refuse = (res) => { res.setHeader('Cache-Control', 'no-store'); return res.status(451).json({ error: 'region' }); };

async function coinsOp(req, res) {
  if (inRussia(req)) return refuse(res);
  res.setHeader('Cache-Control', 'private, max-age=300');
  const asked = Number(req.query?.eur);
  const plan = AMOUNTS.includes(asked) || Object.values(STORE).includes(asked) ? '' : PLANS[req.query?.plan] ? req.query.plan : 'year';
  const price = plan ? PLANS[plan] : asked;
  try {
    const all = await coins();
    const top = TOP.filter((c) => all.includes(c.code));
    const est = [];
    for (const c of top) est.push(await estimate(price, c.code).catch((e) => { console.error('crypto-estimate', c.code, e?.message); return null; }));
    return res.status(200).json({ demo: !key(), plan, eur: price, top: top.map((c, i) => ({ ...c, amount: est[i] })), other: all.filter((c) => !TOP.some((t) => t.code === c)).slice(0, 400) });
  } catch (e) { console.error('crypto-coins', e?.message); return res.status(502).json({ error: 'np' }); }
}

async function newOp(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (inRussia(req)) return refuse(res);
  const b = await body(req);
  const uid0 = str(b.uid, 40), token0 = str(b.token, 80);
  // The next month of a monthly one: what to pay comes from its row, not from the app.
  let sub = null;
  if (b.sub && /^[0-9a-f-]{36}$/.test(String(b.sub)) && key()) {
    sub = await rpc('lm_crypto_sub_get', { p_uid: uid0, p_token: token0, p_id: String(b.sub) }).catch(() => null);
    if (!sub || sub.status === 'stopped') return res.status(400).json({ error: sub ? 'stopped' : 'input' });
    if (sub.kind === 'pro') { b.kind = 'pro'; b.plan = 'month'; } else { b.kind = 'sadaqa'; b.skind = sub.plan; b.eur = Number(sub.eur); b.sign = sub.sign; b.wall = sub.wall; }
  }
  const kind = b.kind === 'founder' || b.kind === 'sadaqa' || b.kind === 'svc' ? b.kind : 'pro';
  const coin = str(b.coin, 20).toLowerCase();
  const uid = str(b.uid, 40), token = str(b.token, 80), lang = b.lang === 'en' ? 'en' : 'ru';
  // What is bought and for how much (founder: the level's price; sadaqa: €5–50, once).
  const tier = kind === 'founder' && TIERS[b.tier] ? b.tier : '';
  const skind = kind === 'sadaqa' ? (b.skind === 'support' ? 'support' : b.skind === 'gift' ? 'gift' : '') : '';
  const sEur = Number(b.eur);
  const sPlan = kind === 'svc' && STORE[`${b.svc}:${b.plan}`] ? `${b.svc}:${b.plan}` : '';
  const plan = kind === 'pro' ? (PLANS[b.plan] ? b.plan : '') : kind === 'founder' ? tier : kind === 'svc' ? sPlan : skind;
  const price = kind === 'pro' ? PLANS[plan] : kind === 'founder' ? (tier ? TIERS[tier].amount / 100 : 0) : kind === 'svc' ? STORE[plan] || 0 : SADAQA_EUR.includes(sEur) ? sEur : 0;
  const fName = str(b.name, 60), fEmail = str(b.email, 120).toLowerCase();
  if (!plan || !price || !/^[a-z0-9]{2,20}$/.test(coin) || !uid || !token) return res.status(400).json({ error: 'input' });
  if (kind === 'founder' && (!fName || !isEmail(fEmail))) return res.status(400).json({ error: 'input' });
  const monthly = kind !== 'svc' && (Boolean(sub) || (b.monthly === true && (kind === 'sadaqa' || plan === 'month')));
  if (!key()) {
    // Demo: a believable address and amount, nothing saved, nothing charged.
    const amount = round(price * (DEMO_RATE[coin] ?? 1), coin);
    const addr = coin.endsWith('trc20') || coin === 'trx' ? 'TDemo7xQ4v2LmN8pRk3WsYbHc9JfUe5Ag1' : coin === 'btc' ? 'bc1qdemo7x4v2lmn8prk3wsybhc9jfue5ag1x0' : '0xDem0000000000000000000000000000000c0FFEE';
    return res.status(200).json({ ok: true, demo: true, id: `demo-${Date.now()}`, kind, plan, eur: price, monthly, sub: monthly ? String(b.sub || 'demo') : null, pay_currency: coin, pay_amount: amount, pay_address: addr, extra: null, expires: new Date(Date.now() + 20 * 60000).toISOString(), status: 'waiting' });
  }
  const secret = process.env.PUSH_SECRET;
  if (!secret) return res.status(503).json({ error: 'noenv' });
  let p = null;
  if (monthly && !sub) {
    sub = await rpc('lm_crypto_sub_new', { p_uid: uid, p_token: token, p_kind: kind, p_plan: plan, p_eur: price, p_sign: b.sign === 'nick' ? 'nick' : 'secret', p_wall: str(b.wall, 40), p_email: str(b.email, 120), p_lang: lang }).catch((e) => { console.error('crypto-new: sub', e?.message); return null; });
    if (!sub || sub.error) return res.status(sub?.error === 'many' ? 429 : 400).json({ error: sub?.error || 'prepare' });
  }
  try {
    if (kind === 'svc') { const [svc, term] = plan.split(':'); p = await rpc('lm_store_prepare', { p_uid: uid, p_token: token, p_svc: svc, p_plan: term, p_email: str(b.email, 120), p_lang: lang }); }
    else if (kind === 'pro') p = await rpc('lm_crypto_prepare', { p_uid: uid, p_token: token, p_plan: plan, p_email: str(b.email, 120), p_lang: lang });
    else {
      // The same pending row a card payment makes (founders.sql / sadaqa.sql), then the crypto payment for it.
      const ref = kind === 'founder'
        ? await rpc('lm_founder_prepare', { p_uid: uid, p_token: token, p_tier: tier, p_name: fName, p_email: fEmail, p_country: str(b.country, 60), p_wall: str(b.wall, 40), p_lang: lang })
        : await rpc('lm_sadaqa_prepare', { p_uid: uid, p_token: token, p_kind: skind, p_eur: price, p_mode: 'once', p_sign: b.sign === 'nick' ? 'nick' : 'secret', p_wall: str(b.wall, 40), p_lang: lang });
      if (ref) p = await rpc('lm_crypto_prepare_ref', { p_uid: uid, p_token: token, p_kind: kind, p_ref: ref, p_email: kind === 'founder' ? fEmail : str(b.email, 120), p_lang: lang });
    }
  } catch (e) { console.error('crypto-new: prepare', kind, e?.message); }
  if (!p || p.error) return res.status(p?.error === 'many' ? 429 : 400).json({ error: p?.error || 'prepare' });
  if (sub) await rpc('lm_crypto_sub_attach', { p_uid: uid, p_token: token, p_sub: sub.id, p_pay: p.id, p_coin: coin }).catch((e) => console.error('crypto-new: attach', e?.message));
  try {
    const site = siteOf(req);
    const j = await np('/payment', {
      method: 'POST',
      body: JSON.stringify({
        price_amount: price, price_currency: 'eur', pay_currency: coin, order_id: p.id,
        order_description: `Living Muslim ${nameOf(plan, lang === 'en')}${sub ? (lang === 'en' ? ' · every month' : ' · каждый месяц') : ''}`, ipn_callback_url: `${site}/api/invest?op=crypto-ipn`, is_fee_paid_by_user: false,
      }),
    });
    // The buyer's country for the accountant (EU VAT on digital services goes by it); khazin.sql, best-effort.
    const country = String(req.headers['x-vercel-ip-country'] || '').slice(0, 2);
    if (country) await rpc('lm_khazin_country', { p_secret: secret, p_id: p.id, p_country: country }).catch(() => null);
    const saved = await rpc('lm_crypto_attach', { p_secret: secret, p_id: p.id, p_np_id: String(j.payment_id), p_cur: j.pay_currency, p_amount: Number(j.pay_amount), p_address: j.pay_address, p_status: j.payment_status || 'waiting' });
    return res.status(200).json({ ok: true, id: p.id, no: saved?.no ?? p.no, kind, plan, eur: price, monthly: Boolean(sub), sub: sub?.id || null, pay_currency: j.pay_currency, pay_amount: Number(j.pay_amount), pay_address: j.pay_address, extra: j.payin_extra_id || null, expires: j.expiration_estimate_date || null, status: j.payment_status || 'waiting' });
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
    if (p?.fresh) await notifyOwner(p, siteOf(req)).catch(() => false);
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
  const plan = p.kind === 'svc' ? storeName(p.plan, en) : (en ? NAME_EN : NAME)[p.plan];
  const sq = p.kind === 'sadaqa';
  const ms = p.sub && typeof p.sub === 'object' ? p.sub : null;
  const next = ms?.next_due ? new Date(ms.next_due).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }) : '';
  const stop = ms ? await rpc('lm_crypto_sub_srv', { p_secret: process.env.PUSH_SECRET, p_id: ms.id }).catch(() => null) : null;
  const stopUrl = stop?.k ? `https://living-muslim.app/api/invest?op=crypto-stop&s=${stop.id}&k=${stop.k}` : '';
  const u0 = p.until || p.svc_until;
  const until = u0 ? new Date(u0).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const paid = `${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`;
  const rows = en
    ? [['Receipt', p.no], ['Plan', plan], ['Price', `€${p.eur}`], ['Paid', paid], ['Active until', until]]
    : [['Чек', p.no], ['Тариф', plan], ['Цена', `€${p.eur}`], ['Оплачено', paid], ['Действует до', until]];
  if (ms) rows.push(en ? ['Next payment', next] : ['Следующий платёж', next]);
  const html = `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px">
<h2 style="font-family:Georgia,serif;color:#11553a">${sq ? (en ? 'Thank you! JazakAllahu khayran' : 'Спасибо! Джазак Аллаху хайран') : p.kind === 'svc' ? (en ? 'Thank you! The service is open' : 'Спасибо! Сервис открыт') : en ? 'Thank you! Your plan is active' : 'Спасибо! Тариф включён'}</h2>
<table style="border-collapse:collapse;width:100%">${rows.filter(([, v]) => v).map(([a, b]) => `<tr><td style="padding:6px 0;color:#6b5b47">${esc(a)}</td><td style="padding:6px 0;text-align:right"><b>${esc(String(b))}</b></td></tr>`).join('')}</table>
<p>${sq ? (p.plan === 'gift' ? (en ? 'The months of Pro go to people who asked for it; nobody learns who you are.' : 'Месяцы Pro уходят тем, кто попросил; кто ты, никто не узнает.') : (en ? 'The «Supporter» mark is in your profile now.' : 'Значок «Сторонник» уже в профиле.')) : ms ? '' : p.kind === 'svc' ? (en ? 'Nothing renews by itself.' : 'Ничего не продлится само.') : en ? 'Nothing renews by itself. Three days before the end the assistant will remind you, and you decide.' : 'Ничего не продлится само. За 3 дня до конца помощник напомнит, а решишь ты.'}</p>
${ms ? `<p>${en ? `Every month: on ${esc(next)} we will send a letter and a notification with a link to pay. Nothing is charged by itself.` : `Каждый месяц: ${esc(next)} пришлём письмо и уведомление со ссылкой на оплату. Само ничего не спишется.`}${stopUrl ? ` <a href="${stopUrl}" style="color:#6b5b47">${en ? 'Stop' : 'Остановить'}</a>` : ''}</p>` : ''}
<p style="font-style:italic">${en ? 'BarakAllahu feek.' : 'БаракаЛлаху фика.'}</p>
<p style="color:#6b5b47;font-size:12px">Living Muslim · <a href="https://living-muslim.app/app/?src=mail-receipt" style="color:#6b5b47">living-muslim.app</a></p></div>`;
  await brevo({ sender: { email: sender, name: 'Living Muslim' }, to: [{ email: p.email }], subject: en ? `Living Muslim receipt ${p.no}` : `Чек Living Muslim ${p.no}`, htmlContent: html }, 'crypto');
}
export async function notifyOwner(p, site = 'https://living-muslim.app') {
  // A founder: one urgent «Взнос основателя» in founderDone (09.12.2026), not a second «Пришла оплата».
  if (!(p.kind === 'founder' && p.founder)) await khadijaPay(p).catch(() => 0);
  return notifyOwner0(p, site);
}
/** Хадиджа (07.12): a payment of €100 and more goes to the owner at once (rule «Пришла оплата от €100»), the rest into her evening digest. */
async function khadijaPay(p) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return 0;
  const what = p.kind === 'founder' ? 'Круг основателей' : p.kind === 'sadaqa' ? (p.sadaqa?.kind === 'gift' ? 'Подарили Pro' : 'Поддержка проекта') : (nameOf(p.plan) || 'оплата');
  return notify(secret, 'Хазин · оплата', `Пришла оплата: ${what}, €${p.eur}.`, { agent: 'khazin', kind: 'money', eur: Number(p.eur) || 0, url: '/app/?go=khazin' });
}
async function notifyOwner0(p, site) {
  if (p.kind === 'founder' && p.founder) return founderDone(p, site);
  if (p.kind === 'sadaqa' && p.sadaqa) {
    await receipt(p).catch((e) => console.error('crypto: receipt', e?.message));
    const s = p.sadaqa;
    await telegram([s.kind === 'gift' ? '<b>Подарили Pro (крипта)</b> 🤲' : '<b>Новый сторонник (крипта)</b> 💚', `€${s.eur}${p.sub ? ` · каждый месяц, ${p.sub.months}-й` : ''} · ${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`,
      s.kind === 'gift' ? `Открыто людям: ${s.opened}, ждёт в запасе: ${s.pooled}` : `На стене: ${s.wall || 'анонимно'}`, '', 'Все: Штаб → Хазин'].join('\n'), 'crypto').catch(() => false);
    return;
  }
  await receipt(p).catch((e) => console.error('crypto: receipt', e?.message));
  await telegram([`<b>Оплата криптой</b> 💚`, `${nameOf(p.plan)} · €${p.eur}${p.sub ? ` · каждый месяц, ${p.sub.months}-й` : ''}`, `${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`, p.until ? `Pro до ${new Date(p.until).toLocaleDateString('ru-RU')}` : p.svc_until ? `Открыт до ${new Date(p.svc_until).toLocaleDateString('ru-RU')}` : '', '', 'Все: Штаб → Хазин'].filter(Boolean).join('\n'), 'crypto');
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
    if (p?.fresh) await notifyOwner(p, siteOf(req)).catch(() => false);
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('crypto-ipn: save', e?.message); return res.status(500).json({ error: 'save' }); }
}

// «Остановить» from the letter: a small page, no sign-in (the link carries the row's key).
async function stopOp(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const id = String(req.query?.s || ''), k = String(req.query?.k || '');
  const r = /^[0-9a-f-]{36}$/.test(id) && /^[0-9a-f]{32}$/.test(k) ? await rpc('lm_crypto_sub_stop_k', { p_id: id, p_k: k }).catch(() => null) : null;
  const en = r?.lang === 'en';
  const what = r ? (r.kind === 'pro' ? 'Pro' : r.plan === 'gift' ? (en ? 'Pro as a gift' : 'Подари Pro') : (en ? 'support' : 'поддержка проекта')) : '';
  const msg = r ? (en ? `Stopped: ${what}, €${r.eur} a month. No more letters about it. Thank you for everything you gave!` : `Остановлено: ${what}, €${r.eur} в месяц. Писем об этом больше не будет. Спасибо за всё, что ты сделал(а)!`)
    : 'Ссылка не подошла. Остановить можно в приложении: Профиль → Поддержать → «Мои ежемесячные». · This link did not work. You can stop it in the app: Profile → Support → “My monthly”.';
  return res.status(r ? 200 : 404).send(`<!doctype html><html lang="${en ? 'en' : 'ru'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Living Muslim</title><body style="font-family:Arial,sans-serif;background:#f6efe3;color:#2b2219;display:grid;place-items:center;min-height:90vh;margin:0"><div style="max-width:420px;padding:24px;text-align:center"><h2 style="font-family:Georgia,serif;color:#11553a">Living Muslim</h2><p>${esc(msg)}</p><p><a href="https://living-muslim.app/app/" style="color:#11553a">${en ? 'Open the app' : 'Открыть приложение'}</a></p></div></body></html>`);
}

export default async function cryptoOp(op, req, res) {
  if (op === 'crypto-stop') return stopOp(req, res);
  if (op === 'crypto-where') { res.setHeader('Cache-Control', 'no-store'); return res.status(200).json({ ru: inRussia(req) }); }
  if (op === 'crypto-coins') return coinsOp(req, res);
  if (op === 'crypto-new') return newOp(req, res);
  if (op === 'crypto-check') return checkOp(req, res);
  if (op === 'crypto-ipn') return ipnOp(req, res);
  return res.status(404).json({ error: 'op' });
}

// A founder paid with crypto: what the Stripe webhook does (api/_founder-paid.js): Telegram, the letter with the certificate PDF.
async function founderDone(p, site) {
  const f = p.founder;
  const t = TIERS[f.tier] || TIERS.f100;
  // 09.12.2026 (схема команды шаг 3): urgent through Хадиджа «от Хазина»; Telegram only while «Копия в Telegram» is on.
  await khImportant(process.env.PUSH_SECRET, {
    kind: 'founder', agent: 'khazin', title: 'Взнос основателя', url: '/app/?go=khazin',
    body: `Взнос в «Круг основателей» криптой: ${t.ru}, ${eurOf(f.amount)}. Сертификат ${f.code} уходит письмом.`,
    tg: () => telegram(['<b>Новый основатель (крипта)</b> 🎉', `<b>Уровень:</b> ${t.ru} · ${eurOf(f.amount)}`, `<b>Оплачено:</b> ${p.actually_paid ?? p.pay_amount} ${String(p.pay_currency || '').toUpperCase()}`, `<b>Имя:</b> ${esc(f.name)}`, `<b>Почта:</b> ${esc(f.email)}`, f.country ? `<b>Страна:</b> ${esc(f.country)}` : '', `<b>На стене:</b> ${f.wall ? esc(f.wall) : 'анонимно'}`, `<b>Сертификат:</b> ${f.code}`, '', 'Все: Штаб → Хазин'].filter((x) => x !== '').join('\n'), 'crypto'),
  }).catch(() => false);
  const sender = process.env.BREVO_SENDER;
  if (!process.env.BREVO_API_KEY || !sender || !f.email) return;
  let attachment = {};
  try { attachment = { attachment: [{ content: (await certificatePdf(f)).toString('base64'), name: `LivingMuslim-${f.code}.pdf` }] }; }
  catch (e) { console.error('crypto: founder pdf', e?.message); }
  const m = founderMail(f, site);
  await brevo({ sender: { name: 'Living Muslim', email: sender }, replyTo: { email: sender, name: 'Living Muslim' }, to: [{ email: f.email, name: f.name }], subject: m.subject, htmlContent: m.html, ...attachment }, 'crypto')
    .catch((e) => console.error('crypto: founder mail', e?.message));
}
