// «Пишу сам» (26.12.2026): the rules, the cleaning of a post, publishing to all networks and stories against a fake
// internet, the lock of a big video, the numbers. Run: node tests/unit-safir-own.mjs
import sharp from 'sharp';
process.env.TG_BOT_TOKEN = 'T'; delete process.env.BLOB_READ_WRITE_TOKEN;
const { ownClean, ownAct, tgPage, tgNumbers, storyPic, ownPhoto, locked, isOwnFile, ownTidy, fitVideo } = await import('../api/_safir_own.js');
const { publishDue, statsTick } = await import('../api/_safir.js');
const O = await import('../src/safirOwn.js');
let n = 0; let bad = 0; const ok = (c, m) => { n++; if (!c) bad++; console.log(c ? '✓' : '✗', m); };
const B = 'https://x.public.blob.vercel-storage.com';
const V = `${B}/safir/own/a.mp4`; const P1 = `${B}/safir/pics/own-1.jpg`; const P2 = `${B}/safir/pics/own-2.jpg`;
const media = { video: V, cover: `${B}/safir/own/c.jpg`, len: 42, w: 1080, h: 1920, size: 30e6 };
const NOW = Date.parse('2026-12-26T12:00:00Z');
const base = { kind: 'tg', plats: ['tg', 'fb', 'th', 'yt'], text: 'Привет, друзья.\nКак дела?', at: '2026-12-27T07:30:00Z', go: true };
const x0 = { author: 'Карина', now: NOW, mondayOf: () => '2026-12-21' };

// ----- the cleaning -----
let r = ownClean(base, x0);
ok(r.d?.plats.join() === 'tg,fb,th' && r.d.script.own === 'Карина' && r.d.topic === 'Привет, друзья.' && r.d.link === '', 'a post without a video never goes to YouTube; the author comes from the server');
ok(ownClean({ ...base, plats: ['ig'] }, x0).error === 'fit', 'Instagram without a photo is not scheduled');
ok(!ownClean({ ...base, plats: ['ig'], go: false }, x0).error, 'but it can be kept as a draft');
ok(ownClean({ ...base, at: '2026-12-26T10:00:00Z' }, x0).error === 'time', 'the past is refused');
ok(ownClean({ ...base, at: '2027-05-01T10:00:00Z' }, x0).error === 'time', 'too far is refused');
ok(ownClean({ ...base, pics: ['https://evil.test/a.jpg', P1] }, x0).d.script.album.length === 1, 'only our own files');
ok(ownClean({ ...base, link: '/admin' }, x0).d.script.link === '', 'only our own links');
ok(ownClean({ ...base, text: 'я'.repeat(501), plats: ['th'] }, x0).error === 'fit', 'too long for Threads is not cut in silence');
ok(ownClean({ kind: 'reel', plats: ['ig'], media: { video: 'https://evil.test/v.mp4' }, at: base.at }, x0).error === 'novideo', 'a video of somebody else is refused');
r = ownClean({ kind: 'reel', plats: ['yt'], only: true, story: ['ig', 'fb'], media, at: base.at, go: true }, x0);
ok(r.d?.plats.join() === 'ig,fb' && O.outKeys(r.d).join() === 'igs,fbs', 'only a story: two stories and nothing else');
ok(ownClean({ kind: 'reel', plats: ['ig'], story: ['ig'], media: { ...media, len: 75 }, at: base.at, go: true }, x0).error === 'fit', 'a story longer than 60 seconds is not scheduled');
ok(isOwnFile(V) && isOwnFile(P1) && !isOwnFile(`${B}/safir/pics/shot.jpg`) && !isOwnFile(`${B}/course/own/x.mp4`), 'own files are told from the others');
// ----- the rules -----
ok(O.withNet('a ?src=s12 b', 'tg') === 'a ?src=s12&n=tg b' && O.withNet('?src=s12&n=tg', 'fb') === '?src=s12&n=tg' && O.withNet('?src=s12', 'tg', true) === '?src=s12&amp;n=tg', 'the mark of the network, once');
ok(O.videoNo({ ...media, len: 100 }, 'fb') && !O.videoNo({ ...media, len: 100 }, 'yt') && O.videoNo({ ...media, w: 1920, h: 1080 }, 'yt') && !O.videoNo({}, 'igs'), 'the limits of the video');

// ----- acts: nobody changes a post of Сафир or a post that is going out -----
const store = [{ id: 1, status: 'script', script: {}, kind: 'tg' }, { id: 2, status: 'sched', kind: 'tg', script: { own: 'Карина' }, pub: { lock: new Date().toISOString() } }, { id: 3, status: 'out', kind: 'tg', script: { own: 'Карина' } }];
const calls = []; const ctx = { author: 'Ильгиз', mondayOf: () => '2026-12-21', items: async () => store, row: async () => null, edit: async () => {}, srv: async (a) => { calls.push(a); return { ids: [77] }; } };
const soon = new Date(Date.now() + 864e5).toISOString();
for (const [id, t] of [[1, 'of Сафир'], [2, 'that is going out'], [3, 'that is out'], [9, 'that is not there']]) ok((await ownAct({ act: 'own_save', id, ...base, at: soon }, ctx)).error === 'state', `a post ${t} is not changed`);
r = await ownAct({ act: 'own_save', ...base, at: soon }, ctx);
ok(r.id === 77 && r.status === 'sched' && calls.at(-1).upd[0].patch.status === 'sched', 'a new one is kept and scheduled');

// ----- publishing against a fake internet -----
const sent = []; let igPoll = 0; let failFbStory = false; let rows = {};
const jpg = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#276' } }).jpeg().toBuffer();
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const PAGE = '<div data-post="living_muslim/34" x><span class="tgme_reaction"><i class="emoji"><b>❤</b></i>2</span><span class="tgme_reaction tgme_reaction_paid"><i></i>1.2K</span><span class="tgme_widget_message_views">3.4K</span></div><div data-post="living_muslim/35"><span class="tgme_widget_message_views">6</span></div>';
globalThis.fetch = async (u, o = {}) => {
  const url = String(u); const body = o.body instanceof FormData ? Object.fromEntries(o.body) : o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : typeof o.body === 'string' ? JSON.parse(o.body) : {};
  if (url.includes('/rpc/')) { if (/lm_safir_srv/.test(url)) for (const { id, patch } of body.p_upd || []) { const d = rows[id] ||= { pub: {} }; Object.assign(d, { ...patch, pub: { ...d.pub, ...(patch.pub || {}) }, media: { ...d.media, ...(patch.media || {}) } }); } if (body.p_st) rows.st = body.p_st; return J({ ok: true }); }
  if (url.startsWith(B)) return new Response(/\.jpg/.test(url) ? jpg : Buffer.alloc(5000, 1));
  if (url.includes('t.me/s/')) return new Response(PAGE);
  sent.push({ url: url.split('?')[0], q: Object.fromEntries(new URL(url).searchParams), body, h: o.headers || {}, m: o.method || 'GET' });
  if (url.includes('api.telegram.org')) return J({ ok: true, result: /getChatMemberCount/.test(url) ? 8 : /sendMediaGroup/.test(url) ? [{ message_id: 34 }] : { message_id: 34 } });
  if (url.includes('rupload')) return J({ success: true });
  if (/video_reels|video_stories/.test(url)) return failFbStory && /stories/.test(url) ? J({ error: { message: 'no business_management' } }, 403) : J(body.upload_phase === 'start' ? { video_id: 'v1', upload_url: 'https://rupload.facebook.com/x' } : { success: true, post_id: 'fbst' });
  if (/photo_stories/.test(url)) return J({ success: true, post_id: 'fbps' });
  if (/insights/.test(url)) return /graph\.threads/.test(url) ? J({ data: /followers/.test(url) ? [{ name: 'followers_count', total_value: { value: 5 } }] : [{ name: 'views', values: [{ value: 50 }] }] }) : J({ error: { message: '(#10) Application does not have permission' } }, 403);
  if (/fields=/.test(url)) return J({ status_code: igPoll > 0 ? 'FINISHED' : 'IN_PROGRESS', status: igPoll > 0 ? 'FINISHED' : 'IN_PROGRESS', permalink: 'https://p.test/1', like_count: 3, comments_count: 1, followers_count: 20, reactions: { summary: { total_count: 4 } } });
  return J({ id: `id${sent.length}` });
};
const tok = { ig: { token: 't', user: '9', fb: true }, fb: { token: 't', page: '1' }, th: { token: 't', user: '9' } };
const cfg = { tg_chat: '@living_muslim' };
const mk = (d, id) => ({ id, status: 'sched', pub: {}, ...d, at: new Date(Date.now() - 1000).toISOString() });
const go = async (d) => { rows[d.id] = { ...d }; const s = await publishDue('s', { cfg, tok, items: [d] }); return { s, row: rows[d.id] }; };

let d = mk(ownClean({ kind: 'reel', plats: ['tg', 'ig', 'fb', 'th'], story: ['ig', 'fb'], link: '/quran', text: 'Мой <первый> рилс', media, at: base.at, go: true }, x0).d, 10);
let g = await go(d);
ok(g.row.status === 'sched' && g.row.pub.tg.id === 34 && g.row.pub.fb.id === 'v1' && g.row.pub.fbs.id === 'fbst' && g.row.pub.ig.container && g.row.pub.igs.container && g.row.pub.th.container && g.row.pub.lock === null, 'a reel: Telegram and Facebook are out, Instagram and Threads prepare it');
const tgv = sent.find((s) => /sendVideo/.test(s.url)).body;
ok(tgv.caption === 'Мой &lt;первый&gt; рилс\n\n👉 <a href="https://living-muslim.app/quran?src=s10&amp;n=tg">Открыть в приложении</a>'.replace('Открыть в приложении', tgv.caption.match(/>([^<]+)<\/a>/)?.[1]) && tgv.width === '1080' && tgv.duration === '42', 'Telegram: his words, a safe HTML, the size of the video');
const igs = sent.filter((s) => s.body.media_type); 
ok(igs.some((s) => s.body.media_type === 'REELS' && s.body.cover_url === media.cover && /Ссылка в профиле/.test(s.body.caption)) && igs.some((s) => s.body.media_type === 'STORIES' && s.body.video_url === V), 'Instagram: the cover, the story with the same video');
ok(igs.some((s) => s.body.media_type === 'VIDEO' && !s.body.is_made_with_ai && /src=s10&n=th/.test(s.body.text)), 'Threads: not marked as made with AI');
const before = sent.filter((s) => /sendVideo|video_stories|video_reels/.test(s.url)).length;
igPoll = 1; g = await go({ ...g.row, id: 10 });
ok(g.row.status === 'out' && g.row.pub.igs.id && g.row.pub.ig.id && g.row.pub.th.id && sent.filter((s) => /sendVideo|video_stories|video_reels/.test(s.url)).length === before, 'the next minute: all is out, nothing went twice');
const c0 = sent.length; await go({ ...mk(d, 11), pub: { lock: new Date().toISOString() } });
ok(sent.length === c0, 'a locked post is not sent by the next run');
g = await go({ ...mk(d, 12), pub: { lock: new Date(Date.now() - 9 * 60e3).toISOString(), tries: 2 } });
ok(g.row.status === 'fail' && sent.length === c0, 'three runs that died: it stops and says so');
failFbStory = true; d = mk(ownClean({ kind: 'reel', plats: ['tg'], story: ['fb'], media, text: 'a', at: base.at, go: true }, x0).d, 13);
g = await go(d); g = await go({ ...g.row, id: 13 }); g = await go({ ...g.row, id: 13 });
ok(g.row.status === 'out' && g.row.pub.tg.id && /business_management/.test(g.row.err) && sent.filter((s) => /sendVideo/.test(s.url)).length === 2, 'a story that Facebook refuses does not repeat the post'); failFbStory = false;
sent.length = 0; g = await go(mk(ownClean({ ...base, plats: ['tg', 'fb'], text: 'Без ссылки' }, x0).d, 14));
ok(sent.find((s) => /sendMessage/.test(s.url)).body.text === 'Без ссылки' && !('link' in sent.find((s) => /\/feed/.test(s.url)).body), 'without a link nothing is added');
await go({ ...mk({ kind: 'tg', plats: ['tg'], topic: 'Т', link: '/quran', script: { text: 'Пост Сафира' }, media: {} }, 15) });
ok(/src=s15&amp;n=tg/.test(sent.at(-1).body.text), 'a post of Сафир: as before, with the mark of the network');
// ----- the numbers -----
ok(JSON.stringify(tgPage(PAGE)) === '{"34":{"views":3400,"likes":1202},"35":{"views":6,"likes":0}}', 'the page of the channel is read');
ok((await tgNumbers('-100123', [1])).constructor === Object && !Object.keys(await tgNumbers('-100123', [1])).length, 'a private channel gives nothing');
rows = {}; await statsTick('s', { cfg, tok, st: { an: { f: { '2026-12-01': { tg: 5 } } } }, items: [{ id: 20, status: 'out', kind: 'tg', plats: ['tg', 'ig', 'fb', 'th'], at: new Date(Date.now() - 864e5).toISOString(), script: {}, pub: { tg: { id: 34 }, ig: { id: '1' }, fb: { id: '1_2' }, th: { id: '3' } } }] });
ok(rows[20].pub.tg.stats.views === 3400 && rows[20].pub.ig.stats.likes === 3 && !('views' in rows[20].pub.ig.stats) && rows[20].pub.th.stats.views === 50 && rows[20].pub.tg.id === 34, 'the numbers of a post; without the right there are likes only');
const an = rows.st.an; const day = Object.keys(an.f).at(-1);
ok(an.f['2026-12-01'].tg === 5 && an.f[day].tg === 8 && an.f[day].ig === 20 && an.f[day].th === 5 && an.need.ig && an.need.fb, 'the followers of the day, and which rights are missing');
// ----- the networks he chose are the last word -----
const { missedOf } = await import('../api/_safir.js');
const reel = { kind: 'reel', status: 'out', media: { video: V }, at: new Date(Date.now() - 36e5).toISOString(), plats: ['tg'], pub: { tg: { id: 1 } }, script: {} }; const T2 = { ...tok, yt: { refresh: 'r' } };
ok(missedOf(reel, {}, T2).join() === 'yt' && !missedOf({ ...reel, script: { own: 'Карина' } }, {}, T2).length && !missedOf({ ...reel, script: { to: true } }, {}, T2).length, 'a reel is not added to YouTube when he did not choose it');
// ----- files -----
const m1 = await sharp(await storyPic(jpg)).metadata(); const m2 = await sharp(await ownPhoto(jpg)).metadata();
const tall = await sharp(await ownPhoto(await sharp(jpg).resize(600, 1300, { fit: 'fill' }).toBuffer())).metadata();
ok(m1.width === 1080 && m1.height === 1920 && m2.width === 1200 && m2.height === 900 && tall.width / tall.height === 0.8, 'a story 9:16; a photo keeps its shape, a too tall one becomes 4:5');
ok((await fitVideo(Buffer.alloc(10))).length === 10 && locked({ pub: { lock: new Date().toISOString() } }) && !locked({ pub: {} }), 'a small MP4 goes as it is');
const tidy = []; await ownTidy([{ ...d, id: 1, status: 'out', at: new Date(Date.now() - 5 * 864e5).toISOString(), pub: { tg: { id: 1 }, fbs: { id: 1 } } }, { ...d, id: 2, status: 'out', at: new Date().toISOString(), pub: { tg: { id: 1 }, fbs: { id: 1 } } }], (id) => tidy.push(id));
ok(tidy.join() === '1', 'old files are taken away only after 3 days');
console.log(`unit-safir-own: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
