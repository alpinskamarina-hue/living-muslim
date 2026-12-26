// src/bingOpen.js: generated cities open for Bing step by step, 40 a day from 26.12.2026 (Google keeps noindex).
// Run: node tests/unit-bing-open.mjs
import { BING_ORDER, PER_DAY, openCount, bingOpen, bingBatch } from '../src/bingOpen.js';
import { CITIES } from '../src/cities.js';
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const extra = CITIES.filter((c) => c.extra);
check(BING_ORDER.length === extra.length && new Set(BING_ORDER).size === extra.length, 'every generated city once, no hand-made city');
check(BING_ORDER.slice(0, 5).join() === 'arusha,dresden,funchal,odense,furth', 'cities ChatGPT sent people to go first');
check(openCount('2026-12-25') === 0 && bingBatch('2026-12-25').length === 0 && !bingOpen('arusha', '2026-12-25'), 'nothing before 26.12');
check(openCount('2026-12-26') === PER_DAY && bingOpen('arusha', '2026-12-26') && !bingOpen(BING_ORDER[PER_DAY], '2026-12-26'), 'day 1: first 40');
check(bingBatch('2026-12-27').length === PER_DAY && bingBatch('2026-12-27')[0] === BING_ORDER[PER_DAY], 'day 2: the next 40');
const last = Math.ceil(BING_ORDER.length / PER_DAY) - 1;
const lastDay = new Date(Date.parse('2026-12-26T12:00:00Z') + last * 864e5).toISOString().slice(0, 10);
check(openCount(lastDay) === BING_ORDER.length && bingBatch(lastDay).length === BING_ORDER.length - last * PER_DAY, `all open on ${lastDay}`);
check(bingBatch('2027-03-01').length === 0 && openCount('2027-03-01') === BING_ORDER.length, 'nothing more after the end');
check(!bingOpen('moscow', '2027-03-01'), 'hand-made cities are not part of it');
console.log(fails ? `${fails} failed` : 'all ok'); process.exit(fails ? 1 : 0);
