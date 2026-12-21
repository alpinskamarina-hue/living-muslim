// «📷 Своя картинка» и библиотека «📱 Экраны» у Сафира (15.12.2026).
// Run: node --import ./tests/safir-video/reg.mjs tests/unit-safir-pics.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const png = readFileSync(new URL('../public/safir-screens/halal.png', import.meta.url));
let st = {};
let items = [];
const calls = [];
const tgSent = [];
let robotIx = { at: '2026-12-15T06:00:00Z', shots: [] };
const J = (x) => new Response(JSON.stringify(x));
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  const u = String(url?.href || url);
  if (u.startsWith('file:')) return new Response(readFileSync(new URL(u)));
  if (u.startsWith('data:')) return realFetch(url, o);
  if (process.env.PICS_LOG) console.log('fetch', u.slice(0, 120));
  if (u.includes('api.telegram.org')) {
    const m = u.split('/').pop();
    const body = o.body instanceof FormData ? Object.fromEntries([...o.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : `file:${v.size}`])) : JSON.parse(o.body);
    tgSent.push([m, body]);
    return J({ ok: true, result: m === 'sendMediaGroup' ? [{ message_id: 11 }, { message_id: 12 }] : { message_id: 13 } });
  }
  if (u.endsWith('/safir-screens/index.json')) return J(robotIx);
  if (!u.includes('/rpc/')) return new Response(png); // a picture of the store or the site
  const fn = u.split('/rpc/')[1]; const b = JSON.parse(o.body || '{}'); calls.push([fn, b]);
  if (fn === 'lm_is_admin') return J(true);
  if (fn === 'lm_safir_data' || fn === 'lm_safir_state') return J({ cfg: { hired: true }, st, items, tok: {}, news: [], past: [] });
  if (fn === 'lm_safir_srv') {
    if (b.p_st) st = { ...st, ...b.p_st };
    for (const x of b.p_upd || []) { const d = items.find((y) => y.id === x.id); if (d) { const p = x.patch; if (p.script) d.script = { ...d.script, ...p.script }; if (p.media) d.media = { ...d.media, ...p.media }; if (p.status) d.status = p.status; } }
    return J({ ids: [] });
  }
  return J(null);
};
let tool = null;
let answer = {};
const client = { messages: { create: async (p) => { tool = p.tools[0]; return { usage: {}, content: [{ type: 'tool_use', name: p.tools[0].name, input: typeof answer === 'function' ? answer(p) : answer }] }; } } };
process.env.TG_BOT_TOKEN = 'x'; process.env.BLOB_READ_WRITE_TOKEN = 'x'; process.env.SAFIR_TEST_HOST = 'blob.test'; process.env.VERCEL_OIDC_TOKEN = 'x';
const S = await import('../api/_safir.js');
const P = await import('../api/_safir_pics.js');
const SC = await import('../api/_safir_scenes.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; console.log('  ✓', m); };
const res = () => { const r = { code: 0, body: null, status(c) { r.code = c; return r; }, json(x) { r.body = x; return r; } }; return r; };
const owner = async (b) => { const r = res(); await S.safirOwner(r, b, 'tok', client, 'sec', ''); return r.body; };
const b64 = `data:image/png;base64,${png.toString('base64')}`;

// 1. a screenshot into the library: the small model names it
answer = { app: true, svc: 'halal', n: 'Сканер: наведи камеру', w: 'the barcode scanner', personal: false };
let r = await owner({ act: 'pic_up', data: b64, lib: true });
ok(r.ok && r.u.startsWith('https://blob.test/safir/pics/own-') && r.shot.svc === 'halal' && r.shot.src === 'own', 'скрин в библиотеку, Сафир сам узнал сервис');
ok(st.shots.length === 1 && st.shots[0].n === 'Сканер: наведи камеру', 'библиотека в st.shots');
ok(tool.name === 'save_screen', 'узнаёт маленькая модель по картинке');
r = await owner({ act: 'pic_up', data: 'not a picture' });
ok(r.error === 'pic', 'не картинку не берёт');
SC.loadShots(st);
ok(SC.SCREEN_IDS.includes(st.shots[0].id) && SC.SCREEN_IDS.includes('halal'), 'экран библиотеки виден моделям и роликам');

// 2. the library: rename, hide a built-in one, bring it back
const sid = st.shots[0].id;
r = await owner({ act: 'shots', op: 'edit', id: sid, n: 'Результат сканера', svc: 'halal' });
ok(st.shots[0].n === 'Результат сканера', 'переименовать');
r = await owner({ act: 'shots', op: 'del', id: 'zakat' });
ok(st.shots_hide.includes('zakat'), 'встроенный скрывается');
SC.loadShots(st);
ok(!SC.SCREEN_IDS.includes('zakat'), 'скрытый не предлагается');
await owner({ act: 'shots', op: 'back', id: 'zakat' });
ok(!st.shots_hide.includes('zakat'), 'вернуть');

// 3. his own pictures in a channel post: a phone card with a caption, an AI picture, the order
items = [{ id: 5, kind: 'tg', status: 'script', plats: ['tg', 'fb'], topic: 'Халяль за 2 секунды', idea: '', src: 'svc', link: '/halal', script: { text: 'Текст', html: '<b>Текст</b>', need: 'экран сканера' }, media: { img: 'https://blob.test/ai.jpg' }, pub: {} }];
r = await owner({ act: 'album', id: 5, pics: [{ u: 'https://blob.test/ai.jpg', ai: true, how: 'raw' }, { u: st.shots[0].u, how: 'phone', cap: 'Наведи камеру', shot: sid }, { u: 'https://evil.test/x.png', how: 'raw' }] });
const al = items[0].script.album;
ok(r.ok && al.length === 2, 'чужие адреса не берёт, порядок его');
ok(al[0].img === 'https://blob.test/ai.jpg' && al[1].img.startsWith('https://blob.test/safir/pics/5-2'), 'ИИ как есть, экран собран в карточку');
ok(items[0].media.img === al[0].img && items[0].script.need === '', 'первая картинка = обложка, просьба об экране закрыта');
ok(P.picsOf(items[0]).length === 2, 'picsOf: альбом');

// 4. it goes to Telegram as one album with the text under the first picture
const out = await S.pubTg({ tg_chat: '@lm' }, items[0]);
if (process.env.PICS_LOG) console.log(JSON.stringify(tgSent).slice(0, 600));
const mg = tgSent.find(([m]) => m === 'sendMediaGroup');
ok(mg && JSON.parse(mg[1].media).length === 2 && JSON.parse(mg[1].media)[0].caption.startsWith('<b>Текст</b>') && out.id === 11, 'Telegram: альбом, текст под первой');

// 5. «Другая картинка» keeps his screen and changes only the AI one; a rewrite keeps the whole album
answer = { sura: 0, ayah: 0, title: 'Т', quote: '', paras: ['А'], cta: 'Открыть', img_prompt: 'calm shop', screen: 'none', need_screen: '' };
globalThis.__draw = true;
r = await owner({ act: 'fix', id: 5, ask: 'Короче' });
ok(items[0].script.album.length === 2 && items[0].script.album[1].shot === sid, '«Короче» не трогает его картинки');
ok(tool.input_schema.properties.screen.enum.includes(sid) && /Screens: .*Результат сканера/.test(tool.input_schema.properties.screen.description), 'модель видит библиотеку');

// 6. a new post about the app: Сафир puts the real screen himself (no AI drawing)
items.push({ id: 6, kind: 'tg', status: 'todo', plats: ['tg'], topic: 'Закят за минуту', idea: '', src: 'svc', link: '/zakat', script: {}, media: {}, pub: {} });
answer = { sura: 0, ayah: 0, title: 'Закят', quote: '', paras: ['Посчитай'], cta: 'Посчитать закят', img_prompt: 'coins', screen: 'zakat', need_screen: '' };
r = await owner({ act: 'preview', id: 6 });
const d6 = items.find((x) => x.id === 6);
ok(d6.script.album?.[0]?.auto && d6.script.album[0].shot === 'zakat' && d6.media.img.includes('/pics/6-tg-zakat'), 'пост о сервисе = настоящий экран в рамке, без ИИ');
// a post about a part with no screen: he asks for one
d6.status = 'todo'; d6.script = {}; d6.media = {};
answer = { sura: 0, ayah: 0, title: 'Круг', quote: '', paras: ['Мама'], cta: 'Открыть Круг', img_prompt: 'tea', screen: 'none', need_screen: 'Семейный круг с галочками' };
await owner({ act: 'preview', id: 6 });
ok(d6.script.need === 'Семейный круг с галочками', 'нет экрана — Сафир просит его');

// 7. a carousel: a slide about the app is a real screen, his own slides stay at their places on a rewrite
items.push({ id: 7, kind: 'tg', status: 'script', plats: ['ig'], topic: 'Сканер', idea: '', src: 'svc', link: '/halal', script: { fmt: 'ig', caption: 'c', slides: [{ d: 'a', prompt: 'p1', img: 'https://blob.test/s1.jpg' }, { d: 'мой', prompt: '', img: 'https://blob.test/own.jpg', own: true, u: 'https://blob.test/o.jpg', how: 'phone' }] }, media: {}, pub: {} });
answer = { caption: 'Новый', tags: ['ислам'], slides: [{ d: 'a', prompt: 'p1', screen: 'none' }, { d: 'скан', prompt: 'x', screen: 'halal' }], need_screen: '' };
await owner({ act: 'fix', id: 7, ask: 'Короче подпись' });
const sl = items.find((x) => x.id === 7).script.slides;
ok(sl.length === 3 && sl[1].own && sl[1].img === 'https://blob.test/own.jpg', 'своя картинка осталась на месте');
ok(sl[0].img === 'https://blob.test/s1.jpg' && sl[2].screen === 'halal' && sl[2].img.includes('/pics/7-s2-halal'), 'ИИ-слайд тот же, слайд о сервисе = настоящий экран');
r = await owner({ act: 'album', id: 7, pics: [] });
ok(r.error === 'empty', 'карусель без картинок нельзя');

// 8. keepOwn: his pictures stay, AI ones take the new pictures
const k = P.keepOwn([{ u: 'a', img: 'a', ai: true }, { u: 'm', img: 'm', how: 'phone' }], ['new']);
ok(k[0].img === 'new' && k[1].img === 'm', 'keepOwn');

// 9. the robot: changed screens come into the library, a deleted one never comes back, his name stays
robotIx = { at: '2026-12-15T06:00:00Z', shots: [
  { id: 'prayer', svc: 'prayer', n: 'Время намаза', w: 'время', path: '/prayer', file: 'shots/prayer.png', hash: 'a1' },
  { id: 'zakat', svc: 'zakat', n: 'Закят', w: 'расчёт', path: '/zakat', file: 'shots/zakat.png', hash: 'b1' },
  { id: '../x', svc: 'zakat', n: 'Плохой', file: '../../x.png', hash: 'c' },
] };
r = await owner({ act: 'robot' });
const rs = () => (st.shots || []).filter((x) => x.src === 'robot');
ok(r.done === 2 && r.left === 0 && rs().length === 2 && rs()[0].id === 'r-prayer' && rs()[0].u.startsWith('https://blob.test/safir/shots/robot-prayer'), 'робот: 2 экрана в библиотеке, чужой путь не взят');
r = await owner({ act: 'robot' });
ok(r.done === 0, 'робот: без изменений ничего не грузит');
await owner({ act: 'shots', op: 'edit', id: 'r-zakat', n: 'Мой закят', svc: 'zakat' });
await owner({ act: 'shots', op: 'del', id: 'r-prayer' });
robotIx.shots[0].hash = 'a2'; robotIx.shots[1].hash = 'b2';
r = await owner({ act: 'robot' });
ok(r.done === 1 && !rs().some((x) => x.id === 'r-prayer') && (st.shots_hide || []).includes('r-prayer'), 'удалённый экран робот не возвращает');
ok(rs().find((x) => x.id === 'r-zakat').n === 'Мой закят' && rs().find((x) => x.id === 'r-zakat').hash === 'b2', 'новый снимок, но его название осталось');
ok(SC.screenOf('r-zakat')?.svc === 'zakat', 'экран робота виден моделям');
console.log(`unit-safir-pics: ${n}/${n} ok`);
