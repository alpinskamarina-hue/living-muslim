// The assistant a task is for answers it by itself (08.12.2026, Ильгиз: «чтобы они мне там отвечали, а не ты»).
// Until now a task reached the one it is for («Ждёт → Взял → Сделано»), but nobody answered: Хаким's tasks went to
// Claude's morning review. Now, right after the owner's «Поставить» (or «Ответить сейчас» in the room), the assistant
// takes the task as a question in its own chat, with its own live data and a fresh server check (keys set or not,
// NOWPayments answering, …), and answers in its own voice. The answer is kept on the task (ans), shown under it and
// sent to the owner through Хадиджа (kind 'answer'). A task that needs code, the database or settings is not done
// here: the assistant says so and passes it to Claude (st «Взял», code: true) — the morning review takes it.
// api/ask.js op 'task' { id, again? } → { ans, st, code }. Only the owner (his sign-in reads the assistant's data).
import { tasksWrite } from './_tasks_db.js';
import { hakimAnswer, notify } from './_hakim.js';
import { agentAsk } from './_agent_ask.js';
import { rashidOwner } from './_rashid.js';
import { key as npKey, np } from './_crypto.js';
import { pausedNow, pauseText, NOM } from './_pause.js';
import { taskRules } from './_rashid_tasks.js';
import { SVC, svcRpc } from './_svc_owner.js';
import { HANDS, handsRun } from './_hands.js';
import { KIND_RU, followBlock, hint, openInChain, partialAns, pathOf, redoText, taskKind } from './_task_check.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function rpc(fn, args, token) {
  if (token === SVC) return svcRpc(fn, args); // «Связи»: the server answers a task as the owner (api/_svc_owner.js)
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Who can answer a task by itself. «blog» (the authors of «SEO Geo») and «owner» cannot. */
export const ANSWERS = new Set(['hakim', 'rashid', 'khazin', 'amin', 'katiba', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim']);
const SHE = new Set(['katiba']);
/** Their tasks become rules by the owner's «Принять» (src/components/RashidInbox.tsx): an answer does not close those. */
const ACCEPT = new Set(['khabar', 'bashir', 'muhtasib']);
/** Рашид checks a page task (with url) in Google and closes it himself: no answer for those. */
export const answerable = (x) => ANSWERS.has(x.to) && !(x.to === 'rashid' && x.url);

const has = (k) => Boolean(process.env[k]);

/** A fresh check on the server for this task: which keys are set (never their values) and the live services it names. */
export async function liveChecks(to, text) {
  const t = String(text || '');
  const f = {
    checked_at: new Date().toISOString(),
    deployment: process.env.VERCEL_ENV || 'local',
    note: process.env.VERCEL_ENV === 'production' ? 'основной сайт living-muslim.app' : 'тестовая ссылка: ключей основного сайта тут может не быть',
    keys_set: {
      ANTHROPIC_API_KEY: has('ANTHROPIC_API_KEY'), BREVO_API_KEY: has('BREVO_API_KEY'), VAPID: has('VAPID_PUBLIC') && has('VAPID_PRIVATE'),
      TG_BOT_TOKEN: has('TG_BOT_TOKEN'), TURNSTILE_SECRET: has('TURNSTILE_SECRET'), TREG_TOKEN: has('TREG_TOKEN'),
      NOWPAYMENTS_API_KEY: has('NOWPAYMENTS_API_KEY'), NOWPAYMENTS_IPN_SECRET: has('NOWPAYMENTS_IPN_SECRET'),
      STRIPE_SECRET_KEY: has('STRIPE_SECRET_KEY'), STRIPE_WEBHOOK_SECRET: has('STRIPE_WEBHOOK_SECRET'),
      PUSH_SECRET: has('PUSH_SECRET'), SUPABASE_SERVICE_KEY: has('SUPABASE_SERVICE_KEY'),
    },
  };
  const money = to === 'khazin' || /крипт|crypto|nowpay|usdt|оплат|плат[её]ж|основател|founder|садак|stripe|страйп/i.test(t);
  if (money) {
    const n = {
      api_key_set: has('NOWPAYMENTS_API_KEY'), ipn_secret_set: has('NOWPAYMENTS_IPN_SECRET'),
      ipn_url: 'https://living-muslim.app/api/invest?op=crypto-ipn',
      where_in_code: 'Кнопка оплаты криптой есть в: Pro и Family (src/components/Pro.tsx → CryptoPay), Круг основателей (src/components/Founders.tsx, kind founder, после выбора уровня, рядом с картой), Садака и «Поддержать проект» (SadaqaPay.tsx). Сервер: api/_crypto.js через /api/invest?op=crypto-*. Без NOWPAYMENTS_API_KEY на сервере всё работает в демо-режиме: экраны есть, деньги не списываются. Для Круга основателей и садаки нужен supabase/crypto-more.sql (функция lm_crypto_prepare_ref).',
    };
    try {
      const s = await fetch('https://api.nowpayments.io/v1/status', { signal: AbortSignal.timeout(8000) });
      n.api_status = s.ok ? ((await s.json().catch(() => ({})))?.message || 'OK') : `ответ ${s.status}`;
    } catch (e) { n.api_status = `нет ответа: ${String(e?.message || e).slice(0, 60)}`; }
    if (npKey()) {
      try {
        const j = await np('/merchant/coins');
        const list = j.selectedCurrencies || j.currencies || [];
        n.key_works = true; n.coins_on = list.length; n.coins_sample = list.slice(0, 8);
      } catch (e) { n.key_works = false; n.key_error = String(e?.message || e).slice(0, 160); }
    }
    // Is the SQL for the founders' and sadaqa crypto run? A wrong call of an existing function is 400, a missing one 404.
    try {
      const r = await fetch(`${SB}/rest/v1/rpc/lm_crypto_prepare_ref`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) });
      const body = await r.text();
      n.founders_sql = r.status === 404 && /PGRST202|Could not find/i.test(body) ? 'функции lm_crypto_prepare_ref нет: crypto-more.sql не запущен' : 'функция lm_crypto_prepare_ref есть в базе (crypto-more.sql запущен)';
    } catch { n.founders_sql = 'не удалось проверить'; }
    f.nowpayments = n;
  }
  return f;
}

/** A small stand-in for the response object, to call an assistant's own chat handler and keep its answer. */
function sink() {
  return { code: 200, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, setHeader() {} };
}

/** «Стратегия» → «Начать» (28.12.2026): a point of the plan is work to do now. `then: 'claude'` = the assistant prepares the
 * material and Claude puts it on the site by itself, without another button. Placed before «Зачем»: Рашид reads 1 500 signs. */
export const isPoint = (x) => x.from === 'strategy' && /^Стратегия, пункт /.test(String(x.t || ''));
export const pointLine = (x) => (!isPoint(x) ? '' : x.then === 'claude'
  ? '\nИльгиз нажал «Начать». Подготовь сейчас готовый материал для сайта, до 250 слов: прямой ответ в двух предложениях, план страницы, факты с источниками. Чего не знаешь, не придумывай, назови. На сайт его поставит Claude, это уже решено: не пиши «не умею», строку «КОД: да» не ставь.'
  : '\nИльгиз нажал «Начать». Сделай сейчас свою часть, что можешь, и покажи результат, а не план. Если без правки сайта нельзя, скажи, что именно нужно, и поставь «КОД: да»: это сразу получит Claude.');

/** The assistant's answer in its own chat, with the task rules and the live checks. Returns the text or ''. */
async function answerOf(x, facts, token, AI, secret, oidc) {
  const from = String(x.from || '').startsWith('chat:') ? 'Ильгиз в чате' : x.from === 'strategy' ? 'Ильгиз, из «Стратегии»' : x.from === 'kh:mentor' ? 'Хадиджа, ответы Наставника' : x.from === 'kh:asst' ? 'Хадиджа, она следит за Юсуфом и Марьям' : x.from === 'amin:mail' ? 'Амин, письмо по твоему каналу' : String(x.from || '').endsWith(':note') ? `${NOM[x.from.slice(0, -5)] || 'помощник'}, подсказка соседу` : String(x.from || '').endsWith(':auto') ? `${NOM[x.from.slice(0, -5)] || 'помощник'} сам` : 'Рашид';
  const q = `Задача (дал: ${from}): ${x.t}${pointLine(x)}${x.why ? `\nЗачем: ${x.why}` : ''}`;
  if (x.to === 'hakim') {
    const r = await hakimAnswer(token, [{ role: 'user', content: q }], AI.hakim, { via: 'task', facts });
    return r.status === 200 ? r.text : '';
  }
  const res = sink();
  if (x.to === 'rashid') await rashidOwner(res, { act: 'chat', q, task: { rules: taskRules(false, 'rashid'), facts } }, token, AI.rashid, secret, oidc);
  else await agentAsk(res, { agent: x.to, q, task: { rules: taskRules(ACCEPT.has(x.to), x.to), facts } }, token, AI);
  return res.code === 200 ? String(res.body?.say || '') : '';
}

/** The next 09:00 in Amsterdam (a draft made in the evening or at night goes out the next morning). */
function nextAms9(now = new Date()) {
  for (let h = 1; h <= 36; h++) {
    const t = new Date(now.getTime() + h * 3600000);
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
    if (p.startsWith('09:')) return new Date(t.getTime() - Number(p.slice(3)) * 60000);
  }
  return new Date(now.getTime() + 12 * 3600000);
}

/** «СОСЕДУ: <имя>» → the assistant (any case, a few forms of the names). */
const NEIGHBOR = { хаким: 'hakim', хакиму: 'hakim', рашид: 'rashid', рашиду: 'rashid', сафир: 'safir', сафиру: 'safir', башир: 'bashir', баширу: 'bashir', хазин: 'khazin', хазину: 'khazin', амин: 'amin', амину: 'amin', хабар: 'khabar', хабару: 'khabar', катиба: 'katiba', катибе: 'katiba', марьям: 'katiba', мухтасиб: 'muhtasib', мухтасибу: 'muhtasib', кутуби: 'kutubi', муаллим: 'muallim', муаллиму: 'muallim' };

/** First sentence of an answer, for the short «Итог» line. */
const firstLine = (s) => {
  const l = String(s || '').split('\n').map((y) => y.replace(/^[-*•\s]+/, '').replace(/\*\*/g, '').trim()).find(Boolean) || '';
  return l.length > 160 ? `${l.slice(0, 158)}…` : l;
};

/** POST /api/ask { op: 'task', id, again? }. */
export async function taskRun(res, b, token, AI, secret, oidc) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  const id = String(b.id || '').slice(0, 60);
  const view = await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null);
  const x = (view?.tasks?.list || []).find((y) => y.id === id);
  if (!x) return res.status(404).json({ error: 'none' });
  if (!answerable(x)) return res.status(400).json({ error: 'noagent' });
  if (x.ans && !b.again) return res.status(200).json({ ans: x.ans, st: x.st, code: !!x.code });
  if (x.st !== 'ok' && x.st !== 'took' && !b.again) return res.status(409).json({ error: 'closed' });
  const p = await pausedNow(x.to).catch(() => null);
  if (p) return res.status(423).json({ error: 'paused', text: `${NOM[x.to]} ${pauseText(p)}. Включи в Штабе → Команда.` });

  const facts = await liveChecks(x.to, `${x.t} ${x.why || ''}`);
  if (x.redo) facts.recheck = `${redoText(x)} Прошлый ответ: ${String(x.ans || '').slice(0, 600)}`;
  else if (b.nudge) facts.recheck = `Эта задача у тебя «В работе» больше суток без движения (взял ${String(x.took || x.sent || '').slice(0, 10)}). Проверь заново по своим данным: что изменилось, что мешает и нужен ли шаг Ильгиза. Прошлый ответ: ${String(x.ans || '').slice(0, 600)}`;
  // Хаким sees the open technical tasks, to say «ДУБЛЬ: <id>» instead of a second Claude task (09.12.2026).
  if (x.to === 'hakim') facts.open_tasks = view.tasks.list.filter((y) => y.id !== id && (y.code || y.to === 'hakim') && (y.st === 'ok' || y.st === 'took')).slice(0, 25).map((y) => ({ id: y.id, to: y.to, t: String(y.t || '').slice(0, 200), st: y.st, to_claude: !!y.code }));
  // «Руки» (20.12.2026, api/_hands.js): first the assistant does what it can with its own tools (up to 4 steps), then
  // it answers, and the answer knows what is already done (not «надо сделать», but «сделал»).
  let hands = { steps: [] };
  if (HANDS[x.to]) {
    try { hands = await handsRun({ x, token, secret, client: AI[x.to] || AI.hq, oidc }); } catch (e) { console.error('hands', x.to, e?.message); }
    if (hands.steps.length) facts.hands = { did: hands.steps.map((y) => `${y.ok ? (y.wait ? 'ждёт «Применить» Ильгиза' : 'сделал') : 'не вышло'}: ${y.t}`), note: 'Это ты УЖЕ сделал своими руками перед ответом. В ответе скажи коротко, что сделано (не «надо сделать»), что ждёт кнопки Ильгиза и что осталось. Ильгиз может откатить шаг 24 часа: Штаб → Команда → Руки.', summary: hands.said || undefined };
  }
  // Шаг 6 «Счётчик пользы связей»: a neighbour's task to Катиба (a news item of Хабар, a book of Кутуби) ends with the
  // post itself; it goes into her «Посты» as a draft (supabase/team-links.sql), not as a text for Ильгиз to paste.
  const toDraft = x.to === 'katiba' && !!secret && (!!x.link || /:(auto|note)$/.test(String(x.from || '')));
  if (toDraft) facts.post_out = 'Это задача от соседа на пост в главный круг. В самом конце ответа поставь отдельную строку «ПОСТ:», а под ней только текст поста целиком, как он выйдет в круг (до 1200 знаков, без пометок для Ильгиза). После текста поста отдельная строка «EN:», а под ней тот же пост целиком на простом английском, без русских слов: его увидят те, у кого приложение на английском. Пост сам ляжет в твои черновики «Посты». Если пост не нужен, строку «ПОСТ:» не ставь и скажи почему.';
  let ans = '';
  try { ans = (await answerOf(x, facts, token, AI, secret, oidc)).trim(); } catch (e) { console.error('task run', x.to, e?.message); }
  if (!ans) return res.status(502).json({ error: 'model' });
  // «Хозяева каналов» (14.12): a task from Амин about a letter may end with a reply draft. It goes to «Решить» of Амин
  // (the letter becomes «тебе» with this draft) and leaves hello@ only by the owner's «Отправить».
  let letter = '';
  if (x.mail) {
    const dr = ans.match(/\n?\s*\**ЧЕРНОВИК ПИСЬМА:?\**\s*\n([\s\S]+)$/i);
    if (dr) { letter = dr[1].trim().slice(0, 5000); ans = ans.slice(0, dr.index).trim(); }
    if (letter.length >= 20 && secret) {
      const ok = await rpc('lm_amin_mark', { p_secret: secret, p_id: Number(x.mail), p_patch: { draft: letter, cat: 'owner', status: 'wait' } }).catch(() => false);
      if (ok && token !== SVC) await rpc('lm_amin_act', { p_id: Number(x.mail), p_act: 'owner' }, token).catch(() => null);
      if (ok) ans = `${ans}\n\nЧерновик ответа письмом готов: Штаб → Амин → «Решить». Уйдёт только по твоей кнопке «Отправить».`;
    }
  }
  let made = null;
  if (toDraft) {
    const pm = ans.match(/\n?\s*\**ПОСТ:?\**\s*\n([\s\S]+)$/i);
    // the English of the post stands after its own line «EN:»: without it the English app would show Russian
    const [ruText, enText = ''] = pm ? pm[1].split(/\n\s*\**EN:?\**\s*\n/) : [''];
    const en = /[А-Яа-яЁё]/.test(enText) ? '' : enText.trim().replace(/^["“]|["”]$/g, '').slice(0, 2000);
    const body = pm ? ruText.trim().replace(/^[«"]|[»"]$/g, '').slice(0, 2000) : '';
    if (pm) ans = ans.slice(0, pm.index).trim();
    if (body.length >= 20) {
      const hh = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
      const at = hh >= 7 && hh < 19 ? new Date(Date.now() + 2 * 3600000) : nextAms9();
      const did = await rpc('lm_katiba_add_srv', { p_secret: secret, p_d: { body, en, at: at.toISOString(), kind: 'new', topic: `по задаче: ${String(x.t || '').slice(0, 180)}`, link: x.url ? { url: x.url } : null } }).catch((e) => { console.error('katiba draft', e?.message); return null; });
      if (did) {
        made = { kind: 'draft', id: Number(did), at: at.toISOString() };
        const when = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at);
        ans = `${ans}\n\nЧерновик поста №${did} лежит в «Постах» Катибы на ${when}. Выйдет по твоему «Опубликовать» или по правилу «авто».`;
      }
    }
  }
  const m = ans.match(/\n?\s*КОД:\s*да\s*\.?\s*$/i);
  if (m) ans = ans.slice(0, m.index).trim();
  const dm = x.to === 'hakim' && !m ? ans.match(/\n?\s*ДУБЛЬ:\s*([a-z0-9]+)\s*\.?\s*$/i) : null;
  if (dm) ans = ans.slice(0, dm.index).trim();
  const dup = dm && view.tasks.list.some((y) => y.id === dm[1] && y.id !== id) ? dm[1] : '';
  // 09.12.2026 (схема команды): only Хаким passes work to Claude. Another assistant's «КОД: да» becomes a task for Хаким.
  const code = !!m && x.to === 'hakim';
  // 28.12: a point of «Стратегия» goes straight to Claude (Ильгиз decided it by «Начать»), with the material in the task.
  const direct = x.to !== 'hakim' && isPoint(x) && (!!m || x.then === 'claude');
  let toHakim = (!!m && x.to !== 'hakim') || direct;
  const a = ACCEPT.has(x.to) ? ans.match(/\n?\s*ПРИНЯТЬ:\s*да\s*\.?\s*$/i) : null;
  const accept = !!a;
  if (a) ans = ans.slice(0, a.index).trim();
  // «Подсказки соседям» (14.12): «СОСЕДУ: Рашид — …» lines become tasks of those assistants (at most 2 per answer).
  const notes = [];
  ans = ans.replace(/^\s*[-*•]?\s*\**СОСЕДУ:?\**\s*([А-Яа-яЁё]+)\s*[—–:-]+\s*(.+)$/gim, (all, who, what) => {
    const to = NEIGHBOR[who.toLowerCase()];
    if (to && to !== x.to && notes.length < 2 && String(what).trim().length > 8) notes.push({ to, t: String(what).trim().slice(0, 600) });
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();
  ans = ans.slice(0, 3000);

  // Save on the freshest list (the morning review or another tab may have written it meanwhile).
  const iso = new Date().toISOString();
  const fresh = (await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null))?.tasks?.list || view.tasks.list;
  const she = SHE.has(x.to);
  // 21.12: one open task of Хаким per chain — a second «нужен код» from the same chain joins the first one.
  const hk0 = toHakim ? openInChain(fresh, x, 'hakim') : null;
  if (hk0) toHakim = false;
  const hid = toHakim ? `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` : '';
  let list = fresh.map((y) => {
    if (y.id !== id) {
      // Хаким closed or passed on a code task that came from another assistant: its task follows.
      if (x.to === 'hakim' && x.parent && y.id === x.parent && (y.st === 'ok' || y.st === 'took')) {
        if (code) return { ...y, by: 'Хаким передал Claude в ближайший разбор' };
        return { ...y, st: 'done', done: iso, by: dup ? 'Хаким: уже есть такая задача' : 'Хаким закрыл без Claude', res: firstLine(ans) };
      }
      return y;
    }
    const base = { ...y, ans, ans_at: iso, redo: undefined, ...(hands.steps.length ? { steps: hands.steps.slice(0, 8) } : {}) };
    if (code) return { ...base, st: 'took', took: y.took || iso, code: true, by: 'ответил и передал Claude в ближайший разбор' };
    if (dup) return { ...base, st: 'done', done: iso, code: false, dup, by: `дубль задачи ${dup}`, res: firstLine(ans) };
    if (hk0) return { ...base, st: 'done', done: iso, code: false, hakim: hk0.id, by: 'код уже ждёт у Хакима в этой цепочке', res: firstLine(ans) };
    if (direct) return { ...base, st: 'done', done: iso, code: false, hakim: hid, by: `${she ? 'подготовила и передала' : 'подготовил и передал'} Claude`, res: firstLine(ans), proof: { st: 'ok', note: 'материал у Claude', at: iso } };
    if (toHakim) return { ...base, st: 'took', took: y.took || iso, code: false, hakim: hid, by: `${she ? 'ответила и передала' : 'ответил и передал'} Хакиму: нужен код` };
    // 26.12: advice of a neighbour is taken into account once and closed; a rule for ever is only by his «Сделать правилом».
    if (accept && hint(y)) return { ...base, st: 'done', done: iso, code: false, by: 'Хадиджа: учтено один раз, правилом не стало', res: firstLine(ans), kd: { k: 'once', at: iso }, proof: { st: 'ok', note: 'ответ есть', at: iso } };
    if (accept) return { ...base, st: 'took', took: y.took || iso, code: false, by: 'ответил, ждёт твоего «Принять»' };
    if (made) return { ...base, made, st: 'done', done: iso, code: false, by: 'положила черновик в «Посты»', res: `Черновик поста №${made.id}`, proof: { st: 'ok', note: `черновик №${made.id} в «Постах»`, at: iso } };
    // «Готово = проверено» (20.12, api/_task_check.js): a page or a post is «done» only after the check of the site;
    // «частично» / «не умею» is not «done» by the answer — the 5-minute pass splits it into the done part and the rest.
    const kind = taskKind(y);
    if (((kind === 'page' && pathOf(y)) || (kind === 'post' && y.item)) && !partialAns(ans)) return { ...base, st: 'took', took: y.took || iso, code: false, by: `${she ? 'сделала' : 'сделал'}, проверяю: ${KIND_RU[kind]}`, res: firstLine(ans), proof: { st: 'wait', at: '' } };
    return { ...base, st: 'done', done: iso, code: false, by: `${she ? 'ответила' : 'ответил'} сам${she ? 'а' : ''}`, res: firstLine(ans), ...(partialAns(ans) ? {} : { proof: { st: 'ok', note: 'ответ есть', at: iso } }) };
  });
  if (direct && toHakim) {
    list = [{ id: hid, to: 'hakim', from: `${x.to}:code`, parent: id, t: `${x.t} · поставить на сайт`, why: `Ильгиз нажал «Начать» в «Стратегии». Сделать и прислать тестовую ссылку; если нужен новый экран, сначала макет. ${String(x.why || '').slice(0, 1000)}\nМатериал (${NOM[x.to] || x.to}), факты проверить: ${ans.slice(0, 1800)}`, st: 'took', code: true, at: iso, sent: iso, took: iso, by: `${NOM[x.to] || x.to} ${she ? 'передала' : 'передал'} Claude` }, ...list].slice(0, 200);
  } else if (toHakim) {
    const t = String(x.t || '').replace(/\s+/g, ' ');
    list = [{ id: hid, to: 'hakim', from: `${x.to}:code`, parent: id, t: `${NOM[x.to] || x.to}: нужен код. ${t.length > 600 ? `${t.slice(0, 600)}…` : t}`, why: firstLine(ans), st: 'ok', at: iso, sent: iso }, ...list].slice(0, 200);
  }
  for (const n of notes) {
    if (list.some((y) => y.to === n.to && (y.st === 'ok' || y.st === 'took') && y.t === n.t)) continue;
    if (followBlock(list, x, n.to)) continue;
    list = [{ id: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, to: n.to, from: `${x.to}:note`, parent: id, t: n.t, why: `Подсказка от ${NOM[x.to] || x.to}: ${firstLine(ans)}`.slice(0, 600), st: 'ok', at: iso, sent: iso }, ...list].slice(0, 200);
  }
  await tasksWrite(fresh, list, { by: NOM[x.to] || x.to, token, secret });

  // To the owner through Хадиджа: «answer» goes at once by default (her switch «Ответ на твою задачу»).
  if (secret) {
    const name = NOM[x.to] || x.to;
    await notify(secret, `${name} ${she ? 'ответила' : 'ответил'} на задачу`, `${firstLine(ans)}${code ? ' Хаким передал Claude.' : direct ? ' Материал передан Claude.' : toHakim ? ' Передано Хакиму.' : dup ? ' Такая задача уже есть.' : accept && !hint(x) ? ' Ждёт твоего «Принять».' : ''}`, { agent: x.to, kind: 'answer', url: `/app/?go=${x.to === 'katiba' ? 'katiba' : x.to}` }).catch(() => 0);
  }
  const mine = list.find((y) => y.id === id);
  return res.status(200).json({ ans, st: mine?.st || (code || accept || toHakim ? 'took' : 'done'), proof: mine?.proof, code, accept, hakim: hid || undefined, dup: dup || undefined, steps: hands.steps.length ? hands.steps : undefined });
}
