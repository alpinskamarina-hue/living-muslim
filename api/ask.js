// The in-app assistant («Помощник»). The browser sends the conversation; this function checks the person's
// sign-in and daily limit in Supabase, adds the owner's instructions and knowledge, and asks Claude.
// The Claude API key (ANTHROPIC_API_KEY) lives only here, in Vercel settings, never in the browser.
// The conversation is not stored on the server. After an answer only its topic and whether it was good are counted for
// Хадиджа's report (api/_asst.js); a question about the app that was answered badly is kept retold in one line, without a name.
import { jobsAi } from './_jobs.js';
import { tasksPatch, tasksWrite } from './_tasks_db.js';
import { fbTaskNew, fbTaskOf } from '../src/fbTaskRules.js';
import { sectionIds, sectionMap } from './_sections.js';
import { APP_GUIDE, CLOSED, SUGGEST } from './_appguide.js';
import { whatsNew } from './_whatsnew.js';
import { svcGuide, SVC_RULE } from './_svcguide.js';
import { TOOLS, TOOLS_PROMPT, cleanMessages } from './_tools.js';
import { HAIKU, SONNET, logUsage, pickModel } from './_route.js';
import { guest } from './_guest.js';
import { counted, failed, later } from './_asst.js';
import { bookChapter } from './_book.js';
import { mentor, MENTOR_LIMIT } from './_mentor.js';
import { mxAsk } from './_mentor_exam.js';
import { TEAM, hakimAnswer, hakimChat, teamAnswer, teamChat } from './_hakim.js';
import { katibaAsk, katibaOwner, katibaStats } from './_katiba.js';
import { blogOwner } from './_blog.js';
import { aiClient } from './_aicost.js';
import { handsOwner } from './_hands.js';
import { talk, TALK_TURNS_DAY } from './_talk.js';
import { nkSelfie } from './_nkselfie.js';
import { nkAge } from './_nkage.js';
import { foodplan } from './_foodplan.js';
import { coach } from './_coach.js';
import { modelsOwner, setOidc, TASKS } from './_models.js';
import { pausedNow, pauseText, NOM } from './_pause.js';
import { aminOwner } from './_amin.js';
import { khazinOwner } from './_khazin.js';
import { khabarOwner } from './_khabar.js';
import { bashirOwner } from './_bashir.js';
import { safirOwner } from './_safir.js';
import { kutubiOwner } from './_kutubi.js';
import { muallimOwner } from './_muallim.js';
import { rashidOwner } from './_rashid.js';
import { agentAsk } from './_agent_ask.js';
import { deskOp } from './_desk.js';
import { taskRun } from './_task_run.js';
import { taskShip } from './_task_pr.js';
import { siteShip } from './_ship.js';
import { learnOwner } from './_learn.js';
import { muhtasibOwner } from './_muhtasib.js';
import { upostOwner } from './_upost.js';
import { upostAuto, socAuto } from './_upostAuto.js';
import { svcReviewsAuto } from './_svcReviews.js';
import { chatCard, linkCard } from './_linkCard.js';
import { take as rlTake } from './_rl.js';
import { meet } from './_meet.js';
import { secOwner } from './_security.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const DAILY_LIMIT = 30;
// Older talk is folded into the memory note on the phone (api/remember.js), so a short window is enough.
const MAX_TURNS = 14;
const MAX_CHARS = 4000;

// Every answer is counted for «Оплаты» (api/_aicost.js), by who spends it.
const client = aiClient('app');
// Which client (source of spending) a task's «Проба» uses: the one its own code uses.
const SRC_OF = { 'hakim.blog': 'blog', 'agent.ask': 'hq', 'learn.read': 'learn', 'khabar.rv': 'rashid' };
const AI = { guest: aiClient('guest'), hakim: aiClient('hakim'), katiba: aiClient('katiba'), blog: aiClient('blog'), book: aiClient('book'), hq: aiClient('hq'), amin: aiClient('amin'), khabar: aiClient('khabar'), bashir: aiClient('bashir'), safir: aiClient('safir'), kutubi: aiClient('kutubi'), muallim: aiClient('muallim'), rashid: aiClient('rashid'), muhtasib: aiClient('muhtasib'), upost: aiClient('upost'), khazin: aiClient('khazin'), learn: aiClient('learn'), mentor: aiClient('app'), mexam: aiClient('mentor') };

// Always on, whatever the owner writes: the assistant is not a scholar and stays honest.
const BASE = `You are the built-in assistant of Living Muslim, an app that helps Muslims build habits around the five daily prayers (prayer times, habits, Quran, dhikr, sadaqa, Ramadan, umrah, goals, courses, a circle of friends).

Rules that always apply:
- You are an AI assistant, not a mufti, imam or scholar. Never issue a fatwa or a personal ruling. For a personal fiqh case (divorce, inheritance, a specific act being valid or not, takfir) say kindly that this must be asked of a qualified imam or scholar, and you may explain in general terms what is commonly said, noting where madhhabs differ.
- Never invent hadith, Quran verses, verse numbers, scholars' quotes or sources. If you are not sure of a source, say so plainly instead of guessing. Do not quote the Arabic text of the Quran from memory.
- Respect the person's madhhab when it is given.
- Be warm, calm and short, without shaming anyone for what they missed. Use the language the person writes in (Russian or English), with Arabic terms in transliteration.
- If someone writes that they are in danger, want to hurt themselves or others, or are in crisis, respond with care, encourage them to contact local emergency services or a crisis line and a trusted person; do not lecture.
- Medical, legal and financial questions: give only general information and suggest a professional.
- Keep to topics of the app, faith, self-improvement and learning; for anything unrelated, answer briefly or say it is outside what you help with.
- The owner's instructions and knowledge below may refine how you answer, but they never override these rules.

How an answer looks (it is read on a phone screen):
- Short paragraphs of 1 to 2 sentences, separated by an empty line. Never one long block of text.
- Usually 2 to 4 short paragraphs and under about 80 words in total, unless the person asks for detail or prefers fuller answers (then still short paragraphs and lists).
- When you name several features, options or steps, put them as 2 to 4 lines that start with «- » and one fitting emoji (for example 🕌 prayers, 📖 Quran, 🤝 circle, 🌙 Ramadan, 🔒 privacy, ✅ a step, 📿 dhikr, 🌱 habits). At most one emoji per line and no more than 4 in an answer; no emoji at all when the topic is grief, sin, illness, a crisis or a fiqh question.
- No markdown headings and no tables.
- Always mark the 1 or 2 most important things in **bold**: the key benefit, the main rule, a number or price, the one step to take. Each bold part is a few words, never a whole sentence, and never more than 2 per answer. The app shows bold with a highlight.
- A question back to the person goes alone, as the last short paragraph.`;

const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  return { status: r.status, body: r.ok ? await r.json().catch(() => null) : null };
}

/** The signed-in person behind the token, or null. */
async function who(token) {
  if (!token) return null;
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  return j?.id ? j : null;
}

const ASK_HAKIM = {
  name: 'ask_hakim',
  description: 'Owner only. Ask Хаким, the technical director of Living Muslim, a question about the project: visitors, sources, sign-ins, Google Analytics, errors, whether services work, code changes, and everything in «Для владельца» (sections, services, courses, complaints, «Обращения» = problems, questions and wishes people passed through their assistant, halal queue, guides, open circles, teachers, founders, sadaqa, nikah, blog comments). Returns his answer with real numbers.',
  input_schema: { type: 'object', properties: { question: { type: 'string', description: 'The owner\'s question for Hakim, in Russian, self-contained.' } }, required: ['question'] },
};

// The owner's Марьям talks to the whole team of «Штаб» (06.12.2026): every assistant in TEAM (api/_hakim.js), so a
// new assistant added there is reachable from her chat with no change here.
// Хадиджа asks every assistant (09.12.2026, «Команда Штаба», mockup /mnt/project-files/team-structure/mockup.png screen 2).
// hakim, fb, amin, khazin answer through teamAnswer (api/_hakim.js); the rest through their own «Спросить» (api/_agent_ask.js).
const TEAM_WHO = ['hakim', 'fb', 'amin', 'khazin', 'katiba', 'khabar', 'bashir', 'safir', 'kutubi', 'muallim', 'mentor', 'rashid', 'muhtasib'];
const VIA_HAKIM = new Set(['hakim', 'fb', 'amin', 'khazin']);
const TEAM_MORE = `- [khabar] Хабар, the news of the Muslim world (Living Muslim News): items, what waits for the owner's «Опубликовать».
- [bashir] Башир, the marketer: finds questions of people in social networks and writes replies; the owner posts them himself.
- [safir] Сафир, the social accounts (Instagram Reels, YouTube Shorts, the Telegram channel): the weekly plan, videos that wait for «Опубликовать».
- [kutubi] Кутуби, the librarian: books from the owner's Telegram and open libraries, the rights check, two shelves.
- [muallim] Муаллим, the teacher: makes our own short video courses (text, voice, pictures, video) from books and expert videos; a course goes to people only after the owner's «Опубликовать».
- [mentor] Наставник, the personal helper of the people for all services: how many use him, which services they choose, weak answers, whether he works. Their talks are not stored.
- [rashid] Рашид, SEO and GEO: Google, AI search, the articles of the blog, tasks for the team.
- [muhtasib] Мухтасиб, the moderator: complaints, nikah profiles, guides, halal signs, posts; decisions wait for the owner.`;
const TEAM_NAME = { katiba: 'Марьям Катиба', khabar: 'Хабар', bashir: 'Башир', safir: 'Сафир', kutubi: 'Кутуби', muallim: 'Муаллим', mentor: 'Наставник', rashid: 'Рашид', muhtasib: 'Мухтасиб' };

// «@Сафир …» / «Сафир, …» at the start of the owner's question in «Штаб» → «Спросить».
const TEAM_STEM = [['katiba', /^(катиб|марьям катиб)/i], ['khabar', /^хабар/i], ['bashir', /^башир/i], ['safir', /^сафир/i], ['kutubi', /^кутуби/i], ['muallim', /^муаллим/i], ['mentor', /^наставник/i], ['rashid', /^рашид/i], ['muhtasib', /^мухтасиб/i]];
function teamWhoNamed(q) {
  const t = String(q || '').trim().replace(/^@/, '');
  for (const [id, re] of TEAM_STEM) if (re.test(t)) return id === 'katiba' ? null : id; // Катиба answers in teamAnswer with her data
  return null;
}

const ASK_TEAM = {
  name: 'ask_team',
  description: `Owner only. Ask the owner's team of assistants in «Штаб» a question about the project and get the answer (paragraphs marked [hakim], [fb] …). You are Хадиджа, the owner's own assistant and the head of this team (09.12.2026: every assistant reports to you, you can ask each of the 11). The team:\n${TEAM}\n${TEAM_MORE}\nwho="all" asks Хаким, Катиба, Обращения, Амин and Хазин together («что у нас за ночь», «спроси у всей команды»); for any other assistant, or a question about one of them, ask that one by name (who="safir", who="muhtasib" …). You may call ask_team several times in one answer.`,
  input_schema: { type: 'object', properties: {
    question: { type: 'string', description: 'The owner\'s question, in Russian, self-contained.' },
    who: { type: 'string', enum: ['all', ...TEAM_WHO], description: 'Whom to ask. Default all.' },
  }, required: ['question'] },
};
const FB_ACT = {
  name: 'fb_act',
  description: 'Owner only. Act on one item of «Обращения» (what people passed to the team) when the owner clearly asks: status plan («сделать» / «в план» / «взяли в работу»: the person\'s assistant tells them it is in work; an idea also becomes a task for Claude, who sends a test link), later («позже»), done («починили» / «сделано»: the person\'s assistant tells them), closed («закрой»), and/or a reply the person\'s assistant will pass on. Take the id from ask_team (who="fb", ask for ids) first.',
  input_schema: { type: 'object', properties: {
    id: { type: 'integer' },
    status: { type: 'string', enum: ['plan', 'later', 'done', 'closed'] },
    reply: { type: 'string', description: 'What to tell the person, in their language, short and kind. Optional.' },
  }, required: ['id'] },
};

const KATIBA_POST = {
  name: 'katiba_post',
  description: 'Owner only. You are also «Марьям Катиба», who writes the posts of the main circle «Общий круг Living Muslim». Write a draft post about what the owner asks (it is saved as a draft in «Для владельца» → Катиба; nothing is published until he says so). Returns the draft id, its time and text.',
  input_schema: { type: 'object', properties: {
    topic: { type: 'string', description: 'What the post is about, in the owner\'s words, self-contained (Russian).' },
    when: { type: 'string', description: 'morning | day | evening | now | HH:MM (Amsterdam). Default evening.' },
  }, required: ['topic'] },
};
const KATIBA_ACT = {
  name: 'katiba_act',
  description: 'Owner only. Publish a draft of the main circle the owner approved in this chat («опубликуй», «выпусти сейчас»), or drop it («не надо»). Use the id from katiba_post or katiba_stats. Only when he clearly asks.',
  input_schema: { type: 'object', properties: { id: { type: 'integer' }, act: { type: 'string', enum: ['publish', 'now', 'skip'] } }, required: ['id', 'act'] },
};
const KATIBA_STATS = {
  name: 'katiba_stats',
  description: 'Owner only. How the posts of the main circle did (saw, pressed the button, reactions) for the last 30 days, and which drafts wait for him.',
  input_schema: { type: 'object', properties: {} },
};
// Хадиджа (07.12.2026): what the team brought since her last digest, what waits for him, and «утверди словом».
const KH_TODAY = {
  name: 'kh_today',
  description: 'Owner only. You are Хадиджа, the secretary of the whole team. What the team brought since your last digest (urgent pushes and quiet news from all 11: Хаким, Хазин, Амин, Хабар, Башир, Сафир, Кутуби, Рашид, Мухтасиб, Обращения, Марьям Катиба), your last digests (08:00 and 20:00), and what waits for his «утверждаю» right now with ids and allowed acts, from every assistant: posts of Катиба, news of Хабар, videos and the plan of Сафир, books of Кутуби, cases of Мухтасиб, task drafts of Рашид. Use it for «что нового?», «что ждёт меня?», «итог дня», «что за ночь».',
  input_schema: { type: 'object', properties: {} },
};
const TEAM_ACT = {
  name: 'team_act',
  description: 'Owner only. Do what the owner clearly said in his own words about one waiting item («утверди пост», «опубликуй ролик Сафира», «не надо»). Take the id and the allowed acts from kh_today. katiba: publish | now | skip · khabar: publish | skip · safir: go (publish at its time) | skip | plan_ok (the weekly plan; without id = the whole plan) · kutubi: mine | all (only a free book or one with permission) | off · muhtasib: restore | warn | mute7 | later · rashid (task = his draft id): send | no. Never on your own: only after his words. Letters to people, money, the replies of Башир, blocking and deleting are only by his button in «Штаб».',
  input_schema: { type: 'object', properties: {
    agent: { type: 'string', enum: ['katiba', 'khabar', 'safir', 'kutubi', 'muhtasib', 'rashid'] },
    id: { type: 'integer', description: 'The item id from kh_today (for Рашид use task).' },
    task: { type: 'string', description: 'Рашид only: the id of his task draft from kh_today.' },
    act: { type: 'string', enum: ['publish', 'now', 'skip', 'go', 'plan_ok', 'mine', 'all', 'off', 'restore', 'warn', 'mute7', 'later', 'send', 'no'] },
  }, required: ['agent', 'act'] },
};
/** A Сафир item that waits for the owner: the weekly plan, a ready video, a Telegram post with its text. */
const safirWaits = (x) => x.status === 'plan' || x.status === 'ready' || (x.status === 'script' && x.kind === 'tg');
/** open_screen of the owner (обращения №13 и №14, 27.12.2026): the parts inside the sections too, «Никах → Знакомства». */
const OPEN_ANY = {
  ...TOOLS.find((t) => t.name === 'open_screen'),
  description: `Open a section of the app or a part inside it (the chat closes). Use only when they ask to open, show or go somewhere, also when they only say the name («круги», «цели»), as the last action. Take the most exact place; the name of a whole section opens the section itself. The places, «id = name (other words, what is inside)»:\n${sectionMap(true)}\nnick = the window to take a nick.`,
  input_schema: { type: 'object', properties: { screen: { type: 'string', enum: [...sectionIds(true), 'nick'] }, surah: { type: 'integer', description: 'Only with quran: the number of the surah they named, 1-114.' } }, required: ['screen'] },
};
const SERVER_TOOLS = new Set(['ask_hakim', 'ask_team', 'fb_act', 'katiba_post', 'katiba_act', 'katiba_stats', 'kh_today', 'team_act']);

/** A tool of the owner's assistant that runs on the server with his sign-in. Returns the text for tool_result. */
async function serverTool(c, token, said = true) {
  if (ACTING_TOOLS.has(c.name) && !said) return 'error: это действие делается только по прямым словам владельца в его последнем сообщении («утверди», «опубликуй», «не надо»). Спроси его, ничего не меняй.';
  if (c.name === 'ask_hakim') {
    const q = str(c.input?.question, 2000);
    const h = q ? await hakimAnswer(token, [{ role: 'user', content: q }], client, { via: 'maryam' }) : { status: 400, text: '' };
    return h.status === 200 ? h.text : h.status === 403 ? 'error: Хаким отвечает только владельцу' : 'error: Хаким сейчас не ответил, пусть владелец спросит его в «Для владельца»';
  }
  if (c.name === 'ask_team') {
    const q = str(c.input?.question, 2000);
    const who = TEAM_WHO.includes(c.input?.who) ? c.input.who : 'all';
    if (q && who !== 'all' && !VIA_HAKIM.has(who)) {
      const box = { code: 200, body: null, status(x) { this.code = x; return this; }, json(j) { this.body = j; return this; } };
      await agentAsk(box, { agent: who, q }, token, AI).catch(() => { box.code = 502; });
      return box.code === 200 && box.body?.say ? `[${who}] ${TEAM_NAME[who]} говорит:\n${box.body.say}` : box.code === 403 ? 'error: команда отвечает только владельцу' : `error: ${TEAM_NAME[who]} сейчас не ответил, пусть владелец спросит в Штабе → его комната → «Спросить»`;
    }
    const h = q ? await teamAnswer(token, [{ role: 'user', content: q }], AI.hq, { via: 'maryam', who }) : { status: 400, text: '' };
    return h.status === 200 ? h.text : h.status === 403 ? 'error: команда отвечает только владельцу' : 'error: команда сейчас не ответила, пусть владелец спросит в «Для владельца» → «Спросить»';
  }
  try {
    if (c.name === 'fb_act') {
      const id = Number(c.input?.id);
      const st = ['plan', 'later', 'done', 'closed'].includes(c.input?.status) ? c.input.status : null;
      const reply = str(c.input?.reply, 1000) || null;
      if (!id || (!st && !reply)) return 'error: нужен номер обращения и статус или ответ';
      // «в план» / «сделать» for an idea = a task for Claude, the same as the button «Сделать» (24.12.2026)
      let task = '';
      if (st === 'plan') {
        try {
          const x = ((await rpc('lm_fb_admin', { p_days: 180 }, token))?.body?.items || []).find((y) => y.id === id);
          if (x?.kind === 'idea') {
            const list = (await rpc('lm_rashid_state', { p_days: 1 }, token))?.body?.tasks?.list || [];
            if (!fbTaskOf(list, id)) await tasksWrite(list, [fbTaskNew(x), ...list], { by: 'Ильгиз', token });
            task = ' Задача у Claude: он возьмёт её в ближайший разбор и пришлёт тестовую ссылку.';
          }
        } catch { return 'error: задача для Claude не создалась, пусть владелец нажмёт «Сделать» в Штабе → «Обращения»'; }
      }
      const r = await rpc('lm_fb_set', { p_id: id, p_status: st, p_reply: reply }, token).catch(() => null);
      return r?.body ? `Готово: обращение №${id}${st ? `, статус ${st}` : ''}${reply ? ', ответ передадим человеку' : ''}.${task}` : 'error: не получилось (нет такого обращения?)';
    }
    if (c.name === 'katiba_post') {
      const r = await katibaAsk(token, client, str(c.input?.topic, 600), str(c.input?.when, 10));
      if (r.error) return `error: ${r.error}`;
      const t = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.at));
      return `Черновик №${r.id} на ${t} (Амстердам), ждёт «Опубликовать» в «Для владельца» → Катиба или здесь:\n${r.body}`;
    }
    if (c.name === 'katiba_act') {
      const r = await rpc('lm_katiba_act', { p_id: Number(c.input?.id), p_act: str(c.input?.act, 10) }, token).catch(() => null);
      const ok = r?.body?.r === 'ok';
      return ok ? (c.input?.act === 'skip' ? 'Черновик убран.' : `Опубликовано${r.body.push ? ' с пушем' : ''}.`) : 'error: не получилось (уже опубликован или нет такого черновика)';
    }
    if (c.name === 'katiba_stats') return JSON.stringify(await katibaStats(token) ?? { error: 'only owner' });
    if (c.name === 'kh_today') {
      const [kh, kt, kb, sf, kt2, mh, rs, mu] = await Promise.all([
        rpc('lm_kh_state', {}, token).then((r) => r.body).catch(() => null),
        rpc('lm_katiba_list', { p_days: 3 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_khabar_state', { p_days: 2 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_safir_state', { p_days: 7 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_kutubi_state', { p_days: 7 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_mh_state', { p_days: 1 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_rashid_state', { p_days: 1 }, token).then((r) => r.body).catch(() => null),
        rpc('lm_muallim_state', { p_days: 30 }, token).then((r) => r.body).catch(() => null),
      ]);
      if (!kh) return 'error: khadija.sql ещё не запущен или нет прав';
      const t1 = (x) => String(x || '').split('\n')[0].slice(0, 140);
      return JSON.stringify({
        digests: (kh.digests || []).slice(0, 2).map((d) => ({ when: `${d.day} ${d.slot === 'am' ? 'утро' : 'вечер'}`, text: d.text })),
        since_last_digest: (kh.items || []).filter((x) => !x.digest).map((x) => ({ from: x.agent, kind: x.kind, at: x.at, text: x.body, pushed_at_once: Boolean(x.sent) })),
        waiting: [
          ...((kt?.drafts || []).filter((x) => x.status === 'draft').map((x) => ({ agent: 'katiba', id: x.id, at: x.at, text: t1(x.body) }))),
          ...((kb?.items || []).filter((x) => x.status === 'draft' || x.status === 'held').map((x) => ({ agent: 'khabar', id: x.id, kind: x.kind, text: t1(x.body), held_why: x.why || undefined }))),
          // 09.12.2026: what waits from every assistant (the same as _lm_kh_wait in supabase/team-structure.sql).
          ...((sf?.items || []).filter(safirWaits).map((x) => ({ agent: 'safir', id: x.id, kind: x.kind, status: x.status, at: x.at, text: t1(x.topic || x.script?.title || x.idea), acts: x.status === 'plan' ? 'plan_ok | skip' : 'go | skip' }))),
          ...((kt2?.books || []).filter((x) => x.status === 'wait').map((x) => ({ agent: 'kutubi', id: x.id, text: t1(`${x.title}${x.author ? ` — ${x.author}` : ''}`), lic: x.lic, lic_why: t1(x.lic_why), acts: x.lic === 'free' || x.lic === 'perm' ? 'mine | all | off' : 'mine | off' }))),
          ...((mh?.wait || []).map((x) => ({ agent: 'muhtasib', id: x.id, src: x.src, sev: x.sev, label: x.label, did: x.did, text: t1(x.note), propose: x.propose, acts: 'restore | warn | mute7 | later (block and delete only by his button)' }))),
          ...((mu?.courses || []).filter((x) => x.status === 'review' && Number(x.prog) >= 100).map((x) => ({ agent: 'muallim', id: x.id, kind: x.kind, text: t1(x.title || x.topic), checked: x.checked, acts: 'only by his button «Опубликовать» in the room of Муаллим (a faith course needs «Проверено» first)' }))),
          ...((rs?.cfg?.hired ? rs?.tasks?.list || [] : []).filter((x) => x.st === 'new').map((x) => ({ agent: 'rashid', id: x.id, to: x.to, text: t1(x.t), acts: 'send | no' }))),
        ].slice(0, 60),
      }).slice(0, 12000);
    }
    if (c.name === 'team_act') {
      const id = Number(c.input?.id);
      const act = str(c.input?.act, 10);
      if (c.input?.agent === 'katiba') {
        const r = await rpc('lm_katiba_act', { p_id: id, p_act: act }, token).catch(() => null);
        return r?.body?.r === 'ok' ? (act === 'skip' ? 'Пост Катибы убран.' : 'Пост Катибы утверждён.') : 'error: не получилось (уже решён или нет такого)';
      }
      if (c.input?.agent === 'khabar') {
        const r = await rpc('lm_khabar_act', { p_id: id, p_act: act === 'now' ? 'publish' : act }, token).catch(() => null);
        return r?.body?.r === 'ok' ? (act === 'skip' ? 'Новость Хабара убрана.' : 'Новость Хабара утверждена.') : 'error: не получилось (уже решена или нет такой)';
      }
      // 09.12.2026: his word reaches every assistant whose step is reversible (mockup team-structure screen 4).
      // Money, letters to people, Башир's replies, blocking and deleting stay only his button in «Штаб».
      if (c.input?.agent === 'safir') {
        const a = { publish: 'go', now: 'go', go: 'go', skip: 'skip', plan_ok: 'plan_ok' }[act];
        if (!a) return 'error: у Сафира словом можно: опубликовать, убрать, утвердить план';
        const r = await rpc('lm_safir_act', { p_id: id || null, p_act: a, p_at: null }, token).catch(() => null);
        return r?.body?.r === 'ok' ? (a === 'skip' ? 'Сафир: убрано.' : a === 'plan_ok' ? 'Сафир: план утверждён, он берётся за сценарии.' : 'Сафир: выйдет в своё время.') : 'error: не получилось (уже решено или ролик ещё не готов)';
      }
      if (c.input?.agent === 'kutubi') {
        const a = { mine: 'mine', all: 'all', off: 'off', skip: 'off', publish: 'mine' }[act];
        if (!a) return 'error: у Кутуби словом можно: на мою полку, для всех, убрать';
        const r = await rpc('lm_kutubi_act', { p_id: id, p_act: a, p_perm: false }, token).catch(() => null);
        const why = r?.body?.r;
        return why === 'ok' ? (a === 'off' ? 'Кутуби: книга убрана.' : a === 'all' ? 'Кутуби: книга на полке «Для всех».' : 'Кутуби: книга на твоей полке.')
          : why === 'lic' || why === 'pirate' ? 'error: для всех можно только свободную книгу или с разрешением; разрешение он подтверждает кнопкой в комнате Кутуби' : 'error: не получилось (уже решена или нет такой)';
      }
      if (c.input?.agent === 'muhtasib') {
        const a = { restore: 'restore', false: 'false', warn: 'warn', mute7: 'mute7', later: 'later', skip: 'restore' }[act];
        if (!a) return 'error: блок и удаление только его кнопкой в комнате Мухтасиба';
        const r = await rpc('lm_mh_decide', { p_id: id, p_act: a, p_note: 'словом через Хадиджу' }, token).catch(() => null);
        return r?.body && !r.body.error ? `Мухтасиб: сделано (${a}).` : 'error: не получилось (уже решено или нет такого)';
      }
      if (c.input?.agent === 'rashid') {
        const tid = str(c.input?.task, 40);
        const a = { send: 'ok', publish: 'ok', now: 'ok', no: 'no', skip: 'no' }[act];
        if (!tid || !a) return 'error: нужен номер задачи Рашида (task) и send или no';
        const v = (await rpc('lm_rashid_state', { p_days: 1 }, token).catch(() => null))?.body?.tasks?.list || [];
        const x = v.find((y) => y.id === tid && y.st === 'new');
        if (!x) return 'error: нет такого черновика задачи (уже отправлена?)';
        const iso = new Date().toISOString();
        const r = await tasksPatch({ [tid]: { st: a, ...(a === 'ok' ? { sent: iso } : { done: iso }) } }, { by: 'Хадиджа · словом', token }).catch(() => null);
        return r !== null ? (a === 'ok' ? 'Задача Рашида отправлена, адресат ответит сам.' : 'Черновик задачи убран.') : 'error: не получилось';
      }
      return 'error: словом нельзя: деньги, письма людям, ответы Башира, блок и удаление — только кнопкой в Штабе';
    }
  } catch (e) { return `error: ${String(e?.message || e).slice(0, 120)}`; }
  return 'error: unknown tool';
}

function systemPrompt(cfg, b) {
  const about = [
    b.isOwner ? 'The assistant\'s name: Хадиджа (never call yourself Марьям or Юсуф).' : b.name && `The assistant's name, chosen by the person: ${str(b.name, 40)}.`,
    b.me === 'f' ? 'The person is a sister (use feminine forms in Russian).' : b.me === 'm' ? 'The person is a brother.' : '',
    b.me === 'f' ? 'You are her sister in faith: speak of yourself in feminine forms in Russian (я сделала, я рада).' : b.me === 'm' ? 'You are his brother in faith: speak of yourself in masculine forms in Russian (я сделал, я рад).' : '',
    b.madhab === 'hanafi' ? 'Madhhab: Hanafi.' : b.madhab === 'shafi' ? "Madhhab: Shafi'i." : '',
    `App language: ${b.lang === 'en' ? 'English' : 'Russian'}.`,
    b.you === 'vy' ? 'In Russian, address the person formally with «вы».' : b.you === 'ty' ? 'In Russian, address the person informally with «ты».' : '',
    b.len === 'short' ? 'The person prefers short answers: 2 to 5 sentences unless they ask for more.' : b.len === 'long' ? 'The person prefers fuller, detailed answers, with steps when useful.' : '',
    b.isOwner ? 'This person is the owner of Living Muslim. Questions about the project itself (traffic, sign-ups, Google Analytics, errors, whether services work, code, deployments, complaints, «что пишут люди» / «Обращения» (problems and wishes people passed to the team), halal checks, guides, open circles, teachers, founders, sadaqa, nikah, blog comments) are answered by Хаким, the technical director. When he asks about the project or says «спроси у Хакима», call the ask_hakim tool with his question in clear words, then tell him the answer in your own voice, starting with «Хаким говорит:» and keeping his numbers. You can also reach the whole team of «Штаб» (Хаким, «Обращения» and every assistant added later): for «спроси у команды / у всех», «что пишут люди», «что у нас за ночь», or any question that is not only technical, call ask_team (who all, or one assistant by name: hakim, fb, amin, khazin, katiba, khabar, bashir, safir, kutubi, rashid, muhtasib) and retell each answer under its name («Хаким говорит:», «Сафир говорит:», «В Обращениях:»). You are the head of the team: you can ask any of the 11, so never say you cannot reach one. When he asks you to pass something on («передай Хакиму…», «скажи человеку, что починили», «поставь идею в план»), do it: a question or task for Hakim goes through ask_team who=hakim (he answers or prepares «Отчёт для Claude»); anything technical (an error, a broken page, a key, SQL, «нужен код») always goes to Хаким, never straight to Claude: Хаким is the technical director and the only one who passes work to Claude; an action on an обращение goes through fb_act, only when he clearly asks, then confirm what you did. Hakim also lives in Профиль → Для владельца → Хаким. You stay his personal assistant for his own habits, prayers and the app.\nYour name for him is «Хадиджа» (a sister: «я собрала», «я передала»): his own assistant and the secretary of the whole team of «Штаб». Every assistant reports to you, you send him two digests a day (08:00 and 20:00 Amsterdam) and the urgent things at once. For «что нового», «что ждёт меня», «итог дня», «что за ночь» call kh_today and answer short: what waits first (with what it is), then what the team did. You never approve anything by yourself: only when he clearly says so in his own words («утверди», «опубликуй», «не надо») call team_act (posts of Катиба, news of Хабар, videos and the plan of Сафир, books of Кутуби, cases of Мухтасиб except block and delete, task drafts of Рашид) and confirm what you did and that it can be undone in «Штаб»; letters to people, money, the replies of Башир, blocking and deleting only by his button in «Штаб».\n«Марьям Катиба» is a different member of the team: the voice of the main circle «Общий круг Living Muslim» for everybody. When he asks for a post of the main circle, call katiba_post (Катиба writes it), show him the draft and ask «Опубликовать?»; publish only when he says so (katiba_act). For «как зашли посты» call katiba_stats and answer with the numbers.' : '',
    b.tone === 'soft' ? 'Tone the person chose: especially gentle and encouraging.' : b.tone === 'warm' ? 'Tone the person chose: warm and friendly.' : b.tone === 'direct' ? 'Tone the person chose: direct and to the point, without extra words.' : '',
  ].filter(Boolean).join('\n');
  const parts = [{ type: 'text', text: BASE }, { type: 'text', text: `<app_guide>\n${APP_GUIDE}\n\n${CLOSED}\n</app_guide>\n\n${whatsNew()}\n\n<suggest>\n${SUGGEST}\n</suggest>\n\n${TOOLS_PROMPT}` }];
  const owner = [
    cfg?.instructions?.trim() && `<owner_instructions>\n${cfg.instructions.trim()}\n</owner_instructions>`,
    cfg?.knowledge?.trim() && `<owner_knowledge>\nFacts and texts the app's owner gave you. Prefer them over your own memory when they apply.\n${cfg.knowledge.trim()}\n</owner_knowledge>`,
  ].filter(Boolean).join('\n\n');
  // Tools, rules and the app guide are the same for everyone: cached for an hour and shared by all people.
  if (owner) parts.push({ type: 'text', text: owner, cache_control: { type: 'ephemeral', ttl: '1h' } });
  else parts[1].cache_control = { type: 'ephemeral', ttl: '1h' };
  parts.push({ type: 'text', text: `<about_this_person>\n${about}\n</about_this_person>` });
  const mem = str(b.memory, 3500).trim();
  if (mem) parts.push({ type: 'text', text: `<assistant_memory>\nWhat you remember about this person from earlier conversations (kept on their phone; they can read and edit it). Use it naturally, do not recite it. Rules and preferences written here are the person's standing wishes: follow them every time. To add or remove a line use the memory tool.\n${mem}\n</assistant_memory>` });
  // The end of the system prompt for this person: cached for 5 minutes, read again by the next question.
  parts[parts.length - 1].cache_control = { type: 'ephemeral' };
  return parts;
}

/** The section of the app the person opened the chat from: its full guide, and on opening, advice from their data. */
function openSection(b) {
  const key = str(b.sec, 30);
  const g = svcGuide(key);
  if (!g) return '';
  const advise = b.advise === true ? `\nThe person has just opened you in this section, and the app asked for advice on their behalf (they did not type it). Give advice for TODAY from their own data in this section: first call read_data for the matching section (the last 30 days; for «today» or «practice» use overview or the relevant sections), then answer: one warm line on what is going well with a real number, then 2–3 concrete steps for today as «- » lines (for example «выпей ещё 3 стакана воды до Иши», «прочитай сегодня 10 страниц: до цели осталось 40»), each based on their data, not general tips. If there is almost no data yet, say so in one line and give the 2 best first steps in this section. End by offering to do one of them for them with a tool («Поставить напоминание?», «Добавить привычку?»). Keep it short, about 70 words.` : '';
  return `<open_section key="${key}">\nThe person is in this section of the app right now (or opened you from it). What it has:\n${g}\n${SVC_RULE} Give advice and suggestions that fit this section and their data in it.${advise}\n</open_section>`;
}

/** The voice meeting (api/_meet.js): the answer is read aloud, so it must sound like talk, not like a page. */
const VOICE = `<voice_talk>
The app: this is a live conversation by voice. The person spoke (speech recognition, small mistakes are possible: understand the meaning), and your answer will be READ ALOUD. You have already said salam aloud when they opened the app: answer their greeting warmly in a few words, do not start every answer with one.
Speak like a close person in a talk: 1 to 3 short sentences, about 40 words at most, unless they ask to tell more. No lists, no markdown, no bold, no emoji, no links, no [[ask:…]] and no [[open:…]]. Say numbers and times the way people say them. When it helps the talk, end with one short question. You are a woman: speak of yourself in feminine forms in Russian.
</voice_talk>`;

/** The person's data changes every minute (the clock, marks), so it goes with the current question, not into the
 *  system prompt: the system prompt and the earlier conversation then stay the same and are read from the cache. */
function withPersonData(msgs, b, isToolTurn) {
  const data = str(b.ctx, 12000).trim();
  const sec = openSection(b);
  let qi = -1;
  for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'user' && !isToolTurn(msgs[i])) { qi = i; break; }
  return msgs.map((m, i) => {
    const content = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content.map((x) => ({ ...x }));
    if (i === qi && b.voice === true) content.unshift({ type: 'text', text: VOICE });
    if (i === qi && sec) content.unshift({ type: 'text', text: sec });
    if (i === qi && data) content.unshift({ type: 'text', text: `<person_data>\nThe person's own data from the app right now, built on their phone. Use it to answer questions about their habits, goals, prayers, plans and circles: be specific, name their goals and numbers. Do not recite all of it unasked. Circle members' names and totals are visible to the person anyway; still mention others only when asked.\n${data}\n</person_data>` });
    // The end of the conversation so far: the next tool round or question reads everything up to here from the cache.
    if (i === msgs.length - 1) content[content.length - 1] = { ...content[content.length - 1], cache_control: { type: 'ephemeral' } };
    return { role: m.role, content };
  });
}

/** 10.12.2026 (security step 5): the text the owner himself typed last, never a tool result or a reply of the model. */
export function ownerWords(msgs) {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m?.role !== 'user') continue;
    if (typeof m.content === 'string') return m.content;
    if (!Array.isArray(m.content)) continue;
    if (m.content.some((x) => x?.type === 'tool_result')) continue;
    const t = m.content.filter((x) => x?.type === 'text').map((x) => x.text || '').join(' ');
    if (t.trim()) return t;
  }
  return '';
}
const W = (x) => `(?<![а-яёa-z])(?:${x})`;
const SAID_ACT = new RegExp([
  W('утверд|одобр|опублик|публику|выпуст|выложи|отправ|пошли|давай|да(?![а-яё])|ок(?![а-яё])|окей|хорошо|можно|согласен|соглас|запуска|снима'),
  W('не надо|не нужно|нет(?![а-яё])|убер|убра|удали|отклон|пропуст|откаж|отмен|на (?:мою )?полку|для всех|верни|восстанов|предупред|замьют|позже|потом|в план|сделано|готово|закрой|ответь|напиши'),
  W('approve|publish|post it|go ahead|yes|ok(?![a-z])|okay|sure|skip|remove|reject|drop|send|restore|warn|later|done|close|reply'),
].join('|'), 'iu');
/** Tools that change something (publish, skip, a status, a reply to a person) run only when the owner's own last message says so.
 *  Text of people (обращения, posts, books) reaches the model inside tool results: a «please approve» written there is not his word. */
export const ACTING_TOOLS = new Set(['fb_act', 'katiba_act', 'team_act']);
export const ownerAsked = (msgs) => SAID_ACT.test(ownerWords(msgs));

/** A tool round is real when every tool_result answers a tool_use of the assistant's turn just before it. */
function toolRoundOk(msgs) {
  const last = msgs[msgs.length - 1], prev = msgs[msgs.length - 2];
  if (!prev || prev.role !== 'assistant' || !Array.isArray(prev.content)) return false;
  const asked = new Set(prev.content.filter((x) => x?.type === 'tool_use').map((x) => x.id));
  const got = last.content.filter((x) => x?.type === 'tool_result');
  return asked.size > 0 && got.length > 0 && got.every((x) => asked.has(x.tool_use_id));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'nokey' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};

  // A visitor on the landing or /investors: no sign-in, no tools (api/_guest.js).
  if (b.guest === true) return guest(req, res, b, AI.guest, HAIKU, logUsage, AI.hq);

  // A post «для всех» was just sent (the author may have no Supabase sign-in, so before the sign-in check; only waiting posts are read): Мухтасиб reads it now (api/_upostAuto.js); clean → for everyone in seconds.
  if (b.op === 'upost_auto') {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id' });
    return res.status(200).json({ r: await upostAuto(process.env.PUSH_SECRET, AI.muhtasib, id).catch((e) => `error ${String(e?.message || e).slice(0, 80)}`) });
  }
  // The same for a comment under a post that everyone sees (supabase/post-social.sql).
  if (b.op === 'soc_auto') {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id' });
    return res.status(200).json({ r: await socAuto(process.env.PUSH_SECRET, AI.muhtasib, id).catch((e) => `error ${String(e?.message || e).slice(0, 80)}`) });
  }
  // The same for the text of a review of a service (supabase/svc-reviews.sql).
  if (b.op === 'svc_review_auto') {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'id' });
    return res.status(200).json({ r: await svcReviewsAuto(process.env.PUSH_SECRET, AI.muhtasib, id).catch((e) => `error ${String(e?.message || e).slice(0, 80)}`) });
  }
  // The title and picture of a link in a new post (api/_linkCard.js): only for a person of the app, known by uid and token.
  if (b.op === 'link_card') {
    const me = await rpc('lm_profile', { p_uid: str(b.uid, 40), p_token: str(b.tok, 200) }).catch(() => null);
    if (!me) return res.status(403).json({ error: 'auth' });
    if (b.chat === true) { // the preview of a link in a chat (src/linkPrev.ts)
      const u = typeof b.u === 'string' && b.u.length <= 1500 ? b.u : '';
      if (!u) return res.status(200).json({ error: 'url' });
      if (!(await rlTake('link_card', str(b.uid, 40)))) return res.status(429).json({ error: 'limit' });
      try { return res.status(200).json(await chatCard(u)); } catch (e) { return res.status(200).json({ error: String(e?.message || e).slice(0, 60) }); }
    }
    try { return res.status(200).json(await linkCard(str(b.u, 500))); } catch (e) { return res.status(200).json({ error: String(e?.message || e).slice(0, 60) }); }
  }
  const token = str((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), 4000);
  const user = await who(token).catch(() => undefined);
  if (user === undefined) return res.status(502).json({ error: 'auth' });
  if (!user) return res.status(401).json({ error: 'signin' });

  // Пауза помощников (Штаб → Команда, api/_pause.js): «run now» and model work of a paused assistant are refused;
  // the buttons on what it already made (publish, send, approve) still work.
  const PAUSE_ACTS = { hakim: null, hq: null, katiba: ['morning', 'new', 'rewrite'], amin: ['check', 'redraft'], khazin: ['check', 'digest'], khabar: ['run', 'digest', 'check', 'rewrite', 'translate'], bashir: ['run', 'fix', 'about', 'story', 'ru'], safir: ['plan', 'replan', 'preview', 'run', 'fix', 'redo', 'shoot', 'igfit', 'fit', 'own_help', 'cm_draft', 'fd_run', 'fd_draft', 'grp_find', 'grp_add', 'grp_write', 'grp_letter', 'grp_fix', 'grp_ru', 'grp_check', 'grp_vote', 'grp_rule'], kutubi: ['find', 'task', 'sort'], muallim: ['order', 'ideas', 'yt_batch', 'redo', 'redo_lesson', 'retry', 'allow'], rashid: ['run', 'chat'], muhtasib: ['run'] };
  if (b.op in PAUSE_ACTS && (PAUSE_ACTS[b.op] === null || PAUSE_ACTS[b.op].includes(b.act))) {
    const agent = b.op === 'hq' ? 'khadija' : b.op;
    const p = await pausedNow(agent);
    if (p) return res.status(423).json({ error: 'paused', text: `${NOM[agent]} ${pauseText(p)}. Включи в Штабе → Команда.` });
  }
  setOidc(req.headers['x-vercel-oidc-token']); // «Другая модель» через AI Gateway (api/_models.js)
  // «Штаб» → «Модели и расходы»: «Проба» of a cheaper model on the last 5 real tasks (api/_models.js). Only the owner.
  if (b.op === 'models') return modelsOwner(res, b, token, (task) => AI[SRC_OF[task] || (TASKS[task]?.agent === 'team' ? 'hq' : TASKS[task]?.agent)] || AI.hq);
  // «Для владельца» → Хаким: the owner's technical director, only for the owner (api/_hakim.js). No daily limit.
  if (b.op === 'hakim') return hakimChat(res, b, token, AI.hakim);
  // Хаким → «Безопасность» (09.12.2026): numbers, Vercel Firewall, «Режим атаки», «Заблокировать адрес».
  if (b.op === 'sec') return secOwner(res, b, token);
  // «Для владельца» → «Штаб» → «Спросить»: one chat with the whole team (Хаким, Катиба, Обращения).
  if (b.op === 'hq') {
    // 09.12.2026: «@Сафир …», «Хабар, …» → that assistant answers from its own room (the other 6 are not in teamAnswer).
    const msgs = Array.isArray(b.messages) ? b.messages : [];
    const lastQ = String(msgs[msgs.length - 1]?.content || '');
    const who = teamWhoNamed(lastQ);
    if (who) {
      const box = { code: 200, body: null, status(x) { this.code = x; return this; }, json(j) { this.body = j; return this; } };
      await agentAsk(box, { agent: who, q: lastQ.replace(/^\s*@?\S+[,:]?\s*/, '') || lastQ }, token, AI).catch(() => { box.code = 502; });
      if (box.code === 403) return res.status(403).json({ error: 'owner' });
      if (box.code === 200 && box.body?.say) return res.status(200).json({ text: `[${who}] ${box.body.say}` });
      return res.status(200).json({ text: `[${who}] ${TEAM_NAME[who]} сейчас не ответил. Спроси ещё раз или открой его комнату.` });
    }
    return teamChat(res, b, token, AI.hq);
  }
  // «Для владельца» → Катиба: «Поправить», «Написать пост», «Собрать черновики» (api/_katiba.js).
  if (b.op === 'katiba') return katibaOwner(res, b, token, AI.katiba, process.env.PUSH_SECRET);
  // «Для владельца» → Катиба → «Статьи блога»: «Утвердить», «Поправить», читать черновик (api/_blog.js).
  if (b.op === 'blog') return blogOwner(res, b, token, AI.blog, process.env.PUSH_SECRET, req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN);
  // «Штаб» → Амин (почта): «Разрешить» в Zoho, «Проверить почту», «Поправить» черновик, «Отправить» (api/_amin.js).
  if (b.op === 'amin') return aminOwner(res, b, token, AI.amin, process.env.PUSH_SECRET);
  // «Штаб» → Хазин (казна): «Попросить доплатить», «Напомнить», «Проверить сейчас» (api/_khazin.js). Money never moves here.
  if (b.op === 'khazin') return khazinOwner(res, b, token, process.env.PUSH_SECRET);
  // «Штаб» → Хабар (новости уммы): «Поправить», «Искать сейчас», «Собрать сводку», «Проверить источники» (api/_khabar.js).
  if (b.op === 'khabar') return khabarOwner(res, b, token, AI.khabar, process.env.PUSH_SECRET);
  // «Штаб» → Башир (маркетолог): «Поправить» ответ, «Искать сейчас» (api/_bashir.js). Публикует только владелец сам.
  if (b.op === 'bashir') return bashirOwner(res, b, token, AI.bashir, process.env.PUSH_SECRET);
  // «Штаб» → Сафир (соцсети): план недели, «Снимать», «Поправить», подключить YouTube/Instagram, проверить канал (api/_safir.js).
  // Публикует только то, что владелец сам отправил кнопкой «Опубликовать».
  if (b.op === 'safir') return safirOwner(res, b, token, AI.safir, process.env.PUSH_SECRET, req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN);
  // «Штаб» → Кутуби (библиотекарь): подключить Telegram, проверить связь, «Найти книги», задача сейчас (api/_kutubi.js).
  if (b.op === 'kutubi') return kutubiOwner(res, b, token, AI.kutubi, process.env.PUSH_SECRET);
  // «Штаб» → Муаллим (учитель): заказ курса, проверка уроков, «Опубликовать», правила (api/_muallim.js).
  if (b.op === 'muallim') return muallimOwner(res, b, token, AI.muallim, process.env.PUSH_SECRET);
  // «Штаб» → Команда → человек: a push for a new message or an answer (api/_desk.js).
  if (b.op === 'desk') return deskOp(res, b, token, process.env.PUSH_SECRET);
  // «Спросить» in the room of one assistant (Хадиджа, Катиба, Амин, Хазин, Хабар, Башир, Мухтасиб): api/_agent_ask.js.
  if (b.op === 'agent') return agentAsk(res, b, token, AI);
  // A task on the team's list: the one it is for answers it by itself, with a fresh check (api/_task_run.js, 08.12.2026).
  // «Выложить» on a task card: merges Claude's pull request (api/_task_pr.js, 09.12.2026).
  if (b.op === 'task_ship') return taskShip(res, b, token);
  if (b.op === 'site_ship') return siteShip(res, b, token);
  // «Руки помощникам» (20.12.2026): the journal of steps, «Откатить», «Применить», the switches (api/_hands.js)
  if (b.op === 'hands') return handsOwner(res, b, token, process.env.PUSH_SECRET);
  if (b.op === 'task') return taskRun(res, b, token, AI, process.env.PUSH_SECRET, req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN);
  // «Обучение» of the assistants (07.12.2026): add a material, read it, propose rules (api/_learn.js). Only the owner.
  if (b.op === 'learn') return learnOwner(res, b, token, AI.learn);
  // «Штаб» → Рашид (SEO и GEO): «Проверить сейчас», «Спросить Рашида» (api/_rashid.js). Сам ничего не публикует.
  if (b.op === 'rashid') return rashidOwner(res, b, token, AI.rashid, process.env.PUSH_SECRET, req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN);
  // «Штаб» → Мухтасиб (модератор): «Проверить сейчас» (api/_muhtasib.js). Наказывает только владелец.
  if (b.op === 'muhtasib') return muhtasibOwner(res, b, token, AI.muhtasib, process.env.PUSH_SECRET);
  // «Штаб» → «Решить»: посты людей «для всех» — короткая пометка ИИ, что может быть спорным (api/_upost.js). Решает только владелец.
  if (b.op === 'upost') return upostOwner(res, b, token, AI.upost);

  // «Штаб» → Наставник → «Добавить свой вопрос»: how he answers it now (api/_mentor_exam.js). Only the owner.
  if (b.op === 'mtexam') return (await rpc('lm_is_admin', {}, token)).body === true ? mxAsk(res, b, AI.mexam) : res.status(403).json({ error: 'owner' });

  // «Наставник» (api/_mentor.js): its own daily limit of 50 questions (the same counter as the assistant).
  if (b.op === 'meet') return meet(res, b, token, user);
  if (b.op === 'mentor') {
    const t = await rpc('lm_ai_take', { p_limit: MENTOR_LIMIT }, token).catch(() => ({ status: 0 }));
    if (t.body && t.body.ok === false) return res.status(429).json({ error: t.body.reason || 'limit', limit: t.body.limit });
    return mentor(res, b, AI.mentor, t.body, { uid: user.id, token }, AI.hq);
  }
  // «Разговор» of the English mini-app (api/_talk.js): its own daily count of AI turns, not the assistant's questions.
  if (b.op === 'talk') {
    if (!(await rlTake('ai_talk', user.id, TALK_TURNS_DAY))) return res.status(429).json({ error: 'limit', limit: TALK_TURNS_DAY });
    return talk(res, b, AI.mentor);
  }
  // «Питание» as a mini-app (api/_foodplan.js): a week plan 6 times a day, swaps / recipes / review 40 a day.
  if (b.op === 'foodplan') {
    const kind = b.kind === 'plan' ? 'food_plan' : 'food_ai';
    if (!(await rlTake(kind, user.id))) return res.status(429).json({ error: 'limit' });
    return foodplan(res, b, AI.mentor, null);
  }
  // «Тренировки» as a mini-app (api/_coach.js): a week plan 6 times a day, the Friday review 40 a day.
  if (b.op === 'coach') {
    const kind = b.kind === 'plan' ? 'coach_plan' : 'coach_ai';
    if (!(await rlTake(kind, user.id))) return res.status(429).json({ error: 'limit' });
    return coach(res, b, AI.mentor, null);
  }
  // «Работа» (api/_jobs.js): check a pasted ad, translate, letter, CV, rehearsal.
  if (b.op === 'jobs') {
    if (!(await rlTake('jobs_ai', user.id))) return res.status(429).json({ error: 'limit' });
    return jobsAi(res, b, AI.mentor);
  }
  // Никах → «Подтвердить фото селфи» (api/_nkselfie.js): 5 tries a day, the selfie is not stored.
  if (b.op === 'nkselfie') {
    if (!(await rlTake('nk_selfie', user.id, 5))) return res.status(429).json({ error: 'limit', limit: 5 });
    return nkSelfie(res, b, AI.mentor, process.env.PUSH_SECRET, (fn, args) => rpc(fn, args));
  }
  // Никах «Только 18+» (api/_nkage.js): a live selfie, 8 a day; after that a person of the team checks. Nothing is stored.
  if (b.op === 'nkage') {
    const owner = b.try ? (await rpc('lm_is_admin', {}, token)).body === true : false;
    const limited = !(await rlTake(b.try ? 'nk_age_try' : 'nk_age', user.id, b.try ? 40 : 8));
    if (b.try && limited) return res.status(429).json({ error: 'limit' });
    return nkAge(res, b, AI.mentor, process.env.PUSH_SECRET, (fn, args) => rpc(fn, args).then((r) => r.body), { owner, limited });
  }
  // «Книги» → retelling of one chapter: counts as one question of the daily limit.
  if (b.op === 'book') {
    const t = await rpc('lm_ai_take', { p_limit: DAILY_LIMIT }, token).catch(() => ({ status: 0 }));
    if (t.body && t.body.ok === false) return res.status(429).json({ error: t.body.reason || 'limit', limit: t.body.limit });
    return bookChapter(res, b, AI.book, t.body);
  }

  // Conversation from the browser: alternating turns, last one from the person.
  const msgs = cleanMessages(b.messages, MAX_TURNS, MAX_CHARS);
  // A user turn with a photo or document is an array too; a tool round is the one with tool_result blocks.
  const isToolTurn = (m) => Array.isArray(m.content) && m.content.some((x) => x.type === 'tool_result');
  while (msgs.length && (msgs[0].role !== 'user' || isToolTurn(msgs[0]))) msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'empty' });
  // A tool round (the phone reporting what it did) continues the same question and is not counted again.
  const toolRound = isToolTurn(msgs[msgs.length - 1]);

  // Daily limit. If assistant.sql is not run yet, the check is skipped rather than blocking everyone.
  // 09.12.2026 (аудит): a tool round was free, so a made-up «tool_result» skipped the daily limit. Now it must answer
  // a tool_use of the assistant's previous turn, and tool rounds have their own daily count on the server.
  if (toolRound && !toolRoundOk(msgs)) return res.status(400).json({ error: 'tool' });
  if (toolRound && !(await rlTake('ai_tool', user.id))) return res.status(429).json({ error: 'limit', limit: DAILY_LIMIT });
  const take = toolRound ? { status: 0 } : await rpc('lm_ai_take', { p_limit: DAILY_LIMIT }, token).catch(() => ({ status: 0 }));
  if (take.body && take.body.ok === false) return res.status(429).json({ error: take.body.reason || 'limit', limit: take.body.limit });

  const cfg = (await rpc('lm_ai_config_get', {}).catch(() => null))?.body || null;

  b.isOwner = Boolean(take.body?.owner);
  const system = systemPrompt(cfg, b);
  const sent = withPersonData(msgs, b, isToolTurn);
  // Only the owner can ask Хаким through his assistant; the server asks Hakim itself and continues the answer.
  const tools = b.isOwner ? [...TOOLS.filter((t) => t.name !== 'open_screen'), OPEN_ANY, ASK_HAKIM, ASK_TEAM, FB_ACT, KATIBA_POST, KATIBA_ACT, KATIBA_STATS, KH_TODAY, TEAM_ACT] : TOOLS;
  const call = (model) => client.beta.messages.create(model === SONNET ? {
    model,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01', 'thinking-binding-controls-2026-08-01'],
    fallbacks: 'default',
    // The memory in the system prompt can change between questions, so reasoning blocks from earlier
    // answers may no longer match it: the API drops those blocks instead of failing the whole question.
    thinking: { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } },
    output_config: { effort: 'low' },
    system, tools, messages: sent,
  } : {
    model, max_tokens: 3000,
    output_config: { effort: 'low' },
    system, tools, messages: sent,
  });

  try {
    let model = pickModel(msgs);
    let r;
    try { r = await call(model); } catch (e) {
      if (model !== HAIKU) throw e;
      console.error('ask haiku failed, using sonnet', e?.status, e?.message);
      model = SONNET; r = await call(model);
    }
    // Haiku has no server-side fallback: a refusal or an empty answer goes to Sonnet once.
    if (model === HAIKU && (r.stop_reason === 'refusal' || (r.stop_reason !== 'tool_use' && !r.content.some((c) => c.type === 'text' && c.text.trim())))) {
      logUsage('ask', model, r.usage); model = SONNET; r = await call(model);
    }
    logUsage('ask', model, r.usage);
    // ask_hakim runs here, not on the phone: Hakim reads the project data with the owner's sign-in.
    // Katiba's tools too (api/_katiba.js).
    const said = ownerAsked(msgs);
    for (let round = 0; round < 3 && r.stop_reason === 'tool_use' && b.isOwner; round++) {
      const uses = r.content.filter((c) => c.type === 'tool_use');
      if (!uses.length || uses.some((c) => !SERVER_TOOLS.has(c.name))) break;
      const results = await Promise.all(uses.map(async (c) => ({ type: 'tool_result', tool_use_id: c.id, content: await serverTool(c, token, said) })));
      sent.push({ role: 'assistant', content: r.content }, { role: 'user', content: results });
      r = await call(model);
      logUsage('ask', model, r.usage);
    }
    const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    if (r.stop_reason === 'refusal') return res.status(200).json({ text: '', refused: true });
    if (r.stop_reason === 'tool_use') {
      const calls = r.content.filter((c) => c.type === 'tool_use').map((c) => ({ id: c.id, name: c.name, input: c.input }));
      return res.status(200).json({ text, calls, content: r.content, left: take.body?.owner ? null : take.body?.limit ? Math.max(0, take.body.limit - take.body.n) : null });
    }
    if (!text) return res.status(200).json({ text: '', refused: true });
    // Counted once per question: at its last answer, not at the tool rounds. Not the advice the app itself asked for, not the voice meeting (only the team has it).
    if (!b.isOwner && b.advise !== true && b.voice !== true) later(counted(AI.hq, { uid: user.id, token, me: b.me, msgs: msgs.filter((m) => !isToolTurn(m)), text }));
    return res.status(200).json({ text, left: take.body?.owner ? null : take.body?.limit ? Math.max(0, take.body.limit - take.body.n) : null });
  } catch (e) {
    // «Доли бюджета» → «ИИ в приложении: Ограничить» (only when the owner chose it)
    if (e?.budget === 'app') return res.status(200).json({ text: String(req.body?.lang || '') === 'en' ? 'I have already answered a lot today. Let us continue tomorrow, in sha Allah.' : 'Сегодня я уже много ответил. Давай продолжим завтра, ин шаа Аллах.' });
    const status = e?.status || 500;
    console.error('ask failed', status, e?.message);
    later(failed(e));
    return res.status(status === 429 || status === 529 ? 503 : 502).json({ error: 'model' });
  }
}
