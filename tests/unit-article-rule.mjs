// «Одно требование ко всем статьям» (src/articleRule.js) and that Рашид, Катиба's tasks and the authors' list all carry it.
// Run: node tests/unit-article-rule.mjs (no database, no network)
import { readFileSync, readdirSync } from 'node:fs';
import { ARTICLE_RULE, ruleChecks, ruleText } from '../src/articleRule.js';
import { BASE } from '../src/rashidBase.js';
import { questionTasks } from '../api/_voice.js';
import { parseArticle } from '../api/_blog.js';

let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };
const by = (fm, o) => Object.fromEntries(ruleChecks(fm, o).map((c) => [c.k, c.ok]));
const answer = Array(50).fill('слово').join(' ');
const good = { answer, sources: ['Бухари, 1957'], date: '2026-12-30' };

check(Object.values(by(good, { voice: true })).every(Boolean), 'a good article passes');
check(!by({ ...good, answer: '' }).answer && !by({ ...good, answer: 'да' }).answer && !by({ ...good, answer: `${answer} ${answer}` }).answer, 'no answer, too short, too long');
check(!by({ ...good, sources: [] }).sources && !by({ answer, date: good.date }).sources, 'no sources');
check(by(good, { voice: false }).voice === false && !('voice' in by(good)), 'voice: missing, or not known');
check(!by(good, { live: true }).date && by({ ...good, updated: '2027-01-02' }, { live: true }).date, 'a change of a published article needs updated');
check(!by({ ...good, updated: '2026-12-01' }).date && !by({ answer }).date, 'updated before date, no date');
check(by({ ...good, date: new Date('2026-12-30') }).date && ruleChecks(null).length === 3, 'a Date from YAML, an empty head');

check(BASE.some((g) => g.rules === ARTICLE_RULE), 'Рашид knows the rule');
const arts = [{ key: '/blog/x', title: 'x', pages: [{ p: '/blog/x', sha: 's' }] }];
const picked = [{ id: 'a', q: 'Вопрос?' }, { id: 'b', q: 'Другой?' }];
const { tasks } = [questionTasks(picked, [{ id: 'a', article: '/blog/x' }, { id: 'b', article: '' }], arts)].map((r) => (Array.isArray(r) ? { tasks: r } : r))[0];
check(tasks.length === 2 && tasks.every((t) => t.t.includes(ruleText())), 'a new article and a better article both carry the rule');

let seen = 0; const weak = [];
for (const l of ['ru', 'en']) for (const f of readdirSync(`blog/${l}`).filter((x) => /^[^_].*\.md$/.test(x))) {
  const p = parseArticle(readFileSync(`blog/${l}/${f}`, 'utf8')); seen++;
  const bad = ruleChecks(p?.fm).filter((c) => !c.ok); if (bad.length) weak.push(`${l}/${f}: ${bad.map((c) => c.t).join('; ')}`);
}
console.log(`  ${seen} articles, not by the rule: ${weak.length}${weak.map((w) => `\n    ${w}`).join('')}`);
console.log(fails ? `${fails} failed` : 'all ok'); process.exit(fails ? 1 : 0);
