// Threads in Сафир (26.12.2026): the text rules (src/safirThreads.js), the publishing step by step, the login and the
// renewal of the token (api/_safir.js), with the network and the base faked.
// Run: npm i --no-save @vercel/blob ai, then node tests/unit-safir-threads.mjs
import assert from 'node:assert/strict';
import { TH_MAX, thCut, thLen, thTag, thText } from '../src/safirThreads.js';
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log('✓', m); };

// ----- the text -----
ok(thLen('Привет') === 6 && thLen('👉') === 4 && thLen('a🌙b') === 6, 'an emoji counts as its bytes, a letter as one');
const LINK = 'https://living-muslim.app/quran?src=s7&n=th';
const long = `Первая мысль, которая цепляет.\n\n${'Длинное предложение о пользе Корана каждый день. '.repeat(14).trim()}\n\n👉 ${LINK}`;
const cut = thCut(long);
ok(thLen(cut) <= TH_MAX && cut.startsWith('Первая мысль') && cut.endsWith(`👉 ${LINK}`), 'a long text is cut to 500, the link stays last');
ok(/\.\n\n👉/.test(cut), 'it is cut at the end of a sentence');
const mid = thCut(`Крючок.\n\n${'Слова и слова. '.repeat(40)} Открой ${LINK} сейчас.`);
ok(thLen(mid) <= TH_MAX && mid.split('living-muslim.app').length === 2, 'a link inside a long paragraph stays once');
ok(thCut('Коротко') === 'Коротко' && thCut('слово'.repeat(200)).length <= TH_MAX, 'a short text stays, one endless word does not break it');
ok(thTag('#Ислам. & вера') === 'Ислам вера' && thTag('x'.repeat(80)).length === 50, 'the topic without # . &');
const post = { id: 7, kind: 'tg', link: '/quran', plats: ['th'], at: new Date(Date.now() - 60e3).toISOString(), status: 'sched', script: { text: 'Заголовок\n\nТекст поста.', tags: ['коран'] }, media: {}, pub: {} };
ok(thText(post, LINK).text.endsWith(`👉 ${LINK}`) && thText(post, LINK).tag === 'коран', 'without an own text: the channel post, the link, the first tag as the topic');
ok(thText({ ...post, script: { ...post.script, net: { th: { text: 'Своё', tag: 'Намаз' } } } }, LINK).text.startsWith('Своё'), 'his own text wins');
ok(!/Ссылка в профиле/.test(thText({ kind: 'reel', script: { title: 'Т', caption: 'К\n\n👉 Ссылка в профиле' } }, LINK).text), 'a reel: no «link in the profile»');

// ----- the network and the base -----
let calls = []; let api = () => ({}); let saved = []; let base = {};
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url));
  if (u.hostname.endsWith('supabase.co')) {
    const b = JSON.parse(o.body || '{}');
    if (u.pathname.endsWith('lm_safir_data')) return Response.json(base);
    if (u.pathname.endsWith('lm_safir_srv')) { saved.push(b); return Response.json({ ids: [] }); }
    return Response.json(null);
  }
  const p = Object.fromEntries(o.method === 'POST' ? new URLSearchParams(String(o.body)) : u.searchParams);
  calls.push({ m: o.method || 'GET', path: u.host + u.pathname, p });
  const r = api(u.pathname, p, o.method || 'GET');
  if (r instanceof Error) throw r;
  return r.error ? Response.json(r, { status: 400 }) : Response.json(r);
};
const S = await import('../api/_safir.js');
const tok = { th: { token: 'T', user: '99', name: 'livingmuslimapp', exp: new Date(Date.now() + 40 * 864e5).toISOString() } };

api = () => ({ id: '100' });
let r = await S.pubTh(tok, post);
ok(r.wait && r.container === '100' && calls[0].path === 'graph.threads.com/v1.0/99/threads' && calls[0].p.media_type === 'TEXT' && calls[0].p.topic_tag === 'коран', 'a text post: the container');
api = () => ({ status: 'IN_PROGRESS' });
r = await S.pubTh(tok, { ...post, pub: { th: { container: '100' } } });
ok(r.wait && r.container === '100', 'not ready yet: it waits');
api = (p) => (p.endsWith('/100') ? { status: 'FINISHED' } : p.endsWith('threads_publish') ? { id: '18000000000000001' } : { permalink: 'https://www.threads.com/@livingmuslimapp/post/A' });
r = await S.pubTh(tok, { ...post, pub: { th: { container: '100' } } });
ok(r.done && r.id === '18000000000000001' && r.url.endsWith('/post/A'), 'ready: published, with its link');
api = (p) => (p.endsWith('/100') ? { status: 'PUBLISHED' } : { data: [{ id: '5', permalink: 'https://t/5' }] });
calls = [];
r = await S.pubTh(tok, { ...post, pub: { th: { container: '100' } } });
ok(r.done && r.id === '5' && !calls.some((c) => c.path.endsWith('threads_publish')), 'already out (the answer was lost): not published twice');
const e1 = await S.pubTh(tok, { ...post, pub: { th: { container: '100' } } }).catch((e) => e);
ok(!(e1 instanceof Error), 'and no error');
api = (p) => (p.endsWith('/100') ? { status: 'FINISHED' } : new Error('timeout'));
const e2 = await S.pubTh(tok, { ...post, pub: { th: { container: '100' } } }).catch((e) => e);
ok(e2.keep === true && /^threads:|timeout/.test(e2.message), 'a lost answer of «publish» keeps the container');
calls = [];
api = () => ({ id: '200' });
r = await S.pubTh(tok, { ...post, kind: 'reel', media: { video: 'https://b/v.mp4' }, script: { title: 'Т', caption: 'К' } });
ok(calls[0].p.media_type === 'VIDEO' && calls[0].p.video_url === 'https://b/v.mp4' && calls[0].p.is_made_with_ai === 'true', 'a reel: the video, marked as made with AI');
calls = [];
api = (p, q) => (q.fields ? { status: 'FINISHED' } : { id: '300' });
r = await S.pubTh(tok, { ...post, pub: { th: { kids: ['1', '2'] } } });
ok(r.container === '300' && calls.at(-1).p.media_type === 'CAROUSEL' && calls.at(-1).p.children === '1,2', 'a carousel: the pictures first, then the post of them');

// ----- the minute cron: an error starts over, statistics are not touched -----
const cron = async (pub, answer) => { base = { cfg: { hired: true, off: true }, tok, st: {}, items: [{ ...post, pub }] }; saved = []; api = answer; await S.safirCron('s', null, ''); return saved.find((x) => x.p_upd)?.p_upd[0].patch; };
let p = await cron({ th: { container: '100' } }, (x) => (x.endsWith('/100') ? { status: 'ERROR', error_message: 'bad' } : {}));
ok(p.status === 'sched' && JSON.stringify(p.pub.th) === '{}' && p.pub.err.th.n === 1, 'a broken container is forgotten, the next minute makes a new one');
p = await cron({ th: { container: '100' } }, (x) => (x.endsWith('/100') ? { status: 'FINISHED' } : { id: '7', permalink: 'https://t/7' }));
ok(p.status === 'out' && p.pub.th.id === '7' && p.pub.th.url === 'https://t/7', 'the post is out');

// ----- the login, the renewal, the plan -----
const SEC = '0123456789abcdef'.repeat(2);
base = { cfg: { apps: { th: { id: '258', secret: SEC } } }, tok: {} }; saved = [];
const a = await S.safirAuth('s', 'th');
const u = new URL(a.url);
ok(u.host === 'threads.com' && u.searchParams.get('client_id') === '258' && u.searchParams.get('redirect_uri') === 'https://living-muslim.app/safir/th' && !a.url.includes(SEC), 'the login page, without the secret');
base.oauth_state = u.searchParams.get('state'); base.oauth_at = new Date().toISOString(); saved = []; calls = [];
api = (x) => (x.endsWith('/oauth/access_token') ? { access_token: 'short', user_id: 1 } : x.endsWith('/me') ? { id: '17841400000000001', username: 'livingmuslimapp' } : { access_token: 'long', expires_in: 5184000 });
let back = await S.safirCallback('s', 'th', { code: 'abc#_', state: base.oauth_state });
ok(back.endsWith('safir=th-ok') && saved[0].p_tok.th.token === 'long' && saved[0].p_tok.th.user === '17841400000000001' && calls[0].p.code === 'abc', 'the way back: the long token and the exact id are kept');
back = await S.safirCallback('s', 'th', { code: 'abc', state: 'th.other' });
ok(back.endsWith('th-state'), 'a foreign state is refused');
const said = []; const cerr = console.error; console.error = (...z) => said.push(z.join(' '));
api = (x, q) => ({ error: { message: `Invalid client_secret: ${q.client_secret}` } });
back = await S.safirCallback('s', 'th', { code: 'abc#_', state: base.oauth_state });
console.error = cerr;
ok(back.endsWith('th-token') && said.length === 1 && /Invalid client_secret/.test(said[0]) && !said[0].includes(SEC), 'a refused secret does not reach the log');
ok(!/EAAB|zzzz/.test(S.hushKeys('Bad token EAABzzzzzzzzzz here')) && S.hushKeys('Invalid client_secret: qwertyuiop') === 'Invalid client_secret: ***', 'keys in any error text are hidden');
const good = base.cfg.apps.th.secret; base.cfg.apps.th.secret = `EAAB${'z'.repeat(120)}`;
ok((await S.safirAuth('s', 'th')).error === 'thsecret', 'the Meta key in the Threads field is refused at once');
base.cfg.apps.th.secret = good;
saved = []; api = () => ({ access_token: 'new', expires_in: 5184000 });
ok((await S.thRefresh('s', tok)) === '' && (await S.thRefresh('s', { th: { ...tok.th, exp: new Date(Date.now() + 5 * 864e5).toISOString() } })) === 'th renewed' && saved[0].p_tok.th.token === 'new' && saved[0].p_tok.th.user === '99', 'the token is renewed in its last 10 days');
ok(S.autoNets({ fb: { token: 'x' }, th: { token: 'y' } }, {}).join() === 'fb,th' && S.autoNets({ th: { token: 'y' } }, { th_auto: false }).length === 0 && S.autoNets({}, {}).length === 0, 'new posts go to Threads only when it is connected and not switched off');
console.log(`unit-safir-threads: ${n}/${n} ok`);
process.exit(0);
