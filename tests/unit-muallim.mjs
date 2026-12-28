// Муаллим (api/_muallim.js): the order of the work, the progress line, the course row, subtitles, cleaning a lesson.
// Run: node tests/unit-muallim.mjs
import { nextUnit, progOf, courseRow, sceneAss, cleanLesson, estCourse, ytId, cfgOf, tickKey } from '../api/_muallim.js';
let fails = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { fails++; console.log('  ✗', what); } else console.log('  ✓', what); };

const sc = (k) => Array.from({ length: k }, (_, i) => ({ say: `Сцена ${i + 1}`, cap: `Кадр ${i + 1}`, pic: 'p', ...(i === 1 ? { live: true } : {}) }));
const lesson = (k = 5) => ({ title: 'Урок', scenes: sc(k), text: ['a'], sum: ['b'], act: 'c', quiz: [] });
const base = { id: 7, n: 2, langs: ['ru'], kind: 'skill', course: {}, media: {} };

ok(nextUnit(base).u === 'src', 'first the sources');
ok(nextUnit({ ...base, media: { src: { t: '' } } }).u === 'plan', 'then the plan');
const planned = { ...base, media: { src: {} }, course: { ru: { title: 'Курс', cat: 'biz', lessons: [{ title: 'a' }, { title: 'b' }] } } };
ok(nextUnit(planned).u === 'lesson' && nextUnit(planned).i === 0, 'then lesson 1');
const written = { ...planned, course: { ru: { ...planned.course.ru, lessons: [lesson(), lesson(6)] } } };
let u = nextUnit(written);
ok(u.u === 'pics' && u.i === 0 && u.s.length === 5, 'pictures of lesson 1, all 5 scenes (no clip yet)');
const en = { ...written, langs: ['ru', 'en'] };
ok(nextUnit(en).u === 'plan_en', 'english: the plan is translated before pictures');
const img = {}; for (const [i, k] of [[0, 5], [1, 6]]) for (let s = 0; s < k; s++) img[`${i}-${s}`] = 'u';
const drawn = { ...written, media: { src: {}, img } };
ok(nextUnit(drawn).u === 'clip_start' && nextUnit(drawn).i === 0, 'then the live scene of lesson 1 is ordered');
const clip = { 0: { op: 'x', s: 1 }, 1: { op: 'y', s: 1 } };
u = nextUnit({ ...drawn, media: { ...drawn.media, clip } });
ok(u.u === 'voice' && u.lg === 'ru' && u.i === 0, 'then the voice of lesson 1');
const aud = {}; for (const [i, k] of [[0, 5], [1, 6]]) for (let s = 0; s < k; s++) aud[`ru:${i}-${s}`] = { url: 'a', d: 20 };
ok(nextUnit({ ...drawn, media: { ...drawn.media, clip, aud } }).u === 'clip_poll', 'waits for live scenes that are not ready');
const clipDone = { 0: { op: 'x', url: 'c0' }, 1: { op: 'y', err: 'timeout' } };
u = nextUnit({ ...drawn, media: { ...drawn.media, clip: clipDone, aud } });
ok(u.u === 'part' && u.i === 0 && u.p === 0, 'a failed clip does not block: assembly part 1 of lesson 1');
const part = { 'ru:0:0': 'x', 'ru:0:1': 'y' };
u = nextUnit({ ...drawn, media: { ...drawn.media, clip: clipDone, aud, part } });
ok(u.u === 'join' && u.i === 0, 'two parts of 5 scenes, then join');
const vid = { 'ru:0': { url: 'v0', d: 300 }, 'ru:1': { url: 'v1', d: 360 } };
const full = { ...drawn, media: { ...drawn.media, clip: clipDone, aud, part, vid } };
ok(nextUnit(full).u === 'save', 'without YouTube: save');
u = nextUnit({ ...full, yt_on: true });
ok(u.u === 'yt' && u.i === 0, 'with YouTube: upload each lesson first');
ok(nextUnit({ ...full, media: { ...full.media, saved: true } }) === null, 'saved = done');
ok(nextUnit({ ...full, redo: [{ l: 0, s: 1, note: 'x' }] }).u === 'redo', 'a redo goes first');

const p1 = progOf(base, nextUnit(base));
ok(p1.prog === 0 && p1.step === 'Читаю источники', 'progress at the start');
const p2 = progOf(full, nextUnit(full));
ok(p2.prog > 80 && p2.prog <= 99, `progress near the end (${p2.prog})`);
ok(progOf(full, null).step === 'Готово', 'step when done');

const row = courseRow({ ...full, course: { ru: { ...full.course.ru, sub: 'Про время', outcomes: ['x'], src: ['Книга'] } } }, 'ru');
ok(row.yt === 'lm-7-ru' && row.cat === 'biz' && row.plan.lm.price === 'eur1', 'skill course: €1, id lm-7-ru');
ok(row.plan.lm.lessons.length === 2 && row.plan.lm.lessons[0].video.mp4 === 'v0' && row.plan.lm.lessons[1].min === 6, 'lessons with video and minutes');
ok(row.plan.lm.min === 11, 'course minutes');
const frow = courseRow({ ...full, kind: 'faith', checked: false, course: { ru: { ...full.course.ru, cat: 'faith' } } }, 'ru');
ok(frow.plan.lm.price === 'free' && frow.plan.checked === false, 'faith course: free, not checked yet');

const ass = sceneAss('Главное правило', 'Курс', 12.5);
ok(/Dialogue: 0,0:00:00.60,0:00:12.20,C/.test(ass) && /Главное правило/.test(ass) && /PlayResX: 1280/.test(ass), 'subtitles of a scene');
ok(!/\{/.test(sceneAss('a {\\b1} b', 't', 3).split('[Events]')[1].replace(/\{\\fad[^}]*\}/g, '')), 'no override tags from the text');

const cl = cleanLesson({ scenes: [{ say: 'a', live: true }, { say: 'b', live: true }, { say: '' }, { say: 'c' }], quiz: [{ q: 'q', opts: ['1', '2'], a: 5 }, { q: 'bad', opts: ['1'] }] });
ok(cl.scenes.length === 3 && cl.scenes.filter((s) => s.live).length === 1, 'one live scene, empty scenes dropped');
ok(cl.quiz.length === 1 && cl.quiz[0].a === 1, 'quiz: bad items dropped, answer index kept in range');
ok(cleanLesson({ scenes: [{ say: 'a' }, { say: 'b' }] }).scenes[1].live === true, 'a lesson always has one live scene');

const e = estCourse(6, ['ru']);
ok(e > 3 && e < 10, `estimate of a 6-lesson course ($${e})`);
ok(estCourse(6, ['ru', 'en']) > e, 'english costs more');
ok(ytId('https://youtu.be/dQw4w9WgXcQ') === 'dQw4w9WgXcQ' && ytId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1') === 'dQw4w9WgXcQ' && !ytId('https://example.com'), 'YouTube ids');
ok(cfgOf({ limit_course: 20 }).limit_week === 40 && cfgOf({}).hired === false, 'settings by default');
ok(tickKey('a') !== tickKey('b') && tickKey('a').length === 32, 'tick key');

console.log(`\n${n - fails}/${n}`);
process.exit(fails ? 1 : 0);
