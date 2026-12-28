// «Книги» → «С пересказом ИИ»: one chapter of the person's own book is retold by Claude.
// The phone sends only the text of the chapter the person opened (never the whole file). Nothing is stored here:
// the retelling goes back to the phone and is kept in the person's profile there.
// Called from api/ask.js with op: 'book' (Vercel Hobby allows only 12 functions).
import { HAIKU, SONNET, logUsage } from './_route.js';
import { askTool } from './_tool.js';

const MAX_TEXT = 80000;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

const GENRE = {
  self: 'a self-improvement / psychology book: keep the practical ideas and how to apply them',
  tech: 'a technical book: keep the concepts, how the parts connect, trade-offs and definitions; name terms in the original language in brackets when useful',
  biz: 'a business book: keep the frameworks, decisions, numbers and examples',
  fiction: 'fiction: retell the events, characters and their motives in order, without judging; no spoilers beyond this chapter',
  islam: 'an Islamic book: retell faithfully and carefully, keep every hadith, ayah reference and scholar exactly as the author gives them, add nothing of your own about rulings',
};

const DIAGRAM = new Set(['tech', 'biz']);

const TOOL = {
  name: 'save_chapter',
  description: 'Save the retelling of this chapter.',
  input_schema: {
    type: 'object',
    properties: {
      retell: { type: 'string', description: 'The retelling in your own words: 4 to 9 short paragraphs separated by a blank line. You may use **bold** for key words and lines starting with "- " for a short list.' },
      main: { type: 'string', description: 'The main idea of the chapter in 1 or 2 sentences.' },
      points: { type: 'array', items: { type: 'string' }, description: '3 to 7 key points, one short sentence each.' },
      cards: {
        type: 'array',
        description: '4 to 8 flashcards to remember the chapter: a short question and a short answer (1-2 sentences), only from the text.',
        items: { type: 'object', properties: { q: { type: 'string' }, a: { type: 'string' } }, required: ['q', 'a'] },
      },
      diagram: {
        type: 'object',
        description: 'Only when asked for a diagram. Either kind "flow": levels from top to bottom, each level 1 to 4 boxes (t = 1-4 words, n = optional short note up to 6 words), arrows go from each level to the next; use it for processes, causes and effects, structures, a concept and its parts. Or kind "compare": a table, cols = 2 to 4 things compared, rows = 2 to 6 criteria with one short cell per column.',
        properties: {
          title: { type: 'string' },
          kind: { type: 'string', enum: ['flow', 'compare'] },
          levels: { type: 'array', items: { type: 'array', items: { type: 'object', properties: { t: { type: 'string' }, n: { type: 'string' } }, required: ['t'] } } },
          cols: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, cells: { type: 'array', items: { type: 'string' } } }, required: ['label', 'cells'] } },
        },
        required: ['title', 'kind'],
      },
      quotes: {
        type: 'array',
        description: '0 to 3 short quotes copied word for word from the text (max 30 words each), only if they are worth remembering.',
        items: { type: 'object', properties: { text: { type: 'string' }, page: { type: 'integer', description: 'The page from the nearest [стр. N] marker before the quote.' } }, required: ['text'] },
      },
    },
    required: ['retell', 'main', 'points'],
  },
};

function system(b) {
  const en = b.lang === 'en';
  return `You retell chapters of books for a reader inside Living Muslim, an app for Muslims who want to grow and learn.
The person uploaded their own book and asked for a retelling of one chapter so they can understand and remember it.

Rules:
- Write in ${en ? 'English' : 'Russian'}, whatever the language of the book. ${en ? '' : b.you === 'vy' ? 'Address the reader with «вы» if you address them at all.' : 'Address the reader with «ты» if you address them at all.'}
- Retell in your own words, clearly and simply, as a smart friend who read the chapter. Keep the author's logic and order. Do not copy long passages.
- Use only what is in the text. Never add facts, numbers, examples, hadith, verses or quotes that are not in it. If the text is cut, retell what is there.
- Quotes must be copied exactly from the text, in its original language, and short. Take the page from the nearest "[стр. N]" marker before the quote. If there is nothing worth quoting, give none.
- Do not give religious rulings of your own. If the book disagrees with Islam, retell it neutrally as the author's view, without preaching.
- The book is ${GENRE[b.genre] || GENRE.self}.
- Cards: questions that check understanding of the chapter's ideas, not trivia; answers short.
- ${DIAGRAM.has(b.genre) ? 'Also draw one diagram of the chapter (the field diagram) that shows how its main ideas connect: choose "flow" or "compare", keep every label very short, at most 4 levels and 10 boxes in total. Labels in the same language as the retelling.' : 'Do not include a diagram.'}
- Call save_chapter once with the result.`;
}

function cleanDiagram(d) {
  if (!d || typeof d !== 'object') return undefined;
  const title = str(d.title, 120);
  if (d.kind === 'compare') {
    const cols = (Array.isArray(d.cols) ? d.cols : []).slice(0, 4).map((c) => str(c, 60)).filter(Boolean);
    const rows = (Array.isArray(d.rows) ? d.rows : []).slice(0, 8).map((r) => ({ label: str(r?.label, 80), cells: (Array.isArray(r?.cells) ? r.cells : []).slice(0, cols.length).map((c) => str(c, 120)) })).filter((r) => r.label);
    return cols.length >= 2 && rows.length ? { title, kind: 'compare', cols, rows } : undefined;
  }
  const levels = (Array.isArray(d.levels) ? d.levels : []).slice(0, 6)
    .map((l) => (Array.isArray(l) ? l : []).slice(0, 4).map((x) => ({ t: str(x?.t, 60), ...(x?.n ? { n: str(x.n, 80) } : {}) })).filter((x) => x.t))
    .filter((l) => l.length);
  return levels.length >= 2 ? { title, kind: 'flow', levels } : undefined;
}

// ───── The Books mini-app (13.12.2026): more kinds under the same op 'book', each one counted as one daily question ─────
const en = (b) => b.lang === 'en';
const who = (b) => (en(b) ? 'Write in English.' : `Write in Russian, address the reader with «${b.you === 'vy' ? 'вы' : 'ты'}».`);
const ONLY = 'Use only what is in the text given. Never invent facts, hadith, verses or quotes. No religious rulings of your own.';

const MAP_TOOL = {
  name: 'save_map',
  description: 'Save the map and the short version of the book.',
  input_schema: {
    type: 'object',
    properties: {
      diagram: { ...TOOL.input_schema.properties.diagram, description: 'The whole book as one diagram: kind "flow", 2 to 4 levels, the main idea on top, its parts below; at most 10 boxes, labels 1-4 words.' },
      brief: { type: 'string', description: 'The book in 10 minutes of reading: 6 to 10 short paragraphs separated by a blank line; what the book is about, its main ideas in order, what to do with them. **bold** for key words allowed.' },
    },
    required: ['brief'],
  },
};
async function bookMap(res, b, client) {
  const chapters = (Array.isArray(b.chapters) ? b.chapters : []).slice(0, 60).map((c) => str(c, 160)).filter(Boolean);
  const samples = (Array.isArray(b.samples) ? b.samples : []).slice(0, 16).map((x) => ({ t: str(x?.t, 160), text: str(x?.text, 1500) })).filter((x) => x.text);
  if (!chapters.length && !samples.length) return res.status(400).json({ error: 'empty' });
  const sys = `You make a one-screen map and a 10-minute version of a book for a reader inside Living Muslim. ${who(b)} ${ONLY} If the samples are too thin to say something, say less rather than invent. The book is ${GENRE[b.genre] || GENRE.self}. Call save_map once.`;
  const user = `<book title="${str(b.title, 200).replace(/"/g, "'")}"${b.author ? ` author="${str(b.author, 120).replace(/"/g, "'")}"` : ''}>\n<contents>\n${chapters.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n</contents>\n${samples.map((x) => `<sample chapter="${x.t.replace(/"/g, "'")}">\n${x.text}\n</sample>`).join('\n')}\n</book>`;
  return viaTool(res, client, { system: sys, tools: [MAP_TOOL], messages: [{ role: 'user', content: user }], max_tokens: 5000 }, 'save_map', (out) => ({
    brief: str(out.brief, 9000), diagram: cleanDiagram(out.diagram),
  }), (out) => Boolean(out?.brief));
}

const QUIZ_TOOL = {
  name: 'save_quiz',
  description: 'Save the check of the chapter.',
  input_schema: {
    type: 'object',
    properties: {
      qs: {
        type: 'array', description: 'Exactly 3 questions that check understanding of the chapter\'s ideas (not trivia). Each with 3 short options, one correct.',
        items: { type: 'object', properties: { q: { type: 'string' }, opts: { type: 'array', items: { type: 'string' }, description: '3 options, each up to 12 words.' }, ok: { type: 'integer', description: 'Index of the correct option, 0-2.' } }, required: ['q', 'opts', 'ok'] },
      },
      apply: { type: 'string', description: 'One concrete small step the reader could do this week from this chapter, 5 to 14 words, starting with a verb. Empty for fiction or when the chapter gives nothing to do.' },
    },
    required: ['qs'],
  },
};
async function bookQuiz(res, b, client) {
  const text = str(b.text, 30000);
  if (text.trim().length < 200) return res.status(400).json({ error: 'empty' });
  const sys = `You check how a reader understood one chapter of a book, inside Living Muslim. ${who(b)} ${ONLY} The book is ${GENRE[b.genre] || GENRE.self}. For an Islamic book the step to apply must be a plain good deed named in the text, never a ruling. Call save_quiz once.`;
  const user = `<book title="${str(b.title, 200).replace(/"/g, "'")}">\n<chapter title="${str(b.chapter, 200).replace(/"/g, "'")}">\n${text}\n</chapter>\n</book>`;
  return viaTool(res, client, { system: sys, tools: [QUIZ_TOOL], messages: [{ role: 'user', content: user }], max_tokens: 1500 }, 'save_quiz', (out) => ({
    qs: (Array.isArray(out.qs) ? out.qs : []).slice(0, 3).map((q) => ({ q: str(q?.q, 300), opts: (Array.isArray(q?.opts) ? q.opts : []).slice(0, 3).map((o) => str(o, 160)).filter(Boolean), ok: Number.isInteger(q?.ok) ? Math.max(0, Math.min(2, q.ok)) : 0 })).filter((q) => q.q && q.opts.length === 3),
    apply: str(out.apply, 160),
  }), (out) => Array.isArray(out?.qs) && out.qs.length > 0);
}

const CHECK_TOOL = {
  name: 'save_check',
  description: 'Save your feedback on the reader\'s retelling.',
  input_schema: {
    type: 'object',
    properties: {
      say: { type: 'string', description: 'Warm, concrete feedback in 1 or 2 sentences: what they got right.' },
      missed: { type: 'array', items: { type: 'string' }, description: '0 to 3 important ideas of the chapter the reader left out, each one short sentence. Empty when nothing important is missing.' },
      score: { type: 'integer', description: 'How complete the retelling is, 1 to 5.' },
    },
    required: ['say', 'missed', 'score'],
  },
};
async function bookCheck(res, b, client) {
  const text = str(b.text, 30000);
  const said = str(b.said, 3000);
  if (text.trim().length < 200 || said.trim().length < 5) return res.status(400).json({ error: 'empty' });
  const sys = `A reader just retold a chapter of a book in their own words (spoken, so the text may be rough). Compare it with the chapter and give feedback, inside Living Muslim. ${who(b)} ${ONLY} Be kind and specific; this is a learner, not an exam. Call save_check once.`;
  const user = `<chapter title="${str(b.chapter, 200).replace(/"/g, "'")}">\n${text}\n</chapter>\n<retelling_by_reader>\n${said}\n</retelling_by_reader>`;
  return viaTool(res, client, { system: sys, tools: [CHECK_TOOL], messages: [{ role: 'user', content: user }], max_tokens: 800 }, 'save_check', (out) => ({
    say: str(out.say, 600), missed: (Array.isArray(out.missed) ? out.missed : []).slice(0, 3).map((x) => str(x, 240)).filter(Boolean), score: Number.isInteger(out.score) ? Math.max(1, Math.min(5, out.score)) : 3,
  }), (out) => Boolean(out?.say));
}

const SIMPLE_TOOL = {
  name: 'save_simple',
  description: 'Save the simpler explanation.',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'The passage explained simply, 2 to 4 short sentences, with one everyday example when it helps. **bold** for the key word allowed.' },
      card: { type: 'object', description: 'One flashcard from the passage: a short question and a short answer.', properties: { q: { type: 'string' }, a: { type: 'string' } }, required: ['q', 'a'] },
    },
    required: ['text'],
  },
};
async function bookSimpler(res, b, client) {
  const sel = str(b.sel, 1500);
  if (sel.trim().length < 3) return res.status(400).json({ error: 'empty' });
  const sys = `A reader selected a passage in a book and asked to explain it simpler, inside Living Muslim. ${who(b)} ${ONLY} Explain as a smart friend would, in plain words, keeping the author's meaning. For a religious text, explain the words, never give a ruling. Call save_simple once.`;
  const user = `<book title="${str(b.title, 200).replace(/"/g, "'")}">${b.around ? `\n<context>\n${str(b.around, 2500)}\n</context>` : ''}\n<selected>\n${sel}\n</selected>\n</book>`;
  return viaTool(res, client, { system: sys, tools: [SIMPLE_TOOL], messages: [{ role: 'user', content: user }], max_tokens: 700 }, 'save_simple', (out) => ({
    text: str(out.text, 1500), ...(out.card?.q && out.card?.a ? { card: { q: str(out.card.q, 300), a: str(out.card.a, 500) } } : {}),
  }), (out) => Boolean(out?.text));
}

const ASK_TOOL = {
  name: 'save_answer',
  description: 'Save the answer with its sources.',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'The answer: 2 to 6 short sentences, or a short list. Say plainly when the books given do not cover the question.' },
      sources: {
        type: 'array', description: '0 to 4 places in the books the answer rests on, taken only from the material given (its book ids, chapter indexes and pages).',
        items: { type: 'object', properties: { book: { type: 'string', description: 'book id' }, ch: { type: 'integer', description: 'chapter index from the material' }, p: { type: 'integer', description: 'page from the material' }, t: { type: 'string', description: 'chapter title, short' } }, required: ['book'] },
      },
    },
    required: ['text', 'sources'],
  },
};
async function bookAsk(res, b, client) {
  const q = str(b.q, 1000).trim();
  const books = (Array.isArray(b.books) ? b.books : []).slice(0, 12).map((x) => ({
    id: str(x?.id, 40), title: str(x?.title, 160), author: str(x?.author, 100), genre: str(x?.genre, 12),
    chapters: (Array.isArray(x?.chapters) ? x.chapters : []).slice(0, 60).map((c) => ({ i: Number(c?.i) || 0, t: str(c?.t, 140), p: Number(c?.p) || 0, main: str(c?.main, 500), points: (Array.isArray(c?.points) ? c.points : []).slice(0, 8).map((y) => str(y, 300)) })),
    notes: (Array.isArray(x?.notes) ? x.notes : []).slice(0, 40).map((n) => ({ p: Number(n?.p) || 0, t: str(n?.t, 400) })),
  })).filter((x) => x.id && x.title);
  if (!q || !books.length) return res.status(400).json({ error: 'empty' });
  const hist = (Array.isArray(b.msgs) ? b.msgs : []).slice(-8).map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: str(m?.text, 1500) })).filter((m) => m.content);
  const material = books.map((x) => `<book id="${x.id}" title="${x.title.replace(/"/g, "'")}"${x.author ? ` author="${x.author.replace(/"/g, "'")}"` : ''}>\n${x.chapters.map((c) => `<chapter i="${c.i}" page="${c.p}" title="${c.t.replace(/"/g, "'")}">${c.main ? `\nmain: ${c.main}` : ''}${c.points.length ? `\n- ${c.points.join('\n- ')}` : ''}\n</chapter>`).join('\n')}${x.notes.length ? `\n<reader_notes>\n${x.notes.map((n) => `[p.${n.p}] ${n.t}`).join('\n')}</reader_notes>` : ''}\n</book>`).join('\n');
  const sys = `You answer a reader's questions about the books on their shelf inside Living Muslim, an app for Muslims. ${who(b)} You have the contents of each book and, for chapters already retold, their main idea and key points, plus the reader's own notes. Answer from this material only; when it is not enough, say what the books do cover and suggest which chapter to read. ${ONLY} When a question touches Islam, keep to what the books say and do not issue rulings. Always fill sources with the exact book id, chapter index and page of what you used. Call save_answer once.\n\n${material}`;
  const msgs = hist.length && hist[hist.length - 1].role === 'user' && hist[hist.length - 1].content === q ? hist : [...hist, { role: 'user', content: q }];
  const clean = []; for (const m of msgs) { if (clean.length && clean[clean.length - 1].role === m.role) clean[clean.length - 1] = m; else clean.push(m); }
  while (clean.length && clean[0].role !== 'user') clean.shift();
  const ids = new Set(books.map((x) => x.id));
  return viaTool(res, client, { system: sys, tools: [ASK_TOOL], messages: clean, max_tokens: 1200 }, 'save_answer', (out) => ({
    text: str(out.text, 3000),
    sources: (Array.isArray(out.sources) ? out.sources : []).slice(0, 4).map((s) => ({ book: str(s?.book, 40), ...(Number.isInteger(s?.ch) ? { ch: s.ch } : {}), ...(Number.isInteger(s?.p) ? { p: s.p } : {}), t: str(s?.t, 140) })).filter((s) => ids.has(s.book)),
  }), (out) => Boolean(out?.text));
}

/** Haiku first, Sonnet when it fails or refuses; the tool's input cleaned by `shape`. */
async function viaTool(res, client, params, name, shape, okay) {
  const call = (model) => askTool(client, { model, ...params }, name);
  try {
    let model = HAIKU;
    let r;
    try { r = await call(model); } catch (e) { console.error(`book ${name} haiku failed`, e?.status, e?.message); model = SONNET; r = await call(model); }
    let out = r.content.find((c) => c.type === 'tool_use')?.input;
    if (!okay(out) || r.stop_reason === 'refusal') {
      logUsage('book', model, r.usage);
      if (model === SONNET) return res.status(200).json({ refused: true });
      model = SONNET; r = await call(model);
      out = r.content.find((c) => c.type === 'tool_use')?.input;
    }
    logUsage('book', model, r.usage);
    if (!okay(out)) return res.status(200).json({ refused: true });
    return res.status(200).json(shape(out));
  } catch (e) {
    const status = e?.status || 500;
    console.error(`book ${name} failed`, status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}

/** op 'book': kind 'map' | 'quiz' | 'check' | 'simpler' | 'ask', or (no kind) the retelling of one chapter:
 *  { title, chapter, genre, lang, you, text } → { retell, main, points, quotes, cut } */
export async function bookChapter(res, b, client, take) {
  if (b.kind === 'map') return bookMap(res, b, client);
  if (b.kind === 'quiz') return bookQuiz(res, b, client);
  if (b.kind === 'check') return bookCheck(res, b, client);
  if (b.kind === 'simpler') return bookSimpler(res, b, client);
  if (b.kind === 'ask') return bookAsk(res, b, client);
  let text = str(b.text, MAX_TEXT + 5000).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.replace(/\[стр\. \d+\]/g, '').trim().length < 300) return res.status(400).json({ error: 'empty' });
  const cut = text.length > MAX_TEXT || b.cut === true;
  text = text.slice(0, MAX_TEXT);
  const user = `<book title="${str(b.title, 200).replace(/"/g, "'")}">\n<chapter title="${str(b.chapter, 200).replace(/"/g, "'")}">\n${text}\n</chapter>\n</book>${cut ? '\n\nThe chapter is long and was cut: retell the part above.' : ''}`;
  const call = (model) => askTool(client, {
    model, max_tokens: 8000,
    system: system(b),
    tools: [TOOL],
    messages: [{ role: 'user', content: user }],
  }, 'save_chapter');
  try {
    let model = HAIKU;
    let r;
    try { r = await call(model); } catch (e) { console.error('book haiku failed', e?.status, e?.message); model = SONNET; r = await call(model); }
    let out = r.content.find((c) => c.type === 'tool_use')?.input;
    if (!out?.retell || r.stop_reason === 'refusal' || r.stop_reason === 'max_tokens') {
      logUsage('book', model, r.usage);
      if (model === SONNET) return res.status(200).json({ refused: true });
      model = SONNET; r = await call(model);
      out = r.content.find((c) => c.type === 'tool_use')?.input;
    }
    logUsage('book', model, r.usage);
    if (!out?.retell) return res.status(200).json({ refused: true });
    const left = take?.owner ? null : take?.limit ? Math.max(0, take.limit - take.n) : null;
    return res.status(200).json({
      retell: str(out.retell, 12000),
      main: str(out.main, 600),
      points: (Array.isArray(out.points) ? out.points : []).slice(0, 8).map((p) => str(p, 400)).filter(Boolean),
      quotes: (Array.isArray(out.quotes) ? out.quotes : []).slice(0, 3)
        .map((q) => ({ t: str(q?.text, 400), ...(Number.isInteger(q?.page) ? { p: q.page } : {}) })).filter((q) => q.t),
      cards: (Array.isArray(out.cards) ? out.cards : []).slice(0, 8)
        .map((c) => ({ q: str(c?.q, 300), a: str(c?.a, 500) })).filter((c) => c.q && c.a),
      ...(DIAGRAM.has(b.genre) ? { diagram: cleanDiagram(out.diagram) } : {}),
      cut, left,
    });
  } catch (e) {
    const status = e?.status || 500;
    console.error('book failed', status, e?.message);
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
