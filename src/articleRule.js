// «Одно требование ко всем статьям» (28.12.2026, Стратегия 2.12): the one place where the rule is written.
// Рашид checks every article by it (api/_rashid.js), Катиба puts it into the tasks for the authors (api/_voice.js) and
// into the check above the article (AdminBlogReview.tsx); the authors read it in /api/hit?blog=review («rule») and in
// blog/README.md. Plain JS, like rashidBase.js. Change the rule here, and the same words in blog/README.md.

export const ARTICLE_RULE = [
  'Ответ сразу: первые два предложения «Коротко» (answer) прямо отвечают на вопрос из заголовка, всего 40–60 слов.',
  '«Мнение автора»: личный опыт Ильгиза его словами. Блок сайт вставляет сам, в файл его не писать и слова за него не придумывать.',
  'Источники: поле sources в шапке, у каждого хадиса сборник и номер, у каждого аята сура и аят, у цифр ссылка, откуда они.',
  'Дата обновления: при каждой правке вышедшей статьи в шапке стоит updated с сегодняшней датой. У новой статьи хватает date.',
];

/** The rule as a numbered text for a prompt or a task. */
export const ruleText = () => ARTICLE_RULE.map((r, i) => `${i + 1}. ${r}`).join('\n');

const ymd = (d) => (d instanceof Date ? d.toISOString() : String(d || '')).slice(0, 10);

/**
 * What the code sees of the rule in the head of an article: [{ k, ok, t }]. Whether the first two sentences really
 * answer the question is for the reader (Рашид, Ильгиз). voice: is «Мнение автора» there; undefined = not known, no line.
 * live: the article is already on the site, so a change needs `updated`.
 */
export function ruleChecks(fm, { voice, live = false } = {}) {
  const words = String(fm?.answer || '').split(/\s+/).filter(Boolean).length;
  const src = Array.isArray(fm?.sources) ? fm.sources.length : 0;
  const date = ymd(fm?.date);
  const upd = ymd(fm?.updated);
  // a little room around 40–60: a good answer of 63 words is not a mistake
  const out = [{ k: 'answer', ok: words >= 35 && words <= 65, t: words ? `«Коротко»: ${words} слов${words < 35 || words > 65 ? ', нужно 40–60' : ''}` : 'нет «Коротко»' }];
  if (voice !== undefined) out.push({ k: 'voice', ok: Boolean(voice), t: voice ? '«Мнение автора» есть' : '«Мнение автора» ждёт голос Ильгиза' });
  out.push({ k: 'sources', ok: src > 0, t: src ? `источников: ${src}` : 'нет источников' });
  out.push({ k: 'date', ok: Boolean(date) && !(upd && upd < date) && !(live && !upd),
    t: !date ? 'нет даты' : upd && upd < date ? 'updated раньше даты выхода' : upd ? `обновлена ${upd}` : live ? 'правка вышедшей статьи без updated' : `дата ${date}` });
  return out;
}
