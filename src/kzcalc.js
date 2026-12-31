// «Хазин ведёт все финансы» (08.12.2026): the money of one month from what supabase/khazin-all.sql gives
// (lm_kz_fin for the owner, lm_kz_raw for the server). Plain JS, shared with api/_khazin.js (kzWatch) and the
// assistant's chat (api/_agent_ask.js). Types: src/kzcalc.d.ts.
// «Ушло» = what the project used: Claude answers (lm_ai_cost), Treg calls (kz_spend), Сафир's video, Vercel, Google
// Maps, the services of the register and the owner's own records. A top-up of a prepaid balance is not a spending
// (the answers paid from it are), it is shown apart.

/** Who of «Штаб» a src of lm_ai_cost is; the rest is the app (people's assistants, books, translation…). */
export const TEAM = {
  rashid: 'Рашид', hakim: 'Хаким', khabar: 'Хабар', amin: 'Амин', bashir: 'Башир', safir: 'Сафир', katiba: 'Катиба',
  muhtasib: 'Мухтасиб', khadija: 'Хадиджа', khazin: 'Хазин', hq: 'Штаб: «Спросить»', learn: 'Обучение команды', blog: 'Статьи блога',
};
export const ROLE = {
  rashid: 'SEO', hakim: 'техник', khabar: 'новости', amin: 'почта', bashir: 'маркетинг', safir: 'соцсети', katiba: 'главный круг',
  muhtasib: 'модерация', khadija: 'секретарь', khazin: 'казначей', hq: 'вопросы всей команде', learn: 'папка «Обучение»', blog: 'черновики статей',
};
export const APP = {
  app: 'Марьям и Юсуф', guest: 'Помощник на лендинге', book: 'Книги с пересказом', food: 'Фото еды и чеки', translate: 'Перевод в кругах',
  khutba: 'Перевод хутбы', circle: 'ИИ в кругах', remember: 'Память помощника', transcribe: 'Итоги голосовых', upost: 'Проверка постов людей',
};
export const GROUPS = { site: 'Сайт и сборки · Vercel', team: 'ИИ-команда Штаба', app: 'ИИ в приложении', video: 'Видео, голос, картинки · AI Gateway', data: 'Данные · Treg', subs: 'Подписки', other: 'Карты, домен, прочее' };

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
export function monthDays(m) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}
/** Days of the month m gone by at now (a past month: all of them). */
export function elapsed(m, now = new Date()) {
  if (m !== monthKey(now)) return monthDays(m);
  return Math.max(1, (now.getTime() - Date.parse(`${m}-01T00:00:00Z`)) / 86400000);
}
const toUsd = (v, cur, rate) => (cur === '€' ? n(v) / (rate || 0.86) : n(v));
const sameMonthOfYear = (date, m) => String(date || '').slice(5, 7) === m.slice(5, 7) && String(date || '').slice(0, 7) <= m;

/** Does an owner's record count in month m (once: its month; every month: from its month on; every year: its anniversary). */
export function entryIn(e, m) {
  const at = String(e.at || '').slice(0, 7);
  if (e.every === 'month') return at <= m;
  if (e.every === 'year') return sameMonthOfYear(e.at, m);
  return at === m;
}

/**
 * The money of month m. rate = euros for one dollar.
 * → { m, lines: [{g, k, name, usd, fc}], spent, forecast, byGroup: {g: {usd, fc}}, team: [{k, name, role, ai, treg, video, usd, fc}],
 *     app: [{k, name, usd}], inEur, inLines: [{name, eur}], topups: [{k, usd, at}] }
 * usd = used up to now, fc = by the end of the month (a past month: the same).
 * vary / varyFc = without the fixed subscriptions of the register (group subs): the month's limit is about what can
 * grow, and at 100 % of it the assistants stop, so a subscription must not eat it (31.12.2026).
 */
export function monthMoney(d, m, rate = 0.86, now = new Date()) {
  const cur = m === monthKey(now);
  const k = cur ? monthDays(m) / elapsed(m, now) : 1;
  const lines = [];
  const add = (g, key, name, usd, fc = usd * k) => { if (n(usd) > 0 || n(fc) > 0) lines.push({ g, k: key, name, usd: n(usd), fc: n(fc) }); };
  const svc = Object.fromEntries((d.services || []).map((s) => [s.k, s]));

  // Claude, by who
  const team = {}, app = {};
  for (const x of d.ai_m || []) {
    if (x.m !== m) continue;
    if (TEAM[x.src]) team[x.src] = (team[x.src] || 0) + n(x.usd);
    else app[x.src] = (app[x.src] || 0) + n(x.usd);
  }
  // Treg by who, Сафир's video
  const treg = {};
  for (const x of d.spend || []) if (x.m === m && x.k === 'treg') treg[x.who || 'other'] = (treg[x.who || 'other'] || 0) + n(x.usd);
  const video = n((d.safir || []).find((x) => x.m === m)?.usd);

  const teamUsd = Object.values(team).reduce((a, b) => a + b, 0);
  const appUsd = Object.values(app).reduce((a, b) => a + b, 0);
  const tregUsd = Object.values(treg).reduce((a, b) => a + b, 0);
  add('team', 'ai-team', 'Claude: помощники Штаба', teamUsd);
  add('app', 'ai-app', 'Claude: ИИ в приложении', appUsd);
  add('data', 'treg', 'Treg: данные для SEO', tregUsd);
  add('video', 'safir', 'Видео и кадры Сафира', video, video); // he spends by the plan, not by the day

  // the rest of the AI Gateway (live voice, transcripts, tests): all it charged minus what is counted by who above
  const gw = (d.gw || []).find((x) => x.m === m);
  if (gw) add('video', 'gateway', 'AI Gateway: голос, расшифровка, прочее', Math.max(0, n(gw.used) - n(gw.counted) - video));

  // Vercel: the morning picture (this month) or the last picture of a past month, else the plan
  const pv = (d.pic?.items || []).find((i) => i.k === 'vercel');
  const past = (d.months || []).find((x) => x.m === m);
  const plan = svc.vercel?.on === false ? 0 : n(svc.vercel?.usd ?? 20);
  if (cur && pv && pv.charge != null) {
    const over = Math.max(0, n(pv.usage) - plan);
    add('site', 'vercel', 'Vercel Pro + сверх тарифа', plan * (elapsed(m, now) / monthDays(m)) + over, n(pv.charge));
  } else if (!cur && past?.vercel != null) add('site', 'vercel', 'Vercel Pro + сверх тарифа', n(past.vercel), n(past.vercel));
  else if (plan) add('site', 'vercel', 'Vercel Pro', cur ? plan * (elapsed(m, now) / monthDays(m)) : plan, plan);

  // Google Maps (€)
  const pm = (d.pic?.items || []).find((i) => i.k === 'maps');
  const mapsEur = cur ? n(pm?.cost) : n(past?.maps);
  if (mapsEur > 0) add('other', 'maps', 'Google Карты', toUsd(mapsEur, '€', rate), cur ? toUsd(mapsEur, '€', rate) * k : toUsd(mapsEur, '€', rate));

  // the register: paid plans and yearly ones that Хазин does not read himself
  for (const s of d.services || []) {
    if (s.on === false || s.auto || s.usd == null || !n(s.usd) || (s.since && String(s.since).slice(0, 7) > m)) continue;
    if (s.kind === 'plan') add('subs', s.k, s.name, toUsd(s.usd, s.cur, rate) * (cur ? elapsed(m, now) / monthDays(m) : 1), toUsd(s.usd, s.cur, rate));
    if (s.kind === 'year' && s.next_at && sameMonthOfYear(s.next_at.replace(/^\d{4}/, '0000'), m)) add('other', s.k, `${s.name} (раз в год)`, cur && String(s.next_at).slice(8, 10) > now.toISOString().slice(8, 10) ? 0 : toUsd(s.usd, s.cur, rate), toUsd(s.usd, s.cur, rate));
  }
  // the owner's records
  const topups = [];
  const inLines = [];
  for (const e of d.entries || []) {
    if (!entryIn(e, m)) continue;
    const nm = svc[e.k]?.name || e.k || e.note || 'запись';
    if (e.kind === 'spend') add('other', `e${e.id}`, `${nm}${e.every === 'month' ? ' (каждый месяц)' : e.every === 'year' ? ' (раз в год)' : ''}`, toUsd(e.usd, e.cur, rate), toUsd(e.usd, e.cur, rate));
    else if (e.kind === 'topup') topups.push({ k: e.k, name: nm, usd: toUsd(e.usd, e.cur, rate), at: e.at });
    else inLines.push({ name: e.note || nm, eur: e.cur === '€' ? n(e.usd) : n(e.usd) * rate });
  }
  // what came in: payments (crypto_pay) by kind
  const KIND = (p) => (/^f\d/.test(p) ? 'Круг основателей' : p === 'gift' || p === 'support' ? 'Садака и поддержка' : 'Pro, Семья');
  const inc = {};
  for (const x of d.income || []) if (x.m === m) { const t = KIND(x.plan); inc[t] = (inc[t] || 0) + n(x.eur); }
  for (const [name, eur] of Object.entries(inc)) inLines.unshift({ name, eur });
  const inEur = inLines.reduce((a, x) => a + x.eur, 0);
  // NOWPayments takes ≈ 0.5% of every payment
  const fee = Object.values(inc).reduce((a, b) => a + b, 0) * 0.005;
  if (fee > 0) add('other', 'nowpay', 'Комиссия NOWPayments ≈ 0,5%', toUsd(fee, '€', rate), toUsd(fee, '€', rate));

  const byGroup = {};
  for (const l of lines) { const g = (byGroup[l.g] ||= { usd: 0, fc: 0 }); g.usd += l.usd; g.fc += l.fc; }
  const teamList = Object.keys({ ...team, ...Object.fromEntries(Object.keys(treg).filter((w) => TEAM[w]).map((w) => [w, 0])), ...(video ? { safir: 0 } : {}) })
    .map((key) => {
      const ai = n(team[key]), tr = n(treg[key]), vd = key === 'safir' ? video : 0;
      return { k: key, name: TEAM[key] || key, role: ROLE[key] || '', ai, treg: tr, video: vd, usd: ai + tr + vd, fc: (ai + tr) * k + vd };
    }).sort((a, b) => b.usd - a.usd);
  const appList = Object.entries(app).map(([key, usd]) => ({ k: key, name: APP[key] || key, usd })).sort((a, b) => b.usd - a.usd);
  return {
    m, lines: lines.sort((a, b) => b.fc - a.fc), byGroup, team: teamList, app: appList, topups, inLines, inEur,
    spent: lines.reduce((a, l) => a + l.usd, 0), forecast: lines.reduce((a, l) => a + l.fc, 0),
    vary: lines.reduce((a, l) => a + (l.g === 'subs' ? 0 : l.usd), 0), varyFc: lines.reduce((a, l) => a + (l.g === 'subs' ? 0 : l.fc), 0),
  };
}

/** The months that have any money, newest first (at most 12). */
export function monthsOf(d, now = new Date()) {
  const s = new Set([monthKey(now)]);
  for (const x of [...(d.ai_m || []), ...(d.spend || []), ...(d.income || []), ...(d.safir || []), ...(d.months || [])]) if (x.m) s.add(x.m);
  for (const e of d.entries || []) if (e.at) s.add(String(e.at).slice(0, 7));
  return [...s].sort().reverse().slice(0, 12);
}

/** The next charge of a service: a plan repeats every month and a yearly one every year from the date in the register. */
export function nextCharge(s, now = new Date()) {
  if (!s.next_at) return null;
  const at = new Date(`${s.next_at}T08:00:00Z`);
  if (Number.isNaN(at.getTime())) return null;
  if (s.kind !== 'plan' && s.kind !== 'year') return at;
  const day = at.getUTCDate(), y = at.getUTCFullYear(), mo = at.getUTCMonth();
  for (let i = 0, d = at; ; i += s.kind === 'plan' ? 1 : 12) {
    // the 31st in a short month = its last day
    d = new Date(Date.UTC(y, mo + i, Math.min(day, new Date(Date.UTC(y, mo + i + 1, 0)).getUTCDate()), 8));
    if (d.getTime() >= now.getTime() - 86400000) return d;
  }
}

/** Charges coming within `days` (the register's next_at and Vercel from the picture). */
export function dueSoon(d, days = 7, now = new Date()) {
  const out = [];
  const lim = now.getTime() + days * 86400000;
  const pv = (d.pic?.items || []).find((i) => i.k === 'vercel');
  for (const s of d.services || []) {
    if (s.on === false || s.kind === 'free') continue;
    let at = nextCharge(s, now)?.getTime() ?? NaN;
    let usd = s.usd;
    if (s.k === 'vercel' && pv?.next) { at = Date.parse(pv.next); usd = pv.charge ?? usd; }
    if (Number.isFinite(at) && at >= now.getTime() - 86400000 && at <= lim) out.push({ k: s.k, name: s.name, at: new Date(at).toISOString(), usd: usd == null ? null : n(usd), cur: s.cur });
  }
  for (const e of d.entries || []) {
    if (e.kind !== 'spend' || e.every === 'once') continue;
    const base = new Date(`${e.at}T08:00:00Z`);
    const next = new Date(base);
    // the record itself is a payment already made: the next one is a period later
    const step = () => (e.every === 'month' ? next.setUTCMonth(next.getUTCMonth() + 1) : next.setUTCFullYear(next.getUTCFullYear() + 1));
    step();
    while (next.getTime() < now.getTime() - 86400000) step();
    if (next.getTime() <= lim) out.push({ k: `e${e.id}`, name: e.note || e.k, at: next.toISOString(), usd: n(e.usd), cur: e.cur });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/** Prepaid balances and how many days they last at the pace of the last week. */
export function balances(d) {
  const days = (d.ai_days || []).slice(-8, -1);
  const aiDay = days.length ? days.reduce((a, x) => a + n(x.usd), 0) / days.length : 0;
  const tregDay = (() => {
    const m = monthKey();
    const t = (d.spend || []).filter((x) => x.m === m && x.k === 'treg').reduce((a, x) => a + n(x.usd), 0);
    return t / elapsed(m);
  })();
  const gw = (d.pic?.items || []).find((i) => i.k === 'gateway');
  return [
    { k: 'anthropic', name: 'Anthropic (Claude)', left: d.ai_left, day: aiDay, mark: d.ai_mark },
    { k: 'treg', name: 'Treg', left: d.treg_left, day: tregDay, mark: d.treg_mark },
    { k: 'gateway', name: 'Vercel AI Gateway', left: gw?.balance ?? null, day: n(d.gw_day), mark: null },
  ].map((b) => ({ ...b, days: b.left != null && b.day > 0 ? Math.max(0, b.left / b.day) : null }));
}

/** A short text of all the money, for the assistant's chat (the model reads it, not people). */
export function finBrief(d, rate = 0.86, now = new Date()) {
  const r2 = (v) => Math.round(n(v) * 100) / 100;
  const ms = monthsOf(d, now).slice(0, 6).map((m) => {
    const x = monthMoney(d, m, rate, now);
    return {
      month: m, current: m === monthKey(now), spent_usd: r2(x.spent), forecast_usd: r2(x.forecast), counted_in_month_limit_usd: r2(x.vary), in_eur: r2(x.inEur),
      by_group: Object.fromEntries(Object.entries(x.byGroup).map(([g, v]) => [GROUPS[g] || g, r2(v.usd)])),
      lines: x.lines.map((l) => ({ name: l.name, usd: r2(l.usd), by_month_end: r2(l.fc) })),
      team: x.team.map((t) => ({ who: t.name, role: t.role, claude: r2(t.ai), treg: r2(t.treg), video: r2(t.video) })),
      app: x.app.map((a) => ({ what: a.name, usd: r2(a.usd) })), topups: x.topups, income: x.inLines,
    };
  });
  const since = d.ai_m?.length ? d.ai_m.map((x) => x.m).sort()[0] : null;
  return {
    usd_to_eur: rate, months: ms, counted_since: since,
    services: (d.services || []).map((s) => ({ name: s.name, why: s.why, kind: s.kind, usual: s.usd, cur: s.cur, next_charge: nextCharge(s, now)?.toISOString().slice(0, 10) ?? null, mail: s.mail === 'hello' ? 'hello@living-muslim.app' : s.mail === 'none' ? '—' : 'personal gmail (not hello@ yet)', counted_by_khazin: s.auto, on: s.on, note: s.note })),
    balances: balances(d).map((b) => ({ name: b.name, left_usd: b.left == null ? 'not marked' : r2(b.left), per_day: r2(b.day), days_left: b.days == null ? null : Math.round(b.days) })),
    due_14_days: dueSoon(d, 14, now), limits: d.lim || {}, open_alerts: (d.alerts || []).map((a) => a.title + ': ' + a.text),
    records: (d.entries || []).slice(0, 30).map((e) => ({ at: e.at, kind: e.kind, service: e.k, amount: `${e.cur}${e.usd}`, every: e.every, note: e.note })),
    claude_today: d.ai_today, claude_avg_day_last_week: d.ai_avg7,
  };
}

/** Limits until the owner sets his own (Хазин → «Лимиты»). */
export const LIM_DEF = { month: 250, team_day: 5, app_day: 3, pre: 5, due: 'tell', spike: 'tell', mail: 'tell' };

/**
 * What crossed a limit now (api/_khazin.js kzWatch, once an hour). Each has a key that holds the day (or month), so
 * the same thing is written once. → [{ key, level: r|y|i, title, text }]
 */
export function kzChecks(d, rate = 0.86, now = new Date()) {
  const L = { ...LIM_DEF, ...Object.fromEntries(Object.entries(d.lim || {}).filter(([, v]) => v !== undefined)) };
  const day = now.toISOString().slice(0, 10);
  const m = monthKey(now);
  const money = (v) => `$${(Math.round(n(v) * 100) / 100).toFixed(2).replace('.', ',')}`;
  const out = [];
  const today = d.ai_today || {}, avg = d.ai_avg7 || {}, st = d.spend_today || {};
  const tregToday = (who) => n(st[`treg:${who}`]);
  const teamToday = Object.keys(TEAM).reduce((a, k) => a + n(today[k]) + tregToday(k), 0);
  const appToday = Object.entries(today).filter(([k]) => !TEAM[k]).reduce((a, [, v]) => a + n(v), 0);
  if (L.team_day != null && teamToday > L.team_day) out.push({ key: `team:${day}`, level: 'y', title: `ИИ-команда сегодня: ${money(teamToday)} из ${money(L.team_day)}`, text: `Лимит на день у команды ${money(L.team_day)}. Кто тратит больше всех, видно в «Команда ИИ». Поставить помощника на паузу можно в «Команде», это решаешь ты.` });
  if (L.app_day != null && appToday > L.app_day) out.push({ key: `app:${day}`, level: 'y', title: `ИИ в приложении сегодня: ${money(appToday)} из ${money(L.app_day)}`, text: 'Люди сегодня много спрашивают помощников (или кто-то злоупотребляет). Подробно в «Команда ИИ» → «ИИ в приложении».' });
  if (L.spike !== 'off') {
    for (const k of Object.keys(TEAM)) {
      const t = n(today[k]) + tregToday(k), a = n(avg[k]);
      if (t >= 1 && t > Math.max(1, a * 2)) out.push({ key: `spike:${k}:${day}`, level: 'y', title: `${TEAM[k]} сегодня потратил ${money(t)}`, text: `Обычно ${money(a)} в день. Пауза помощника в «Команде», выключаешь ты.` });
    }
  }
  const mm = monthMoney(d, m, rate, now);
  const top = mm.lines.filter((l) => l.g !== 'subs').slice(0, 2).map((l) => `${l.name} ${money(l.fc)}`).join(', ');
  // «Добавить $50 к месяцу» (Хазин → Бюджет, 09.12.2026) raises this month's cap
  if (L.month != null && L.month > 0) L.month = n(L.month) + n(d.cfg?.rules?.bud?.add?.[m]);
  if (L.month != null && L.month > 0) {
    if (mm.vary > L.month) out.push({ key: `month:${m}:r`, level: 'r', title: `Бюджет месяца превышен: ${money(mm.vary)} из ${money(L.month)}`, text: `К концу месяца выйдет ≈ ${money(mm.varyFc)}, это без подписок. Больше всего: ${top}.` });
    else if (mm.varyFc > L.month) out.push({ key: `month:${m}:y`, level: 'y', title: `К концу месяца выйдет ≈ ${money(mm.varyFc)}, бюджет ${money(L.month)}`, text: `Сейчас ушло ${money(mm.vary)}, это без подписок. Больше всего: ${top}.` });
  }
  if (L.pre != null) {
    for (const b of balances(d)) {
      if (b.left == null) continue;
      if (b.left < L.pre || (b.days != null && b.days < 5)) out.push({ key: `pre:${b.k}:${day}`, level: b.left <= 1 || (b.days != null && b.days < 2) ? 'r' : 'y', title: `${b.name}: осталось ≈ ${money(Math.max(0, b.left))}`, text: `${b.days != null ? (b.days < 1 ? 'При нынешнем темпе не хватит и на день. ' : `При нынешнем темпе хватит примерно на ${Math.floor(b.days)} дн. `) : ''}${b.k === 'gateway' ? 'Кончится: замолчат живой голос и расшифровка голосовых, встанут видео и картинки Сафира. Пополняешь ты: vercel.com → AI Gateway. Остаток Хазин увидит сам на следующее утро.' : 'Пополняешь ты, потом отметь в Хазине: «Записать» → «Пополнил баланс».'}` });
    }
  }
  if (L.due !== 'off') {
    for (const x of dueSoon(d, 3, now)) out.push({ key: `due:${x.k}:${x.at.slice(0, 10)}`, level: 'i', title: `${x.name}: списание ${new Date(x.at).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long' })}`, text: `${x.usd != null ? `≈ ${x.cur}${(Math.round(x.usd * 100) / 100).toFixed(2).replace('.', ',')}. ` : ''}Проверь, что карта действует.` });
  }
  // a subscription without a price or a date is not under control: asks once a month
  for (const s of d.services || []) {
    if (s.on === false || (s.kind !== 'plan' && s.kind !== 'year')) continue;
    const no = [s.usd == null ? 'цены' : '', !s.next_at && s.k !== 'vercel' ? 'даты списания' : ''].filter(Boolean);
    if (no.length) out.push({ key: `price:${s.k}:${m}`, level: 'i', title: `${s.name}: нет ${no.join(' и ')}`, text: 'Пока их нет, Хазин не считает этот сервис и не напомнит о списании. Впиши: Хазин → «Сервисы» → нажми на строку.' });
  }
  if (L.mail !== 'off') {
    const bad = (d.services || []).filter((s) => s.on !== false && s.kind !== 'free' && (s.mail === 'gmail' || s.mail === 'other'));
    if (bad.length) out.push({ key: `mail:${m}`, level: 'i', title: `Платных сервисов не на hello@: ${bad.length}`, text: `${bad.map((s) => s.name).join(', ')}. Счета приходят на личную почту, Амин их не видит.` });
  }
  return out;
}
