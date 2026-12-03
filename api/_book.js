// «Книги» → «С пересказом ИИ»: one chapter of the person's own book is retold by Claude.
// The phone sends only the text of the chapter the person opened (never the whole file). Nothing is stored here:
// the retelling goes back to the phone and is kept in the person's profile there.
// Called from api/ask.js with op: 'book' (Vercel Hobby allows only 12 functions).
import { HAIKU, SONNET, logUsage } from './_route.js';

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

/** op 'book': { title, chapter, genre, lang, you, text } → { retell, main, points, quotes, cut } */
export async function bookChapter(res, b, client, take) {
  let text = str(b.text, MAX_TEXT + 5000).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.replace(/\[стр\. \d+\]/g, '').trim().length < 300) return res.status(400).json({ error: 'empty' });
  const cut = text.length > MAX_TEXT || b.cut === true;
  text = text.slice(0, MAX_TEXT);
  const user = `<book title="${str(b.title, 200).replace(/"/g, "'")}">\n<chapter title="${str(b.chapter, 200).replace(/"/g, "'")}">\n${text}\n</chapter>\n</book>${cut ? '\n\nThe chapter is long and was cut: retell the part above.' : ''}`;
  const call = (model) => client.messages.create({
    model, max_tokens: 8000,
    system: system(b),
    tools: [TOOL], tool_choice: { type: 'tool', name: 'save_chapter' },
    messages: [{ role: 'user', content: user }],
  });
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
