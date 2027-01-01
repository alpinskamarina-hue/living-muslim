// «Марьям Катиба» (05.12.2026): the owner's Марьям who leads the main circle (Общий круг Living Muslim).
// - Every morning at 07:30 Amsterdam (api/push-tick.js) she writes 2–3 draft posts in Russian and English from
//   yesterday's changes on the site (commits on main), the service of the day and the life of the project, saves them
//   (supabase/katiba.sql) and tells the owner by a push to his phones of Хаким.
// - The owner publishes, changes («Поправить», api/ask.js op 'katiba') or drops them in «Для владельца» → Катиба.
// - His Марьям can ask her for a post or for how the posts did (tools katiba_post, katiba_stats in api/ask.js).
// - At 12:00, only if he switched on «Если не ответил до 12:00 → сама», the open drafts go out by themselves.
// Not a Vercel function (the file name starts with «_»): api/ stays at 12 functions.
import { SONNET, logUsage } from './_route.js';
import { APP_GUIDE } from './_appguide.js';
import { SERVICES, commitsSince, notify } from './_hakim.js';
import { askTool } from './_tool.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function amsterdam(at = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute, dow: p.weekday };
}
/** «2026-12-06» + «13:30» in Amsterdam → an ISO time. */
export function atAmsterdam(day, hm) {
  const [h, m] = String(hm || '09:00').split(':').map(Number);
  const guess = new Date(`${day}T${String(h).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00Z`);
  const a = amsterdam(guess);
  const off = (a.hh * 60 + a.mm) - (h * 60 + (m || 0));
  const fix = off > 720 ? off - 1440 : off < -720 ? off + 1440 : off;
  return new Date(guess.getTime() - fix * 60000).toISOString();
}

/** The settings with their defaults. */
export function katibaCfg(c = {}) {
  const x = c || {};
  return {
    n: [1, 2, 3].includes(Number(x.n)) ? Number(x.n) : 3,
    times: Array.isArray(x.times) && x.times.length === 3 ? x.times.map(String) : ['09:00', '13:30', '19:30'],
    en: x.en !== false,
    push: x.push !== false,
    auto: x.auto === true,
    off: x.off === true,                         // morning drafts switched off
    topics: { new: true, svc: true, life: true, ayah: false, day: true, ...(x.topics || {}) },
  };
}

// Pages people can open from a post's button.
const LINKS = [
  ...SERVICES.filter((s) => s.path && !['landing', 'app', 'investors', 'guide'].includes(s.k)).map((s) => `${s.path} — ${s.name}`),
  '/app/ — приложение (Сегодня)', '/app/?learn=ar — Арабский в приложении', '/app/?learn=en — Английский в приложении',
  '/app/?umrah=open — Умра: «Ищут людей»', '/app/?ask — открыть помощника', '/app/?common=1 — главный круг',
];
const linkOk = (u) => typeof u === 'string' && /^\/[a-z0-9/_?=&.-]*$/i.test(u) && u.length < 120;

const DRAFTS_TOOL = {
  name: 'save_drafts',
  description: 'Save the draft posts for the main circle.',
  input_schema: {
    type: 'object',
    properties: {
      drafts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['new', 'svc', 'life', 'ayah', 'day', 'own'], description: 'new = what changed on the site; svc = service of the day; life = life of the project; ayah = ayah or hadith of the day; day = special day (Jumu\'ah, Ramadan, Eid); own = the owner asked for it' },
            slot: { type: 'integer', description: 'Index of the time slot, 0, 1 or 2' },
            topic: { type: 'string', description: 'Short key of what it is about: a service key like halal, a feature, or «life»' },
            title: { type: 'string', description: 'Russian title, up to 60 characters, may end with one emoji' },
            text: { type: 'string', description: 'Russian text, 1–3 short sentences, up to 280 characters' },
            title_en: { type: 'string' },
            text_en: { type: 'string' },
            button: { type: 'object', properties: { label: { type: 'string', description: 'Russian, 2–3 words, like «Открыть Языки»' }, label_en: { type: 'string' }, url: { type: 'string', description: 'One of the allowed links' } }, required: ['label', 'label_en', 'url'] },
            card: { type: 'object', description: 'A picture block drawn in the app', properties: { t: { type: 'string', description: 'Big word, 1–2 words (Russian)' }, s: { type: 'string', description: 'Small line under it (Russian), up to 40 characters' }, t_en: { type: 'string' }, s_en: { type: 'string' }, ic: { type: 'string', description: 'One emoji' }, tone: { type: 'string', enum: ['green', 'blue', 'gold', 'night', 'rose'] } }, required: ['t', 's', 't_en', 's_en', 'ic', 'tone'] },
            push: { type: 'boolean', description: 'true for the one main post of the day' },
          },
          required: ['kind', 'slot', 'topic', 'title', 'text', 'title_en', 'text_en', 'card', 'push'],
        },
      },
    },
    required: ['drafts'],
  },
};

const VOICE = `You are «Марьям Катиба» (Maryam Katiba), the writer of Living Muslim: an app and website for Muslims (living-muslim.app) for Russian- and English-speaking Muslims around the world. You write short posts for the main circle «Общий круг Living Muslim», which every user of the app sees. The owner, Ильгиз, approves each post. Your signature in the app is «Марьям Катиба · команда Living Muslim».
Style: warm, simple, like a sister in faith who works in the team; «ты» in Russian; no pressure, no hype, no capital letters for emphasis, at most one emoji in a title and one in a text. Islamic phrases only where natural (ИншаАллах, МашаАллах). Each post: a title and 1–3 short sentences for a phone screen, ending with what to do (the button).
Never write: prices, tariffs, payments or «Pro» (everything is free now); errors, breakages, bugs, technical words (commit, deploy, SQL, PR, server, API); names, e-mails or data of people; fatwas or rulings; exact numbers of people unless given in «life» (then round them: «больше 300», «из 9 стран»); promises of dates. Do not invent features: describe only what is in the app guide, the changes or the owner's request. Quote the Quran and hadith only from well-known sahih sources with the reference, and only in «ayah» posts.
English: a natural English version of the same post (not word for word), for English-speaking Muslims.`;

/** Write drafts with the model. ctx: from katiba.sql; commits: yesterday's changes; ask: the owner's own request. */
export async function katibaWrite(client, { day, cfg, ctx, commits, ask, slot, count }) {
  const c = katibaCfg(cfg);
  const a = amsterdam(new Date(`${day}T12:00:00Z`));
  const n = count || c.n;
  const on = Object.entries(c.topics).filter(([, v]) => v).map(([k]) => k);
  const recent = (ctx?.recent || []).map((r) => `${r.day} ${r.kind} ${r.status} ${r.topic}: ${r.title}`).join('\n');
  const team = (ctx?.team_posts || []).map((p) => `${String(p.at).slice(0, 10)}: ${p.title}`).join('\n');
  const prompt = ask
    ? `The owner asks for one post: «${String(ask).slice(0, 600)}».
Write exactly 1 draft (kind «own» unless it clearly is one of the others), slot ${Number.isInteger(slot) ? slot : 2}. push false unless he asks for a push.`
    : `Write ${n} draft posts for ${day} (${a.dow}). Time slots (Amsterdam): ${c.times.slice(0, n).map((t, i) => `${i}: ${t}`).join(', ')}. One post per slot, different kinds, the most useful first.
Kinds switched on: ${on.join(', ')}.
- «new» only if the changes below have something people will notice (a new service, a new button, something easier); explain the benefit, not the work. Several small changes can be one post. If nothing fits, skip «new».
- «svc»: one service of the day from the app guide that people may not know, NOT one written about in the last 14 days (see recent). Say in one line what problem it solves.
- «life»: the life of the project from «life» numbers (round them), a welcome to newcomers, an invitation to write in the chat «Вместе» or to invite a friend. At most 2 times a week (see recent).
- «ayah» (only if on): an ayah or a well-known sahih hadith with the reference, and one line how to live it today.
- «day»: only on Thursday evening/Friday (Jumu'ah: Аль-Кахф, салават), in Ramadan, on Eid or the 10 days of Dhul-Hijja; otherwise skip.
Exactly one draft has push true (the main one). If there is honestly little to say today, write fewer drafts.`;
  const input = `${prompt}

Allowed button links (url must be one of these paths):
${LINKS.join('\n')}

Changes on the site in the last day (commit titles, technical; translate into what people get):
${(commits || []).map((x) => `- ${x.msg}`).join('\n') || '(none)'}

Life of the project (last 7 days): ${JSON.stringify(ctx?.life || {})}

Posts written lately (do not repeat):
${recent || '(none)'}
${team ? `Posts in the circle lately:\n${team}` : ''}
${(ctx?.tasks || []).length ? `Tasks from the team for you (write a post for each that fits today, kind «own»; they are the most useful first):\n${ctx.tasks.map((x) => `- ${x.t}`).join('\n')}` : ''}

<app_guide>
${APP_GUIDE}
</app_guide>`;
  const r = await askTool(client, {
    task: 'katiba.post', model: SONNET, max_tokens: 3000, system: VOICE,
    tools: [DRAFTS_TOOL],
    messages: [{ role: 'user', content: input }],
  }, 'save_drafts');
  logUsage(ask ? 'katiba-ask' : 'katiba-morning', SONNET, r.usage);
  const use = r.content.find((x) => x.type === 'tool_use');
  const list = Array.isArray(use?.input?.drafts) ? use.input.drafts : [];
  return list.slice(0, ask ? 1 : n).map((d, i) => shape(d, day, c, ask ? (Number.isInteger(slot) ? slot : null) : i));
}

const clip = (s, n) => String(s || '').trim().slice(0, n);
/** A model draft → a row for katiba_drafts. */
function shape(d, day, c, fallbackSlot) {
  const s = Math.max(0, Math.min(2, Number.isInteger(d.slot) ? d.slot : fallbackSlot ?? 0));
  const body = `${clip(d.title, 80)}\n${clip(d.text, 400)}`.trim();
  const en = c.en ? `${clip(d.title_en, 80)}\n${clip(d.text_en, 400)}`.trim() : '';
  const b = d.button && linkOk(d.button.url) ? { l: clip(d.button.label, 30), l_en: clip(d.button.label_en, 30), u: d.button.url } : null;
  const k = d.card || {};
  const card = k.t ? { t: clip(k.t, 24), s: clip(k.s, 48), t_en: clip(k.t_en, 24), s_en: clip(k.s_en, 48), ic: clip(k.ic, 8), tone: ['green', 'blue', 'gold', 'night', 'rose'].includes(k.tone) ? k.tone : 'green' } : null;
  return {
    kind: ['new', 'svc', 'life', 'ayah', 'day', 'own'].includes(d.kind) ? d.kind : 'new', topic: clip(d.topic, 60),
    body, en, link: b, card, push: Boolean(d.push) && c.push, at: atAmsterdam(day, c.times[fallbackSlot === null ? 2 : s] || c.times[0]),
  };
}

/** Morning drafts for today, once (07:30–11:00 Amsterdam). force: the owner pressed «Собрать черновики». */
export async function katibaMorning(secret, client) {
  const a = amsterdam();
  const data = await rpc('lm_katiba_data', { p_secret: secret, p_day: a.day });
  if (!data) return 'no secret';
  if (data.have > 0) return 'have';
  const c = katibaCfg(data.cfg);
  if (c.off) return 'off';
  const commits = await commitsSince(new Date(Date.now() - 26 * 3600 * 1000).toISOString()).catch(() => []);
  // «Связи» (08.12): the open tasks the team gave her (Хабар: an important Ramadan/Umrah news, Мухтасиб: a rules reminder).
  const tv = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  const tasks = (tv?.tasks?.list || []).filter((x) => x.to === 'katiba' && (x.st === 'ok' || x.st === 'took')).slice(0, 3).map((x) => ({ t: String(x.t).slice(0, 400) }));
  const list = await katibaWrite(client, { day: a.day, cfg: data.cfg, ctx: { ...data, tasks }, commits });
  if (!list.length) return 'nothing';
  const n = await rpc('lm_katiba_save', { p_secret: secret, p_day: a.day, p_list: list });
  if (n > 0) await notify(secret, 'Марьям Катиба', `Черновики на сегодня: ${n}. Посмотри и нажми «Опубликовать».`, { url: '/app/?go=katiba', agent: 'katiba', kind: 'ask' }).catch(() => {});
  return `saved ${n}`;
}

/** Minute cron from api/push-tick.js. */
export async function katibaCron(secret, client) {
  if (!client) return 'no ai';
  const a = amsterdam();
  const out = [];
  if (((a.hh === 7 && a.mm >= 30) || (a.hh >= 8 && a.hh < 11)) && a.mm % 15 === 2) {
    out.push(await katibaMorning(secret, client).catch((e) => `morning error: ${String(e?.message || e).slice(0, 120)}`));
  }
  if (a.hh === 12 && a.mm < 3) out.push(`auto ${await rpc('lm_katiba_auto', { p_secret: secret, p_day: a.day }).catch(() => 'error')}`);
  return out.join('; ') || 'skip';
}

// ===== the owner: «Поправить», «Написать пост», «Собрать черновики» (api/ask.js op 'katiba') and his Марьям =====

const REWRITE_TOOL = {
  name: 'save_post',
  description: 'Save the changed post.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string' }, text: { type: 'string' }, title_en: { type: 'string' }, text_en: { type: 'string' },
      button: { type: 'object', properties: { label: { type: 'string' }, label_en: { type: 'string' }, url: { type: 'string' } } },
      card: { type: 'object', properties: { t: { type: 'string' }, s: { type: 'string' }, t_en: { type: 'string' }, s_en: { type: 'string' }, ic: { type: 'string' }, tone: { type: 'string', enum: ['green', 'blue', 'gold', 'night', 'rose'] } } },
      reply: { type: 'string', description: 'One short line to the owner in Russian about what you changed' },
    },
    required: ['title', 'text', 'title_en', 'text_en', 'reply'],
  },
};

const split = (s) => { const t = String(s || ''); const i = t.indexOf('\n'); return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)]; };

/** Rewrite one draft as the owner asks. Returns the saved draft and a line for him. */
export async function katibaRewrite(token, client, id, ask) {
  const list = await rpc('lm_katiba_list', { p_days: 30 }, token);
  if (!list) return { error: 'owner' };
  const d = (list.drafts || []).find((x) => x.id === Number(id));
  if (!d || d.status === 'published') return { error: 'none' };
  const [t, x] = split(d.body); const [te, xe] = split(d.en);
  const r = await askTool(client, {
    task: 'katiba.post', model: SONNET, max_tokens: 1500, system: VOICE,
    tools: [REWRITE_TOOL],
    messages: [{ role: 'user', content: `The owner asks to change this post: «${String(ask).slice(0, 600)}».
Keep what he did not ask to change. Change both languages the same way. Allowed button links:\n${LINKS.join('\n')}

Post now:
${JSON.stringify({ title: t, text: x, title_en: te, text_en: xe, button: d.link ? { label: d.link.l, label_en: d.link.l_en, url: d.link.u } : null, card: d.card })}` }],
  }, 'save_post');
  logUsage('katiba-rewrite', SONNET, r.usage);
  const u = r.content.find((c) => c.type === 'tool_use')?.input;
  if (!u) return { error: 'model' };
  const patch = {
    body: `${clip(u.title, 80)}\n${clip(u.text, 400)}`.trim(),
    en: d.en || u.title_en ? `${clip(u.title_en, 80)}\n${clip(u.text_en, 400)}`.trim() : '',
  };
  if (u.button && linkOk(u.button.url)) patch.link = { l: clip(u.button.label, 30), l_en: clip(u.button.label_en, 30), u: u.button.url };
  if (u.card?.t) patch.card = { ...(d.card || {}), ...Object.fromEntries(Object.entries(u.card).map(([k, v]) => [k, clip(v, 48)])) };
  const saved = await rpc('lm_katiba_edit', { p_id: d.id, p_patch: patch }, token);
  return { draft: saved, reply: clip(u.reply, 200) || 'Готово.' };
}

const WHEN = { morning: 0, day: 1, evening: 2 };
/** A new draft about what the owner asks (from «Написать пост» or his Марьям). when: morning | day | evening | now | HH:MM. */
export async function katibaAsk(token, client, ask, when, src) {
  const list = await rpc('lm_katiba_list', { p_days: 21 }, token);
  if (!list) return { error: 'owner' };
  const a = amsterdam();
  const c = katibaCfg(list.cfg);
  const w = String(when || '');
  let day = a.day; let slot = WHEN[w] ?? 2;
  const commits = await commitsSince(new Date(Date.now() - 3 * 86400000).toISOString()).catch(() => []);
  const [d] = await katibaWrite(client, { day, cfg: list.cfg, ctx: list.ctx, commits, ask, slot });
  if (!d) return { error: 'model' };
  let at = /^\d{1,2}:\d{2}$/.test(w) ? atAmsterdam(day, w) : w === 'now' ? new Date(Date.now() + 60000).toISOString() : atAmsterdam(day, c.times[slot]);
  if (Date.parse(at) < Date.now()) {
    if (w === 'evening' || w === 'day' || w === 'morning' || /^\d/.test(w)) { const t = new Date(Date.parse(at) + 86400000); at = t.toISOString(); day = amsterdam(t).day; }
    else at = new Date(Date.now() + 60000).toISOString();
  }
  // «Пост по новости на заказ» (14.12.2026): the draft says where it came from (Хабар's news, a task of the team).
  const topic = src === 'khabar' ? 'по новости Хабара' : src === 'task' ? 'по задаче команды' : d.topic;
  const id = await rpc('lm_katiba_add', { p_d: { ...d, at, kind: d.kind, topic } }, token);
  if (!id) return { error: 'save' };
  return { id, at, title: split(d.body)[0], body: d.body };
}

/** How the posts did: for «Как зашли вчерашние посты?» and the stats in «Для владельца». */
export async function katibaStats(token) {
  const list = await rpc('lm_katiba_list', { p_days: 3 }, token);
  if (!list) return null;
  const hm = (iso) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  return {
    posts_30d: (list.posts || []).slice(0, 15).map((p) => ({ when: hm(p.at), title: p.title, saw: p.views, pressed_button: p.opens, reactions: p.rx, by: p.byk === 'katiba' ? 'Катиба' : 'команда' })),
    waiting: (list.drafts || []).filter((d) => d.status === 'draft' && Date.parse(d.at) > Date.now() - 6 * 3600000).map((d) => ({ id: d.id, when: hm(d.at), title: split(d.body)[0] })),
  };
}

/** api/ask.js op 'katiba': the owner's buttons in «Для владельца» → Катиба. */
export async function katibaOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    if (b.act === 'rewrite') {
      const r = await katibaRewrite(token, client, b.id, String(b.ask || '').slice(0, 600));
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'new') {
      const r = await katibaAsk(token, client, String(b.ask || '').slice(0, 900), b.when, ['khabar', 'task'].includes(b.src) ? b.src : '');
      return res.status(r.error ? 400 : 200).json(r);
    }
    if (b.act === 'morning') {
      if (!secret) return res.status(400).json({ error: 'nosecret' });
      return res.status(200).json({ r: await katibaMorning(secret, client) });
    }
    // «Работа по миру»: «Собрать сейчас» or «Заменить»
    if (b.act === 'jobs') return res.status(200).json(await (await import('./_jobsCircle.js')).jobsCircleOwner(token, b.again));
  } catch (e) {
    console.error('katiba', e?.status, e?.message);
    return res.status(502).json({ error: 'model' });
  }
  return res.status(400).json({ error: 'act' });
}
