// Reminders in Telegram (api/_remind_tg.js): what the person writes to the bot, one message in one channel, the answers.
// Telegram and the database are stubs of fetch. node tests/unit-tg-remind.mjs
import assert from 'node:assert/strict';
process.env.TG_BOT_TOKEN = 'T'; process.env.PUSH_SECRET = 'S';
const { events, quietText, default: handler } = await import('../api/push-tick.js');
const { commandOf, epHash, forTg, remindHook, remindTg, tgMessage } = await import('../api/_remind_tg.js');
const { hookSecret } = await import('../api/_kutubi.js');
let n = 0;
const ok = async (name, f) => { await f(); n++; console.log('✓', name); };
const base = { lat: 55.79, lng: 49.12, tz: 'Europe/Moscow', method: 'MuslimWorldLeague', city: 'Казань', prayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], before: 0, ainame: 'Юсуф', sadaqa: 'fri', tips: ['c_habits', 'c_quran'], freq: 'all', back: true, friday: true, lang: 'ru', seen: '2026-12-23' };
const NOW = Date.parse('2026-12-23T09:00:00Z');
let row = null, out = [], hooks = [], claimed = new Set(), fail = null;
const res = (j, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(j), json: async () => j });
globalThis.fetch = async (u, o) => {
  const b = JSON.parse(o?.body || '{}'); u = String(u);
  if (u.includes('api.telegram.org')) { const m = u.split('/').pop(); out.push({ m, ...b }); if (fail && m === 'sendMessage') return res({ ok: false, error_code: fail, description: 'Forbidden: bot was blocked by the user' }); return res({ ok: true, result: {} }); }
  const fn = u.split('/rpc/')[1];
  if (fn === 'lm_tg_hook') {
    hooks.push(b);
    if (b.p_act === 'link') { if (b.p_id === 'f'.repeat(32)) return res({ r: 'taken' }); row ??= { on: true, prefs: { ...base } }; row.on = true; }
    if (!row) return res(null);
    if (b.p_act === 'set') row.prefs = { ...row.prefs, ...b.p_patch };
    if (b.p_act === 'stop') row.on = false; if (b.p_act === 'on') row.on = true;
    return res({ r: 'ok', ...row });
  }
  if (fn === 'lm_tg_claim') { if (claimed.has(b.p_key)) return res(false); claimed.add(b.p_key); return res(true); }
  if (fn === 'lm_kutubi_data') return res({ tg: { owner: { chat: 1 } }, cfg: { hired: true } });
  return res(null);
};
const reset = () => { out = []; hooks = []; };
const msg = (text, chat = 7) => ({ message: { chat: { id: chat, type: 'private' }, from: { first_name: 'Тимур', language_code: 'ru' }, text } });
const hook = (u) => remindHook('S', u, { events, now: NOW });

await ok('words people write', () => {
  const t = { 'стоп': 'stop', '/stop': 'stop', 'Не пиши мне больше': 'stop', 'хватит!': 'stop', 'включи снова': 'on', 'раз в день': 'freq', 'Напоминай раз в день': 'freq', 'пиши только по пятницам': 'freq', 'каждый намаз': 'freq', '/often': 'menu', 'пиши реже': 'menu', 'не пиши о курсах': 'topic', 'Не присылай про намаз': 'topic' };
  for (const [k, v] of Object.entries(t)) assert.equal(commandOf(k)?.act, v, k);
  for (const k of ['книги про сиру', 'найди книгу о намазе', 'что такое намаз', 'курс акыды книга', '/start kbabc', '', 'привет']) assert.equal(commandOf(k), null, k);
});
await ok('nobody connected: «стоп» is not ours, nothing is said', async () => { reset(); assert.equal(await hook(msg('стоп')), null); assert.equal(out.length, 0); });
await ok('«Старт»: greeting by name, the assistant, the next prayer, three choices', async () => {
  reset(); assert.equal(await hook(msg(`/start rm${'a'.repeat(32)}`)), 'rm linked');
  assert.match(out[0].text, /^Ва алейкум ас-салям, Тимур! Это Юсуф\. Напомню об Асре в 13:\d\d\. Сколько тебе писать\?$/);
  assert.equal(out[0].reply_markup.inline_keyboard.length, 3);
  assert.equal(await hook(msg(`/start rm${'f'.repeat(32)}`)), 'rm taken');
  assert.equal(await hook(msg('/start kb123')), null, 'Кутуби\'s own link is not touched');
});
await ok('buttons: once a day, stop, on again', async () => {
  const cb = (data) => ({ callback_query: { id: 'q', from: { id: 7 }, data, message: { message_id: 3, chat: { id: 7, type: 'private' } } } });
  reset(); await hook(cb('rm|f|day')); assert.equal(row.prefs.freq, 'day'); assert.match(out.find((x) => x.m === 'sendMessage').text, /раз в день.*около 19:00/s);
  reset(); await hook(cb('rm|stop')); assert.equal(row.on, false); assert.match(out.at(-1).text, /больше сюда не пишу/);
  await hook(cb('rm|on')); assert.equal(row.on, true);
  reset(); await hook(cb('rm|f|evil')); assert.equal(row.prefs.freq, 'day');
  assert.equal(await hook(cb('kb|chon|1')), null, 'Кутуби\'s buttons go on to him');
});
await ok('«не пиши о курсах» in words; blocking the bot is stop', async () => {
  await hook(msg('не пиши о курсах')); assert.equal(row.prefs.courses, false);
  await hook({ my_chat_member: { chat: { id: 7, type: 'private' }, new_chat_member: { status: 'kicked' } } }); assert.equal(row.on, false);
  assert.equal(await hook({ my_chat_member: { chat: { id: -5, type: 'channel' }, new_chat_member: { status: 'administrator' } } }), null);
});
await ok('one message in one channel', () => {
  const l = events({ ...base, nudge: { d: '2026-12-23', b: { asr: { n: 1 } }, p: { asr: { n: 1 } } }, pings: [{ k: '1', at: NOW + 6e5, t: 'Позвонить маме' }, { k: '2', at: NOW + 6e5, t: 'Тренировка', w: 1 }] }, NOW).list;
  const both = forTg(l, true).map((e) => e.key.slice(11)), only = forTg(l, false).map((e) => e.key.slice(11));
  assert.deepEqual(both.sort(), ['h-asr', 'tip']);
  assert.ok(only.includes('asr') && only.includes('p-1') && !only.includes('w-2'));
});
await ok('the message: escaped text, a counted link, no button at a prayer; a sister is not asked to pray', () => {
  const l = events(base, NOW).list, tip = l.find((e) => e.key.endsWith(':tip')), asr = l.find((e) => e.key.endsWith(':asr'));
  const m = tgMessage(tip, base, quietText(base, tip));
  assert.match(m.text, /^<b>Юсуф<\/b>\n/); assert.match(m.kb[0][0].url, /^https:\/\/living-muslim\.app\/app\/\?go=to&s=\w+&from=tg_tip&via=tg$/); assert.equal(m.kb[1][0].callback_data, 'rm|less');
  assert.equal(tgMessage(asr, base, asr).kb.length, 0); assert.match(tgMessage(asr, base, asr).text, /Отметь/);
  const she = { ...base, she: true }; assert.doesNotMatch(tgMessage(asr, she, asr).text, /Отметь/);
  const back = events({ ...she, seen: '2026-12-21' }, NOW).list.find((e) => e.key.endsWith(':back')); assert.doesNotMatch(tgMessage(back, she, back).text, /намаз/);
  assert.match(tgMessage(tip, base, { title: '<b>', body: 'a&b' }).text, /&lt;b&gt;.*a&amp;b/s);
});
await ok('the minute: sent once even twice in a row, 403 stops', async () => {
  const at = events(base, NOW).list.find((e) => e.key.endsWith(':tip')).at + 1000, s = [{ id: 'x', chat: 7, prefs: { ...base, ep: epHash('e') }, over: {}, sent: [] }];
  const go = (live) => remindTg('S', s, new Set(live), at, [], { events, quietText });
  reset(); claimed.clear(); assert.equal(await go([epHash('e')]), '1 sent of 1'); assert.equal(await go([epHash('e')]), '0 sent of 1');
  assert.equal(out.length, 1);
  claimed.clear(); fail = 403; row.on = true; assert.match(await go([]), /1 gone/); assert.equal(row.on, false); fail = null;
});
await ok('the webhook: Telegram\'s secret is checked, a stranger gets an answer, the owner reaches Кутуби', async () => {
  const call = async (body, token) => { let code, j; await handler({ method: 'POST', query: { tg: 'kutubi' }, headers: { 'x-telegram-bot-api-secret-token': token }, body }, { status(c) { code = c; return this; }, json(x) { j = x; }, setHeader() {} }); return [code, j?.r]; };
  assert.deepEqual(await call(msg('стоп'), 'bad'), [401, 'auth']);
  row = null; reset(); assert.deepEqual(await call(msg('привет'), hookSecret('S')), [200, 'stranger']); assert.match(out[0].text, /бот приложения Living Muslim/);
  row = { on: true, prefs: base }; assert.deepEqual(await call(msg('привет'), hookSecret('S')), [200, 'rm help']);
  reset(); assert.equal((await call({ message: { chat: { id: 1, type: 'private' }, from: {}, photo: [{}] } }, hookSecret('S')))[1], 'media', 'the owner');
  assert.equal((await call(msg('стоп', 1), hookSecret('S')))[1], 'rm stop', 'the owner can stop his reminders too');
});
console.log(n, 'ok');
