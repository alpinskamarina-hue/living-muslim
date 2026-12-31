// Башир · «Площадки» (31.12.2026, mockup /mnt/project-files/bashir-places approved): catalogues and communities where the
// owner may tell about the app. First the rules, then he posts it himself, then the day and the link are written down.
// Kept in cfg.places of Башир (supabase/bashir.sql, no new SQL). Nothing is posted by the app.
import { bashirCfgSet, bashirLoad, type BashirState } from './bashir';

export type BpKind = 'cat' | 'com';
export interface BpMark {
  /** the day he read the rules */ read?: string;
  /** live = our page or post is there, sent = waits for their check */ st?: 'live' | 'sent';
  at?: string; url?: string; where?: string;
  /** a place he added himself */ n?: string; kind?: BpKind; rules?: string;
}
export interface BpPlace extends BpMark { k: string; n: string; kind: BpKind; sub: string; tip?: string; rules: string; go: string; own?: boolean }

// The addresses were found by search on 31.12.2026; the rules themselves are read by the owner on their page.
const BASE: (Omit<BpPlace, keyof BpMark> & BpMark & { n: string; kind: BpKind; rules: string })[] = [
  { k: 'ph', n: 'Product Hunt', kind: 'cat', sub: 'Каталог новых приложений', tip: 'Просить голоса и писать от имени компании нельзя, только от себя.',
    rules: 'https://help.producthunt.com/en/articles/3615694-community-guidelines', go: 'https://www.producthunt.com/products/living-muslim', st: 'live', at: '2026-12-16', url: 'https://www.producthunt.com/products/living-muslim' },
  { k: 'at', n: 'AlternativeTo', kind: 'cat', sub: 'Каталог «чем заменить приложение»', tip: 'Каждое приложение они проверяют сами.',
    rules: 'https://alternativeto.net/faq', go: 'https://alternativeto.net/', st: 'sent', at: '2026-12-08' },
  { k: 'sh', n: 'SaaSHub', kind: 'cat', sub: 'Каталог программ и сервисов', tip: 'Заполнить форму должен человек. Укажи 2–3 похожих приложения, без них заявка ждёт дольше. Почту ставь hello@living-muslim.app, так проверяют быстрее.',
    rules: 'https://www.saashub.com/services/submit', go: 'https://www.saashub.com/services/submit' },
  { k: 'mm', n: 'Muslamic Makers', kind: 'com', sub: 'Мусульмане, которые делают приложения. Вход по анкете', tip: 'Правила стоят в самой анкете. Сначала познакомься с людьми, о приложении потом.',
    rules: 'https://docs.google.com/forms/d/e/1FAIpQLScd5TtrzggZuzgLrqWtqDatTvdy5cSP0V1l3JyQ5FCbnMiQDA/viewform', go: 'https://docs.google.com/forms/d/e/1FAIpQLScd5TtrzggZuzgLrqWtqDatTvdy5cSP0V1l3JyQ5FCbnMiQDA/viewform' },
  { k: 'mp', n: 'Muslim Professionals', kind: 'com', sub: 'Мусульмане-специалисты. О своём только в отдельном канале', tip: 'О своём приложении пиши только в канале, который для этого отведён.',
    rules: 'https://mp-guidelines.pages.dev', go: 'https://mp-guidelines.pages.dev' },
];

/** The approved description («Стратегия» 5.1). */
export const BP_TEXT = 'Living Muslim is a free app for Muslims in English and Russian: prayer times, qibla, Quran, adhkar, habits, Ramadan, Umrah, circles with friends and meeting for marriage.';
export const BP_TEXT_RU = 'Living Muslim: бесплатное приложение для мусульман на русском и английском. Время намаза, кибла, Коран, азкары, привычки, Рамадан, умра, круги с друзьями и знакомства для никаха.';

/** What he typed → a web address, or '' when it is not one. */
export const bpUrl = (s: string) => {
  const t = s.trim();
  if (!t || /\s/.test(t)) return '';
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
};
export const bpShort = (u: string) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
export const bpToday = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Marks = Record<string, BpMark>;
/** The list: the ready places with his marks on top, then his own ones. */
export const bpList = (s: BashirState | null): BpPlace[] => {
  const m: Marks = s?.cfg?.places ?? {};
  const own = Object.entries(m).filter(([k, x]) => k.startsWith('x') && x?.n).map(([k, x]) => ({ sub: x.rules ? bpShort(x.rules) : '', go: x.rules || '', ...x, k, n: x.n!, kind: x.kind === 'com' ? 'com' as const : 'cat' as const, rules: x.rules || '', own: true }));
  return [...BASE.map((b) => ({ ...b, ...(m[b.k] ?? {}), k: b.k, n: b.n, kind: b.kind, rules: b.rules })), ...own];
};

/** Change one place. The list is read again first: another phone may have written to it. null = remove a place of his own. */
export async function bpSave(k: string, patch: BpMark | null) {
  const s = await bashirLoad(7);
  if (!s) throw new Error('net');
  const places: Marks = { ...(s.cfg.places ?? {}) };
  if (patch === null) delete places[k];
  else places[k] = { ...(places[k] ?? {}), ...patch };
  await bashirCfgSet({ places });
}
