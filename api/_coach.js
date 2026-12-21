// «Тренировки» as the mini-app «Личный тренер» (13.12.2026, variant В, mockup approved by Ильгиз:
// /mnt/project-files/workout-app/mockup.png). The AI part: a week of training under the goal, the place, the minutes,
// the days, the prayer it follows and the limits; and the Friday review with one fix. The phone keeps everything
// (state.health.coach) and has its own plan without AI; this file only asks Claude.
// Called from api/ask.js with op: 'coach' (one more function would pass Vercel's limit).
// Limits (api/_rl.js): coach_plan 6 plans a day, coach_ai 40 reviews a day.
import { HAIKU, SONNET, logUsage } from './_route.js';

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const num = (v, lo, hi, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const WHEN = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

async function askTool(client, params, name) {
  const nudge = `\n\nAnswer only by calling the ${name} tool, once. No text outside the tool call.`;
  const msgs = params.messages;
  const last = msgs[msgs.length - 1];
  const withNudge = [...msgs.slice(0, -1), { ...last, content: String(last.content) + nudge }];
  let r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: withNudge });
  if (!r.content.some((x) => x.type === 'tool_use' && x.name === name)) {
    const said = r.content.filter((x) => x.type === 'text' && x.text.trim());
    r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: [...withNudge, { role: 'assistant', content: said.length ? said : [{ type: 'text', text: '…' }] }, { role: 'user', content: `Call the ${name} tool now.` }] });
  }
  return r;
}
const toolOut = (r) => r.content.find((c) => c.type === 'tool_use')?.input;

const GOALS = {
  lose: 'lose weight: more moving minutes, circuits, walking on rest days',
  strength: 'get stronger: strength days with rest between, progress the load slowly',
  back: 'a healthy back: core, back and mobility, nothing that loads the spine hard',
  endure: 'endurance: cardio and legs, longer easy sessions',
  soft: 'gentle: soft movement, stretching, breathing; never hard',
};
const PLACES = { home: 'at home, no equipment', gym: 'in a gym', out: 'outside (park, running, sport ground)' };

const RULES = (b) => {
  const en = b.lang === 'en';
  return `You are the personal trainer inside Living Muslim, an app that helps Muslims build their day around the five prayers. You plan ordinary, safe training for one person: home workouts from the app's own list with a timer, or simple gym / outdoor sessions described in 2–5 short lines. Training goes after a prayer the person chose; on a sunnah or Ramadan fast day make it light and after Maghrib (iftar). Friday is jumu'ah: keep it a rest or a very short day. The person's limits (knees, back, pregnancy, after birth, blood pressure) are facts: avoid what loads them and choose the soft versions. Never invent hadith, verses or rulings. No medical promises; no shaming. Write in ${en ? 'English' : 'Russian'}, short and warm, like a coach who knows the person.`;
};

const WEEK_TOOL = {
  name: 'save_week',
  description: 'Save the training plan for the 7 days given.',
  input_schema: {
    type: 'object',
    properties: {
      goal: { type: 'string', description: 'One short line about this week (max 90 characters), e.g. «3 тренировки по 20 минут · спина без боли».' },
      days: {
        type: 'array', description: 'Exactly 7 days in the order given.',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['w', 'own', 'rest'], description: 'w = an app workout with the timer (give wid); own = a gym or outdoor session (give todo); rest = no training (give note).' },
            wid: { type: 'string', description: 'For kind w: one id from the catalog given.' },
            rounds: { type: 'integer', description: 'For kind w: rounds, 1 to 5, to fit the minutes.' },
            type: { type: 'string', enum: ['gym', 'run', 'walk', 'football', 'swim', 'bike', 'martial', 'other'], description: 'For kind own.' },
            title: { type: 'string', description: 'Short name of the day, max 40 characters, e.g. «Сила, всё тело» or «Отдых».' },
            todo: { type: 'array', items: { type: 'string' }, description: 'For kind own: 2 to 5 short lines with sets × reps or minutes, e.g. «жим лёжа 3×8».' },
            min: { type: 'integer', description: 'Minutes of training (0 on rest days).' },
            when: { type: 'string', enum: WHEN, description: 'After which prayer.' },
            light: { type: 'boolean', description: 'True on a fast day or a soft day.' },
            note: { type: 'string', description: 'Optional, max 80 characters: why the day is like this, or what to do on a rest day (steps, a walk after Asr).' },
          },
          required: ['kind', 'title', 'min'],
        },
      },
    },
    required: ['goal', 'days'],
  },
};

const REVIEW_TOOL = {
  name: 'save_review',
  description: 'Save the Friday review of the training week.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Max 50 characters, e.g. «Хорошая неделя: 3 из 3».' },
      text: { type: 'string', description: '3 to 5 sentences with the real numbers from the week: what went well, what was hard, what the body said.' },
      fix: { type: 'string', description: 'ONE change for next week, max 110 characters, concrete, e.g. «Добавить 1 круг в среду» or «Утро понедельника: заменить на растяжку».' },
    },
    required: ['title', 'text', 'fix'],
  },
};

function person(b) {
  const p = b.person && typeof b.person === 'object' ? b.person : {};
  const lim = arr(p.limits, 6).map((x) => str(x, 40)).filter(Boolean);
  return `The person: ${str(p.sex, 1) === 'f' ? 'a sister' : 'a brother'}${p.age ? `, ${num(p.age, 10, 100)} years` : ''}${p.weight ? `, ${num(p.weight, 30, 250)} kg` : ''}.
Goal: ${GOALS[str(p.goal, 10)] || GOALS.strength}. Place: ${PLACES[str(p.place, 5)] || PLACES.home}. ${num(p.min, 10, 90, 20)} minutes a session, ${num(p.days, 2, 5, 3)} training days a week, after ${WHEN.includes(p.when) ? p.when : 'fajr'}.
${lim.length ? `Limits: ${lim.join(', ')}.` : 'No limits named.'}${p.load ? ` Recent feedback: ${num(p.load, -3, 3) > 0 ? 'workouts felt easy, a bit harder' : 'workouts felt hard, a bit easier'}.` : ''}${str(p.tired, 40) ? ` Today the body is tired: ${str(p.tired, 40)}.` : ''}
${arr(p.fixes, 4).length ? `Fixes the person accepted: ${arr(p.fixes, 4).map((x) => str(x, 110)).join('; ')}.` : ''}`;
}

async function plan(res, b, client, left) {
  const cat = arr(b.catalog, 30).map((w) => ({ id: str(w?.id, 20), t: str(w?.t, 50), m: num(w?.m, 1, 120), f: Boolean(w?.f) })).filter((w) => w.id);
  const ids = new Set(cat.map((w) => w.id));
  const dates = arr(b.dates, 7).map((d) => ({ d: str(d?.d, 10), wd: str(d?.wd, 12), fast: str(d?.fast, 40), done: str(d?.done, 60) }));
  if (dates.length !== 7 || !cat.length) return res.status(400).json({ error: 'dates' });
  const user = `${person(b)}

The app's workouts with the timer (id — title — minutes for one round${cat.some((w) => w.f) ? '; * = for sisters' : ''}):
${cat.map((w) => `${w.id} — ${w.t} — ${w.m}${w.f ? ' *' : ''}`).join('\n')}

The 7 days:
${dates.map((d) => `${d.d} (${d.wd})${d.fast ? `, fast: ${d.fast}` : ''}${d.done ? `, already done: ${d.done}` : ''}`).join('\n')}

Make the week: exactly ${num(b.person?.days, 2, 5, 3)} training days, the rest are rest days with a short note. ${str(b.person?.place, 5) === 'home' ? 'All training days are kind w.' : 'Mix: gym or outdoor days as kind own, plus at most one home day kind w for core or back.'} Training days not back to back when the goal is strength.${str(b.ask, 200) ? `\nThe person asks: ${str(b.ask, 200)}` : ''}`;
  const r = await askTool(client, { model: SONNET, max_tokens: 2500, system: RULES(b), tools: [WEEK_TOOL], messages: [{ role: 'user', content: user }] }, 'save_week');
  logUsage('coach', SONNET, r.usage);
  const out = toolOut(r);
  const days = arr(out?.days, 7).map((x, i) => {
    let kind = ['w', 'own', 'rest'].includes(x?.kind) ? x.kind : 'rest';
    if (kind === 'w' && !ids.has(str(x?.wid, 20))) kind = 'rest';
    const todo = arr(x?.todo, 5).map((t) => str(t, 70)).filter(Boolean);
    if (kind === 'own' && !todo.length) kind = 'rest';
    return {
      d: dates[i]?.d, kind, title: str(x?.title, 40) || (kind === 'rest' ? 'Отдых' : 'Тренировка'),
      ...(kind === 'w' ? { wid: str(x.wid, 20), rounds: Math.round(num(x?.rounds, 1, 5, 2)) } : {}),
      ...(kind === 'own' ? { type: ['gym', 'run', 'walk', 'football', 'swim', 'bike', 'martial', 'other'].includes(x?.type) ? x.type : 'gym', todo } : {}),
      min: kind === 'rest' ? 0 : Math.round(num(x?.min, 5, 120, 20)),
      ...(WHEN.includes(x?.when) ? { when: x.when } : {}),
      ...(x?.light ? { light: true } : {}),
      ...(str(x?.note, 80) ? { note: str(x.note, 80) } : {}),
    };
  });
  if (days.length !== 7 || !days.some((d) => d.kind !== 'rest')) return res.status(200).json({ refused: true });
  return res.status(200).json({ goal: str(out.goal, 90), days, left });
}

async function review(res, b, client, left) {
  const days = arr(b.week, 7).map((d) => `${str(d?.d, 10)}: ${str(d?.plan, 50) || 'rest'}${d?.done ? `, done ${num(d.min, 0, 600)} min` : d?.plan ? ', skipped' : ''}${d?.rate ? `, felt ${['', 'easy', 'normal', 'hard', 'something hurt'][num(d.rate, 0, 4)]}` : ''}${d?.fast ? ', fasted' : ''}${d?.sleep ? `, slept ${num(d.sleep, 0, 14)} h` : ''}`).join('\n');
  const user = `${person(b)}

The week ${str(b.from, 10)} … ${str(b.to, 10)}:
${days}
${str(b.recs, 120) ? `Records: ${str(b.recs, 120)}.` : ''}${str(b.prevFix, 110) ? `\nLast week's fix was: ${str(b.prevFix, 110)}.` : ''}
Review the week with the real numbers and give the ONE fix for next week. If the week was good, say so and make the fix small. If something hurt, the fix makes it softer and says to see a doctor if the pain stays.`;
  const r = await askTool(client, { model: HAIKU, max_tokens: 700, system: RULES(b), tools: [REVIEW_TOOL], messages: [{ role: 'user', content: user }] }, 'save_review');
  logUsage('coach', HAIKU, r.usage);
  const out = toolOut(r);
  if (!str(out?.text, 800)) return res.status(200).json({ refused: true });
  return res.status(200).json({ title: str(out.title, 50), text: str(out.text, 800), fix: str(out.fix, 110), left });
}

/** op 'coach': kind plan | review. */
export async function coach(res, b, client, left) {
  try {
    if (b.kind === 'plan') return await plan(res, b, client, left);
    if (b.kind === 'review') return await review(res, b, client, left);
    return res.status(400).json({ error: 'kind' });
  } catch (e) {
    const status = e?.status || 500;
    console.error('coach failed', b.kind, status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
