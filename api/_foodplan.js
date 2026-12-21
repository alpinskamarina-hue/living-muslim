// «Питание» as a mini-app (13.12.2026, mockup approved by Ильгиз: /mnt/project-files/food-app/mockup.png).
// The AI part of the personal food plan: a week of halal meals under the person's mode, kcal target and budget;
// one meal swapped; three dinners «из того, что есть» (a text or a photo of the fridge); the recipe of one meal;
// the Friday review with one fix. Everything is stored on the phone (state.food.app); this file only asks Claude.
// Called from api/ask.js with op: 'foodplan' (one more function would pass Vercel's limit).
// Limits (api/_rl.js): food_plan 6 plans a day, food_ai 40 other calls a day.
import { HAIKU, SONNET, logUsage } from './_route.js';

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const num = (v, lo, hi, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const SLOTS = ['b', 'l', 'd', 's'];

/** Like api/_mentor.js: the model must answer with the one tool; optional fields stay optional. */
async function askTool(client, params, name) {
  const nudge = `\n\nAnswer only by calling the ${name} tool, once. No text outside the tool call.`;
  const msgs = params.messages;
  const last = msgs[msgs.length - 1];
  const content = Array.isArray(last.content) ? [...last.content, { type: 'text', text: nudge }] : String(last.content) + nudge;
  const withNudge = [...msgs.slice(0, -1), { ...last, content }];
  let r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: withNudge });
  if (!r.content.some((x) => x.type === 'tool_use' && x.name === name)) {
    const said = r.content.filter((x) => x.type === 'text' && x.text.trim());
    r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: [...withNudge, { role: 'assistant', content: said.length ? said : [{ type: 'text', text: '…' }] }, { role: 'user', content: `Call the ${name} tool now.` }] });
  }
  return r;
}
const toolOut = (r) => r.content.find((c) => c.type === 'tool_use')?.input;

const MODES = {
  mera: 'Мера: no calorie counting, three meals, the sunnah «one third» rule; the plan still names dishes and rough kcal',
  lose: 'Похудеть: a gentle deficit, never below the safe floor given, more protein, filling food',
  sport: 'Спорт и набор: more protein, more food on training days',
  keep: 'Поддерживать: hold the weight, eat evenly',
  preg: 'Жду малыша (pregnancy): no deficit, iron, folate, calcium; no raw meat or fish, no unpasteurised cheese',
  feed: 'Кормлю (breastfeeding): no sharp deficit, at least 1 800 kcal, more water',
};

const RULES = (b) => {
  const en = b.lang === 'en';
  return `You are the food planner inside Living Muslim, an app that helps Muslims build their day around the five prayers. You make simple, realistic home food for one ordinary person: dishes they can cook in 10–40 minutes from a normal shop (rice, lentils, chickpeas, chicken, eggs, oats, dates, vegetables, yoghurt, bread). Taste of the Muslim world is welcome (plov, shurpa, lentil soup, hummus, bulgur, dolma), kept simple.
Halal only: no pork, no alcohol in any form (also not in sauces or vanilla extract), no gelatin unless named halal, no doubtful E-numbers like E120 (carmine). Meat and chicken are assumed to be bought halal. Never invent hadith, verses or rulings; the only religious note allowed is the sunnah of dates, honey, olive oil, black seed, milk, talbina and the «one third» rule, mentioned briefly if at all.
Write dish names and ingredients in ${en ? 'English' : 'Russian'}, short, like a shopping list. Numbers: kcal to the nearest 10, protein in grams. Be honest about rough estimates. Medical limits the person gives are facts, respect them. Do not moralise, do not add disclaimers: the app shows its own.`;
};

const WEEK_TOOL = {
  name: 'save_week',
  description: 'Save the food plan for the 7 days given.',
  input_schema: {
    type: 'object',
    properties: {
      goal: { type: 'string', description: 'One short line about this week (max 90 characters), e.g. «−0,5 кг · ужины до Иши · 2 раза рыба».' },
      days: {
        type: 'array', description: 'Exactly 7 days in the order given.',
        items: {
          type: 'object',
          properties: {
            note: { type: 'string', description: 'Optional: one short note about the day (a fast, a training day, guests), max 80 characters.' },
            meals: {
              type: 'array', description: '3 to 4 meals: s is b (breakfast / suhoor on a fasting day), l (lunch; none on a fasting day), d (dinner / iftar), s (one snack, optional).',
              items: { type: 'object', properties: { s: { type: 'string', enum: ['b', 'l', 'd', 's'] }, n: { type: 'string', description: 'The dish or dishes, max 70 characters, e.g. «овсянка на воде, 2 яйца, 3 финика».' }, k: { type: 'integer', description: 'kcal of the whole meal' }, p: { type: 'integer', description: 'protein, grams' }, ing: { type: 'array', items: { type: 'string' }, description: 'Main ingredients with amounts for one portion, 2 to 7 items, e.g. «куриное бедро 150 г».' } }, required: ['s', 'n', 'k', 'p', 'ing'] },
            },
          },
          required: ['meals'],
        },
      },
      shop: { type: 'array', items: { type: 'string' }, description: 'The shopping list for the whole week, grouped sensibly, 10 to 30 lines with amounts, e.g. «курица, бёдра 1,2 кг». Staples the person surely has (salt, oil, tea) left out.' },
      cost: { type: 'number', description: 'Rough cost of the list in euros for an average European supermarket.' },
    },
    required: ['goal', 'days', 'shop', 'cost'],
  },
};

const MEAL_TOOL = {
  name: 'save_meal',
  description: 'Save the meal.',
  input_schema: { type: 'object', properties: { n: { type: 'string' }, k: { type: 'integer' }, p: { type: 'integer' }, ing: { type: 'array', items: { type: 'string' } } }, required: ['n', 'k', 'p', 'ing'] },
};
const OPTIONS_TOOL = {
  name: 'save_options',
  description: 'Save three meal options.',
  input_schema: { type: 'object', properties: { seen: { type: 'string', description: 'When a photo was given: what food you saw in it, one line, max 120 characters.' }, options: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', properties: { n: { type: 'string' }, k: { type: 'integer' }, p: { type: 'integer' }, min: { type: 'integer', description: 'cooking minutes' }, ing: { type: 'array', items: { type: 'string' } }, missing: { type: 'array', items: { type: 'string' }, description: 'What to buy for it that the person does not have, 0 to 3 items.' } }, required: ['n', 'k', 'p', 'min', 'ing'] } } }, required: ['options'] },
};
const RECIPE_TOOL = {
  name: 'save_recipe',
  description: 'Save the recipe.',
  input_schema: { type: 'object', properties: { min: { type: 'integer', description: 'minutes in all' }, portion: { type: 'string', description: 'e.g. «порция 400 г · на 2 дня», max 50 characters' }, ing: { type: 'array', items: { type: 'string' }, description: 'Ingredients with amounts for the portions named, 3 to 10 lines.' }, steps: { type: 'array', items: { type: 'string' }, description: '3 to 7 steps, each one short sentence with minutes where it helps.' }, k: { type: 'integer', description: 'kcal of one portion' }, p: { type: 'integer', description: 'protein of one portion, grams' } }, required: ['min', 'ing', 'steps', 'k', 'p'] },
};
const REVIEW_TOOL = {
  name: 'save_review',
  description: 'Save the review of the week.',
  input_schema: { type: 'object', properties: { text: { type: 'string', description: '3 to 5 short sentences: what went well, the one weak spot with numbers, what you suggest. Warm, no shame, like a coach who is also a brother or sister in faith. May open with «Альхамдулиллях».' }, fix: { type: 'string', description: 'The ONE change for next week in one line, max 110 characters, concrete (what, how much, when).' }, title: { type: 'string', description: 'The week in 3–6 words for the top of the card, e.g. «Неделя ровная, −0,5 кг».' } }, required: ['text', 'fix', 'title'] },
};

const person = (b) => {
  const t = b.target && typeof b.target === 'object' ? b.target : null;
  const lines = [
    `Mode: ${MODES[b.mode] || MODES.mera}.`,
    t ? `Daily target: ${num(t.k, 800, 6000)} kcal, protein ${num(t.p, 20, 400)} g${t.floor ? ' (this is already the safe floor, do not go lower)' : ''}.` : 'No calorie target (Мера): about 1 800–2 200 kcal of plain food, no counting on screen.',
    b.sex === 'f' ? 'The person is a sister.' : 'The person is a brother.',
    b.age ? `Age ${num(b.age, 10, 100)}.` : '',
    b.budget ? `Budget for food: about €${num(b.budget, 5, 1000)} a week for one person.` : 'Budget: modest.',
    str(b.avoid, 200) ? `Does not eat / allergies / limits: ${str(b.avoid, 200)}.` : '',
    arr(b.likes, 25).length ? `Ate lately (likes, from the diary): ${arr(b.likes, 25).map((x) => str(x, 40)).filter(Boolean).join(', ')}.` : '',
    arr(b.fixes, 5).length ? `Agreed changes from past weeks, keep them:\n${arr(b.fixes, 5).map((x) => `- ${str(x, 160)}`).join('\n')}` : '',
    b.ramadan ? 'It is Ramadan: every day has only suhoor (b) before Fajr, light and slow (oats, eggs, dates, water), and iftar (d) after Maghrib opened with dates and water, then the meal; one small late snack (s) allowed. No lunch.' : '',
  ];
  return lines.filter(Boolean).join('\n');
};

async function plan(res, b, client, left) {
  const dates = arr(b.dates, 7).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (dates.length !== 7) return res.status(400).json({ error: 'dates' });
  const dayInfo = dates.map((d, i) => {
    const x = arr(b.days, 7)[i] || {};
    const bits = [];
    if (x.fast) bits.push(`sunnah fast (${str(x.fast, 40) || 'fast'}): only suhoor (b) before Fajr and iftar (d) after Maghrib, no lunch, no snack`);
    if (x.train) bits.push(`training day: about +${num(x.extra, 100, 800, 250)} kcal, more protein`);
    return `${d}${bits.length ? ' — ' + bits.join('; ') : ''}`;
  }).join('\n');
  const user = `${person(b)}

Days to plan:\n${dayInfo}

Make the week: varied but simple, dinner before Isha light enough, at most 2 dishes that take over 30 minutes, cook once eat twice where sensible. The kcal of the 3–4 meals of a normal day should add up to the daily target (±5%); on a fasting day two meals and a bit less. Dates, olive oil or black seed may appear naturally. Then the shopping list for the whole week and its rough cost.`;
  const r = await askTool(client, { model: SONNET, max_tokens: 6000, system: RULES(b), tools: [WEEK_TOOL], messages: [{ role: 'user', content: user }] }, 'save_week');
  logUsage('foodplan', SONNET, r.usage);
  const out = toolOut(r);
  if (!out?.days) return res.status(200).json({ refused: true });
  const days = dates.map((d, i) => {
    const src = arr(out.days[i]?.meals, 4);
    const meals = src.map((m, j) => ({ id: `${d.slice(5)}-${j}`, s: SLOTS.includes(m?.s) ? m.s : SLOTS[Math.min(j, 3)], n: str(m?.n, 90), k: Math.round(num(m?.k, 0, 3000) / 10) * 10, p: Math.round(num(m?.p, 0, 300)), ing: arr(m?.ing, 8).map((x) => str(x, 60)).filter(Boolean) })).filter((m) => m.n);
    const x = arr(b.days, 7)[i] || {};
    return { d, meals, ...(x.train ? { train: true } : {}), ...(x.fast ? { fast: true } : {}), ...(str(out.days[i]?.note, 90) ? { note: str(out.days[i].note, 90) } : {}) };
  });
  if (days.some((d) => !d.meals.length)) return res.status(200).json({ refused: true });
  return res.status(200).json({ goal: str(out.goal, 100), days, shop: arr(out.shop, 40).map((x) => str(x, 70)).filter(Boolean), cost: Math.round(num(out.cost, 0, 2000)), left });
}

async function swap(res, b, client, left) {
  const m = b.meal && typeof b.meal === 'object' ? b.meal : {};
  const others = arr(b.others, 4).map((x) => str(x, 90)).filter(Boolean);
  const user = `${person(b)}

Replace this meal of the plan with a different one of the same kind and about the same kcal (±10%): ${str(m.s, 1) === 'b' ? 'breakfast' : str(m.s, 1) === 'l' ? 'lunch' : str(m.s, 1) === 's' ? 'snack' : 'dinner'} «${str(m.n, 90)}», ${num(m.k, 0, 3000)} kcal, protein ${num(m.p, 0, 300)} g.
${others.length ? `The other meals of that day (do not repeat them): ${others.join('; ')}.` : ''}${str(b.why, 120) ? `\nThe person says: ${str(b.why, 120)}` : ''}`;
  const r = await askTool(client, { model: HAIKU, max_tokens: 700, system: RULES(b), tools: [MEAL_TOOL], messages: [{ role: 'user', content: user }] }, 'save_meal');
  logUsage('foodplan', HAIKU, r.usage);
  const out = toolOut(r);
  if (!str(out?.n, 90)) return res.status(200).json({ refused: true });
  return res.status(200).json({ n: str(out.n, 90), k: Math.round(num(out.k, 0, 3000) / 10) * 10, p: Math.round(num(out.p, 0, 300)), ing: arr(out.ing, 8).map((x) => str(x, 60)).filter(Boolean), left });
}

async function fridge(res, b, client, left) {
  const img = typeof b.image === 'string' ? b.image.replace(/^data:image\/\w+;base64,/, '') : '';
  if (img && (img.length > 3_000_000 || !/^[A-Za-z0-9+/=]+$/.test(img.slice(0, 200)))) return res.status(400).json({ error: 'image' });
  const text = str(b.text, 400);
  if (!img && !text) return res.status(400).json({ error: 'empty' });
  const slot = str(b.slot, 1) === 'b' ? 'breakfast' : str(b.slot, 1) === 'l' ? 'lunch' : 'dinner';
  const ask = `${person(b)}

${img ? 'The photo shows what the person has (a fridge, a shelf or a table).' : ''}${text ? `The person has: ${text}.` : ''}
Offer exactly three ${slot} options mostly from what is there (salt, oil, onion, spices, bread may be assumed), each about ${b.target?.k ? Math.round(num(b.target.k, 800, 6000) * (slot === 'breakfast' ? 0.25 : 0.35) / 10) * 10 : 500} kcal, with cooking minutes; name what is missing, if anything, in 0–3 items. If the photo is not food, still answer with three simple dishes from staples and say in seen what you saw.`;
  const content = img ? [{ type: 'image', source: { type: 'base64', media_type: ['image/jpeg', 'image/png', 'image/webp'].includes(b.type) ? b.type : 'image/jpeg', data: img } }, { type: 'text', text: ask }] : ask;
  const model = img ? SONNET : HAIKU;
  const r = await askTool(client, { model, max_tokens: 1500, system: RULES(b), tools: [OPTIONS_TOOL], messages: [{ role: 'user', content }] }, 'save_options');
  logUsage('foodplan', model, r.usage);
  const out = toolOut(r);
  const options = arr(out?.options, 3).map((o, j) => ({ id: `fr-${Date.now().toString(36)}${j}`, s: SLOTS.includes(str(b.slot, 1)) ? b.slot : 'd', n: str(o?.n, 90), k: Math.round(num(o?.k, 0, 3000) / 10) * 10, p: Math.round(num(o?.p, 0, 300)), min: Math.round(num(o?.min, 0, 240)), ing: arr(o?.ing, 8).map((x) => str(x, 60)).filter(Boolean), missing: arr(o?.missing, 3).map((x) => str(x, 50)).filter(Boolean) })).filter((o) => o.n);
  if (!options.length) return res.status(200).json({ refused: true });
  return res.status(200).json({ seen: str(out?.seen, 140), options, left });
}

async function recipe(res, b, client, left) {
  const m = b.meal && typeof b.meal === 'object' ? b.meal : {};
  if (!str(m.n, 90)) return res.status(400).json({ error: 'meal' });
  const user = `${person(b)}

Write the recipe for «${str(m.n, 90)}» (${num(m.k, 0, 3000)} kcal, protein ${num(m.p, 0, 300)} g a portion${arr(m.ing, 8).length ? `; planned ingredients: ${arr(m.ing, 8).map((x) => str(x, 60)).join(', ')}` : ''}). Portions: ${num(b.portions, 1, 6, 2)}, so the person cooks once and eats ${num(b.portions, 1, 6, 2) > 1 ? 'more than once' : 'once'}. Keep the kcal of one portion close to the plan. Simple pans, no special gear.`;
  const r = await askTool(client, { model: HAIKU, max_tokens: 1200, system: RULES(b), tools: [RECIPE_TOOL], messages: [{ role: 'user', content: user }] }, 'save_recipe');
  logUsage('foodplan', HAIKU, r.usage);
  const out = toolOut(r);
  const steps = arr(out?.steps, 8).map((x) => str(x, 200)).filter(Boolean);
  if (!steps.length) return res.status(200).json({ refused: true });
  return res.status(200).json({ min: Math.round(num(out.min, 1, 300, 30)), portion: str(out.portion, 60), ing: arr(out.ing, 12).map((x) => str(x, 70)).filter(Boolean), steps, k: Math.round(num(out.k, 0, 3000) / 10) * 10, p: Math.round(num(out.p, 0, 300)), left });
}

async function review(res, b, client, left) {
  const days = arr(b.week, 7).map((d) => `${str(d?.d, 10)}: ${d?.plan ? `plan ${num(d.plan, 0, 6000)} kcal, ` : ''}${d?.eaten ? `ate ${num(d.eaten, 0, 10000)} kcal` : 'nothing logged'}${d?.late ? ', ate after Isha' : ''}${d?.fast ? ', fasted' : ''}${d?.train ? ', trained' : ''}${d?.bism ? ', bismillah ✓' : ''}${d?.over ? ', said «переел»' : ''}`).join('\n');
  const user = `${person(b)}

The week ${str(b.from, 10)} … ${str(b.to, 10)}:\n${days}
${b.weight ? `Weight: ${str(b.weight, 80)}.` : 'No weigh-in this week.'}
${arr(b.rules, 6).length ? `Rules («отказ») kept this week: ${arr(b.rules, 6).map((x) => str(x, 60)).join('; ')}.` : ''}
${str(b.prevFix, 120) ? `Last week's fix was: ${str(b.prevFix, 120)}.` : ''}
Review the week with real numbers from above and give the ONE fix for next week. If the week was good, say so and make the fix tiny.`;
  const r = await askTool(client, { model: SONNET, max_tokens: 900, system: RULES(b), tools: [REVIEW_TOOL], messages: [{ role: 'user', content: user }] }, 'save_review');
  logUsage('foodplan', SONNET, r.usage);
  const out = toolOut(r);
  if (!str(out?.text, 900)) return res.status(200).json({ refused: true });
  return res.status(200).json({ title: str(out.title, 60), text: str(out.text, 900), fix: str(out.fix, 120), left });
}

/** op 'foodplan': kind plan | swap | fridge | recipe | review. */
export async function foodplan(res, b, client, left) {
  try {
    if (b.kind === 'plan') return await plan(res, b, client, left);
    if (b.kind === 'swap') return await swap(res, b, client, left);
    if (b.kind === 'fridge') return await fridge(res, b, client, left);
    if (b.kind === 'recipe') return await recipe(res, b, client, left);
    if (b.kind === 'review') return await review(res, b, client, left);
    return res.status(400).json({ error: 'kind' });
  } catch (e) {
    const status = e?.status || 500;
    console.error('foodplan failed', b.kind, status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
