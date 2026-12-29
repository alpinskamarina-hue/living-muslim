// Reminders in Telegram through @Living_muslim_bot (25.12.2026, mockup /mnt/project-files/comeback approved).
// Not a Vercel function (the «_»). Юсуф / Марьям write there what they write on the phone (events() of api/push-tick.js).
//   • The app opens t.me/<bot>?start=rm<id>; «Старт» ties the chat to that phone (supabase/tg-remind.sql).
//   • The bot has one webhook, shared with Кутуби: api/push-tick.js gives every update to remindHook first; what is not
//     about reminders goes on to Кутуби (the owner's books).
//   • One message in one channel: with notifications also on, the phone gets prayer times, plans and circles, and
//     Telegram gets what the assistant writes. Both sides are compared here by the hash of the phone's address (prefs.ep).
import { createHash } from 'node:crypto';
import { freqOf } from './_tips.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const HOME = 'https://living-muslim.app';
const OPEN = true; // together with OPEN in src/tgRemind.ts
const WINDOW_MS = 15 * 60 * 1000;

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function tg(method, body) {
  const t = process.env.TG_BOT_TOKEN;
  if (!t) throw new Error('telegram: no bot token');
  const r = await fetch(`https://api.telegram.org/bot${t}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw Object.assign(new Error(`telegram: ${j.description || r.status}`), { code: j.error_code || r.status });
  return j.result;
}
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const say = (chat, text, kb) => tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(kb?.length ? { reply_markup: { inline_keyboard: kb } } : {}) });

export const epHash = (endpoint) => createHash('sha256').update(String(endpoint)).digest('hex').slice(0, 32);
const kindOf = (e) => e.key.slice(11);
/** What the assistant writes (not prayer times, Ramadan times, the person's own reminders). */
export const isAssist = (e) => /^(h-|z-|c-|sadaqa$|friday$|back$|tip$)/.test(kindOf(e));
/** What goes to Telegram. Workouts are about health: they stay on the phone. */
export const forTg = (list, phoneToo) => list.filter((e) => (phoneToo ? isAssist(e) : !/^w-/.test(kindOf(e))));

/** One reminder as a Telegram message: text and buttons. */
export function tgMessage(e, prefs, q) {
  const en = prefs.lang === 'en', k = kindOf(e);
  let body = q.body;
  // On the phone a sister's days without prayer are known and the words change (public/sw.js). The server must not know
  // them, so in Telegram her words never ask for a prayer.
  if (prefs.she && !prefs.quiet) {
    if (/^(fajr|dhuhr|asr|maghrib|isha)$/.test(k)) body = body.replace(/ (Отметь, когда прочитаешь|Mark it once you have prayed)\.$/, '');
    if (e.tag === 'back-2') body = en ? 'Go on from where you stopped. One small deed is enough.' : 'Продолжи с того, где остановилась. Хватит одного маленького дела.';
  }
  const text = `<b>${esc(q.title)}</b>\n${esc(body)}`;
  if (prefs.quiet) return { text, kb: [] };
  // A prayer time needs no button: it is marked in the app, and most open it from its icon.
  if (/^(fajr|dhuhr|asr|maghrib|isha|r-.*)$/.test(k)) return { text, kb: [] };
  const u = new URL(e.url || '/app/', HOME);
  const from = u.searchParams.get('from');
  if (from) u.searchParams.set('from', `tg_${from}`);
  u.searchParams.set('via', 'tg');
  const open = { text: k === 'friday' ? (en ? 'Read' : 'Читать') : en ? 'Open' : 'Открыть', url: u.href };
  const row = [open];
  if (k === 'back') row.push({ text: en ? 'Not now' : 'Не сейчас', callback_data: 'rm|later' });
  return { text, kb: k === 'back' || k === 'tip' ? [row, [{ text: en ? 'How often' : 'Писать реже', callback_data: 'rm|less' }]] : [row] };
}

/** Everyone connected to the bot. Empty until supabase/tg-remind.sql is run. */
export const tgList = (secret) => rpc('lm_tg_list', { p_secret: secret }).then((l) => l || []).catch(() => []);

/** The minute's messages. events, quietText: from api/push-tick.js; live: hashes of the phones that get notifications. */
export async function remindTg(secret, list, live, now, courses, { events, quietText }) {
  let sent = 0, gone = 0;
  const one = async (s) => {
    const prefs = { ...s.prefs, ...s.over, adhan: null };
    if (typeof prefs.lat !== 'number') return;
    const { list: all } = events(prefs, now, courses);
    const due = forTg(all, live.has(prefs.ep)).filter((e) => now >= e.at && now - e.at < WINDOW_MS && !(s.sent || []).includes(e.key));
    for (const e of due) {
      if (!(await rpc('lm_tg_claim', { p_secret: secret, p_id: s.id, p_key: e.key }).catch(() => false))) continue;
      const m = tgMessage(e, prefs, quietText(prefs, e));
      try { await say(s.chat, m.text, m.kb); sent++; } catch (err) {
        // The person blocked the bot or deleted the account: that is «stop».
        if (err.code === 403 || /chat not found/i.test(err.message)) { gone++; await rpc('lm_tg_hook', { p_secret: secret, p_act: 'stop', p_chat: s.chat }).catch(() => {}); return; }
        console.error('tg remind', err.message);
      }
    }
  };
  for (let i = 0; i < list.length; i += 20) await Promise.all(list.slice(i, i + 20).map((s) => one(s).catch((e) => console.error('tg remind', e?.message))));
  return `${sent} sent of ${list.length}${gone ? `, ${gone} gone` : ''}`;
}

// ---------- what people write to the bot ----------
const FREQ = { all: ['Каждый намаз', 'Every prayer'], day: ['Раз в день', 'Once a day'], fri: ['По пятницам', 'Fridays'] };
const freqKb = (en, now, stop = true) => [
  ...Object.entries(FREQ).map(([k, t]) => [{ text: `${k === now ? '✓ ' : ''}${t[en ? 1 : 0]}`, callback_data: `rm|f|${k}` }]),
  ...(stop ? [[{ text: en ? 'Stop' : 'Остановить', callback_data: 'rm|stop' }]] : []),
];
const TOPICS = [
  [/привычк|habit/i, { habits: false }, 'о привычках после намаза', 'about habits after a prayer'],
  [/азкар|зикр|a[dz]h?kar/i, { azkar: false }, 'об азкарах', 'about adhkar'],
  [/курс|урок|course|lesson/i, { courses: false }, 'о новых курсах', 'about new courses'],
  [/пятниц|friday|садак|sadaqa/i, { friday: false, sadaqa: 'off' }, 'по пятницам', 'on Fridays'],
  [/намаз|молитв|prayer/i, { prayers: [] }, 'о времени намаза', 'about prayer times'],
];
/** A command in the person's own words, or null. Exact enough not to catch the owner's book requests. */
export function commandOf(text) {
  const t = String(text || '').trim().toLowerCase().replace(/ё/g, 'е').replace(/[.!?…]+$/, '');
  if (!t || t.length > 80) return null;
  if (/^\/?(stop|стоп|остановить|останови|отписаться|отпишись|хватит|выключи(ть)?|unsubscribe)$/.test(t) || /^(не пиши|не присылай|не напоминай|не надо писать)( мне)?( больше| вообще)?$/.test(t) || /^(больше )?не пиши( мне)?$/.test(t)) return { act: 'stop' };
  if (/^\/?(on|включи(ть)?|включи снова|пиши снова|возобнови(ть)?)$/.test(t)) return { act: 'on' };
  if (/^(не (пиши|присылай|напоминай)|don'?t (write|remind)|no messages)\b/.test(t) || /^не (пиши|присылай|напоминай)/.test(t)) {
    const x = TOPICS.find(([re]) => re.test(t));
    if (x) return { act: 'topic', patch: x[1], ru: x[2], en: x[3] };
  }
  const lead = /^\/|^(пиши|напоминай|присылай|давай|only|just|remind|write)\s/.test(t), bare = t.replace(/^(пиши|напоминай|присылай|давай)( мне)?( только)?\s+/, '');
  if (/^(раз|один раз|1 раз) в день$|^once a day$/.test(bare)) return { act: 'freq', f: 'day' };
  if (/^(только )?по пятницам$|^(only )?(on )?fridays$/.test(bare)) return { act: 'freq', f: 'fri' };
  if (/^(о |про |на )?кажд(ый|ом|ого) намаз(е|а)?$|^every prayer$/.test(bare)) return { act: 'freq', f: 'all' };
  if (/^\/(often|settings|help)$/.test(t) || /^(писать |пиши )?реже$|^настройки$|^как часто$/.test(t) || (lead && /реже/.test(t))) return { act: 'menu' };
  return null;
}

const nextLine = (prefs, now, events) => {
  const en = prefs.lang === 'en', f = freqOf(prefs);
  if (f === 'fri') return en ? 'I will write on Friday at 9:00.' : 'Напишу в пятницу в 9:00.';
  if (f === 'day') return en ? 'I will write once a day, around 19:00.' : 'Напишу раз в день, около 19:00.';
  if (typeof prefs.lat !== 'number') return '';
  const NM = en ? { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' } : { fajr: 'о Фаджре', dhuhr: 'о Зухре', asr: 'об Асре', maghrib: 'о Магрибе', isha: 'об Ише' };
  for (const at of [now, now + 864e5]) {
    const e = events(prefs, at).list.filter((x) => NM[kindOf(x)] && x.at > now).sort((a, b) => a.at - b.at)[0];
    if (e) {
      const h = new Intl.DateTimeFormat('ru-RU', { timeZone: prefs.tz || 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(e.at));
      return en ? `I will remind you of ${NM[kindOf(e)]} at ${h}.` : `Напомню ${NM[kindOf(e)]} в ${h}.`;
    }
  }
  return '';
};
const signed = (prefs) => String(prefs.ainame || '').trim().slice(0, 30);

const STOPPED = (en) => [en ? 'All right, I will not write here any more. Your path in the app stays as it is.' : 'Хорошо, больше сюда не пишу. Твой путь в приложении на месте.', [[{ text: en ? 'Turn on again' : 'Включить снова', callback_data: 'rm|on' }]]];

/**
 * An update of the bot that is about reminders. Returns a word for the log, or null: not ours, Кутуби takes it.
 * The caller has checked Telegram's secret header.
 */
export async function remindHook(secret, u, { events, now = Date.now() }) {
  const hook = (act, chat, more = {}) => rpc('lm_tg_hook', { p_secret: secret, p_act: act, p_chat: chat, ...more });
  const cq = u.callback_query;
  if (cq) {
    const [tag, act, v] = String(cq.data || '').split('|');
    if (tag !== 'rm') return null;
    const chat = cq.message?.chat?.id;
    const done = (text) => tg('answerCallbackQuery', { callback_query_id: cq.id, ...(text ? { text } : {}) }).catch(() => {});
    const row = chat && cq.message.chat.type === 'private' ? await hook(act === 'f' && FREQ[v] ? 'set' : act === 'stop' ? 'stop' : act === 'on' ? 'on' : 'get', chat, act === 'f' && FREQ[v] ? { p_patch: { freq: v } } : {}) : null;
    if (!row) { await done(/^en/.test(cq.from?.language_code || '') ? 'Open the app and connect Telegram again' : 'Открой приложение и подключи Telegram ещё раз'); return 'rm no row'; }
    const en = row.prefs.lang === 'en', id = cq.message.message_id;
    const plain = (kb) => tg('editMessageReplyMarkup', { chat_id: chat, message_id: id, reply_markup: { inline_keyboard: kb } }).catch(() => {});
    if (act === 'f') {
      if (!row.on) await hook('on', chat);
      await done(en ? 'Saved' : 'Сохранено'); await plain([]);
      await say(chat, `${en ? 'Good' : 'Хорошо'}: <b>${FREQ[v]?.[en ? 1 : 0].toLowerCase() ?? ''}</b>. ${esc(nextLine(row.prefs, now, events))}\n${en ? 'To change it, press' : 'Изменить можно в любой момент:'} /often`);
    } else if (act === 'less') { await done(); await say(chat, en ? 'How often should I write?' : 'Как часто тебе писать?', freqKb(en, freqOf(row.prefs))); }
    else if (act === 'later') { await done(en ? 'All right, I am here' : 'Хорошо, я рядом'); await plain([]); }
    else if (act === 'stop') { await done(); await plain([]); await say(chat, ...STOPPED(en)); }
    else if (act === 'on') { await done(); await plain([]); await say(chat, `${en ? 'I am with you again.' : 'Я снова с тобой.'} ${esc(nextLine(row.prefs, now, events))}`); }
    else await done();
    return `rm ${act}`;
  }
  const mm = u.my_chat_member;
  if (mm) {
    if (mm.chat?.type !== 'private') return null;
    if (mm.new_chat_member?.status === 'kicked') await hook('stop', mm.chat.id);
    return 'private member';
  }
  const msg = u.message;
  if (!msg || msg.chat?.type !== 'private') return null;
  const chat = msg.chat.id, text = String(msg.text || '').trim();
  const link = text.match(/^\/start\s+rm([0-9a-f]{32})$/);
  if (link) {
    const r = await hook('link', chat, { p_id: link[1] });
    const en0 = /^en/.test(msg.from?.language_code || '');
    if (!r || r.r === 'taken') { await say(chat, en0 ? 'This link is already used. Open the app: Profile → Settings → Notifications → Telegram.' : 'Эта ссылка уже использована. Открой в приложении: Профиль → Настройки → Уведомления → Telegram.'); return 'rm taken'; }
    const p = r.prefs, en = p.lang ? p.lang === 'en' : en0, nm = esc(String(msg.from?.first_name || '').slice(0, 40)), who = esc(signed(p));
    await say(chat, [
      en ? `Wa alaykum as-salam${nm ? `, ${nm}` : ''}!${who ? ` This is ${who}.` : ''}` : `Ва алейкум ас-салям${nm ? `, ${nm}` : ''}!${who ? ` Это ${who}.` : ''}`,
      esc(nextLine(p, now, events)), en ? 'How often should I write?' : 'Сколько тебе писать?',
    ].filter(Boolean).join(' '), freqKb(en, freqOf(p), false));
    await tg('setMyCommands', { scope: { type: 'all_private_chats' }, commands: [{ command: 'often', description: 'Как часто писать · How often' }, { command: 'stop', description: 'Остановить · Stop' }] }).catch(() => {});
    return 'rm linked';
  }
  const c = commandOf(text);
  if (!c) return null;
  const row = await hook(c.act === 'stop' ? 'stop' : c.act === 'on' ? 'on' : c.act === 'freq' || c.act === 'topic' ? 'set' : 'get', chat, c.act === 'freq' ? { p_patch: { freq: c.f } } : c.act === 'topic' ? { p_patch: c.patch } : {});
  if (!row) return null;
  const en = row.prefs.lang === 'en';
  if (c.act === 'stop') await say(chat, ...STOPPED(en));
  else if (c.act === 'menu') await say(chat, en ? 'How often should I write?' : 'Как часто тебе писать?', freqKb(en, freqOf(row.prefs)));
  else if (c.act === 'topic') await say(chat, en ? `All right, I will not write ${c.en}. To turn it back on: Profile → Settings → Notifications in the app.` : `Хорошо, не буду писать ${c.ru}. Вернуть можно в приложении: Профиль → Настройки → Уведомления.`);
  else await say(chat, `${en ? 'Good.' : 'Хорошо.'} ${esc(nextLine(row.prefs, now, events))}`);
  return `rm ${c.act}`;
}

/** Anything else a person writes to the bot. Not the owner: his messages go to Кутуби. */
export async function remindStranger(secret, msg) {
  const row = await rpc('lm_tg_hook', { p_secret: secret, p_act: 'get', p_chat: msg.chat.id }).catch(() => null);
  const en = row ? row.prefs.lang === 'en' : /^en/.test(msg.from?.language_code || '');
  if (row) {
    await say(msg.chat.id, en ? 'Here I only remind. To talk or ask a question, open the assistant in the app.' : 'Здесь я только напоминаю. Поговорить или задать вопрос можно с помощником в приложении.', [[{ text: en ? 'Open the assistant' : 'Открыть помощника', url: `${HOME}/app/?go=ai&via=tg` }], [{ text: en ? 'How often to write' : 'Как часто писать', callback_data: 'rm|less' }]]);
    return 'rm help';
  }
  // If OPEN is ever turned off again, nobody is sent to look for «Telegram» in the app.
  if (!OPEN) { await say(msg.chat.id, en ? 'As-salamu alaykum! This is the bot of the Living Muslim app: living-muslim.app' : 'Ассаляму алейкум! Это бот приложения Living Muslim: living-muslim.app'); return 'stranger'; }
  await say(msg.chat.id, en ? 'As-salamu alaykum! This is the bot of the Living Muslim app. To get reminders here, open the app: Profile → Settings → Notifications → Telegram.' : 'Ассаляму алейкум! Это бот приложения Living Muslim. Чтобы получать здесь напоминания, открой приложение: Профиль → Настройки → Уведомления → Telegram.', [[{ text: 'Living Muslim', url: `${HOME}/app/` }]]);
  return 'stranger';
}

/** Once an hour: the webhook must be on, or «Старт» would go nowhere. Sets it only when there is none. */
export async function hookAlive(url, token) {
  const w = await tg('getWebhookInfo', {});
  if (w.url) return w.last_error_date && Date.now() / 1000 - w.last_error_date < 3600 ? `hook: ${String(w.last_error_message).slice(0, 80)}` : 'hook ok';
  await tg('setWebhook', { url, secret_token: token, allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member'], drop_pending_updates: false });
  return 'hook set';
}
