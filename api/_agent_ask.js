// «Спросить» in the room of every assistant of «Штаб» (07.12.2026, Ильгиз: «чтобы у всех помощников была отдельная
// вкладка "Спросить"»). One assistant answers by itself, from its own data (the same owner-only state its room reads),
// in its own voice. If the owner gives a lasting instruction, an assistant that has rules offers to remember it; the
// room saves it (the owner's own call), nothing is changed here. Not a Vercel function (the «_»); api/ask.js op 'agent'.
// Хаким and Рашид have their own chats (api/_hakim.js hakimChat, api/_rashid.js act 'chat').
import { SONNET, logUsage } from './_route.js';
import { taskPrompt, taskOf, canLine } from './_rashid_tasks.js';
import { SVC, svcRpc } from './_svc_owner.js';
import { finBrief } from '../src/kzcalc.js';
import { whoCan } from './_who_can.js';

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

/** Who answers: name, how they speak, what they do, where their data comes from, whether they keep rules. */
export const AGENTS = {
  khadija: { name: 'Хадиджа', she: true, fn: ['lm_kh_state', {}], rules: false,
    about: 'the owner\'s personal secretary of the whole team: she gathers what every assistant has for him into two digests a day (08:00 and 20:00 Amsterdam) and sends urgent things at once. Her data: digests, the queue of urgent items, her settings, and team_tasks: all tasks between the assistants (to = who does it, from = who gave it, st ok = sent and waits, took = taken, done = done). Point out the stuck ones (more than 3 days).' },
  katiba: { name: 'Марьям Катиба', she: true, fn: ['lm_katiba_list', { p_days: 14 }], rules: false,
    about: 'leads the main circle «Living Muslim»: 2–3 posts a day (drafts at 07:30 that the owner publishes), and brings the blog articles for his «Утвердить». Her data: drafts (status draft/published/skipped), posts with views, opens and reactions, her settings.' },
  amin: { name: 'Амин', fn: ['lm_amin_state', { p_days: 14 }], rules: false,
    about: 'reads the company mail admin@ / hello@living-muslim.app: sorts letters (spam, service letters, people\'s questions, investors, partners, press), writes draft replies and sends one only after the owner\'s «Отправить». His data: the letters of 14 days with category, short gist and status.' },
  khazin: { name: 'Хазин', fn: ['lm_khazin_state', { p_days: 90 }], rules: false,
    about: 'the treasurer of ALL the money of the project (since 08.12.2026): every payment that came in (crypto through NOWPayments; sadaqa and the founders\' circle once Stripe is set), stuck and underpaid payments, and every spending: each paid service (the register: what for, how much, when charged, on which mail), Claude for each assistant of «Штаб» and for the AI in the app, Treg, Сафир\'s video, Vercel, Google Maps, the owner\'s own records, prepaid balances and how long they last, limits and warnings, in minus out by month. Money is in $ unless € is said; the rate is in fin.usd_to_eur. Numbers for the current month are «so far» plus «by the month end». Counting of Claude began when fin.counted_since says; before that he does not know. If a service is missing, tell the owner to add it in «Сервисы» (or say it by voice in «Записать»). He never moves money himself: no payments, top-ups, plan changes or pausing assistants. His data: payments, months, waiting and partial payments, his log, and fin (all the spending).' },
  khabar: { name: 'Хабар', fn: ['lm_khabar_state', { p_days: 7 }], rules: true,
    about: 'brings the news of the Muslim world (Living Muslim News): reads the sources every few hours, retells facts in his own words with two sources, the owner publishes. His data: news items of 7 days (status, sources, what he skipped and why), the sources, the owner\'s rules («Навыки»), settings.' },
  bashir: { name: 'Башир', fn: ['lm_bashir_state', { p_days: 7 }], rules: true,
    about: 'the marketer: finds questions of people on Reddit, X, YouTube, Telegram and the web where Living Muslim helps, and writes a short warm reply in the owner\'s voice; the owner posts it himself. Once a day he also looks who talks about Living Muslim itself (st.about) and keeps the 21 days of plain help on Reddit without links (cfg.rd). His tab «Площадки» lists catalogues and communities (Product Hunt, AlternativeTo, SaaSHub, Muslamic Makers, Muslim Professionals and the owner\'s own ones): the owner reads the rules, posts himself and writes down the day and the link there; his marks are in cfg.places (read = rules read, st live/sent, at, url, where). His data: finds of 7 days, results (what was answered, clicks), where he looks, the voice rules.' },
  safir: { name: 'Сафир', fn: ['lm_safir_state', { p_days: 30 }], rules: false,
    about: 'runs the social accounts of Living Muslim: Instagram Reels, YouTube Shorts (the same vertical video) and the Telegram channel. Every week he proposes a plan; after the owner approves it he writes scripts and storyboards, the video is made through Vercel AI Gateway after «Снимать», and it goes out only after «Опубликовать». His data: items (plan/todo/script/shoot/ready/sched/out with topic, time, places, cost, links), the month\'s money and budget, which accounts are connected, people who came by his links (?src=s<id>).' },
  kutubi: { name: 'Кутуби', fn: ['lm_kutubi_state', { p_days: 60 }], rules: false,
    about: 'is the librarian: he finds books for the shelf «Книги» of the app. Books come from the owner\'s Telegram (files he sends or forwards to the bot @Living_muslim_bot, or new files in his channels/groups he turned on) and from open libraries (Project Gutenberg, Open Library / Internet Archive public domain, Викитека) by the owner\'s weekly search tasks or his request. He checks the rights: lic free (public domain) / perm (the owner confirmed permission) / ask / paid / pirate. Two shelves: mine (only the owner) and all (every user, only free or with permission). Books from Telegram always wait for the owner\'s button. His data: books (status wait/ok/off, shelf, lic, lic_why, source), counts, Telegram (linked, chats and whether each is on), the search tasks and settings.' },
  muallim: { name: 'Муаллим', fn: ['lm_muallim_state', { p_days: 60 }], rules: false,
    about: 'is the teacher: he makes our own short video courses for «Курсы» (3–8 lessons of 5–7 minutes). The owner orders a topic (or takes one of his three ideas of the week) and gives sources: books from «Обучение» and Кутуби\'s shelf, expert YouTube videos (he reads their subtitles), his own text. Муаллим retells in his own words and names the sources at the end, writes the plan, the lessons (text, «Главное», a task, 3 questions), the voice of the narrator, pictures and one short live scene per lesson, assembles the video and puts the course hidden. A course goes to people only after the owner presses «Опубликовать» in his room; a course about faith needs «Проверено» first. Faith courses are free, skill courses (business, growth, languages) are €1 from the wallet once payments are on (now everything is free). Limits: $10 a course, $40 a week by default. His data: courses (status new/write/media/review/live/fail/off, step, progress, cost), the weekly cost, ideas, settings.' },
  mentor: { name: 'Наставник', fn: ['lm_admin_mt', {}], rules: false,
    about: 'is the personal helper of the people who use the app (Сервисы → Наставник): a person picks up to four of 16 services (umrah, the Quran, adhkar, Ramadan, books, Arabic, English, sira, courses, «Новый путь», workouts, food, sadaqah, leaving a habit, nikah, Islamic business), he makes a week plan by the prayers and leads it every day. His data, numbers only: people and plans of today, yesterday and 7 days (n, plans, dirs = how often each service is chosen, q = checked answers, bad = weak ones, sad = unhappy people), marks = weak answers about the app retold in one line and where the fix is, probe = the last technical check of Хаким (plan, chat, push). Talks with people are not stored: he cannot tell what a person said and says so. Хадиджа checks his answers, the owner teaches him in «Обучение».' },
  fb: { name: 'Обращения', team: true, fn: ['lm_fb_admin', { p_days: 30 }], rules: false,
    about: 'are what people pass to the team through their assistants Юсуф and Марьям: bugs, questions, ideas, thanks, answers to «Всё ли получается?», and who got stuck. Speak neutrally in the third person («пишут», «трое жалуются»), as the inbox of the team. The data: messages of 30 days with type, status and replies, the stuck list, campaigns.' },
  // Рашид has his own chat in his room (api/_rashid.js act 'chat'); this entry is for Хадиджа asking him (09.12.2026).
  rashid: { name: 'Рашид', fn: ['lm_rashid_state', { p_days: 3 }], rules: false,
    about: 'looks after SEO and GEO: that Living Muslim is found in Google, Bing, Yandex and in AI search (ChatGPT, Perplexity, Claude). He checks indexing and positions every day, reviews the blog articles before they come out, checks the news of Хабар, and gives tasks to the team. His data: days (daily checks), weeks (reports), geo (AI-search checks), serp (positions), reviews of articles, tasks (the team board), urls (new pages and whether Google has them), his settings.' },
  muhtasib: { name: 'Мухтасиб', fn: ['lm_mh_state', { p_days: 7 }], rules: true,
    about: 'the moderator: checks posts, chats, profiles and complaints, proposes an action (hide, warn, mute) and the owner decides. His data: the queues, the log of decisions, appeals, the owner\'s rules.' },
};

/** The profiles of «Никах» now: all, in the catalogue, waiting for the check. No names, no texts. */
export async function nikahCounts(token) {
  const [all, mh] = await Promise.all([
    rpc('lm_admin_nikah', {}, token).catch(() => null),
    token === SVC ? null : rpc('lm_mh_nikah', { p_days: 7 }, token).catch(() => null),
  ]);
  const no = 'not visible in this answer';
  const n = (x) => (x === undefined || x === null ? no : Number(x));
  return {
    total: n(all?.profiles), published: n(all?.listed), published_sisters: n(all?.sisters), open_complaints: all ? (all.reports || []).length : no,
    waiting_for_your_check: n(mh?.queue), waiting_for_owner: n(mh?.owner), on_recheck_still_shown: n(mh?.rechk),
    note: 'exact counts of the profiles of «Никах» at this moment; total − published are not all «на проверке»: some are hidden by the person or sent back for changes',
  };
}

/** POST /api/ask { op: 'agent', agent, q, hist } → { say, rule? }. Only the owner. */
export async function agentAsk(res, b, token, clients) {
  const a = AGENTS[b.agent];
  if (!a) return res.status(400).json({ error: 'agent' });
  // A person of the team asks only the assistant of their section (26.12.2026): Сафир, and Мухтасиб about Никах.
  let member = false;
  if (!(await rpc('lm_is_admin', {}, token).catch(() => false))) {
    const section = { safir: 'safir', muhtasib: 'nikahdesk' }[b.agent];
    if (!section || token === SVC || (await whoCan(section, token)) !== 'member') return res.status(403).json({ error: 'owner' });
    member = true;
  }
  const q = String(b.q || '').trim().slice(0, 1500);
  if (!q) return res.status(400).json({ error: 'q' });
  // Мухтасиб for a member: only the desk of Никах, without names and contacts
  const [fn, args] = member && b.agent === 'muhtasib' ? ['lm_nk_desk_state', {}] : a.fn;
  let data = await rpc(fn, args, token).catch((e) => {
    const t = String(e?.message || e);
    // the server answers a task as the owner only through the functions named in lm_team_owner_call (supabase/team-owner-call-2.sql)
    if (/fn not allowed/.test(t)) return { unavailable: `${a.fn[0]}: не запущен supabase/team-owner-call-2.sql (сервер не может читать эти данные от имени владельца)` };
    return { unavailable: t.slice(0, 80) };
  });
  // Хадиджа sees all the tasks between the assistants (who gave, to whom, status «ok» = ждёт, «took» = взял, «done»).
  if (b.agent === 'khadija') {
    const tasks = (await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null))?.tasks?.list || [];
    data = { ...(data || {}), team_tasks: tasks.slice(0, 40).map((x) => ({ to: x.to, from: x.from, t: String(x.t || '').slice(0, 300), st: x.st, sent: x.sent, took: x.took, done: x.done, res: x.res, answer: x.ans ? String(x.ans).slice(0, 400) : undefined, needs_code: x.code || undefined })) };
  }
  // Хазин: all the money of the project (supabase/khazin-all.sql), as a short summary.
  if (b.agent === 'khazin') {
    const fin = await rpc('lm_kz_fin', {}, token).catch(() => null);
    if (fin) data = { fin: finBrief(fin), ...(data || {}), pays: (data?.pays || []).slice(0, 60) };
  }
  // Мухтасиб for the owner: how many profiles of Никах there are now (26.12.2026), only counts. «waiting»/«owner» come from
  // lm_mh_nikah, which the server may not read when it answers a task by itself, so there they are «not visible», not 0.
  if (!member && b.agent === 'muhtasib') data = { nikah_profiles_now: await nikahCounts(token), ...(data || {}) };
  if (member && b.agent === 'muhtasib') data = { ...(data || {}), items: (data?.items || []).map(({ pic, ...x }) => x) };
  const me = member ? await rpc('lm_desk_get', {}, token).then((x) => String(x?.name || '').replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 40)).catch(() => '') : '';
  const hist = (Array.isArray(b.hist) ? b.hist : []).slice(-8).map((m) => ({ role: m?.me ? 'user' : 'assistant', content: String(m?.t || '').slice(0, 1500) })).filter((m) => m.content);
  const msgs = [...hist, { role: 'user', content: q }];
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  const system = `You are ${a.team ? '«Обращения»' : a.name}, one of the AI assistants of the owner's team in Living Muslim, an app and website for Muslims (living-muslim.app). You ${a.about}
${member ? `You are talking with ${me || 'a person of the team'}, who works in the team of the owner Ильгиз and runs ${b.agent === 'safir' ? 'the social accounts: writes, plans and publishes the posts in your room' : 'the direction Никах: decides on doubtful profiles and complaints. A fake, a child, danger, fraud, blocking or deleting a person, and any new rule are only for Ильгиз (the button «Спросить Ильгиза»)'}. This is NOT the owner: never talk about money of the project, other assistants or the owner's own matters, and do not guess the person's gender from the name. Answer the person` : 'The owner is Ильгиз, a brother. Answer him'} in Russian with «ты», as a colleague, calmly and to the point, ${a.team ? 'in the third person about the people («пишут», «жалуются»)' : a.she ? 'in feminine verbs («я подготовила», «я проверила»)' : 'in masculine verbs («я проверил», «я нашёл»)'}.
Answer only from YOUR DATA below. Give real numbers and examples from it; if it has no answer, say honestly what you do not see and what you would check. A part marked unavailable means its SQL is not run or failed: say so. Never invent a number.
2–6 short paragraphs or a short list of «- » lines, no tables. You cannot change anything from this chat: say where in your room${member ? '' : ' or in «Решить»'} ${member ? 'it is done' : 'he can do it'}.
Never repeat e-mails, phones or private messages of people in full (nicks and counts are fine). No fatwas.
${b.task ? '' : canLine(b.agent)}
${member ? 'You keep no new rules from this person; if something must always be done another way, say to ask Ильгиз with the button «Спросить Ильгиза».' : a.rules ? 'If his message is a lasting instruction for your work (always / never / from now on) that you can follow with what you really can do, answer, and put on the very last line: «ПРАВИЛО: <the rule in one short sentence, in Russian>». If it needs a new ability, no such line: say it must be built. Otherwise no such line.' : 'You keep no rules of your own; if he asks you to always do something, say you will pass it on to Claude, who changes your work after his «утверждаю».'}
${b.task ? `${b.task.rules}\n<live_checks>${JSON.stringify(b.task.facts || {}).slice(0, 12000)}</live_checks>` : member ? '' : taskPrompt(b.agent)}
${b.ctx ? `He is asking from the «Новый пост» window, about THIS post he is making now (judge it, compare with your data, suggest concrete changes):\n<post>${String(b.ctx).replace(/[<>]/g, '').slice(0, 6000)}</post>\n` : ''}Now (UTC): ${new Date().toISOString()}. Amsterdam is UTC+1.
YOUR DATA (JSON): ${JSON.stringify(data).slice(0, 60000)}`;
  const client = clients[b.agent] || clients.hq;
  try {
    const r = await client.messages.create({ task: 'agent.ask', model: SONNET, max_tokens: 2500, system, messages: msgs });
    logUsage(`${b.task ? 'task' : 'ask'}-${b.agent}`, SONNET, r.usage);
    let say = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    const tk = taskOf(say); say = tk.text;
    let rule = null;
    const m = a.rules && !member ? say.match(/\n?ПРАВИЛО:\s*(.+)\s*$/) : null;
    if (m) { rule = m[1].trim().slice(0, 300); say = say.slice(0, m.index).trim(); }
    return res.status(200).json({ say: say || 'Не получилось ответить, спроси ещё раз.', rule, task: member ? null : tk.task });
  } catch (e) {
    if (e?.budget) return res.status(200).json({ say: String(e.message).replace(/^budget:\s*/, '').replace(/^./, (c) => c.toUpperCase()) + '.', rule: null, task: null });
    console.error('agent ask', b.agent, e?.status, e?.message);
    return res.status(502).json({ error: 'model' });
  }
}
