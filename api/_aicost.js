// What the AI costs (06.12.2026, «Для владельца» → Хаким → Оплаты).
// Anthropic has no API for the prepaid balance, so every answer of Claude is counted here: aiClient(src) is the
// usual Anthropic client whose messages.create (and beta.messages.create) also adds the tokens and the dollars of
// the answer to the day's row in lm_ai_cost (supabase/billing.sql). Hakim then shows «осталось ≈ $X» from the
// owner's last «Я пополнил» / «Сейчас там $…» minus what was counted since.
// An answer refused for money («credit balance is too low») is written to lm_ai_cost_err: Hakim pushes at once.
// src names who spends: app (Марьям и Юсуф), guest (лендинг), hakim, katiba, blog, book, food, translate, khutba,
// circle, remember, transcribe, hq, amin. Prices: $ per million tokens, from the Claude API price list (03.11.2026).
import Anthropic from '@anthropic-ai/sdk';
import { guardSrc, pauseSettings } from './_pause.js';
import { guardBudget } from './_budget.js';
import { TASKS, routeOf, withCache, gwCreate, gwCost, weak, countTask, keepSample, keyOf } from './_models.js';
import { withLearn } from './_learn.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

// in, out, cache read, cache write (5 minutes); a 1-hour cache write costs 2x input.
export const PRICES = {
  'claude-sonnet-5-5': [2, 10, 0.1, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5': [2, 10, 0.2, 2.5],
  'claude-opus-4-8': [5, 25, 0.5, 6.25],
};
const WEB_SEARCH = 0.01; // $10 per 1000 searches

/** Dollars of one answer from its usage block. */
export function costOf(model, u) {
  if (!u) return 0;
  const p = PRICES[model] || PRICES[Object.keys(PRICES).find((m) => String(model || '').startsWith(m)) || 'claude-sonnet-5-5'];
  const cin = u.input_tokens || 0, cout = u.output_tokens || 0, cr = u.cache_read_input_tokens || 0, cw = u.cache_creation_input_tokens || 0;
  const cw1h = u.cache_creation?.ephemeral_1h_input_tokens || 0;
  // Haiku 5.5 costs 5x above 100K prompt tokens.
  const big = String(model).startsWith('claude-haiku-5-5') && cin + cr + cw > 100000 ? 5 : 1;
  const usd = (cin * p[0] + cout * p[1] + cr * p[2] + (cw - cw1h) * p[3] + cw1h * p[0] * 2) * big / 1e6;
  return usd + (u.server_tool_use?.web_search_requests || 0) * WEB_SEARCH;
}

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(3000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
}

/** Count one answer (never throws: counting must not break an answer). */
export async function countAnswer(src, model, usage) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !usage) return;
  const u = usage;
  await rpc('lm_ai_cost_add', {
    p_secret: secret, p_src: src, p_model: String(model || '').slice(0, 40),
    p_in: u.input_tokens || 0, p_out: u.output_tokens || 0, p_cr: u.cache_read_input_tokens || 0, p_cw: u.cache_creation_input_tokens || 0,
    p_web: u.server_tool_use?.web_search_requests || 0, p_usd: Number(costOf(model, u).toFixed(6)),
  }).catch(() => {});
}

const NO_MONEY = /credit balance|billing|insufficient|payment required|purchase credits/i;

/** A failed call: only money problems are written down (they stop every assistant at once). */
async function countError(src, e) {
  const secret = process.env.PUSH_SECRET;
  const msg = String(e?.message || e || '');
  if (!secret || !NO_MONEY.test(msg)) return;
  await rpc('lm_ai_cost_err', { p_secret: secret, p_src: src, p_msg: msg.slice(0, 300) }).catch(() => {});
}

function wrap(target, src) {
  const create = target.create.bind(target);
  target.create = async (params, opts) => {
    // A paused assistant (Штаб → Команда, api/_pause.js) makes no calls at all.
    await guardSrc(src);
    // «Модель под задачу» (08.12.2026, api/_models.js): the task of the call and the model the owner chose for it.
    let task = null, trial = null;
    if (params && ('task' in params || 'trial' in params)) { ({ task = null, trial = null } = params); params = { ...params }; delete params.task; delete params.trial; }
    // «Доли бюджета» (09.12.2026, api/_budget.js): over the share and the reserve the work waits.
    await guardBudget(src, task);
    let route = null;
    if (task) {
      const S = trial ? { models: { [task]: trial } } : await pauseSettings(process.env.PUSH_SECRET || '').catch(() => null);
      route = routeOf(task, params?.model, S);
    }
    // «Обучение» (07.12.2026, api/_learn.js): the assistant's accepted rules and the pieces of its materials that fit.
    const raw = params; // kept for «Проба» without the training (it is added again then)
    params = await withLearn(src, params);
    if (route && TASKS[task]?.cache && !route.gw) params = withCache(params);
    // the usual way: as the code wrote it
    if (!route || (route.model === params.model && !route.gw)) {
      let r;
      try { r = await create(params, opts); } catch (e) { await countError(src, e); throw e; }
      // a stream (stream: true) has no usage yet: those are not used in this app
      if (r && r.usage) await countAnswer(src, r.model || params?.model, r.usage);
      if (route && r?.usage) { await countTask(task, route.key, costOf(r.model || params.model, r.usage)); if (!trial) await keepSample(task, raw, r, route.key); }
      return r;
    }
    // the owner's choice; a miss of a cheaper one goes again on the usual model at once
    let r = null, miss = false;
    try {
      r = route.gw ? await gwCreate(route.gw, params) : await create({ ...params, model: route.model }, opts);
    } catch (e) {
      if (!route.cheaper || trial) { await countError(src, e); throw e; }
      miss = true;
    }
    if (r?.usage) {
      const usd = route.gw ? gwCost(route.key, r.usage) : costOf(r.model || route.model, r.usage);
      if (!route.gw) await countAnswer(src, r.model || route.model, r.usage);
      if (!miss && route.cheaper && !trial && weak(r, params)) miss = true;
      await countTask(task, route.key, usd, miss);
    }
    if (miss) {
      try { r = await create(params, opts); } catch (e) { await countError(src, e); throw e; }
      if (r?.usage) { await countAnswer(src, r.model || params.model, r.usage); await countTask(task, keyOf(params.model), costOf(r.model || params.model, r.usage)); }
      return r;
    }
    if (!trial && r) await keepSample(task, raw, r, route.key);
    return r;
  };
}

/** The Anthropic client that counts what it spends. */
export function aiClient(src) {
  const c = new Anthropic();
  wrap(c.messages, src);
  wrap(c.beta.messages, src);
  return c;
}
