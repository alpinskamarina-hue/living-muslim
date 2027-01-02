// Модель под задачу у помощников Штаба (08.12.2026, Ильгиз утвердил макет /mnt/project-files/model-routing/mockup.png,
// план /mnt/project-files/model-routing/plan.md). Not a Vercel function (the «_»).
//
// Every model call of an assistant names its task (params.task, e.g. 'amin.sort'). api/_aicost.js asks routeOf(task)
// which model to use: the owner's choice in hakim_settings.s.models (Штаб → Команда → «Модели и расходы», or the
// room's tab «Модель»), else the model the code always used. Nothing changes until the owner picks.
//   - A cheaper model that fails (error, empty answer, no tool call where a tool was asked) is retried at once on the
//     usual model, and the miss is counted (lm_ai_task.fb): Хаким shows it.
//   - «Другая модель» (Gemini, GPT, Mistral) goes through Vercel AI Gateway with zeroDataRetention, only for tasks
//     without people's personal data, and falls back to Claude on any error.
//   - Tasks marked trial keep their last 5 real requests (lm_ai_sample) so the owner can try a cheaper model on them
//     side by side before switching (api/ask.js op 'models' act 'trial').
// SQL: supabase/model-routing.sql (tables lm_ai_task, lm_ai_sample and the owner's functions).
import Anthropic from '@anthropic-ai/sdk';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export const MODELS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5' };
const KEY_OF = Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [v, k]));
/** 'claude-sonnet-5-5' → 'sonnet' (also for dated ids). */
export const keyOf = (model) => KEY_OF[model] || Object.keys(MODELS).find((k) => String(model || '').includes(k)) || '';
/** $ per million tokens: in, out (Claude: the API price list; gateway: Vercel AI Gateway catalog 08.12.2026). */
export const PRICE = {
  haiku: [0.1, 0.5], sonnet: [2, 10], opus: [4, 20],
  'gw:google/gemini-3.1-flash-lite': [0.25, 1.5],
  'gw:openai/gpt-5-nano': [0.05, 0.4],
  'gw:mistral/mistral-small': [0.15, 0.6],
};
/** «Другая модель»: only through the gateway with zeroDataRetention (the providers that keep no data). */
export const GW = [
  { k: 'gw:google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', ru: 'хорошо', note: 'дороже Haiku' },
  { k: 'gw:openai/gpt-5-nano', name: 'GPT-5 nano', ru: 'средне', note: 'чуть дешевле Haiku' },
  { k: 'gw:mistral/mistral-small', name: 'Mistral Small', ru: 'средне', note: 'компания в ЕС' },
];
const RANK = { haiku: 1, sonnet: 2, opus: 3 };

/**
 * The tasks. def = what the code always used; rec = the advice of the plan; people = letters, complaints, profiles with
 * people's data (never leaves Claude); trial = keeps 5 last requests for «Проба»; cache = a burst of calls with the same
 * long system text (prompt cache pays off); fixed = not switchable (why).
 */
export const TASKS = {
  'amin.sort': { agent: 'amin', name: 'Разобрать письмо', about: 'Важно, ответить или убрать. Если письму нужен ответ, черновик всё равно пишет Sonnet.', def: 'sonnet', rec: 'haiku', people: true, trial: true },
  'amin.recheck': { agent: 'amin', name: 'Перепроверить карточки', about: 'Уже сделано? Тогда убирает карточку из «Ждут тебя» сам.', def: 'sonnet', rec: 'haiku', people: true },
  'amin.fix': { agent: 'amin', name: 'Поправить черновик', about: 'Письмо от имени Living Muslim по твоей просьбе.', def: 'sonnet', rec: 'sonnet', people: true },
  'khabar.pick': { agent: 'khabar', name: 'Отобрать новости из лент', about: 'Что из лент стоит принести. Текст потом пишется заново по полной статье.', def: 'sonnet', rec: 'haiku', trial: true },
  'khabar.write': { agent: 'khabar', name: 'Написать новость целиком', about: 'Текст для людей на русском и английском.', def: 'sonnet', rec: 'sonnet', cache: true },
  'khabar.edit': { agent: 'khabar', name: 'Поправить и перевести новость', about: 'По твоей просьбе и по замечаниям Рашида.', def: 'sonnet', rec: 'sonnet' },
  'khabar.rv': { agent: 'rashid', name: 'Проверить новость Хабара (SEO)', about: 'Одобрить, поправить мелочь или вернуть. Короткое решение по правилам.', def: 'sonnet', rec: 'haiku', trial: true, cache: true },
  'rashid.day': { agent: 'rashid', name: 'Утренний разбор поиска', about: 'Советы по цифрам Search Console и Bing.', def: 'sonnet', rec: 'haiku', trial: true },
  'rashid.article': { agent: 'rashid', name: 'Проверить статью блога', about: 'Оценка и замечания авторам до выхода.', def: 'sonnet', rec: 'sonnet' },
  'rashid.week': { agent: 'rashid', name: 'Недельный отчёт', about: 'Раз в неделю, задачи команде.', def: 'opus', rec: 'opus' },
  'rashid.geo': { agent: 'rashid', name: 'Итог ИИ-поиска', about: 'Раз в неделю: что отвечают ChatGPT, Perplexity, Google, Claude.', def: 'opus', rec: 'opus' },
  'rashid.engine': { agent: 'rashid', name: 'Спросить Claude как поисковик', about: 'Это проверка самого Claude в ИИ-поиске.', def: 'opus', rec: 'opus', fixed: 'Это проверка того, что отвечает Claude людям: модель менять нельзя.' },
  'rashid.chat': { agent: 'rashid', name: 'Ответы во вкладке «Спросить»', def: 'sonnet', rec: 'sonnet' },
  'rashid.questions': { agent: 'rashid', name: 'Вопросы недели для статей', about: 'Раз в неделю: что люди спрашивают, под что писать.', def: 'sonnet', rec: 'sonnet' },
  'hakim.morning': { agent: 'hakim', name: 'Утренняя сводка', about: 'Что сломалось за ночь и что сделать. Данные каждый раз новые.', def: 'sonnet', rec: 'sonnet' },
  'hakim.chat': { agent: 'hakim', name: 'Ответы Хакима и всей команды в чате', def: 'sonnet', rec: 'sonnet' },
  'hakim.blog': { agent: 'hakim', name: 'Статьи блога: видит ли ИИ-поиск, правки', def: 'sonnet', rec: 'sonnet' },
  'hakim.learn': { agent: 'hakim', name: 'Учится на «Ложной тревоге»', def: 'sonnet', rec: 'sonnet' },
  'hakim.jobs': { agent: 'hakim', name: '«Работа»: новые площадки', about: 'По понедельникам ищет, кто бесплатно даёт вакансии, и читает правила.', def: 'sonnet', rec: 'sonnet' },
  'katiba.voice': { agent: 'katiba', name: 'Голос автора в статье', about: 'Чистит твою речь (слова остаются твои) и переводит на английский.', def: 'sonnet', rec: 'sonnet' },
  'katiba.post': { agent: 'katiba', name: 'Посты главного круга', about: 'Тексты людям.', def: 'sonnet', rec: 'sonnet' },
  'bashir.find': { agent: 'bashir', name: 'Найти обсуждения и написать ответы', about: 'Сразу пишет ответы твоим голосом, поэтому Sonnet.', def: 'sonnet', rec: 'sonnet', trial: true },
  'bashir.fix': { agent: 'bashir', name: 'Поправить ответ', def: 'sonnet', rec: 'sonnet' },
  'safir.plan': { agent: 'safir', name: 'План недели для соцсетей', about: 'Только по кнопке владельца: ролики и посты канала.', def: 'sonnet', rec: 'sonnet' },
  'safir.script': { agent: 'safir', name: 'Сценарий ролика и пост канала', about: 'Тексты людям и промпты кадров.', def: 'sonnet', rec: 'sonnet', trial: true },
  'safir.fix': { agent: 'safir', name: 'Поправить сценарий или пост', def: 'sonnet', rec: 'sonnet' },
  'safir.writer': { agent: 'safir', name: 'Сценарист: идеи и сценарии', about: 'Вкладка «Сценарист»: лучший сценарист, поэтому Opus.', def: 'opus', rec: 'opus' },
  'safir.reply': { agent: 'safir', name: 'Комментарии: разобрать и подготовить ответы', about: 'Только когда пришли новые. Отвечает людям, поэтому Sonnet.', def: 'sonnet', rec: 'sonnet' },
  'safir.find': { agent: 'safir', name: 'Ветки Threads: отобрать и подготовить ответы', about: 'Дважды в день. Пишет людям, поэтому Sonnet.', def: 'sonnet', rec: 'sonnet' },
  'safir.groups': { agent: 'safir', name: 'Группы: отобрать найденные', about: 'Дважды в день: какие группы Facebook и Telegram подходят, страна, язык, правила; правила из отзывов.', def: 'sonnet', rec: 'sonnet' },
  'safir.gpost': { agent: 'safir', name: 'Группы: пост и письмо админу', about: 'Тексты людям, до 3 постов в день.', def: 'sonnet', rec: 'sonnet' },
  'kutubi.check': { agent: 'kutubi', name: 'Что за книга и чьи права', about: 'Каждая книга из Telegram. Короткое решение; сомнение всё равно идёт к тебе.', def: 'haiku', rec: 'haiku', trial: true },
  'muallim.plan': { agent: 'muallim', name: 'План курса', about: 'Темы уроков, что человек унесёт, источники. Один раз на курс.', def: 'sonnet', rec: 'sonnet' },
  'muallim.lesson': { agent: 'muallim', name: 'Урок: сцены, текст, задание, вопросы', about: 'Главная работа: текст для диктора по сценам и всё к уроку.', def: 'sonnet', rec: 'sonnet' },
  'muallim.tr': { agent: 'muallim', name: 'Перевод курса на английский', def: 'sonnet', rec: 'sonnet', trial: true },
  'muallim.fix': { agent: 'muallim', name: 'Переделать сцену по твоим словам', def: 'sonnet', rec: 'sonnet' },
  'muallim.ideas': { agent: 'muallim', name: 'Три идеи курсов на неделю', def: 'sonnet', rec: 'haiku', trial: true },
  'kutubi.find': { agent: 'kutubi', name: 'Выбрать книги из открытых библиотек', about: 'Из найденных свободных книг отобрать подходящие.', def: 'haiku', rec: 'haiku', trial: true },
  'muhtasib.cases': { agent: 'muhtasib', name: 'Разобрать жалобы и посты', about: 'Предложить решение. Срочное всё равно перепроверяет Opus.', def: 'sonnet', rec: 'haiku', people: true, trial: true },
  'muhtasib.urgent': { agent: 'muhtasib', name: 'Перепроверить срочное', about: 'Чтобы шутка не разбудила тебя ночью.', def: 'opus', rec: 'opus', people: true },
  'muhtasib.upost': { agent: 'muhtasib', name: 'Пост «для всех» в Ленте', about: 'Сразу после отправки: чисто — всем, сомнение — к тебе.', def: 'sonnet', rec: 'sonnet', people: true },
  'muhtasib.look': { agent: 'muhtasib', name: 'Фото: никах, документы гидов, халяль', about: 'Чувствительно, ошибка дорогая.', def: 'sonnet', rec: 'sonnet', people: true },
  'agent.ask': { agent: 'team', name: '«Спросить» у Хадиджи, Катибы, Амина, Хазина, Хабара, Башира, Мухтасиба', def: 'sonnet', rec: 'sonnet' },
  'learn.read': { agent: 'team', name: '«Обучение»: материал → правила', def: 'sonnet', rec: 'sonnet' },
};
export const tasksOf = (agent) => Object.entries(TASKS).filter(([, t]) => t.agent === agent).map(([k]) => k);

async function rpc(fn, args, ms = 4000) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/** Is a choice allowed for a task (a gateway model only without personal data; nothing for fixed tasks). */
export function allowed(task, choice) {
  const t = TASKS[task];
  if (!t || !choice) return false;
  if (t.fixed) return choice === t.def;
  if (MODELS[choice]) return true;
  return !t.people && GW.some((g) => g.k === choice);
}

/**
 * The route of one call: { task, model, key, base, cheaper, gw } or null (no task: the call goes as the code wrote it).
 * S = hakim_settings.s (cached by api/_pause.js). `asked` = the model in the code (the fallback).
 */
export function routeOf(task, asked, S) {
  const t = TASKS[task];
  if (!t) return null;
  const base = asked || MODELS[t.def];
  const pick = S?.models?.[task];
  if (!pick || !allowed(task, pick)) return { task, model: base, key: keyOf(base), base, cheaper: false, gw: null };
  if (pick.startsWith('gw:')) return { task, model: pick.slice(3), key: pick, base, cheaper: true, gw: pick.slice(3) };
  const model = MODELS[pick];
  return { task, model, key: pick, base, cheaper: (RANK[pick] || 2) < (RANK[keyOf(base)] || 2), gw: null };
}

/** A cheap answer that is no answer: no text and no tool call, or no tool call where tools were given. */
export function weak(r, params) {
  const c = Array.isArray(r?.content) ? r.content : [];
  const text = c.filter((x) => x.type === 'text').map((x) => x.text).join('').trim();
  const tool = c.some((x) => x.type === 'tool_use');
  if (params?.tools?.some((x) => x.input_schema)) return !tool;
  if (params?.output_config?.format?.type === 'json_schema') { try { JSON.parse(text); return false; } catch { return true; } }
  return !text && !tool;
}

/** The long system text is cached (5 minutes): only tasks with bursts of calls. The owner's training stays after it. */
export function withCache(params) {
  const sys = params?.system;
  if (!sys) return params;
  if (typeof sys === 'string') return sys.length < 3000 ? params : { ...params, system: [{ type: 'text', text: sys, cache_control: { type: 'ephemeral' } }] };
  if (!Array.isArray(sys) || sys.some((b) => b?.cache_control)) return params;
  const first = sys[0];
  if (!first || first.type !== 'text' || String(first.text || '').length < 3000) return params;
  return { ...params, system: [{ ...first, cache_control: { type: 'ephemeral' } }, ...sys.slice(1)] };
}

// ---------- Vercel AI Gateway (other models, no data kept) ----------
let OIDC = '';
/** api/ask.js and api/push-tick.js hand over the request's OIDC token (the gateway needs no key). */
export function setOidc(t) { if (t) OIDC = String(t); }
let gwClient = null;
function gateway() {
  const tok = OIDC || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;
  if (!tok) throw new Error('gateway: no token');
  if (!gwClient || gwClient._tok !== tok) { gwClient = new Anthropic({ baseURL: 'https://ai-gateway.vercel.sh', apiKey: null, authToken: tok }); gwClient._tok = tok; }
  return gwClient;
}
/** One call through the gateway with zeroDataRetention; Claude-only fields are left out. */
export async function gwCreate(model, params) {
  const { output_config, cache_control, ...p } = params;
  const system = Array.isArray(p.system) ? p.system.map(({ cache_control: _c, ...b }) => b) : p.system;
  const body = { ...p, system, model, providerOptions: { gateway: { zeroDataRetention: true } } };
  if (output_config?.format?.schema) body.system = [...(Array.isArray(system) ? system : system ? [{ type: 'text', text: system }] : []), { type: 'text', text: `Answer with ONLY a JSON object matching this JSON schema:\n${JSON.stringify(output_config.format.schema)}` }];
  return gateway().messages.create(body);
}
export function gwCost(key, u) {
  const p = PRICE[key];
  if (!p || !u) return 0;
  return ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1]) / 1e6;
}

// ---------- counting and samples ----------
/** One answer of a task: model, dollars, whether the cheap one missed. Never throws. */
export async function countTask(task, key, usd, fb = false) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !task) return;
  await rpc('lm_ai_task_add', { p_secret: secret, p_task: task, p_model: String(key || '').slice(0, 60), p_usd: Number((usd || 0).toFixed(6)), p_fb: fb }).catch(() => {});
}
/** The text of an answer for the side-by-side view: tool input as JSON, else the text. */
export function answerText(r) {
  const c = Array.isArray(r?.content) ? r.content : [];
  const tool = c.find((x) => x.type === 'tool_use');
  if (tool) return JSON.stringify(tool.input);
  return c.filter((x) => x.type === 'text').map((x) => x.text).join('').trim();
}
/** Keeps the request of a trial task (the server keeps the last 5). Pictures are not kept. */
export async function keepSample(task, params, r, key) {
  const secret = process.env.PUSH_SECRET;
  if (!secret || !TASKS[task]?.trial) return;
  const p = JSON.parse(JSON.stringify(params, (k, v) => (k === 'source' && v?.type === 'base64' ? { type: 'text', note: 'picture' } : v)));
  const s = JSON.stringify(p);
  if (s.length > 300000) return;
  await rpc('lm_ai_sample_add', { p_secret: secret, p_task: task, p_model: key, p_params: p, p_out: answerText(r).slice(0, 20000) }).catch(() => {});
}

// ---------- the owner: «Проба» ----------
const words = (s) => new Set(String(s || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
/** How alike two answers are, 0–100 (shared words of the shorter one). A rough hint; the owner reads both. */
export function alike(a, b) {
  const A = words(a), B = words(b);
  if (!A.size && !B.size) return 100;
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return Math.round((100 * n) / Math.min(A.size, B.size));
}

/** POST /api/ask { op: 'models', act: 'trial', task, model } → { rows: [{ at, was, now, alike, usd_was, usd_now }], same, n }. */
export async function modelsOwner(res, b, token, clientOf) {
  const isAdmin = await fetch(`${SB}/rest/v1/rpc/lm_is_admin`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.json()).catch(() => false);
  if (isAdmin !== true) return res.status(403).json({ error: 'owner' });
  if (b.act === 'catalog') return res.status(200).json({ tasks: TASKS, gw: GW, price: PRICE, models: MODELS });
  if (b.act !== 'trial') return res.status(400).json({ error: 'act' });
  const task = String(b.task || '');
  const choice = String(b.model || '');
  if (!TASKS[task] || !allowed(task, choice)) return res.status(400).json({ error: 'model' });
  const samples = (await rpc('lm_ai_samples', { p_secret: process.env.PUSH_SECRET, p_task: task }, 8000).catch(() => null)) || [];
  if (!samples.length) return res.status(200).json({ rows: [], n: 0, say: 'Примеров ещё нет: помощник сохраняет 5 последних задач, после первой работы проба станет доступна.' });
  const client = clientOf(task);
  const rows = await Promise.all(samples.slice(0, 5).map(async (s) => {
    const p = { ...s.params, task, trial: choice };
    try {
      const r = await client.messages.create(p);
      const now = answerText(r);
      return { at: s.at, was_model: s.model, was: String(s.out || '').slice(0, 1500), now: now.slice(0, 1500), alike: alike(s.out, now), ok: !weak(r, s.params) };
    } catch (e) {
      return { at: s.at, was_model: s.model, was: String(s.out || '').slice(0, 1500), now: '', alike: 0, ok: false, error: String(e?.message || e).slice(0, 120) };
    }
  }));
  const same = rows.filter((r) => r.ok && r.alike >= 70).length;
  return res.status(200).json({ rows, n: rows.length, same });
}
