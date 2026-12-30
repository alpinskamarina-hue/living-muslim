// «Обучение» помощников Штаба (07.12.2026, макет /mnt/project-files/learn/mockup.png утверждён Ильгизом; supabase/learn.sql).
// Ильгиз: «давай сделай такую папку обучения, и тогда будем их обучать».
//
// 1. learnOwner (api/ask.js op 'learn', only the owner): a new material (a file's text read on his phone, a link this
//    server reads, his text, a good or a bad example) is cut into pieces and saved; then Claude reads it as that
//    assistant, writes «что я понял» (3–6 lines) and proposes 3–5 rules. Only rules he accepts work.
// 2. learnFor (api/_aicost.js, before every model call of an assistant): its working rules, the shared folder
//    «Знания Living Muslim» (agent 'all'), its latest examples and notes, and the 4 pieces of its materials that fit
//    the task best go at the end of the system prompt. The assistant names the source where it used one
//    («📘 SEO Starter Guide, стр. 14»), never in public texts.
// Nothing here gives an assistant new access: money, the base and deployments stay as they are.
import { costOf } from './_aicost.js';
import { canLine } from './_rashid_tasks.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SONNET = 'claude-sonnet-5-5';

export const LEARN_AGENTS = ['khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'muallim', 'mentor', 'all'];
/** Which sources of the model (aiClient(src), api/_aicost.js) belong to which assistant. */
const SRC = { hakim: 'hakim', blog: 'hakim', katiba: 'katiba', amin: 'amin', khabar: 'khabar', bashir: 'bashir', rashid: 'rashid', muhtasib: 'muhtasib', hq: 'khadija', khadija: 'khadija', khazin: 'khazin', kutubi: 'kutubi', muallim: 'muallim' };
export const learnAgentOf = (src) => SRC[src] || null;

const WHO = {
  khadija: 'Хадиджа, the owner\'s personal assistant and the secretary of the team: digests twice a day, urgent things at once',
  hakim: 'Хаким, the technical director: watches services, errors, deployments, the base, the blog going out',
  katiba: 'Марьям Катиба, the voice of the main circle «Общий круг Living Muslim»: writes posts and checks blog articles',
  amin: 'Амин, the company mail admin@ and hello@: sorts letters, drafts replies',
  khazin: 'Хазин, the treasurer: payments in (crypto, later Stripe), spending on services, export for the accountant',
  khabar: 'Хабар, the news editor of Living Muslim News: picks news of the Ummah from feeds and writes them up',
  bashir: 'Башир, the marketer: finds questions in social networks and blogs and drafts replies in the owner\'s voice',
  rashid: 'Рашид, SEO and GEO: how people find Living Muslim in Google and in AI search; checks articles before they go out',
  muhtasib: 'Мухтасиб, the moderator: complaints, nikah profiles, guides and teachers, halal signs, new posts',
  mentor: 'Наставник, the personal helper of the people who use the app: leads a person\'s plan in up to four services (umrah, the Quran, languages, books, workouts, food and others), talks to them every day; its rules must be about how to talk with people and lead them, never about the team',
  muallim: 'Муаллим, the teacher: writes our own short video courses from books and expert videos, retells in his own words and names the sources',
  kutubi: 'Кутуби, the librarian: finds books in open libraries and in the owner\'s Telegram, checks the rights, puts them on the shelf «Книги»',
  all: 'the whole team of assistants of «Штаб» (this is the shared folder «Знания Living Muslim» every assistant reads)',
};

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const errOf = (e) => String(e?.message || e).slice(0, 200);

async function rpc(fn, args, token, ms = 20000) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ---------- the text of a material ----------

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
/** The readable text of an HTML page: no scripts, menus or footers; paragraphs and headings on their own lines. */
export function htmlText(html) {
  let h = String(html || '');
  const title = clip((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '', 200);
  const main = h.match(/<(main|article)[\s>][\s\S]*<\/\1>/i);
  if (main && main[0].length > 2000) h = main[0];
  h = h.replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|template)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(h[1-6])[^>]*>/gi, '\n\n## ')
    .replace(/<(li)[^>]*>/gi, '\n- ')
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/section|\/article|p|div|tr|section)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : ' '; }
      return ENT[e.toLowerCase()] ?? m;
    });
  const text = h.split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter((l, i, a) => l || (a[i - 1] ?? '') !== '').join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title: title.replace(/&amp;/g, '&'), text };
}

/** Reads a link (an ordinary web page). A PDF behind a link is not read here: the owner downloads it and adds it as a file. */
export async function readLink(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { throw new Error('link'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('link');
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(u.hostname) || u.hostname.endsWith('.internal')) throw new Error('link');
  const r = await fetch(u.href, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LivingMuslimTeam/1.0; +https://living-muslim.app)', Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5', 'Accept-Language': 'ru,en;q=0.8' } });
  if (!r.ok) throw new Error(`http ${r.status}`);
  const type = r.headers.get('content-type') || '';
  if (/pdf/i.test(type)) throw new Error('pdf');
  if (!/text|html|xml|json/i.test(type)) throw new Error('type');
  const raw = (await r.text()).slice(0, 3_000_000);
  if (/html|xml/i.test(type)) return { ...htmlText(raw), url: r.url || u.href };
  return { title: '', text: raw, url: r.url || u.href };
}

/** Pieces of about 1400 characters on paragraph borders; «[стр. N]» marks (from the phone's PDF reader) give the page. */
export function chunk(text, size = 1400) {
  const out = [];
  let page = null, buf = '', bufPage = null;
  const push = () => { const b = buf.trim(); if (b) out.push({ n: out.length, page: bufPage, body: b }); buf = ''; bufPage = null; };
  for (const part of String(text || '').split(/(\[стр\. \d+\])/)) {
    const m = part.match(/^\[стр\. (\d+)\]$/);
    if (m) { page = Number(m[1]); continue; }
    for (const para of part.split(/\n\s*\n|\n(?=[-•#])/)) {
      const p = para.replace(/[ \t]+/g, ' ').trim();
      if (!p) continue;
      if (buf && buf.length + p.length > size) push();
      if (!buf) bufPage = page;
      if (p.length > size * 1.6) {
        // a very long paragraph: cut on sentences
        for (const s of p.match(new RegExp(`[\\s\\S]{1,${size}}(?:[.!?…](?=\\s)|$|\\s)`, 'g')) || [p]) { if (buf && buf.length + s.length > size) push(); if (!buf) bufPage = page; buf += (buf ? ' ' : '') + s.trim(); }
      } else buf += (buf ? '\n\n' : '') + p;
    }
  }
  push();
  return out;
}

/** What Claude reads: the whole text up to max characters, else evenly spread pieces (it is told it sees a part). */
export function forReading(chunks, max = 300000) {
  const all = chunks.reduce((s, c) => s + c.body.length, 0);
  const tag = (c) => (c.page ? `[стр. ${c.page}] ` : '');
  if (all <= max) return { text: chunks.map((c) => tag(c) + c.body).join('\n\n'), part: false };
  const step = all / max;
  const pick = [];
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) { if (i >= acc) { pick.push(chunks[i]); acc += step; } }
  return { text: pick.map((c) => tag(c) + c.body).join('\n\n…\n\n'), part: true };
}

// ---------- reading ----------

const SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    title: { type: 'string', description: 'A short title of the material in its own language, up to 80 characters.' },
    understood: { type: 'array', items: { type: 'string' }, description: '3 to 6 short lines in Russian: what you understood that matters for your work.' },
    rules: {
      type: 'array', description: '3 to 5 rules in Russian (1 or 2 for a short example).',
      items: { type: 'object', additionalProperties: false, properties: {
        t: { type: 'string', description: 'The rule: one short concrete sentence in Russian you can check your work by, up to 140 characters.' },
        kind: { type: 'string', enum: ['do', 'never'], description: 'never = a ban («никогда …»), do = what to do.' },
        page: { type: 'integer', description: 'The page it comes from, 0 if none.' },
      }, required: ['t', 'kind', 'page'] },
    },
    doubt: { type: 'string', description: 'Empty, or one sentence in Russian: what in it does not fit Living Muslim, is doubtful or contradicts the owner\'s rules.' },
  },
  required: ['title', 'understood', 'rules', 'doubt'],
};

const KIND_RU = { file: 'a file (book, guide, instruction)', link: 'a web page', text: 'the owner\'s own note', good: 'a GOOD example: this is how it should be done', bad: 'a BAD example: this is how it must NOT be done' };

/** Claude reads a material as its assistant and proposes rules. Returns the saved result. */
async function readDoc(client, token, id, d) {
  const model = SONNET; // 08.12: Рашид reads materials on Sonnet too (Opus only for his weekly reports)
  const { text, part } = d.chunks?.length ? forReading(d.chunks) : { text: d.body, part: false };
  const known = await rpc('lm_admin_learn_state', {}, token).catch(() => null);
  const rulesNow = (known?.rules || []).filter((r) => r.status === 'on' && (r.agent === d.agent || r.agent === 'all')).map((r) => `- ${r.t}`).slice(0, 40).join('\n');
  const system = `You are ${WHO[d.agent] || 'an assistant of the owner'} in «Штаб» of Living Muslim, an app and website that helps Muslims (Russian- and English-speaking, worldwide) build habits around the five daily prayers: prayer times, habits, Quran, dhikr, circles of friends, umrah, nikah, news, a blog. The owner is Ильгиз.
Ильгиз gives you a material to learn from. Read it as a professional in your own role: take only what makes your work for Living Muslim better, concrete and checkable. Ignore what does not concern your role. Islamic values and the calm, respectful tone of Living Muslim come first; if the material suggests something against them (clickbait, pressure, deception, haram), say so in «doubt» and do not make a rule of it.
Rules: short, concrete, each one something you can check your own work by, and only about work you already do: never a rule that needs a new ability (that goes in «doubt» as «нужно встроить»).
${canLine(d.agent === 'all' ? '' : d.agent)} Do not repeat a rule that already works. For a bad example make «never» rules from the owner's explanation; for a good example say what exactly makes it good.
${rulesNow ? `Rules that already work:\n${rulesNow}` : ''}`;
  const user = `<material kind="${KIND_RU[d.kind] || d.kind}" title="${clip(d.title, 200)}"${d.src ? ` source="${clip(d.src, 300)}"` : ''}${d.pages ? ` pages="${d.pages}"` : ''}>
${part ? '(A long material: you see evenly spread parts of it, «…» marks a gap.)\n' : ''}${text}
</material>${d.why ? `\n\nИльгиз: ${clip(d.why, 1000)}` : ''}

Write what you understood and propose the rules.`;
  const r = await client.messages.create({ task: 'learn.read', model, max_tokens: 4000, system, messages: [{ role: 'user', content: user }], output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } } });
  const cost = costOf(model, r.usage);
  const raw = (r.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
  let j;
  try { j = JSON.parse(raw); } catch { throw new Error('bad json'); }
  const rules = (Array.isArray(j.rules) ? j.rules : []).slice(0, 5).map((x) => ({ t: clip(x.t, 300), kind: x.kind === 'never' ? 'never' : 'do', page: x.page > 0 ? Math.round(x.page) : '' })).filter((x) => x.t);
  const summary = (Array.isArray(j.understood) ? j.understood : []).slice(0, 6).map((x) => clip(x, 300)).filter(Boolean);
  await rpc('lm_admin_learn_read', { p_doc: id, p_status: 'ready', p_title: clip(j.title, 120), p_summary: summary, p_rules: rules, p_note: clip(j.doubt, 400), p_cost: Number(cost.toFixed(4)) }, token);
  return { id, title: clip(j.title, 120), summary, rules, doubt: clip(j.doubt, 400), cost: Number(cost.toFixed(4)), part };
}

const NO_LINK = { link: 'Это не похоже на ссылку на страницу.', pdf: 'По ссылке PDF: скачай его и добавь как файл, так я прочитаю и страницы.', type: 'По ссылке не текст и не страница.' };

/** api/ask.js op 'learn': add a material and read it, or read one again. Only the owner. */
export async function learnOwner(res, b, token, client) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  if (!client) return res.status(503).json({ error: 'ai' });
  let id = null;
  try {
    if (b.act === 'add') {
      const agent = LEARN_AGENTS.includes(b.agent) ? b.agent : null;
      const kind = ['file', 'link', 'text', 'good', 'bad'].includes(b.kind) ? b.kind : null;
      if (!agent || !kind) return res.status(400).json({ error: 'args' });
      let title = clip(b.title, 200), src = clip(b.src, 600), text = String(b.text || '').slice(0, 1_600_000);
      const why = String(b.why || '').slice(0, 1000).trim();
      if (kind === 'link') {
        try {
          const p = await readLink(src);
          text = p.text; title = title || p.title || new URL(p.url).hostname; src = p.url;
        } catch (e) {
          const k = errOf(e);
          return res.status(200).json({ error: 'read', say: NO_LINK[k] || `Не получилось открыть страницу (${k}). Скопируй текст и добавь его как «Текст».` });
        }
      }
      text = text.replace(/\r/g, '').trim();
      if (text.length < 20) return res.status(200).json({ error: 'empty', say: kind === 'link' ? 'На странице почти нет текста (может, она грузится скриптом). Скопируй текст и добавь как «Текст».' : 'Тут почти нет текста.' });
      const chunks = chunk(text);
      const short = text.length <= 8000 ? text : '';
      const pages = Math.max(Number(b.pages) || 0, ...chunks.map((c) => c.page || 0));
      id = await rpc('lm_admin_learn_add', { p_agent: agent, p_kind: kind, p_title: title || (kind === 'file' || kind === 'link' ? clip(text, 60) : ''), p_src: src, p_why: why, p_body: short, p_pages: pages, p_chars: text.length, p_chunks: chunks }, token, 60000);
      if (!id) return res.status(403).json({ error: 'owner' });
      const out = await readDoc(client, token, id, { agent, kind, title, src, why, body: text, pages, chunks });
      return res.status(200).json({ ok: true, ...out });
    }
    if (b.act === 'read') {
      id = Number(b.id);
      const d = await rpc('lm_admin_learn_text', { p_doc: id, p_max: 1_600_000 }, token, 60000);
      if (!d) return res.status(404).json({ error: 'doc' });
      const out = await readDoc(client, token, id, { ...d, chunks: (d.chunks || []).map((c) => ({ ...c, page: c.page ?? null })) });
      return res.status(200).json({ ok: true, ...out });
    }
  } catch (e) {
    console.error('learn', errOf(e));
    if (id) await rpc('lm_admin_learn_read', { p_doc: id, p_status: 'error', p_title: '', p_summary: null, p_rules: [], p_note: `Не дочитал: ${errOf(e)}`, p_cost: 0 }, token).catch(() => null);
    return res.status(502).json({ error: 'server', id, say: 'Не получилось прочитать. Материал сохранён, нажми «Перечитать».' });
  }
  return res.status(400).json({ error: 'act' });
}

// ---------- at work ----------

/** The text the assistant is working on now: the last message of the call (and a little of the system prompt). */
function taskText(params) {
  const msgs = Array.isArray(params?.messages) ? params.messages : [];
  const last = msgs[msgs.length - 1];
  let t = '';
  const add = (c) => {
    if (typeof c === 'string') t += ` ${c}`;
    else if (Array.isArray(c)) for (const x of c) { if (x?.type === 'text') t += ` ${x.text}`; else if (x?.type === 'tool_result') add(x.content); }
  };
  if (last) add(last.content);
  const firstUser = msgs.find((m) => m.role === 'user');
  if (firstUser && firstUser !== last) add(firstUser.content);
  return t.slice(0, 6000);
}

/** The block for the end of the system prompt (null when the shelf is empty). */
export function learnText(L) {
  if (!L) return null;
  const rules = L.rules || [], ex = L.examples || [], notes = L.notes || [], hits = L.hits || [];
  if (!rules.length && !ex.length && !notes.length && !hits.length) return null;
  const src = (title, page) => (title ? ` (📘 «${clip(title, 80)}»${page ? `, стр. ${page}` : ''})` : '');
  const parts = [`<owner_training>
Ильгиз, the owner, trains you in «Штаб» → «Обучение». His accepted rules below always apply to your work, together with your other instructions (if they contradict, his newer word wins; Islamic values and honesty always come first).
Where a rule or a passage below shaped what you tell Ильгиз (a note, an assessment, a remark, an answer to him), name the source right there, briefly, like «📘 SEO Starter Guide, стр. 14» or «📝 заметка Ильгиза». Never put such marks or mention the training in texts meant for other people (posts, replies, letters, articles, news): there, just follow the rules.`];
  if (rules.length) parts.push(`Rules (Ильгиз accepted them):\n${rules.map((r) => `- ${r.kind === 'never' ? 'НИКОГДА: ' : ''}${r.t}${src(r.title, r.page)}`).join('\n')}`);
  if (notes.length) parts.push(`His notes:\n${notes.map((n) => `📝 «${clip(n.title, 80)}»: ${clip(n.body, 1500)}`).join('\n')}`);
  if (ex.length) parts.push(`Examples he showed:\n${ex.map((e) => `${e.kind === 'good' ? '👍 GOOD' : '👎 BAD'} «${clip(e.title, 80)}»: ${clip(e.body, 1200)}${e.why ? `\n   Ильгиз: ${clip(e.why, 500)}` : ''}`).join('\n')}`);
  if (hits.length) parts.push(`Passages of his materials that fit this task:\n${hits.map((h) => `[📘 «${clip(h.title, 80)}»${h.page ? `, стр. ${h.page}` : ''}]\n${String(h.body).slice(0, 1600)}`).join('\n\n')}`);
  parts.push('</owner_training>');
  return parts.join('\n\n');
}

/** Adds the assistant's training to a model call (api/_aicost.js). Never throws and never delays a call more than 3 s. */
export async function withLearn(src, params) {
  const agent = learnAgentOf(src);
  const secret = process.env.PUSH_SECRET;
  if (!agent || !secret || !params || params.learn === false) { if (params && 'learn' in params) delete params.learn; return params; }
  try {
    const L = await rpc('lm_learn_for', { p_secret: secret, p_agent: agent, p_q: taskText(params), p_k: 4 }, null, 3000);
    const block = learnText(L);
    if (!block) return params;
    const sys = params.system;
    const add = { type: 'text', text: block };
    const system = sys == null || sys === '' ? block : typeof sys === 'string' ? [{ type: 'text', text: sys }, add] : Array.isArray(sys) ? [...sys, add] : sys;
    return { ...params, system };
  } catch {
    return params; // no training (base not ready, slow) never breaks the work
  }
}
