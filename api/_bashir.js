// «Башир · маркетолог» (06.12.2026, mockup /mnt/project-files/bashir approved). Not a Vercel function (the «_»).
// - At the hours the owner chose (09:00 and 18:00 Amsterdam by default, api/push-tick.js) he searches through Treg
//   (treg.to, one token TREG_TOKEN, X-Treg-Token header) for living questions about namaz, Ramadan, Umrah, halal and
//   first steps in Islam: Reddit, X, YouTube comments, posts of chosen Telegram channels, blogs and forums.
// - One Sonnet call picks the few worth answering and writes a short, warm reply in Ильгиз's voice, in the author's
//   language, useful by itself. A link to the app is a separate sentence (link_line) with ?src=b<code>; the owner decides
//   whether to add it. Places that remove links are marked (link_ok false).
// - He NEVER posts and never logs in anywhere: the owner copies the reply, posts it himself and presses «Я ответил».
// Data: supabase/bashir.sql. Owner actions: api/ask.js op 'bashir'.
import { guardBudget } from './_budget.js';
import { kzSpend } from './_kzspend.js';
import { SONNET, logUsage } from './_route.js';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { noAi, rdPhase } from '../src/redditPlan.js';
import { aboutRun, bashirRu, bashirStory } from './_bashir_reddit.js';
import { postAct, postCron, subsLearn } from './_bashir_post.js';
import { bashirVoice, mineOf } from './_bashir_voice.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';
const SITE = 'living-muslim.app';

export async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute };
}
export const clip = (s, n) => String(s ?? '').replace(/\s+\n/g, '\n').trim().slice(0, n);

// ---------- what he looks for ----------
// Queries per topic, Russian and English. Each round takes a few of them in turn (the round number), not all.
export const TOPICS = {
  new: { ru: 'Новые мусульмане', q: { ru: ['принял ислам с чего начать', 'новый мусульманин как начать', 'недавно принял ислам совет'], en: ['revert how to start praying', 'new revert advice', 'just took shahada what now'] } },
  namaz: { ru: 'Намаз', q: { ru: ['как научиться читать намаз', 'как не пропускать намаз', 'сбиваюсь в намазе ракааты'], en: ['how to stay consistent with salah', 'struggling to pray five times', 'how to learn salah'] } },
  ramadan: { ru: 'Рамадан', q: { ru: ['первый Рамадан советы', 'как подготовиться к Рамадану'], en: ['first ramadan tips', 'how to prepare for ramadan'] } },
  umrah: { ru: 'Умра', q: { ru: ['первая умра советы', 'еду на умру что взять'], en: ['first umrah tips', 'umrah checklist what to bring'] } },
  halal: { ru: 'Халяль', q: { ru: ['как проверить халяль продукт', 'е-добавки халяль'], en: ['how to check if food is halal', 'halal E numbers'] } },
  habits: { ru: 'Привычки, Коран', q: { ru: ['как читать Коран каждый день', 'как выучить суру'], en: ['how to read quran every day', 'habit of reading quran'] } },
  nikah: { ru: 'Никах', off: true, q: { ru: ['как найти жену мусульманку'], en: ['how to find a muslim spouse halal way'] } },
};
export const TOPIC_KEYS = Object.keys(TOPICS);
export const PLATS = {
  reddit: { n: 'Reddit', rules: 'Reddit: most Islamic subreddits (r/islam, r/reverts, r/MuslimLounge) remove self-promotion and links to apps. Reply without a link.' },
  x: { n: 'X', rules: 'X: replies by hand are fine; a link now and then is fine, not in every reply.' },
  youtube: { n: 'YouTube', rules: 'YouTube: links in comments are often hidden by the spam filter. Better without a link.' },
  telegram: { n: 'Telegram', rules: 'Telegram: comments under channel posts; many channels ban links in comments.' },
  web: { n: 'Блоги и форумы', rules: 'Forums and Q&A sites: read the forum rules; a link only if it answers the question directly.' },
};
export const PLAT_KEYS = Object.keys(PLATS);
const platOn = (cfg, p) => (cfg?.plats && p in cfg.plats ? cfg.plats[p] !== false : true);
const topicOn = (cfg, t) => (cfg?.topics && t in cfg.topics ? cfg.topics[t] !== false : !TOPICS[t].off);

// Sections of the app a reply may lead to (the code is added to every link).
const LINKS = [
  ['/new', '«Новый путь» для новых мусульман: первые шаги, намаз по шагам'], ['/prayer', 'время намаза'], ['/quran', 'Коран с переводом и транскрипцией'],
  ['/azkar', 'утренние и вечерние азкары'], ['/umrah', 'умра по шагам, чек-лист'], ['/ramadan', 'Рамадан: пост, сухур, ифтар'], ['/halal', 'халяль-сканер по штрихкоду'],
  ['/qibla', 'кибла'], ['/zakat', 'калькулятор закята'], ['/courses', 'курсы'], ['/', 'приложение Living Muslim: привычки, намаз, Коран'],
];

// ---------- Treg ----------
let spent = 0;
/** One call through Treg (https://treg.to/docs): POST /call/<endpoint>, X-Treg-Token. Returns the provider's body. */
export async function treg(endpoint, params, { get = false, max = 0.02 } = {}) {
  const tok = process.env.TREG_TOKEN;
  if (!tok) throw new Error('notoken');
  await guardBudget('bashir', 'bashir.find'); // «Доли бюджета»: Treg is in the share too
  const qs = get ? `?${new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))}` : '';
  const r = await fetch(`https://treg.to/call/${endpoint}${qs}`, {
    method: get ? 'GET' : 'POST',
    headers: { 'X-Treg-Token': tok, 'X-Treg-Route-Max-Cost': String(max), ...(get ? {} : { 'Content-Type': 'application/json' }) },
    body: get ? undefined : JSON.stringify(params),
    signal: AbortSignal.timeout(25000),
  });
  const c = Number(r.headers.get('x-treg-cost-usd') || r.headers.get('x-treg-charged-usd') || 0);
  spent += Number.isFinite(c) && c > 0 ? c : 0.001;
  await kzSpend('treg', 'bashir', Number.isFinite(c) && c > 0 ? c : 0.001);
  if (!r.ok) throw new Error(`${endpoint} ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`);
  const j = await r.json();
  const b = j && typeof j === 'object' && 'body' in j && j.status ? j.body : j;
  return b?.output ?? b;
}

const DAY = 86400000;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** «3 days ago», «2 недели назад», an ISO date or seconds → ms ago (Infinity when unknown and old-looking). */
export function ageMs(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Date.now() - (v > 1e12 ? v : v * 1000);
  const d = Date.parse(v);
  if (Number.isFinite(d)) return Date.now() - d;
  const s = String(v).toLowerCase();
  const n = Number((s.match(/\d+/) || ['1'])[0]);
  if (/(sec|сек|min|мин|hour|час|just|только)/.test(s)) return n * 3600000 / (/(sec|сек|min|мин)/.test(s) ? 60 : 1);
  if (/(day|дн|день|дня)/.test(s)) return n * DAY;
  if (/(week|недел)/.test(s)) return n * 7 * DAY;
  if (/(month|месяц)/.test(s)) return n * 30 * DAY;
  if (/(year|год|лет)/.test(s)) return n * 365 * DAY;
  return null;
}
export const keyOf = (u) => { try { const x = new URL(u); return `${x.host.replace(/^www\.|^old\.|^m\./, '')}${x.pathname.replace(/\/$/, '')}${x.searchParams.get('v') ? `?v=${x.searchParams.get('v')}` : ''}${x.searchParams.get('lc') ? `&lc=${x.searchParams.get('lc')}` : ''}`.slice(0, 380); } catch { return String(u).slice(0, 380); } };
const lang = (s) => (/[а-яё]/i.test(String(s)) ? 'ru' : 'en');
export const arr = (x, ...keys) => { for (const k of keys) { const v = k.split('.').reduce((o, p) => o?.[p], x); if (Array.isArray(v)) return v; } return Array.isArray(x) ? x : []; };

// Each search → candidates {plat, topic, url, place, author, title, body, stats, posted(ms ago)}.
async function searchReddit(q, topic) {
  const b = await treg('scrapecreators.reddit.search.posts', { query: q, sort: 'relevance', timeframe: 'week', trim: true }, { get: true });
  return arr(b, 'posts', 'data.posts').slice(0, 12).map((p) => ({
    plat: 'reddit', topic, url: p.url?.startsWith('http') ? p.url : `https://www.reddit.com${p.permalink || ''}`, place: `r/${p.subreddit || ''}`, author: p.author ? `u/${p.author}` : '',
    title: p.title, body: p.selftext, stats: { score: num(p.score), comments: num(p.num_comments) }, age: ageMs(p.created_utc ?? p.created),
  })).filter((c) => c.url.includes('/comments/'));
}
async function searchX(q, topic) {
  const since = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10);
  const b = await treg('treg.x.search.posts', { q: `${q} since:${since} -filter:links` }, { max: 0.01 });
  return arr(b, 'posts').filter((p) => !p.isReply).slice(0, 15).map((p) => ({
    plat: 'x', topic, url: p.url, place: p.authorUsername ? `@${p.authorUsername}` : 'X', author: p.authorName || '', title: '', body: p.text,
    stats: { likes: num(p.likeCount), comments: num(p.replyCount), views: num(p.viewCount) }, age: ageMs(p.createdUtc),
  }));
}
async function searchYouTube(q, topic) {
  const b = await treg('treg.youtube.search.videos', { q }, { max: 0.01 });
  const vids = arr(b, 'videos').filter((v) => v.video_id || v.id).slice(0, 2);
  const out = [];
  for (const v of vids) {
    const c = await treg('treg.youtube.video.comments', { video_id: v.video_id || v.id }, { max: 0.01 }).catch(() => null);
    for (const m of arr(c, 'comments').slice(0, 40)) {
      const text = m.text || m.content || '';
      if (!/\?|как |почему|подскажите|how |why |anyone|help/i.test(text)) continue;
      out.push({
        plat: 'youtube', topic, url: m.url || `https://www.youtube.com/watch?v=${v.video_id || v.id}&lc=${m.comment_id || ''}`, place: `YouTube · ${clip(v.title, 70)}`,
        author: m.author?.name || m.author?.handle || '', title: '', body: text, stats: { likes: num(m.likes), comments: num(m.replies) }, age: ageMs(m.published_date || m.published),
      });
    }
  }
  return out;
}
async function searchTelegram(channel, q, topic) {
  const ch = String(channel).replace(/^@|^https?:\/\/t\.me\//, '').split('/')[0];
  const b = await treg('tikhub.x.telegram-web-fetch-channel-search', { channel: ch, query: q, limit: 10 }, { get: true });
  return arr(b, 'data.messages', 'messages').slice(0, 10).map((m) => {
    const id = m.id ?? m.message_id ?? m.msg_id;
    return {
      plat: 'telegram', topic, url: m.url || m.link || (id ? `https://t.me/${ch}/${id}` : `https://t.me/${ch}`), place: `@${ch}`, author: '',
      title: '', body: m.text || m.message || m.content || '', stats: { views: num(m.views), comments: num(m.replies ?? m.comments) }, age: ageMs(m.date || m.datetime || m.time),
    };
  }).filter((c) => c.body);
}
async function searchWeb(q, topic, l) {
  const b = await treg('treg.web.search', { q: l === 'ru' ? `${q} форум OR вопрос` : `${q} forum OR quora`, limit: 8 }, { max: 0.01 });
  return arr(b, 'results', 'organic', 'data').slice(0, 8).map((r) => ({
    plat: 'web', topic, url: r.url || r.link || '', place: (() => { try { return new URL(r.url || r.link).host.replace(/^www\./, ''); } catch { return 'сайт'; } })(),
    author: '', title: r.title || '', body: r.snippet || r.description || r.content || r.text || '', stats: {}, age: ageMs(r.date || r.published || r.publishedDate),
  })).filter((c) => /^https?:/.test(c.url) && !/youtube\.com|reddit\.com|x\.com|twitter\.com|living-muslim/.test(c.url));
}

/** The searches of one round: a few queries per place, taken in turn so every topic comes up during the week. */
function plan(cfg, round) {
  const topics = TOPIC_KEYS.filter((t) => topicOn(cfg, t));
  const qs = [];
  for (const t of topics) for (const l of ['ru', 'en']) for (const q of TOPICS[t].q[l]) qs.push({ t, l, q });
  const take = (from, n, off = 0) => { const out = []; for (let i = 0; i < Math.min(n, from.length); i++) out.push(from[(round * n + off + i) % from.length]); return out; };
  const en = qs.filter((x) => x.l === 'en');
  const jobs = [];
  // Reddit is English almost everywhere: English queries only.
  if (platOn(cfg, 'reddit')) for (const x of take(en, 4)) jobs.push(() => searchReddit(x.q, x.t));
  if (platOn(cfg, 'x')) for (const x of take(qs, 4, 1)) jobs.push(() => searchX(x.q, x.t));
  if (platOn(cfg, 'youtube')) for (const x of take(qs, 2, 2)) jobs.push(() => searchYouTube(x.q, x.t));
  if (platOn(cfg, 'web')) for (const x of take(qs, 2, 3)) jobs.push(() => searchWeb(x.q, x.t, x.l));
  const tg = (Array.isArray(cfg.tg) ? cfg.tg : []).filter(Boolean).slice(0, 8);
  if (platOn(cfg, 'telegram') && tg.length) {
    const ru = qs.filter((x) => x.l === 'ru');
    tg.forEach((ch, i) => { const x = ru[(round + i) % Math.max(1, ru.length)]; if (x) jobs.push(() => searchTelegram(ch, x.q.split(' ').slice(0, 2).join(' '), x.t)); });
  }
  return jobs;
}

// ---------- the voice ----------
export const VOICE = (cfg) => `You are «Башир» (Bashir), the marketer of Living Muslim (${SITE}), an app for Russian- and English-speaking Muslims: habits, prayer times, Quran, adhkar, Umrah step by step, Ramadan, halal scanner, circles of brothers and sisters. You find people who ask for help online and write a reply for the owner, Ильгиз, who posts it HIMSELF from his own account after reading it. You never post.
How Ильгиз writes: like a brother who has been there, warm and simple, «брат» / «сестра» (brother / sister), short (up to 80 words), the help first: concrete steps from his own experience, no lecture. A short dua at the end is welcome (May Allah make it easy for you). In the language of the person (Russian or English).
Never: rulings or fatwas (say «уточни у имама своей мечети» if a ruling is asked), disputes about madhhabs and groups, politics, judging the person, promises, prices, private messages, the same text twice, pretending to be someone else. If the person is in pain (grief, family trouble, illness) the reply is only support and dua, never a link.
The link is NEVER in the reply itself. You write it separately as link_line: one natural sentence that says it is his own app, honestly («я делаю приложение для этого, вдруг пригодится: …» / «I'm building a free app for exactly this, in case it helps: …»), with one of the allowed links. Only when the app really answers the question; else link_line is empty.
${(Array.isArray(cfg.voice) && cfg.voice.length) ? `Ильгиз's own rules (follow them):\n${cfg.voice.map((v) => `- ${v}`).join('\n')}` : ''}`;

/** Шаг 6: at most this many new replies a day (and waiting at once). */
export const DAY_CAP = 3;

const PICK_TOOL = {
  name: 'save_finds',
  description: 'Save the finds worth answering, with the reply for each, and the verdict for the rest.',
  input_schema: {
    type: 'object',
    properties: {
      finds: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer', description: 'the candidate id' },
            why: { type: 'string', description: 'Russian, one short line to Ильгиз: why it is worth answering' },
            lang: { type: 'string', enum: ['ru', 'en'] },
            score: { type: 'integer', description: '1–100: how much a short reply really helps this person now and how likely they read it (fresh, a real question, few good answers yet)' },
            reply: { type: 'string', description: 'the reply, without any link' },
            link_line: { type: 'string', description: 'one sentence with the link, or empty' },
            ru_post: { type: 'string', description: 'only when the post is not in Russian: a plain Russian translation of what the person asks, up to 60 words; else empty' },
            ru_reply: { type: 'string', description: 'only when the reply is not in Russian: an exact plain Russian translation of the reply, so that Ильгиз sees what he posts; else empty' },
            link: { type: 'string', description: 'the allowed path used in link_line, e.g. /new, or empty' },
            hints: { type: 'array', items: { type: 'string' }, description: 'exactly 3 short questions in Russian to Ильгиз («ты»), up to 9 words each, that help him to say his OWN opinion about this post by voice: was it so with him, what helped him, what he wishes the person. Only questions, never a ready answer' },
          },
          required: ['id', 'why', 'lang', 'score', 'reply', 'link_line', 'hints'],
        },
      },
      skip: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, v: { type: 'string', enum: ['off', 'old', 'promo', 'dispute', 'answered'] } }, required: ['id', 'v'] } },
    },
    required: ['finds'],
  },
};

const code = () => Array.from({ length: 6 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
/** «living-muslim.app/new» in a line → with ?src=b<code> (so the room can count the people who came). */
export function withCode(line, c) {
  return String(line || '').replace(/(?:https?:\/\/)?(?:www\.)?living-muslim\.app(\/[a-z0-9/_-]*)?(\?[^\s)]*)?/gi, (_, p = '/', q = '') => `${SITE}${p === '/' ? '' : p}${q ? `${q}&` : '?'}src=b${c}`);
}

/** One round. force: «Искать сейчас». */
export async function bashirRun(secret, client, { force = false } = {}) {
  const data = await rpc('lm_bashir_data', { p_secret: secret });
  if (!data) return 'no secret';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  if (cfg.off && !force) return 'paused';
  const last = Date.parse(data.st?.last || 0) || 0;
  if (!force && Date.now() - last < 2 * 3600000) return 'later';
  const st0 = data.st || {};
  const round = (Number(st0.round) || 0) + 1;
  const now = new Date().toISOString();
  if (!process.env.TREG_TOKEN) { await rpc('lm_bashir_save', { p_secret: secret, p_items: [], p_seen: [], p_st: { last: now, error: 'notoken', round } }); return 'no treg token'; }
  spent = 0;
  const seen = new Set(data.seen || []);
  const errors = {};
  // A topic the owner keeps skipping (3 skips, no reply in 14 days) is not searched (08.12, «Доверие»): he sees why in the room.
  const tp = await rpc('lm_bashir_topics', { p_secret: secret }).catch(() => null);
  const stopped = tp ? Object.entries(tp).filter(([t, v]) => t in TOPICS && v.skip >= 3 && !v.done && !(cfg.keep || []).includes(t)).map(([t]) => t) : [];
  const cfgRun = stopped.length ? { ...cfg, topics: { ...(cfg.topics || {}), ...Object.fromEntries(stopped.map((t) => [t, false])) } } : cfg;
  const got = await Promise.all(plan(cfgRun, round).map((j) => j().catch((e) => { errors[String(e?.message || e).split(' ')[0]] = String(e?.message || e).slice(0, 120); return []; })));
  const fresh = [];
  for (const c of got.flat()) {
    if (!c.url || !c.body && !c.title) continue;
    c.k = keyOf(c.url);
    if (seen.has(c.k) || fresh.some((x) => x.k === c.k)) continue;
    if (c.age != null && c.age > 7 * DAY) { seen.add(c.k); continue; }
    fresh.push(c);
  }
  const list = fresh.slice(0, 70).map((c, i) => ({ ...c, id: i + 1 }));
  const week = (st0.week && Date.parse(st0.week.from) > Date.now() - 7 * DAY) ? st0.week : { from: now, usd: 0 };
  const st = { last: now, round, read: list.length, errors, error: null, stopped };
  if (!list.length) { st.week = { ...week, usd: +(week.usd + spent).toFixed(4) }; await rpc('lm_bashir_save', { p_secret: secret, p_items: [], p_seen: [], p_st: st }); return 'nothing new'; }
  if (!client) return 'no ai';
  // Шаг 6 (20.12.2026, макет team-links экран 5): at most DAY_CAP new replies a day and no more than DAY_CAP waiting at
  // once, the best first (score). Before: up to 10 a round, twice a day, and the owner opened none of the 17.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const madeToday = st0.day?.d === today ? Number(st0.day.n) || 0 : 0;
  const waitAll = Object.values(data.waiting || {}).reduce((s, v) => s + num(v), 0);
  const dayLeft = Math.max(0, Math.min(DAY_CAP - madeToday, DAY_CAP - waitAll));
  if (!dayLeft && !force) { st.week = { ...week, usd: +(week.usd + spent).toFixed(4) }; st.day = { d: today, n: madeToday }; await rpc('lm_bashir_save', { p_secret: secret, p_items: [], p_seen: [], p_st: st }); return `day cap (${madeToday} today, ${waitAll} waiting)`; }
  const max = Math.max(1, Math.min(Number(cfg.max) || DAY_CAP, force ? DAY_CAP : dayLeft));
  const perPlat = Math.max(1, Math.min(10, Number(cfg.per_plat) || 5));
  const waiting = data.waiting || {};
  const room = Object.fromEntries(PLAT_KEYS.map((p) => [p, Math.max(0, perPlat - num(waiting[p]))]));
  const ex = (data.examples || []).filter((e) => e.reply);
  const input = `Candidates (id. [place, how old] title — text). Pick at most ${max} that are worth a reply: a real person asking for help or advice now, where a short warm reply really helps. Skip: promotion and accounts that sell, news, people who already got good answers, disputes and politics, rulings people fight about, anything older than a week.
At most per place this round: ${PLAT_KEYS.map((p) => `${p} ${room[p]}`).join(', ')}.
Places' rules about links:\n${PLAT_KEYS.map((p) => `- ${PLATS[p].rules}`).join('\n')}
Allowed links (write them as ${SITE}<path>):\n${LINKS.map(([p, d]) => `- ${p} — ${d}`).join('\n')}
${ex.length ? `\nReplies Ильгиз posted lately (his voice):\n${ex.map((e) => `[${e.plat}] ${e.reply}`).join('\n---\n')}\n` : ''}
${list.map((c) => `${c.id}. [${c.plat} ${c.place}${c.age != null ? `, ${Math.max(1, Math.round(c.age / 3600000))} h` : ''}${c.stats?.comments != null ? `, ${c.stats.comments} replies` : ''}] ${clip(c.title, 160)}${c.title ? ' — ' : ''}${clip(c.body, 500)}`).join('\n')}`;
  let r;
  try {
    r = await askTool(client, { task: 'bashir.find', model: SONNET, max_tokens: 9000, system: VOICE(cfg), tools: [PICK_TOOL], messages: [{ role: 'user', content: input }] }, 'save_finds');
  } catch (e) {
    await rpc('lm_bashir_save', { p_secret: secret, p_items: [], p_seen: [], p_st: { ...st, error: String(e?.message || e).slice(0, 160) } }).catch(() => {});
    throw e;
  }
  logUsage('bashir', SONNET, r.usage);
  const out = r.content.find((x) => x.type === 'tool_use')?.input || {};
  const byId = new Map(list.map((c) => [c.id, c]));
  const verdict = new Map();
  for (const s of Array.isArray(out.skip) ? out.skip : []) if (byId.has(s.id)) verdict.set(s.id, s.v);
  const items = [];
  const left = { ...room };
  const quiet = rdPhase(cfg).on; // the first 21 days on Reddit: no links and no word about the app
  const finds = (Array.isArray(out.finds) ? out.finds : []).sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
  for (const f of finds) {
    const c = byId.get(f.id);
    if (!c || !f.reply || items.length >= max || !left[c.plat]) continue;
    left[c.plat] -= 1;
    verdict.set(c.id, 'pick');
    const cd = code();
    const linkOk = c.plat === 'x' || c.plat === 'web';
    items.push({
      plat: c.plat, topic: c.topic, url: c.url, k: c.k, place: clip(c.place, 160), author: clip(c.author, 80), title: clip(c.title, 300), body: clip(c.body, 1500),
      stats: { ...(c.stats || {}), rank: Math.max(1, Math.min(100, Math.round(Number(f.score) || 50))), ru_post: clip(f.ru_post, 900), ru_reply: clip(f.ru_reply, 1500), hints: (Array.isArray(f.hints) ? f.hints : []).map((h) => clip(h, 120)).filter(Boolean).slice(0, 3) }, posted: c.age != null ? new Date(Date.now() - c.age).toISOString() : '', lang: f.lang === 'en' ? 'en' : lang(f.reply),
      why: clip(f.why, 300), rules: PLATS[c.plat].rules.replace(/^[^:]+: /, ''), link_ok: linkOk, reply: clip(f.reply, 2000),
      link_line: c.plat === 'reddit' && quiet ? '' : clip(withCode(f.link_line, cd), 400), code: cd,
    });
  }
  // «Ссылка не чаще 1 из N»: the link sentence stays only on the best few (where the place allows links first).
  const every = [3, 4, 5].includes(Number(cfg.link_every)) ? Number(cfg.link_every) : 4;
  let links = Math.ceil(items.length / every);
  for (const x of [...items].sort((a, b) => Number(b.link_ok) - Number(a.link_ok))) {
    if (!x.link_line) continue;
    if (links > 0) links -= 1; else x.link_line = '';
  }
  const seenList = list.map((c) => ({ k: c.k, v: verdict.get(c.id) || 'off' }));
  st.week = { ...week, usd: +(week.usd + spent).toFixed(4) };
  st.day = { d: today, n: madeToday + items.length };
  // 7 days without a single «ответил» → once a week he asks whether to search less or elsewhere.
  const wk = await rpc('lm_bashir_week', { p_secret: secret }).catch(() => null);
  if (wk && !num(wk.done) && num(wk.skipped) + num(wk.drafts) >= 6 && !(st0.ask_at && Date.now() - Date.parse(st0.ask_at) < 7 * DAY)) {
    st.ask_at = now;
    await notify(secret, 'Башир', `За 7 дней ты не ответил ни на один из ${num(wk.skipped) + num(wk.drafts)} вопросов. Искать реже или в других местах? Настрой в моей комнате: часы и площадки.`, { url: '/app/?go=bashir', agent: 'bashir', kind: 'ask' }).catch(() => {});
  }
  // Where a subreddit forbids text by AI, he offers no text of his own (src/redditPlan.js noAi).
  const reds = items.filter((x) => x.plat === 'reddit').map((x) => x.place);
  if (reds.length) st.subs = await subsLearn(st0.subs, reds);
  const saved = await rpc('lm_bashir_save', { p_secret: secret, p_items: items, p_seen: seenList, p_st: st });
  const a = amsterdam();
  if (saved > 0 && cfg.push !== false && a.hh >= 8 && a.hh < 22) {
    const by = {};
    for (const x of items) by[PLATS[x.plat].n] = (by[PLATS[x.plat].n] || 0) + 1;
    await notify(secret, 'Башир', `${saved} ${saved === 1 ? 'вопрос ждёт' : 'вопроса ждут'} ответа: ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · ')}. На каждый около минуты.`, { url: '/app/?go=bashir', agent: 'bashir', kind: 'ask' }).catch(() => {});
  }
  return `read ${list.length}, saved ${saved}, $${spent.toFixed(3)}`;
}

/** Minute cron from api/push-tick.js: at the chosen hours (Amsterdam), once each. */
export async function bashirCron(secret, client) {
  const a = amsterdam();
  if (a.mm % 10 !== 4) return 'skip';
  const data = await rpc('lm_bashir_data', { p_secret: secret }).catch(() => null);
  const cfg = data?.cfg || {};
  if (!cfg.hired || cfg.off) return 'off';
  const at = Array.isArray(cfg.at) && cfg.at.length ? cfg.at.map(Number) : [9, 18];
  if (!at.includes(a.hh)) return 'skip';
  const run = await bashirRun(secret, client).catch((e) => `run error: ${String(e?.message || e).slice(0, 160)}`);
  // Once a day: who talks about us («Reddit» → «О нас», 30.12.2026).
  const about = await aboutRun(secret, client).catch((e) => `about error: ${String(e?.message || e).slice(0, 160)}`);
  const post = await postCron(secret, client).catch((e) => `post error: ${String(e?.message || e).slice(0, 160)}`);
  return `${run} · ${about} · ${post}`;
}

/** st.ru = { id: { post?, reply? } }: translations made later than the find; the newest 40 stay. */
export const ruPut = (was, id, v) => Object.fromEntries(Object.entries({ ...(was || {}), [id]: { ...(was?.[id] || {}), ...v } }).sort((a, b) => Number(b[0]) - Number(a[0])).slice(0, 40));

// ===== the owner: «Поправить», «Искать сейчас» (api/ask.js op 'bashir') =====
const FIX_TOOL = {
  name: 'save_reply',
  description: 'Save the changed reply.',
  input_schema: {
    type: 'object',
    properties: {
      reply: { type: 'string', description: 'the reply, without a link' },
      lang: { type: 'string', enum: ['ru', 'en'] },
      link_line: { type: 'string', description: 'the sentence with the link (keep the link as it is), or empty if he asked without a link' },
      remember: { type: 'string', description: 'Only if his words are a general rule for all future replies (e.g. «в X без смайликов»): that rule in Russian, short. Else empty.' },
      say: { type: 'string', description: 'One short line to him in Russian: what you changed' },
      ru: { type: 'string', description: 'When the reply is not in Russian: its exact plain Russian translation. Else empty.' },
    },
    required: ['reply', 'lang', 'link_line', 'remember', 'say'],
  },
};

export async function bashirFix(token, client, id, ask, secret) {
  const st = await rpc('lm_bashir_state', { p_days: 7 }, token);
  if (!st) return { error: 'owner' };
  const d = (st.items || []).find((x) => x.id === Number(id));
  if (!d || d.status !== 'draft') return { error: 'none' };
  if (mineOf(st.st, d) || noAi(d.place, st.st?.subs)) return { error: 'own' }; // his own words, or a place without AI text: never rewritten
  const r = await askTool(client, {
    task: 'bashir.fix', model: SONNET, max_tokens: 1500, system: VOICE(st.cfg || {}), tools: [FIX_TOOL],
    messages: [{ role: 'user', content: `Ильгиз asks to change the reply: «${String(ask).slice(0, 600)}».
Keep what he did not ask to change. If he asks for another language, write in it.
The post (${d.plat}, ${d.place}): ${clip(d.title, 200)} ${clip(d.body, 700)}
Reply now: ${d.reply}
Link sentence now: ${d.link_line || '(none)'}` }],
  }, 'save_reply');
  logUsage('bashir-fix', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u?.reply) return { error: 'model' };
  const line = u.link_line ? (/src=b/.test(u.link_line) ? u.link_line : withCode(u.link_line, d.code || code())) : '';
  const item = await rpc('lm_bashir_edit', { p_id: d.id, p_patch: { reply: clip(u.reply, 2000), lang: u.lang === 'en' ? 'en' : 'ru', link_line: clip(line, 400) } }, token);
  // The translation next to the reply must be of the new text (st.ru, by the id of the find).
  if (secret) await rpc('lm_bashir_save', { p_secret: secret, p_items: [], p_seen: [], p_st: { ru: ruPut(st.st?.ru, d.id, { reply: u.lang === 'en' ? clip(u.ru, 1500) : '' }) } }).catch(() => {});
  let remembered = '';
  const rule = clip(u.remember, 160);
  if (rule) {
    const voice = Array.isArray(st.cfg?.voice) ? st.cfg.voice : [];
    if (!voice.includes(rule)) { await rpc('lm_bashir_cfg_set', { p_cfg: { voice: [...voice, rule].slice(-20) } }, token); remembered = rule; }
  }
  return { item, say: clip(u.say, 200) || 'Готово.', remembered };
}

/** api/ask.js op 'bashir'. */
export async function bashirOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    if (b.act === 'fix') {
      const r = await bashirFix(token, client, b.id, String(b.ask || '').slice(0, 600), secret);
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'voice') {
      if (!secret) return res.status(400).json({ error: 'nosecret' });
      const r = await bashirVoice(token, client, secret, b);
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'run') {
      if (!secret) return res.status(400).json({ error: 'nosecret' });
      return res.status(200).json({ r: await bashirRun(secret, client, { force: true }) });
    }
    if (['about', 'story', 'ru', 'post'].includes(b.act)) {
      if (!secret) return res.status(400).json({ error: 'nosecret' });
      if (b.act === 'about') return res.status(200).json({ r: await aboutRun(secret, client, { force: true }) });
      const r = b.act === 'post' ? await postAct(secret, client, b) : b.act === 'ru' ? await bashirRu(token, client, secret, b.id) : await bashirStory(token, client, secret, String(b.ask || '').slice(0, 600));
      return res.status(r.error ? 400 : 200).json(r);
    }
  } catch (e) {
    console.error('bashir', e?.status, e?.message);
    return res.status(502).json({ error: String(e?.message) === 'notoken' ? 'notoken' : 'model', detail: String(e?.message || e).slice(0, 200) });
  }
  return res.status(400).json({ error: 'act' });
}
