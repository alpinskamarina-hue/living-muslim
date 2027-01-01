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
import { nkRound } from './_nkdesk.js';
import { badLinks, contacts, doubtful, flags, imageBlock, nkRules } from './_muhtasibBase.js';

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
  // «Ищут» requests that reach the city or everyone (supabase/seek.sql): plain code looks first; a clean one is approved below without Claude
  for (const r of data.seek || []) {
    const body = `${r.title || ''} ${r.note || ''}`.trim();
    const f = flags(body);
    if (!f.length) continue;
    out.push({
      k: `seek:${r.ref}`, src: 'seek', ref: r.ref, who: r.who, by: null, flags: f, isNew: true,
      text: `Nobody complained yet. Plain code flagged a request in «Ищут» (${r.side === 'help' ? 'offers help' : 'is looking for'}: ${r.kind}; shown to ${r.scope === 'all' ? 'everyone of the same gender' : 'the city'}) (${f.join(', ')}): «${clip(body, 600)}»`,
      ctx: { t: clip(body, 400), flags: f, links: badLinks(body), kind: r.kind, scope: r.scope },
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

// ---------- 2b. nikah profiles by the owner's rules ----------
const NK_TOOL = {
  name: 'nikah', description: 'Your verdict on this nikah profile by the rules.',
  input_schema: { type: 'object', required: ['verdict', 'problems', 'fix_ru', 'fix_en', 'under18', 'note'], properties: {
    verdict: { type: 'string', enum: ['ok', 'fix', 'owner'], description: 'ok: everything is allowed; fix: something from «НЕЛЬЗЯ» the person can change; owner: a rule says «к владельцу» or you are not sure' },
    problems: { type: 'array', items: { type: 'string', description: 'Russian, up to 12 words each' } },
    fix_ru: { type: 'string', description: 'for verdict fix: what exactly to change, Russian, polite, up to 35 words, addressed to the person («убери…», «перепиши…»); else empty' },
    fix_en: { type: 'string', description: 'the same in English; else empty' },
    under18: { type: 'boolean', description: 'the text says or strongly suggests the person is under 18' },
    note: { type: 'string', description: 'Russian, up to 30 words, for the owner: why' } } },
};
async function judgeNikah(client, cfg, rules, p, cs) {
  const d = p.data || {};
  const list = (t, a) => `${t}\n${a.map((x) => `- ${x}`).join('\n')}`;
  const system = `You are Мухтасиб, the moderator of Living Muslim, an app for Muslims. You check a nikah (marriage) profile before anyone sees it. You decide ONLY by the owner's rules below, kindly and fairly. Disputed questions between madhabs are not a breach by themselves; a second marriage (polygyny), divorce, children from a former marriage and moving are allowed topics. Never invent problems: when everything is allowed, answer ok.

${list('МОЖНО (approve):', rules.yes)}

${list('НЕЛЬЗЯ (verdict fix, tell the person what to change):', rules.no)}

${list('К ВЛАДЕЛЬЦУ (verdict owner):', rules.owner)}${skills(cfg)}`;
  const fields = Object.entries(d).filter(([k, v]) => typeof v === 'string' && v && k !== 'name').map(([k, v]) => `${k}: ${clip(v, 80)}`).join('; ');
  const user = `A profile of a ${G(p.gender)}${d.name ? `, name: «${clip(d.name, 30)}»` : ''}, age ${d.age || '?'}, ${[d.city, d.country].filter(Boolean).join(', ') || 'place ?'}.
Fields: ${fields || '(none)'}
About: «${clip(p.about, 400) || '(empty)'}»
${p.pic ? 'Has a photo (checked separately).' : 'No photo.'}${cs.length ? ` Code found contacts: ${cs.join(', ')}.` : ''}`;
  const r = await askTool(client, { task: 'muhtasib.nikah', model: SONNET, max_tokens: 900, system, tools: [NK_TOOL], messages: [{ role: 'user', content: user }] }, 'nikah');
  track(SONNET, r);
  return r.content.find((x) => x.type === 'tool_use' && x.name === 'nikah')?.input || null;
}

/** Profiles that wait longer than 15 minutes (paused, not hired, out of money, failing): Хадиджа tells the owner, at most
 *  once in 3 hours; people waiting for the owner more than 24 hours are told «чуть дольше обычного». */
export async function nkWatch(secret, why) {
  const t = await rpc('lm_mh_nk_tick', { p_secret: secret }).catch(() => null);
  if (!t?.stuck) return t ? `nk ok${t.slow ? `, slow ${t.slow}` : ''}` : 'nk no sql';
  if (t.alarm && Date.now() - Date.parse(t.alarm) < 3 * 3600000) return `nk stuck ${t.stuck}`;
  await notify(secret, 'Мухтасиб', `Анкеты никаха ждут проверки дольше 15 минут: ${t.stuck}. ${why} Пока их никто не видит. Включи Мухтасиба или посмотри его комнату → «Анкеты».`, { agent: 'muhtasib', kind: 'info', url: '/app/?go=muhtasib_nk' }).catch(() => 0);
  await rpc('lm_mh_save', { p_secret: secret, p_st: { nk_alarm: new Date().toISOString() } }).catch(() => null);
  return `nk stuck ${t.stuck}, told`;
}

// ---------- the round ----------
export async function muhtasibCron(secret, client, { force = false } = {}) {
  spent = 0;
  if (!force && mm() % 5 !== 2) return 'wait';
  const data = await rpc('lm_mh_scan', { p_secret: secret });
  if (!data) return 'no secret or no sql';
  const cfg = data.cfg || {};
  if (!cfg.hired) return `not hired, ${await nkWatch(secret, 'Мухтасиб ещё не нанят.')}`;
  if (cfg.off && !force) return `paused, ${await nkWatch(secret, 'Мухтасиб на паузе.')}`;
  const st = data.st || {};
  const auto = { spam: true, nikah: true, halal: true, falsep: true, ...(cfg.auto || {}) };
  const money = st.spent?.m === month() ? Number(st.spent.usd || 0) : 0;
  const limit = Math.max(5, Number(cfg.limit) || LIMIT_USD);
  const ai = money >= limit ? null : client;
  const out = [];
  const items = [];
  const stPatch = { last: new Date().toISOString() };
  const urgentList = [];
  // Никах with a person of the team (supabase/nikah-desk2.sql): who decides, questions, reminders, pairs. null = not in the base yet.
  let nk = null;
  try { nk = await nkRound({ rpc, secret, client: ai, track, notify }); if (nk) out.push(...nk.out); } catch (e) { out.push(`nkdesk error: ${err(e)}`); }
  /** Whose case it is: «Ко мне» or «С Кариной» (then it comes to the owner only when nobody decided in 24 hours, src/muhtasib.ts). */
  const forWho = (k) => (nk?.who[k] === 'me' ? { who: 'me' } : nk?.desk ? { who: 'desk' } : {});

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
        if (c.isNew && (label === 'ok' || label === 'false')) {
          if (c.src === 'seek') items.push({ src: 'seek', ref: c.ref, who: c.who, by: null, label: 'ok', sev: 'auto', status: 'auto', note: clip(x.note, 300), propose: '', ctx: c.ctx, act: '' });
          continue; // a new post that is fine: nothing to keep
        }
        const urgent = Boolean(sure[c.k]?.urgent);
        const canHide = ['spam', 'rude', 'danger', 'scam', 'child', 'sexual'].includes(label) && (x.hide || urgent) && c.src !== 'dm' && c.src !== 'story' && c.src !== 'nikah_rep' && c.src !== 'guide_rep'
          && !(c.src === 'chat' && c.kind !== 'text');
        const hide = canHide && (auto.spam !== false || urgent);
        const isFalse = !urgent && (label === 'false' || x.false_report) && label !== 'spam' && !c.isNew;
        let status = 'wait'; let act = hide ? 'hide' : '';
        if (isFalse && auto.falsep !== false) { status = 'auto'; act = 'close'; }
        else if (c.isNew && label === 'spam' && hide) status = 'auto';            // obvious advertising: hidden, nothing to decide
        const note = clip(x.note, 400) + (urgent && sure[c.k]?.why ? ` · Opus: ${clip(sure[c.k].why, 160)}` : '');
        items.push({ src: c.src, ref: c.ref, who: c.who, by: c.by, label: isFalse ? 'false' : label, sev: urgent ? 'urgent' : status === 'auto' ? 'auto' : 'wait', status, note, propose: isFalse ? 'false' : x.propose === 'none' ? '' : x.propose, ctx: c.src === 'nikah_rep' && !urgent ? { ...c.ctx, ...forWho('doubt') } : c.ctx, act });
        if (urgent) urgentList.push({ c, label, note: x.note });
      }
      out.push(`cases ${cases.length}`);
    } catch (e) { out.push(`cases error: ${err(e)}`); stPatch.err = err(e); }
  }
  // «Ищут»: a request without flags is approved at once (the SQL trigger shows it); a flagged one waited for Claude above
  for (const r of data.seek || []) {
    const body = `${r.title || ''} ${r.note || ''}`.trim();
    if (flags(body).length) continue;
    items.push({ src: 'seek', ref: r.ref, who: r.who, by: null, label: 'ok', sev: 'auto', status: 'auto', note: 'Запрос в «Ищут» без замечаний', propose: '', ctx: { t: clip(body, 400), kind: r.kind, scope: r.scope }, act: '' });
  }
  // cursors of new posts move on even when nothing was flagged
  const P = data.posts || {};
  const lastId = (l, k) => (l?.length ? l[l.length - 1].id : (st[k] ?? P.max?.[k === 'cp' ? 'c' : k === 'up' ? 'u' : 'd'] ?? 0));
  if (seed) Object.assign(stPatch, { cp: P.max?.c ?? 0, up: P.max?.u ?? 0, du: P.max?.d ?? 0 });
  else if (ai || !cases.some((c) => c.isNew)) Object.assign(stPatch, { cp: lastId(P.c, 'cp'), up: lastId(P.u, 'up'), du: lastId(P.d, 'du') });

  // 2) nikah profiles: nobody sees one until he approved it (10.12.2026, mockup /mnt/project-files/nikah-muhtasib).
  //    Each saved version once. Clean → approve; contacts, money, bad photo, rude text → back for a fix (the person is told
  //    what); a fake, a child, a disputed fiqh question, doubt or the third fix in a row → the owner, through «Решить».
  //    Profiles shown before 10.12 are read once (rechk): fine → stay; a problem → hidden for a fix; doubt → the owner.
  const nkMode = cfg.nk_mode || (auto.nikah === false ? 'ask' : 'report');
  const askOk = nk ? nk.who.clean !== 'self' : nkMode === 'ask';
  const askFix = nk ? nk.who.contact !== 'self' : nkMode === 'ask';
  const rules = nkRules(cfg);
  for (const p of data.nikah || []) {
    if (!ai) continue; // the text is read by the model: without it the profile waits (Хадиджа tells the owner, see nkWatch)
    const d = p.data || {};
    const text = `${p.about || ''} ${Object.values(d).filter((v) => typeof v === 'string').join(' ')}`;
    const cs = contacts(text);
    let ph = null;
    if (p.pic) ph = await look(ai, 'You check profile photos of a Muslim marriage (nikah) service. Answer about what you see. Do not guess identity.', [imageBlock(p.pic), { type: 'text', text: 'Check this profile photo.' }].filter(Boolean), PHOTO_TOOL).catch(() => null);
    if (p.pic && !ph) continue; // look again next round
    const v = await judgeNikah(ai, cfg, rules, p, cs).catch(() => null);
    if (!v) continue;
    const age = Number(d.age) || 0;
    const checks = [];
    checks.push(p.pic ? (ph.person && ph.one_person && !ph.not_real && !ph.indecent ? { ok: 'yes', t: 'Фото настоящее, один человек' } : { ok: 'no', t: `Фото: ${clip(ph.note || 'не похоже на настоящее фото человека', 80)}` }) : { ok: 'yes', t: 'Без фото' });
    checks.push(cs.length ? { ok: 'no', t: `Контакты в тексте: ${cs.join(', ')}` } : { ok: 'yes', t: 'Контактов и ссылок нет' });
    if (p.dup) checks.push({ ok: 'no', t: 'Это же фото есть на другой анкете' });
    if (p.g_user && p.g_user !== p.gender) checks.push({ ok: 'no', t: 'Пол в анкете не совпадает с профилем' });
    else checks.push({ ok: 'yes', t: 'Пол совпадает с профилем' });
    for (const x of (v.problems || []).slice(0, 3)) checks.push({ ok: v.verdict === 'owner' ? 'unsure' : 'no', t: clip(x, 90) });
    if (v.verdict === 'ok' && !(v.problems || []).length) checks.push({ ok: 'yes', t: 'Текст чистый, анкета заполнена' });

    const child = Boolean(ph?.child) || (age > 0 && age < 18) || Boolean(v.under18);
    const fake = Boolean(p.dup) || Boolean(p.g_user && p.g_user !== p.gender);
    const badPic = Boolean(p.pic && (!ph.person || !ph.one_person || ph.not_real || ph.indecent));
    const fixRu = [cs.length ? `убери из текста контакты (${cs.join(', ')}): вали и ты получите их после «да» с обеих сторон.` : '',
      badPic ? `замени фото: нужно настоящее фото одного человека в скромной одежде, или анкета без фото.` : '',
      v.verdict === 'fix' ? clip(v.fix_ru, 300) : ''].filter(Boolean).join(' ');
    const fixEn = [cs.length ? `remove the contacts from the text (${cs.join(', ')}): the wali and you get them after «yes» from both sides.` : '',
      badPic ? 'change the photo: a real photo of one person in modest clothes, or no photo.' : '',
      v.verdict === 'fix' ? clip(v.fix_en, 300) : ''].filter(Boolean).join(' ');
    const needFix = Boolean(fixRu);
    const ctx = { t: clip(p.about, 300), g: p.gender, name: clip(d.name, 30), checks, data: { age: d.age, city: d.city, country: d.country }, photo: p.photo, fix_en: fixEn, rechk: Boolean(p.rechk) };
    const base = { src: 'nikah', ref: p.ref, who: p.who, ctx };
    const note = clip(v.note, 300);
    if (child) {
      items.push({ ...base, label: 'child', sev: 'urgent', status: 'wait', note: `Похоже, человеку меньше 18${ph?.child ? ' (по фото)' : ''}. Анкету не показываю. ${note}`, propose: 'fake', act: p.rechk ? 'hold_q' : '' });
      urgentList.push({ c: { src: 'nikah' }, label: 'child', note: 'Анкета никаха: похоже, человеку меньше 18' });
    } else if (fake) {
      items.push({ ...base, label: 'fake', sev: 'wait', status: 'wait', note: `Похоже на фейк${p.dup ? ': это фото уже есть на другой анкете' : ': пол в анкете не совпадает с профилем'}. Анкету не показываю, сам не отказываю.`, propose: 'fake', fix: fixRu, act: p.rechk ? 'hold_q' : '' });
    } else if (needFix && (p.fixes >= 2 || askFix)) {
      const label = cs.length ? 'contact' : badPic ? 'photo' : 'other';
      items.push({ ...base, ctx: { ...ctx, ...forWho(p.fixes >= 2 ? 'doubt' : 'contact') }, label, sev: 'wait', status: 'wait', note: p.fixes >= 2 ? `Уже ${p.fixes} правки подряд не помогли. ${note}` : note, propose: 'fix', fix: fixRu, act: p.rechk ? 'hold_q' : '' });
    } else if (needFix) {
      const label = cs.length ? 'contact' : badPic ? 'photo' : 'other';
      items.push({ ...base, label, sev: 'auto', status: 'auto', note: `Вернул на правку: ${clip(fixRu, 200)}`, fix: fixRu, act: 'hold' });
    } else if (v.verdict === 'owner') {
      items.push({ ...base, ctx: { ...ctx, ...forWho('doubt') }, label: 'other', sev: 'wait', status: 'wait', note: note || 'Не уверен, решай ты.', propose: 'ok', act: p.rechk ? 'rechecked' : '' });
    } else if (askOk && !p.rechk) {
      items.push({ ...base, ctx: { ...ctx, ...forWho('clean') }, label: 'ok', sev: 'wait', status: 'wait', note: `Всё по правилам, советую одобрить. ${note}`.trim(), propose: 'ok', act: '' });
    } else {
      items.push({ ...base, label: 'ok', sev: 'auto', status: 'auto', did: p.rechk ? 'passed' : '', note: p.rechk ? 'Перечитал по новым правилам: всё в порядке' : 'Всё по правилам, одобрил', act: p.rechk ? 'rechecked' : 'approve' });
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
  let desk = items.filter((x) => x.ctx?.who === 'desk').length; // those are on the desk of the team, not his
  let waitNew = (saved?.items || []).filter((x) => x.status === 'wait' && x.sev !== 'urgent' && !((x.src === 'nikah' || x.src === 'nikah_rep') && !['fake', 'child'].includes(x.label) && desk-- > 0));
  // a guide or a teacher has applied: at once, not in the digest (02.01.2027, Ильгиз)
  const docs = items.filter((x) => (x.src === 'guide' || x.src === 'teach') && waitNew.some((w) => w.src === x.src));
  if (docs.length) await notify(secret, 'Мухтасиб', `Новая анкета: ${docs.map((x) => `${x.src === 'teach' ? 'учительница' : 'гид'} ${clip(x.ctx.name, 40)}`).join(', ')}. Посмотри документ и реши.`, { agent: 'muhtasib', kind: 'apply', url: '/app/?go=hq' }).catch(() => 0);
  waitNew = waitNew.filter((x) => x.src !== 'guide' && x.src !== 'teach');
  if (waitNew.length) {
    const by = {};
    for (const x of waitNew) { const k = { chat: 'жалобы', dm: 'жалобы', story: 'жалобы', cpost: 'жалобы', upost: 'жалобы', dua: 'жалобы', post: 'посты', nikah_rep: 'жалобы', guide_rep: 'жалобы', nikah: 'анкеты никаха', guide: 'гиды', teach: 'учителя', halal: 'халяль', seek: 'запросы «Ищут»' }[x.src] || 'другое'; by[k] = (by[k] || 0) + 1; }
    await notify(secret, 'Мухтасиб', `Ждут тебя ${waitNew.length}: ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')}.`, { agent: 'muhtasib', kind: 'info', url: '/app/?go=muhtasib' }).catch(() => 0);
  }

  // pushes to the people touched (the whole text is in the app)
  try { out.push(`pushed ${await pushPeople(secret)}`); } catch (e) { out.push(`push error: ${err(e)}`); }

  // nikah profiles must not wait unseen: too long → Хадиджа tells the owner
  try { out.push(await nkWatch(secret, !ai ? `Кончился лимит $${limit} в месяц.` : 'Проверка не проходит.')); } catch (e) { out.push(`nk error: ${err(e)}`); }

  stPatch.spent = { m: month(), usd: Number((money + spent).toFixed(4)) };
  if (!ai && (cases.length || (data.nikah || []).length)) stPatch.err = `лимит $${limit} в месяц исчерпан`;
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
  nikah_ok: ['Никах', 'Твоя анкета одобрена, теперь её видят.'],
  nikah_slow: ['Никах', 'Проверка анкеты займёт чуть дольше обычного.'],
  nikah_help: ['Никах', 'Есть подсказка по твоей анкете. Открой, чтобы прочитать.'],
  nikah_fake: ['Никах', 'Решение по твоей анкете. Открой, чтобы прочитать.'],
  teach_ok: ['Living Muslim', 'Ты проверенная учительница! Открой и создай круг для учениц.'],
  teach_on: ['Living Muslim', 'Ты проверенная учительница! Значок уже на твоём круге.'],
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
