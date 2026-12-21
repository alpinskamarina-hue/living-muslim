// Пауза и выключение помощников Штаба (07.12.2026, supabase/team-pause.sql, макет /mnt/project-files/team-pause/mockup.png).
// hakim_settings.s.pause = { <agent>: { mode: 'pause' | 'off', until: iso | null, at, by, why?, warned? } }.
// mode 'on' + until = the owner switched on an assistant the automatic rules paused: they leave it alone until then.
// While an assistant is paused: api/push-tick.js does not run its cron, api/_aicost.js refuses its model calls and
// api/ask.js refuses its «run now». What it already made (drafts, rooms, journal) stays and its buttons still work.
const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Which sources of the model (aiClient(src)) belong to which assistant. */
export const AGENT_SRC = { hakim: ['hakim', 'blog'], katiba: ['katiba'], amin: ['amin'], khabar: ['khabar'], bashir: ['bashir'], safir: ['safir'], kutubi: ['kutubi'], muallim: ['muallim'], rashid: ['rashid'], muhtasib: ['muhtasib'], khadija: ['hq'], khazin: [] };
export const SRC_AGENT = Object.fromEntries(Object.entries(AGENT_SRC).flatMap(([a, ss]) => ss.map((s) => [s, a])));
/** These watch over safety and money: a pause of at most 7 days, never paused by the automatic rules. */
export const GUARDS = new Set(['hakim', 'muhtasib', 'khadija']);
const SHE = new Set(['khadija', 'katiba']);
const back = (a) => (SHE.has(a) ? 'вернулась' : 'вернулся');
const spent = (a) => (SHE.has(a) ? 'потратила' : 'потратил');
const offed = (a) => (SHE.has(a) ? 'выключена' : 'выключен');
export const NOM = { khadija: 'Хадиджа', hakim: 'Хаким', katiba: 'Марьям Катиба', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', rashid: 'Рашид', muhtasib: 'Мухтасиб', khazin: 'Хазин' };

/** The entry of an assistant if it is paused or off right now, else null. */
export function pausedEntry(S, agent, now = Date.now()) {
  const p = S?.pause?.[agent];
  if (!p || typeof p !== 'object' || p.mode === 'on') return null;
  if (p.mode === 'off') return p;
  if (!p.until) return p;
  return Date.parse(p.until) > now ? p : null;
}
export const isPaused = (S, agent, now) => !!pausedEntry(S, agent, now);

const TZ = 'Europe/Amsterdam';
export const whenRu = (iso) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
/** «на паузе до пт, 12 дек., 09:00» / «на паузе до включения» / «выключен». */
export function pauseText(p) {
  if (!p) return '';
  if (p.mode === 'off') return 'выключен';
  return p.until ? `на паузе до ${whenRu(p.until)}` : 'на паузе до включения';
}

// The settings, cached a little: aiClient asks before every model call.
let cache = { at: 0, S: null };
export async function pauseSettings(secret, { fresh = false } = {}) {
  if (!fresh && cache.S && Date.now() - cache.at < 20000) return cache.S;
  const t = await rpc('lm_hakim_targets', { p_secret: secret }).catch(() => null);
  const S = t?.settings || {};
  cache = { at: Date.now(), S };
  return S;
}

/** Throws «paused» when the source belongs to a paused assistant (used by aiClient before each call). */
export async function guardSrc(src) {
  const agent = SRC_AGENT[src];
  const secret = process.env.PUSH_SECRET;
  if (!agent || !secret) return;
  const S = await pauseSettings(secret).catch(() => null);
  const p = pausedEntry(S, agent);
  if (p) { const e = new Error(`paused: ${NOM[agent] || agent} ${pauseText(p)}`); e.paused = agent; throw e; }
}

/** For api/ask.js: is this assistant paused (fresh read). */
export async function pausedNow(agent) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return null;
  return pausedEntry(await pauseSettings(secret, { fresh: true }).catch(() => ({})), agent);
}

// true when written (before supabase/team-pause.sql is run nothing is written, and nothing is told, so nothing repeats).
const ownerOn = (p, now) => p && p.mode === 'on' && p.until && Date.parse(p.until) > now;
const put = (secret, agent, state, what) => rpc('lm_agent_pause_srv', { p_secret: secret, p_agent: agent, p_state: state, p_what: what || '' }).then((r) => r !== null).catch(() => false);

/**
 * Minute work from api/push-tick.js, before the assistants' crons. t = lm_hakim_targets (phones + settings).
 * Returns the set of paused assistants for this minute and a short log line.
 */
export async function pauseCron(secret, t) {
  const S = t?.settings || {};
  const now = Date.now();
  const out = [];
  const { khRoute } = await import('./_khadija.js');
  const tell = (agent, title, body, kind = 'info') => khRoute(secret, t, title, body, { agent: agent === 'khadija' ? 'hakim' : agent, kind, url: `/hq?agent=${agent}` }).catch(() => 0);
  const pause = { ...(S.pause || {}) };

  for (const [agent, p] of Object.entries(pause)) {
    // Switched off: once a week a quiet line in Хадиджа's digest.
    if (p && p.mode === 'off') {
      if (now - Date.parse(p.reminded || p.at || 0) > 7 * 86400000) {
        if (!(await put(secret, agent, { ...p, reminded: new Date().toISOString() }, ''))) continue;
        const days = Math.round((now - Date.parse(p.at || now)) / 86400000);
        await tell(agent, `${NOM[agent] || agent} · ${offed(agent)}`, `${NOM[agent] || agent} ${offed(agent)} уже ${days} дн. Включить можно в Штабе → Команда.`);
        out.push(`remind ${agent}`);
      }
      continue;
    }
    if (!p || p.mode !== 'pause' || !p.until) continue;
    const left = Date.parse(p.until) - now;
    // Back by itself: Хадиджа says so.
    if (left <= 0) {
      delete pause[agent];
      if (!(await put(secret, agent, null, `${NOM[agent] || agent} ${back(agent)} с паузы сам`))) continue;
      await tell(agent, `${NOM[agent] || agent} · снова работает`, `${NOM[agent] || agent} ${back(agent)} с паузы и снова работает.`);
      out.push(`back ${agent}`);
      continue;
    }
    // A day before the end of a pause longer than a day: «завтра выходит, продлить?».
    const long = Date.parse(p.until) - Date.parse(p.at || p.until) > 26 * 3600000;
    if (long && left < 24 * 3600000 && !p.warned) {
      if (!(await put(secret, agent, { ...p, warned: new Date().toISOString() }, ''))) continue;
      await tell(agent, `${NOM[agent] || agent} · пауза кончается`, `${whenRu(p.until)} ${NOM[agent] || agent} выходит с паузы. Продлить можно в Штабе → Команда.`, 'ask');
      out.push(`warn ${agent}`);
    }
  }

  const auto = S.pause_auto || {};
  // Claude refused for money in the last 10 minutes: everyone but the guards stops until the owner switches them on.
  if (auto.money !== false) {
    const err = await rpc('lm_hakim_ai_err', { p_secret: secret, p_min: 10 }).catch(() => null);
    if (err && err.n > 0) {
      const hit = Object.keys(AGENT_SRC).filter((a) => !GUARDS.has(a) && AGENT_SRC[a].length && !pausedEntry({ pause }, a, now) && !ownerOn(pause[a], now));
      const done = [];
      for (const a of hit) {
        const st = { mode: 'pause', until: null, at: new Date().toISOString(), by: 'auto', why: 'money' };
        if (await put(secret, a, st, `${NOM[a]} на паузе: кончились деньги на ИИ`)) { pause[a] = st; done.push(a); }
      }
      if (done.length) {
        await tell('khazin', 'Хазин · срочно · деньги на ИИ', `Claude отказал: кончились деньги. Поставила на паузу: ${done.map((a) => NOM[a]).join(', ')}. Хаким и Хадиджа работают. Пополни и включи их в Штабе → Команда.`, 'spend');
        out.push(`money ${done.length}`);
      }
    }
  }
  // A daily cap per assistant: over it, a pause until the next UTC midnight.
  const cap = Number(auto.cap || 0);
  if (cap > 0) {
    const spent = (await rpc('lm_agent_spend_today', { p_secret: secret }).catch(() => null)) || {};
    const midnight = new Date(); midnight.setUTCHours(24, 0, 0, 0);
    for (const [a, ss] of Object.entries(AGENT_SRC)) {
      if (GUARDS.has(a) || !ss.length || pausedEntry({ pause }, a, now) || ownerOn(pause[a], now)) continue;
      const usd = ss.reduce((s, x) => s + Number(spent[x] || 0), 0);
      if (usd <= cap) continue;
      const st = { mode: 'pause', until: midnight.toISOString(), at: new Date().toISOString(), by: 'auto', why: 'cap' };
      if (!(await put(secret, a, st, `${NOM[a]} на паузе до утра: за день ${spent(a)} $${usd.toFixed(2)} (предел $${cap})`))) continue;
      pause[a] = st;
      await tell(a, `${NOM[a]} · пауза до утра`, `За сегодня ${NOM[a]} ${spent(a)} на ИИ $${usd.toFixed(2)}, это больше предела $${cap}. Стоит до утра, включить раньше можно в Штабе → Команда.`, 'spend');
      out.push(`cap ${a}`);
    }
  }

  const paused = new Set(Object.keys(AGENT_SRC).filter((a) => pausedEntry({ pause }, a, now)));
  cache = { at: Date.now(), S: { ...S, pause } };
  return { paused, log: [...out, paused.size ? `paused ${[...paused].join(',')}` : ''].filter(Boolean).join('; ') || 'none' };
}
