// «Связи» (08.12.2026, разбор команды, макет /mnt/project-files/team-boost/mockup.png экран 6 утверждён): the assistants
// give each other tasks by themselves on these occasions (each can be switched off in «Команда» → «Связи»), at most
// 3 automatic tasks a day from one assistant, and the tasks are answered here every 15 minutes, without the owner
// opening «Штаб». A task that needs code is honestly passed to Claude (the answer ends with «КОД: да», api/_task_run.js).
// Switches: hakim_settings.s.links ({ <key>: false } = off; answer: false = answers wait for the owner as before).
import { SVC, svcUse } from './_svc_owner.js';
import { linkTask, linkCheck, links } from './_link_task.js';
import { teamTaskAdd } from './_rashid_tasks.js';
import { safirNewsPost } from './_safir.js';
import { taskRun, answerable } from './_task_run.js';
import { aiClient } from './_aicost.js';
import { handsBlogRound } from './_hands.js';
import { teamTrustTick } from './_team_trust.js';
import { taskCheckTick } from './_task_check.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Every 15 minutes from api/push-tick.js: answer one open task (the oldest), as the owner would by «Ответить сейчас». */
export async function linksAnswer(secret, oidc) {
  if (!process.env.ANTHROPIC_API_KEY) return 'no ai';
  const cfg = await links(secret).catch(() => null);
  if (!cfg) return 'no sql';
  if (cfg.answer === false) return 'off';
  const view = await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null);
  const list = view?.tasks?.list || [];
  const now = Date.now();
  const x = list
    .filter((y) => y.st === 'ok' && !y.ans && answerable(y) && now - Date.parse(y.sent || y.at || 0) > 5 * 60000 && now - Date.parse(y.sent || y.at || 0) < 7 * 86400000
      && !(y.try_at && now - Date.parse(y.try_at) < 6 * 3600000))
    .sort((a, b) => Date.parse(a.sent || a.at) - Date.parse(b.sent || b.at))[0]
    // «Зависшее» (14.12, хозяева каналов): a task «В работе» with no movement for a day is checked again by its owner
    // (at most twice, a day apart). On the third day Хадиджа's line «Задачи зависли» tells the owner (stuckLine).
    || list.filter((y) => y.st === 'took' && !y.code && !y.hakim && !/Принять/.test(y.by || '') && answerable(y) && (y.nudge || 0) < 2
      && now - Date.parse(y.nudge_at || y.ans_at || y.took || y.sent || y.at || 0) > 86400000 && now - Date.parse(y.sent || y.at || 0) < 14 * 86400000
      && !(y.try_at && now - Date.parse(y.try_at) < 6 * 3600000))
      .map((y) => ({ ...y, again: true }))[0]
    // «Готово = проверено» (20.12, api/_task_check.js): the date passed (redo 1), +1 day Хадиджа asks (2), the check of
    // the site did not confirm «сделал» (3) → the owner runs it again with these words.
    || list.filter((y) => y.redo && (y.st === 'ok' || y.st === 'took') && !y.code && !y.hakim && answerable(y) && !(y.try_at && now - Date.parse(y.try_at) < 6 * 3600000))
      .map((y) => ({ ...y, again: true, redoRun: true }))[0];
  if (!x) return 'none';
  svcUse(secret);
  const AI = Object.fromEntries(['hakim', 'rashid', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'muhtasib', 'safir', 'kutubi', 'muallim', 'hq'].map((k) => [k, aiClient(k)]));
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, setHeader() {} };
  await taskRun(res, { id: x.id, again: !!x.again, nudge: !!x.again }, SVC, AI, secret, oidc).catch((e) => { res.code = 500; res.body = { error: String(e?.message || e).slice(0, 120) }; });
  if (res.code !== 200) {
    // Not again for 6 hours (a pause, no model, a closed task): mark the try on the freshest list.
    const fresh = (await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null))?.tasks?.list;
    if (fresh) await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list: fresh.map((y) => (y.id === x.id ? { ...y, try_at: new Date().toISOString() } : y)) } }], p_st: {} }).catch(() => {});
    return `answer ${x.to} ${res.code} ${res.body?.error || ''}`.trim();
  }
  if (x.again && !x.redoRun) {
    const fresh = (await rpc('lm_rashid_recent', { p_secret: secret, p_days: 1 }).catch(() => null))?.tasks?.list;
    if (fresh) await rpc('lm_rashid_save', { p_secret: secret, p_kv: [{ k: 'tasks', v: { list: fresh.map((y) => (y.id === x.id ? { ...y, nudge: (x.nudge || 0) + 1, nudge_at: new Date().toISOString() } : y)) } }], p_st: {} }).catch(() => {});
    return `rechecked ${x.to} ${x.id}`;
  }
  return `answered ${x.to} ${x.id}`;
}

/** Every 30 minutes: the occasions that look at data of several assistants. */
export async function linksWatch(secret) {
  const out = [];
  // Хабар → Катиба: an important news item about Ramadan or Umrah came out → a post for the main circle.
  const kd = await rpc('lm_khabar_trust_data', { p_secret: secret }).catch(() => null);
  for (const n of kd?.published || []) {
    const topic = n.u?.topic || (n.tag === 'umrah' ? 'umrah' : '');
    if (topic !== 'umrah' && topic !== 'ramadan') continue;
    if (await linkTask(secret, 'khabar_katiba', { key: `n${n.id}`, t: `Вышла важная новость про ${topic === 'umrah' ? 'умру и хадж' : 'Рамадан'}: «${String(n.t).slice(0, 120)}». Подготовь короткий пост в главный круг: что это значит для наших людей и куда нажать в приложении.`, why: 'Хабар опубликовал новость с пользой для тех, кто готовится.' }).catch(() => false)) out.push(`khabar→katiba ${n.id}`);
  }
  // Хабар → Сафир (09.12.2026; 10.12.2026 by himself): the same important news → Сафир puts the post into his plan at once
  // (api/_safir.js safirNewsPost, the owner's «Опубликовать» as always) and the task appears already done. When he cannot
  // (not hired, «Только задача мне» in his room, that day has a news post already), the task waits for the owner as before.
  for (const n of kd?.published || []) {
    const topic = n.u?.topic || (n.tag === 'umrah' ? 'umrah' : '');
    if (topic !== 'umrah' && topic !== 'ramadan') continue;
    const c = await linkCheck(secret, 'khabar_safir', { key: `n${n.id}` }).catch(() => null);
    if (!c) continue;
    const head = `Вышла важная новость про ${topic === 'umrah' ? 'умру и хадж' : 'Рамадан'}: «${String(n.t).slice(0, 120)}».`;
    const why = 'Хабар опубликовал новость, которую стоит показать в соцсетях.';
    const made = await safirNewsPost(secret, n).catch((e) => `error ${String(e?.message || e).slice(0, 80)}`);
    if (made === 'already') continue;
    if (made && typeof made === 'object') {
      const when = new Date(made.at).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
      const iso = new Date().toISOString();
      const nets = made.plats.includes('fb') ? 'Telegram-канал и Facebook' : 'Telegram-канал';
      if (await teamTaskAdd(secret, { to: 'safir', from: c.from, link: c.link, t: `${head} Пост в ${nets} со ссылкой на новость на сайте.`, why,
        extra: { st: 'done', done: iso, by: 'Сафир сделал сам', res: `Черновик поста в плане на ${when}. Текст пишется сам, потом ждёт твоего «Опубликовать» в комнате Сафира.`, item: made.id } }).catch(() => false)) out.push(`khabar→safir ${n.id} item ${made.id}`);
    } else if (await teamTaskAdd(secret, { to: 'safir', from: c.from, link: c.link, t: `${head} Сделай короткий пост для Telegram-канала (и сторис, если подходит) со ссылкой на новость на сайте. Публикация по моему «Опубликовать».`, why }).catch(() => false)) out.push(`khabar→safir ${n.id} task (${made})`);
  }
  // Кутуби → Катиба (09.12.2026): a new book on the shelf «Для всех» → a post about it in the main circle.
  const lib = await rpc('lm_books_lib', {}).catch(() => null);
  const bk = Array.isArray(lib) ? lib[0] : null;
  if (bk?.id && await linkTask(secret, 'kutubi_katiba', { key: `b${bk.id}`, t: `На полке «Для всех» новая книга: «${String(bk.title || '').slice(0, 120)}»${bk.author ? `, ${String(bk.author).slice(0, 80)}` : ''}. Напиши короткий пост в главный круг: о чём книга, кому полезна, и что её можно читать в приложении (Практика → Книги).`, why: 'Кутуби добавил свободную книгу, людям стоит о ней узнать.' }).catch(() => false)) out.push(`kutubi→katiba ${bk.id}`);
  // Мухтасиб → Катиба: one kind of breaking the rules 5+ times in a week → a gentle reminder post.
  const ml = await rpc('lm_mh_labels', { p_secret: secret }).catch(() => null);
  const NAMES = { spam: 'реклама и спам', rude: 'грубость', scam: 'сборы денег и обман', contact: 'телефоны и контакты в постах', photo: 'неподходящие фото', false: 'ложные жалобы' };
  for (const [l, n] of Object.entries(ml || {})) {
    if (n < 5) continue;
    const wk = new Date().toISOString().slice(0, 10);
    if (await linkTask(secret, 'muhtasib_katiba', { key: `${l}:${wk.slice(0, 8)}${Math.floor(Number(wk.slice(8)) / 7)}`, t: `За неделю ${n} случаев: ${NAMES[l] || l}. Напиши мягкий пост-напоминание о правилах круга (без имён и без упрёков), с ссылкой на правила сообщества.`, why: 'Мухтасиб видит, что одно и то же нарушение повторяется.' }).catch(() => false)) out.push(`muhtasib→katiba ${l}`);
  }
  // Башир → Рашид: people ask about one topic often (6+ finds in 2 weeks) → an article idea.
  const bt = await rpc('lm_bashir_topics', { p_secret: secret }).catch(() => null);
  const BT = { new: 'новым мусульманам', namaz: 'намазу', ramadan: 'Рамадану', umrah: 'умре', halal: 'халялю', habits: 'чтению Корана и привычкам', nikah: 'никаху' };
  for (const [t, v] of Object.entries(bt || {})) {
    if ((v?.found || 0) < 6) continue;
    const wk = new Date(); const week = `${wk.getUTCFullYear()}w${Math.floor((wk - new Date(Date.UTC(wk.getUTCFullYear(), 0, 1))) / 604800000)}`;
    if (await linkTask(secret, 'bashir_rashid', { key: `${t}:${week}`, t: `Люди часто спрашивают в сети про тему «${BT[t] || t}» (${v.found} вопросов за 2 недели). Посмотри, есть ли у нас статья, которая на это отвечает, и если нет, предложи тему статьи для «SEO Geo».`, why: 'Башир видит частые вопросы людей.' }).catch(() => false)) out.push(`bashir→rashid ${t}`);
  }
  return out.join('; ') || 'none';
}

/** From api/push-tick.js every minute. */
export async function linksCron(secret, oidc, mm) {
  const out = [];
  if (mm % 30 === 13) out.push(await linksWatch(secret).catch((e) => `watch error: ${String(e?.message || e).slice(0, 100)}`));
  if (mm % 15 === 11) out.push(await linksAnswer(secret, oidc).catch((e) => `answer error: ${String(e?.message || e).slice(0, 100)}`));
  // «Руки» (20.12.2026): Рашид checks the blog authors' tasks himself once a day, 10:41 Amsterdam (api/_hands.js)
  const ams = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  // «Доверие по риску» (20.12.2026, api/_team_trust.js): what is safe goes out by itself, every 5 minutes
  if (mm % 5 === 2) out.push(await teamTrustTick(secret).catch((e) => `trust error: ${String(e?.message || e).slice(0, 100)}`));
  // «Готово = проверено» (20.12): dates, the check of the site, «частично» split, the ladder of late tasks.
  if (mm % 5 === 4) out.push(await taskCheckTick(secret, process.env.ANTHROPIC_API_KEY ? aiClient('hq') : null).catch((e) => `check error: ${String(e?.message || e).slice(0, 100)}`));
  if (ams === '10:41') { svcUse(secret); out.push(await handsBlogRound(secret, aiClient('rashid'), oidc).catch((e) => `blog error: ${String(e?.message || e).slice(0, 100)}`)); }
  return out.join('; ') || 'skip';
}
