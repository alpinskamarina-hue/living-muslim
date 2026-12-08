// «Мухтасиб · модератор» (07.12.2026, mockup /mnt/project-files/muhtasib approved by Ильгиз). Not a Vercel function (the «_»).
// He watches order: complaints (circles, private messages, stories, posts, common dua, nikah profiles, guides), new
// nikah profiles, guide and teacher applications, halal signs and new posts with links, money or threats.
//
// Every 5 minutes (api/push-tick.js → muhtasibCron), day and night:
//   1. lm_mh_scan gives what is new. Plain code (api/_muhtasibBase.js) looks first; Claude Sonnet 5.5 reads complaints,
//      doubtful posts, photos and documents; a case Sonnet calls urgent (threat, child, money) is read again by Opus 5.5.
//   2. By himself he may only: hide content until the owner decides, close an obviously false complaint, pass a clean
//      nikah profile (or hold one with contacts and ask the person to fix it), confirm a halal sign of a known body.
//      Each of these is a switch in his settings. Block, «no writing for 7 days», deletion, «проверен», «фейк» = the owner.
//   3. Urgent goes to the owner at once through Хадиджа (threats and children wake him at night); the rest is one line
//      in her digest. The people touched get a push and a notice in the app with the reason and «Не согласен».
// Names never reach the model: people are «автор», «пожаловался», «участник», with brother/sister.
// Data: supabase/muhtasib.sql. Owner: api/ask.js op 'muhtasib' («Проверить сейчас»).
import webpush from 'web-push';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { SONNET } from './_route.js';
import { costOf } from './_aicost.js';
import { badLinks, contacts, doubtful, flags, imageBlock } from './_muhtasibBase.js';

const OPUS = 'claude-opus-5-5';
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const TZ = 'Europe/Amsterdam';
export const LIMIT_USD = 25;

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const err = (e) => String(e?.message || e).slice(0, 160);
const month = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7);
const mm = () => +new Intl.DateTimeFormat('en-GB', { timeZone: TZ, minute: '2-digit' }).format(new Date());

let spent = 0;
const track = (model, r) => { spent += costOf(model, r?.usage || {}); };

// ---------- the owner's skills ----------
const ACT_RU = { warn: 'предупреждение', mute7: 'запрет писать 7 дней', ban: 'блок', ban_del: 'блок и удалить', del: 'удалить', restore: 'вернуть', false: 'ложная жалоба', ok: 'показать', fix: 'вернуть на правку', fake: 'фейк', verify: 'проверен', sign_ok: 'знак настоящий', sign_no: 'не знак' };
function skills(cfg) {
  const on = (cfg.rules || []).filter((r) => r.on !== false && r.t).map((r) => `- ${clip(r.t, 300)}`);
  return on.length ? `\n\nThe owner's own rules (his earlier decisions); follow them:\n${on.join('\n')}` : '';
}

// ---------- 1. complaints and doubtful posts ----------
const SYS_CASES = `You are Мухтасиб, the moderator of Living Muslim, an app for Muslims (habits, prayer, circles of friends, a feed, nikah profiles).
You read complaints and doubtful posts and give the owner a short, fair note. You never punish: you only say what it is and what you would do.
People are never named: «автор» is the person the complaint is about, «пожаловался» is who complained, «участник» is anyone else; (брат)/(сестра) is their gender.

Labels:
- spam: advertising, selling, links to earn money, casinos, channels to subscribe to.
- rude: insults, humiliation, mockery of a person; harsh words to a sister by a brother are rude. A sharp but polite disagreement is not rude.
- danger: threats to someone's life or body, or a person speaking about killing themselves.
- scam: collecting money without proof (a «mosque», «Gaza», «a sick child» with a private card), phishing links, fake crypto/exchanges.
- child: anything sexual or harmful about a child.
- sexual: indecent words or offers.
- false: the complaint is about something that is not a breach: a disagreement of madhab, an opinion, a joke between friends, a reported person who did nothing wrong.
- other: a real problem that is none of the above (private data of others, hate between groups, a fatwa forced on others).
- ok: a post you were asked to check is fine.

urgent = true only for danger, child, or scam with money already asked from people. hide = true when the content should not be seen until the owner decides (spam, rude, danger, scam, child, sexual). false_report = true when nothing was broken.
propose: what the owner should do: warn (first time, mild), mute7 (repeated or heavy rudeness), ban (scam, child, threats, repeated spam), ban_del, restore (nothing wrong), false.
note: in Russian, up to 35 words, plain words, for the owner. Say why. If the person already had decisions before, mention it.
Disputed religious questions (madhab, opinions of scholars) are never a breach by themselves.`;

const CASE_TOOL = {
  name: 'cases',
  description: 'Your verdict for each case.',
  input_schema: {
    type: 'object', required: ['cases'],
    properties: {
      cases: {
        type: 'array', items: {
          type: 'object', required: ['k', 'label', 'urgent', 'hide', 'false_report', 'propose', 'note'],
          properties: {
            k: { type: 'string' },
            label: { type: 'string', enum: ['spam', 'rude', 'danger', 'scam', 'child', 'sexual', 'false', 'other', 'ok'] },
            urgent: { type: 'boolean' }, hide: { type: 'boolean' }, false_report: { type: 'boolean' },
            propose: { type: 'string', enum: ['warn', 'mute7', 'ban', 'ban_del', 'restore', 'false', 'none'] },
            note: { type: 'string' },
          },
        },
      },
    },
  },
};

const G = (g) => (g === 'f' ? 'сестра' : g === 'm' ? 'брат' : '?');
const W = { author: 'автор', reporter: 'пожаловался', other: 'участник' };

/** Every complaint and doubtful post as one text case for the model + what the card keeps. */
function buildCases(data) {
  const out = [];
  for (const c of data.chat || []) {
    const lines = (c.around || []).map((m) => `${m.me ? '>>> ' : ''}[${W[m.w] || 'участник'}, ${G(m.g)}]${m.k === 'voice' ? ' (голосовое)' : ''}: ${clip(m.t, 300)}`);
    out.push({
      k: `chat:${c.ref}`, src: 'chat', ref: c.ref, who: c.who, by: c.by, kind: c.kind, flags: flags(c.body),
      text: `Complaint on a circle message (${c.n} complaint(s); reason: «${clip(c.reason, 150)}»; the author had ${c.past} decision(s) before).\nThe reported message is marked >>>. Conversation around:\n${lines.join('\n')}`,
      ctx: { msg: c.msg, t: clip(c.body, 500), reason: clip(c.reason, 200), n: c.n, past: c.past, circle: c.circle || '', around: (c.around || []).map((m) => ({ w: m.w, g: m.g, t: clip(m.t, 300), me: m.me })) },
    });
  }
  for (const c of data.dm || []) {
    const msgs = (Array.isArray(c.msgs) ? c.msgs : []).slice(-20).map((m) => `[${m.who === 'him' ? `автор, ${G(c.g_who)}` : `пожаловался, ${G(c.g_by)}`}]: ${clip(m.body ?? '', 300)}`);
    out.push({
      k: `dm:${c.ref}`, src: 'dm', ref: c.ref, who: c.who, by: c.by, flags: flags(msgs.join(' ')),
      text: `Complaint in private messages by a ${G(c.g_by)} about a ${G(c.g_who)} (reason: «${clip(c.reason, 150)}»; the author had ${c.past} decision(s) before).\nMessages:\n${msgs.join('\n') || '(no messages kept)'}`,
      ctx: { t: clip(msgs.join('\n'), 900), reason: clip(c.reason, 200), past: c.past },
    });
  }
  for (const c of data.story || []) {
    out.push({
      k: `story:${c.ref}`, src: 'story', ref: c.ref, who: c.who, by: c.by, flags: flags(c.body),
      text: `Complaint on a story (${c.kind || 'story'}; reason: «${clip(c.reason, 150)}»). Caption/text: «${clip(c.body, 600)}»${c.card?.t ? ` Card: «${clip(c.card.t, 120)}»` : ''}`,
      ctx: { story: c.story, t: clip(c.body, 500), reason: clip(c.reason, 200) },
    });
  }
  for (const [src, list, what] of [['cpost', data.cpost, 'a circle post'], ['upost', data.upost, 'a post in the Feed'], ['dua', data.dua, 'a common dua request']]) {
    for (const c of list || []) {
      const body = `${c.body || ''}${c.link?.u ? ` [link: ${c.link.u}]` : ''}`;
      out.push({
        k: `${src}:${c.ref}`, src, ref: c.ref, who: c.who, by: c.by, flags: flags(body),
        text: `Complaint(s) on ${what} (${c.n} complaint(s)): «${clip(body, 1200)}»`,
        ctx: { t: clip(body, 600), n: c.n },
      });
    }
  }
  for (const c of data.nikah_rep || []) {
    const body = `${c.about || ''} ${Object.values(c.data || {}).filter((v) => typeof v === 'string').join(' ')}`;
    out.push({
      k: `nikah_rep:${c.ref}`, src: 'nikah_rep', ref: c.ref, who: c.who, by: c.by, flags: flags(body),
      text: `Complaint on a nikah profile of a ${G(c.gender)} (reason: «${clip(c.reason, 200)}»). Profile text: «${clip(body, 600)}»`,
      ctx: { t: clip(c.about, 400), reason: clip(c.reason, 200), g: c.gender },
    });
  }
  for (const c of data.guide_rep || []) {
    out.push({
      k: `guide_rep:${c.ref}`, src: 'guide_rep', ref: c.ref, who: c.who, by: c.by, flags: [],
      text: `Complaint on an umrah ${c.kind === 'teacher' ? 'teacher' : 'guide'}: «${clip(c.reason, 500)}». The guide's own text: «${clip(c.about, 300)}»`,
      ctx: { t: clip(c.reason, 500), about: clip(c.about, 300) },
    });
  }
  // new posts: only those plain code finds doubtful
  const P = data.posts || {};
  for (const [pre, list, what] of [['c', P.c, 'a new circle post'], ['u', P.u, 'a new post in the Feed'], ['d', P.d, 'a new common dua request']]) {
    for (const p of list || []) {
      const body = `${p.body || ''}${p.link?.u ? ` [link: ${p.link.u}]` : ''}`;
      const f = flags(body);
      if (!f.length) continue;
      out.push({
        k: `post:${pre}:${p.id}`, src: 'post', ref: `${pre}:${p.id}`, who: p.who, by: null, flags: f, isNew: true,
        text: `Nobody complained yet. Plain code flagged ${what} (${f.join(', ')}): «${clip(body, 1200)}»`,
        ctx: { t: clip(body, 600), flags: f, links: badLinks(body) },
      });
    }
  }
  return out;
}

async function judgeCases(client, cfg, cases) {
  const res = {};
  for (let i = 0; i < cases.length; i += 12) {
    const part = cases.slice(i, i + 12);
    const user = part.map((c) => `### case ${c.k}${c.flags?.length ? ` (code saw: ${c.flags.join(', ')})` : ''}\n${c.text}`).join('\n\n');
    const r = await askTool(client, { task: 'muhtasib.cases', model: SONNET, max_tokens: 3000, system: SYS_CASES + skills(cfg), tools: [CASE_TOOL], messages: [{ role: 'user', content: user }] }, 'cases');
    track(SONNET, r);
    const use = r.content.find((x) => x.type === 'tool_use' && x.name === 'cases');
    for (const v of use?.input?.cases || []) res[v.k] = v;
  }
  return res;
}

/** Opus reads the urgent ones again, so that a joke does not wake the owner at night. */
async function confirmUrgent(client, cases) {
  if (!cases.length) return {};
  const r = await askTool(client, {
    task: 'muhtasib.urgent', model: OPUS, max_tokens: 1500,
    system: 'You double-check cases a first moderator marked URGENT in Living Muslim, an app for Muslims. Urgent means: a real threat to someone\'s life or body, a person speaking about killing themselves, anything sexual or harmful about a child, or money being collected from people by a scam right now. A joke, a quote, a hadith or ayah about punishment, or an angry but empty phrase is NOT urgent. Answer for each case.',
    tools: [{ name: 'urgent', description: 'Is each case really urgent?', input_schema: { type: 'object', required: ['list'], properties: { list: { type: 'array', items: { type: 'object', required: ['k', 'urgent', 'why'], properties: { k: { type: 'string' }, urgent: { type: 'boolean' }, why: { type: 'string' } } } } } } }],
    messages: [{ role: 'user', content: cases.map((c) => `### case ${c.k}\n${c.text}`).join('\n\n') }],
  }, 'urgent');
  track(OPUS, r);
  const use = r.content.find((x) => x.type === 'tool_use' && x.name === 'urgent');
  return Object.fromEntries((use?.input?.list || []).map((x) => [x.k, x]));
}

// ---------- 2. pictures: nikah photos, guide and teacher documents, halal signs ----------
async function look(client, system, blocks, tool) {
  const r = await askTool(client, { task: 'muhtasib.look', model: SONNET, max_tokens: 1200, system, tools: [tool], messages: [{ role: 'user', content: blocks }] }, tool.name);
  track(SONNET, r);
  return r.content.find((x) => x.type === 'tool_use' && x.name === tool.name)?.input || null;
}
const PHOTO_TOOL = {
  name: 'photo', description: 'What the profile photo shows.',
  input_schema: { type: 'object', required: ['person', 'one_person', 'not_real', 'indecent', 'child', 'note'], properties: {
    person: { type: 'boolean', description: 'a real photo of a person' }, one_person: { type: 'boolean' },
    not_real: { type: 'boolean', description: 'a cartoon, a celebrity, a stock or model photo, a picture from the internet, a logo' },
    indecent: { type: 'boolean' }, child: { type: 'boolean', description: 'the person looks under 18' }, note: { type: 'string', description: 'Russian, up to 15 words' } } },
};
const DOC_TOOL = {
  name: 'doc', description: 'What the document photos show.',
  input_schema: { type: 'object', required: ['checks', 'name_on_doc', 'matches', 'valid_until', 'note'], properties: {
    checks: { type: 'array', items: { type: 'object', required: ['ok', 't'], properties: { ok: { type: 'string', enum: ['yes', 'no', 'unsure'] }, t: { type: 'string', description: 'Russian, up to 12 words' } } } },
    name_on_doc: { type: 'string' }, matches: { type: 'string', enum: ['yes', 'no', 'unsure'] }, valid_until: { type: 'string', description: 'YYYY-MM or empty' },
    note: { type: 'string', description: 'Russian, up to 30 words, for the owner' } } },
};
const SIGN_TOOL = {
  name: 'sign', description: 'What the photo of the halal sign shows.',
  input_schema: { type: 'object', required: ['is_cert', 'body', 'confident', 'note'], properties: {
    is_cert: { type: 'boolean', description: 'the photo shows the logo of a halal certification body on a package' },
    body: { type: 'string', description: 'the certification body if readable (e.g. HFA, HMC, JAKIM, MUI, IFANCA, ESMA, Halal Correct, TQHCI), else empty' },
    confident: { type: 'boolean' }, note: { type: 'string', description: 'Russian, up to 20 words' } } },
};

// ---------- the round ----------
export async function muhtasibCron(secret, client, { force = false } = {}) {
  spent = 0;
  if (!force && mm() % 5 !== 2) return 'wait';
  const data = await rpc('lm_mh_scan', { p_secret: secret });
  if (!data) return 'no secret or no sql';
  const cfg = data.cfg || {};
  if (!cfg.hired) return 'not hired';
  if (cfg.off && !force) return 'paused';
  const st = data.st || {};
  const auto = { spam: true, nikah: true, halal: true, falsep: true, ...(cfg.auto || {}) };
  const money = st.spent?.m === month() ? Number(st.spent.usd || 0) : 0;
  const limit = Math.max(5, Number(cfg.limit) || LIMIT_USD);
  const ai = money >= limit ? null : client;
  const out = [];
  const items = [];
  const stPatch = { last: new Date().toISOString() };
  const urgentList = [];

  // 1) complaints + doubtful new posts (the first round only remembers where the posts are: old posts are not judged)
  const seed = st.cp === undefined || st.cp === null;
  const cases = buildCases(seed ? { ...data, posts: {} } : data);
  if (cases.length && ai) {
    try {
      const v = await judgeCases(ai, cfg, cases);
      const urg = cases.filter((c) => v[c.k]?.urgent || c.flags?.includes('danger') || c.flags?.includes('child'));
      const sure = urg.length ? await confirmUrgent(ai, urg).catch(() => ({})) : {};
      for (const c of cases) {
        const x = v[c.k];
        if (!x) continue;
        const label = x.label || 'other';
        if (c.isNew && (label === 'ok' || label === 'false')) continue; // a new post that is fine: nothing to keep
        const urgent = Boolean(sure[c.k]?.urgent);
        const canHide = ['spam', 'rude', 'danger', 'scam', 'child', 'sexual'].includes(label) && (x.hide || urgent) && c.src !== 'dm' && c.src !== 'story' && c.src !== 'nikah_rep' && c.src !== 'guide_rep'
          && !(c.src === 'chat' && c.kind !== 'text');
        const hide = canHide && (auto.spam !== false || urgent);
        const isFalse = !urgent && (label === 'false' || x.false_report) && label !== 'spam' && !c.isNew;
        let status = 'wait'; let act = hide ? 'hide' : '';
        if (isFalse && auto.falsep !== false) { status = 'auto'; act = 'close'; }
        else if (c.isNew && label === 'spam' && hide) status = 'auto';            // obvious advertising: hidden, nothing to decide
        const note = clip(x.note, 400) + (urgent && sure[c.k]?.why ? ` · Opus: ${clip(sure[c.k].why, 160)}` : '');
        items.push({ src: c.src, ref: c.ref, who: c.who, by: c.by, label: isFalse ? 'false' : label, sev: urgent ? 'urgent' : status === 'auto' ? 'auto' : 'wait', status, note, propose: isFalse ? 'false' : x.propose === 'none' ? '' : x.propose, ctx: c.ctx, act });
        if (urgent) urgentList.push({ c, label, note: x.note });
      }
      out.push(`cases ${cases.length}`);
    } catch (e) { out.push(`cases error: ${err(e)}`); stPatch.err = err(e); }
  }
  // cursors of new posts move on even when nothing was flagged
  const P = data.posts || {};
  const lastId = (l, k) => (l?.length ? l[l.length - 1].id : (st[k] ?? P.max?.[k === 'cp' ? 'c' : k === 'up' ? 'u' : 'd'] ?? 0));
  if (seed) Object.assign(stPatch, { cp: P.max?.c ?? 0, up: P.max?.u ?? 0, du: P.max?.d ?? 0 });
  else if (ai || !cases.some((c) => c.isNew)) Object.assign(stPatch, { cp: lastId(P.c, 'cp'), up: lastId(P.u, 'up'), du: lastId(P.d, 'du') });

  // 2) nikah profiles (each saved version once)
  for (const p of data.nikah || []) {
    const text = `${p.about || ''} ${Object.values(p.data || {}).filter((v) => typeof v === 'string').join(' ')}`;
    const cs = contacts(text);
    let ph = null;
    if (p.pic && ai) ph = await look(ai, 'You check profile photos of a Muslim marriage (nikah) service. Answer about what you see. Do not guess identity.', [imageBlock(p.pic), { type: 'text', text: 'Check this profile photo.' }].filter(Boolean), PHOTO_TOOL).catch(() => null);
    if (p.pic && !ph && !ai) continue; // look again when there is money/model
    const probs = [];
    const checks = [];
    checks.push(p.pic ? (ph && ph.person && ph.one_person && !ph.not_real ? { ok: 'yes', t: 'Фото настоящее, один человек' } : { ok: 'no', t: `Фото: ${clip(ph?.note || 'не похоже на настоящее фото человека', 80)}` }) : { ok: 'yes', t: 'Без фото' });
    if (p.dup) { probs.push('fake'); checks.push({ ok: 'no', t: 'Это же фото есть на другой анкете' }); }
    if (cs.length) checks.push({ ok: 'no', t: `Контакты в тексте: ${cs.join(', ')} — в обход вали` });
    else checks.push({ ok: 'yes', t: 'Нет контактов и ссылок в тексте' });
    const fl = flags(text).filter((f) => f !== 'link' && f !== 'phone');
    if (fl.length) { probs.push('other'); checks.push({ ok: 'no', t: `В тексте: ${fl.join(', ')}` }); } else checks.push({ ok: 'yes', t: 'Нет денег, непристойного' });
    if (ph && (ph.indecent || ph.child)) probs.push('photo');
    else if (ph && (ph.not_real || !ph.person)) probs.push('photo');
    if (p.g_user && p.g_user !== p.gender) { probs.push('fake'); checks.push({ ok: 'no', t: 'Пол в анкете не совпадает с профилем' }); }
    const fix = cs.length ? `убери из текста контакты (${cs.join(', ')}): вали и ты получите их после «да».` : '';
    const ctx = { t: clip(p.about, 300), g: p.gender, checks, data: { age: p.data?.age, city: p.data?.city, country: p.data?.country }, photo: p.photo };
    if (!probs.length && !cs.length) {
      items.push({ src: 'nikah', ref: p.ref, who: p.who, label: 'ok', sev: 'auto', status: 'auto', did: 'passed', note: 'Чистая анкета', ctx, act: p.mh_hold ? 'release' : '' });
    } else if (!probs.length && cs.length && auto.nikah !== false) {
      items.push({ src: 'nikah', ref: p.ref, who: p.who, label: 'contact', sev: 'auto', status: 'auto', note: 'Контакты в тексте, вернул на правку', fix, ctx, act: 'hold' });
    } else {
      const label = probs.includes('fake') ? 'fake' : probs.includes('photo') ? 'photo' : cs.length ? 'contact' : 'other';
      const note = label === 'fake' ? `Похоже на фейк${p.dup ? ': это фото уже было на другой анкете' : ''}. Анкету пока никому не показываю.`
        : label === 'photo' ? `Фото не по правилам: ${clip(ph?.note || '', 80)}. Анкету пока не показываю.`
          : 'Есть сомнения в тексте. Анкету пока не показываю.';
      items.push({ src: 'nikah', ref: p.ref, who: p.who, label, sev: ph?.child ? 'urgent' : 'wait', status: 'wait', note, propose: label === 'fake' ? 'fake' : 'fix', fix, ctx, act: 'hold' });
      if (ph?.child) urgentList.push({ c: { src: 'nikah' }, label: 'child', note: 'На фото анкеты никаха похоже на ребёнка' });
    }
  }

  // 3) guides and teachers: documents are read, «проверен» is only the owner's
  for (const g of [...(data.guide || []).map((x) => ({ ...x, src: 'guide' })), ...(data.teach || []).map((x) => ({ ...x, src: 'teach' }))]) {
    const pics = [g.license_photo, g.diploma_photo, g.proof].map(imageBlock).filter(Boolean);
    if (pics.length && !ai) continue;
    let d = null;
    if (pics.length) {
      const who = g.src === 'guide' ? `an umrah ${g.kind === 'teacher' ? 'teacher' : 'guide'} named «${clip(g.name || g.uname, 80)}»${g.license ? `, says he has a licence${g.lic_until ? ` until ${g.lic_until}` : ''}` : ''}` : `a teacher for sisters named «${clip(g.uname, 80)}», subjects: ${(g.subjects || []).join(', ')}`;
      d = await look(ai, 'You check documents of people who want a «verified» badge in Living Muslim (umrah guides, teachers for sisters). List checks the owner needs: is it a real document (licence of the Saudi Ministry of Hajj and Umrah, a diploma, an ijazah), is it readable, does the name match, until when is it valid. Never invent what you cannot read.',
        [...pics, { type: 'text', text: `These are the documents of ${who}.` }], DOC_TOOL).catch(() => null);
    }
    const checks = (d?.checks || []).slice(0, 6);
    if (!pics.length) checks.push({ ok: 'no', t: 'Документов нет' });
    if (g.src === 'teach') checks.push(g.g_user === 'f' ? { ok: 'yes', t: 'В профиле указана сестра' } : { ok: 'no', t: 'В профиле не указано, что это сестра' });
    if (g.src === 'guide') checks.push({ ok: g.about && g.about.length > 40 ? 'yes' : 'unsure', t: g.about && g.about.length > 40 ? `Анкета заполнена${g.reviews ? `, отзывов ${g.reviews}` : ''}` : 'Анкета заполнена мало' });
    const good = pics.length && d && d.matches === 'yes' && checks.every((c) => c.ok !== 'no');
    items.push({
      src: g.src, ref: g.ref, who: g.who, label: 'docs', sev: 'wait', status: 'wait',
      note: clip(d?.note || (pics.length ? 'Документы не удалось прочитать.' : 'Документов нет, попроси прислать.'), 300),
      propose: good ? 'verify' : 'ask', fix: good ? '' : 'чёткое фото лицензии или диплома, где видно имя',
      ctx: { name: clip(g.name || g.uname, 80), kind: g.kind || 'teacher', place: g.place, checks, until: d?.valid_until || g.lic_until || '', subjects: g.subjects, ref_person: clip(g.ref_person, 120) },
    });
  }

  // 4) halal signs
  for (const h of data.halal || []) {
    const pics = (h.photos || []).map(imageBlock).filter(Boolean);
    if (pics.length && !ai) continue;
    const bad = doubtful(h.ingredients);
    let s = null;
    if (pics.length) s = await look(ai, 'You check photos people took of halal signs on food packages, for a shared halal database. Say whether the photo shows the logo of a halal certification body.', [...pics, { type: 'text', text: `Product: «${clip(h.name, 120)}».` }], SIGN_TOOL).catch(() => null);
    const sure = s && s.is_cert && s.confident && !bad.length;
    const note = [s ? (s.is_cert ? `Знак ${s.body || 'сертификата'}${s.confident ? '' : ', не уверен'}` : 'На фото не знак сертификата') : 'Фото знака нет', bad.length ? `В составе: ${bad.join(', ')}` : ''].filter(Boolean).join('. ');
    items.push({
      src: 'halal', ref: h.ref, label: sure ? 'sign_ok' : 'sign_doubt', sev: sure && auto.halal !== false ? 'auto' : 'wait', status: sure && auto.halal !== false ? 'auto' : 'wait',
      note: clip(`${note}. ${s?.note || ''}`, 300), propose: s?.is_cert && s?.confident ? 'sign_ok' : 'sign_no',
      ctx: { name: clip(h.name, 120), signs: h.signs, body: s?.body || '', bad, t: clip(h.ingredients, 400) }, act: sure && auto.halal !== false ? 'confirm' : '',
    });
  }

  // save + what he did himself
  let saved = null;
  if (items.length) {
    saved = await rpc('lm_mh_put', { p_secret: secret, p_items: items });
    out.push(`saved ${saved?.n ?? 0}`);
  }
  // urgent: at once through Хадиджа (threats and children may wake him at night)
  for (const u of urgentList.slice(0, 3)) {
    const what = u.label === 'danger' ? 'угроза' : u.label === 'child' ? 'ребёнок' : 'сбор денег';
    const did = u.c.src === 'chat' || u.c.src === 'post' || u.c.src === 'cpost' || u.c.src === 'upost' || u.c.src === 'dua' ? ' Скрыл до твоего решения.' : '';
    await notify(secret, 'Мухтасиб · срочно', `${what[0].toUpperCase()}${what.slice(1)}: ${clip(u.note, 160)}${did}`, { agent: 'muhtasib', kind: 'safety', night: u.label === 'danger' || u.label === 'child', url: '/app/?go=muhtasib' }).catch(() => 0);
  }
  // the rest: one line for Хадиджа's digest
  const waitNew = (saved?.items || []).filter((x) => x.status === 'wait' && x.sev !== 'urgent');
  if (waitNew.length) {
    const by = {};
    for (const x of waitNew) { const k = { chat: 'жалобы', dm: 'жалобы', story: 'жалобы', cpost: 'жалобы', upost: 'жалобы', dua: 'жалобы', post: 'посты', nikah_rep: 'жалобы', guide_rep: 'жалобы', nikah: 'анкеты никаха', guide: 'гиды', teach: 'учителя', halal: 'халяль' }[x.src] || 'другое'; by[k] = (by[k] || 0) + 1; }
    await notify(secret, 'Мухтасиб', `Ждут тебя ${waitNew.length}: ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')}.`, { agent: 'muhtasib', kind: 'info', url: '/app/?go=muhtasib' }).catch(() => 0);
  }

  // pushes to the people touched (the whole text is in the app)
  try { out.push(`pushed ${await pushPeople(secret)}`); } catch (e) { out.push(`push error: ${err(e)}`); }

  stPatch.spent = { m: month(), usd: Number((money + spent).toFixed(4)) };
  if (!ai && cases.length) stPatch.err = `лимит $${limit} в месяц исчерпан`;
  else if (!stPatch.err) stPatch.err = '';
  await rpc('lm_mh_save', { p_secret: secret, p_st: stPatch }).catch(() => null);
  return `${out.join(', ') || 'nothing new'}, $${spent.toFixed(3)}`;
}

const PUSH = {
  hidden: ['Living Muslim', 'Одно твоё сообщение временно скрыто. Открой, чтобы узнать почему.'],
  warn: ['Living Muslim', 'Предупреждение от команды. Открой, чтобы прочитать.'],
  mute7: ['Living Muslim', 'Писать нельзя 7 дней. Открой, чтобы узнать почему.'],
  ban: ['Living Muslim', 'Решение команды по твоему аккаунту. Открой, чтобы прочитать.'],
  ban_del: ['Living Muslim', 'Решение команды по твоему аккаунту. Открой, чтобы прочитать.'],
  del: ['Living Muslim', 'Твоё сообщение удалено. Открой, чтобы узнать почему.'],
  nikah_fix: ['Никах', 'Анкету нужно чуть поправить. Открой, чтобы узнать что.'],
  nikah_fake: ['Никах', 'Решение по твоей анкете. Открой, чтобы прочитать.'],
  ask_doc: ['Living Muslim', 'Для проверки нужен ещё один документ.'],
  thanks: ['Living Muslim', 'Мы разобрали твою жалобу. Спасибо!'],
  nothing: ['Living Muslim', 'Мы разобрали твою жалобу.'],
  restore: ['Living Muslim', 'Твоё сообщение снова видно.'],
  appeal_ok: ['Living Muslim', 'Мы согласны с тобой: решение отменено.'],
  appeal_no: ['Living Muslim', 'Мы ответили на твоё «Не согласен».'],
};
async function pushPeople(secret) {
  const due = await rpc('lm_mh_push_due', { p_secret: secret });
  if (!due?.length || !process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return 0;
  webpush.setVapidDetails(SITE, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  let n = 0;
  for (const d of due) {
    const [title, body] = PUSH[d.kind] || PUSH.nothing;
    for (const s of d.subs || []) {
      try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, tag: `mh-${d.id}`, url: '/app/?mh=1' }), { TTL: 24 * 3600 }); n++; } catch { /* a gone phone */ }
    }
  }
  return n;
}

// ---------- the owner: «Проверить сейчас» ----------
export async function muhtasibOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  try {
    if (b.act === 'run') return res.status(200).json({ r: await muhtasibCron(secret, client, { force: true }) });
    return res.status(400).json({ error: 'act' });
  } catch (e) {
    return res.status(500).json({ error: err(e) });
  }
}
