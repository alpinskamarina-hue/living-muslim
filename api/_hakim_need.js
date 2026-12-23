// Only the data a task needs (22.12.2026, Ильгиз: «давай»). Not a Vercel function (the «_»).
//
// Хаким answered every task with the whole project in front of him (all the tabs of «Для владельца», about 64 000
// tokens, $0.13 an answer), while most tasks are about one thing. Now a task gets the core (checks, incidents,
// errors, commits) plus the parts its own words point to; the rest is only named. When something is missing he asks
// for it with one line («ДАННЫЕ: blog, nikah») and answers with those parts added (one more call, once).
// The owner's own chat with Хаким, Хадиджа's questions and the team chat still get everything.

/** Parts of lm_admin_hakim_stats that are not in the core. «traffic» is a bundle of its keys. */
const TRAFFIC = ['daily', 'pages', 'refs', 'utm', 'countries', 'devices', 'services', 'sections', 'ga'];
export const LIVE_PARTS = {
  traffic: 'посещения по дням, страницы, источники, страны, сервисы и разделы, Google Analytics',
  posthog: 'PostHog: воронка новых, возвращаются ли, живые и тихие разделы',
  reports: 'мои утренние сводки за 7 дней',
  settings: 'настройки команды: пауза, выбор моделей, мои правила',
};

/** Which words of a task point to which part. A wrong extra part costs little; a missing one he asks for. */
const NEED = [
  ['traffic', /трафик|посещ|посетит|заход|аналитик|analytics|\bga4?\b|\butm\b|воронк|регистрац/i],
  ['analytics', /трафик|посещ|посетит|источник\S* трафик|аналитик/i],
  ['analytics_other', /робот|(?<![а-яё])бот(?:ы|ов|ам)(?![а-яё])|\bbot|язык/i],
  ['mail', /рассыл|почт[ыу] людей|подписк|подписчик|согласи/i],
  ['ga_weeks', /google analytics|\bga4?\b/i],
  ['posthog', /posthog|воронк|удержан|возвраща|retention/i],
  ['sections', /раздел/i],
  ['services', /сервис|поделиться/i],
  ['posters', /плакат|\bqr\b/i],
  ['reports_chat', /жалоб/i],
  ['reports_dm', /жалоб/i],
  ['posts', /пост[ыа]? (?:в|из|людей|пользовател)|лент[аеуы]|открыт\S* круг/i],
  ['halal_queue', /халял|halal/i],
  ['guides_queue', /(?<![а-яё])гид(?:ы|ов|а|у|ам)?(?![а-яё])/i],
  ['guides_reports', /(?<![а-яё])гид(?:ы|ов|а|у|ам)?(?![а-яё])/i],
  ['open_circles', /открыт\S* круг|(?<![а-яё])дуа(?![а-яё])/i],
  ['teachers', /учител/i],
  ['founders', /основател|инвест|founder/i],
  ['sadaqa', /садак|фонд|пожертв/i],
  ['nikah', /никах|nikah|(?<![а-яё])вали(?![а-яё])/i],
  ['blog_comments', /комментари/i],
  ['blog', /блог|\bblog|(?<![а-яё])стать|индекс|noindex|sitemap|карт\S* сайта/i],
  ['billing', /оплат|деньг|баланс|расход|бюджет|лимит|место в базе|размер баз|billing/i],
  ['feedback', /обращени|жалоб|пожелани|отзыв|feedback/i],
  ['courses', /(?<![а-яё])курс(?:ы|ов|а|у|е|ам)?(?![а-яё])/i],
  ['reports', /сводк/i],
  ['settings', /пауз|модел[ьи]|настройк\S* (?:команд|помощник)/i],
];
export const PART_KEYS = NEED.map(([k]) => k);

/** The parts a task's text asks for. */
export const pickParts = (text) => new Set(NEED.filter(([, re]) => re.test(String(text || ''))).map(([k]) => k));

/** The live data of a task: the core plus the chosen parts (posthog is added by the caller). */
export function liveFor(data, parts) {
  if (!data || data.error) return data;
  const { state, reports, ...rest } = data;
  const out = {};
  for (const [k, v] of Object.entries(rest)) if (parts.has('traffic') || !TRAFFIC.includes(k)) out[k] = v;
  if (state) { const { settings, ...st } = state; out.state = parts.has('settings') ? state : st; }
  if (parts.has('reports')) out.reports = reports;
  return out;
}

/** «ДАННЫЕ: blog, nikah» → the known parts not given yet. */
export function parseNeed(answer, given) {
  const m = String(answer || '').match(NEED_LINE);
  if (!m) return [];
  return [...new Set(m[1].toLowerCase().match(/[a-z_]+/g) || [])].filter((k) => PART_KEYS.includes(k) && !given.has(k));
}
const NEED_LINE = /^[ \t*«]*ДАННЫЕ:[ \t*]*([a-z_,; \t]+?)[ \t*».]*$/im;
/** The answer without the service line. */
export const dropNeed = (answer) => String(answer || '').replace(new RegExp(NEED_LINE.source, 'gim'), '').replace(/\n{3,}/g, '\n\n').trim();

/** What the prompt says about the parts that are not given. `labels` = { key: what it is }. */
export function needText(labels, given, canAsk) {
  const rest = Object.entries(labels).filter(([k]) => !given.has(k));
  if (!rest.length) return '';
  const list = rest.map(([k, t]) => `${k} = ${t}`).join('; ');
  return canAsk
    ? `- To keep it short you got only the parts this task seems to need. These parts exist and can be added at once: ${list}. If you cannot answer the task properly without one of them, write nothing but one line «ДАННЫЕ: <keys, comma separated>» and you will get the task again with them. Never say such data does not exist or that you cannot see it: ask for it. If the answer does not depend on them, just answer.`
    : `- Parts not shown for this task: ${list}. If one of them matters, say it was not looked at for this answer; never say the data does not exist.`;
}
