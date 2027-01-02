// «Руки помощникам» (20.12.2026, шаг 1 плана «Почему буксуют помощники Штаба», макет /mnt/project-files/team-hands
// утверждён Ильгизом: «Шаг сделал, я проверил, дальше»). Until now a task ended with a text: the assistant wrote what
// should be done, and nothing was done until the owner pressed a button somewhere. Now Сафир, Рашид, Хаким, Катиба,
// Хабар and Башир do the work themselves with their own tools, in up to 4 steps (a loop: the model picks a tool, we run
// it, it sees the result), and only then answer the task (api/_task_run.js, the answer sees the steps).
//   green «сам, с откатом»  — the step is done at once and written to the journal (supabase/team-hands.sql); the owner
//                             can undo it for 24 hours in «Штаб → Команда → Руки»;
//   yellow «ты жмёшь»       — a change of something already published (a post in Telegram, YouTube, Instagram, Facebook)
//                             waits in «Решить» with «было / стало» and «Применить»;
//   grey «нельзя»           — no tool exists: deleting what is out, video over the budget, writing to people, money.
// Limits: 4 steps and $0.10 a task; each hand has a switch (lm_team_hands_cfg). Not a Vercel function (the «_»).
import { tasksPatch } from './_tasks_db.js';
import { SONNET } from './_route.js';
import { costOf } from './_aicost.js';
import { withLearn } from './_learn.js';
import { SVC, svcRpc } from './_svc_owner.js';
import { notify } from './_hakim.js';
import { indexNow } from './_blog.js';
import { NOM } from './_pause.js';
import { safirOutEdit, safirOutRemove, safirAddOne, OUT_NETS, NET_NAME } from './_safir.js';
import { smallFix, trustOn } from './_team_trust.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const SITE = 'https://living-muslim.app';
export const MAX_STEPS = 4;
export const MAX_USD = 0.10;
const UNDO_H = 24;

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

// ---------- the hands: what each one may do (the same list is in src/hands.ts for the screen) ----------
const id = { type: 'integer', description: 'id из твоих данных' };
const str = (d) => ({ type: 'string', description: d });
/** risk: read (only looks), auto (does it, can be undone), wait (waits for the owner's «Применить»). */
export const HANDS = {
  safir: [
    { name: 'safir_post_edit', risk: 'auto', ru: 'Поправить черновик поста', d: 'Поправить текст поста, который ещё НЕ вышел (статус plan/todo/script/shoot/ready/sched). Для Telegram-поста это text, для ролика caption и title.', p: { id, text: str('новый текст поста или подпись ролика'), title: str('новый заголовок ролика, если нужен') }, req: ['id', 'text'] },
    { name: 'safir_post_move', risk: 'auto', ru: 'Перенести время', d: 'Перенести время поста, который ещё не вышел.', p: { id, at: str('новое время ISO, например 2026-12-21T09:30:00+01:00') }, req: ['id', 'at'] },
    { name: 'safir_post_skip', risk: 'auto', ru: 'Снять из плана (в «Пропущено»)', d: 'Снять пост из плана, если он устарел или повторяет другой. Он не удаляется, переходит в «Пропущено».', p: { id, why: str('почему, одной фразой') }, req: ['id', 'why'] },
    { name: 'safir_post_add', risk: 'auto', ru: 'Добавить пост в план', d: 'Добавить в план новый пост: ты сам напишешь его по пожеланию. kind: tg (пост в канал), ig (картинка), reel (ролик).', p: { at: str('время ISO'), kind: { type: 'string', enum: ['tg', 'ig', 'reel'] }, wish: str('о чём пост и что важно') }, req: ['at', 'kind', 'wish'] },
    { name: 'safir_out_fix', risk: 'wait', ru: 'Правка вышедшего поста (Telegram, YouTube, Instagram, Facebook, Threads)', d: 'Предложить правку поста, который УЖЕ ВЫШЕЛ (status out) в одной сети. Сам не меняется: Ильгиз увидит «было / стало» и нажмёт «Применить».', p: { id, net: { type: 'string', enum: OUT_NETS }, text: str('новый полный текст (для YouTube описание)'), title: str('для YouTube: новый заголовок'), why: str('что исправил и зачем') }, req: ['id', 'net', 'text', 'why'] },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче', d: 'Дописать своё замечание к уже открытой задаче доски по её id (например, замечания к постам в задачу Сафира). Задачу не меняет и не закрывает: Claude видит замечания на ближайшем разборе (07:37, 13:07, 18:07 Амстердам).', p: { task: str('id задачи'), t: str('замечание по пунктам, коротко и по делу') }, req: ['task', 't'] },
  ],
  rashid: [
    { name: 'page_check', risk: 'read', ru: 'Проверить страницу (ответ, noindex, sitemap)', d: 'Открыть страницу сайта: код ответа, title, noindex, canonical, есть ли она в sitemap. Можно RU и EN адрес.', p: { url: str('адрес или путь, например /blog/umrah-checklist') }, req: ['url'] },
    { name: 'page_ping', risk: 'auto', ru: 'Сообщить поисковикам (IndexNow: Bing, Яндекс)', d: 'Отправить адреса в IndexNow (Bing, Яндекс; ChatGPT ищет через Bing). Только страницы, которые отвечают 200.', p: { urls: { type: 'array', items: { type: 'string' }, description: 'до 10 адресов' } }, req: ['urls'] },
    { name: 'task_close', risk: 'auto', ru: 'Закрыть задачу, когда проверил', d: 'Закрыть задачу доски (свою или авторов блога), когда ты проверил, что она сделана: страница вышла и отвечает 200.', p: { task: str('id задачи'), res: str('итог одной фразой: что проверил') }, req: ['task', 'res'] },
    { name: 'task_later', risk: 'auto', ru: 'Перепроверить через N дней', d: 'Отложить проверку задачи: вернёшься к ней через N дней (например, проверить Google через 3 дня).', p: { task: str('id задачи'), days: { type: 'integer', minimum: 1, maximum: 7 }, why: str('что проверишь') }, req: ['task', 'days', 'why'] },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче', d: 'Дописать своё замечание к уже открытой задаче доски по её id (например, замечания к постам в задачу Сафира). Задачу не меняет и не закрывает: Claude видит замечания на ближайшем разборе (07:37, 13:07, 18:07 Амстердам).', p: { task: str('id задачи'), t: str('замечание по пунктам, коротко и по делу') }, req: ['task', 't'] },
  ],
  hakim: [
    { name: 'page_check', risk: 'read', ru: 'Проверить сервис или страницу вживую', d: 'Открыть адрес сайта или API (только living-muslim.app): код ответа, время, title, noindex.', p: { url: str('адрес или путь') }, req: ['url'] },
    { name: 'task_find', risk: 'read', ru: 'Найти похожие задачи (дубли)', d: 'Найти на доске задачи по словам, чтобы не делать дубль.', p: { q: str('2–4 слова') }, req: ['q'] },
    { name: 'task_note', risk: 'auto', ru: 'Дописать замечание к задаче', d: 'Дописать своё замечание к уже открытой задаче доски по её id (например, замечания к постам в задачу Сафира). Задачу не меняет и не закрывает: Claude видит замечания на ближайшем разборе (07:37, 13:07, 18:07 Амстердам).', p: { task: str('id задачи'), t: str('замечание по пунктам, коротко и по делу') }, req: ['task', 't'] },
  ],
  katiba: [
    { name: 'katiba_edit', risk: 'auto', ru: 'Переписать черновик, поставить время', d: 'Поправить черновик поста круга, который ещё не вышел: текст (body), английский (en), время (at). Меняешь текст — всегда дай и новый английский.', p: { id, body: str('новый текст'), en: str('английский текст'), at: str('время ISO') }, req: ['id'] },
    { name: 'katiba_skip', risk: 'auto', ru: 'Убрать черновик', d: 'Убрать черновик, который устарел или повторяет другой (можно вернуть).', p: { id, why: str('почему') }, req: ['id', 'why'] },
  ],
  khabar: [
    { name: 'khabar_edit', risk: 'auto', ru: 'Переписать черновик новости', d: 'Поправить новость, которая ещё не вышла: body (русский), en (английский).', p: { id, body: str('новый текст'), en: str('английский текст') }, req: ['id'] },
    { name: 'khabar_skip', risk: 'auto', ru: 'Убрать новость', d: 'Убрать новость, которая устарела или не подтверждена (можно вернуть).', p: { id, why: str('почему') }, req: ['id', 'why'] },
  ],
  bashir: [
    { name: 'bashir_edit', risk: 'auto', ru: 'Переписать ответ', d: 'Поправить черновик ответа человеку (ещё не опубликован): reply.', p: { id, reply: str('новый ответ') }, req: ['id', 'reply'] },
    { name: 'bashir_archive', risk: 'auto', ru: 'Убрать старые черновики в архив', d: 'Убрать в архив черновики, на которые отвечать уже поздно (старше 3 дней) или не нужно. Можно вернуть.', p: { ids: { type: 'array', items: { type: 'integer' }, description: 'до 20 id' }, why: str('почему') }, req: ['ids', 'why'] },
  ],
};
/** What none of them may do (shown grey on the screen). */
export const NEVER = {
  safir: ['Удалить вышедший пост', 'Видео сверх бюджета', 'Писать людям в комментариях'],
  rashid: ['Менять тексты статей', 'Удалять страницы'],
  hakim: ['Менять код и базу (это Claude после твоего «Выложить»)'],
  katiba: ['Опубликовать пост'], khabar: ['Опубликовать новость'], bashir: ['Опубликовать ответ от твоего имени'],
};
export const HAND_AGENTS = Object.keys(HANDS);
const toolOf = (agent, name) => (HANDS[agent] || []).find((t) => t.name === name);

/** The switches: cfg.off = { agent: true } (all hands of that one) and cfg.tool = { 'agent.tool': false }. */
export const handOn = (cfg, agent, name) => !(cfg?.off?.[agent]) && cfg?.tool?.[`${agent}.${name}`] !== false;

// ---------- the journal ----------
async function journal(secret, a) {
  return rpc('lm_team_act_add', { p_secret: secret, p_a: a }).catch((e) => { console.error('hands journal', e?.message); return null; });
}

// ---------- doing it ----------
const abs = (u) => { const s = String(u || '').trim(); if (/^https?:\/\//.test(s)) return s; return `${SITE}${s.startsWith('/') ? '' : '/'}${s}`; };
const ours = (u) => { try { const h = new URL(u).hostname; return h === 'living-muslim.app' || h.endsWith('.living-muslim.app'); } catch { return false; } };
let SITEMAP = null;
async function inSitemap(u) {
  if (!SITEMAP) {
    const get = (p) => fetch(`${SITE}${p}`, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
    SITEMAP = `${await get('/sitemap.xml')}${await get('/news-sitemap.xml')}`;
  }
  const path = new URL(u).pathname.replace(/\/$/, '');
  return SITEMAP.includes(`${SITE}${path}<`) || SITEMAP.includes(`${SITE}${path}/<`);
}
export async function pageCheck(url) {
  const u = abs(url);
  if (!ours(u)) return { error: 'только адреса living-muslim.app' };
  const t0 = Date.now();
  try {
    const r = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': 'LivingMuslimHakim/1.0 (+https://living-muslim.app)' }, signal: AbortSignal.timeout(12000) });
    const html = r.status === 200 ? await r.text() : '';
    const title = (html.match(/<title[^>]*>([^<]{0,160})/i) || [])[1] || '';
    const robots = (html.match(/<meta[^>]+name=["']robots["'][^>]*content=["']([^"']+)/i) || [])[1] || '';
    const canon = (html.match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i) || [])[1] || '';
    return { url: u, status: r.status, ms: Date.now() - t0, to: r.headers.get('location') || undefined, title: title.trim(), noindex: /noindex/i.test(robots) || /noindex/i.test(r.headers.get('x-robots-tag') || ''), canonical: canon || undefined, in_sitemap: await inSitemap(u).catch(() => null) };
  } catch (e) { return { url: u, error: String(e?.message || e).slice(0, 120) }; }
}

/** Run one tool. ctx = { agent, x (the task), token, secret, data, client, oidc }. → { out (for the model), step }. */
async function runTool(ctx, name, inp) {
  const { agent, x, token, secret } = ctx;
  const t = toolOf(agent, name);
  if (!t) return { out: { error: 'нет такой руки' } };
  if (!handOn(ctx.cfg, agent, name)) return { out: { error: 'эта рука выключена Ильгизом' }, step: { k: name, t: `${t.ru}: выключено`, ok: false } };
  const base = { agent, task: x.id, kind: name };
  const items = ctx.data?.items || ctx.data?.drafts || [];
  const one = (iid) => items.find((y) => Number(y.id) === Number(iid));
  try {
    // ----- Сафир -----
    if (name === 'safir_post_edit' || name === 'safir_post_move' || name === 'safir_post_skip') {
      const d = one(inp.id);
      if (!d) return { out: { error: 'нет поста с таким id в твоих данных' } };
      if (['out', 'skip', 'fail'].includes(d.status)) return { out: { error: `пост уже ${d.status}: вышедшее правится только через safir_out_fix` } };
      let patch, undo, title;
      if (name === 'safir_post_edit') {
        const s = d.script || {};
        const reel = d.kind === 'reel';
        patch = { script: reel ? { caption: clip(inp.text, 2200), ...(inp.title ? { title: clip(inp.title, 90) } : {}) } : { text: clip(inp.text, 4000), parts: null, html: null } };
        undo = { script: reel ? { caption: s.caption ?? null, title: s.title ?? null } : { text: s.text ?? null, parts: s.parts ?? null, html: s.html ?? null } };
        title = `Поправил черновик «${clip(d.topic, 80)}»`;
      } else if (name === 'safir_post_move') {
        const at = new Date(inp.at);
        if (!(at.getTime() > Date.now())) return { out: { error: 'время в прошлом или неверное' } };
        patch = { at: at.toISOString() }; undo = { at: d.at };
        title = `Перенёс «${clip(d.topic, 80)}» на ${at.toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
      } else {
        patch = { status: 'skip' }; undo = { status: d.status };
        title = `Снял из плана «${clip(d.topic, 80)}»: ${clip(inp.why, 160)}`;
      }
      await rpc('lm_safir_srv', { p_secret: secret, p_upd: [{ id: d.id, patch }] });
      const aid = await journal(secret, { ...base, title, data: { id: d.id, patch }, undo: { fn: 'safir', id: d.id, patch: undo } });
      return { out: { ok: true }, step: { k: name, t: title, ok: true, act: aid } };
    }
    if (name === 'safir_post_add') {
      const at = new Date(inp.at);
      if (!(at.getTime() > Date.now())) return { out: { error: 'время в прошлом или неверное' } };
      const r = await safirAddOne(secret, ctx.client, ctx.oidc, { at: at.toISOString(), kind: inp.kind, wish: clip(inp.wish, 600) });
      const nid = r?.id;
      if (!nid) return { out: { error: r?.error || 'не добавилось' } };
      const title = `Добавил пост в план: ${clip(inp.wish, 120)}`;
      const aid = await journal(secret, { ...base, title, data: { id: nid, at: at.toISOString(), kind: inp.kind }, undo: { fn: 'safir', id: nid, patch: { status: 'skip' } } });
      return { out: { ok: true, id: nid }, step: { k: name, t: title, ok: true, act: aid } };
    }
    if (name === 'safir_out_fix') {
      const d = one(inp.id);
      if (!d) return { out: { error: 'нет поста с таким id' } };
      if (!d.pub?.[inp.net]?.id) return { out: { error: `пост не выходил в ${NET_NAME[inp.net] || inp.net}` } };
      const s = d.script || {};
      const before = inp.net === 'yt' ? `${s.net?.yt?.title || s.title || d.topic}\n\n${s.net?.yt?.desc || s.caption || ''}` : inp.net === 'tg' && d.kind !== 'reel' ? String(s.text || '') : inp.net === 'fb' || inp.net === 'th' ? String(s.net?.[inp.net]?.text || s.text || s.caption || '') : String(s.caption || '');
      const title = `Правка вышедшего «${clip(d.topic, 70)}» в ${NET_NAME[inp.net]}: ${clip(inp.why, 140)}`;
      // «Доверие» (шаг 2, 20.12.2026): a small typo fix in Telegram is applied at once, with «Откатить» 24 hours
      if (inp.net === 'tg' && trustOn(ctx.cfg, 'safir_typo') && smallFix(before, inp.text)) {
        const r = await safirOutEdit(secret, d.id, 'tg', { text: clip(inp.text, 4000) });
        if (r.ok) {
          const t2 = `Исправил опечатку в вышедшем «${clip(d.topic, 70)}»: ${clip(inp.why, 120)}`;
          const aid = await journal(secret, { ...base, kind: 'safir_typo', title: t2, data: { id: d.id, net: 'tg', before: clip(before, 4000), text: clip(inp.text, 4000), link: d.pub.tg.url || '' }, undo: { fn: 'safir_out', id: d.id, net: 'tg', text: clip(before, 4000) } });
          return { out: { ok: true, applied: 'мелкая правка применена сразу' }, step: { k: name, t: t2, ok: true, act: aid } };
        }
      }
      const aid = await journal(secret, { ...base, risk: 'wait', status: 'wait', title, data: { id: d.id, net: inp.net, topic: d.topic, link: d.pub[inp.net].url || '', before: clip(before, 4000), text: clip(inp.text, 4000), title: clip(inp.title, 100), why: clip(inp.why, 300) } });
      if (aid) await notify(secret, `${NOM[agent] || agent}: правка вышедшего поста`, `${title}. Нажми «Применить» в «Решить».`, { agent, kind: 'ask', url: '/hq' }).catch(() => 0);
      return { out: { ok: true, waits: 'Ильгиз увидит «было / стало» и нажмёт «Применить»' }, step: { k: name, t: title, ok: true, wait: true, act: aid } };
    }
    // ----- Рашид, Хаким -----
    if (name === 'page_check') {
      const r = await pageCheck(inp.url);
      return { out: r, step: { k: name, t: r.error ? `Проверил ${clip(inp.url, 80)}: ${r.error}` : `Проверил ${new URL(r.url).pathname}: ${r.status}${r.noindex ? ', noindex' : ''}${r.in_sitemap === false ? ', нет в sitemap' : r.in_sitemap ? ', в sitemap' : ''}`, ok: !r.error && r.status === 200 } };
    }
    if (name === 'page_ping') {
      const urls = (Array.isArray(inp.urls) ? inp.urls : []).map(abs).filter(ours).slice(0, 10);
      const ok = [];
      for (const u of urls) { const c = await pageCheck(u); if (c.status === 200 && !c.noindex) ok.push(u); }
      if (!ok.length) return { out: { error: 'ни один адрес не отвечает 200 без noindex' } };
      const sent = await indexNow(ok).catch(() => false);
      const title = `Сообщил поисковикам (IndexNow): ${ok.map((u) => new URL(u).pathname).join(', ')}`;
      const aid = sent ? await journal(secret, { ...base, title, data: { urls: ok } }) : null;
      return { out: { ok: !!sent, urls: ok }, step: { k: name, t: sent ? title : 'IndexNow не принял адреса', ok: !!sent, act: aid } };
    }
    if (name === 'task_close' || name === 'task_later' || name === 'task_find' || name === 'task_note') {
      const view = await rpc('lm_rashid_state', { p_days: 1 }, token);
      const list = view?.tasks?.list || [];
      if (name === 'task_find') {
        const words = String(inp.q || '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
        const hits = list.filter((y) => y.id !== x.id && words.some((w) => String(y.t || '').toLowerCase().includes(w))).slice(0, 8).map((y) => ({ id: y.id, to: y.to, st: y.st, t: clip(y.t, 200) }));
        return { out: { hits }, step: { k: name, t: hits.length ? `Нашёл похожих задач: ${hits.length}` : 'Похожих задач нет', ok: true } };
      }
      const y = list.find((z) => z.id === String(inp.task));
      if (!y) return { out: { error: 'нет такой задачи' } };
      if (y.st === 'done') return { out: { error: 'задача уже закрыта' } };
      const iso = new Date().toISOString();
      if (name === 'task_note') {
        const t = clip(inp.t, 1000);
        if (!t) return { out: { error: 'пустое замечание' } };
        const notes = [...(Array.isArray(y.notes) ? y.notes : []), { t, by: agent, at: iso }].slice(-20);
        await tasksPatch({ [y.id]: { notes } }, { by: NOM[agent] || agent, token, secret });
        const title = `Дописал замечание к задаче «${clip(y.t, 80)}»`;
        const aid = await journal(secret, { ...base, title, data: { task: y.id, note: t }, undo: { fn: 'task', id: y.id, patch: { notes: y.notes ?? null } } });
        return { out: { ok: true, notes: notes.length }, step: { k: name, t: title, ok: true, act: aid } };
      }
      const patch = name === 'task_close'
        ? { st: 'done', done: iso, by: `${NOM[agent] || agent} проверил и закрыл`, res: clip(inp.res, 300) }
        : { later: new Date(Date.now() + Math.max(1, Math.min(7, Number(inp.days) || 3)) * 86400000).toISOString(), rem: clip(inp.why, 300) };
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, y[k] ?? null]));
      await tasksPatch({ [y.id]: patch }, { by: NOM[agent] || agent, token, secret });
      const title = name === 'task_close' ? `Закрыл задачу «${clip(y.t, 90)}»: ${clip(inp.res, 140)}` : `Перепроверю через ${patch.later ? Math.round((Date.parse(patch.later) - Date.now()) / 86400000) : 3} дн.: ${clip(inp.why, 120)}`;
      const aid = await journal(secret, { ...base, title, data: { task: y.id, patch }, undo: { fn: 'task', id: y.id, patch: before } });
      return { out: { ok: true }, step: { k: name, t: title, ok: true, act: aid } };
    }
    // ----- Катиба, Хабар, Башир: drafts that are not out -----
    const DR = { katiba_edit: ['katiba', ['body', 'en', 'at']], khabar_edit: ['khabar', ['body', 'en']], bashir_edit: ['bashir', ['reply']] };
    if (DR[name]) {
      const [who, keys] = DR[name];
      const d = one(inp.id);
      if (!d) return { out: { error: 'нет черновика с таким id в твоих данных' } };
      const patch = {};
      for (const k of keys) if (inp[k]) patch[k] = k === 'at' ? new Date(inp.at).toISOString() : clip(inp[k], 2400);
      if (!Object.keys(patch).length) return { out: { error: 'нечего менять' } };
      if (who === 'katiba' && patch.body && !patch.en) return { out: { error: 'дай и английский текст (en): этот пост видят и те, у кого приложение на английском' } };
      const saved = await rpc(`lm_${who}_edit`, { p_id: Number(d.id), p_patch: patch }, token);
      if (!saved) return { out: { error: 'черновик уже вышел или не найден' } };
      const before = Object.fromEntries(Object.keys(patch).map((k) => [k, d[k] ?? '']));
      const title = `${name === 'bashir_edit' ? 'Переписал ответ' : who === 'katiba' ? 'Поправила черновик' : 'Переписал новость'} «${clip(d.topic || d.title || d.body || d.id, 70)}»`;
      const aid = await journal(secret, { ...base, title, data: { id: d.id, patch, before }, undo: { fn: who, id: d.id, patch: before } });
      return { out: { ok: true }, step: { k: name, t: title, ok: true, act: aid } };
    }
    const SK = { katiba_skip: 'katiba', khabar_skip: 'khabar', bashir_archive: 'bashir' };
    if (SK[name]) {
      const who = SK[name];
      const ids = (name === 'bashir_archive' ? (Array.isArray(inp.ids) ? inp.ids : []) : [inp.id]).map(Number).filter((n) => one(n)).slice(0, 20);
      if (!ids.length) return { out: { error: 'нет таких черновиков' } };
      const done = [];
      for (const n of ids) {
        const r = await rpc(`lm_${who}_act`, who === 'bashir' ? { p_id: n, p_act: 'skip', p_mode: null } : { p_id: n, p_act: 'skip' }, token).catch(() => null);
        if (r?.r === 'ok') done.push(n);
      }
      if (!done.length) return { out: { error: 'не убралось (уже вышло или убрано)' } };
      const title = name === 'bashir_archive' ? `Убрал в архив черновиков: ${done.length} (${clip(inp.why, 120)})` : `${who === 'katiba' ? 'Убрала' : 'Убрал'} черновик: ${clip(inp.why, 140)}`;
      const aid = await journal(secret, { ...base, title, data: { ids: done }, undo: { fn: `${who}_back`, ids: done } });
      return { out: { ok: true, ids: done }, step: { k: name, t: title, ok: true, act: aid } };
    }
    return { out: { error: 'не умею' } };
  } catch (e) {
    const m = String(e?.message || e).slice(0, 160);
    console.error('hands tool', agent, name, m);
    return { out: { error: m }, step: { k: name, t: `${t.ru}: не получилось (${m.slice(0, 80)})`, ok: false } };
  }
}

/** The assistant's data for the steps (the same its room reads), trimmed. */
const DATA = { safir: ['lm_safir_state', { p_days: 30 }], katiba: ['lm_katiba_list', { p_days: 7 }], khabar: ['lm_khabar_state', { p_days: 5 }], bashir: ['lm_bashir_state', { p_days: 10 }], rashid: ['lm_rashid_state', { p_days: 3 }], hakim: ['lm_admin_hakim_stats', {}] };
function slim(agent, data) {
  if (!data) return null;
  if (agent === 'safir') return { items: (data.items || []).slice(0, 60).map((d) => ({ id: d.id, at: d.at, kind: d.kind, status: d.status, topic: d.topic, plats: d.plats, text: clip(d.script?.text, 900), title: d.script?.title, caption: clip(d.script?.caption, 700), yt: d.script?.net?.yt, out: Object.fromEntries(Object.entries(d.pub || {}).filter(([k, v]) => OUT_NETS.includes(k) && v?.id).map(([k, v]) => [k, v.url || true])) })), cfg: { plats: data.cfg?.plats } };
  if (agent === 'katiba') return { drafts: (data.drafts || []).slice(0, 40).map((d) => ({ id: d.id, at: d.at, status: d.status, topic: d.topic, body: clip(d.body, 800), en: clip(d.en, 300) })) };
  if (agent === 'khabar') return { items: (data.items || []).slice(0, 40).map((d) => ({ id: d.id, day: d.day, status: d.status, body: clip(d.body, 700), en: clip(d.en, 200), srcs: (d.srcs || []).slice(0, 2) })) };
  if (agent === 'bashir') return { items: (data.items || []).slice(0, 50).map((d) => ({ id: d.id, created: d.created, status: d.status, plat: d.plat, place: d.place, title: clip(d.title, 160), q: clip(d.body, 300), reply: clip(d.reply, 600) })) };
  if (agent === 'rashid') return { tasks: (data.tasks?.list || []).filter((y) => y.st !== 'done').slice(0, 40).map((y) => ({ id: y.id, to: y.to, from: y.from, st: y.st, t: clip(y.t, 300), url: y.url, sent: y.sent, later: y.later })), urls: (data.urls || []).slice?.(0, 30) };
  return { json: JSON.stringify(data).slice(0, 20000) };
}

/** The steps of a task. → { steps: [{k, t, ok, act?, wait?}], usd } (empty when the hands are off or not set up). */
export async function handsRun({ x, token, secret, client, oidc }) {
  const agent = x.to;
  if (!HANDS[agent] || !secret || !client || !process.env.ANTHROPIC_API_KEY) return { steps: [], usd: 0 };
  const H = await rpc('lm_team_hands', { p_secret: secret }).catch(() => null);
  if (!H) return { steps: [], usd: 0, off: 'sql' }; // supabase/team-hands.sql is not run: answer as before
  const cfg = H.cfg || {};
  if (cfg.off?.[agent]) return { steps: [], usd: 0, off: 'agent' };
  const tools = HANDS[agent].filter((t) => handOn(cfg, agent, t.name));
  if (!tools.length) return { steps: [], usd: 0, off: 'tools' };
  const raw = await rpc(DATA[agent][0], DATA[agent][1], token).catch(() => null);
  const ctx = { agent, x, token, secret, client, oidc, cfg, data: raw };
  const name = NOM[agent] || agent;
  const system = `Ты ${name}, помощник команды Living Muslim (living-muslim.app). Тебе дали задачу. Теперь у тебя есть РУКИ: инструменты, которыми ты сам делаешь работу, а не только пишешь, что надо сделать.
Правила:
- Сначала подумай, что из задачи ты можешь сделать своими инструментами. Сделай это: не больше ${MAX_STEPS} вызовов инструментов.
- Делай только то, что просит задача. Не трогай другое. Не выдумывай id: бери их из ТВОИХ ДАННЫХ.
- Пост, который уже вышел, сам не меняется: предложи правку через safir_out_fix, Ильгиз нажмёт «Применить».
- Нельзя: удалять вышедшее, публиковать, писать людям, тратить деньги. Для этого инструментов нет — так и скажи.
- Если инструментами тут ничего не сделать (нужен код, база, настройки, или задача только про совет), не вызывай ничего и ответь одной строкой «Руками: нечего».
- Когда закончил, одной-двумя строками по-русски: что сделал и что осталось.
Сейчас (UTC): ${new Date().toISOString()}. Амстердам UTC+1.
ТВОИ ДАННЫЕ (JSON): ${JSON.stringify(slim(agent, raw) || { unavailable: true }).slice(0, 40000)}`;
  const q = `Задача: ${x.t}${x.why ? `\nЗачем: ${x.why}` : ''}${x.ans ? `\nТвой прошлый ответ: ${clip(x.ans, 800)}` : ''}`;
  const spec = tools.map((t) => ({ name: t.name, description: `${t.d}${t.risk === 'wait' ? ' (ждёт «Применить» Ильгиза; мелкая опечатка в Telegram применяется сразу)' : t.risk === 'auto' ? ' (делается сразу, Ильгиз может откатить 24 ч)' : ' (только смотрит)'}`, input_schema: { type: 'object', properties: t.p, required: t.req } }));
  const ai = client;
  const msgs = [{ role: 'user', content: q }];
  // 21.12.2026: «Обучение» (withLearn) picks the pieces of materials by the LAST message. On round 2+ that is a
  // tool_result, so the system prompt changed between rounds and the API refused the thinking block of round 1
  // («Invalid signature in thinking block… system prompt differs»): Хаким and Рашид lost every multi-step task.
  // The training is added once, by the task itself, and the same system goes to every round.
  const sys = (await withLearn(agent, { system, messages: msgs }).catch(() => null))?.system || system;
  const steps = [];
  let usd = 0, calls = 0, last = '';
  for (let round = 0; round < MAX_STEPS + 1; round++) {
    const r = await ai.messages.create({ model: SONNET, max_tokens: 1800, system: sys, learn: false, tools: spec, messages: msgs, ...(calls >= MAX_STEPS || usd >= MAX_USD ? { tool_choice: { type: 'none' } } : {}) });
    usd += costOf(r.model || SONNET, r.usage || {});
    last = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    const uses = r.content.filter((c) => c.type === 'tool_use');
    if (r.stop_reason !== 'tool_use' || !uses.length) break;
    msgs.push({ role: 'assistant', content: r.content });
    const results = [];
    for (const u of uses) {
      if (calls >= MAX_STEPS) { results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify({ error: `лимит ${MAX_STEPS} шагов` }), is_error: true }); continue; }
      calls++;
      const { out, step } = await runTool(ctx, u.name, u.input || {});
      if (step) steps.push(step);
      results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out).slice(0, 6000), ...(out?.error ? { is_error: true } : {}) });
    }
    msgs.push({ role: 'user', content: results });
    if (usd >= MAX_USD * 1.5) break;
  }
  return { steps, usd: +usd.toFixed(4), said: /^Руками:\s*нечего/i.test(last) ? '' : clip(last, 600) };
}

// ---------- the owner: the journal, undo, «Применить», the switches (api/ask.js op 'hands') ----------
async function undoOne(a, token, secret) {
  const u = a.undo || {};
  if (u.fn === 'safir') { await rpc('lm_safir_srv', { p_secret: secret, p_upd: [{ id: u.id, patch: u.patch }] }); return; }
  if (u.fn === 'safir_unpub') { await safirOutRemove(secret, u.id); return; }
  if (u.fn === 'safir_out') { await safirOutEdit(secret, u.id, u.net, { text: u.text }); return; }
  if (u.fn === 'katiba_unpub' || u.fn === 'khabar_unpub') {
    const r = await rpc(`lm_${u.fn.split('_')[0]}_act`, { p_id: Number(u.id), p_act: 'unpublish' }, token);
    if (r?.r !== 'ok') throw new Error('уже снято или не найдено');
    return;
  }
  if (u.fn === 'task') {
    await tasksPatch({ [u.id]: Object.fromEntries(Object.entries(u.patch).map(([k, v]) => [k, v ?? null])) }, { by: 'откат', token });
    return;
  }
  if (['katiba', 'khabar', 'bashir'].includes(u.fn)) {
    const ok = await rpc(`lm_${u.fn}_edit`, { p_id: Number(u.id), p_patch: u.patch }, token);
    if (!ok) throw new Error('уже вышло, откатить нельзя');
    return;
  }
  if (/_back$/.test(u.fn || '')) {
    const who = u.fn.replace(/_back$/, '');
    for (const n of u.ids || []) await rpc(`lm_${who}_act`, who === 'bashir' ? { p_id: n, p_act: 'back', p_mode: null } : { p_id: n, p_act: 'back' }, token).catch(() => null);
    return;
  }
  throw new Error('этот шаг не откатывается');
}

/** POST /api/ask { op: 'hands', act: 'list' | 'undo' | 'apply' | 'no' | 'set', … }. Only the owner. */
export async function handsOwner(res, b, token, secret) {
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) return res.status(403).json({ error: 'owner' });
  if (!secret) return res.status(500).json({ error: 'nosecret' });
  const act = String(b.act || '');
  if (act === 'set') return res.status(200).json({ cfg: await rpc('lm_team_hands_set', { p_cfg: b.cfg || {} }, token) });
  const nid = Number(b.id);
  const a = await rpc('lm_team_act_get', { p_secret: secret, p_id: nid }).catch(() => null);
  if (!a) return res.status(404).json({ error: 'none' });
  if (act === 'undo') {
    if (a.status !== 'done' || !a.undo) return res.status(409).json({ error: 'cant' });
    if (Date.parse(a.done_at || a.at) < Date.now() - UNDO_H * 3600000) return res.status(409).json({ error: 'late' });
    try { await undoOne(a, token, secret); } catch (e) { return res.status(409).json({ error: 'cant', text: String(e?.message || e).slice(0, 160) }); }
    const why = clip(b.why, 300);
    await rpc('lm_team_act_set', { p_secret: secret, p_id: nid, p_patch: { status: 'undone', note: why ? `Откатил Ильгиз: ${why}` : 'Откатил Ильгиз' } });
    // the reason becomes a rule of «Обучение» (works from the next answer); Сафир has no shelf there yet
    let rule = false;
    if (why) rule = Boolean(await rpc('lm_admin_learn_rule', { p_id: null, p_agent: a.agent, p_t: `Не делай так: ${a.title}. Ильгиз откатил: ${why}`, p_kind: 'never' }, token).catch(() => null));
    return res.status(200).json({ ok: true, rule });
  }
  if (act === 'no') {
    if (a.status !== 'wait') return res.status(409).json({ error: 'cant' });
    await rpc('lm_team_act_set', { p_secret: secret, p_id: nid, p_patch: { status: 'no', note: 'Ильгиз: не надо' } });
    return res.status(200).json({ ok: true });
  }
  if (act === 'apply') {
    if (a.status !== 'wait' || a.kind !== 'safir_out_fix') return res.status(409).json({ error: 'cant' });
    const d = a.data || {};
    const text = b.text ? clip(b.text, 4000) : d.text;
    try {
      const r = await safirOutEdit(secret, d.id, d.net, { text, title: d.title });
      if (r.manual) {
        await rpc('lm_team_act_set', { p_secret: secret, p_id: nid, p_patch: { status: 'manual', note: r.manual, data: { text, link: r.link || d.link } } });
        return res.status(200).json({ manual: r.manual, link: r.link || d.link, text });
      }
      await rpc('lm_team_act_set', { p_secret: secret, p_id: nid, p_patch: { status: 'applied', note: r.same ? 'текст уже такой' : `Применил по кнопке Ильгиза в ${NET_NAME[d.net]}`, data: { text } } });
      return res.status(200).json({ ok: true, link: r.link || d.link });
    } catch (e) {
      const m = String(e?.message || e).slice(0, 200);
      await rpc('lm_team_act_set', { p_secret: secret, p_id: nid, p_patch: { note: `Не применилось: ${m}` } }).catch(() => null);
      return res.status(502).json({ error: 'net', text: m });
    }
  }
  return res.status(400).json({ error: 'act' });
}

// ---------- «Рашид сам закрывает статьи» (экран 5 макета): once a day, 10:41 Amsterdam ----------
// Tasks for the authors of the blog («SEO Geo», to 'blog') stayed «Взял» for days: nobody checked that the article came
// out. Now Рашид looks at them every morning with his hands: the page answers 200 (RU and EN), is in the sitemap → he
// closes the task and tells the search engines; an article that is not out after 3 days → one question to the owner.
export async function handsBlogRound(secret, client, oidc) {
  const view = await rpc('lm_rashid_state', { p_days: 1 }, SVC).catch(() => null);
  const open = (view?.tasks?.list || []).filter((y) => y.to === 'blog' && (y.st === 'ok' || y.st === 'took') && !(y.later && Date.parse(y.later) > Date.now()));
  if (!open.length) return 'blog none';
  const x = { id: `blog-round-${new Date().toISOString().slice(0, 10)}`, to: 'rashid', from: 'rashid:auto', t: `Утренняя проверка задач авторов блога. Открытые задачи (id → текст):\n${open.slice(0, 12).map((y) => `${y.id} (с ${String(y.took || y.sent || y.at).slice(0, 10)}): ${clip(y.t, 240)}`).join('\n')}\nДля каждой найди страницу статьи (адрес в тексте задачи или /blog/<slug> и /en/blog/<slug>), проверь page_check. Вышла (200, без noindex) → task_close с итогом и page_ping. Не вышла → task_later на 1 день.`, why: 'Задачи авторов блога висели «Взял» без проверки, вышла ли статья.' };
  const r = await handsRun({ x, token: SVC, secret, client, oidc });
  // not out for 3 days → one question through Хадиджа (only once a task)
  const late = open.filter((y) => Date.parse(y.took || y.sent || y.at) < Date.now() - 3 * 86400000 && !r.steps.some((s) => s.k === 'task_close' && s.t.includes(clip(y.t, 40))));
  if (late.length) await notify(secret, 'Рашид: статьи не вышли', `${late.length === 1 ? 'Статья по задаче' : `Статьи по ${late.length} задачам`} не вышли больше 3 дней: «${clip(late[0].t, 90)}»${late.length > 1 ? ' и др.' : ''}. Продлить или закрыть? Доска задач в Штабе.`, { agent: 'rashid', kind: 'ask', url: '/hq?board=1' }).catch(() => 0);
  return `blog ${open.length}: ${r.steps.filter((s) => s.ok).length} steps, $${r.usd}`;
}
