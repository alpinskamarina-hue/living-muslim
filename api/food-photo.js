// «Фото еды»: the phone sends one food photo (already shrunk to ~1024 px JPEG); Claude names the dishes on it
// with grams, a calorie range and macros. The photo is not stored anywhere: it lives only in this request.
// Limit: 30 recognised photos a day per person (supabase/food-photo.sql); the owner has none.
// Also «Корзина»: task 'price' (a price tag, Haiku, not counted) and task 'receipt' (a till receipt, counted).
import { aiClient } from './_aicost.js';
import { logUsage } from './_route.js';
import { take } from './_rl.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const MODEL = 'claude-sonnet-5-5';
const DAILY_LIMIT = 30; // the mini-app shows 3 a day without a plan, more with it (src/components/FoodApp.tsx)
const MAX_B64 = 3_000_000; // ~2.2 MB image

const client = aiClient('food'); // counted for «Оплаты» (api/_aicost.js)

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  return { status: r.status, body: r.ok ? await r.json().catch(() => null) : null };
}

async function who(token) {
  if (!token) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j?.id ? j : null;
}

const SCHEMA = {
  type: 'object',
  properties: {
    food: { type: 'boolean', description: 'true if the photo shows food or drink that can be estimated' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'short dish name in the requested language, e.g. «Плов с говядиной»' },
          grams: { type: 'number', description: 'estimated weight of what is visible, in grams (ml for drinks)' },
          pieces: { type: 'number', description: 'number of pieces if the food is counted in pieces (eggs, flatbread, dates, slices), else 0' },
          unit: { type: 'string', description: 'word for one piece in the requested language (шт, кусок, slice), empty if not counted' },
          kcal_low: { type: 'number' },
          kcal_high: { type: 'number' },
          protein: { type: 'number', description: 'grams' },
          fat: { type: 'number', description: 'grams' },
          carbs: { type: 'number', description: 'grams' },
          box: {
            type: 'array', items: { type: 'number' },
            description: 'where the dish is on the photo: [x, y] of its centre, each 0..1 from the top-left',
          },
        },
        required: ['name', 'grams', 'pieces', 'unit', 'kcal_low', 'kcal_high', 'protein', 'fat', 'carbs', 'box'],
        additionalProperties: false,
      },
    },
    check: { type: 'string', description: 'empty, or one short gentle note when a dish often contains pork, alcohol or gelatin' },
    why: { type: 'string', description: 'when food is false: one short reason in the requested language (too dark, packaging, not food)' },
  },
  required: ['food', 'items', 'check', 'why'],
  additionalProperties: false,
};

const SYSTEM = `You estimate food from a single photo for the nutrition diary of Living Muslim, a habits app for Muslims.
List each separate dish or drink you can see (at most 8). Estimate the portion actually on the plate from plate size, cutlery and hands. Give calories as an honest range (low to high, about ±15–25%), and protein, fat and carbs in grams for the middle of the range. Typical home cooking of Central Asia, the Caucasus, the Middle East, Russia and Europe is common: name dishes the way people there do (плов, лагман, манты, шаурма, долма).
Write names and notes in the requested language.
If the photo is not food, is too dark or blurry, or shows only closed packaging, set food=false, items=[] and a short reason in why.
The check field: only when a visible dish commonly contains pork, alcohol or gelatin (sausage, pepperoni, ham, tiramisu, gummies, some desserts and sauces), one short neutral sentence suggesting to check the ingredients. Never call anything haram or halal, never give a ruling. Otherwise leave it empty.`;

// «Халяль-сканер», product not in the database: read the ingredient list off a photo of the pack, word for word.
// The app checks the words itself; the model never gives a ruling.
const ING_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'true if an ingredient list is readable on the photo' },
    name: { type: 'string', description: 'product name if visible on the pack, else empty' },
    ingredients: { type: 'string', description: 'the ingredient list copied word for word in its original language, including E-numbers; empty if not readable' },
    halal_logo: { type: 'boolean', description: 'true only if a halal logo or the word halal/helal/حلال is clearly printed on the pack' },
    why: { type: 'string', description: 'when ok is false: one short reason in the requested language (too blurry, no ingredient list on the photo)' },
  },
  required: ['ok', 'name', 'ingredients', 'halal_logo', 'why'],
  additionalProperties: false,
};

const ING_SYSTEM = `You read food packaging for the halal ingredient checker of Living Muslim, a habits app for Muslims.
Copy the ingredient list from the photo exactly as printed, in its original language, with E-numbers and percentages. Do not translate, summarise or add anything. If the list continues off the photo, copy what is visible.
Say whether a halal logo or the word halal/helal/حلال is clearly printed. Never judge whether the product is halal or haram.
If no ingredient list is readable, set ok=false, ingredients="" and give a short reason in why, in the requested language.`;

// «Что съел?» by hand, dish not in the table: a rough guess from the words alone («кофе со сливками»).
// Text is cheap, so it does not take from the 10 photos a day; it still needs sign-in.
const TEXT_MODEL = 'claude-haiku-5-5';
const TEXT_SCHEMA = {
  type: 'object',
  properties: {
    food: { type: 'boolean', description: 'true if the words describe food or drink' },
    name: { type: 'string', description: 'short tidy dish name in the requested language' },
    grams: { type: 'number', description: 'the portion meant (from the words, else one typical serving), grams or ml' },
    kcal: { type: 'number', description: 'calories of that portion, middle estimate' },
    protein: { type: 'number' }, fat: { type: 'number' }, carbs: { type: 'number' },
    portion: { type: 'string', description: 'the assumed portion in a few words in the requested language, e.g. «чашка 250 мл, 2 ст. л. сливок»' },
  },
  required: ['food', 'name', 'grams', 'kcal', 'protein', 'fat', 'carbs', 'portion'],
  additionalProperties: false,
};
const TEXT_SYSTEM = `You estimate one food or drink from a short text for the nutrition diary of Living Muslim.
If the text gives an amount (300 г, 2 шт, большая чашка), use it; otherwise assume one ordinary serving and say which in portion.
Give calories for that portion as one middle estimate and protein, fat and carbs in grams. Home cooking of Central Asia, the Caucasus, the Middle East, Russia and Europe is common.
Write name and portion in the requested language. If the text is not food or drink, set food=false and zeros.`;

// «Корзина»: a price tag in a shop. Cheap (Haiku), so like the text guess it does not take from the 10 photos a day.
const PRICE_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'true if a shelf price tag or a price sticker with a readable price is on the photo' },
    name: { type: 'string', description: 'short product name as a shopper would say it, in the requested language (translate Dutch/German/etc.), with size if printed, e.g. «Молоко Campina 1 л»' },
    price: { type: 'number', description: 'the price for ONE item the shopper pays now, before multi-buy deals; if a single-item discount is shown (old price crossed out), the new price' },
    old_price: { type: 'number', description: 'crossed-out regular price if shown, else 0' },
    deal: { type: 'string', enum: ['none', '2for1', '3for2', '2nd50', 'pct'], description: 'multi-buy deal printed on the tag: 2for1 = 1+1 gratis / 2e gratis / 2 for the price of 1; 3for2 = 2+1 gratis; 2nd50 = 2e halve prijs / second at half price; pct = a percentage off applied at the till (e.g. 25% korting) that is NOT yet in price; else none' },
    pct: { type: 'number', description: 'percentage for deal=pct, else 0' },
    why: { type: 'string', description: 'when ok is false: one short reason in the requested language' },
  },
  required: ['ok', 'name', 'price', 'old_price', 'deal', 'pct', 'why'],
  additionalProperties: false,
};
const PRICE_SYSTEM = `You read supermarket price tags for the shopping basket of Living Muslim, a habits app for Muslims.
Tags may be in Dutch, German, French, English, Turkish, Russian or other languages. Read the product name, the price per item and any deal.
Prices like "1,49" or "1.49" or "149" in large print with small cents mean 1.49. Ignore unit prices per kg or per litre (per kg, /L, prijs per liter) unless no other price is printed.
Never invent a price: if no price is readable, set ok=false.`;

// «Корзина»: a till receipt, to check it against the basket. Takes one photo from the daily limit.
const RECEIPT_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'true if a shop receipt with readable lines is on the photo' },
    shop: { type: 'string', description: 'shop name if printed, else empty' },
    total: { type: 'number', description: 'the total paid (TOTAAL / SUMME / TOTAL / ИТОГ), 0 if not visible' },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'the line text as printed (short)' },
          qty: { type: 'number', description: 'quantity on the line, 1 if not shown' },
          amount: { type: 'number', description: 'the amount of the line; discounts as negative amounts' },
        },
        required: ['name', 'qty', 'amount'],
        additionalProperties: false,
      },
    },
    why: { type: 'string', description: 'when ok is false: one short reason in the requested language' },
  },
  required: ['ok', 'shop', 'total', 'lines', 'why'],
  additionalProperties: false,
};
const RECEIPT_SYSTEM = `You read a shop receipt for the shopping basket of Living Muslim. Copy every purchased line with its quantity and amount, in order, as printed (at most 80 lines).
Discount, bonus or korting lines are separate lines with negative amounts. Skip payment, VAT/BTW, change and loyalty-points lines. Give the total paid.
Never invent lines: copy only what is readable. If this is not a receipt or nothing is readable, set ok=false.`;

async function priceTag(b, img, type, res) {
  try {
    const r = await client.beta.messages.create({
      model: TEXT_MODEL,
      max_tokens: 800,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { format: { type: 'json_schema', schema: PRICE_SCHEMA } },
      system: PRICE_SYSTEM,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type: type, data: img } },
        { type: 'text', text: `Language: ${b.lang === 'en' ? 'English' : 'Russian'}. Read this price tag.` },
      ] }],
    });
    logUsage('basket-price', TEXT_MODEL, r.usage);
    const raw = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
    let out;
    try { out = JSON.parse(raw); } catch { out = null; }
    const price = Math.round(Math.max(0, Math.min(10000, Number(out?.price) || 0)) * 100) / 100;
    if (r.stop_reason === 'refusal' || !out || !out.ok || !price) return res.status(200).json({ ok: false, why: String(out?.why || '').slice(0, 200) });
    const deal = ['2for1', '3for2', '2nd50', 'pct'].includes(out.deal) ? out.deal : '';
    return res.status(200).json({
      ok: true, name: String(out.name || '').slice(0, 60), price,
      old: Math.round(Math.max(0, Math.min(10000, Number(out.old_price) || 0)) * 100) / 100,
      deal, pct: deal === 'pct' ? Math.max(1, Math.min(90, Math.round(Number(out.pct) || 0))) : 0,
    });
  } catch (e) {
    const status = e?.status || 500;
    console.error('basket-price failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}

async function textGuess(b, res) {
  const text = String(b.text || '').trim().slice(0, 120);
  if (text.length < 2) return res.status(400).json({ error: 'text' });
  try {
    const r = await client.beta.messages.create({
      model: TEXT_MODEL,
      max_tokens: 600,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { format: { type: 'json_schema', schema: TEXT_SCHEMA } },
      system: TEXT_SYSTEM,
      messages: [{ role: 'user', content: `Language: ${b.lang === 'en' ? 'English' : 'Russian'}. Food: ${text}` }],
    });
    logUsage('food-text', TEXT_MODEL, r.usage);
    const raw = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
    let out;
    try { out = JSON.parse(raw); } catch { out = null; }
    if (r.stop_reason === 'refusal' || !out || !out.food) return res.status(200).json({ food: false });
    const n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    return res.status(200).json({
      food: true, name: String(out.name || text).slice(0, 40), grams: n(out.grams, 3000), k: n(out.kcal, 5000),
      p: n(out.protein, 500), f: n(out.fat, 500), c: n(out.carbs, 1000), portion: String(out.portion || '').slice(0, 80),
    });
  } catch (e) {
    const status = e?.status || 500;
    console.error('food-text failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'nokey' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  if (b.task === 'text') {
    const tk = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').slice(0, 4000);
    const u = await who(tk).catch(() => undefined);
    if (u === undefined) return res.status(502).json({ error: 'auth' });
    if (!u) return res.status(401).json({ error: 'signin' });
    if (!(await take('food_text', u.id))) return res.status(429).json({ error: 'limit' });
    return textGuess(b, res);
  }
  const img = typeof b.image === 'string' ? b.image.replace(/^data:image\/\w+;base64,/, '') : '';
  const type = ['image/jpeg', 'image/png', 'image/webp'].includes(b.type) ? b.type : 'image/jpeg';
  if (!img || img.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(img.slice(0, 200))) return res.status(400).json({ error: 'image' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').slice(0, 4000);
  const user = await who(token).catch(() => undefined);
  if (user === undefined) return res.status(502).json({ error: 'auth' });
  if (!user) return res.status(401).json({ error: 'signin' });

  if (b.task === 'price') return priceTag(b, img, type, res);

  // If food-photo.sql is not run yet, the check is skipped rather than blocking everyone.
  // Named «got», not «take»: a local «take» shadowed the imported rate limiter for the whole handler (TDZ),
  // so every text guess crashed with «Cannot access 'take' before initialization» (13.12.2026).
  const got = await rpc('lm_photo_take', { p_limit: DAILY_LIMIT }, token).catch(() => ({ status: 0 }));
  if (got.body && got.body.ok === false) return res.status(429).json({ error: got.body.reason || 'limit', limit: got.body.limit });
  const counted = Boolean(got.body?.ok && !got.body.owner);
  const giveBack = () => (counted ? rpc('lm_photo_give', {}, token).catch(() => null) : null);
  const left = got.body?.owner ? null : got.body?.limit ? Math.max(0, got.body.limit - got.body.n) : null;

  if (b.task === 'receipt') {
    try {
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 6000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: RECEIPT_SCHEMA } },
        system: RECEIPT_SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: type, data: img } },
          { type: 'text', text: `Language for why: ${b.lang === 'en' ? 'English' : 'Russian'}. Copy the receipt.` },
        ] }],
      });
      logUsage('basket-receipt', MODEL, r.usage);
      const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
      let out;
      try { out = JSON.parse(text); } catch { out = null; }
      const m = (v) => Math.round(Math.max(-10000, Math.min(10000, Number(v) || 0)) * 100) / 100;
      const lines = Array.isArray(out?.lines) ? out.lines.slice(0, 80).map((l) => ({ name: String(l.name || '').slice(0, 60), qty: Math.max(1, Math.min(99, Math.round(Number(l.qty) || 1))), amount: m(l.amount) })).filter((l) => l.amount) : [];
      if (r.stop_reason === 'refusal' || !out || !out.ok || !lines.length) {
        await giveBack();
        return res.status(200).json({ ok: false, why: String(out?.why || '').slice(0, 200), left: left === null ? null : left + (counted ? 1 : 0) });
      }
      return res.status(200).json({ ok: true, shop: String(out.shop || '').slice(0, 40), total: m(out.total), lines, left });
    } catch (e) {
      await giveBack();
      const status = e?.status || 500;
      console.error('basket-receipt failed', status, e?.message);
      return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
    }
  }

  if (b.task === 'ingredients') {
    try {
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 3000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: ING_SCHEMA } },
        system: ING_SYSTEM,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: type, data: img } },
            { type: 'text', text: `Language for why: ${b.lang === 'en' ? 'English' : 'Russian'}. Copy the ingredient list.` },
          ],
        }],
      });
      logUsage('halal-photo', MODEL, r.usage);
      const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
      let out;
      try { out = JSON.parse(text); } catch { out = null; }
      const ingredients = String(out?.ingredients || '').slice(0, 2000).trim();
      if (r.stop_reason === 'refusal' || !out || !out.ok || !ingredients) {
        await giveBack();
        return res.status(200).json({ ok: false, why: String(out?.why || '').slice(0, 200), left: left === null ? null : left + (counted ? 1 : 0) });
      }
      return res.status(200).json({ ok: true, name: String(out.name || '').slice(0, 80), ingredients, halal_logo: Boolean(out.halal_logo), left });
    } catch (e) {
      await giveBack();
      const status = e?.status || 500;
      console.error('halal-photo failed', status, e?.message);
      return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
    }
  }

  try {
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: type, data: img } },
          { type: 'text', text: `Language: ${b.lang === 'en' ? 'English' : 'Russian'}. What food is on this photo?` },
        ],
      }],
    });
    logUsage('food-photo', MODEL, r.usage);
    if (r.stop_reason === 'refusal') { await giveBack(); return res.status(200).json({ food: false, items: [], why: '', left: left === null ? null : left + (counted ? 1 : 0) }); }
    const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('');
    let out;
    try { out = JSON.parse(text); } catch { out = null; }
    if (!out || !out.food || !Array.isArray(out.items) || !out.items.length) {
      await giveBack();
      return res.status(200).json({ food: false, items: [], why: String(out?.why || '').slice(0, 200), left: left === null ? null : left + (counted ? 1 : 0) });
    }
    const n = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
    const items = out.items.slice(0, 8).map((i) => ({
      name: String(i.name || '').slice(0, 60), grams: n(i.grams, 3000), pieces: Math.max(0, Math.min(50, Number(i.pieces) || 0)), unit: String(i.unit || '').slice(0, 12),
      lo: n(i.kcal_low, 5000), hi: Math.max(n(i.kcal_low, 5000), n(i.kcal_high, 5000)), p: n(i.protein, 500), f: n(i.fat, 500), c: n(i.carbs, 1000),
      x: Math.max(0, Math.min(1, Number(i.box?.[0]) || 0.5)), y: Math.max(0, Math.min(1, Number(i.box?.[1]) || 0.5)),
    })).filter((i) => i.name);
    return res.status(200).json({ food: true, items, check: String(out.check || '').slice(0, 300), left });
  } catch (e) {
    await giveBack();
    const status = e?.status || 500;
    console.error('food-photo failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
