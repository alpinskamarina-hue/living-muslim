// «Обучение» помощников Штаба (07.12.2026, макет /mnt/project-files/learn/mockup.png утверждён Ильгизом).
// Data: supabase/learn.sql; reading and the rules: api/ask.js op 'learn' → api/_learn.js; at work every model call of an
// assistant gets its accepted rules and the fitting pieces of its materials (api/_aicost.js → withLearn).
// A file is read here, on the owner's phone (PDF, Word, TXT): only its text goes to the server, the file is not stored.
import { accessToken } from './auth';
import { loadPdf } from './bookFile';
import { openZip } from './zip';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type LnAgent = 'khadija' | 'hakim' | 'katiba' | 'amin' | 'khazin' | 'khabar' | 'bashir' | 'rashid' | 'muhtasib' | 'kutubi' | 'muallim' | 'mentor' | 'all';
export type LnKind = 'file' | 'link' | 'text' | 'good' | 'bad';
export interface LnDoc {
  id: number; agent: LnAgent; kind: LnKind; title: string; src: string; why: string; body: string; pages: number; chars: number;
  status: 'reading' | 'ready' | 'error'; summary: string[]; note: string; cost: number; used: number; used_at: string | null; at: string;
}
export interface LnRule { id: number; agent: LnAgent; doc: number | null; t: string; kind: 'do' | 'never'; page: number | null; status: 'prop' | 'on' | 'off'; at: string; hits?: number; hits7?: number; hit_at?: string | null }
/** since: the first day the rules were counted (team-boost.sql, 08.12). */
export interface LnState { docs: LnDoc[]; rules: LnRule[]; since?: string | null }

export const LN_KIND: Record<LnKind, [string, string, string]> = {
  file: ['PDF', 'Файл', 'PDF, Word, TXT. Книга, руководство, инструкция'],
  link: ['URL', 'Ссылка', 'Страница сайта, справка Google, статья. Сам откроет и прочитает'],
  text: ['Аа', 'Текст', 'Твоё правило, заметка, «делай так»'],
  good: ['👍', 'Хороший пример', 'Как надо: удачная статья, ответ, пост'],
  bad: ['👎', 'Плохой пример', 'Как не надо, и одной строкой почему'],
};

export const LN_TEAM: LnAgent[] = ['khadija', 'hakim', 'katiba', 'amin', 'khazin', 'khabar', 'bashir', 'rashid', 'muhtasib', 'kutubi', 'muallim', 'mentor'];
export const LN_NAME: Record<LnAgent, string> = { khadija: 'Хадиджа', hakim: 'Хаким', katiba: 'Катиба', amin: 'Амин', khazin: 'Хазин', khabar: 'Хабар', bashir: 'Башир', rashid: 'Рашид', muhtasib: 'Мухтасиб', kutubi: 'Кутуби', muallim: 'Муаллим', mentor: 'Наставник', all: 'Вся команда' };
const SHE = new Set<LnAgent>(['khadija', 'katiba']);
/** «Прочитал» / «Прочитала». */
export const lnVerb = (a: LnAgent, he: string, she: string) => (SHE.has(a) ? she : he);

export interface LnSuggest { title: string; why: string; url?: string; kind: LnKind }
/** «Где взять?»: what each assistant asks to read. Official, free; examples are the owner's own. */
export const LN_SUGGEST: Record<LnAgent, LnSuggest[]> = {
  rashid: [
    { title: 'Google Search Essentials', why: 'правила Google: что можно и что нельзя', url: 'https://developers.google.com/search/docs/essentials', kind: 'link' },
    { title: 'Google: SEO Starter Guide', why: 'основа: заголовки, описания, ссылки, картинки', url: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide', kind: 'link' },
    { title: 'Google: полезный контент для людей', why: 'как Google оценивает статьи', url: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content', kind: 'link' },
    { title: 'Google: AI features and your website', why: 'как попадать в ответы ИИ Google', url: 'https://developers.google.com/search/docs/appearance/ai-features', kind: 'link' },
    { title: '3 твои лучшие статьи блога', why: 'чтобы я знал твой вкус', kind: 'good' },
  ],
  hakim: [
    { title: 'Vercel: ограничения функций', why: 'время, размер, память: откуда берутся ошибки', url: 'https://vercel.com/docs/functions/limitations', kind: 'link' },
    { title: 'Supabase: Row Level Security', why: 'как защищены данные людей в базе', url: 'https://supabase.com/docs/guides/database/postgres/row-level-security', kind: 'link' },
    { title: 'web.dev: Core Web Vitals', why: 'какую скорость сайта считать нормой', url: 'https://web.dev/articles/vitals', kind: 'link' },
    { title: 'Какие тревоги тебе важны, а какие нет', why: 'одной заметкой, своими словами', kind: 'text' },
  ],
  katiba: [
    { title: 'Правила сообщества Living Muslim', why: 'что можно писать в круге', url: 'https://living-muslim.app/rules', kind: 'link' },
    { title: '3 поста, которые тебе понравились', why: 'тон, длина, как начинается', kind: 'good' },
    { title: 'Пост, который не надо было писать', why: 'и почему', kind: 'bad' },
  ],
  amin: [
    { title: 'Google: правила для отправителей писем', why: 'чтобы наши письма не уходили в спам', url: 'https://support.google.com/a/answer/81126', kind: 'link' },
    { title: '3 твоих хороших ответа на письма', why: 'инвестор, партнёр, жалоба', kind: 'good' },
    { title: 'Кому и как отвечать', why: 'заметка: кому сразу, кому вежливо отказать', kind: 'text' },
  ],
  khazin: [
    { title: 'Stripe: споры и возвраты', why: 'пригодится, когда подключим карты', url: 'https://docs.stripe.com/disputes', kind: 'link' },
    { title: 'Заметки бухгалтера', why: 'что ему нужно каждый месяц', kind: 'text' },
    { title: 'Твои правила денег', why: 'что можно самому, что только через тебя', kind: 'text' },
  ],
  khabar: [
    { title: 'SPJ: этический кодекс журналиста', why: 'точность, честность, без вреда людям', url: 'https://www.spj.org/ethicscode.asp', kind: 'link' },
    { title: '3 новости, которые тебе понравились', why: 'как написаны', kind: 'good' },
    { title: 'Плохой заголовок', why: 'кликбейт, злость: и почему так нельзя', kind: 'bad' },
  ],
  bashir: [
    { title: 'Meta: стандарты рекламы', why: 'что запрещено в Instagram и Facebook', url: 'https://transparency.meta.com/policies/ad-standards/', kind: 'link' },
    { title: 'Reddit: правила контента', why: 'как отвечать, чтобы не забанили за рекламу', url: 'https://redditinc.com/policies/content-policy', kind: 'link' },
    { title: '3 твоих ответа людям', why: 'чтобы писать твоим голосом', kind: 'good' },
  ],
  muhtasib: [
    { title: 'Правила сообщества Living Muslim', why: 'наши правила, по ним и решаю', url: 'https://living-muslim.app/rules', kind: 'link' },
    { title: 'ЕС: закон о цифровых услугах (DSA)', why: 'что платформа обязана делать с жалобами', url: 'https://digital-strategy.ec.europa.eu/en/policies/digital-services-act-package', kind: 'link' },
    { title: 'Santa Clara Principles', why: 'честная модерация: объяснять и давать оспорить', url: 'https://santaclaraprinciples.org/', kind: 'link' },
    { title: 'Спорный случай, где ты решил иначе', why: 'и почему', kind: 'bad' },
  ],
  khadija: [
    { title: 'Как ты любишь получать сводки', why: 'что первым, что не присылать, длина', kind: 'text' },
    { title: 'Хорошая сводка', why: 'перешли ту, что понравилась', kind: 'good' },
  ],
  mentor: [
    { title: 'Сильная книга по одному направлению', why: 'питание, языки, привычки: он возьмёт из неё правила', kind: 'text' },
    { title: 'ВОЗ: здоровое питание', why: 'основа для «Питания»', url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet', kind: 'link' },
    { title: 'Хороший ответ человеку', why: 'какой тон и длина тебе нравятся', kind: 'good' },
  ],
  muallim: [
    { title: 'Книги экспертов для курсов', why: 'по ним он пишет уроки своими словами и называет источник', kind: 'text' },
    { title: 'Как устроен короткий урок', why: '5–7 минут, одна мысль, задание и 3 вопроса', kind: 'text' },
  ],
  kutubi: [
    { title: 'Правила полок', why: 'какие книги можно на общую полку, какие только тебе', kind: 'text' },
    { title: 'IslamHouse', why: 'свободные исламские книги с разрешением', url: 'https://islamhouse.com/ru/', kind: 'link' },
    { title: 'Project Gutenberg: что такое public domain', why: 'когда книгу можно раздавать', url: 'https://www.gutenberg.org/policy/permission.html', kind: 'link' },
  ],
  all: [
    { title: 'Living Muslim: главная страница', why: 'что мы делаем и для кого', url: 'https://living-muslim.app/', kind: 'link' },
    { title: 'Правила сообщества', why: 'общие для всех', url: 'https://living-muslim.app/rules', kind: 'link' },
    { title: 'Условия использования', why: 'что обещаем людям', url: 'https://living-muslim.app/terms', kind: 'link' },
    { title: 'Тон и слова Living Muslim', why: 'как мы говорим, каких слов избегаем', kind: 'text' },
    { title: 'Запретные темы', why: 'о чём команда не пишет никогда', kind: 'text' },
  ],
};

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  if (!t) throw new Error('auth');
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  const s = await r.text();
  return (s ? JSON.parse(s) : null) as T;
}

export const learnLoad = () => rpc<LnState | null>('lm_admin_learn_state');
export const learnDecide = (on: number[], no: number[], off: number[] = []) => rpc('lm_admin_learn_decide', { p_on: on, p_no: no, p_off: off });
export const learnRule = (id: number | null, agent: LnAgent, t: string, kind: 'do' | 'never' | '' = '') => rpc<number | null>('lm_admin_learn_rule', { p_id: id, p_agent: agent, p_t: t, p_kind: kind });
export const learnDoc = (id: number, act: 'del' | 'move', agent: LnAgent | '' = '') => rpc('lm_admin_learn_doc', { p_id: id, p_act: act, p_agent: agent });

export interface LnRead { ok?: boolean; id?: number; title?: string; summary?: string[]; rules?: { t: string; kind: string; page: number | '' }[]; doubt?: string; cost?: number; error?: string; say?: string }
async function serve(body: Record<string, unknown>): Promise<LnRead> {
  const t = await accessToken();
  if (!t) return { error: 'auth', say: 'Войди как владелец.' };
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'learn', ...body }) });
    const j = (await r.json().catch(() => ({ error: 'net' }))) as LnRead;
    if (r.status === 413) return { error: 'big', say: 'Файл слишком большой для одного раза. Раздели его на части.' };
    return j;
  } catch { return { error: 'net', say: 'Нет связи. Попробуй ещё раз.' }; }
}
export const learnAdd = (a: { agent: LnAgent; kind: LnKind; title?: string; src?: string; why?: string; text?: string; pages?: number }) => serve({ act: 'add', ...a });
export const learnReread = (id: number) => serve({ act: 'read', id });

// ---------- a file on the phone ----------

/** Up to about 1.5 million characters (a book of ~800 pages) go to the server. */
export const LN_MAX_CHARS = 1_500_000;
export const LN_ACCEPT = '.pdf,.docx,.txt,.md,.csv,.html,.htm,application/pdf,text/plain,text/markdown,text/html,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** The text of a file with «[стр. N]» marks for a PDF. Throws 'type', 'empty' (a scan without text) or 'big'. */
export async function learnFileText(f: File): Promise<{ text: string; pages: number }> {
  if (f.size > 40 * 1024 * 1024) throw new Error('big');
  const name = f.name.toLowerCase();
  let text = '', pages = 0;
  if (f.type === 'application/pdf' || name.endsWith('.pdf')) {
    const pdfjs = await loadPdf();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    try {
      pages = doc.numPages;
      for (let p = 1; p <= doc.numPages && text.length < LN_MAX_CHARS; p++) {
        const tc = await (await doc.getPage(p)).getTextContent();
        text += `\n[стр. ${p}]\n` + tc.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('');
      }
    } finally { await doc.destroy(); }
    if (text.replace(/\[стр\. \d+\]/g, '').replace(/\s+/g, '').length < 100) throw new Error('empty');
  } else if (name.endsWith('.docx') || f.type.includes('wordprocessingml')) {
    const xml = await openZip(new Uint8Array(await f.arrayBuffer())).text('word/document.xml');
    if (xml == null) throw new Error('type');
    text = xml.replace(/<\/w:p>/g, '\n\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  } else if (f.type.startsWith('text/') || /\.(txt|md|csv|html?)$/.test(name)) {
    text = await f.text();
    if (/\.html?$/.test(name) || f.type === 'text/html') text = new DOMParser().parseFromString(text, 'text/html').body?.innerText || text;
  } else throw new Error('type');
  text = text.trim();
  if (!text) throw new Error('empty');
  return { text: text.slice(0, LN_MAX_CHARS), pages };
}

// ---------- counts ----------

export function lnCounts(s: LnState | null, a: LnAgent) {
  const docs = (s?.docs ?? []).filter((d) => d.agent === a);
  const rules = (s?.rules ?? []).filter((r) => r.agent === a);
  return {
    docs: docs.length,
    on: rules.filter((r) => r.status === 'on').length,
    prop: rules.filter((r) => r.status === 'prop').length,
    used: docs.reduce((n, d) => n + (d.used || 0), 0),
  };
}

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};
export const lnN = (n: number, one: string, few: string, many: string) => `${n} ${plural(n, one, few, many)}`;
