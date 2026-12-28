// The owner's own voice in blog articles (17.12.2026, mockup /mnt/project-files/author-voice approved by Ильгиз).
// Not a Vercel function (the «_»). Called from api/_blog.js blogOwner (api/ask.js op 'blog', act vq_* / voice*).
//   Рашид finds «Вопросы недели» (api/_rashid.js weekQuestions) → the owner picks → «Отдать авторам» shows the plan
//   (vq_plan, 27.12.2026: a question that already has an article makes that article better, one task per article; only
//   the others are new articles) → tasks of Рашид for «SEO Geo» (they reach blog/_review.json and /api/hit?blog=review).
//   Катиба asks for his voice: 1–2 minutes by voice (or text) → speech to text (api/_stt.js) → the speech is only
//   tidied, his words stay; an English version and 1–2 quotes → «Так оставить» (vst ok) → scripts/blog.mjs puts it
//   into the article as «Мнение автора» with his photo and the recording.
// Data: supabase/author-voice.sql (blog_voice).
import { ruleText } from '../src/articleRule.js';
import { tasksWrite } from './_tasks_db.js';
import { toText } from './_stt.js';
import { SONNET, logUsage } from './_route.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
/** Articles dated from this day on wait for his voice before «Утвердить» (Ильгиз 17.12: «Ждёт мой голос»). */
export const VOICE_FROM = '2026-12-18';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404) throw new Error('nosql');
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** The voice row of an article (by its question or by its own slug). */
export const voiceOf = (list, a, fmQuestion = '') => (list || []).find((v) => (fmQuestion && v.id === fmQuestion) || (a.lang === 'en' ? v.slug_en === a.slug : v.slug === a.slug) || v.id === `a-${a.slug}`
  || (a.lang === 'en' && a.pair && (v.slug === a.pair || v.id === `a-${a.pair}`))) || null;
/** Does a new article still wait for his words? */
// every article file carries `draft: true` until «Утвердить» (blog/README.md), so the date alone decides (fix 20.12)
export const needsVoice = (a) => String(a.date || a.pub || '').slice(0, 10) >= VOICE_FROM;

const TIDY = {
  type: 'object', additionalProperties: false, required: ['ru', 'en', 'quotes_ru', 'quotes_en', 'ok'],
  properties: {
    ok: { type: 'boolean', description: 'false if the words are empty, not about the question, or not his opinion at all' },
    ru: { type: 'string', description: 'His words in Russian, tidied' },
    en: { type: 'string', description: 'The same in natural English' },
    quotes_ru: { type: 'array', items: { type: 'string' }, description: '1 or 2 of his strongest sentences, copied EXACTLY from ru' },
    quotes_en: { type: 'array', items: { type: 'string' }, description: 'The same sentences, copied EXACTLY from en' },
  },
};
const TIDY_SYSTEM = `You prepare the owner's own words for the block «Мнение автора» (author's opinion) of a Living Muslim blog article. The owner is Ильгиз Юсупов, founder of Living Muslim; he accepted Islam at 27 and has lived in different countries since 2015. He said his view by voice (or typed it). You get the question of the article and what was heard.
Rules, all strict:
- Keep HIS words, his examples, his order of thoughts, his voice. You only tidy spoken speech: remove fillers («ну», «эээ», «как бы», repeats), fix grammar, split into sentences, 1–3 short paragraphs. Never add a fact, a story, a hadith, a verse, advice or a conclusion he did not say. Never make it sound like an article; it is a person speaking. First person.
- If a word was misheard (a name, an Arabic word), fix it only when it is obvious from the context.
- Keep religious expressions as he said them (ИншаАллах, Альхамдулиллях, ﷺ after the Prophet).
- ru: at most about 160 words; if he spoke longer, keep the strongest part whole, do not retell.
- en: the same text in natural English, faithful; transliterated Islamic words as usual in English (InshaAllah, salah).
- quotes: 1–2 of his sentences that carry the main thought or a vivid detail, copied exactly.
- ok = false if there is nothing usable (silence, noise, off-topic); then ru/en may be empty.`;

async function tidy(client, q, heard) {
  const r = await client.messages.create({
    task: 'katiba.voice', model: SONNET, max_tokens: 3000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: TIDY } },
    system: TIDY_SYSTEM,
    messages: [{ role: 'user', content: `Вопрос статьи: «${clip(q, 300)}»\n\nЧто он сказал:\n${String(heard).slice(0, 8000)}` }],
  });
  logUsage('blog-voice', SONNET, r.usage);
  if (r.stop_reason === 'refusal') throw new Error('refusal');
  const j = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join(''));
  const ru = String(j.ru || '').trim().slice(0, 4000), en = String(j.en || '').trim().slice(0, 4000);
  const inside = (arr, t) => (Array.isArray(arr) ? arr : []).map((x) => String(x).trim()).filter((x) => x.length > 8 && t.includes(x)).slice(0, 2);
  return { ok: j.ok !== false && ru.length > 20, ru, en, quotes_ru: inside(j.quotes_ru, ru), quotes_en: inside(j.quotes_en, en) };
}

const OWN = {
  type: 'object', additionalProperties: false, required: ['q', 'q_en', 'tag', 'hints'],
  properties: {
    q: { type: 'string', description: 'The question in Russian, natural, ends with «?»' },
    q_en: { type: 'string' },
    tag: { type: 'string', description: 'One of: Намаз, Коран, Рамадан, Никах, Умра, Халяль, Закят, Арабский, Семья, Работа, Новый мусульманин, Другое' },
    hints: { type: 'array', items: { type: 'string' }, description: 'Exactly 3 short prompts in Russian to the owner as «ты»: what of his own life or view he can tell' },
  },
};
async function ownQuestion(client, words) {
  try {
    const r = await client.messages.create({
      task: 'katiba.voice', model: SONNET, max_tokens: 1200, output_config: { effort: 'low', format: { type: 'json_schema', schema: OWN } },
      system: 'The owner of Living Muslim adds his own question for a new blog article. Word it as Muslims would ask Google or ChatGPT (keep his meaning), translate it, choose the tag, and give 3 prompts for his voice comment.',
      messages: [{ role: 'user', content: clip(words, 400) }],
    });
    logUsage('blog-voice', SONNET, r.usage);
    const j = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join(''));
    return { q: clip(j.q, 300) || clip(words, 300), q_en: clip(j.q_en, 300), tag: clip(j.tag, 40), hints: (j.hints || []).map((h) => clip(h, 160)).filter(Boolean).slice(0, 3) };
  } catch { return { q: clip(words, 300), q_en: '', tag: '', hints: [] }; }
}

const taskText = (v) => `Новая статья под реальный вопрос людей: «${v.q}»${v.q_en ? ` (EN: «${v.q_en}»)` : ''}.
Как писать: заголовок = этот вопрос (можно чуть естественнее), H2 — подвопросы, в конце faq. В шапке обоих файлов (RU и EN) поставь question: ${v.id}.
Голос автора: Ильгиз сам наговорит своё мнение, сайт вставит его блоком «Мнение автора» после «Коротко» — этот блок в файл не пиши. Если его слова уже есть (voices → id ${v.id} в /api/hit?blog=review), опирайся на его опыт в тексте, но не копируй их дословно.
Одно требование ко всем статьям:
${ruleText()}`;

const PLAN = {
  type: 'object', additionalProperties: false, required: ['list'],
  properties: { list: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['id', 'article'],
    properties: { id: { type: 'string' }, article: { type: 'string', description: 'The key of the existing article on the same topic, or "" when there is none' } },
  } } },
};
/** The articles we have, one entry for a RU/EN pair: [{ key, title, pages: [{ p, lang, slug, sha, title }] }]. */
export function articleSet(list) {
  const use = (list || []).filter((a) => a.status === 'approved' || a.status === 'pending');
  const out = [];
  for (const a of [...use].sort((x, y) => Number(x.lang === 'en') - Number(y.lang === 'en'))) {
    const page = { p: `${a.lang === 'en' ? '/en' : ''}/blog/${a.slug}`, lang: a.lang, slug: a.slug, sha: a.sha || '', title: a.title };
    const mate = a.lang === 'en' && out.find((x) => x.pages[0].lang === 'ru' && (x.pages[0].slug === a.pair || x.pair === a.slug));
    if (mate) mate.pages.push(page); else out.push({ key: page.p, title: a.title, pair: a.pair || '', pages: [page] });
  }
  return out;
}
/** Which picked questions already have an article. → [{ id, article: key | '' }], every picked question once. */
export async function planQuestions(client, picked, arts) {
  const r = await client.messages.create({
    task: 'rashid.questions', model: SONNET, max_tokens: 3000, output_config: { effort: 'low', format: { type: 'json_schema', schema: PLAN } },
    system: 'You sort questions for the blog of Living Muslim. For each question say which existing article already covers its topic, so that the article is made better instead of writing a second one on the same topic (two pages on one topic compete in Google). The language does not matter: an article has a Russian and an English version. A question «which app / is there an app for X» belongs to the article about X. Give "" only when no article is about this topic. The note «why» is advice of the SEO assistant: if it says the article exists, find it. Return every question once.',
    messages: [{ role: 'user', content: JSON.stringify({ questions: picked.map((v) => ({ id: v.id, q: v.q, q_en: v.q_en, why: v.why })), articles: arts.map((a) => ({ key: a.key, titles: a.pages.map((p) => p.title) })) }) }],
  });
  logUsage('blog-voice', SONNET, r.usage);
  const j = JSON.parse(r.content.filter((c) => c.type === 'text').map((c) => c.text).join(''));
  return picked.map((v) => { const k = (j.list || []).find((x) => x.id === v.id)?.article || ''; return { id: v.id, article: arts.some((a) => a.key === k) ? k : '' }; });
}
const upText = (a, qs) => `Усилить вышедшую статью ${a.pages.map((p) => p.p).join(' и ')}, новую НЕ писать: на эту тему она уже есть.
Вопросы людей, на которые статья должна отвечать: ${qs.map((v) => `«${v.q}»${v.q_en && v.q_en !== v.q ? ` (EN: «${v.q_en}»)` : ''}`).join('; ')}.
Что сделать в обеих версиях (RU и EN): «Коротко» (answer) сразу отвечает на эти вопросы; эти вопросы есть в faq или в H2; есть ссылки на нужный раздел приложения. Поставь в шапке updated: сегодняшняя дата. Адрес, date и блок «Мнение автора» не трогай. Задача закроется сама, когда файлы обеих версий изменятся.
Одно требование ко всем статьям:
${ruleText()}`;
/** The tasks for the authors. plan: [{ id, article }]. One task per article to make better, one per new article. */
export function questionTasks(picked, plan, arts, now = Date.now()) {
  const iso = new Date(now).toISOString();
  const base = { to: 'blog', st: 'ok', at: iso, sent: iso, from: 'rashid:questions' };
  const of = (v) => arts.find((a) => a.key === plan.find((x) => x.id === v.id)?.article) || null;
  const ups = arts.map((a) => ({ a, qs: picked.filter((v) => of(v) === a) })).filter((x) => x.qs.length);
  const tasks = [
    ...ups.map(({ a, qs }) => ({ ...base, id: `vu-${qs[0].id}`, t: upText(a, qs), why: clip(qs.map((v) => v.why).filter(Boolean).join(' '), 800) || 'Вопросы недели (Рашид)', up: a.pages.map((p) => ({ p: p.p, sha: p.sha })) })),
    ...picked.filter((v) => !of(v)).map((v) => ({ ...base, id: `vq-${v.id}`, t: taskText(v), why: v.why || 'Вопрос недели (Рашид)' })),
  ];
  // the authors work once a day: each next task gets one day more
  return tasks.map((x, i) => ({ ...x, due: new Date(now + (3 + i) * 86400000).toISOString() }));
}

export async function voiceOwner(res, b, token, client) {
  const id = String(b.id || '').toLowerCase().slice(0, 140);
  const okId = /^[a-z0-9-]{3,140}$/.test(id);
  try {
    if (b.act === 'vq_list') return res.status(200).json({ list: await rpc('lm_bq_admin', {}, token) });
    if (b.act === 'vq_set' && okId) {
      const st = ['new', 'pick', 'skip'].includes(b.st) ? b.st : null;
      if (!st) return res.status(400).json({ error: 'st' });
      return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: id, p_patch: { st } }, token) });
    }
    if (b.act === 'vq_add') {
      const words = clip(b.q, 400);
      if (words.length < 6) return res.status(400).json({ error: 'empty' });
      const o = client ? await ownQuestion(client, words) : { q: words, q_en: '', tag: '', hints: [] };
      const nid = `q-own-${Date.now().toString(36)}`;
      return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: nid, p_patch: { ...o, src: ['own'], st: 'pick' } }, token) });
    }
    if (b.act === 'vq_plan' || b.act === 'vq_send') {
      const list = (await rpc('lm_bq_admin', {}, token)) || [];
      const picked = list.filter((v) => v.st === 'pick');
      if (!picked.length) return res.status(400).json({ error: 'none' });
      const arts = articleSet((await rpc('lm_blog_admin', {}, token))?.list);
      if (b.act === 'vq_plan') {
        if (!client) return res.status(503).json({ error: 'nokey' });
        const plan = await planQuestions(client, picked, arts);
        return res.status(200).json({ plan: plan.map((x) => ({ ...x, title: arts.find((a) => a.key === x.article)?.title || '' })) });
      }
      // only what he saw in the plan goes to the authors (the same list as the other tasks of Рашид, api/_rashid_tasks.js)
      const plan = (Array.isArray(b.plan) ? b.plan : []).map((x) => ({ id: String(x?.id || ''), article: String(x?.article || '') }));
      const go = picked.filter((v) => plan.some((x) => x.id === v.id));
      if (!go.length) return res.status(400).json({ error: 'plan' });
      if (plan.some((x) => x.article && !arts.some((a) => a.key === x.article))) return res.status(409).json({ error: 'plan' });
      const add = questionTasks(go, plan, arts);
      const was = (await rpc('lm_rashid_state', { p_days: 1 }, token))?.tasks?.list || [];
      await tasksWrite(was, [...add, ...was.filter((x) => !add.some((y) => y.id === x.id))].slice(0, 200), { by: 'Рашид · вопросы', token });
      for (const v of go) {
        // A question that only makes an article better is not «sent»: a sent one waits for his voice and may take the
        // place of the words the article already has. It leaves the list as 'skip' with the mark 'up'.
        const up = plan.find((x) => x.id === v.id).article;
        await rpc('lm_bq_set', { p_id: v.id, p_patch: up ? { st: 'skip', src: [...(v.src || []).filter((x) => x !== 'up'), 'up'] } : { st: 'sent' } }, token);
      }
      return res.status(200).json({ sent: go.length, up: add.filter((x) => x.up).length, fresh: add.filter((x) => !x.up).length });
    }
    if (b.act === 'voice' && okId) {
      // his words: a recording (base64) or typed text
      let raw = clip(b.text, 6000), audio = '', mime = '', secs = 0;
      if (b.audio) {
        audio = str(b.audio, 4_200_000); mime = str(b.mime, 60) || 'audio/webm'; secs = Math.max(0, Math.min(600, Math.round(Number(b.secs) || 0)));
        try {
          raw = await toText(Buffer.from(audio, 'base64'), mime, `Ильгиз, основатель Living Muslim, говорит о вопросе: ${clip(b.q, 200)}. Намаз, Коран, ИншаАллах, Альхамдулиллях, умра, никах.`);
        } catch (e) {
          const off = /credit card|authentication|api key|unauthor/i.test(String(e?.message || e));
          return res.status(off ? 503 : 502).json({ error: off ? 'stt_off' : 'stt' });
        }
      }
      if (raw.length < 15) return res.status(400).json({ error: 'short', raw });
      if (!client) return res.status(503).json({ error: 'nokey' });
      const t = await tidy(client, b.q || '', raw);
      if (!t.ok) return res.status(200).json({ error: 'unusable', raw });
      const patch = { raw, ru: t.ru, en: t.en, quotes_ru: t.quotes_ru, quotes_en: t.quotes_en, vst: 'draft' };
      if (b.q) patch.q = clip(b.q, 300);
      if (b.slug) patch[b.lang === 'en' ? 'slug_en' : 'slug'] = String(b.slug).slice(0, 120);
      if (audio) Object.assign(patch, { audio, mime, secs });
      else if (b.audio === '') Object.assign(patch, { audio: '', mime: '', secs: 0 });
      return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: id, p_patch: patch }, token) });
    }
    if (b.act === 'voice_edit' && okId) {
      // he changed the Russian text by hand: keep it as he wrote it, only make the English and the quotes again
      const ru = String(b.ru || '').trim().slice(0, 4000);
      if (ru.length < 20) return res.status(400).json({ error: 'short' });
      const cur = ((await rpc('lm_bq_admin', {}, token)) || []).find((v) => v.id === id);
      let en = cur?.en || '', quotes_ru = [], quotes_en = [];
      if (client) {
        try { const t = await tidy(client, cur?.q || '', `(Это уже его готовый текст: НЕ меняй ru, верни его как есть.)\n${ru}`); en = t.en || en; quotes_ru = t.quotes_ru; quotes_en = t.quotes_en; } catch { /* keep the old English */ }
      }
      quotes_ru = quotes_ru.filter((x) => ru.includes(x));
      return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: id, p_patch: { ru, en, quotes_ru, quotes_en, vst: 'draft' } }, token) });
    }
    if (b.act === 'voice_ok' && okId) return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: id, p_patch: { vst: 'ok' } }, token) });
    if (b.act === 'voice_del' && okId) return res.status(200).json({ v: await rpc('lm_bq_set', { p_id: id, p_patch: { vst: '', ru: '', en: '', raw: '', quotes_ru: [], quotes_en: [], audio: '', mime: '', secs: 0 } }, token) });
    if (b.act === 'voice_audio' && okId) return res.status(200).json(await rpc('lm_bq_audio_admin', { p_id: id }, token) || {});
  } catch (e) {
    if (String(e?.message) === 'nosql') return res.status(503).json({ error: 'nosql' });
    console.error('voice owner', e?.message);
    return res.status(502).json({ error: 'server' });
  }
  return res.status(400).json({ error: 'act' });
}
