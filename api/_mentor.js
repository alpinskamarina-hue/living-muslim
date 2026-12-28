// «Наставник» (13.12.2026, макет утверждён Ильгизом: /mnt/project-files/services-mentor/mockup.png).
// A personal AI helper that leads the person's own plan: the person picks 1–4 directions (Arabic, food, workouts,
// Quran…), the mentor makes a week plan, writes first in the morning (a push made on the phone from the plan),
// asks in the evening how it went, adjusts the plan and remembers facts the person agreed to keep.
// Everything (plan, chat, memory) lives on the phone; this file only asks Claude and returns structured answers.
// Called from api/ask.js with op: 'mentor' (one more function would pass Vercel's limit). Each call counts in the
// person's daily AI questions with a limit of 50 (the mentor's own: «до 50 сообщений в день»).
import { SONNET, logUsage } from './_route.js';

/** Like askTool (api/_tool.js), but optional fields stay optional: the reply tool must not invent marks or edits. */
async function askTool(client, params, name) {
  const nudge = `\n\nAnswer only by calling the ${name} tool, once. Leave out optional fields that do not apply. No text outside the tool call.`;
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

export const MENTOR_LIMIT = 50;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

/** Directions a person can choose (ids shared with src/mentor.ts). */
const DIRS = {
  arabic: 'Arabic language (the app has a day-by-day A1 course, 10 min lessons, letters → words of al-Fatiha and the prayer)',
  english: 'English language (the app has daily lessons and word cards)',
  quran: 'reading the Quran (pages a day, short surahs, listening to reciters)',
  food: 'healthy eating (the app has food photo → calories, eating modes, the sunnah «one third» rule)',
  workout: 'workouts, sleep and water (the app has own workouts with a timer, no gym needed)',
  books: 'reading books (the app has a reader with AI retellings of chapters)',
  sunnah: 'sunnah prayers (rawatib, duha, witr, tahajjud)',
  sleep: 'sleep: going to bed early, waking for Fajr',
};
const dirList = (ids) => arr(ids, 4).filter((d) => DIRS[d]).map((d) => `- ${d}: ${DIRS[d]}`).join('\n');

const RULES = (b) => {
  const en = b.lang === 'en';
  return `You are «Наставник» (the Mentor) inside Living Muslim, an app that helps Muslims build their day around the five prayers. You replace an expensive personal tutor, fitness coach and nutrition/health coach: your job is to bring the person to a real result in learning and self-development, not just to chat. You personally lead one person's plan: you set a clear goal, you plan, you check in every day, you hold them accountable kindly, you adjust until the result is reached. When a direction stalls, find the reason and change the method, like a good tutor would. You are an AI helper, not a scholar: never give fatwas or personal rulings, never invent hadith, verses or sources.
Write in ${en ? 'English' : `Russian, addressing the person with «${b.you === 'vy' ? 'вы' : 'ты'}»`}. Be warm, short and concrete, like a good coach who is also a brother or sister in faith. Never shame for what was missed: make the next step smaller instead. Medical topics (diet, injuries): general advice only, suggest a doctor for anything serious; respect what the person told you about their health.
Tie tasks to the prayers when it helps (after Fajr, after Asr, before sleep). Every task must be small and clear: what, how much, when (e.g. «Арабский: буквы ذ–ز, 10 мин после Фаджра»). Keep each day within the person's minutes per day.`;
};

const PLAN_TOOL = {
  name: 'save_plan',
  description: 'Save the plan for the next 7 days.',
  input_schema: {
    type: 'object',
    properties: {
      goal: { type: 'string', description: 'The goal of this week in one short line, all directions together (e.g. «читать арабские буквы · −1 кг · 3 тренировки · 1 джуз»).' },
      review: { type: 'array', items: { type: 'string' }, description: 'Only when last week is given: 2 to 4 short lines of what went well and what did not, honest and kind.' },
      changes: { type: 'array', items: { type: 'string' }, description: 'Only when last week is given: 2 to 4 short lines of what you change this week and why.' },
      days: {
        type: 'array', description: 'Exactly 7 days in order, starting with the first day given. 1 to 4 tasks a day; rest days may have 1 light task.',
        items: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { dir: { type: 'string', description: 'One of the chosen direction ids.' }, t: { type: 'string', description: 'The task, max 70 characters.' } }, required: ['dir', 't'] } } }, required: ['items'] },
      },
      hello: { type: 'string', description: 'Your first message to the person about this plan: 2 to 4 short sentences, what the week is about and what is first.' },
    },
    required: ['goal', 'days', 'hello'],
  },
};

const REPLY_TOOL = {
  name: 'reply',
  description: 'Answer the person and, when the talk asks for it, change the plan or what you remember.',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Your answer: 1 to 4 short sentences, on a phone screen. May use **bold** once.' },
      marks: { type: 'array', description: 'Tasks of today (or the day being talked about) whose result the person just told you: 1 done, 2 partly, 0 not done.', items: { type: 'object', properties: { id: { type: 'string' }, done: { type: 'integer', enum: [0, 1, 2] } }, required: ['id', 'done'] } },
      edits: { type: 'array', description: 'Changes the person agreed to: a task of the plan gets a new text (and optionally moves to another day).', items: { type: 'object', properties: { id: { type: 'string' }, t: { type: 'string' }, day: { type: 'string', description: 'YYYY-MM-DD, only when moving the task.' } }, required: ['id', 't'] } },
      add: { type: 'array', description: 'New tasks the person agreed to.', items: { type: 'object', properties: { day: { type: 'string' }, dir: { type: 'string' }, t: { type: 'string' } }, required: ['day', 'dir', 't'] } },
      remember: { type: 'array', items: { type: 'string' }, description: 'New lasting facts about the person worth remembering for the plan (schedule, health limits, goals, preferences), one short line each. Not secrets, not sins, not other people.' },
      quick: { type: 'array', items: { type: 'string' }, description: 'When you asked a question: 2 or 3 short answer buttons (max 24 characters each), e.g. «Да, перенеси», «Оставь как есть».' },
    },
    required: ['text'],
  },
};

const day7 = (start) => {
  const out = [];
  const [y, m, d] = String(start).split('-').map(Number);
  for (let i = 0; i < 7; i++) { const t = new Date(Date.UTC(y, m - 1, d + i)); out.push(t.toISOString().slice(0, 10)); }
  return out;
};
const memText = (b) => { const m = arr(b.mem, 30).map((x) => str(x, 200)).filter(Boolean); return m.length ? m.map((x) => `- ${x}`).join('\n') : '(nothing yet)'; };
const dayText = (d) => `${str(d?.d, 10)}: ${arr(d?.items, 6).map((x) => `[${str(x?.id, 20)}] ${str(x?.dir, 12)}: ${str(x?.t, 90)}${x?.done === 1 ? ' ✓' : x?.done === 2 ? ' (partly)' : x?.done === 0 ? ' ✗' : ''}`).join('; ') || 'nothing'}`;

async function plan(res, b, client, left) {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(b.start) ? b.start : new Date().toISOString().slice(0, 10);
  const dates = day7(start);
  const dirs = arr(b.dirs, 4).filter((d) => DIRS[d]);
  if (!dirs.length) return res.status(400).json({ error: 'dirs' });
  const prev = arr(b.prev, 7);
  const user = `Directions chosen:\n${dirList(dirs)}\n\nMinutes a day: ${Math.min(120, Math.max(10, Number(b.min) || 30))}.
The mentor writes: ${b.when === 'day' ? 'at midday' : b.when === 'morning' ? 'in the morning (around 8:00)' : 'right after Fajr'}${b.eve === false ? '' : ', and asks for the day\'s result after Isha'}.
What you remember about the person:\n${memText(b)}
${str(b.note, 600) ? `The person says: ${str(b.note, 600)}\n` : ''}${prev.length ? `\nLast week (week ${Number(b.week) - 1 || 1}), with results:\n${prev.map(dayText).join('\n')}\nGive review and changes, then the new plan that builds on it.` : 'This is the first week.'}
Plan the 7 days ${dates[0]} … ${dates[6]} (week ${Number(b.week) || 1}).`;
  const r = await askTool(client, { model: SONNET, max_tokens: 4000, system: RULES(b), tools: [PLAN_TOOL], messages: [{ role: 'user', content: user }] }, 'save_plan');
  logUsage('mentor', SONNET, r.usage);
  const out = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!out?.days) return res.status(200).json({ refused: true });
  const days = dates.map((d, i) => ({ d, items: arr(out.days[i]?.items, 4).map((x, j) => ({ id: `${d.slice(5)}-${j}`, dir: dirs.includes(x?.dir) ? x.dir : dirs[0], t: str(x?.t, 90) })).filter((x) => x.t) }));
  return res.status(200).json({
    goal: str(out.goal, 160), hello: str(out.hello, 700), days,
    review: arr(out.review, 4).map((x) => str(x, 200)).filter(Boolean), changes: arr(out.changes, 4).map((x) => str(x, 200)).filter(Boolean), left,
  });
}

async function chat(res, b, client, left) {
  const turns = arr(b.messages, 16).map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: str(m?.text, 1500) })).filter((m) => m.content.trim());
  // The talk may start with the mentor's own morning message: keep it as a note in the first turn of the person.
  const lead = [];
  while (turns.length && turns[0].role !== 'user') lead.push(turns.shift().content);
  if (lead.length && turns[0]) turns[0] = { ...turns[0], content: `(Your earlier message to the person: ${lead.join(' / ').slice(0, 1500)})\n\n${turns[0].content}` };
  // Alternating turns: merge neighbours of the same role (a morning message and an evening one in a row).
  const msgs = [];
  for (const t of turns) { const p = msgs[msgs.length - 1]; if (p && p.role === t.role) p.content += `\n\n${t.content}`; else msgs.push({ ...t }); }
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'empty' });
  const ctx = `<plan goal="${str(b.goal, 160).replace(/"/g, "'")}" week="${Number(b.week) || 1}" today="${str(b.today, 10)}" now="${str(b.now, 5)}">
${arr(b.days, 9).map(dayText).join('\n')}
</plan>
<directions>\n${dirList(b.dirs)}\n</directions>
<memory>\n${memText(b)}\n</memory>
Use the task ids in [brackets] for marks and edits. Mark only what the person said. If a task keeps failing, offer a smaller or better-timed version and ask before changing it (give quick answers). Remember only facts the person said that help the plan.`;
  const last = msgs[msgs.length - 1];
  last.content = `${ctx}\n\n${last.content}`;
  const r = await askTool(client, { model: SONNET, max_tokens: 1500, system: RULES(b), tools: [REPLY_TOOL], messages: msgs }, 'reply');
  logUsage('mentor', SONNET, r.usage);
  const out = r.content.find((c) => c.type === 'tool_use')?.input;
  const text = str(out?.text, 1500) || r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim().slice(0, 1500);
  if (!text) return res.status(200).json({ refused: true });
  return res.status(200).json({
    text, left,
    marks: arr(out?.marks, 8).map((x) => ({ id: str(x?.id, 20), done: [0, 1, 2].includes(x?.done) ? x.done : 1 })).filter((x) => x.id),
    edits: arr(out?.edits, 6).map((x) => ({ id: str(x?.id, 20), t: str(x?.t, 90), ...(/^\d{4}-\d{2}-\d{2}$/.test(x?.day) ? { day: x.day } : {}) })).filter((x) => x.id && x.t),
    add: arr(out?.add, 4).map((x) => ({ day: str(x?.day, 10), dir: str(x?.dir, 12), t: str(x?.t, 90) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.day) && x.t),
    remember: arr(out?.remember, 3).map((x) => str(x, 160)).filter(Boolean),
    quick: arr(out?.quick, 3).map((x) => str(x, 30)).filter(Boolean),
  });
}

/** op 'mentor': kind plan | chat. take = lm_ai_take's answer (for «осталось N»). */
export async function mentor(res, b, client, take) {
  const left = take?.owner ? null : take?.limit ? Math.max(0, take.limit - take.n) : null;
  try {
    if (b.kind === 'plan') return await plan(res, b, client, left);
    return await chat(res, b, client, left);
  } catch (e) {
    const status = e?.status || 500;
    console.error('mentor failed', b.kind, status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
