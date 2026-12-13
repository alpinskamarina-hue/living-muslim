// «Собрать бесплатные из YouTube» (13.12.2026, Ильгиз: «бесплатно будет всё, что из Ютуба… быстренько собрали много
// курсов»; макет /mnt/project-files/courses-demand, экраны 5–6 «Утверждаю»). Not a Vercel function (the «_»).
//
// The owner picks topics (or the ideas of the week). In the minutes of Муаллим (api/_muallim.js muallimTick), one or
// two topics a minute: YouTube playlist search (no key, api/_ytdata.js) in each language → Claude picks the best
// playlist of a known teacher (or none) → the playlist's videos → their subtitles (the first lessons) → Claude writes
// the description, «Что ты унесёшь», a short summary and a task for each lesson and 3 questions per module.
// The course goes to lm_courses as a YouTube playlist (kind 'list', hidden) with plan.by = 'muallim'. We never copy a
// video: the app shows it in the official YouTube player with the author's name. The owner ticks «Проверено» and
// publishes; a faith course shows its summaries and tests only when checked (plan.checked, like every course).
import { playlist, search } from './_ytdata.js';

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Channels we trust by default (the owner edits the list in the rules). Matched by a part of the channel name. */
export const YT_CHANNELS = [
  'Yaqeen Institute', 'Omar Suleiman', 'Yasir Qadhi', 'Mufti Menk', 'Bayyinah', 'Nouman Ali Khan', 'AlMaghrib', 'One Islam',
  'Merciful Servant', 'The Daily Reminder', 'Assim al hakeem', 'Ali Hammuda', 'FreeQuranEducation', 'Belal Assaad', 'Muslim Central',
  'Набиль', 'Ясир Кади', 'Ясир Кады', 'Умма', 'Islam Today', 'Азан', 'Абу Яхья', 'Даруль-Фикр', 'Нуман Али Хан', 'Муфтий Менк',
];
export const YTB_DEF = { n: 10, langs: ['ru', 'en'], min: 3, max: 20, known: true };
export const ytbOf = (c) => {
  const d = { ...YTB_DEF, ...(c?.ytb || {}) };
  d.n = Math.min(Math.max(Number(d.n) || 10, 1), 20);
  d.min = Math.min(Math.max(Number(d.min) || 3, 1), 50);
  d.max = Math.min(Math.max(Number(d.max) || 20, d.min), 100);
  d.langs = (Array.isArray(d.langs) ? d.langs : ['ru']).filter((l) => l === 'ru' || l === 'en');
  if (!d.langs.length) d.langs = ['ru'];
  d.known = d.known !== false;
  return d;
};
export const channelsOf = (c) => (Array.isArray(c?.yt_ch) && c.yt_ch.length ? c.yt_ch : YT_CHANNELS).map((x) => clip(x, 60)).filter(Boolean).slice(0, 80);
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
export const isKnown = (channel, list) => list.some((x) => x && norm(channel).includes(norm(x)));

/** Candidates for one topic: playlists of the right length, not ours already, known channels first (or only). */
export function pickCandidates(found, { have = new Set(), min = 3, max = 20, known = true, channels = YT_CHANNELS } = {}) {
  const seen = new Set();
  return found.filter((p) => {
    if (!p?.id || seen.has(p.id) || have.has(p.id)) return false;
    seen.add(p.id);
    if (p.count && (p.count < min || p.count > max)) return false;
    return !known || isKnown(p.channel, channels);
  }).sort((a, b) => Number(isKnown(b.channel, channels)) - Number(isKnown(a.channel, channels))).slice(0, 8);
}

/** Groups lessons in modules of about 4 (the course page shows a mini-test after each). */
export function modulesOf(n) {
  if (n <= 5) return [n];
  const k = Math.ceil(n / 4);
  const base = Math.floor(n / k), extra = n % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

const CHOOSE_TOOL = {
  name: 'choose',
  description: 'Choose the best playlist for the topic, or none.',
  input_schema: { type: 'object', properties: { id: { type: 'string', description: 'the playlist id, or empty when none fits' }, why: { type: 'string', description: 'one short line, Russian' } }, required: ['id', 'why'] },
};
const COURSE_TOOL = {
  name: 'save_course',
  description: 'Save the course page for a YouTube playlist.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'course title in the language of the playlist, up to 60 characters, clear (not clickbait)' },
      kind: { type: 'string', enum: ['faith', 'skill'] },
      cat: { type: 'string', enum: ['faith', 'biz', 'mind', 'body', 'food', 'family', 'lang'] },
      about: { type: 'string', description: '2–3 sentences: what the course is and who teaches it' },
      outcomes: { type: 'array', items: { type: 'string' }, maxItems: 3, description: '«Что ты унесёшь»: 3 short lines' },
      lessons: { type: 'array', description: 'one per given video, same order', items: { type: 'object', properties: { sum: { type: 'array', items: { type: 'string' }, maxItems: 3 }, act: { type: 'string', description: 'a small practical task, one line' } }, required: ['sum'] } },
      modules: { type: 'array', description: 'one per given module', items: { type: 'object', properties: { title: { type: 'string' }, quiz: { type: 'array', maxItems: 3, items: { type: 'object', properties: { q: { type: 'string' }, opts: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 3 }, a: { type: 'integer', description: 'index of the right option 0–2' } }, required: ['q', 'opts', 'a'] } } }, required: ['title', 'quiz'] } },
    },
    required: ['title', 'kind', 'cat', 'about', 'outcomes', 'lessons', 'modules'],
  },
};
const RULES_YT = `Halal only: no music, no sects or madhhab disputes, no politics, no preachers known for extreme views; prefer well-known teachers of Ahl as-Sunna. Write in the language of the playlist (Russian or English), simply, for a beginner. Base the summaries only on the titles and subtitles given; when a lesson has no subtitles, keep its summary to what its title says. Never invent hadiths, ayat or facts.`;

/** One topic → one course (or a reason why none). deps: { askTool, client, model, captions, put, have }. */
export async function ytOneTopic(topic, opt, deps) {
  const { askTool, client, model, captions, put, have = new Set() } = deps;
  const found = [];
  for (const lg of opt.langs) {
    const q = lg === 'en' ? (topic.t_en || topic.t) : topic.t;
    const r = await search(`${q} ${lg === 'en' ? 'course' : 'курс'}`).catch(() => []);
    found.push(...r.map((p) => ({ ...p, lg })));
  }
  const cands = pickCandidates(found, { have, min: opt.min, max: opt.max, known: opt.known, channels: opt.channels });
  if (!cands.length) return { skip: opt.known ? 'нет плейлиста у проверенных каналов' : 'не нашёл подходящий плейлист' };
  let pick = cands[0];
  if (client && cands.length > 1) {
    const c = await askTool(client, {
      model, task: 'muallim.ideas', max_tokens: 400, tools: [CHOOSE_TOOL],
      system: `You choose a YouTube playlist for a free short course in Living Muslim (an app for Muslims). ${RULES_YT}`,
      messages: [{ role: 'user', content: `Topic: «${topic.t}»${topic.t_en ? ` / «${topic.t_en}»` : ''}. Playlists (id, title, channel, videos): ${JSON.stringify(cands.map((p) => [p.id, p.title, p.channel, p.count]))}. Choose the best one for a beginner (a known teacher, a real course, not a random mix), or none.` }],
    }, 'choose').catch(() => null);
    const id = c?.content?.find((x) => x.type === 'tool_use')?.input?.id;
    if (id === '') return { skip: 'ничего подходящего' };
    pick = cands.find((p) => p.id === id) || pick;
  }
  const pl = await playlist(pick.id);
  const items = (pl.items || []).slice(0, 30);
  if (items.length < opt.min) return { skip: 'в плейлисте мало видео' };
  const lang = pick.lg === 'en' ? 'en' : 'ru';
  const subs = [];
  for (const v of items.slice(0, 12)) {
    const c = await captions(v.id, lang === 'en' ? ['en', 'ru'] : ['ru', 'en']).catch(() => null);
    subs.push(clip(c?.text || '', 1500));
  }
  const mods = modulesOf(items.length);
  const r = await askTool(client, {
    model, task: 'muallim.lesson', max_tokens: 6000, tools: [COURSE_TOOL],
    system: `You are «Муаллим», the teacher of Living Muslim. You write the page of a free course made of a YouTube playlist (the videos stay on YouTube, in its player, with the author's name). ${RULES_YT}`,
    messages: [{ role: 'user', content: `Playlist «${pl.title || pick.title}» by ${pl.channel || pick.channel}, ${items.length} videos, language ${lang}.
Videos in order (title, minutes, subtitles if any): ${JSON.stringify(items.map((v, i) => [v.title, Math.round((v.seconds || 0) / 60), subs[i] || '']))}.
Modules (lessons each): ${JSON.stringify(mods)}. Write the course page: one entry in lessons per video, one entry in modules per module with 3 questions about its lessons.` }],
  }, 'save_course');
  const p = r?.content?.find((x) => x.type === 'tool_use' && x.name === 'save_course')?.input;
  if (!p) return { skip: 'не смог написать описание' };
  const lessons = {};
  items.forEach((v, i) => { const l = p.lessons?.[i]; if (l) lessons[v.id] = { sum: (l.sum || []).map((s) => clip(s, 200)).slice(0, 3), act: clip(l.act, 200) || undefined }; });
  const plan = {
    about: clip(p.about, 600), lessons, by: 'muallim', checked: false, outcomes: (p.outcomes || []).map((s) => clip(s, 120)).slice(0, 3),
    modules: mods.map((n, i) => ({ title: clip(p.modules?.[i]?.title || `Часть ${i + 1}`, 80), n, quiz: (p.modules?.[i]?.quiz || []).slice(0, 3).map((q) => ({ q: clip(q.q, 200), opts: (q.opts || []).map((o) => clip(o, 120)).slice(0, 3), a: Math.min(Math.max(Number(q.a) || 0, 0), 2) })) })),
  };
  const sec = items.reduce((s, v) => s + (v.seconds || 0), 0);
  const kind = p.kind === 'faith' ? 'faith' : 'skill';
  const cat = ['faith', 'biz', 'mind', 'body', 'food', 'family', 'lang'].includes(p.cat) ? p.cat : (kind === 'faith' ? 'faith' : 'mind');
  const row = { yt: pick.id, cat, title: clip(p.title || pl.title, 110), channel: clip(pl.channel || pick.channel, 78), lang, note: clip(p.about, 290), plan };
  await put([row]);
  return { item: { yt: pick.id, title: row.title, channel: row.channel, lang, count: items.length, sec, kind, cat, topic: clip(topic.t, 60), st: 'ready', checked: false } };
}

/**
 * One step of the batch in a minute of Муаллим: up to `per` topics. Returns the patch for st.ytb.
 * b: { id, status, want, topics:[{t,t_en}], i, items:[], skipped:[] }.
 */
export async function ytBatchStep(b, opt, deps, { per = 2, budgetMs = 100000 } = {}) {
  const t0 = Date.now();
  const out = { ...b, items: [...(b.items || [])], skipped: [...(b.skipped || [])] };
  for (let k = 0; k < per && out.i < out.topics.length && out.items.length < out.want && Date.now() - t0 < budgetMs; k++) {
    const t = out.topics[out.i];
    out.i++;
    try {
      const r = await ytOneTopic(t, opt, { ...deps, have: new Set([...(deps.have || []), ...out.items.map((x) => x.yt)]) });
      if (r.item) out.items.push(r.item); else out.skipped.push({ t: clip(t.t, 60), why: r.skip });
    } catch (e) {
      out.skipped.push({ t: clip(t.t, 60), why: clip(e?.message || e, 80) });
    }
  }
  if (out.i >= out.topics.length || out.items.length >= out.want) { out.status = 'ready'; out.done_at = new Date().toISOString(); }
  return out;
}
