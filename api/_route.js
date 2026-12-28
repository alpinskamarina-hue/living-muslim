// Which model answers. Haiku 5.5 is about 20 times cheaper than Sonnet 5.5; it still answers translations,
// memory folding, the public pages and other short jobs. Since 03.12.2026 every question to the assistant
// inside the app goes to Sonnet 5.5 (the owner's choice: Haiku made too many mistakes).
export const HAIKU = 'claude-haiku-5-5';
export const SONNET = 'claude-sonnet-5-5';

const DEEP = [
  // faith and learning
  /коран|аят|сур[аеуы]\b|тафсир|хадис|сунн[аы]|фикх|мазхаб|шариат|фетв|харам|халял|макрух|грех|тавб|акыд|иман\b|сир[аы]\b|пророк|сахаб|арабск|грамматик|таджвид|умр[аеуы]|хадж|ихрам|закят|никах|развод|наследств|молитв[аы] как|как правильно|можно ли|допустимо ли|обязательно ли|разреш[её]н/i,
  /quran|qur'an|ayah|surah|tafsir|hadith|sunnah|fiqh|madh?hab|shariah|fatwa|haram|halal|makruh|\bsin\b|tawbah|aqeedah|prophet|sahab|arabic|grammar|tajweed|umrah|hajj|ihram|zakat|nikah|divorce|inheritance|is it allowed|is it permissible/i,
  // depth asked for
  /объясни|расскажи подробн|разбер[иё]|почему|в ч[её]м смысл|сравни|составь план|напиши (текст|письмо|речь)|explain|in detail|why\b|compare|write (a|an|me)/i,
];

/** The last thing the person typed (tool rounds keep the model of the question that started them). */
function lastText(msgs) {
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.role === 'user' && typeof m.content === 'string') return m.content;
    if (m.role === 'user' && Array.isArray(m.content) && !m.content.some((x) => x.type === 'tool_result')) return m;
  }
  return '';
}

export function pickModel() {
  return SONNET;
}

/** The former split (kept for reference): Sonnet only for deep questions, photos and documents. */
export function pickModelSplit(msgs) {
  const q = lastText(msgs);
  // A question with a photo or a document: Sonnet reads pictures and long texts much better.
  if (typeof q !== 'string' && q.content.some((x) => x.type === 'image' || (x.type === 'text' && x.text.startsWith('<document ')))) return SONNET;
  const t = typeof q === 'string' ? q : q.content.filter((x) => x.type === 'text').map((x) => x.text).join(' ');
  if (t.length > 400) return SONNET;
  if (DEEP.some((re) => re.test(t))) return SONNET;
  return HAIKU;
}

/** One line per answer in the Vercel logs, to check cache hits and cost: no text of the conversation. */
export function logUsage(where, model, u) {
  if (!u) return;
  console.log(`[ai] ${where} ${model} in=${u.input_tokens ?? 0} cache_read=${u.cache_read_input_tokens ?? 0} cache_write=${u.cache_creation_input_tokens ?? 0} out=${u.output_tokens ?? 0}`);
}
