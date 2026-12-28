// «Понятные карточки» (28.12.2026, макет /mnt/project-files/clear-cards/mockup.png утверждён Ильгизом): what the
// assistants ask of him is written in plain words. Plain JS, shared by the server (api/_plain.js writes the words and
// checks them) and the screen (src/components/NeedYou.tsx: names instead of ids where nobody has rewritten yet).

const one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const cut = (s, n) => { const t = one(s); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s,;:.(«-]+$/, '')}…` : t; };
const soft = (s) => one(s).replace(/[«»]/g, '');

/** The words of a card changed → it is written again. */
export function plainKey(s) { let h = 5381; for (const c of one(s)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); }
/** What of a task he reads: the open question of Claude, otherwise the task itself. */
export const plainSrc = (x) => (x?.ask && !x.ask.ans && x.ask.kind !== 'due' ? x.ask.q : x?.t) || '';
/** Its plain words, only when they are of the present text. */
export const humOf = (x) => (x?.hum && x.hum.of === plainKey(plainSrc(x)) ? x.hum : null);

// An id of a task, a commit, a question of the week, «#352»: letters and digits mixed, 7 and longer, or a known shape.
const ID = /(?<![a-zа-яё0-9_/.-])(?:[a-z]\d{4}-\d{2}-\d{2}-\d+|q-\d{6}-[a-z0-9]+|#\d+|(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{7,})(?![a-zа-яё0-9_-])/gi;
/** The tasks of the list named in the text by their ids (an id may have no digit, so the list is asked too). */
export function refsIn(text, list) {
  const words = new Set(String(text || '').match(/[a-z0-9-]{5,}/gi) || []);
  return (list || []).filter((y) => y?.id && words.has(y.id));
}
const PATH = /(?:https?:\/\/(?:www\.)?living-muslim\.app)?(\/(?:en\/)?(?:blog|news)\/[a-z0-9-]+)\/?/gi;
const artOf = (path, arts) => (arts || []).find((a) => `${a.lang === 'en' ? '/en' : ''}/blog/${a.slug}` === path)?.title || '';
/** Names instead of ids and addresses of pages. */
export function named(text, list = [], arts = []) {
  let s = String(text || '');
  for (const y of refsIn(s, list)) s = s.split(y.id).join(`«${soft(humOf(y)?.q || cut(y.t.replaceAll(y.id, ''), 60)).replace(ID, '').trim()}»`);
  s = s.replace(PATH, (_, p) => { const t = artOf(p, arts); return t ? `«${soft(t)}»` : 'статью блога'; });
  return one(s.replace(ID, '').replace(/\(\s*\)|«\s*»/g, '').replace(/\s+([,.;:!?)])/g, '$1').replace(/\s+(?:и|или|с|в|на|из|для)(?=[.;]?$)/i, ''));
}

const JARGON = /sitemap|noindex|индексац|индексир|переиндекс|деплой|коммит|пулл?[- ]?реквест|репозитор|эндпоинт|сниппет|кластер|канонич|редирект|хардкод|закрыть усилением|остаток задачи|(^|[^а-яё])(слаг|крон|мета-?тег|бэкенд|фронтенд|юрл|промпт)[а-яё]*/i;
// Latin words that are names he knows; any other needs a name in the text itself (a capital letter) or it is jargon.
const TECH = new Set(['api', 'sql', 'pr', 'url', 'seo', 'geo', 'ctr', 'vercel', 'treg', 'dataforseo', 'search', 'console', 'environment', 'variables', 'logs', 'settings', 'deployments', 'main', 'http', 'https', 'json', 'html', 'indexnow', 'webhook', 'token', 'cron', 'serp', 'oidc', 'dns']);
const OK = new Set(['living', 'muslim', 'google', 'facebook', 'instagram', 'threads', 'youtube', 'telegram', 'whatsapp', 'claude', 'chatgpt', 'perplexity', 'iphone', 'android', 'app', 'store', 'play', 'rustore', 'pro', 'free', 'ultra', 'family', 'bing', 'pdf', 'sms', 'reels', 'shorts', 'tiktok', 'github', 'studio', 'product', 'hunt', 'meta', 'business', 'suite', 'x']);

/** What is wrong with the words of a card: '' or the reason in Russian (goes back to the writer). */
export function plainBad(h, src = '') {
  if (!h || !one(h.q)) return 'нет первой строки';
  if (one(h.q).length > 80) return `первая строка длиннее 70 знаков (${one(h.q).length})`;
  if (one(h.p).length > 240) return 'объяснение длиннее двух коротких фраз';
  const all = [h.q, h.p, h.no, ...(h.done || []), h.yes, h.nope].map(one).join(' \n ');
  const id = all.match(ID);
  if (id) return `номер вместо названия: ${id[0]}`;
  if (/(^|\s)\/[a-z]|https?:/i.test(all)) return 'адрес страницы вместо названия';
  const j = all.match(JARGON);
  if (j) return `техническое слово: ${j[0].trim()}`;
  for (const w of all.match(/[a-z][a-z.-]*[a-z]|[a-z]/gi) || []) {
    const k = w.toLowerCase();
    if (OK.has(k) || /^[a-z0-9-]+\.(com|app|org|ru|net|io)$/.test(k)) continue;
    if (TECH.has(k) || !/^[A-Z]/.test(w) || !String(src).includes(w)) return `английское или техническое слово: ${w}`;
  }
  return '';
}

/** Pages for the button of a card. The writer picks a key, never writes an address himself. */
export const PLAIN_LINKS = {
  facebook: ['Открыть Facebook', 'https://www.facebook.com/notifications'],
  instagram: ['Открыть Instagram', 'https://www.instagram.com/livingmuslimapp/'],
  threads: ['Открыть Threads', 'https://www.threads.net/'],
  youtube: ['Открыть YouTube', 'https://studio.youtube.com/'],
  brevo: ['Открыть Brevo', 'https://app.brevo.com/'],
  github: ['Открыть GitHub', 'https://github.com/settings/security'],
  alternativeto: ['Открыть AlternativeTo', 'https://alternativeto.net/'],
  producthunt: ['Открыть Product Hunt', 'https://www.producthunt.com/'],
  claude_billing: ['Открыть счёт Claude', 'https://console.anthropic.com/settings/billing'],
  google_play: ['Открыть Google Play', 'https://play.google.com/console'],
  app_store: ['Открыть App Store', 'https://appstoreconnect.apple.com/'],
  mail: ['Открыть почту', 'https://mail.zoho.eu/'],
};
const HOSTS = [...Object.values(PLAIN_LINKS).map(([, u]) => new URL(u).hostname.replace(/^www\./, '')), 'living-muslim.app', 'search.google.com', 'vercel.com', 'supabase.com'];
/** An address that stands in the text of the task itself. Only of services we use: a task can quote a stranger's letter,
 *  and its link must not become a button. */
export const urlIn = (s) => {
  const m = String(s || '').match(/https:\/\/[^\s«»"'<>)\]]+/);
  if (!m) return '';
  try { const u = new URL(m[0].replace(/[.,;:!?]+$/, '')); const h = u.hostname.replace(/^www\./, ''); return !u.username && HOSTS.some((x) => h === x || h.endsWith(`.${x}`)) ? u.href : ''; } catch { return ''; }
};

/** «Закрыть задачи A и B»: only tidying the team's own list → the tasks it names, else null. */
export function tidyOf(x, list) {
  if (!/^\s*(закрыть|закрой|снять|сними|отметить|отметь)\s+(как\s+\S+\s+)?задач/i.test(String(x?.t || ''))) return null;
  const refs = refsIn(x.t, list).filter((y) => y.id !== x.id);
  return refs.length ? refs : null;
}
