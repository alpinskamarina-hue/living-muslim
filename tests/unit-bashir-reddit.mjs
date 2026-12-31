// Башир · «Reddit» (30.12.2026): the 21 days without links, what counts as a mention of us, «Это мы», the daily look
// (api/_bashir_reddit.js) with a faked network and model. Run: node tests/unit-bashir-reddit.mjs
import assert from 'node:assert/strict';
import { aboutUs, ownMark, ownPage, rdPhase } from '../src/redditPlan.js';

const D = Date.parse('2027-01-05T10:00:00Z'), DAY = 86400000, cfg0 = { rd: { start: '2027-01-05', n: 1 } };
assert.deepEqual(rdPhase({}), { on: true, day: 0, end: null });
assert.deepEqual(rdPhase(cfg0, D), { on: true, day: 1, end: '2027-01-26' });
assert.equal(rdPhase(cfg0, D + 20 * DAY).on, true);
assert.equal(rdPhase(cfg0, D + 21 * DAY).on, false);
assert.equal(aboutUs('try living-muslim.app'), 'yes');
assert.equal(aboutUs('Has anyone used the Living Muslim app?'), 'maybe');
assert.equal(aboutUs('a day in the life of a living Muslim'), 'no');
assert.equal(aboutUs('Slow Living Muslim mom routine, my happy place'), 'no');
assert.equal(ownPage('https://living-muslim.app/en'), true);
assert.equal(ownPage('https://phindex.si/en/products/living-muslim.app'), false);
assert.equal(ownPage('https://www.youtube.com/@livingmuslimapp'), true);
assert.equal(ownMark('https://www.threads.com/@some.one/post/Dh/x'), 'threads.com/@some.one/');
assert.equal(ownPage('https://www.threads.com/@some.one/post/other', ['threads.com/@some.one/']), true);
assert.equal(ownPage('https://www.threads.com/@some.one2/post/other', ['threads.com/@some.one/']), false);

process.env.TREG_TOKEN = 't';
let db, saved, pushes, down = false;
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (u, o = {}) => {
  u = String(u);
  if (u.includes('/rpc/lm_bashir_data')) return json(db);
  if (u.includes('/rpc/lm_bashir_state')) return json({ ...db, items: [{ id: 7, status: 'draft', title: 'Q', body: 'b', reply: 'Hi', plat: 'reddit', place: 'r/x', code: 'c', lang: 'en' }] });
  if (u.includes('/rpc/lm_bashir_save')) { const b = JSON.parse(o.body); saved.push(b); db.st = { ...db.st, ...b.p_st }; return json(b.p_items.length); }
  if (u.includes('/rpc/')) { if (/push|notify|kh_/.test(u)) pushes.push(u); return json(null); }
  if (u.includes('treg.to/call/')) {
    if (down) return json({ e: 1 }, 500);
    if (u.includes('reddit')) return json({ posts: [{ permalink: '/r/MuslimLounge/comments/1/x/', subreddit: 'MuslimLounge', author: 'a', title: 'Living Muslim app keeps logging me out', selftext: '', created_utc: Date.now() / 1000 - 3600 }] });
    if (u.includes('youtube')) return json({ output: { videos: [{ video_id: 'z', title: 'Slow living Muslim mom', channel: 'c' }] } });
    if (u.includes('web')) return json({ output: { results: [{ url: 'https://living-muslim.app/en', title: 'Living Muslim', snippet: 'app' }, { url: 'https://phindex.si/p/living-muslim.app', title: 'trends', snippet: 'living-muslim.app' }, { url: 'https://site.example/a', title: 'Living Muslim', snippet: 'another app' }] } });
    return json({ output: { posts: [] } });
  }
  return json({});
};
const asked = [];
const client = { messages: { create: async (p) => {
  asked.push(p);
  const t = p.tools[0].name, txt = JSON.stringify(p.messages);
  const input = t === 'save_about' ? { list: [...txt.matchAll(/(\d+)\. \[[^\]]*\] (https?:[^\\]+)/g)].map(([, id, url]) => ({ id: +id, kind: url.includes('reddit') ? 'complaint' : url.includes('phindex') ? 'link' : 'not_us', ru: 'по-русски', reply: 'I am the founder', ru_reply: 'Я основатель' })) }
    : t === 'save_story' ? { title: 'T', body: 'B [gap]', ru: 'Р' } : { post: 'П', reply: 'О' };
  return { content: [{ type: 'tool_use', name: t, input }], usage: { input_tokens: 1, output_tokens: 1 } };
} } };
const reset = (cfg = {}, st = {}) => { db = { cfg: { hired: true, ...cfg }, st, seen: [], waiting: {}, examples: [] }; saved = []; pushes = []; };
const { aboutRun, bashirRu, bashirStory } = await import('../api/_bashir_reddit.js');

reset();
assert.equal(await aboutRun('s', client), 'about: new 2');
assert.deepEqual(db.st.about.map((x) => [x.plat, x.kind]), [['reddit', 'complaint'], ['web', 'link']]);
assert.equal(db.st.about[1].reply, '', 'nothing to answer on a page that only links to us');
assert.ok(!db.st.about.some((x) => x.url.includes('//living-muslim.app')), 'our own site is not a mention');
assert.equal(db.st.about_no.length, 1, 'another app is remembered and not asked again');
assert.equal(await aboutRun('s', client), 'about later', 'once a day');
assert.equal(await aboutRun('s', client, { force: true }), 'about later', '5 minutes between presses');
db.st.about_at = new Date(Date.now() - 21 * 3600000).toISOString();
const n = asked.length;
assert.equal(await aboutRun('s', client), 'about: nothing new');
assert.equal(asked.length, n, 'nothing new: the model is not asked');
assert.equal(db.st.about.length, 2, 'the old ones stay');
reset(); down = true;
assert.match(await aboutRun('s', client), /no search answered/);
assert.ok(!db.st.about_at && db.st.about_err, 'a failed look is not counted as done');
down = false;
reset({ off: true }); assert.equal(await aboutRun('s', client), 'paused');
reset(); assert.deepEqual(await bashirStory('t', client, 's', ''), { error: 'early' }, 'no story in the 21 days');
reset({ rd: { start: '2026-01-01', n: 9 } }); assert.equal((await bashirStory('t', client, 's', '')).story.title, 'T');
reset(); assert.equal((await bashirRu('t', client, 's', 7)).ru.reply, 'О'); assert.equal(db.st.ru[7].post, 'П');
console.log('unit-bashir-reddit: ok');

// ---------- «Пост недели» (api/_bashir_post.js) ----------
import { aiBanned, noAi, postUrl } from '../src/redditPlan.js';
assert.equal(aiBanned('Limit of 1 post per 2 days. No AI-generated text. Do not reveal your age.'), true);
assert.equal(aiBanned('No ChatGPT.'), true);
assert.equal(aiBanned('Said a fair word. Maintain respect. No promotion.'), false);
assert.equal(noAi('r/islam'), true); assert.equal(noAi('r/converts', {}), true); assert.equal(noAi('r/MuslimLounge', {}), false);
assert.equal(noAi('https://www.reddit.com/r/Some/comments/abcd/x', { some: { ai: true } }), true); assert.equal(noAi('@x'), false);
assert.equal(postUrl('https://old.reddit.com/r/reverts/comments/1abcd/title/?utm=1'), 'https://www.reddit.com/r/reverts/comments/1abcd/');
assert.equal(postUrl('https://www.reddit.com/r/reverts/'), ''); assert.equal(postUrl('https://evil.example/r/a/comments/1abcd/'), '');
const P = await import('../api/_bashir_post.js');
let rules = { MuslimLounge: 'Be respectful', MuslimCorner: 'No AI generated posts', reverts: 'Be kind' }, tree, postOut;
const was = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  u = String(u);
  if (u.includes('subreddit-details')) { const n = Object.keys(rules).find((x) => u.includes(x)); return n ? json({ display_name: n, rules: rules[n] }) : json({ e: 1 }, 500); }
  if (u.includes('post-comments')) return json(tree);
  return was(u, o);
};
const c2 = { messages: { create: async (p) => { asked.push(p); const t = p.tools[0].name;
  return { content: [{ type: 'tool_use', name: t, input: t === 'save_post' ? postOut : { list: [{ id: 1, answer: true, ru: 'как?', reply: 'Start small', ru_reply: 'Начни с малого' }, { id: 2, answer: false, ru: 'спасибо', reply: '', ru_reply: '' }] } }], usage: { input_tokens: 1, output_tokens: 1 } }; } } };
postOut = { sub: 'r/MuslimLounge', title: 'What helped you with Fajr?', body: 'Tell us.', ru_title: 'Что помогло?', ru: 'Расскажите.', topic: 'Фаджр', check: 'Без рекламы' };
reset();
const mon = new Date('2027-01-04T09:04:00Z'), sun = new Date('2027-01-03T09:04:00Z');
assert.equal(await P.postCron('s', c2, mon), 'posts: none', 'not on a Monday');
assert.match(await P.postCron('s', c2, sun), /post ready/);
assert.equal(db.st.post.sub, 'MuslimLounge');
assert.ok(!asked.at(-1).messages[0].content.includes('sub="MuslimCorner"'), 'a subreddit that forbids AI text is not offered');
assert.equal(db.st.subs.muslimcorner.ai, true);
assert.equal((await P.postCron('s', c2, new Date())), 'posts: none', 'one a week');
postOut = { ...postOut, sub: 'MuslimCorner' }; assert.equal((await P.postWrite('s', c2)).error, 'model', 'the model may not choose a closed one');
postOut = { ...postOut, sub: 'reverts', body: 'Try living-muslim.app' }; assert.equal((await P.postWrite('s', c2)).error, 'model', 'no word about the app');
rules = {}; assert.equal((await P.postWrite('s', c2)).error, 'rules', 'rules not read: no post');
const pid = db.st.post.id;
assert.equal((await P.postAct('s', c2, { v: 'done', id: pid, url: 'https://x.com/1' })).error, 'url');
assert.ok((await P.postAct('s', c2, { v: 'done', id: pid, url: 'https://www.reddit.com/r/MuslimLounge/comments/1abcd/x/' })).ok);
assert.equal(db.st.post, null); assert.equal(db.st.posts[0].url, 'https://www.reddit.com/r/MuslimLounge/comments/1abcd/');
const cm = (id, author, body, items = []) => ({ id, author, body, is_submitter: author === 'me', created_utc: 1798600000, url: `https://www.reddit.com/r/MuslimLounge/comments/1abcd/comment/${id}/`, replies: { items } });
tree = { post: { author: 'me', ups: 5, num_comments: 6 }, comments: [cm('a', 'u1', 'How?'), cm('b', 'u2', 'Thanks'), cm('c', 'u3', 'Q', [cm('d', 'me', 'A', [])]), cm('e', 'AutoModerator', 'rules'), cm('f', 'u4', 'T', [cm('g', 'u5', 'to u4, not to him')])] };
assert.deepEqual(P.waitingComments(tree).map((x) => x.id), ['a', 'b', 'f']);
assert.equal((await P.postAct('s', c2, { v: 'look' })).r, 'posts: new 1');
assert.deepEqual(db.st.posts[0].replies.map((x) => [x.k, x.s]), [['a', ''], ['b', 'skip']]);
assert.equal(db.st.posts[0].ups, 5);
db.st.posts[0].seen = new Date(Date.now() - 21 * 3600000).toISOString();
tree = { ...tree, comments: [cm('a', 'u1', 'How?', [cm('h', 'me', 'so')]), cm('b', 'u2', 'Thanks')] };
await P.postCron('s', c2, mon);
assert.equal(db.st.posts[0].replies.find((x) => x.k === 'a').s, 'done', 'answered on Reddit: leaves the list');
console.log('unit-bashir-post: ok');
