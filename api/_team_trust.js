// «Доверие по риску» (20.12.2026, шаг 2 плана «Почему буксуют помощники Штаба», макет /mnt/project-files/team-trust
// утверждён Ильгизом). What people see and what is easy to take back goes out by itself, every 5 minutes from
// api/_links.js; what needs his word or money waits as before.
//   Сафир  — a Telegram post of the approved plan (status «script», text ready) goes out at its time; 30 minutes before it
//            is in «Выйдет само» with «Остановить»; at night (22:00–07:00 Amsterdam) it moves to 07:30; 3 a day at most.
//            A small typo fix of a published post is applied at once (api/_hands.js safir_out_fix).
//   Рашид  — his weekly tasks for the team are sent without «Поставить» (inside the team, people do not see them).
//   Башир  — drafts older than 3 days go to the archive (too late to answer).
//   Катиба — her «Сама до 12:00» stays; what came out today is written to the journal with «Снять».
//   Хабар  — his own level «После Рашида» (api/_trust.js), the journal gets «Снять» for what went out by itself.
// Everything that went out is in the journal (supabase/team-hands.sql + team-trust.sql) with «Снять» / «Откатить» 24 h.
// Trust goes down by itself: 2 «Снять» / «Откатить» of one kind in 7 days → that kind waits for the owner again.
import { tasksPatch } from './_tasks_db.js';
import { SVC, svcRpc, svcUse } from './_svc_owner.js';
import { notify } from './_hakim.js';
import { amsterdam, amsAt } from './_safir.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args, token) {
  if (token === SVC) return svcRpc(fn, args);
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 160)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const clip = (s, n) => String(s ?? '').trim().slice(0, n);
const H = 3600000;

/** The kinds of trust; on unless the owner switched it off (the mockup's «советую»). Same in src/hands.ts TRUST. */
export const TRUST = {
  safir_tg: { agent: 'safir', ru: 'Пост в Telegram-канал из утверждённого плана', kinds: ['safir_auto'] },
  safir_typo: { agent: 'safir', ru: 'Исправить опечатку в вышедшем посте', kinds: ['safir_typo'] },
  rashid_week: { agent: 'rashid', ru: 'Недельные задачи команде без «Поставить»', kinds: ['rashid_week'] },
  bashir_old: { agent: 'bashir', ru: 'Черновики старше 3 дней сами в архив', kinds: ['bashir_old'] },
};
export const trustOn = (cfg, k) => !cfg?.trust?.all_off && cfg?.trust?.[k] !== false;
export const MAX_DAY = 3;
const AHEAD = 35 * 60000;

/** Is this a typo fix (a small change), not a new text? Up to 12 characters, or 3% of a long text (at most 40). */
export function smallFix(a, b) {
  const x = String(a || ''), y = String(b || '');
  if (!x || !y) return false;
  let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
  let j = 0; while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++;
  const changed = Math.max(x.length - i - j, y.length - i - j);
  return changed <= Math.max(12, Math.min(40, Math.round(x.length * 0.03)));
}

/** When a Сафир post goes out by itself (ms), 0 if it waits for the owner. The same rules as src/hands.ts sfAutoAt. */
export function sfAutoAt(x, cfg, now = Date.now()) {
  if (!trustOn(cfg, 'safir_tg') || x.kind !== 'tg' || x.status !== 'script' || !String(x.script?.text || '').trim()) return 0;
  if ((cfg?.trust?.stop_ids || []).includes(x.id)) return 0;
  const at = Date.parse(x.at || '');
  if (!Number.isFinite(at) || at < now - 6 * H) return 0; // an old one waits for the owner
  return nightMove(Math.max(at, now));
}
/** 22:00–07:00 Amsterdam → 07:30 of the morning. */
export function nightMove(ms) {
  const a = amsterdam(new Date(ms));
  if (a.hh >= 7 && a.hh < 22) return ms;
  const day = a.hh >= 22 ? new Date(Date.parse(`${a.day}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : a.day;
  return amsAt(day, 7, 30).getTime();
}

async function journal(secret, a) { return rpc('lm_team_act_add', { p_secret: secret, p_a: a }).catch(() => null); }

/** Every 5 minutes (api/_links.js). */
export async function teamTrustTick(secret) {
  svcUse(secret);
  const Hs = await rpc('lm_team_hands', { p_secret: secret }).catch(() => null);
  if (!Hs) return 'trust: no sql';
  const cfg = Hs.cfg || {};
  if (cfg.trust?.all_off) return 'trust: all off';
  const out = [];
  const now = Date.now();
  const iso = new Date().toISOString();

  // ----- Сафир: Telegram posts of the plan -----
  if (trustOn(cfg, 'safir_tg')) {
    const sd = await rpc('lm_safir_data', { p_secret: secret }).catch(() => null);
    if (sd?.cfg?.hired && !sd.cfg.off) {
      const today = amsterdam().day;
      const done = (sd.items || []).filter((x) => x.script?.auto && amsterdam(new Date(x.script.auto)).day === today).length;
      let left = MAX_DAY - done;
      for (const x of (sd.items || []).filter((y) => sfAutoAt(y, cfg, now)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
        const at = sfAutoAt(x, cfg, now);
        if (at > now + AHEAD || left <= 0) continue;
        await rpc('lm_safir_srv', { p_secret: secret, p_upd: [{ id: x.id, patch: { status: 'sched', at: new Date(at).toISOString(), script: { auto: iso } } }] });
        left--;
        await journal(secret, { agent: 'safir', kind: 'safir_auto', key: `safir_auto:${x.id}`, title: `Вышел сам: Telegram «${clip(x.topic, 90)}»`, data: { id: x.id, at: new Date(at).toISOString() }, undo: { fn: 'safir_unpub', id: x.id } });
        out.push(`safir ${x.id}`);
      }
    }
  }
  // ----- Рашид: the weekly tasks for the team -----
  if (trustOn(cfg, 'rashid_week')) {
    const view = await rpc('lm_rashid_state', { p_days: 1 }, SVC).catch(() => null);
    const list = view?.tasks?.list || [];
    const due = view?.cfg?.hired ? list.filter((y) => y.st === 'new' && Date.parse(y.at || 0) < now - 30 * 60000) : [];
    if (due.length) {
      const ids = new Set(due.map((y) => y.id));
      await tasksPatch(Object.fromEntries([...ids].map((id) => [id, { st: 'ok', sent: iso }])), { by: 'Рашид · доверие', secret });
      for (const y of due) await journal(secret, { agent: 'rashid', kind: 'rashid_week', key: `rashid_week:${y.id}`, task: y.id, title: `Отправил задачу ${y.to === 'blog' ? 'авторам блога' : 'команде'}: «${clip(y.t, 100)}»`, data: { task: y.id }, undo: { fn: 'task', id: y.id, patch: { st: 'new', sent: null } } });
      out.push(`rashid ${due.length}`);
    }
  }
  // ----- Башир: old drafts to the archive -----
  if (trustOn(cfg, 'bashir_old')) {
    const st = await rpc('lm_bashir_state', { p_days: 30 }, SVC).catch(() => null);
    const old = (st?.items || []).filter((x) => x.status === 'draft' && Date.parse(x.created || 0) < now - 3 * 86400000).slice(0, 40);
    const ids = [];
    for (const x of old) { const r = await rpc('lm_bashir_act', { p_id: x.id, p_act: 'skip', p_mode: null }, SVC).catch(() => null); if (r?.r === 'ok') ids.push(x.id); }
    if (ids.length) {
      await journal(secret, { agent: 'bashir', kind: 'bashir_old', key: `bashir_old:${iso.slice(0, 16)}`, title: `Убрал в архив старых черновиков: ${ids.length} (старше 3 дней)`, data: { ids }, undo: { fn: 'bashir_back', ids } });
      out.push(`bashir ${ids.length}`);
    }
  }
  // ----- Катиба and Хабар: what came out by itself today goes to the journal with «Снять» -----
  const kt = await rpc('lm_katiba_list', { p_days: 1 }, SVC).catch(() => null);
  const today = amsterdam().day;
  for (const x of (kt?.drafts || []).filter((y) => y.status === 'published' && y.day === today && y.post_id)) {
    await journal(secret, { agent: 'katiba', kind: 'katiba_pub', key: `katiba_pub:${x.id}`, title: `Вышел пост в главный круг: «${clip(String(x.body || '').split('\n')[0], 90)}»`, data: { id: x.id }, undo: { fn: 'katiba_unpub', id: x.id } });
  }
  // ----- trust goes down: 2 taken back of one kind in 7 days -----
  const recent = await rpc('lm_team_acts_recent', { p_secret: secret, p_days: 7 }).catch(() => null);
  if (Array.isArray(recent)) {
    const tr = { ...(cfg.trust || {}) };
    let changed = false;
    for (const [k, t] of Object.entries(TRUST)) {
      if (!trustOn(cfg, k)) continue;
      const back = recent.filter((a) => t.kinds.includes(a.kind) && a.status === 'undone' && !(tr.back?.[k]?.at && Date.parse(a.at) < Date.parse(tr.back[k].at)) && !(tr.up?.[k] && Date.parse(a.at) < Date.parse(tr.up[k])));
      if (back.length < 2) continue;
      const why = back.map((a) => String(a.note || '').replace(/^Откатил Ильгиз:?\s*/, '')).filter(Boolean).slice(0, 2).join('; ');
      tr[k] = false; tr.back = { ...(tr.back || {}), [k]: { at: iso, why: why || `ты снял ${back.length} за неделю` } };
      changed = true;
      await notify(secret, 'Доверие снижено', `${t.ru}: за неделю ты снял ${back.length}. Пока снова спрашиваю тебя. Вернуть можно в Штаб → Команда → Доверие.`, { agent: t.agent, kind: 'ask', url: '/hq?trust=1' }).catch(() => 0);
      out.push(`down ${k}`);
    }
    if (changed) await rpc('lm_team_hands_srv_set', { p_secret: secret, p_cfg: { trust: tr } });
  }
  return `trust: ${out.join(', ') || 'none'}`;
}

/** Journal lines for Хабар's news that went out by themselves (api/_trust.js after lm_khabar_auto). */
export async function khabarOutJournal(secret, items) {
  for (const x of items) await journal(secret, { agent: 'khabar', kind: 'khabar_pub', key: `khabar_pub:${x.id}`, title: `Вышла сама новость: «${clip(String(x.body || '').split('\n')[0], 90)}»`, data: { id: x.id }, undo: { fn: 'khabar_unpub', id: x.id } });
}
