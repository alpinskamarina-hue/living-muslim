// Хаким → «Оплаты» (06.12.2026): how much money each paid service has left, what it spends this month, the next
// charge and when the money runs out. One picture a day at 06:30 Amsterdam (before the morning summary) and when the
// owner presses «Обновить»; saved in hakim_billing (supabase/billing.sql). A push only when something turns yellow or
// red (once per change), a reminder before Vercel charges the card, and at once when Claude refuses for money
// (that one comes from the 15-minute round in api/_hakim.js).
// Where the numbers come from:
//  - Vercel Pro: GET /v1/billing/charges with VERCEL_BILLING_TOKEN (a token the owner made himself, read-only use);
//  - Vercel AI Gateway: GET ai-gateway.vercel.sh/v1/credits with the function's OIDC token, no key;
//  - Claude: every answer is counted (api/_aicost.js) minus the owner's last «Я пополнил» / «Сейчас там $X»;
//  - Google Maps: the €10 budget publishes its spend to Pub/Sub topic lm-billing; Hakim pulls subscription
//    lm-billing-hakim as ga-reader (the same OIDC sign-in as Google Analytics), no key;
//  - Treg: the owner's last «Сейчас там $X» (Treg has no balance API we can reach);
//  - Supabase Pro: database and files size by SQL; Brevo Free: letters today; the domain: Hakim's domain check.
import { googleToken } from './_ga.js';
import { notify } from './_hakim.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const TZ = 'Europe/Amsterdam';
const TEAM = 'team_5AeV5NIiQQNi3idPkPxlcqCU';
const GCP = 'project-87a23447-9ec2-4a09-a81';
const SUB = 'lm-billing-hakim';
const VERCEL_PLAN = 20;      // Pro, $ a month
const VERCEL_INCLUDED = 20;  // usage included in Pro, $ a month
const GB = 1024 ** 3;
const DB_LIMIT = 8 * GB, FILES_LIMIT = 100 * GB, MAIL_DAY = 300; // Supabase Pro since 24.12.2026 (in the organization Veksa, Spend Cap on)

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const T15 = () => AbortSignal.timeout(15000);
const money = (n, cur = '$') => `${cur}${(Math.round(n * 100) / 100).toFixed(2).replace('.', ',')}`;
const ddmm = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(d);
const ddmmyyyy = (d) => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
const amsDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

function month(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const days = Math.round((next - start) / 86400000);
  return { start, next, days, elapsed: Math.max(1, (now - start) / 86400000) };
}

// ===== Vercel =====

const VNAME = [
  [/build/i, 'Сборки сайта'], [/deployment storage/i, 'Хранение выкладок'], [/function|fluid|invocation|cpu|memory/i, 'Работа функций (ИИ, пуши, Хаким)'],
  [/cdn|data transfer|origin|edge request|isr/i, 'Трафик и запросы'], [/observability|log/i, 'Журналы'], [/blob/i, 'Хранение файлов'], [/gateway/i, 'AI Gateway'],
];
const vname = (s) => (VNAME.find(([re]) => re.test(s)) || [null, s])[1];
const field = (o, k) => o[k] ?? o[k[0].toLowerCase() + k.slice(1)];

export async function vercelBill(now = new Date()) {
  const tok = process.env.VERCEL_BILLING_TOKEN;
  if (!tok) return { na: 'нет токена VERCEL_BILLING_TOKEN' };
  // Vercel's billing period is not the calendar month (Habibi: from the 2nd, 08:00 UTC): ask 35 days back and keep the
  // newest period. Usage covered by the $20 included in Pro comes with BilledCost 0 and its list price in EffectiveCost.
  const from = new Date(now.getTime() - 35 * 86400000);
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const url = `https://api.vercel.com/v1/billing/charges?teamId=${TEAM}&from=${from.toISOString()}&to=${to.toISOString()}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${tok}` }, signal: T15() });
  if (r.status === 401 || r.status === 403) return { na: `Vercel не принял токен (${r.status})` };
  if (!r.ok) return { na: `Vercel ответил ${r.status}` };
  const recs = [];
  for (const line of (await r.text()).split('\n')) {
    if (!line.trim()) continue;
    try { recs.push(JSON.parse(line)); } catch { /* a broken line */ }
  }
  const periods = recs.map((o) => String(field(o, 'BillingPeriodStart') || '')).filter(Boolean).sort();
  const ps = periods[periods.length - 1];
  if (!ps) return { na: 'Vercel не прислал расходов за этот период' };
  const pe = String(field(recs.find((o) => field(o, 'BillingPeriodStart') === ps), 'BillingPeriodEnd'));
  let plan = 0, usage = 0, billed = 0, last = Date.parse(ps);
  const by = {}, days = {};
  for (const o of recs) {
    if (field(o, 'BillingPeriodStart') !== ps) continue;
    const svc = String(field(o, 'ServiceName') || '');
    const b = Number(field(o, 'BilledCost')) || 0, e = Number(field(o, 'EffectiveCost')) || 0;
    const st = field(o, 'ChargePeriodStart'), en = field(o, 'ChargePeriodEnd');
    if (/^(pro|hobby|enterprise)$|plan|seat|subscription/i.test(svc)) { plan += b; continue; }
    usage += e; billed += b;
    const n = vname(svc); by[n] = (by[n] || 0) + e;
    if (st) { const d = String(st).slice(0, 10); days[d] = (days[d] || 0) + e; }
    if (en && Date.parse(en) > last) last = Date.parse(en);
  }
  const start = Date.parse(ps), end = Date.parse(pe);
  const span = Math.max(1, (end - start) / 86400000);
  const elapsed = Math.max(1, (Math.min(last, now.getTime()) - start) / 86400000);
  const rate = usage / elapsed;
  const forecast = rate * span;
  const over = Math.max(0, forecast - VERCEL_INCLUDED);
  const endsOn = rate > 0 && forecast > VERCEL_INCLUDED ? new Date(start + (VERCEL_INCLUDED / rate) * 86400000) : null;
  return {
    plan: plan || VERCEL_PLAN, usage, billed, forecast, over, included: VERCEL_INCLUDED, from: ps, next: new Date(end).toISOString(), charge: VERCEL_PLAN + over,
    endsOn: endsOn ? endsOn.toISOString() : null, upto: new Date(Math.min(last, now.getTime())).toISOString(),
    top: Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([name, usd]) => ({ name, usd })),
    days: Object.entries(days).sort().map(([d, usd]) => ({ d, usd })),
  };
}

// ===== Vercel AI Gateway (voice transcription) =====

async function gatewayCredits(oidc) {
  if (!oidc) return { na: 'нет OIDC-токена в этом запуске' };
  const r = await fetch('https://ai-gateway.vercel.sh/v1/credits', { headers: { Authorization: `Bearer ${oidc}` }, signal: T15() });
  if (!r.ok) return { na: `AI Gateway ответил ${r.status}` };
  const j = await r.json().catch(() => ({}));
  return { balance: Number(j.balance) || 0, used: Number(j.total_used ?? j.totalUsed) || 0 };
}

// ===== Google Maps (budget → Pub/Sub) =====

async function mapsBudget(oidc, prev) {
  const keep = prev && prev.cost !== undefined && String(prev.since || '').slice(0, 7) === new Date().toISOString().slice(0, 7) ? prev : null;
  if (!oidc) return keep || { na: 'нет OIDC-токена в этом запуске' };
  let tok;
  try { tok = await googleToken(oidc, ['https://www.googleapis.com/auth/pubsub']); } catch (e) { return keep || { na: `Google: ${String(e?.message || e).slice(0, 80)}` }; }
  const base = `https://pubsub.googleapis.com/v1/projects/${GCP}/subscriptions/${SUB}`;
  const r = await fetch(`${base}:pull`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ maxMessages: 100 }), signal: T15() });
  if (r.status === 404 || r.status === 403) return keep || { na: 'бюджет ещё не подключён к Pub/Sub' };
  if (!r.ok) return keep || { na: `Pub/Sub ответил ${r.status}` };
  const msgs = (await r.json().catch(() => ({}))).receivedMessages || [];
  let best = null;
  for (const m of msgs) {
    let d; try { d = JSON.parse(Buffer.from(m.message?.data || '', 'base64').toString('utf8')); } catch { continue; }
    const at = m.message?.publishTime || '';
    if (!best || at > best.at) best = { at, cost: Number(d.costAmount) || 0, budget: Number(d.budgetAmount) || 10, cur: d.currencyCode || 'EUR', since: d.costIntervalStart || '' };
  }
  if (msgs.length) await fetch(`${base}:acknowledge`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ackIds: msgs.map((m) => m.ackId) }), signal: T15() }).catch(() => {});
  return best || keep || { cost: 0, budget: 10, cur: 'EUR', since: month().start.toISOString(), at: '', quiet: true };
}

// ===== Brevo letters today =====

async function mailToday() {
  const key = process.env.BREVO_API_KEY;
  if (!key) return { na: 'ключ Brevo не задан' };
  const r = await fetch('https://api.brevo.com/v3/smtp/statistics/aggregatedReport?days=1', { headers: { 'api-key': key, accept: 'application/json' }, signal: T15() });
  if (!r.ok) return { na: `Brevo ответил ${r.status}` };
  const j = await r.json().catch(() => ({}));
  return { sent: Number(j.requests) || 0 };
}

// ===== Claude: the estimate from the marks and the counted answers =====

/** Claude's money from the raw numbers (the same formula is in src/components/HakimPay.tsx). */
export function aiEstimate(raw, now = new Date()) {
  const days = raw.ai_days || [];
  const today = now.toISOString().slice(0, 10);
  const full = days.filter((x) => x.d < today).slice(-7);
  const avg = full.length ? full.reduce((s, x) => s + Number(x.usd), 0) / full.length : 0;
  const mark = raw.marks?.ai;
  const spentMonth = (raw.ai_month_src || []).reduce((s, x) => s + Number(x.usd), 0);
  if (!mark) return { avg, spentMonth, left: null };
  const left = Number(mark.bal) - (Number(raw.ai_spent) - Number(mark.spent_at));
  const daysLeft = avg > 0 ? left / avg : null;
  return { avg, spentMonth, left, daysLeft, until: daysLeft !== null ? new Date(now.getTime() + daysLeft * 86400000).toISOString() : null, mark };
}

// ===== the picture =====

const SRC_NAMES = { app: 'Марьям и Юсуф в приложении', guest: 'Помощник на лендинге', hakim: 'Хаким', katiba: 'Катиба (главный круг)', blog: 'Статьи блога', book: 'Книги с пересказом',
  food: 'Фото еды и чеки', translate: 'Перевод в кругах', khutba: 'Перевод хутбы', circle: 'ИИ в кругах', remember: 'Память помощника', transcribe: 'Итоги голосовых', hq: 'Штаб: «Спросить команду»', amin: 'Амин (почта)', khabar: 'Хабар (новости)', bashir: 'Башир (маркетолог)', rashid: 'Рашид (SEO и GEO)' };

export async function billingPicture(raw, oidc, now = new Date()) {
  const S = { days: 7, pct: 80, spike: 3, remind: 3, ...(raw.settings?.pay || {}) };
  const prev = raw.prev?.data || {};
  const [v, gw, maps, mail] = await Promise.all([
    vercelBill(now).catch((e) => ({ na: String(e?.message || e).slice(0, 80) })),
    gatewayCredits(oidc).catch((e) => ({ na: String(e?.message || e).slice(0, 80) })),
    mapsBudget(oidc, prev.maps).catch((e) => ({ na: String(e?.message || e).slice(0, 80) })),
    mailToday().catch((e) => ({ na: String(e?.message || e).slice(0, 80) })),
  ]);
  const ai = aiEstimate(raw, now);
  const items = [];
  const alerts = [];
  const add = (it) => items.push(it);

  // Vercel Pro
  if (v.na) add({ k: 'vercel', name: 'Vercel Pro (сайт)', kind: 'paid', level: 'na', value: '$20', sub: 'в месяц, 1-го числа с карты', note: `Расход не вижу: ${v.na}.` });
  else {
    const lvl = v.forecast > VERCEL_INCLUDED * 3 ? 'r' : v.forecast > VERCEL_INCLUDED ? 'y' : 'ok';
    add({ k: 'vercel', name: 'Vercel Pro (сайт)', kind: 'paid', level: lvl, value: money(v.charge), sub: `${ddmm(new Date(v.next))}, с карты`, pct: pct(v.usage, VERCEL_INCLUDED),
      note: `$20 в месяц + включено $20 на работу сайта. Использовано ${money(v.usage)}, к концу месяца выйдет ~${money(v.forecast)}${v.over > 0 ? `, сверх ~${money(v.over)}` : ''}.`, detail: v });
    if (lvl !== 'ok') alerts.push({ k: 'vercel', level: lvl, text: `Vercel: включённые $20 кончатся${v.endsOn ? ` около ${ddmm(new Date(v.endsOn))}` : ''}, 1-го спишут ~${money(v.charge)} (сверх тарифа ~${money(v.over)}). Больше всего уходит на «${v.top[0]?.name || '?'}».` });
    const left = (Date.parse(v.next) - now) / 86400000;
    if (left <= S.remind) alerts.push({ k: `charge:${v.next.slice(0, 7)}`, level: 'i', text: `Через ${Math.max(1, Math.ceil(left))} дн. Vercel спишет с карты ~${money(v.charge)}. Проверь, что карта действует.` });
  }

  // Claude
  if (raw.ai_err?.n) {
    add({ k: 'ai', name: 'ИИ Claude (Anthropic)', kind: 'paid', level: 'r', value: '$0', sub: 'отказ', note: 'Claude отказывает: «мало средств на счёте». Пополни на console.anthropic.com.', detail: ai });
  } else if (ai.left === null) {
    add({ k: 'ai', name: 'ИИ Claude (Anthropic)', kind: 'paid', level: 'na', value: '?', sub: 'нет отметки', note: `Марьям, Юсуф, Хаким, книги, фото еды. В этом месяце потрачено ${money(ai.spentMonth)}. Отметь, сколько сейчас на счёте в console.anthropic.com.`, detail: ai });
  } else {
    const lvl = ai.left <= 1 || (ai.daysLeft !== null && ai.daysLeft < 3) ? 'r' : ai.daysLeft !== null && ai.daysLeft < S.days ? 'y' : 'ok';
    const pctLeft = pct(Math.max(ai.left, 0), Math.max(Number(ai.mark.bal), 0.01));
    add({ k: 'ai', name: 'ИИ Claude (Anthropic)', kind: 'paid', level: lvl, value: `≈ ${money(Math.max(ai.left, 0))}`, sub: 'остаток', pct: pctLeft, left: true,
      note: `Марьям, Юсуф, Хаким, книги, фото еды. ${ai.daysLeft !== null ? `Хватит примерно на ${Math.max(0, Math.floor(ai.daysLeft))} дн.` : 'Расхода пока нет.'}`, detail: ai });
    if (lvl !== 'ok') alerts.push({ k: 'ai', level: lvl, text: `У Claude осталось ~${money(Math.max(ai.left, 0))}${ai.daysLeft !== null ? `, это примерно на ${Math.max(0, Math.floor(ai.daysLeft))} дн.` : ''}. Пополни на console.anthropic.com, чтобы Марьям не замолчала.` });
  }
  // a jump of Claude spending yesterday
  const ad = (raw.ai_days || []).filter((x) => x.d < now.toISOString().slice(0, 10));
  const yd = ad[ad.length - 1];
  const before = ad.slice(-8, -1);
  const bavg = before.length ? before.reduce((s, x) => s + Number(x.usd), 0) / before.length : 0;
  if (yd && Number(yd.usd) > 1 && bavg > 0 && Number(yd.usd) > bavg * S.spike) {
    alerts.push({ k: `spike:${yd.d}`, level: 'y', text: `Claude вчера потратил ${money(Number(yd.usd))}, это в ${Math.round(Number(yd.usd) / bavg)} раза больше обычного. Посмотри «Кто тратит».` });
  }

  // Google Maps
  if (maps.na) add({ k: 'maps', name: 'Google Карты', kind: 'paid', level: 'na', value: '€10', sub: 'бюджет', note: `«Мечети рядом», карта намаза. Расход не вижу: ${maps.na}.` });
  else {
    const p = pct(maps.cost, maps.budget);
    const lvl = p >= 100 ? 'r' : p >= S.pct ? 'y' : 'ok';
    add({ k: 'maps', name: 'Google Карты', kind: 'paid', level: lvl, value: money(maps.cost, '€'), sub: `из ${money(maps.budget, '€')}`, pct: p, note: `«Мечети рядом», карта намаза. Бюджет ${money(maps.budget, '€')} в месяц.${maps.at ? ` Google сообщил ${ddmm(new Date(maps.at))}.` : ''}`, detail: maps });
    if (lvl !== 'ok') alerts.push({ k: `maps:${p >= 100 ? 100 : S.pct}`, level: lvl, text: `Google Карты: потрачено ${money(maps.cost, '€')} из ${money(maps.budget, '€')} за месяц. Проверь ключ и расход в Google Cloud.` });
  }

  // Treg
  const tm = raw.marks?.treg;
  if (!tm) add({ k: 'treg', name: 'Treg', kind: 'paid', level: 'na', value: '?', sub: 'нет отметки', note: 'Данные для SEO и блога. Предоплата: отметь, сколько там сейчас.' });
  else {
    const age = Math.floor((now - Date.parse(tm.at)) / 86400000);
    const bal = Number(tm.bal);
    const lvl = bal < 1 ? 'r' : bal < 2 || age > 14 ? 'y' : 'ok';
    add({ k: 'treg', name: 'Treg', kind: 'paid', level: lvl, value: money(bal), sub: 'остаток', note: `Данные для SEO и блога. Предоплата. Отметка от ${ddmm(new Date(tm.at))}${age > 14 ? ', давно: обнови' : ''}.`, mark: tm });
    if (bal < 2) alerts.push({ k: 'treg', level: lvl, text: `Treg: осталось ${money(bal)}. Статьи блога могут перестать собирать данные.` });
  }

  // AI Gateway
  if (gw.na) add({ k: 'gateway', name: 'Vercel AI Gateway', kind: 'paid', level: 'na', value: '?', sub: '', note: `Видео, картинки, живой голос, расшифровка голосовых. ${gw.na}.` });
  else {
    const lvl = gw.balance < 1 && gw.used > 0 ? 'r' : gw.balance < 5 && gw.used > 0 ? 'y' : 'ok'; // ≈ $1 a day in the last week of December
    add({ k: 'gateway', name: 'Vercel AI Gateway', kind: 'paid', level: lvl, value: money(gw.balance), sub: 'кредит', note: `Видео, картинки, живой голос, расшифровка голосовых. Потрачено всего ${money(gw.used)}.`, detail: gw });
    if (lvl !== 'ok') alerts.push({ k: 'gateway', level: lvl, text: `AI Gateway: осталось ${money(gw.balance)} кредита. Когда кончится, встанут живой голос, расшифровка голосовых, видео и картинки Сафира. Пополнить: vercel.com → AI Gateway.` });
  }

  // the domain
  const dn = /домен ещё (\d+) дн/.exec(raw.domain_note || '');
  if (dn) {
    const d = Number(dn[1]);
    const lvl = d < 14 ? 'r' : d < 30 ? 'y' : 'ok';
    add({ k: 'domain', name: 'Домен living-muslim.app', kind: 'paid', level: lvl, value: ddmmyyyy(new Date(now.getTime() + d * 86400000)), sub: `через ${d} дн.`, note: 'Продление в Vercel, автоматически с карты.' });
    if (lvl !== 'ok') alerts.push({ k: 'domain', level: lvl, text: `Домен living-muslim.app истекает через ${d} дн. Проверь продление в Vercel → Domains.` });
  }

  // free with a limit
  const db = Number(raw.db_bytes) || 0, files = Number(raw.files_bytes) || 0;
  const sp = Math.max(pct(db, DB_LIMIT), pct(files, FILES_LIMIT));
  add({ k: 'supabase', name: 'База Supabase (Pro)', kind: 'limit', level: sp >= 100 ? 'r' : sp >= S.pct ? 'y' : 'ok', value: `${sp}%`, pct: sp,
    note: `база ${(db / GB).toFixed(2).replace('.', ',')} ГБ из 8 ГБ · файлы ${(files / GB).toFixed(1).replace('.', ',')} ГБ из 100 ГБ` });
  if (sp >= S.pct) alerts.push({ k: `supabase:${sp >= 100 ? 100 : S.pct}`, level: sp >= 100 ? 'r' : 'y', text: `База Supabase заполнена на ${sp}% лимита тарифа Pro. Сверх него база может остановиться: пора чистить старое или снять Spend Cap в Supabase.` });
  if (!mail.na) {
    const mp = pct(mail.sent, MAIL_DAY);
    add({ k: 'brevo', name: 'Письма Brevo (Free)', kind: 'limit', level: mp >= 100 ? 'r' : mp >= S.pct ? 'y' : 'ok', value: `${mp}%`, pct: mp, note: `за сутки ${mail.sent} писем из ${MAIL_DAY}` });
    if (mp >= S.pct) alerts.push({ k: `brevo:${amsDay(now)}`, level: mp >= 100 ? 'r' : 'y', text: `Brevo: за сутки ${mail.sent} писем из ${MAIL_DAY}. Коды входа могут не дойти.` });
  }

  const paidSpent = (v.na ? 0 : VERCEL_PLAN * Math.min(1, (now - Date.parse(v.from)) / 86400000 / 30) + v.billed) + ai.spentMonth + (maps.na ? 0 : maps.cost);
  const m = month(now);
  const paidForecast = (v.na ? VERCEL_PLAN : VERCEL_PLAN + v.over) + (ai.spentMonth / m.elapsed) * m.days + (maps.na ? 0 : (maps.cost / m.elapsed) * m.days);
  const worst = items.some((i) => i.level === 'r') ? 'r' : items.some((i) => i.level === 'y') ? 'y' : 'ok';
  const look = items.filter((i) => i.level === 'r' || i.level === 'y').map((i) => i.name.replace(/ \(.*\)$/, ''));
  const line = [
    worst === 'ok' ? 'всё оплачено' : `стоит посмотреть: ${look.join(', ')}`,
    !v.na ? `ближайшее списание Vercel ~${money(v.charge)} ${ddmm(new Date(v.next))}` : '',
    ai.until ? `Claude хватит до ${ddmm(new Date(ai.until))}` : ai.left === null ? 'остаток Claude не отмечен' : '',
  ].filter(Boolean).join('; ');
  return { at: now.toISOString(), items, alerts, worst, line, spent: paidSpent, forecast: paidForecast, src: SRC_NAMES };
}

/** Make today's picture (or again, force), save it and push what newly turned yellow or red. */
export async function billingRound(secret, oidc, { force = false } = {}) {
  const day = amsDay();
  if (!force && (await rpc('lm_hakim_billing_has', { p_secret: secret, p_day: day }))) return 'have';
  const raw = await rpc('lm_hakim_billing_raw', { p_secret: secret });
  if (!raw) return 'no secret';
  const pic = await billingPicture(raw, oidc);
  // a push only for what was not pushed before (same key and level) in the last pictures
  const sent = new Set(raw.prev?.data?.pushed || []);
  const S = raw.settings || {};
  const pushed = [];
  for (const a of pic.alerts) {
    const id = `${a.k}|${a.level}`;
    pushed.push(id);
    if (sent.has(id) || S.paypush === false) continue;
    await notify(secret, a.level === 'r' ? 'Хазин · расходы · срочно' : 'Хазин · расходы', a.text, { url: '/app/?go=hakim&tab=pay', agent: 'khazin', kind: a.level === 'r' ? 'spend' : 'info' }).catch(() => null);
  }
  pic.pushed = pushed;
  await rpc('lm_hakim_billing_save', { p_secret: secret, p_day: day, p_data: pic });
  return force ? pic : `saved ${pic.worst}`;
}
