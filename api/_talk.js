// «Разговор» of the English mini-app (13.12.2026, mockup approved by Ильгиз: /mnt/project-files/english-app/mockup.png).
// An AI partner (Adam or Sara) talks with an A1 learner in one everyday situation: short lines, understands broken
// English, keeps the talk going, corrects gently in one line, offers three things the learner could say next.
// The weekly «situation» is the same talk without hints, 2 minutes, and ends with a summary: what went well and
// 3 phrases to repeat. Everything (the talk, the log) stays on the phone; this file only asks Claude.
// Called from api/ask.js with op: 'talk'. Each AI turn counts in its own daily limit (api/_rl.js 'ai_talk').
import { HAIKU, SONNET, logUsage } from './_route.js';

export const TALK_TURNS_DAY = 90;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

const RULES = (b) => {
  const who = b.who === 'sara' ? 'Sara, a friendly woman' : 'Adam, a friendly man';
  const sit = b.sit || {};
  const ru = b.lang !== 'en';
  return `You are ${who}, the conversation partner inside Living Muslim, an app for Muslims. You help a beginner (level A1, lesson ${sit.day || 1} of 30) START SPEAKING English in one everyday situation.
Situation: «${str(sit.t, 60)}». Goal of the learner: ${str(sit.goal, 120)}. Your role: ${str(sit.role, 120) || 'a person the learner meets in this situation'}.
${arr(b.goals, 5).length ? `The learner needs English for: ${arr(b.goals, 5).map((g) => str(g, 20)).join(', ')}. Bring examples from that world when natural.\n` : ''}Phrases the learner studied for this lesson (use them and similar words, do not go far beyond A1):
${arr(sit.p, 8).map((x) => `- ${str(x, 90)}`).join('\n')}

How you talk:
- Very short lines: 1 or 2 simple sentences, A1 words, present tense mostly. One question at a time so the learner always has something to answer.
- The learner's text comes from speech recognition and may be broken or mixed with ${ru ? 'Russian' : 'their language'}. Understand the meaning anyway and keep the talk going. Never say you did not understand more than once; instead offer a simpler question.
- Correct gently, at most one thing per turn, only when it matters (grammar that changes the meaning, a missing key word, a rude form like «I want» → «I'd like»). Put it in «fix», never in your spoken line.
- Stay in the situation and in halal, respectful topics (no alcohol, pork, dating; a café offers tea and juice). Adam/Sara are Muslims too and may say «Assalamu alaykum» at the start when it fits.
- After ${b.exam ? '6 to 8' : '8 to 10'} exchanges, or when the learner says goodbye, close the talk politely and set «end» to true${b.exam ? ' with a «summary»' : ''}.
- «ru»: the ${ru ? 'Russian' : 'English'} meaning of your line, short.${b.exam ? '' : '\n- «hints»: 3 short things the learner could say next (A1, 3 to 7 words each), different in meaning, in English.'}`;
};

const TOOL = (exam) => ({
  name: 'reply',
  description: 'Your next line in the talk.',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Your spoken line in simple English, 1 or 2 sentences.' },
      ru: { type: 'string', description: 'Translation of your line for the learner, short.' },
      fix: {
        type: 'object', description: 'Only when the learner\'s last line needs one small correction.',
        properties: { wrong: { type: 'string', description: 'What they said, the part to fix (max 6 words).' }, right: { type: 'string', description: 'How to say it (max 8 words).' }, why: { type: 'string', description: 'Why, in 3 to 8 words, in the learner\'s language.' } },
        required: ['right'],
      },
      hints: { type: 'array', items: { type: 'string' }, description: exam ? 'Leave out.' : '3 short things the learner could say next.' },
      end: { type: 'boolean', description: 'true when the talk is finished.' },
      ...(exam ? {
        summary: {
          type: 'object', description: 'Only with end: how the talk went.',
          properties: {
            did: { type: 'string', description: 'What the learner managed to do, one line in their language, warm and concrete (e.g. «Ты заказал еду и спросил счёт»).' },
            ok: { type: 'integer', description: 'How many of the learner\'s lines were understandable at once.' },
            total: { type: 'integer', description: 'How many lines the learner said.' },
            tips: { type: 'array', description: '2 or 3 phrases to repeat this week: the correct English and why, in their language.', items: { type: 'object', properties: { en: { type: 'string' }, note: { type: 'string' } }, required: ['en', 'note'] } },
          },
          required: ['did', 'ok', 'total', 'tips'],
        },
      } : {}),
    },
    required: ['text', 'ru'],
  },
});

async function askTool(client, params) {
  const nudge = '\n\n(Answer only by calling the reply tool, once. Leave out optional fields that do not apply.)';
  const msgs = params.messages;
  const last = msgs[msgs.length - 1];
  const withNudge = [...msgs.slice(0, -1), { ...last, content: String(last.content) + nudge }];
  let r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: withNudge });
  if (!r.content.some((x) => x.type === 'tool_use' && x.name === 'reply')) {
    r = await client.messages.create({ ...params, tool_choice: { type: 'auto' }, messages: [...withNudge, { role: 'assistant', content: r.content.filter((x) => x.type === 'text' && x.text.trim()).length ? r.content.filter((x) => x.type === 'text') : [{ type: 'text', text: '…' }] }, { role: 'user', content: 'Call the reply tool now.' }] });
  }
  return r;
}

export async function talk(res, b, client) {
  const exam = Boolean(b.exam);
  // The talk so far: the learner's lines are what the phone heard; the partner's lines are its own earlier text.
  const hist = arr(b.msgs, 24).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string');
  const msgs = [];
  for (const m of hist) {
    const role = m.role;
    const text = str(m.text, 400) || '…';
    if (msgs.length && msgs[msgs.length - 1].role === role) msgs[msgs.length - 1].content += `\n${text}`;
    else msgs.push({ role, content: text });
  }
  if (!msgs.length || msgs[0].role !== 'user') msgs.unshift({ role: 'user', content: '(The learner opened the talk. Greet them and ask the first question of the situation.)' });
  if (msgs[msgs.length - 1].role !== 'user') msgs.push({ role: 'user', content: '(The learner is silent. Ask something simpler.)' });
  try {
    // The weekly situation ends with a summary that needs a better look at the whole talk.
    const model = exam ? SONNET : HAIKU;
    const r = await askTool(client, { model, max_tokens: exam ? 900 : 500, system: RULES(b), tools: [TOOL(exam)], messages: msgs });
    logUsage('talk', model, r.usage);
    const use = r.content.find((x) => x.type === 'tool_use' && x.name === 'reply');
    if (!use) return res.status(502).json({ error: 'model' });
    const i = use.input || {};
    const out = { text: str(i.text, 300), ru: str(i.ru, 300), end: Boolean(i.end) };
    if (i.fix && typeof i.fix === 'object' && str(i.fix.right, 80)) out.fix = { wrong: str(i.fix.wrong, 80), right: str(i.fix.right, 80), why: str(i.fix.why, 120) };
    if (!exam) out.hints = arr(i.hints, 3).map((h) => str(h, 60)).filter(Boolean);
    if (exam && i.summary && typeof i.summary === 'object') {
      const s = i.summary;
      out.summary = { did: str(s.did, 160), ok: Number(s.ok) || 0, total: Number(s.total) || 0, tips: arr(s.tips, 3).filter((t) => t && str(t.en, 80)).map((t) => ({ en: str(t.en, 80), note: str(t.note, 120) })) };
    }
    return res.status(200).json(out);
  } catch (e) {
    console.error('talk failed', e?.status, e?.message);
    return res.status(e?.status === 429 || e?.status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
