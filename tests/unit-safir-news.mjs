// Сафир кладёт пост о новости Хабара в план (10.12.2026): когда именно. node tests/unit-safir-news.mjs
import assert from 'node:assert/strict';
const { newsSlot, amsterdam } = await import('../api/_safir.js');
const ams = (d) => new Date(d).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', hour12: false });
const now = new Date('2026-12-10T14:05:00Z'); // 15:05 Amsterdam (CET)
const tg = (at, extra = {}) => ({ kind: 'tg', status: 'script', at, src: 'ayah', link: '/quran', ...extra });
const news = (at, extra = {}) => tg(at, { src: 'khabar', link: '/news/412', ...extra });

let at = newsSlot({}, [], now);
assert.equal(ams(at), '11.12.2026, 08:30:00', 'по умолчанию: завтра 08:30');
at = newsSlot({}, [tg('2026-12-11T07:30:00Z')], now);
assert.equal(ams(at), '11.12.2026, 12:30:00', 'утро занято другим постом → 12:30');
assert.equal(newsSlot({}, [news('2026-12-11T07:30:00Z')], now), null, 'на завтра уже есть пост о новости → не ставим');
at = newsSlot({ news_slot: 'next' }, [], now);
assert.equal(ams(at), '10.12.2026, 16:00:00', '«ближайший час»: сегодня 16:00');
at = newsSlot({ news_slot: 'next' }, [tg('2026-12-10T15:10:00Z')], now);
assert.equal(ams(at), '10.12.2026, 17:00:00', '16:00 занято → 17:00');
at = newsSlot({ news_slot: 'next' }, [news('2026-12-10T09:00:00Z')], now);
assert.equal(ams(at), '11.12.2026, 08:30:00', 'сегодня уже был пост о новости → завтра утром');
at = newsSlot({ news_slot: 'next' }, [], new Date('2026-12-10T21:30:00Z'));
assert.equal(ams(at), '11.12.2026, 08:30:00', 'поздно вечером → завтра утром');
at = newsSlot({}, [news('2026-12-11T07:30:00Z', { status: 'skip' })], now);
assert.equal(ams(at), '11.12.2026, 08:30:00', 'снятый пост не считается');
assert.equal(amsterdam(now).hh, 15);
console.log('unit-safir-news: 9/9 ok');
