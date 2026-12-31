// «Хазин», казначей в «Штабе» (06.12.2026, supabase/khazin.sql, макет /mnt/project-files/khazin/mockup.png).
// Every 15 minutes (api/push-tick.js → khazinCron): asks NOWPayments about payments that are stuck (the IPN usually
// comes first, this is the safety net), catches underpayments, sends the «Pro ends in 3 days» letter and the digest.
// The owner's buttons come through api/ask.js op 'khazin' → khazinOwner.
// He never moves money: no refunds, no payouts, no changes in NOWPayments. A refund is the owner's own click there.
import webpush from 'web-push';
import { rpc as sb, brevo, esc, isEmail } from './_founders.js';
import { key as npKey, np, save, notifyOwner } from './_crypto.js';
import { notify } from './_hakim.js';
import { linkTask } from './_link_task.js';
import { aiClient } from './_aicost.js';
import { kzChecks, monthMoney, monthKey } from '../src/kzcalc.js';
import { budHour } from './_budget.js';
import { forRegister, unknownBill } from '../src/kzservices.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const NAME = { month: 'Pro · месяц', year: 'Pro · год', family: 'Family · год' };
const NAME_EN = { month: 'Pro · 1 month', year: 'Pro · 1 year', family: 'Family · 1 year' };
const URL_ROOM = '/app/?go=khazin';
export const RULES = { grace: 'ask', remind: 'self', digest: 'mon', push: true };

async function asOwner(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
function ams(at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value]));
  return { hh: +p.hour, mm: +p.minute, wd: p.weekday };
}
const coin = (c) => String(c || '').toUpperCase().replace(/^USDT(TRC20|ERC20|BSC|SOL)$/, 'USDT $1').replace(/^USDT BSC$/, 'USDT BEP20');
const eur = (n) => `€${(Math.round(Number(n || 0) * 100) / 100).toFixed(2)}`;
/** How much is missing, in euro (the shortfall share of the price). */
export function shortEur(p) {
  const need = Number(p.pay_amount) || 0, got = Number(p.actually_paid) || 0;
  if (!need || got >= need) return 0;
  return Math.round(((need - got) / need) * Number(p.eur) * 100) / 100;
}

// ===== letters to the person (from hello@, Амин reads the replies) =====

function letter(lang, title, paras) {
  const en = lang === 'en';
  return `<div style="font-family:Arial,sans-serif;color:#2b2219;max-width:520px">
<h2 style="font-family:Georgia,serif;color:#11553a">${esc(title)}</h2>
${paras.map((x) => `<p>${x}</p>`).join('\n')}
<p style="font-style:italic">${en ? 'BarakAllahu feek.' : 'БаракаЛлаху фика.'}</p>
<p style="color:#6b5b47;font-size:12px">Living Muslim · living-muslim.app</p></div>`;
}
async function send(to, subject, html) {
  const sender = process.env.BREVO_SENDER;
  if (!sender || !process.env.BREVO_API_KEY || !isEmail(String(to || ''))) return false;
  await brevo({ sender: { email: sender, name: 'Living Muslim' }, to: [{ email: to }], subject, htmlContent: html }, 'khazin');
  return true;
}
/** «Попросить доплатить»: we got less; reply to this letter and we help (top up or refund). No link to pay. */
async function askPayLetter(p) {
  const en = p.lang === 'en';
  const need = `${p.pay_amount} ${coin(p.pay_currency)}`, got = `${p.actually_paid ?? 0} ${coin(p.pay_currency)}`;
  const diff = `${Math.round((Number(p.pay_amount) - Number(p.actually_paid || 0)) * 1e6) / 1e6} ${coin(p.pay_currency)}`;
  const plan = (en ? NAME_EN : NAME)[p.plan] || p.plan;
  const html = en
    ? letter('en', 'Your payment came in not in full', [`Assalamu alaykum! We received <b>${esc(got)}</b> of <b>${esc(need)}</b> for ${esc(plan)} (receipt ${esc(p.no)}). <b>${esc(diff)}</b> is missing. This often happens when an exchange or a wallet takes its fee from the amount.`, 'Just reply to this letter and we will help: tell you how to send the rest, or return the transfer. Nothing is charged by itself.'])
    : letter('ru', 'Оплата пришла не полностью', [`Ассаляму алейкум! Мы получили <b>${esc(got)}</b> из <b>${esc(need)}</b> за ${esc(plan)} (чек ${esc(p.no)}). Не хватает <b>${esc(diff)}</b>. Так бывает, когда биржа или кошелёк вычитает свою комиссию из суммы.`, 'Просто ответь на это письмо, и мы поможем: подскажем, как доплатить, или вернём перевод. Само ничего не спишется.']);
  return send(p.email, en ? `Living Muslim: payment ${p.no} is not complete` : `Living Muslim: оплата ${p.no} пришла не полностью`, html);
}
/** «Pro заканчивается через 3 дня»: nothing renews by itself. */
async function renewLetter(p) {
  const en = p.lang === 'en';
  const until = new Date(p.until).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' });
  const plan = (en ? NAME_EN : NAME)[p.plan] || p.plan;
  const link = 'https://living-muslim.app/app/?go=pro&src=mail-pro';
  const html = en
    ? letter('en', `Your ${plan} ends on ${until}`, ['Assalamu alaykum! Nothing renews by itself and nothing will be charged.', `If you want to keep Pro, you can pay for the next period in the app: <a href="${link}">Profile → My plan</a>. If not, everything you made stays, only Pro features close.`])
    : letter('ru', `Твой ${plan} заканчивается ${until}`, ['Ассаляму алейкум! Ничего не продлится само и ничего не спишется.', `Если хочешь остаться в Pro, оплати следующий срок в приложении: <a href="${link}">Профиль → Мой тариф</a>. Если нет, всё твоё останется, закроются только возможности Pro.`]);
  return send(p.email, en ? `Living Muslim: ${plan} ends on ${until}` : `Living Muslim: ${plan} заканчивается ${until}`, html);
}

/** «Каждый месяц криптой» (supabase/crypto-monthly.sql): the due day's letter and push with the link to pay. */
const SUB_NAME = { month: ['Pro · месяц', 'Pro · 1 month'], gift: ['Подари Pro', 'Pro as a gift'], support: ['Поддержка проекта', 'Supporting the project'] };
async function subLetter(x) {
  const en = x.lang === 'en';
  const what = (SUB_NAME[x.plan] || [x.plan, x.plan])[en ? 1 : 0];
  const mon = new Date(x.next_due).toLocaleDateString(en ? 'en-GB' : 'ru-RU', { month: 'long', timeZone: 'Europe/Amsterdam' });
  const pay = `https://living-muslim.app/app/?go=cpay&s=${x.id}&src=mail-pay`;
  const stop = `https://living-muslim.app/api/invest?op=crypto-stop&s=${x.id}&k=${x.k}`;
  const btn = `<a href="${pay}" style="display:inline-block;background:#11553a;color:#fbf4e6;padding:11px 20px;border-radius:12px;text-decoration:none;font-weight:bold">${en ? `Pay for ${mon}` : `Оплатить за ${mon}`}</a>`;
  const again = x.reminded > 0;
  const html = en
    ? letter('en', again ? `A gentle reminder: ${what}` : `Time for this month: ${what}`, [`Assalamu alaykum! ${again ? 'A few days ago we wrote about' : 'A month has passed since your last payment for'} <b>${esc(what)}</b>, €${x.eur}${x.coin ? ` (${esc(coin(x.coin))})` : ''}. Shall we continue?`, btn, `Nothing is charged by itself. <a href="${stop}" style="color:#6b5b47">Stop</a>${again ? ' · this is the last reminder for this month.' : ''}`])
    : letter('ru', again ? `Мягкое напоминание: ${what}` : `Пора ежемесячной оплаты: ${what}`, [`Ассаляму алейкум! ${again ? 'Несколько дней назад мы писали про' : 'Прошёл месяц с твоей оплаты за'} <b>${esc(what)}</b>, €${x.eur}${x.coin ? ` (${esc(coin(x.coin))})` : ''}. Продолжим?`, btn, `Само ничего не спишется. <a href="${stop}" style="color:#6b5b47">Остановить</a>${again ? ' · это последнее напоминание в этом месяце.' : ''}`]);
  return send(x.email, en ? `Living Muslim: ${what}, €${x.eur} for ${mon}` : `Living Muslim: ${what}, €${x.eur} за ${mon}`, html);
}
async function subPush(x) {
  if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE || !(x.subs || []).length) return 0;
  webpush.setVapidDetails('https://living-muslim.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  const en = x.lang === 'en';
  const what = (SUB_NAME[x.plan] || [x.plan, x.plan])[en ? 1 : 0];
  const body = en ? `Time for this month: ${what}, €${x.eur}. Pay with crypto in two taps?` : `Пора ежемесячной оплаты: ${what}, €${x.eur}. Оплатить криптой в два нажатия?`;
  let n = 0;
  for (const s of x.subs) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: 'Living Muslim', body, tag: `cpay-${x.id}`, url: `/app/?go=cpay&s=${x.id}&src=mail-pay` }), { TTL: 24 * 3600 }); n++; } catch { /* a gone phone */ }
  }
  return n;
}
export async function subReminders(secret) {
  const h = ams().hh;
  if (h < 9 || h >= 21) return 0; // letters and pushes in the daytime (Amsterdam), not at night
  const due = await sb('lm_crypto_sub_due', { p_secret: secret }).catch(() => null); // crypto-monthly.sql not run yet → null
  let n = 0;
  for (const x of due || []) {
    const mailed = await subLetter(x).catch((e) => { console.error('khazin: sub letter', e?.message); return false; });
    const pushed = await subPush(x).catch(() => 0);
    await sb('lm_crypto_sub_mark', { p_secret: secret, p_id: x.id }).catch(() => null);
    if (mailed || pushed) {
      n++;
      await sb('lm_khazin_note', { p_secret: secret, p_kind: 'remind', p_text: `Напомнил о ежемесячной оплате${x.reminded > 0 ? ' (второй раз)' : ''}: ${(SUB_NAME[x.plan] || [x.plan])[0]}, €${x.eur}, ${x.nick ? '@' + x.nick : x.name || 'без ника'}`, p_pay: null, p_st: null }).catch(() => null);
    }
  }
  return n;
}

// ===== one round =====

export async function khazinRound(secret, { force = false } = {}) {
  const d = await sb('lm_khazin_cron', { p_secret: secret });
  if (!d) return 'nosql';
  if (!d.hired && !force) return { monthly: await subReminders(secret).catch(() => 0), hired: false }; // the person's own choice: goes even without Хазин
  const R = { ...RULES, ...(d.rules || {}) };
  const note = (kind, text, pay = null, st = null) => sb('lm_khazin_note', { p_secret: secret, p_kind: kind, p_text: text, p_pay: pay, p_st: st }).catch(() => null);
  const push = (title, body, kind = 'info') => (R.push === false ? 0 : notify(secret, title, body, { url: URL_ROOM, agent: 'khazin', kind }).catch(() => 0));
  const out = { checked: 0, fresh: 0, partial: 0, grace: 0, reminded: 0, monthly: 0, digest: false };

  // 1. stuck payments: ask NOWPayments (only with the real key; test links have none)
  if (npKey()) {
    for (const p of d.stuck || []) {
      try {
        const j = await np(`/payment/${encodeURIComponent(p.np_id)}`);
        const s = await save(p.np_id, j);
        out.checked++;
        if (s?.fresh) {
          out.fresh++;
          await notifyOwner(s).catch(() => false);
          await note('pro', `Оплата ${s.no} подтвердилась при проверке: ${NAME[s.plan] || s.plan}, ${eur(s.eur)}, Pro выдан`, s.id);
        } else if (j.payment_status && j.payment_status !== p.status) {
          await note('check', `Оплата ${NAME[p.plan] || p.plan}: «${p.status}» → «${j.payment_status}»`, p.id);
          // «Связи» (08.12): a payment that failed may be the site's fault (the page, the callback) → a task for Хаким.
          if (j.payment_status === 'failed') await linkTask(secret, 'khazin_hakim', { key: `p${p.id}`, t: `Оплата ${NAME[p.plan] || p.plan} через NOWPayments не прошла (статус failed). Проверь, не ошибка ли сайта: страница оплаты, ответ NOWPayments, обработка подтверждения.`, why: 'Хазин увидел неудачную оплату.' }).catch(() => false);
        }
      } catch (e) { console.error('khazin: check', p.np_id, e?.message); }
      await sb('lm_khazin_mark', { p_secret: secret, p_id: p.id, p_what: 'checked' }).catch(() => null);
    }
  }

  // 2. underpayments: a small one may get Pro by itself (rule «grace»), the rest go to «Решить» with a push once
  const again = await sb('lm_khazin_cron', { p_secret: secret }).catch(() => d);
  for (const p of again?.partial || []) {
    const short = shortEur(p);
    if (R.grace === 'self' && short > 0 && short <= 0.5) {
      const g = await sb('lm_khazin_grant', { p_secret: secret, p_id: p.id }).catch(() => null);
      if (g) { out.grace++; await note('grace', `Недоплата ${eur(short)} (комиссия биржи): Pro выдал сам по твоему правилу`, p.id); continue; }
    }
    out.partial++;
    await note('partial', `Недоплата: ${p.actually_paid ?? 0} из ${p.pay_amount} ${coin(p.pay_currency)} за ${NAME[p.plan] || p.plan}, не хватает ${eur(short)}`, p.id);
    await push('Хазин · недоплата', `Прислали ${p.actually_paid ?? 0} из ${p.pay_amount} ${coin(p.pay_currency)} (${NAME[p.plan] || p.plan}). Решить: дать Pro, попросить доплатить или вернуть.`, 'money_bad');
  }

  // 3. «Pro ends in 3 days»: the letter (rule remind = self); «ask» waits for his button in «Решить»
  if (R.remind === 'self') {
    for (const p of d.renew || []) {
      const full = await sb('lm_khazin_pay', { p_secret: secret, p_id: p.id }).catch(() => null);
      if (!full) continue;
      const ok = await renewLetter(full).catch(() => false);
      await sb('lm_khazin_mark', { p_secret: secret, p_id: p.id, p_what: 'reminded' }).catch(() => null);
      if (ok) { out.reminded++; await note('remind', `Напомнил о продлении: ${NAME[p.plan] || p.plan} до ${new Date(p.until).toLocaleDateString('ru-RU')}`, p.id); }
    }
  }

  // 3b. «Каждый месяц криптой»: what the person chose, so it goes even when the «Pro ends» rule is «ask»
  out.monthly = await subReminders(secret).catch(() => 0);

  // 4. the digest at 08:00 Amsterdam: every day, on Mondays (the week), or only on days with payments
  const a = ams();
  const today = new Date().toISOString().slice(0, 10);
  const want = a.hh === 8 && a.mm < 15 && d.st?.digest_day !== today && (R.digest === 'day' || (R.digest === 'mon' && a.wd === 'Mon') || (R.digest === 'pay' && Number(d.day?.n) > 0));
  if (want || force === 'digest') {
    const w = R.digest === 'mon' || force === 'digest' ? d.week : d.day;
    const span = R.digest === 'mon' || force === 'digest' ? 'Неделя' : 'Сутки';
    const plans = Object.entries(w?.plans || {}).map(([k, n]) => `${NAME[k] || k}: ${n}`).join(', ');
    const text = Number(w?.n) ? `${span}: пришло ${eur(w.eur)}, оплат ${w.n}${plans ? ` (${plans})` : ''}${w.out ? `. Выплачено в Trust Wallet ${Math.round(Number(w.out) * 100) / 100} USDT` : ''}.${d.open ? ` Ждут тебя: ${d.open}.` : ''}` : `${span}: оплат не было.${d.open ? ` Ждут тебя: ${d.open}.` : ''}`;
    await note('digest', text, null, { digest_day: today });
    if (force !== 'digest') await push('Хазин · касса', text);
    out.digest = true;
  }

  await note('', '', null, { last: new Date().toISOString(), error: null, n: out });
  return out;
}

// ===== «все финансы» (08.12.2026, supabase/khazin-all.sql): limits and warnings once an hour =====

const USD_EUR = 0.86; // the same rough rate the room uses when the day's rate is not known
export async function kzWatch(secret, { force = false } = {}) {
  let raw = await sb('lm_kz_raw', { p_secret: secret }).catch(() => null);
  if (!raw?.cfg?.hired) return 'off';
  const hour = new Date().toISOString().slice(0, 13);
  if (!force && raw.cfg.st?.kz_hour === hour) return 'have';
  const push = raw.cfg.rules?.push !== false;
  let fresh = 0;
  // the list of the code (src/kzservices.js) → the register: a new service is under control within the hour
  const sync = await sb('lm_kz_svc_sync', { p_secret: secret, p_list: forRegister() }).catch(() => null); // before kz-services.sql: null
  if (sync?.added?.length || sync?.changed?.length) {
    raw = (await sb('lm_kz_raw', { p_secret: secret }).catch(() => null)) || raw;
    const a = svcCard(sync);
    if (await sb('lm_kz_alert', { p_secret: secret, p_key: `svc:${hour}`, p_level: 'y', p_title: a.title, p_text: a.text, p_st: null }).catch(() => false)) {
      fresh++;
      if (push) await notify(secret, 'Хазин', `${a.title}. ${a.text}`, { url: URL_ROOM, agent: 'khazin', kind: 'info' }).catch(() => 0);
    }
  }
  for (const a of kzChecks(raw, USD_EUR)) {
    const isNew = await sb('lm_kz_alert', { p_secret: secret, p_key: a.key, p_level: a.level, p_title: a.title, p_text: a.text, p_st: null }).catch(() => false);
    if (!isNew) continue;
    fresh++;
    if (push && a.level !== 'i') await notify(secret, a.level === 'r' ? 'Хазин · срочно' : 'Хазин', `${a.title}. ${a.text}`, { url: URL_ROOM, agent: 'khazin', kind: a.level === 'r' ? 'spend' : 'info' }).catch(() => 0);
  }
  await sb('lm_kz_alert', { p_secret: secret, p_key: null, p_level: 'i', p_title: '', p_text: '', p_st: { kz_hour: hour } }).catch(() => null);
  // «Доли бюджета» (09.12.2026): the month's spending for the stop at 100 %, the 80 % warning, Monday's shares
  const bud = await budHour(secret, monthMoney(raw, monthKey(), USD_EUR).vary).catch((e) => `bud error ${e?.message}`);
  return `alerts ${fresh}; ${bud}`;
}

/** The card about services that came to the register or changed there. */
export function svcCard({ added = [], changed = [] }) {
  const title = added.length ? `Взял на учёт новые сервисы: ${added.length}` : `Обновил сервисы: ${changed.length}`;
  const text = [added.length ? `Новые: ${added.join(', ')}.` : '', changed.length ? `Изменились: ${changed.join(', ')}.` : '', 'Проверь цену и дату в «Сервисы».'].filter(Boolean).join(' ');
  return { title, text };
}

/** A receipt on hello@ from a service he does not know (api/_amin.js, every sorted letter) → one card per sender. */
export async function kzBill(secret, m) {
  if (!unknownBill(m)) return false; // most letters: no request to the database
  const raw = await sb('lm_kz_raw', { p_secret: secret }).catch(() => null);
  if (!raw?.cfg?.hired) return false;
  const x = unknownBill(m, raw.services);
  if (!x) return false;
  const title = `Чек от незнакомого сервиса: ${x.name}`;
  const text = `Письмо на hello@: «${String(m.subject || '').slice(0, 120)}». В «Сервисах» его нет. Если это наш, добавь: «Сервисы» → «+ Добавить сервис или подписку». Если ты ничего не покупал, не плати и не нажимай ссылки в письме.`;
  const isNew = await sb('lm_kz_alert', { p_secret: secret, p_key: `bill:${x.key}`, p_level: 'y', p_title: title, p_text: text, p_st: null }).catch(() => false);
  if (isNew && raw.cfg.rules?.push !== false) await notify(secret, 'Хазин', `${title}. ${text}`, { url: URL_ROOM, agent: 'khazin', kind: 'info' }).catch(() => 0);
  return isNew;
}

// «Пополнил Anthropic на 50 долларов» → a record the owner checks before «Записать» (never saved here).
const PARSE = `You turn one short phrase of the owner of the app Living Muslim (Russian or English, often spoken) about money into one JSON record. Reply with JSON only:
{"kind":"spend|topup|income","k":"<service key or empty>","usd":<number>,"cur":"$|€","every":"once|month|year","at":"YYYY-MM-DD or empty","note":"<short Russian note>"}
kind: spend = paid for something; topup = put money on a prepaid balance (пополнил); income = money came in.
k: one of the keys of the services below if the phrase names one, else "".
Dollars unless euros are said (евро, €). every: month for «каждый месяц», «подписка в месяц»; year for «в год»; else once.
at: only when a date is said (today is TODAY). If there is no amount, put usd 0.`;
async function parsePhrase(text, services) {
  const today = new Date().toISOString().slice(0, 10);
  const list = (services || []).map((s) => `${s.k}: ${s.name}`).join('\n');
  const r = await aiClient('khazin').messages.create({
    model: 'claude-haiku-5-5', max_tokens: 300,
    system: `${PARSE.replace('TODAY', today)}\nServices:\n${list}`,
    messages: [{ role: 'user', content: String(text).slice(0, 400) }],
  });
  const t = (r.content || []).map((c) => c.text || '').join('');
  const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  const okK = (services || []).some((s) => s.k === j.k) ? j.k : '';
  return {
    kind: ['spend', 'topup', 'income'].includes(j.kind) ? j.kind : 'spend', k: okK, usd: Math.max(0, Number(j.usd) || 0),
    cur: j.cur === '€' ? '€' : '$', every: ['month', 'year'].includes(j.every) ? j.every : 'once',
    at: /^\d{4}-\d{2}-\d{2}$/.test(j.at || '') ? j.at : today, note: String(j.note || '').slice(0, 200),
  };
}

export async function khazinCron(secret) {
  const m = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', minute: '2-digit' }).format(new Date()));
  if (m % 15 !== 7) return 'skip';
  if (m === 7) await kzWatch(secret).catch((e) => console.error('kzWatch', e?.message));
  try { return await khazinRound(secret); } catch (e) {
    await sb('lm_khazin_note', { p_secret: secret, p_kind: 'error', p_text: String(e?.message || e).slice(0, 300), p_pay: null, p_st: { error: String(e?.message || e).slice(0, 200) } }).catch(() => null);
    throw e;
  }
}

// ===== the owner's buttons =====

export async function khazinOwner(res, b, token, secret) {
  const owner = token && (await asOwner('lm_is_admin', {}, token).catch(() => false));
  if (!owner) return res.status(403).json({ error: 'owner' });
  if (!secret) return res.status(400).json({ error: 'nosecret' });
  try {
    if (b.act === 'check') return res.status(200).json({ r: await khazinRound(secret, { force: true }) });
    if (b.act === 'digest') return res.status(200).json({ r: await khazinRound(secret, { force: 'digest' }) });
    if (b.act === 'watch') return res.status(200).json({ r: await kzWatch(secret, { force: true }) });
    if (b.act === 'parse') {
      const fin = await asOwner('lm_kz_fin', {}, token).catch(() => null);
      try { return res.status(200).json({ rec: await parsePhrase(String(b.text || ''), fin?.services) }); } catch { return res.status(200).json({ error: 'parse' }); }
    }
    const id = String(b.id || '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'id' });
    const p = await sb('lm_khazin_pay', { p_secret: secret, p_id: id });
    if (!p) return res.status(404).json({ error: 'none' });
    if (b.act === 'askpay') {
      if (!isEmail(String(p.email || ''))) return res.status(400).json({ error: 'noemail' });
      const ok = await askPayLetter(p);
      if (!ok) return res.status(502).json({ error: 'mail' });
      await asOwner('lm_khazin_act', { p_id: id, p_act: 'askpay' }, token);
      return res.status(200).json({ ok: true });
    }
    if (b.act === 'remind') {
      if (!isEmail(String(p.email || ''))) return res.status(400).json({ error: 'noemail' });
      const ok = await renewLetter(p);
      if (!ok) return res.status(502).json({ error: 'mail' });
      await sb('lm_khazin_mark', { p_secret: secret, p_id: id, p_what: 'reminded' });
      await sb('lm_khazin_note', { p_secret: secret, p_kind: 'remind', p_text: `Напомнил о продлении по твоей кнопке: ${NAME[p.plan] || p.plan}`, p_pay: id, p_st: null });
      return res.status(200).json({ ok: true });
    }
    if (b.act === 'np') {
      // «Проверить в NOWPayments» on one payment
      if (!npKey() || !p.np_id) return res.status(400).json({ error: 'nokey' });
      const j = await np(`/payment/${encodeURIComponent(p.np_id)}`);
      const s = await save(p.np_id, j);
      if (s?.fresh) await notifyOwner(s).catch(() => false);
      await sb('lm_khazin_mark', { p_secret: secret, p_id: id, p_what: 'checked' });
      return res.status(200).json({ ok: true, status: j.payment_status, paid: j.actually_paid });
    }
    return res.status(400).json({ error: 'act' });
  } catch (e) {
    console.error('khazin owner', e?.message);
    return res.status(500).json({ error: 'fail', detail: String(e?.message || e).slice(0, 200) });
  }
}
