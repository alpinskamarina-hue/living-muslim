// «Сценарист» у Сафира (14.12.2026). node tests/unit-safir-writer.mjs
import assert from 'node:assert/strict';
const calls = [];
let st = {};
let row = null;
const taste = [{ id: 1, kind: 'reel', topic: 'x', title: 'Будильник', vote: 1, asks: ['короче'], item_status: 'out', pub: { yt: { stats: { views: 300 } } } }, { id: 2, title: 'Скучный', vote: -1, asks: [] }];
globalThis.fetch = async (url, o) => {
  const fn = String(url).split('/rpc/')[1]; const b = JSON.parse(o.body || '{}'); calls.push([fn, b]);
  const J = (x) => new Response(JSON.stringify(x));
  if (fn === 'lm_safir_data') return J({ cfg: { hired: true, voice: ['говорить «брат»'] }, st, items: [], tok: { fb: { token: 't' } }, news: [], past: [{ topic: 'Джума' }] });
  if (fn === 'lm_safir_srv') { if (b.p_st) st = { ...st, ...b.p_st }; return J({ ids: (b.p_new || []).map((_, i) => 70 + i) }); }
  if (fn === 'lm_safir_wr_data') return J({ row: row && b.p_id === row.id ? row : null, taste });
  if (fn === 'lm_safir_wr_srv') { const x = b.p_row; row = { id: 9, kind: 'reel', ideas: [], vers: [], cur: 0, status: 'ideas', ...(row || {}), ...x }; return J(row); }
  return J(null);
};
const sys = [];
const beats = [{ t: '0–2 с', label: 'крючок', shot: 'палец над «Отложить»', onscreen: 'Опять?', sound: 'wind', prompt: 'p1' }, { t: '2–8 с', label: 'финал', shot: 'рассвет', onscreen: 'Сегодня ты победил', sound: 'bogus', prompt: 'p2' }];
const client = { messages: { create: async (p) => {
  sys.push(p); const name = p.tools[0].name;
  const input = name === 'save_ideas' ? { ideas: [1, 2, 3, 4, 5].map((i) => ({ title: `Идея ${i}`, logline: 'l', hook: 'h', why: 'w', power: 9 })) }
    : { title: 'Будильник', logline: 'л', beats, video_prompt: 'one shot', sound: 'birds', caption: 'c', caption_en: 'e', tags: ['#фаджр'], link: '/prayer', check: 'ок', say: 'Сделал крючок сильнее' };
  return { model: 'claude-opus-5-5', usage: { input_tokens: 3000, output_tokens: 2000 }, content: [{ type: 'tool_use', name, input }] };
} } };
process.env.VERCEL_OIDC_TOKEN = '';
const W = await import('../api/_safir_writer.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

let r = await W.wrIdeas('s', client, { kind: 'reel', topic: 'Фаджр зимой', who: 'sis', feel: 'warm' });
ok(r.ok && r.row.ideas.length === 5, '5 идей');
ok(sys[0].model === 'claude-opus-5-5' && sys[0].task === 'safir.writer', 'Opus, своя задача');
ok(/Hollywood/.test(sys[0].system) && /prophet/.test(sys[0].system), 'голливуд + правила');
ok(sys[0].system.includes('говорить «брат»'), 'правила Ильгиза');
ok(sys[0].system.includes('Будильник') && sys[0].system.includes('Скучный') && sys[0].system.includes('«короче»'), 'учится на 👍/👎 и правках');
ok(JSON.stringify(sys[0].messages).includes('Фаджр зимой') && JSON.stringify(sys[0].messages).includes('sisters'), 'тема и аудитория');
ok(r.row.ideas[0].power === 5, 'сила 1–5');
r = await W.wrIdeas('s', client, { id: 9 });
ok(r.row.ideas.length === 10 && JSON.stringify(sys[1].messages).includes('Идея 1'), '«Ещё 5» без повторов');

r = await W.wrScript('s', client, { id: 9, pick: 0 });
ok(r.ok && r.row.vers.length === 1 && r.row.pick === 0, 'сценарий v1');
ok(r.row.vers[0].s.beats[1].sound === 'none', 'звук только из библиотеки');
r = await W.wrScript('s', client, { id: 9, ask: 'сильнее крючок' });
ok(r.row.vers.length === 2 && r.row.cur === 1 && r.row.vers[1].ask === 'сильнее крючок', 'доработка = новая версия');
ok(JSON.stringify(sys[3].messages).includes('сильнее крючок') && JSON.stringify(sys[3].messages).includes('Будильник'), 'правка видит текущий сценарий');

// the limit
st = { wr: { d: (await import('../api/_safir.js')).amsterdam().day, n: 20 } };
r = await W.wrScript('s', client, { id: 9, ask: 'ещё' });
ok(r.error === 'limit', 'лимит 20 в день');
st = {};

// to the week
const at = new Date(Date.now() + 2 * 86400000).toISOString();
calls.length = 0;
r = await W.wrSend('s', client, '', { id: 9, at, plats: ['ig', 'yt', 'tg', 'fb'] });
ok(r.ok && r.item === 70, 'отдано Сафиру');
const add = calls.find(([f, b]) => f === 'lm_safir_srv' && b.p_new)[1].p_new[0];
ok(add.status === 'script' && add.kind === 'reel' && add.script.wr === 9, 'пост с меткой сценариста, без переписывания');
ok(add.script.frames.length === 2 && add.script.frames[0].d.includes('Опять?'), 'кадры из раскадровки');
ok(!add.plats.includes('ig') && add.plats.includes('fb'), 'Instagram не подключён — убран');
ok(add.model === 'google/veo-3.1-lite-generate-001' && add.dur === 8, '8 с на Veo');
ok(row.status === 'sent' && row.item_id === 70, 'сессия помечена');
const it30 = W.itemOf({ id: 1, kind: 'reel30' }, { title: 't', logline: 'l', beats, link: '/', video_prompt: 'v', caption: '', tags: [] }, { at: Date.now() + 86400000, plats: ['yt'] });
ok(it30.model === 'bytedance/seedance-2.5-flash' && it30.dur === 30, '30 с → Seedance');
ok(JSON.stringify(W.subsOf(beats, 8)) === JSON.stringify([{ a: 0, b: 2, t: 'Опять?' }, { a: 2, b: 8, t: 'Сегодня ты победил' }]), 'титры из текста на экране');
r = await W.wrSend('s', client, '', { id: 9, at: '2020-01-01T00:00:00Z', plats: ['tg'] });
ok(r.error === 'time', 'прошлое время нельзя');
// «Новый пост» window (17.12.2026): the slot and the week go into the brief, the picked screen goes onto the post
const k0 = sys.length;
r = await W.wrIdeas('s', client, { kind: 'tg', topic: 'Фаджр', ctx: 'Slot: чт 17 декабря, 08:30. Already planned: - пт Джума <b>' });
const m = JSON.stringify(sys[k0].messages);
ok(m.includes('Новый пост') && m.includes('чт 17 декабря, 08:30') && m.includes('Джума') && !m.includes('<b>'), 'Сценарист знает день, время и неделю');
ok(!JSON.stringify(sys[0].messages).includes('Новый пост'), 'без окна — как раньше');
ok(W.withShot('tg', { screen: 'prayer' }, 'qibla').screen === 'qibla' && !('screen' in W.withShot('tg', { screen: 'prayer' }, 'none')), 'экран поста: замена и «без экрана»');
ok(W.withShot('tg', { screen: 'prayer' }, 'bogus').screen === 'prayer' && W.withShot('tg', { screen: 'prayer' }, '').screen === 'prayer', 'чужой экран не ставится');
const sl = W.withShot('ig', { slides: [{ d: 'a' }, { d: 'b' }] }, 'zakat').slides;
ok(!sl[0].screen && sl[1].screen === 'zakat', 'карусель: экран на последний слайд');
const bt = W.withShot('reel', { beats: [{ screen: 'none' }, { screen: 'quran' }] }, 'none').beats;
ok(bt.every((b) => b.screen === 'none'), 'ролик: убрать экран');
console.log(`unit-safir-writer: ${n}/${n} ok`);
