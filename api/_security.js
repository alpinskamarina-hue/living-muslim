// Хаким → «Безопасность» (аудит 09.12.2026, шаг 4).
// - secRound: every round of Hakim (15 min) reads lm_hakim_security (supabase/security-watch.sql) and raises an alarm:
//   a flood of refused requests (a robot or an attack), a burst of new sign-ins, the database filling up.
//   Red alarms go to the owner as «безопасность» through Хадиджа (api/_hakim.js → notify).
// - secOwner (api/ask.js op 'sec', owner only): the numbers for the tab, the state of Vercel Firewall, and two buttons:
//   «Режим атаки» on for an hour / off, and «Заблокировать адрес» (a deny rule in Vercel Firewall, removable there).
//   Uses the owner's Vercel token (VERCEL_TOKEN / VERSEL_TOKEN, the same as api/_task_pr.js).
//
// THE RULE (29.12.2026, «Стратегия» 4.4): robots of AI go through. ChatGPT, Claude, Perplexity and others name us only when
// their robots can read the site, so whoever switches any protection on checks this first:
//   - Vercel Firewall → «AI Bots» stays «Allow» (it is a separate switch from «Bot Protection»);
//   - «Bot Protection» may be «Challenge»: Vercel itself lets verified robots through; «Режим атаки» too;
//   - no rule of our own (deny, challenge, limit) names their User-Agent; robots.txt opens the site to all;
//   - a check of ours (Turnstile) stands only on forms, never on a page.
// Hakim looks every round (aiShut) and raises «sec:aibots», and once a day counts their visits (aiVisits, «sec:aivisits»); scripts/check-nojs.mjs guards robots.txt and vercel.json in the build.
export const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Bingbot', 'Applebot', 'meta-externalagent', 'meta-webindexer', 'ExaSearchBot'];
const SHUT = new Set(['deny', 'challenge', 'rate_limit']);
/** What in the Firewall's settings closes the site to robots of AI: names for people, [] when nothing does. */
export function aiShut(c) {
  const out = [];
  const ai = c?.managedRules?.ai_bots;
  if (ai && ai.active !== false && /"(deny|challenge)"/.test(JSON.stringify(ai))) out.push('AI Bots');
  if (c?.managedRules?.bot_protection?.active && c.managedRules.bot_protection.action === 'deny') out.push('Bot Protection: блок');
  const names = AI_BOTS.map((x) => x.toLowerCase());
  for (const r of c?.rules || []) {
    if (!r.active || !SHUT.has(r.action?.mitigate?.action)) continue;
    const hit = (r.conditionGroup || []).some((g) => (g.conditions || []).some((x) => {
      if (x.neg || !/^(user_agent|bot_name|bot_category)$/.test(x.type)) return false;
      const v = [x.value].flat().join(' ').toLowerCase();
      return names.some((n) => v.includes(n)) || (x.type === 'bot_category' && /(^|\W|_)ai(\W|_|$)/.test(v));
    }));
    if (hit) out.push(`правило «${r.name}»`);
  }
  return out;
}

// «Стратегия» 4.5 (30.12.2026): how often robots of AI come, and a word at once when it is half as often. Vercel counts every
// request by the robot's name, so nothing is stored here. Compared is a USUAL day (the median of 7), not the sum: on 17.12
// they took the whole site in one day (18 000 requests of 25 000 in that week), and a sum would cry wolf a week later.
export const AI_WHO = [
  ['ChatGPT', ['gptbot', 'oai-searchbot', 'chatgpt-user']],
  ['Claude', ['claudebot', 'claude-user', 'claude-searchbot']],
  ['Perplexity', ['perplexitybot', 'perplexity-user']],
];
const mid = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1] || 0;
const DAY = 86400e3;
/** The last 7 full days (UTC) and the 7 before: { usual, before, who: [{ t, n, was, days, wasDays }] }. Throws when Vercel does not answer. */
export async function aiVisits(now = Date.now()) {
  const end = Math.floor(now / DAY) * DAY; const iso = (t) => `${new Date(t).toISOString().slice(0, 19)}Z`;
  const j = await vercel('/v1/observability/metrics', 'POST', {
    metrics: { n: { metric: 'vercel.request.count', aggregation: 'count' } }, scope: { ownerId: TEAM, projectIds: [PROJECT] },
    timeRange: { start: iso(end - 14 * DAY), end: iso(end) }, bucketSeconds: 86400, groupBy: ['botName'],
    filter: `botName:(${AI_WHO.flatMap((w) => w[1]).map((x) => `"${x}"`).join(' or ')})`,
    seriesSelection: { limit: 20, rankBy: [{ metric: 'n', direction: 'desc' }] },
  });
  if (j.na) throw new Error(j.na);
  // One row per robot and day: { timestamp, dimensions: { botName }, values: { n } }. A period Vercel hides from us is not «no visits».
  if (!Array.isArray(j.series) || !j.series.length || j.meta?.excludedIntervals?.length) throw new Error(`Vercel не прислал дни (${Array.isArray(j.series) ? j.series.length : typeof j.series}${j.meta?.excludedIntervals?.length ? ', часть скрыта' : ''})`);
  const all = Array(14).fill(0);
  const who = AI_WHO.map(([t, names]) => {
    const d = Array(14).fill(0);
    for (const g of j.series) if (names.includes(g.dimensions?.botName)) {
      const i = Math.round((Date.parse(g.timestamp) - (end - 14 * DAY)) / DAY); const v = g.values?.n || 0;
      if (i >= 0 && i < 14) { d[i] += v; all[i] += v; }
    }
    const sum = (x) => x.reduce((s, v) => s + v, 0); const seen = (x) => x.filter(Boolean).length;
    return { t, n: sum(d.slice(7)), was: sum(d.slice(0, 7)), days: seen(d.slice(7)), wasDays: seen(d.slice(0, 7)) };
  });
  return { usual: mid(all.slice(7)), before: mid(all.slice(0, 7)), who };
}
/** What got worse, for people: [] when nothing. Under 20 a day before is too few to judge. */
export function aiDrop(v) {
  const out = [];
  if (v.before >= 20 && v.usual <= v.before / 2) out.push(`в обычный день ${v.usual} заходов, неделей раньше было ${v.before}`);
  for (const w of v.who) if (w.wasDays >= 4 && !w.days) out.push(`${w.t} не заходил ни разу за неделю, неделей раньше заходил ${w.wasDays} дн. из 7`);
  return out;
}

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TEAM = 'team_5AeV5NIiQQNi3idPkPxlcqCU';
const PROJECT = 'prj_PK4Ae1JKqTl9THx82rAuYCCUqvsW';
const FW = `https://vercel.com/habibi9/living-muslim/firewall`;

// When Hakim speaks up. A normal day: a few refusals, a handful of new sign-ins an hour, the base around 50 MB of 500.
export const SEC_LIMITS = { denyHour: 200, denyOne: 100, authHour: 30, dbYellow: 6500, dbRed: 7600, aiTool: 120 };

/** Names of the limits, for people. */
export const KIND = {
  guest: 'помощник на лендинге', ai_tool: 'обход лимита помощника', khutba: 'перевод хутбы', translate: 'перевод в чатах',
  remember: 'память помощника', food_text: 'еда по тексту', users: 'новые профили', signups: 'почты с лендинга',
  invest_leads: 'заявки инвесторов', lm_move: 'перенос данных', lm_errors: 'отчёты об ошибках', usage_batches: 'счётчик разделов',
  usage: 'счётчик разделов', circle_post_hits: 'просмотры постов', lm_poster_hits: 'плакаты', lm_ref_hits: 'личные ссылки', mail_prefs: 'согласие на письма',
};

export const isIp = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(String(s)) || /^[0-9a-f:]{3,39}$/i.test(String(s)) && String(s).includes(':');
/** «1.2.3.x» for the screen and pushes: enough to tell addresses apart. */
export const mask = (s) => (isIp(s) ? String(s).replace(/\.\d+$/, '.x').replace(/(:[0-9a-f]*){3}$/i, ':…') : 'аккаунт ' + String(s).slice(0, 6));

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/**
 * One security look for hakimRound. `raise(k, level, row, extra)` and `settle(k)` are Hakim's own (api/_hakim.js).
 * Returns null when security-watch.sql is not run yet.
 */
export async function secRound(secret, raise, settle, now = Date.now()) {
  const s = await rpc('lm_hakim_security', { p_secret: secret }).catch(() => null);
  if (!s) return null;
  const L = SEC_LIMITS;
  const top = (s.top || [])[0];
  const topHour = (s.top || []).find((x) => Date.parse(x.last) >= Date.now() - 2 * 3600e3);
  const who = (x) => (x ? `${KIND[x.kind] || x.kind}, ${mask(x.who)}: ${x.n}` : '');
  if (s.deny_hour > L.denyHour || (topHour && topHour.n > L.denyOne)) {
    await raise('sec:flood', 'red', null, { title: `Всплеск запросов: ${s.deny_hour} отказов лимитов за час`, sample: who(topHour || top), todo: 'Хаким → Безопасность: заблокировать адрес или включить «Режим атаки» на час.' });
  } else if (s.deny_hour < L.denyHour / 4) await settle('sec:flood');
  if (s.new_auth_hour > L.authHour) {
    await raise('sec:signups', 'red', null, { title: `Много новых входов: ${s.new_auth_hour} за час`, sample: `за сутки ${s.new_auth_day}`, todo: 'Похоже на роботов-регистраторов. Хаким → Безопасность: «Режим атаки»; Штаб → Пользователи: посмотреть новых.' });
  } else if (s.new_auth_hour < L.authHour / 2) await settle('sec:signups');
  if (s.db_mb > L.dbYellow) {
    await raise('sec:db', s.db_mb > L.dbRed ? 'red' : 'yellow', null, { title: `База заполнена: ${s.db_mb} МБ из 8192`, sample: `перенос данных: ${s.move_mb} МБ`, todo: 'Supabase → Database → размер таблиц; при 8 ГБ (Pro, Spend Cap включён) база перестаёт сохранять.' });
  } else await settle('sec:db');
  if (s.ai_tool_max > L.aiTool) {
    await raise('sec:ai', 'yellow', null, { title: `Помощник: у одного человека ${s.ai_tool_max} ходов инструментов за день`, todo: 'Похоже на попытку обойти лимит. Хаким → Безопасность.' });
  } else await settle('sec:ai');
  // Robots of AI must go through (the rule at the top of this file). No answer from Vercel: nothing is said either way.
  const c = await vercel(`/v1/security/firewall/config/active?projectId=${PROJECT}`).catch((e) => ({ na: String(e?.message || e) }));
  if (!c.na) {
    const shut = aiShut(c);
    if (shut.length) await raise('sec:aibots', 'yellow', null, { title: 'Роботы ИИ не могут зайти на сайт', sample: `Закрывает: ${shut.join(', ')}`, todo: 'Vercel → Firewall: вернуть «AI Bots» в «Allow» или убрать правило. Иначе ChatGPT и Claude перестанут нас советовать.' });
    else await settle('sec:aibots');
  }
  // Do they come at all: once a day (the rounds of one hour), over the last 7 full days. No answer: nothing is said either way.
  if (new Date(now).getUTCHours() === 4) {
    const v = await aiVisits(now).catch((e) => { console.error('aiVisits', String(e?.message || e).slice(0, 160)); return null; });
    const less = v && aiDrop(v);
    if (less?.length) await raise('sec:aivisits', 'yellow', null, { title: 'Роботы ИИ стали заходить реже', sample: less.join('; '), todo: 'Claude в ближайшем разборе посмотрит, открываются ли им страницы и что меняли на сайте за неделю.' });
    else if (v) await settle('sec:aivisits');
  }
  return s;
}

// ===== the owner's tab =====

const vtok = () => process.env.VERCEL_TOKEN || process.env.VERSEL_TOKEN || '';
async function vercel(path, method = 'GET', body) {
  const tok = vtok();
  if (!tok) return { na: 'нет токена Vercel (VERCEL_TOKEN)' };
  const sep = path.includes('?') ? '&' : '?';
  const r = await fetch(`https://api.vercel.com${path}${sep}teamId=${TEAM}`, {
    method, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { na: `Vercel ответил ${r.status}${j?.error?.message ? `: ${String(j.error.message).slice(0, 120)}` : ''}` };
  return j;
}

async function firewall() {
  const c = await vercel(`/v1/security/firewall/config/active?projectId=${PROJECT}`);
  if (c.na) return { na: c.na, url: FW };
  const p = await vercel(`/v9/projects/${PROJECT}`);
  const am = p?.security?.attackModeEnabled && (!p.security.attackModeActiveUntil || p.security.attackModeActiveUntil > Date.now());
  return {
    bot: c.managedRules?.bot_protection?.active ? c.managedRules.bot_protection.action : 'off',
    ai: aiShut(c),
    rules: (c.rules || []).filter((r) => r.active).map((r) => r.name),
    blocked: (c.rules || []).filter((r) => r.active && String(r.name).startsWith('Блок: ')).length,
    attack: am ? { until: p.security.attackModeActiveUntil || null } : null,
    url: FW,
  };
}

/** api/ask.js op 'sec': { act: 'state' | 'attack' (on: bool) | 'block' (ip) }. Owner only. */
export async function secOwner(res, b, token) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  const act = String(b.act || 'state');
  if (act === 'attack') {
    const on = b.on !== false;
    const r = await vercel('/v1/security/attack-mode', 'POST', { projectId: PROJECT, attackModeEnabled: on, ...(on ? { attackModeActiveUntil: Date.now() + 3600e3 } : {}) });
    if (r.na) return res.status(502).json({ error: r.na, url: FW });
    return res.json({ ok: true, fw: await firewall() });
  }
  if (act === 'block') {
    const ip = String(b.ip || '').trim();
    if (!isIp(ip)) return res.status(400).json({ error: 'Это не адрес: аккаунт закрывается в Штабе → Пользователи.' });
    const r = await vercel(`/v1/security/firewall/config?projectId=${PROJECT}`, 'PATCH', {
      action: 'rules.insert', id: null,
      value: { name: `Блок: ${ip}`, description: `Заблокировал Ильгиз из Хакима ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. ${String(b.why || '').slice(0, 120)}`, active: true,
        conditionGroup: [{ conditions: [{ type: 'ip_address', op: 'eq', value: ip }] }], action: { mitigate: { action: 'deny' } } },
    });
    if (r.na) return res.status(502).json({ error: r.na, url: FW });
    return res.json({ ok: true, fw: await firewall() });
  }
  const [s, fw, bots] = await Promise.all([rpc('lm_admin_security', {}, token).catch(() => null), firewall().catch((e) => ({ na: String(e?.message || e).slice(0, 80), url: FW })), aiVisits().catch((e) => ({ na: String(e?.message || e).slice(0, 80) }))]);
  if (!s) return res.status(503).json({ error: 'nosql' });
  return res.json({ ...s, top: (s.top || []).map((x) => ({ ...x, name: KIND[x.kind] || x.kind, shown: mask(x.who), ip: isIp(x.who) ? x.who : null })), fw, bots, limits: SEC_LIMITS });
}
