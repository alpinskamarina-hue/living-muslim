// Доли бюджета у помощников (09.12.2026): asked before every model call (api/_aicost.js) and every Treg call
// (api/_rashid.js, api/_bashir.js). The decision itself is src/kzbudget.js budDecide (shared with Хазин's screen).
// Over the share and the reserve the call throws «budget» (e.budget = assistant): the crons just try again later
// (tomorrow the share is new), the chats tell the owner. Хазин writes one card a day per assistant in «Решить»
// with «Разрешить ещё $X» (src/components/KhazinBudget.tsx). Сафир's video has its own week (safirVideoOk).
import { budDecide, budView, askMore, budUsd, BUD_NAME, autoShares } from '../src/kzbudget.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const URL_ROOM = '/app/?go=khazin&tab=bud';

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

let cache = { at: 0, S: null };
const v0 = (S) => S && S.hired !== false && S.rules?.bud?.on !== false;
/** Today's numbers and the rules, cached 20 seconds (before kz-budget.sql is run: null, nothing is stopped). */
export async function budState(secret, { fresh = false } = {}) {
  if (!fresh && cache.at && Date.now() - cache.at < 20000) return cache.S;
  const S = await rpc('lm_kz_bud_state', { p_secret: secret }).catch(() => null);
  cache = { at: Date.now(), S };
  return S;
}
export const budForget = () => { cache = { at: 0, S: null }; };

const SHE = new Set(['khadija', 'katiba']);
const DAT = { rashid: 'Рашиду', khabar: 'Хабару', hakim: 'Хакиму', learn: '«Обучению»', safir: 'Сафиру', kutubi: 'Кутуби', muallim: 'Муаллиму', amin: 'Амину', bashir: 'Баширу', katiba: 'Катибе', khadija: 'Хадидже', muhtasib: 'Мухтасибу', khazin: 'Хазину', mentor: 'Наставнику' };
async function tellOnce(secret, key, level, title, text, push) {
  const isNew = await rpc('lm_kz_alert', { p_secret: secret, p_key: key, p_level: level, p_title: title, p_text: text, p_st: null }).catch(() => false);
  if (!isNew || !push) return isNew;
  const { notify } = await import('./_hakim.js');
  await notify(secret, level === 'r' ? 'Хазин · срочно' : 'Хазин', `${title}. ${text}`, { url: URL_ROOM, agent: 'khazin', kind: 'spend' }).catch(() => 0);
  return isNew;
}

/** The card in «Решить» for a stop (once a day per assistant; the key carries «Разрешить ещё $X»). */
async function tellStop(secret, S, d) {
  const day = S.day;
  const push = S.rules?.push !== false;
  if (d.why === 'month') {
    const m = new Date().toISOString().slice(0, 7);
    return tellOnce(secret, `bud:month:${m}`, 'r', `Месяц исчерпан: ${budUsd(d.spent)} из ${budUsd(d.cap)}`,
      d.block ? 'До 1-го работает только важное: Хаким, Мухтасиб, Хадиджа и ответы людям в приложении. Плановая работа ждёт и начнётся сама 1-го. Можно добавить к месяцу.' : 'По правилу «Только сообщить» помощники работают дальше.', push);
  }
  if (d.why === 'app') return tellOnce(secret, `bud:app:${day}`, 'y', `ИИ в приложении: ${budUsd(d.spent)} из ${budUsd(d.cap)} за день`, 'По правилу «Ограничить» помощники людей сегодня отвечают «попробуй завтра». Можно разрешить ещё.', push);
  const nm = BUD_NAME[d.a] || d.a;
  const x = askMore(d.share);
  const verb = SHE.has(d.a) ? 'ей' : 'ему';
  return tellOnce(secret, `bud:${d.a}:${day}:${x.toFixed(2)}`, 'y', `${DAT[d.a] || nm} не хватает бюджета на сегодня`,
    `Доля ${budUsd(d.share)} и общий запас ${budUsd(d.reserve)} кончились (потрачено ${budUsd(d.spent)}). ${d.block ? `Работа ждёт до завтра, ${d.extra ? 'это была работа сверх плана (чат или «попросить ещё»)' : 'плановая работа начнётся сама в 00:05'}. Можно разрешить ${verb} ещё ${budUsd(x)} сегодня.` : 'По правилу «Только сообщить» работа идёт дальше.'}`,
    push && d.ask !== false);
}

/** Throws «budget» when the call may not go now. Never throws for its own failures (a broken read lets the call go). */
export async function guardBudget(src, task) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return;
  const S = await budState(secret).catch(() => null);
  if (!S) return;
  const d = budDecide(S, src, task);
  if (!d) return;
  await tellStop(secret, S, d).catch(() => null);
  if (!d.block) return;
  const e = new Error(d.why === 'month'
    ? 'budget: месячный бюджет исчерпан. Работаю снова с 1-го числа или когда Ильгиз добавит к месяцу в Хазине'
    : 'budget: мой бюджет на сегодня кончился. Вернусь завтра или когда Ильгиз разрешит ещё в Хазине');
  e.budget = d.a;
  e.paused = d.a; // the crons treat it like a pause
  throw e;
}

/** Сафир's video of this week: may a video of est dollars be shot? → null or the reason (and a card). */
export async function safirVideoOk(est) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return null;
  const S = await budState(secret, { fresh: true }).catch(() => null);
  if (!S || S.hired === false) return null;
  const v = budView(S);
  if (v.R.on === false) return null;
  if (v.month.pct != null && v.month.pct >= 1 && v.R.m100 !== 'tell') return { why: 'month', text: 'Месячный бюджет исчерпан, видео ждёт 1-го.' };
  if (!(v.vid.cap > 0) || v.vid.spent + Number(est || 0) <= v.vid.cap + 0.001) return null;
  const x = Math.max(5, Math.ceil(Number(est || 0)));
  await tellOnce(secret, `bud:vid:${v.vid.week}:${x}`, 'y', `Видео Сафира: недельный бюджет ${budUsd(v.vid.cap)} кончился`,
    `На этой неделе на видео ушло ${budUsd(v.vid.spent)}, следующий ролик стоит ≈ ${budUsd(est)}. Ролик ждёт следующей недели. Можно разрешить ещё ${budUsd(x)} на эту неделю.`, S.rules?.push !== false).catch(() => null);
  return { why: 'week', text: `Недельный бюджет видео ${budUsd(v.vid.cap)} кончился (ушло ${budUsd(v.vid.spent)}). Ильгиз может разрешить ещё в Хазине.` };
}

/** «Утвердить план» of Сафир: the week's videos are booked; over the week's budget Хазин asks at once. */
export async function safirPlanBooked(week, planned) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return;
  const S = await budState(secret, { fresh: true }).catch(() => null);
  if (!S || S.hired === false) return;
  const v = budView(S);
  if (v.R.on === false || !(v.vid.cap > 0) || Number(planned || 0) <= v.vid.cap) return;
  await tellOnce(secret, `bud:vidplan:${week}`, 'y', `План Сафира: видео ≈ ${budUsd(planned)} при бюджете ${budUsd(v.vid.cap)} в неделю`,
    'Ролики сверх бюджета будут ждать. Можно поднять недельный бюджет видео в Хазине → Бюджет → Правила или снимать дешевле.', S.rules?.push !== false).catch(() => null);
}

/** Hourly from kzWatch: the month's spending for the stop, and on Mondays the shares by last week. */
export async function budHour(secret, monthSpent) {
  const S = await budState(secret, { fresh: true }).catch(() => null);
  if (!S) return 'nosql';
  const m = new Date().toISOString().slice(0, 7);
  const bud = { ...(S.st || {}), month: { m, spent: Math.round(Number(monthSpent || 0) * 100) / 100, at: new Date().toISOString() } };
  const monday = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', weekday: 'short' }).format(new Date()) === 'Mon';
  const wk = S.safir?.week || S.day;
  if ((monday && bud.shares_week !== wk) || (!bud.shares && Number(S.days7) >= 7)) {
    const sh = autoShares(S);
    if (sh) { bud.shares = sh; bud.shares_week = wk; bud.shares_at = new Date().toISOString(); }
  }
  await rpc('lm_kz_alert', { p_secret: secret, p_key: null, p_level: 'i', p_title: '', p_text: '', p_st: { bud } }).catch(() => null);
  // Сафир's approved plan wants more video than the week's budget: tell once a week
  if (v0(S) && Number(S.safir?.planned) > 0) {
    const vv = budView({ ...S, st: bud });
    if (vv.vid.cap > 0 && vv.vid.planned > vv.vid.cap) await safirPlanBooked(vv.vid.week, vv.vid.planned).catch(() => null);
  }
  // 80 % of the month: a warning once
  const v = budView({ ...S, st: bud });
  if (v.R.on !== false && v.R.m80 !== false && v.month.pct != null && v.month.pct >= 0.8 && v.month.pct < 1) {
    await tellOnce(secret, `bud:m80:${m}`, 'y', `Потрачено ${Math.round(v.month.pct * 100)} % месяца: ${budUsd(v.month.spent)} из ${budUsd(v.month.cap)}`,
      'На 100 % встанет всё, кроме важного (Хаким, Мухтасиб, Хадиджа, ответы людям). Можно добавить к месяцу или ничего не делать.', S.rules?.push !== false).catch(() => null);
  }
  budForget();
  return `bud ${v.month.pct != null ? Math.round(v.month.pct * 100) : '?'}%`;
}
