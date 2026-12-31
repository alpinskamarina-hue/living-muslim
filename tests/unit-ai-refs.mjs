// api/_ai_refs.js: real visits from AI assistants (GA) → extra questions for Рашид's Sunday AI-search round.
// Run: node tests/unit-ai-refs.mjs
import { DEFAULT_QS, ownName } from '../src/rashidBase.js';
import { aiName, questionOf, closedOf, refQuestions, aiRefs } from '../api/_ai_refs.js';
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ✓' : '  ✗', what); if (!ok) fails++; };

check(aiName('chatgpt.com') === 'ChatGPT' && aiName('perplexity.ai') === 'Perplexity' && aiName('gemini.google.com') === 'Gemini', 'source names');
check(questionOf('/en/qibla/dresden') === 'qibla direction in Dresden', 'EN qibla city');
check(questionOf('/ramadan-2027/khujand') === 'Расписание Рамадана 2027 в Худжанде', 'RU ramadan city');
check(questionOf('/prayer/kazan?x=1') === 'Время намаза в Казани сегодня', 'RU prayer city, query string dropped');
check(questionOf('/en/nikah') === 'muslim marriage app with wali', 'service page');
check(questionOf('/app') === '' && questionOf('/nikah/app') === '' && questionOf('/prayer/nowhere') === '', 'app and unknown pages give no question');
check(questionOf('/blog/abc', (l, s) => (l === 'ru' && s === 'abc' ? 'Как сделать abc?' : '')) === 'Как сделать abc?', 'blog page uses the article title');
check(closedOf('/en/qibla/arusha', '2026-12-25') === 'all' && closedOf('/en/qibla/arusha', '2026-12-26') === 'google' && closedOf('/qibla/bilaspur', '2026-12-26') === 'all' && closedOf('/ramadan-2027/khujand') === '' && closedOf('/en/nikah') === '', 'noindex: all, or Google only once open for Bing');
const pages = ['/app', '/en/mosques', '/en/nikah', '/en/qibla/arusha', '/en/qibla/dresden', '/en/qibla/funchal', '/en/qibla/odense', '/en/ramadan-2027/furth', '/nikah/app', '/ramadan-2027/khujand']
  .map((p) => ({ p, src: 'ChatGPT', n: 1 }));
const ex = refQuestions(pages, ['find mosques near me app'], 8);
check(ex.length === 7 && !ex.some((x) => x.q === 'find mosques near me app'), 'skips app pages and questions already in the list');
check(ex[0].p === '/en/nikah' && ex[0].src === 'ChatGPT', 'keeps the page and the source');

check(refQuestions([{ p: '/blog/about-us', src: 'ChatGPT', n: 1 }], [], 8, () => 'Что такое Living Muslim?').length === 0, 'a title with our name is not asked');
check(!DEFAULT_QS.some(ownName) && ownName('living-muslim.app отзывы') && ownName('Ливинг Муслим приложение') && !ownName('best muslim app for daily living'), 'our name is in no question of the list');

const realFetch = globalThis.fetch;
let gaBody = null;
globalThis.fetch = async (url, o) => {
  const u = String(url);
  if (u.includes('sts.googleapis.com')) return new Response(JSON.stringify({ access_token: 'fed' }));
  if (u.includes('iamcredentials')) return new Response(JSON.stringify({ accessToken: 'tok' }));
  if (u.includes('analyticsdata')) {
    gaBody = JSON.parse(o.body);
    return new Response(JSON.stringify({ rows: [
      { dimensionValues: [{ value: '/en/qibla/arusha' }, { value: 'chatgpt.com' }], metricValues: [{ value: '2' }] },
      { dimensionValues: [{ value: '/en/nikah' }, { value: 'perplexity.ai' }], metricValues: [{ value: '1' }] },
    ] }));
  }
  return realFetch(url, o);
};
const r = await aiRefs('oidc', '2026-12-20', '2026-12-26');
globalThis.fetch = realFetch;
check(gaBody?.dimensionFilter?.filter?.stringFilter?.matchType === 'PARTIAL_REGEXP' && gaBody.dateRanges[0].startDate === '2026-12-20', 'GA asked with the AI-source filter and the dates');
check(r.total === 3 && r.by.ChatGPT === 2 && r.by.Perplexity === 1, 'totals by assistant');
check(r.pages[0].noindex === 'google' && !r.pages[1].noindex, 'pages carry noindex (arusha is open for Bing since 26.12)');

console.log(fails ? `${fails} failed` : 'all ok');
process.exit(fails ? 1 : 0);
