// «Сценарист» у Сафира (14.12.2026, mockup /mnt/project-files/safir-writer approved by Ильгиз). Not a Vercel function (the «_»).
// Ильгиз did not like how Сафир writes («я сам не такой креативный»): a tab where Opus writes like the best screenwriter
// of Hollywood, inside the rules of Сафир.
//   1. wr_ideas: kind (reel 8 s, reel 30 s, Instagram carousel, Telegram post) + topic (or «удиви меня») + for whom +
//      the feeling → 5 ideas with a logline, the hook of the first 2 seconds and «почему сработает». «Ещё 5» adds more.
//   2. wr_script: the full script of one idea, beat by beat (time, what is seen, text on screen, sound from our library),
//      caption and hashtags, how the rules are kept. Kept as version 1.
//   3. wr_fix: he asks in words («сильнее крючок», «для сестёр»), a new version comes with a short answer what changed.
//   4. wr_send: the version goes to a day and hour of «Неделя» as an item of Сафир (status script): the frames are drawn
//      from the storyboard, the text is not rewritten (only the Facebook and Threads texts are fitted). Then as always: «Снимать»,
//      «Опубликовать».
// Learns from his 👍/👎, his asks and how the sent ones did (views, likes). Limit: cfg.wr_limit Opus calls a day (20).
// Data: supabase/safir-writer.sql. Owner: op 'safir' act 'wr_*' (api/_safir.js → wrOwner).
import { _wr, RULES, VIDEO, DEF_VIDEO, fitDur, estOf, amsterdam, isIgPost } from './_safir.js';
import { NATURE, FX, bedsText, fxText } from './_safir_mix.js';
import { SCREEN_IDS, screensText, screenTool, labelOf } from './_safir_scenes.js';
import { logUsage } from './_route.js';
import { askTool } from './_tool.js';

const { screenPic, screenOf, fxClean, rpc, srv, upd, draw, postParts, tgPost, avSound, avSubs, netFits, LINKS, LINK_SET, clip, mondayOf, IMG_COST } = _wr;
export const OPUS = 'claude-opus-5-5';
const DAY = 86400000;
export const WR_LIMIT = 20;
export const KINDS = { reel: 'ролик 8 секунд', reel30: 'ролик 30 секунд', ig: 'Instagram-карусель', tg: 'пост Telegram-канала' };
const WHO = { all: 'all Muslims who speak Russian', bro: 'brothers', sis: 'sisters (only sisters and women from behind, hands, details; never a face)', new: 'new Muslims and those who are just coming to Islam: no jargon, every Arabic word explained' };
const FEEL = { warm: 'warmth, tenderness, «это про меня»', chills: 'goosebumps, awe before Allah, silence', smile: 'a smile, light humour, recognition (never mocking the religion)', push: 'a challenge, resolve, «завтра я сделаю это»', hope: 'hope after a fall, mercy, return' };

const wrRpc = {
  srv: (secret, id, row) => rpc('lm_safir_wr_srv', { p_secret: secret, p_id: id ?? null, p_row: row }),
  data: (secret, id) => rpc('lm_safir_wr_data', { p_secret: secret, p_id: id ?? null }),
};

// ---------- the craft: who he is ----------
/** What the 👍/👎, the asks and the numbers of the sent ones taught him (put into every call). */
export function tasteOf(taste = []) {
  const views = (pub) => Object.values(pub || {}).reduce((n, p) => n + (Number(p?.stats?.views) || 0) + (Number(p?.stats?.likes) || 0) * 10, 0);
  const good = taste.filter((t) => t.vote > 0).slice(0, 10).map((t) => `- ${t.title || t.topic}`);
  const bad = taste.filter((t) => t.vote < 0).slice(0, 10).map((t) => `- ${t.title || t.topic}`);
  const asks = [...new Set(taste.flatMap((t) => (Array.isArray(t.asks) ? t.asks : [])).map((a) => clip(a, 160)).filter(Boolean))].slice(0, 15).map((a) => `- «${a}»`);
  const out = taste.filter((t) => t.item_status === 'out' && t.pub).map((t) => ({ t: t.title || t.topic, n: views(t.pub) })).sort((a, b) => b.n - a.n);
  const res = out.length >= 2 ? [`Best: ${out.slice(0, 3).map((x) => `«${x.t}» (${x.n})`).join(', ')}`, `Weakest: ${out.slice(-2).map((x) => `«${x.t}» (${x.n})`).join(', ')}`] : [];
  const parts = [
    good.length ? `He liked (👍):\n${good.join('\n')}` : '',
    bad.length ? `He did not like (👎), avoid what made them weak:\n${bad.join('\n')}` : '',
    asks.length ? `What he asked to change before (do it from the start now):\n${asks.join('\n')}` : '',
    res.length ? `How the published ones did (views + 10×likes):\n${res.join('\n')}` : '',
  ].filter(Boolean);
  return parts.length ? `\n\nWHAT YOU LEARNED ABOUT ИЛЬГИЗ AND HIS AUDIENCE (use it, it beats general advice):\n${parts.join('\n\n')}` : '';
}

export function WRITER(cfg, taste = []) {
  return `You are «Сценарист» of Living Muslim (living-muslim.app): a free app for Russian- and English-speaking Muslims (habits, prayer times, Quran with translation, adhkar, Umrah step by step, Ramadan, halal scanner, circles of brothers and sisters). You write for Сафир, the social media assistant who draws and films what you write.

WHO YOU ARE
You write at the level of the best screenwriters of Hollywood and the best short-form storytellers of the world, and you are a practising Muslim who knows the deen and its adab. Your craft:
- The hook decides everything: in the first 1–2 seconds there is a question, a tension, an image that does not let the thumb scroll on. Never start with a greeting, a logo, «Ас-саляму алейкум, сегодня поговорим о…» or a general truth.
- Story, not a lecture: a person (seen from behind, hands, a silhouette) wants something, something stands in the way, a turn, a release. Even 8 seconds has a beginning, a turn and an end.
- Show, don't tell. A concrete detail beats a general word: «холодный пол под ногами в 6:40», not «трудно вставать»; «палец над кнопкой "Отложить"», not «лень».
- One emotion and one thought per piece. The ending leaves an aftertaste: the viewer wants to watch it again, save it or send it to a brother or a sister.
- Surprise: the obvious idea is the first one everybody has. Throw it away and find the second or third. Contrast (noise and silence, crowd and one person, night and the first light), reversal of expectation, a number, a question the viewer answers for himself.
- Rhythm: short lines, silence as a tool, the text on screen is 3–7 words, never a paragraph.
- Truthful and gentle: Islam is mercy. No fear, no shame, no guilt-tripping, no «ты плохой мусульманин». Hope, beauty, a small step today.
- The app is the helper in the story, not the hero: at most one soft moment (a screen of the app, the time of the prayer, «отметить»), and only when it is natural.
- Kill weak ideas yourself. Give only the ones you would sign your name under.

WHAT CAN REALLY BE FILMED (be exact, Сафир films it with an AI video model)
- A reel of 8 s is ONE continuous shot (Veo). A reel of 12–30 s is shot SCENE BY SCENE: each beat is its own shot of 4–8 s that starts from the still frame you describe (so describe every frame fully: place, light, objects, hands, the same table and light through the reel), then they are cut together. The story is carried by the image, the light, the text on screen and the sound.
- WHAT IS REAL IS OURS, NOT THE MODEL'S. The model only films the mood (hands, a table, tea, light, a city, nature). We lay on top after the shooting: our logo in a corner and an end card of 2 s with the logo, living-muslim.app and «Бесплатно» (never write them into the beats); the NAME of every thing a viewer must recognise («КОРАН · Сура Аль-Мульк», «АЗКАРЫ · Утренние», «СКАНЕР ХАЛЯЛЬ · Living Muslim») — give it in label; and the REAL screen of the app: when a beat shows the app on a phone, set screen to the section and we show our real screenshot in a phone frame (a model never draws a phone screen or an interface). Sections: ${screensText()}.
- Be concrete like a director: not «человек читает», but «руки открывают Коран на подставке, тёплая лампа слева, пар от чая». A professional reel is specific.
- Pictures and video have NO text inside: all words are the text on screen that we lay over later.
- A carousel: 2–5 pictures 4:5 without text; the caption tells the story slide by slide.
- Sound: never music. Two layers from OUR library, by id:
  1) one quiet background under the whole reel (nature, a place, a home, the weather): ${bedsText()};
  2) short sounds at the second something happens on screen (a tap on the phone, a page turns, a whoosh at the turn, a cup set down), at most one per beat and only where it helps: ${fxText()}.
  Sound is a storytelling tool: silence before the turn, one sharp sound at the key moment. The adhan only if Ильгиз asks for it.

THE RULES OF SAFIR (never break them, whatever is asked; if he asks to break one, say so politely in «say» and offer a way that keeps it)
- Never show, voice or name as a character a prophet, an angel or a companion (sahabi), in any form. Stories of them only told in words of the caption, with care, and only what is sure.
${RULES.split('\n').slice(1).join('\n')}
- No rulings or fatwas, no disputes about madhhabs or groups, no politics, no promises of reward in numbers you are not sure of, no invented hadiths or quotes. A hadith only if you are sure of it, short, with its source (Бухари, Муслим…). An ayah only by its sura and number: its text comes from our base, never written by you. Never write Arabic script yourself.
- Language: Russian first (the text on screen, the caption); Arabic words in transliteration (намаз, дуа, Фаджр).
${(Array.isArray(cfg?.voice) && cfg.voice.length) ? `\nИльгиз's own rules (follow them):\n${cfg.voice.map((v) => `- ${v}`).join('\n')}` : ''}${tasteOf(taste)}`;
}

// ---------- the tools ----------
const LINK_ENUM = LINKS.map(([p]) => p);
const IDEAS_TOOL = {
  name: 'save_ideas',
  description: 'Save the ideas.',
  input_schema: {
    type: 'object',
    properties: {
      ideas: {
        type: 'array', description: 'Exactly 5 ideas, the strongest first. Different from each other (different hooks, scenes and emotions)',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Russian, the name of the piece, up to 60 characters, as a film title' },
            logline: { type: 'string', description: 'Russian, one sentence: who wants what, what stands in the way, the turn' },
            hook: { type: 'string', description: 'Russian: exactly what the first 1–2 seconds show or say' },
            why: { type: 'string', description: 'Russian, one sentence: why it works on this audience (the emotion, the surprise)' },
            power: { type: 'integer', description: 'Your honest bet 1–5 how strong it is' },
          },
          required: ['title', 'logline', 'hook', 'why', 'power'],
        },
      },
    },
    required: ['ideas'],
  },
};
const SAY = { type: 'string', description: 'Russian, 1–3 sentences to Ильгиз: when it is a change, what you changed and why it is stronger; for a first script, the main trick of the piece' };
const CHECK = { type: 'string', description: 'Russian, one line: how the rules are kept (who is seen and how, sound, no prophets and companions…)' };
const LINK = { type: 'string', enum: LINK_ENUM, description: 'the section of the app it leads to' };
const REEL_TOOL = {
  name: 'save_reel',
  description: 'Save the script of the reel.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Russian, the title (also the YouTube title), up to 80 characters, without #Shorts' },
      logline: { type: 'string', description: 'Russian, one sentence' },
      beats: {
        type: 'array', description: '3–6 beats in order, covering the whole duration',
        items: {
          type: 'object',
          properties: {
            t: { type: 'string', description: 'time, e.g. «0–2 с»' },
            label: { type: 'string', enum: ['крючок', 'завязка', 'поворот', 'действие', 'кульминация', 'финал'] },
            shot: { type: 'string', description: 'Russian: exactly what is seen, camera, light (under the rules)' },
            onscreen: { type: 'string', description: 'Russian text on screen, 3–7 words, or empty' },
            sound: { type: 'string', enum: [...NATURE, 'none'], description: 'the background sound of this beat from our library' },
            fx: { type: 'string', enum: [...FX, 'none'], description: 'a short sound at the start of this beat, or none' },
            prompt: { type: 'string', description: 'English prompt of a still frame of this beat for an image model, under the rules, no text in the picture. It is the FIRST FRAME of this scene: describe it fully' },
            move: { type: 'string', description: 'English: the camera and the motion of this beat as its own shot, e.g. «slow push-in, steam rises from the cup»' },
            name: { type: 'string', description: 'Russian name of the thing to recognise in this beat, «КАТЕГОРИЯ · название» (КОРАН · Сура Аль-Мульк), laid on screen by us; empty if none' },
            screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: 'the section of the app when this beat shows the app on a phone (our real screenshot is shown), else none' },
          },
          required: ['t', 'label', 'shot', 'onscreen', 'sound', 'fx', 'prompt', 'move', 'name', 'screen'],
        },
      },
      video_prompt: { type: 'string', description: 'English prompt for the video model: ONE continuous shot that goes through all the beats (camera movement, light, what changes), under the rules, no text, no music' },
      sound: { type: 'string', enum: [...NATURE, 'none'], description: 'the main sound laid under the whole reel' },
      caption: { type: 'string', description: 'Russian caption for Instagram/YouTube: the FIRST LINE is the hook up to 125 characters, then 2–5 short lines, a soft call to the app. No links, no hashtags' },
      caption_en: { type: 'string', description: 'The same caption in English' },
      tags: { type: 'array', items: { type: 'string' }, description: '5–8 hashtags without #, Russian and English' },
      link: LINK,
      check: CHECK,
      say: SAY,
    },
    required: ['title', 'logline', 'beats', 'video_prompt', 'sound', 'caption', 'caption_en', 'tags', 'link', 'check', 'say'],
  },
};
const IG_TOOL = {
  name: 'save_carousel',
  description: 'Save the Instagram carousel.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Russian, the name of the piece, up to 60 characters' },
      logline: { type: 'string', description: 'Russian, one sentence' },
      slides: {
        type: 'array', description: '2–5 slides in order; the first stops the scroll, the last leaves the thought',
        items: {
          type: 'object',
          properties: {
            d: { type: 'string', description: 'Russian: what is seen and what this slide says (the picture has no text)' },
            prompt: { type: 'string', description: 'English prompt of the picture, 4:5, under the rules, no text' },
            screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: 'when this slide shows how a part of the app works: our real screenshot in a phone frame instead of a drawing, else none' },
          },
          required: ['d', 'prompt', 'screen'],
        },
      },
      caption: { type: 'string', description: 'Russian only. FIRST LINE is the hook up to 125 characters. Then an empty line and the story slide by slide in short lines with empty lines between groups, one simple action for today, the last line «👉 Ссылка в профиле». No links, no hashtags, 1–3 emoji, 600–1200 characters' },
      tags: { type: 'array', items: { type: 'string' }, description: '8–15 hashtags without #, mostly Russian, 2–3 English' },
      link: LINK,
      check: CHECK,
      say: SAY,
    },
    required: ['title', 'logline', 'slides', 'caption', 'tags', 'link', 'check', 'say'],
  },
};
const TG_TOOL = {
  name: 'save_tgpost',
  description: 'Save the post of the Telegram channel.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Russian headline, up to 60 characters, may start with ONE emoji (🌿 🤲 🕌 📖 ✨ 🌙); a hook, not a topic' },
      logline: { type: 'string', description: 'Russian, one sentence' },
      sura: { type: 'integer', description: 'Only if the post is built around an ayah: sura number (1–114). Else 0' },
      ayah: { type: 'integer', description: 'Only for an ayah: the ayah number. Else 0' },
      quote: { type: 'string', description: 'Only for a hadith you are sure of: Russian words with the source («…» — Бухари). Else empty' },
      paras: { type: 'array', items: { type: 'string' }, description: '2–4 short paragraphs, 1–3 sentences each (up to 260 characters): a scene or a story first, then the thought, then one action for today («Что сделать сегодня: …»). No links, no hashtags, at most one emoji' },
      cta: { type: 'string', description: 'The words of the link to the app, 2–5 words in Russian' },
      img_prompt: { type: 'string', description: 'English prompt of one calm picture under the rules, or empty' },
      screen: { type: 'string', enum: [...SCREEN_IDS, 'none'], description: 'when the post shows how a part of the app works: our real screenshot (a phone frame) instead of the AI picture, else none' },
      link: LINK,
      check: CHECK,
      say: SAY,
    },
    required: ['title', 'logline', 'sura', 'ayah', 'quote', 'paras', 'cta', 'img_prompt', 'screen', 'link', 'check', 'say'],
  },
};
const toolOf = (kind) => (kind === 'ig' ? IG_TOOL : kind === 'tg' ? TG_TOOL : REEL_TOOL);
const durOf = (kind) => (kind === 'reel30' ? 30 : 8);
const tags = (a, n) => (Array.isArray(a) ? a : []).map((t) => String(t).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean).slice(0, n);
const snd = (v) => (NATURE.includes(v) ? v : 'none');

/** The model's answer → the script kept in a version (clipped, sound ids checked). */
export function cleanScript(kind, s) {
  const base = { title: clip(s.title, 90), logline: clip(s.logline, 300), link: LINK_SET.has(s.link) ? s.link : '/', check: clip(s.check, 300) };
  if (kind === 'ig') return { ...base, slides: (s.slides || []).slice(0, 5).map((x) => ({ d: clip(x.d, 300), prompt: clip(x.prompt, 900), ...(SCREEN_IDS.includes(x.screen) ? { screen: x.screen } : {}) })), caption: clip(s.caption, 1900), tags: tags(s.tags, 20) };
  if (kind === 'tg') return { ...base, sura: Number(s.sura) || 0, ayah: Number(s.ayah) || 0, quote: clip(s.quote, 500), paras: (s.paras || []).map((x) => clip(x, 400)).filter(Boolean).slice(0, 5), cta: clip(s.cta, 60), img_prompt: clip(s.img_prompt, 900), ...(SCREEN_IDS.includes(s.screen) ? { screen: s.screen } : {}) };
  return { ...base, beats: (s.beats || []).slice(0, 6).map((b) => ({ t: clip(b.t, 20), label: clip(b.label, 20), shot: clip(b.shot, 400), onscreen: clip(b.onscreen, 80), sound: snd(b.sound), fx: FX.includes(b.fx) ? b.fx : 'none', prompt: clip(b.prompt, 900), move: clip(b.move, 300), name: clip(b.name, 70), screen: SCREEN_IDS.includes(b.screen) ? b.screen : 'none' })),
    video_prompt: clip(s.video_prompt, 1800), sound: snd(s.sound), caption: clip(s.caption, 1500), caption_en: clip(s.caption_en, 1500), tags: tags(s.tags, 10) };
}
const filled = (kind, s) => (kind === 'ig' ? s.slides?.length && s.caption : kind === 'tg' ? s.paras?.length : s.beats?.length && s.video_prompt);

// ---------- the limit of the day ----------
async function spend(secret, data, n = 1) {
  const cfg = data?.cfg || {};
  const lim = Math.max(1, Math.min(200, Number(cfg.wr_limit) || WR_LIMIT));
  const day = amsterdam().day;
  const w = data?.st?.wr?.d === day ? data.st.wr : { d: day, n: 0 };
  if (w.n + n > lim) return { error: 'limit', lim };
  await srv(secret, { st: { wr: { d: day, n: w.n + n } } });
  return { ok: true, n: w.n + n, lim };
}
const cost = (u) => +(((u?.input_tokens || 0) * 4 + (u?.output_tokens || 0) * 20) / 1e6).toFixed(4);

async function ask(client, cfg, taste, tool, content, maxTokens) {
  const r = await askTool(client, { task: 'safir.writer', model: OPUS, max_tokens: maxTokens, system: WRITER(cfg, taste), tools: [screenTool(tool)], messages: [{ role: 'user', content }] }, tool.name);
  logUsage('safir-writer', OPUS, r.usage);
  return { out: r.content.find((x) => x.type === 'tool_use')?.input || null, usd: cost(r.usage) };
}

function brief(row, ctx = '') {
  const kind = row.kind;
  return `Format: ${kind === 'reel' || kind === 'reel30' ? `a vertical reel of ${durOf(kind)} seconds for Instagram Reels, YouTube Shorts and Facebook` : kind === 'ig' ? 'an Instagram carousel' : 'a post of the Telegram channel (also Facebook and Threads)'}.
Topic: ${row.topic ? `«${clip(row.topic, 600)}»` : 'none: surprise him, pick what will touch people this week'}.
For whom: ${WHO[row.who] || WHO.all}.
The feeling it must leave: ${FEEL[row.feel] || 'pick the strongest one for the topic'}.
Today is ${amsterdam().day} (Amsterdam). Allowed links: ${LINKS.map(([p, d]) => `${p} (${d})`).join(', ')}.${ctx ? `
The post is made right inside his «Новый пост» window of «Неделя» (17.12.2026), so you know where it goes:
${ctx}
Write for exactly this day, hour and network. Do not repeat the topics already planned this week, complement them.` : ''}`;
}
/** «Новый пост» window: the slot and the neighbours of the week, sent by the browser (plain text, clipped). */
const ctxOf = (v) => clip(String(v || '').replace(/[<>]/g, ''), 1500);

// ---------- 1. ideas ----------
export async function wrIdeas(secret, client, { id = null, kind = 'reel', topic = '', who = '', feel = '', ctx = '' }) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return { error: 'nosecret' };
  const lim = await spend(secret, data);
  if (lim.error) return lim;
  const wd = await wrRpc.data(secret, id);
  const old = wd?.row;
  const row = old || { kind: KINDS[kind] ? kind : 'reel', topic: clip(topic, 600), who: WHO[who] ? who : 'all', feel: FEEL[feel] ? feel : '' };
  const had = Array.isArray(old?.ideas) ? old.ideas : [];
  const past = (data.past || []).slice(0, 25).map((p) => `- ${p.topic}`);
  const input = `${brief(row, ctxOf(ctx))}
${past.length ? `\nAlready published lately (do not repeat):\n${past.join('\n')}` : ''}
${had.length ? `\nIdeas you already gave him (give 5 NEW ones, other angles):\n${had.map((x) => `- ${x.title}: ${x.logline}`).join('\n')}` : ''}

Give 5 ideas.`;
  const { out, usd } = await ask(client, data.cfg || {}, wd?.taste || [], IDEAS_TOOL, input, 3000);
  const ideas = (Array.isArray(out?.ideas) ? out.ideas : []).slice(0, 5).map((x) => ({ title: clip(x.title, 90), logline: clip(x.logline, 300), hook: clip(x.hook, 300), why: clip(x.why, 300), power: Math.max(1, Math.min(5, Number(x.power) || 3)) })).filter((x) => x.title);
  if (!ideas.length) return { error: 'model' };
  const r = await wrRpc.srv(secret, old?.id ?? null, { ...(old ? {} : row), ideas: [...had, ...ideas].slice(0, 30), add_cost: usd });
  return r?.id ? { ok: true, row: r, left: lim.lim - lim.n } : { error: 'nosql' };
}

// ---------- 2. the script of an idea, 3. a change ----------
export async function wrScript(secret, client, { id, pick = null, ask: wish = '', from = null, ctx = '' }) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return { error: 'nosecret' };
  const wd = await wrRpc.data(secret, id);
  const row = wd?.row;
  if (!row) return { error: 'none' };
  const vers = Array.isArray(row.vers) ? row.vers : [];
  const fix = clip(wish, 800);
  const p = pick != null ? Number(pick) : row.pick;
  const idea = row.ideas?.[p];
  if (!fix && !idea) return { error: 'idea' };
  const lim = await spend(secret, data);
  if (lim.error) return lim;
  const base = fix ? (vers[from != null ? Number(from) : row.cur] || vers[vers.length - 1]) : null;
  if (fix && !base) return { error: 'none' };
  const talk = fix ? vers.filter((v) => v.ask).slice(-6).map((v) => `Ильгиз: «${clip(v.ask, 300)}»\nYou: ${clip(v.say, 300)}`).join('\n') : '';
  const input = `${brief(row, ctxOf(ctx))}

${fix ? `The script now:\n${JSON.stringify(base.s).slice(0, 6000)}
${talk ? `\nYour talk so far:\n${talk}\n` : ''}
Ильгиз asks: «${fix}». Make the new version: do what he asks as a great screenwriter would (stronger, not just literally), keep what he did not ask to change, keep the rules.`
    : `The idea he picked:\nTitle: ${idea.title}\nLogline: ${idea.logline}\nHook: ${idea.hook}\nWhy it works: ${idea.why}

Write the full script.`}`;
  const tool = toolOf(row.kind);
  const { out, usd } = await ask(client, data.cfg || {}, wd?.taste || [], tool, input, row.kind === 'tg' ? 2500 : 4000);
  if (!out) return { error: 'model' };
  const s = cleanScript(row.kind, out);
  if (!filled(row.kind, s)) return { error: 'model' };
  const v = { s, ask: fix, say: clip(out.say, 500), at: new Date().toISOString() };
  const nv = [...vers, v].slice(-15);
  const r = await wrRpc.srv(secret, row.id, { vers: nv, cur: nv.length - 1, status: row.status === 'sent' ? 'sent' : 'script', add_cost: usd, ...(fix ? {} : { pick: p }) });
  return r?.id ? { ok: true, row: r, left: lim.lim - lim.n } : { error: 'nosql' };
}

// ---------- 4. to the week ----------
/** The version → an item of Сафир (the same shape his own scripts have), without rewriting the text. */
export function itemOf(row, s, { at, plats, cfg = {} }) {
  const kind = row.kind === 'ig' || row.kind === 'tg' ? 'tg' : 'reel';
  const want = durOf(row.kind);
  let model = VIDEO[cfg.model] ? cfg.model : DEF_VIDEO;
  // a 30 s reel needs a model that films 30 s in one piece (Veo Lite stops at 8)
  if (kind === 'reel' && fitDur(model, want) < want) model = 'bytedance/seedance-2.5-flash';
  const dur = kind === 'reel' ? fitDur(model, want) : 0;
  const day = amsterdam(new Date(at)).day;
  const script = row.kind === 'ig' ? { fmt: 'ig', caption: s.caption, caption_en: '', tags: s.tags, slides: s.slides.map((x) => ({ ...x, img: '' })) }
    : row.kind === 'tg' ? {}
      : { title: s.title, hook: s.beats[0]?.shot || '', caption: s.caption, caption_en: s.caption_en, tags: s.tags, frames: s.beats.map((b) => ({ t: b.t, d: `${b.shot}${b.onscreen ? ` · На экране: «${b.onscreen}»` : ''}`, prompt: b.prompt, move: b.move || '', label: labelOf(b.name), screen: SCREEN_IDS.includes(b.screen) ? b.screen : '', img: '' })), video_prompt: s.video_prompt, ...(dur >= 12 ? { scenes_on: true } : {}) };
  script.wr = row.id;
  return {
    week: mondayOf(day), at: new Date(at).toISOString(), kind, plats, script, status: 'script',
    topic: clip(s.title, 160), idea: clip(s.logline, 600), src: row.kind === 'tg' && s.sura > 0 ? 'ayah' : row.kind === 'tg' && s.quote ? 'hadith' : 'svc',
    link: s.link, model: kind === 'reel' ? model : '', dur, est: kind === 'reel' ? +(estOf(model, dur) + s.beats.length * IMG_COST).toFixed(2) : 0,
  };
}
/** The text on screen of the beats → the captions burnt into the reel (timed by the beats). */
export function subsOf(beats, dur) {
  return beats.map((b) => {
    const m = String(b.t || '').match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
    return m && b.onscreen ? { a: +m[1].replace(',', '.'), b: Math.min(dur, +m[2].replace(',', '.')), t: b.onscreen } : null;
  }).filter(Boolean);
}

/** The short sound of each beat → script.fx [{id, at}] (at the start second of the beat). */
export function fxOfBeats(beats, dur) {
  return fxClean((beats || []).filter((b) => b.fx && b.fx !== 'none').map((b) => ({ id: b.fx, at: Number(String(b.t || '').match(/\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.')) || 0 })), dur);
}

/** The screen he picked in «📱 Экраны» of the window: put on the post instead of the one the model chose ('none' = no screen). */
export function withShot(kind, s, shot) {
  if (!shot) return s;
  const ok = shot === 'none' || SCREEN_IDS.includes(shot);
  if (!ok) return s;
  const set = (list, none) => {
    const a = (list || []).map((x) => ({ ...x }));
    if (shot === 'none') return a.map((x) => ({ ...x, screen: none }));
    const k = a.findIndex((x) => x.screen && x.screen !== 'none');
    if (a.length) a[k >= 0 ? k : a.length - 1].screen = shot;
    return a;
  };
  if (kind === 'tg') { const o = { ...s }; if (shot === 'none') delete o.screen; else o.screen = shot; return o; }
  if (kind === 'ig') return { ...s, slides: set(s.slides).map((x) => { if (x.screen === undefined) delete x.screen; return x; }) };
  return { ...s, beats: set(s.beats, 'none') };
}

export async function wrSend(secret, client, oidc, { id, v = null, at, plats = [], shot = '', to = false }) {
  const data = await rpc('lm_safir_data', { p_secret: secret });
  if (!data) return { error: 'nosecret' };
  const cfg = data.cfg || {};
  const t = Date.parse(at || '');
  if (!Number.isFinite(t) || t < Date.now() - 60e3 || t > Date.now() + 60 * DAY) return { error: 'time' };
  const wd = await wrRpc.data(secret, id);
  const row = wd?.row;
  const ver = row?.vers?.[v != null ? Number(v) : row?.cur];
  if (!ver?.s) return { error: 'none' };
  const s = withShot(row.kind, ver.s, clip(shot, 40));
  const ok = row.kind === 'ig' ? ['ig', 'fb', 'th'] : row.kind === 'tg' ? ['tg', 'ig', 'fb', 'th'] : ['ig', 'yt', 'fb', 'th', 'tg'];
  let pl = [...new Set((Array.isArray(plats) ? plats : []).filter((p) => ok.includes(p)))];
  if (!pl.length) return { error: 'plats' };
  if (pl.includes('ig') && !data.tok?.ig?.token) pl = pl.filter((p) => p !== 'ig');
  pl = pl.filter((p) => (p !== 'fb' && p !== 'th') || data.tok?.[p]?.token);
  if (!pl.length) return { error: 'noig' };
  const item = itemOf(row, s, { at: t, plats: pl, cfg });
  if (to) item.script.to = true; // he chose the networks himself: nothing is added later
  const ins = await srv(secret, { add: [item] });
  const iid = ins?.ids?.[0];
  if (!iid) return { error: 'insert' };
  const d = { ...item, id: iid };
  let usd = 0;
  // the frames, the slides or the picture: drawn now from his storyboard (≈ 2 cents each); the text stays his
  try {
    if (d.kind === 'reel') {
      for (const [i, f] of d.script.frames.entries()) { if (f.screen) continue; try { f.img = await draw(f.prompt, `${iid}-f${i + 1}`, oidc); usd += IMG_COST; } catch (e) { f.err = String(e?.message || e).slice(0, 120); } }
      const subs = avSubs(cfg, d, subsOf(s.beats, d.dur));
      d.script.sound = avSound(d, s.sound);
      d.script.subs = subs;
      d.script.fx = fxOfBeats(s.beats, d.dur);
      await upd(secret, iid, { script: d.script, add_cost: usd, media: d.script.frames.find((f) => f.img) ? { cover: d.script.frames.find((f) => f.img).img } : {} });
    } else if (isIgPost(d)) {
      for (const [i, f] of d.script.slides.entries()) {
        // a slide about the app: our real screenshot in a phone frame (free)
        if (f.screen && screenOf(f.screen)) { try { f.img = await screenPic(f.screen, `${iid}-s${i + 1}`); continue; } catch { delete f.screen; } }
        try { f.img = await draw(f.prompt, `${iid}-s${i + 1}`, oidc, '4:5'); usd += IMG_COST; } catch (e) { f.err = String(e?.message || e).slice(0, 120); }
      }
      await upd(secret, iid, { script: d.script, add_cost: usd, media: { img: d.script.slides.find((x) => x.img)?.img || '' } });
    } else {
      const parts = await postParts(d, s);
      const { text, html } = tgPost(d, parts);
      let img = '';
      let album = null;
      if (s.screen && screenOf(s.screen)) { try { img = await screenPic(s.screen, `${iid}-tg`); album = [{ u: screenOf(s.screen).u || `https://living-muslim.app/safir-screens/${s.screen}.png`, img, how: 'phone', shot: s.screen, auto: true }]; } catch { img = ''; } }
      if (!img && s.img_prompt) { try { img = await draw(s.img_prompt, `${iid}-tg`, oidc); usd += IMG_COST; } catch { img = ''; } }
      d.script = { text: clip(text, 4000), html: clip(html, 6000), title: '', parts: { ...parts, ayah: parts.ayah ? { ar: parts.ayah.ar, ru: parts.ayah.ru, name: parts.ayah.name, ref: parts.ayah.ref } : null }, img_prompt: s.img_prompt, sura: s.sura, ayah: s.ayah, wr: row.id, ...(album ? { album } : {}) };
      await upd(secret, iid, { script: d.script, add_cost: usd, media: { img } });
    }
  } catch (e) {
    // an ayah not in our base, a drawing that failed: the item stays, he sees the error on it
    await upd(secret, iid, { err: String(e?.message || e).slice(0, 200) }).catch(() => {});
  }
  if (client) await netFits(secret, client, cfg, d);
  await wrRpc.srv(secret, row.id, { item_id: iid, status: 'sent' });
  return { ok: true, item: iid, at: d.at, plats: pl };
}

// ---------- the owner ----------
export async function wrOwner(res, b, secret, client, oidc) {
  if (!client && b.act !== 'wr_send') return res.status(400).json({ error: 'noai' });
  let r;
  if (b.act === 'wr_ideas') r = await wrIdeas(secret, client, { id: b.id ? Number(b.id) : null, kind: String(b.kind || 'reel'), topic: String(b.topic || ''), who: String(b.who || ''), feel: String(b.feel || ''), ctx: b.ctx });
  else if (b.act === 'wr_script') r = await wrScript(secret, client, { id: Number(b.id), pick: b.pick != null ? Number(b.pick) : null, ctx: b.ctx });
  else if (b.act === 'wr_fix') r = await wrScript(secret, client, { id: Number(b.id), ask: String(b.ask || '').slice(0, 800) || 'Совсем другой вариант той же идеи: другой крючок, другая сцена, сильнее.', from: b.from != null ? Number(b.from) : null, ctx: b.ctx });
  else if (b.act === 'wr_send') r = await wrSend(secret, client, oidc, { id: Number(b.id), v: b.v != null ? Number(b.v) : null, at: String(b.at || ''), plats: b.plats, shot: String(b.shot || ''), to: Boolean(b.to) });
  else return res.status(400).json({ error: 'act' });
  return res.status(r?.error ? 400 : 200).json(r);
}
