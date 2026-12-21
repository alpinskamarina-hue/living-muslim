// Blog under the owner's control (06.12.2026). Not a Vercel function (the name starts with «_»): api/ stays at 12.
// - The project «Living Muslim SEO Geo» puts articles into blog/ru and blog/en on main (blog/README.md).
// - Every 15 minutes (api/push-tick.js) blogCron reads the files from GitHub (the repository is public) into
//   blog_articles (supabase/blog-approve.sql). A new article or a new version waits for the owner; Марьям Катиба
//   sends it to him by a push («Для владельца» → Катиба → «Статьи блога»).
// - «Утвердить» (api/ask.js op 'blog'): on its date at 08:00 Amsterdam Хаким asks Vercel to rebuild the site
//   (VERCEL_TOKEN → Vercel API, or deploy hook BLOG_DEPLOY_HOOK); scripts/blog.mjs puts on the site only approved articles (lm_blog_public).
//   An article approved after its date goes out at once (rebuild right after «Утвердить»).
// - «Поправить»: his words go to the authors through blog/_review.json (.github/workflows/blog-review.yml).
// - Хаким: from 08:20 checks that an approved article is on living-muslim.app, sends it to IndexNow (Bing, Yandex;
//   ChatGPT search and Copilot use Bing), from day 1 asks Google Search Console whether Google has it (URL Inspection,
//   the same Google service account as Analytics), after 3 days without Google sends the sitemap again and tells the
//   owner (Google lets only a person ask to index a page), once a week asks an AI web search the article's question.
import YAML from 'yaml';
import { SONNET, logUsage } from './_route.js';
import { notify } from './_hakim.js';
import { googleToken } from './_ga.js';
import { askTool } from './_tool.js';
import { voiceOwner, voiceOf, needsVoice } from './_voice.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
const HOST = 'living-muslim.app';
const REPO = 'alpinskamarina-hue/living-muslim';
const TZ = 'Europe/Amsterdam';
const GSC_SITE = 'sc-domain:living-muslim.app';
// IndexNow: a public key, the same text is served at /<key>.txt (public/).
export const INDEXNOW_KEY = 'b7e4c1d9a2f84e6b9c3d5a7e1f0b2c48';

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
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ymd = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || '').slice(0, 10));
export const articleUrl = (a) => `${SITE}${a.lang === 'en' ? '/en/blog/' : '/blog/'}${a.slug}/`;
const daysSince = (iso) => (iso ? (Date.now() - Date.parse(iso)) / 86400000 : 0);
const pubOf = (a) => ymd(a.pub || a.date);
const short = (t, n = 60) => { const s = String(t || ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

// ===== the files on GitHub =====

/** Split a markdown file into its YAML head and the text. */
export function parseArticle(raw) {
  const m = String(raw || '').replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return null;
  let fm = {};
  try { fm = YAML.parse(m[1]) || {}; } catch { return null; }
  return { fm, body: m[2] };
}

/** All article files on main: [{lang, slug, path, sha}], and the tree sha of blog/. One API call. */
async function listFiles() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/git/trees/main?recursive=1`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'LivingMuslim-Hakim' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`github ${r.status}`);
  const j = await r.json();
  const tree = (j.tree || []).find((x) => x.path === 'blog')?.sha || '';
  const files = (j.tree || []).filter((x) => x.type === 'blob' && /^blog\/(ru|en)\/[^/_][^/]*\.md$/.test(x.path))
    .map((x) => ({ lang: x.path.split('/')[1], file: x.path.split('/')[2], path: x.path, sha: x.sha }));
  return { tree, files };
}
export async function rawFile(path) {
  const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/${path}`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`raw ${r.status}`);
  return r.text();
}

/** Bring blog_articles in step with main. Reads only files whose sha changed. */
async function sync(secret, have) {
  const { tree, files } = await listFiles();
  if (tree && have.state?.tree === tree) return { same: true };
  const old = new Map((have.list || []).map((a) => [`${a.lang}/${a.path}`, a]));
  const list = [];
  const links = [];
  for (const f of files) {
    const was = old.get(`${f.lang}/${f.path}`);
    if (was && was.sha === f.sha) {
      list.push({ lang: was.lang, slug: was.slug, path: was.path, sha: was.sha, title: was.title, descr: was.descr, date: ymd(was.date), pair: was.pair, words: was.words, draft: was.draft });
      continue;
    }
    const p = parseArticle(await rawFile(f.path).catch(() => ''));
    if (!p) continue;
    const slug = String(p.fm.slug || f.file.replace(/\.md$/, '')).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const d = p.fm.date instanceof Date ? p.fm.date.toISOString().slice(0, 10) : String(p.fm.date || '').slice(0, 10);
    list.push({ lang: f.lang, slug, path: f.path, sha: f.sha, title: String(p.fm.title || ''), descr: String(p.fm.description || ''), date: d,
      pair: String(p.fm.pair || ''), words: p.body.split(/\s+/).filter(Boolean).length, draft: Boolean(p.fm.draft) });
    // «Мнение автора» (17.12.2026): an article written for a question of the week carries `question: <id>`
    if (p.fm.question) links.push({ id: String(p.fm.question).toLowerCase().slice(0, 140), lang: f.lang, slug });
  }
  if (links.length) await rpc('lm_bq_link', { p_secret: secret, p_links: links }).catch(() => null);
  const r = await rpc('lm_blog_sync', { p_secret: secret, p_list: list, p_tree: tree });
  return r || {};
}

// ===== rebuild the site =====

/** Ask Vercel to build main again (production). At most once in 5 minutes.
 *  The Vercel project is not connected to Git, so no deploy hook: VERCEL_TOKEN (made by the owner in Vercel →
 *  Account → Tokens, scope Habibi) creates a production deployment of main through the API. BLOG_DEPLOY_HOOK still works if set. */
const TEAM = 'team_5AeV5NIiQQNi3idPkPxlcqCU';
const PROJECT = 'prj_PK4Ae1JKqTl9THx82rAuYCCUqvsW';
export async function rebuild(secret, why, state) {
  const hook = process.env.BLOG_DEPLOY_HOOK;
  // the owner saved it as VERSEL_TOKEN (06.12); the same key is also VERCEL_BILLING_TOKEN
  const token = process.env.VERCEL_TOKEN || process.env.VERSEL_TOKEN || process.env.VERCEL_BILLING_TOKEN;
  if (!hook && !token) return 'no hook';
  if (state?.deploy_at && Date.now() - Date.parse(state.deploy_at) < 5 * 60000) return 'recent';
  let r;
  if (hook) r = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(15000) }).catch(() => null);
  else {
    r = await fetch(`https://api.vercel.com/v13/deployments?teamId=${TEAM}&forceNew=1`, {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'living-muslim', project: PROJECT, target: 'production', gitSource: { type: 'github', org: 'alpinskamarina-hue', repo: 'living-muslim', ref: 'main' } }),
    }).catch(() => null);
    if (r && !r.ok) console.error('[blog] rebuild', r.status, (await r.text().catch(() => '')).slice(0, 300));
  }
  if (!r?.ok) return `${hook ? 'hook' : 'api'} ${r?.status || 'error'}`;
  await rpc('lm_blog_mark', { p_secret: secret, p_lang: '*', p_slug: 'state', p_patch: { deploy_at: new Date().toISOString(), deploy_why: String(why).slice(0, 200) } }).catch(() => {});
  return 'rebuild';
}

// ===== checks =====

async function isLive(a) {
  const r = await fetch(articleUrl(a), { redirect: 'follow', headers: { 'user-agent': 'LivingMuslim-Hakim' }, signal: AbortSignal.timeout(12000) }).catch(() => null);
  if (!r?.ok) return false;
  const t = await r.text();
  return t.includes('BlogPosting') && !t.includes('class="draftbar"');
}

export async function indexNow(urls) {
  if (!urls.length) return false;
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: urls }),
    signal: AbortSignal.timeout(12000),
  }).catch(() => null);
  return Boolean(r && (r.status === 200 || r.status === 202));
}

export const GSC_SCOPES = ['https://www.googleapis.com/auth/webmasters'];
export async function googleIndexed(tok, url) {
  const r = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ inspectionUrl: url, siteUrl: GSC_SITE, languageCode: 'ru' }), signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`gsc ${r.status} ${(await r.text()).slice(0, 160)}`);
  const s = (await r.json()).inspectionResult?.indexStatusResult || {};
  return { yes: s.verdict === 'PASS', note: String(s.coverageState || s.verdict || '').slice(0, 200) };
}
export async function resubmitSitemap(tok) {
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/sitemaps/${encodeURIComponent(`${SITE}/sitemap.xml`)}`, {
    method: 'PUT', headers: { Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return Boolean(r?.ok);
}

/** Ask an AI web search the article's question; is living-muslim.app among the sources? */
async function aiSees(client, a) {
  const q = a.lang === 'en' ? `${a.title}` : `${a.title}`;
  const r = await client.messages.create({
    task: 'hakim.blog', model: SONNET, max_tokens: 700,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }],
    messages: [{ role: 'user', content: `${q}\n\n${a.lang === 'en' ? 'Answer briefly using a web search.' : 'Ответь кратко, найди ответ в интернете.'}` }],
  });
  logUsage('blog-ai-check', SONNET, r.usage);
  const urls = [];
  for (const c of r.content || []) {
    if (c.type === 'web_search_tool_result' && Array.isArray(c.content)) for (const x of c.content) if (x.url) urls.push(x.url);
    if (c.type === 'text') for (const ci of c.citations || []) if (ci.url) urls.push(ci.url);
  }
  const ours = urls.filter((u) => u.includes(HOST));
  return { yes: ours.length > 0, note: ours.length ? `нашёл: ${ours[0]}` : `источники: ${[...new Set(urls.map((u) => { try { return new URL(u).host; } catch { return ''; } }))].filter(Boolean).slice(0, 4).join(', ') || 'нет'}` };
}

// ===== the cron =====

/** Minute cron from api/push-tick.js. Works at mm%15 == 4 (sync, publication, checks); light otherwise. */
export async function blogCron(secret, client, oidc, { force = false } = {}) {
  const a = amsterdam();
  if (!force && a.mm % 15 !== 4) return 'skip';
  const out = [];
  let have = await rpc('lm_blog_cron', { p_secret: secret });
  if (!have) return 'no secret';
  // 1) files → table
  try {
    const s = await sync(secret, have);
    if (!s.same) { out.push(`sync ${JSON.stringify(s)}`); have = await rpc('lm_blog_cron', { p_secret: secret }); }
  } catch (e) { out.push(`sync error: ${String(e?.message || e).slice(0, 80)}`); }
  const today = ymd(have.today);
  const list = have.list || [];
  const mark = (x, p) => rpc('lm_blog_mark', { p_secret: secret, p_lang: x.lang, p_slug: x.slug, p_patch: p }).catch(() => false);
  const night = a.hh >= 22 || a.hh < 7;

  // 2) Katiba: a new article (or a new version) waits for the owner. Not at night; the pair goes as one push.
  if (!night) {
    const waiting = list.filter((x) => x.status === 'pending' && x.asked_pushed !== x.sha);
    if (waiting.length) {
      const first = waiting.find((x) => x.lang === 'ru') || waiting[0];
      const when = pubOf(first) === addDays(today, 1) ? 'на завтра' : pubOf(first) === today ? 'на сегодня' : `на ${pubOf(first).slice(8, 10)}.${pubOf(first).slice(5, 7)}`;
      const again = (first.history || []).some((h) => h.act === 'version');
      // a new article without his words waits for his voice first (17.12.2026)
      const voices = await rpc('lm_bq_cron', { p_secret: secret }).catch(() => null);
      const noVoice = voices && needsVoice(first) && voiceOf(voices, first)?.vst !== 'ok';
      const body = noVoice ? `статья ${when} ждёт твой голос: «${short(first.title)}». Скажи своё мнение за 1–2 минуты` : waiting.length > 2 ? `Статей ждут тебя: ${waiting.length}. Первая ${when}: «${short(first.title)}»` : `${again ? 'Исправленная статья' : 'Статья'} ${when} ждёт тебя: «${short(first.title)}»`;
      const n = await notify(secret, 'Марьям Катиба', `Ильгиз, ${body}.`, { url: '/app/?go=katiba&blog=1', agent: 'katiba', kind: 'ask' }).catch(() => 0);
      if (n) for (const x of waiting) await mark(x, { asked_pushed: x.sha });
      out.push(`asked ${waiting.length}`);
    }
  }

  // 3) 07:00: tomorrow's article is not approved → it will not go out.
  if (a.hh === 7 && a.mm < 15) {
    const tm = addDays(today, 1);
    const open = list.filter((x) => pubOf(x) === tm && (x.status === 'pending' || x.status === 'fix') && ymd(x.tmr_pushed) !== today);
    if (open.length) {
      const f = open.find((x) => x.lang === 'ru') || open[0];
      await notify(secret, 'Хаким', `Завтра статья не выйдет: «${short(f.title)}» ${f.status === 'fix' ? 'ещё на правке у авторов' : 'ещё не утверждена'}. Открыть?`, { url: '/app/?go=katiba&blog=1', agent: 'hakim', kind: 'ask' }).catch(() => 0);
      for (const x of open) await mark(x, { tmr_pushed: today });
      out.push(`tmr ${open.length}`);
    }
  }

  // 4) From 07:45 (round at 07:49, site rebuilt by ~07:52): approved articles of today (or late ones) — on the site
  //    already? If not, rebuild the site.
  if ((a.hh >= 8 || (a.hh === 7 && a.mm >= 45)) && a.hh < 22) {
    const due = list.filter((x) => x.status === 'approved' && !x.live_at && pubOf(x) <= today && pubOf(x) >= addDays(today, -14)).slice(0, 8);
    const fresh = []; const missing = [];
    for (const x of due) ((await isLive(x)) ? fresh : missing).push(x);
    for (const x of fresh) await mark(x, { live_at: new Date().toISOString() });
    if (fresh.length) {
      const ok = await indexNow(fresh.map(articleUrl).concat(`${SITE}/sitemap.xml`));
      if (ok) for (const x of fresh) await mark(x, { indexnow_at: new Date().toISOString() });
      out.push(`live ${fresh.length}${ok ? ' indexnow' : ''}`);
    }
    if (missing.length) {
      const st = have.state || {};
      const since = st.deploy_at ? Date.parse(st.deploy_at) : 0;
      const builtToday = st.deploy_at && amsterdam(new Date(st.deploy_at)).day === today;
      // once in the morning, then again only if 40 minutes passed and it is still not there (until noon)
      if (!builtToday || (Date.now() - since > 40 * 60000 && a.hh < 12)) out.push(await rebuild(secret, `статьи дня: ${missing.map((x) => x.slug).join(', ')}`, st));
      if (a.hh > 9 || (a.hh === 9 && a.mm >= 15)) {
        for (const x of missing.filter((y) => pubOf(y) === today && ymd(y.late_pushed) !== today)) {
          await notify(secret, 'Хаким', `Статья «${short(x.title)}» утверждена, но на сайте её нет. Разбираюсь, отчёт для Claude в «Хаким → Блог».`, { agent: 'hakim', kind: 'info' }).catch(() => 0);
          await mark(x, { late_pushed: today });
        }
      }
    }
    // legacy articles approved automatically: mark them live quietly
    for (const x of list.filter((y) => y.status === 'approved' && !y.live_at && pubOf(y) < addDays(today, -14)).slice(0, 4)) if (await isLive(x)) await mark(x, { live_at: x.date });
  }

  // 6) Google, from 10:00, once a day per article, for 30 days after it went out.
  if (oidc && a.hh >= 10 && a.hh < 21) {
    const need = list.filter((x) => x.live_at && x.google !== 'yes' && daysSince(x.live_at) >= 0.5 && daysSince(x.live_at) < 30 && (!x.google_at || daysSince(x.google_at) >= 0.9)).slice(0, 3);
    if (need.length) {
      try {
        const tok = await googleToken(oidc, GSC_SCOPES);
        for (const x of need) {
          try {
            const g = await googleIndexed(tok, articleUrl(x));
            await mark(x, { google: g.yes ? 'yes' : 'no', google_note: g.note });
            if (!g.yes && daysSince(x.live_at) >= 3 && !x.sitemap_at) {
              const ok = await resubmitSitemap(tok);
              await mark(x, { sitemap_at: new Date().toISOString() });
              await notify(secret, 'Хаким', `«${short(x.title)}» 3 дня нет в Google. ${ok ? 'Карту сайта отправил заново. ' : ''}Нажми «Запросить в Google» в «Хаким → Блог».`, { agent: 'hakim', kind: 'ask' }).catch(() => 0);
            }
          } catch (e) { await mark(x, { google: 'err', google_note: String(e?.message || e).slice(0, 200) }); }
        }
        out.push(`google ${need.length}`);
      } catch (e) { out.push(`google token: ${String(e?.message || e).slice(0, 80)}`); }
    }
  }

  // 7) AI search, once a week per article (from day 3), at most 2 per round, in the daytime.
  if (client && a.hh >= 11 && a.hh < 20) {
    const need = list.filter((x) => x.live_at && daysSince(x.live_at) >= 3 && daysSince(x.live_at) < 120 && (!x.ai_at || daysSince(x.ai_at) >= 7)).slice(0, 2);
    for (const x of need) {
      try { const r = await aiSees(client, x); await mark(x, { ai: r.yes ? 'yes' : 'no', ai_note: r.note }); }
      catch (e) { await mark(x, { ai: 'err', ai_note: String(e?.message || e).slice(0, 200) }); }
    }
    if (need.length) out.push(`ai ${need.length}`);
  }
  return out.join('; ') || 'ok';
}

/** A line for Хаким's morning summary. */
export function blogLine(have) {
  if (!have) return null;
  const today = ymd(have.today);
  const list = have.list || [];
  const live = list.filter((x) => x.live_at);
  const recent = live.filter((x) => daysSince(x.live_at) < 30);
  return {
    today: list.filter((x) => pubOf(x) === today).map((x) => ({ title: x.title, lang: x.lang, status: x.status, live: Boolean(x.live_at) })),
    tomorrow: list.filter((x) => pubOf(x) === addDays(today, 1)).map((x) => ({ title: x.title, lang: x.lang, status: x.status })),
    waiting_owner: list.filter((x) => x.status === 'pending').length,
    on_fix: list.filter((x) => x.status === 'fix').length,
    in_google_30d: `${recent.filter((x) => x.google === 'yes').length} из ${recent.length}`,
    not_in_google_3d: recent.filter((x) => x.google === 'no' && daysSince(x.live_at) >= 3).map((x) => x.title),
  };
}

// ===== the owner (api/ask.js op 'blog') =====

const NOTE_TOOL = {
  name: 'save_note',
  description: 'Save the owner\'s corrections for the authors.',
  input_schema: { type: 'object', properties: {
    points: { type: 'array', items: { type: 'string' }, description: 'Each correction as a short clear instruction in Russian, in his words, nothing added' },
    reply: { type: 'string', description: 'One warm line to him in Russian (Марьям Катиба, «ты»)' },
  }, required: ['points', 'reply'] },
};

/** «Поправить»: turn his spoken words into clear points for the authors. */
async function tidyNote(client, a, words) {
  if (!client) return { points: [words], reply: '' };
  try {
    const r = await askTool(client, {
      task: 'hakim.blog', model: SONNET, max_tokens: 600,
      system: 'You are Марьям Катиба, the writer of Living Muslim. The owner, Ильгиз, read a draft article of the blog and says what to change. Turn his words (often spoken, with filler) into short clear points for the authors. Keep his meaning exactly, add nothing of your own.',
      tools: [NOTE_TOOL],
      messages: [{ role: 'user', content: `Article: «${a.title}» (${a.lang}).\nHis words: «${String(words).slice(0, 1500)}»` }],
    }, 'save_note');
    logUsage('blog-note', SONNET, r.usage);
    const u = r.content.find((c) => c.type === 'tool_use')?.input;
    const points = (u?.points || []).map((p) => String(p).trim()).filter(Boolean).slice(0, 12);
    return points.length ? { points, reply: String(u.reply || '').slice(0, 200) } : { points: [words], reply: '' };
  } catch { return { points: [words], reply: '' }; }
}

export async function blogOwner(res, b, token, client, secret, oidc) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  if (/^(vq_|voice)/.test(String(b.act || ''))) {
    if (b.act !== 'voice_ok' || !secret) return voiceOwner(res, b, token, client);
    // «Так оставить» on an article that is already on the site: rebuild now, so «Мнение автора» appears in it (20.12)
    let got = [502, { error: 'server' }];
    await voiceOwner({ status: (c) => ({ json: (j) => { got = [c, j]; } }) }, b, token, client);
    const [c, j] = got;
    const v = j?.v;
    if (c === 200 && v?.vst === 'ok') {
      const all = await rpc('lm_blog_admin', {}, token).catch(() => null);
      const today = ymd(all?.today || new Date().toISOString());
      const live = (all?.list || []).some((x) => x.status === 'approved' && (x.live_at || pubOf(x) <= today)
        && (x.slug === v.slug || x.slug === v.slug_en || v.id === `a-${x.slug}` || v.id === `a-${x.pair}`));
      if (live) j.built = await rebuild(secret, 'мнение автора', all?.state).catch(() => 'error');
    }
    return res.status(c).json(j);
  }
  const lang = b.lang === 'en' ? 'en' : 'ru';
  const slug = String(b.slug || '').slice(0, 120);
  try {
    if (b.act === 'get') {
      const all = await rpc('lm_blog_admin', {}, token);
      const a = (all?.list || []).find((x) => x.lang === lang && x.slug === slug);
      if (!a) return res.status(404).json({ error: 'none' });
      const p = parseArticle(await rawFile(a.path));
      return res.status(200).json({ fm: p?.fm || {}, body: p?.body || '' });
    }
    if (['approve', 'skip', 'back', 'move', 'fix'].includes(b.act)) {
      // the pair on the other language goes with it unless he asks for one language only
      const all = await rpc('lm_blog_admin', {}, token);
      const list = all?.list || [];
      const a = list.find((x) => x.lang === lang && x.slug === slug);
      if (!a) return res.status(404).json({ error: 'none' });
      const pair = b.one ? null : list.find((x) => x.lang !== lang && (x.slug === a.pair || x.pair === a.slug));
      if (b.act === 'approve' && needsVoice(a)) {
        // Ильгиз 17.12: a new article does not go out without «Мнение автора»
        const vs = await rpc('lm_bq_cron', { p_secret: secret }).catch(() => null);
        const ru = a.lang === 'ru' ? a : pair?.lang === 'ru' ? pair : a;
        if (vs && voiceOf(vs, ru)?.vst !== 'ok' && voiceOf(vs, a)?.vst !== 'ok') return res.status(200).json({ r: 'voice' });
      }
      let note = ''; let reply = '';
      let pairNote = '';
      if (b.act === 'fix' && b.raw) {
        // Рашид's notes are already clear points (08.12): no rewording, and the pair gets its own review, not this one
        note = String(b.note || '').trim().slice(0, 2000);
        pairNote = String(b.pair_note || '').trim().slice(0, 2000)
          || (note ? `Замечания были к статье-паре на другом языке (${a.lang.toUpperCase()}, ${a.slug}). Исправьте здесь то же самое по смыслу, где это применимо:\n${note}`.slice(0, 2000) : '');
      } else if (b.act === 'fix') {
        const t = await tidyNote(client, a, String(b.note || '').trim());
        note = t.points.map((p, i) => `${i + 1}. ${p}`).join('\n'); reply = t.reply;
      }
      const args = (x, n) => ({ p_lang: x.lang, p_slug: x.slug, p_act: b.act, p_note: n || String(b.note || '').slice(0, 500), p_date: b.date || null });
      const r1 = await rpc('lm_blog_decide', args(a, note), token);
      const r2 = pair ? await rpc('lm_blog_decide', args(pair, pairNote || note), token).catch(() => null) : null;
      let built = '';
      if (b.act === 'approve' && secret) {
        const today = ymd(r1?.today);
        if (pubOf(r1?.a || a) <= today && !(r1?.a || a).live_at) {
          built = await rebuild(secret, `утверждена «${a.title}»`, all.state).catch(() => 'error');
        }
      }
      return res.status(200).json({ r: r1?.r, a: r1?.a, pair: r2?.a || null, note, reply, built });
    }
    if (b.act === 'check' && secret) {
      return res.status(200).json({ r: await blogCron(secret, client, oidc || null, { force: true }) });
    }
  } catch (e) {
    console.error('blog owner', e?.message);
    return res.status(502).json({ error: 'server' });
  }
  return res.status(400).json({ error: 'act' });
}
