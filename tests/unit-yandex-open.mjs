// src/yandexOpen.js: generated cities open for Yandex step by step, 10 a day from 02.01.2027, Russian pages only; Google keeps noindex.
// Run: node tests/unit-yandex-open.mjs
import { YA_ORDER, YA_PER_DAY, YA_START, yaCount, yaOpen, yaBatch } from '../src/yandexOpen.js';
import { BING_ORDER } from '../src/bingOpen.js';
import { CITIES } from '../src/cities.js';
import { noidx, noidxTag } from '../api/_svc.js';
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const by = Object.fromEntries(CITIES.map((c) => [c.slug, c]));
check(new Set(YA_ORDER).size === YA_ORDER.length && YA_ORDER.every((s) => by[s].extra), `${YA_ORDER.length} cities, each once, no hand-made city`);
check(by[YA_ORDER[0]].cc === 'RU' && !YA_ORDER.includes('arusha'), 'Russia first, far cities stay closed');
check(yaCount('2027-01-01') === 0 && yaBatch('2027-01-01').length === 0, 'nothing before the start');
check(yaCount(YA_START) === YA_PER_DAY && yaOpen(YA_ORDER[0], YA_START) && !yaOpen(YA_ORDER[YA_PER_DAY], YA_START), 'day 1: first 10');
check(yaCount('2027-03-01') === YA_ORDER.length && yaBatch('2027-03-01').length === 0, 'the end of the list');
const tag = (slug, lang, day) => noidxTag({ lang, ...noidx(by[slug], day) }).match(/name="(\w+)"/g).map((x) => x.slice(6, -1)).join();
const late = YA_ORDER.find((s) => BING_ORDER.indexOf(s) > 500), soon = YA_ORDER[0];
check(tag(late, 'ru', '2027-01-01') === 'robots', 'closed for all: one robots tag, as before');
check(tag('arusha', 'ru', '2026-12-31') === 'googlebot,yandex', 'open for Bing only: as before');
check(tag(soon, 'en', '2027-03-01') === 'googlebot,yandex', 'an English page stays closed for Yandex');
check(tag(soon, 'ru', '2027-03-01') === 'googlebot', 'open for Bing and Yandex: only Google is closed');
const onlyYa = YA_ORDER.find((s) => yaOpen(s, '2027-01-04') && BING_ORDER.indexOf(s) >= 400);
check(!onlyYa || tag(onlyYa, 'ru', '2027-01-04') === 'googlebot,bingbot', `open for Yandex, not yet for Bing (${onlyYa || 'no such city'})`);
check(CITIES.filter((c) => c.extra).every((c) => /robots|googlebot/.test(noidxTag({ lang: 'ru', ...noidx(c, '2027-03-01') }))), 'Google: noindex on every generated city, always');
check(!noidx(by.moscow).noindex, 'main cities are not touched');
console.log(fails ? `${fails} failed` : 'all ok'); process.exit(fails ? 1 : 0);
