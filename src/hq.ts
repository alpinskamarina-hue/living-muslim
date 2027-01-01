// «Для владельца» → «Штаб» (06.12.2026). The owner's team of AI assistants in one place:
// «Решить» (everything that waits for him, from every assistant), «Команда» (each assistant, its room and its trust
// rules), «Спросить» (one chat with the whole team, api/ask.js op 'hq') and «Вручную» (the old manual screens).
//
// HOW TO ADD AN ASSISTANT: add one entry to AGENTS (id, name, role, face, the manual screens it now watches) and,
// in src/components/OwnerHQ.tsx, its room (ROOMS), its cards for «Решить» (inbox loader) and its rules (RULES).
// Until it is built, an entry with `soon: true` shows as an idea in «Команда» and groups its screens in «Вручную».
import { accessToken } from './auth';
import { halalQueue } from './halalCloud';
import { guideQueue, guideReports } from './guides';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

/** The old tabs of «Для владельца»; each one is now a tile in «Вручную». */
export type ManualKey = 'stats' | 'sections' | 'services' | 'courses' | 'reports' | 'halal' | 'guides' | 'open' | 'teach' | 'founders' | 'sadaqa' | 'nikah' | 'blog' | 'pay' | 'reviews';
/** The screens themselves; hide = people already shown above (only «Учителя» uses it). */
export type HqScreens = Record<ManualKey, (hide?: string[]) => import('react').ReactNode>;
export const MANUAL: Record<ManualKey, [string, string]> = {
  stats: ['Аналитика', 'посещения, откуда, почты'],
  sections: ['Разделы', 'что открывают и делают'],
  services: ['Сервисы', 'страницы, «Поделиться», GA'],
  reviews: ['Отзывы о сервисах', 'ответить, спорные, все'],
  blog: ['Комментарии блога', 'одобрить или скрыть'],
  open: ['Открытые круги', 'проверка, посты, дуа'],
  reports: ['Жалобы', 'сообщения, сторис, личка'],
  nikah: ['Никах', 'жалобы на анкеты'],
  guides: ['Гиды', 'заявки и жалобы'],
  teach: ['Учителя', 'проверка сестёр'],
  halal: ['Халяль', 'знаки на проверку'],
  founders: ['Основатели', 'взносы'],
  sadaqa: ['Садака', 'фонды'],
  pay: ['Оплаты', 'крипта: тарифы и статусы'],
  courses: ['Курсы', 'видео и порядок'],
};

export type AgentId = 'khadija' | 'hakim' | 'katiba' | 'fb' | 'amin' | 'muhtasib' | 'khazin' | 'khabar' | 'bashir' | 'safir' | 'kutubi' | 'muallim' | 'mentor' | 'rashid';
export interface Agent {
  id: AgentId;
  name: string;
  role: string;
  /** What it does by itself, one line for «Команда». */
  does: string;
  manual: ManualKey[];
  /** Not built yet: an idea shown in «Команда»; its screens stay manual. */
  soon?: boolean;
  letter?: string;
}

export const AGENTS: Agent[] = [
  // Хадиджа = the owner's own assistant and the secretary of the team since 07.12.2026 (src/khadija.ts, api/_khadija.js,
  // supabase/khadija.sql): every push of the team goes through her; two digests a day, the urgent at once.
  { id: 'khadija', name: 'Хадиджа', role: 'Твоя помощница и секретарша команды', does: 'Собирает всё от команды: сводка утром и вечером, срочное сразу', manual: [] },
  { id: 'hakim', name: 'Хаким', role: 'Технический директор', does: 'Проверяет сервисы каждые 15 минут, утром сводка', manual: ['stats', 'sections', 'services'] },
  { id: 'katiba', name: 'Марьям Катиба', role: 'Ведёт главный круг и блог', does: 'Утром черновики постов, статьи на утверждение', manual: ['blog', 'open', 'courses'] },
  { id: 'fb', name: 'Обращения', role: 'Юсуф и Марьям приносят от людей', does: 'Жалобы, вопросы и идеи; Хаким сверяет с ошибками', manual: [] },
  // Амин = the company mail since 06.12.2026 (src/amin.ts, components/AdminAmin.tsx, api/_amin.js, supabase/amin.sql).
  { id: 'amin', name: 'Амин', role: 'Почта admin@ и hello@', does: 'Разбирает почту каждые 15 минут, пишет черновики ответов', manual: [] },
  // Хабар = Living Muslim News since 06.12.2026 (src/khabar.ts, components/AdminKhabar.tsx, api/_khabar.js, supabase/khabar.sql).
  { id: 'khabar', name: 'Хабар', role: 'Новости уммы', does: 'Читает новостные ленты каждые 4 часа, приносит новости на проверку', manual: [] },
  // Башир = маркетолог since 06.12.2026 (src/bashir.ts, components/AdminBashir.tsx, api/_bashir.js, supabase/bashir.sql).
  { id: 'bashir', name: 'Башир', role: 'Маркетолог', does: 'Ищет вопросы в соцсетях и блогах, пишет ответы твоим голосом', manual: [] },
  // Сафир = соцсети since 08.12.2026 (src/safir.ts, components/AdminSafir.tsx, api/_safir.js, supabase/safir.sql).
  { id: 'safir', name: 'Сафир', role: 'Соцсети', does: 'Ролики и посты для Instagram, YouTube Shorts и Telegram по твоему «Опубликовать»', manual: [] },
  // Кутуби = библиотекарь since 09.12.2026 (src/kutubi.ts, components/AdminKutubi.tsx, api/_kutubi.js, supabase/kutubi.sql).
  { id: 'kutubi', name: 'Кутуби', role: 'Библиотекарь: книги', does: 'Принимает книги из твоего Telegram, ищет свободные в открытых библиотеках, проверяет права', manual: [] },
  // Муаллим = учитель since 13.12.2026 (src/muallim.ts, components/AdminMuallim.tsx, api/_muallim.js, supabase/muallim.sql).
  { id: 'muallim', name: 'Муаллим', role: 'Учитель: свои видеокурсы', does: 'Делает короткие видеокурсы по книгам и видео экспертов: уроки, голос, картинки, видео. На сайт только после твоего «Опубликовать»', manual: [] },
  // Наставник = the personal helper of people for all services, in the team since 30.12.2026 (api/_mentor.js, api/_mentor_check.js, supabase/mentor.sql).
  // Хадиджа checks its answers, Хаким its work; it writes to people, so it has no pause here.
  { id: 'mentor', name: 'Наставник', role: 'Личный помощник людей по сервисам', does: 'Ведёт план человека каждый день; Хадиджа проверяет ответы, Хаким следит, что всё работает', manual: [] },
  // Рашид = SEO и GEO since 07.12.2026 (src/rashid.ts, components/AdminRashid.tsx, api/_rashid.js, supabase/rashid.sql).
  { id: 'rashid', name: 'Рашид', role: 'SEO и GEO', does: 'Следит, чтобы нас находили в Google и в ИИ-поиске; проверяет статьи до выхода', manual: [] },
  // Мухтасиб = модератор since 07.12.2026 (src/muhtasib.ts, components/AdminMuhtasib.tsx, api/_muhtasib.js, supabase/muhtasib.sql):
  // complaints, nikah profiles, guides and teachers, halal signs, new posts. Hides and marks; punishes only the owner.
  { id: 'muhtasib', name: 'Мухтасиб', role: 'Модератор: жалобы, Никах, гиды, халяль, посты', does: 'Смотрит жалобы и анкеты каждые 5 минут, сам только скрывает и помечает', manual: ['reviews', 'reports', 'nikah', 'guides', 'teach', 'halal'] },
  // Хазин = вся касса since 06.12.2026 (src/khazin.ts, components/AdminKhazin.tsx, api/_khazin.js, supabase/khazin.sql):
  // payments in, spending on services out (Хаким's «Оплаты» moved here), the export for the accountant.
  { id: 'khazin', name: 'Хазин', role: 'Казначей: оплаты и расходы', does: 'Проверяет оплаты каждые 15 минут, ловит недоплаты, сводка', manual: ['pay', 'founders', 'sadaqa'] },
];
export const agentOf = (id: AgentId) => AGENTS.find((a) => a.id === id)!;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const t = await accessToken();
  if (!t) return null;
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()) as T;
}

const n = async (p: Promise<number>) => { try { return await p; } catch { return 0; } };
const len = (x: unknown[] | null | undefined) => (Array.isArray(x) ? x.length : 0);

/** How many things wait on each manual screen (same rules as the screens themselves). A screen whose SQL is not run counts 0. */
export async function manualCounts(): Promise<Partial<Record<ManualKey, number>>> {
  type Del = { deleted?: boolean }[];
  const [chat, story, dm, nikah, gq, gr, teach, halal, blog, open, posts] = await Promise.all([
    n(rpc<Del>('lm_chat_reports').then((r) => (r ?? []).filter((x) => !x.deleted).length)),
    n(rpc<Del>('lm_story_reports').then((r) => (r ?? []).filter((x) => !x.deleted).length)),
    n(rpc<{ done: boolean }[]>('lm_admin_dm_reports').then((r) => (r ?? []).filter((x) => !x.done).length)),
    n(rpc<{ reports: unknown[] }>('lm_admin_nikah').then((r) => len(r?.reports))),
    n(guideQueue().then(len)),
    n(guideReports().then(len)),
    n(rpc<{ status: string }[]>('lm_admin_teachers').then((r) => (r ?? []).filter((x) => x.status === 'pending').length)),
    n(halalQueue().then(len)),
    n(rpc<{ status: string }[]>('lm_blog_comments_admin').then((r) => (r ?? []).filter((x) => x.status === 'wait').length)),
    n(rpc<{ circles: { wants_all: boolean; verified: boolean }[]; dua: { reports: number; hidden: boolean }[] }>('lm_admin_open')
      .then((r) => (r?.circles ?? []).filter((c) => c.wants_all && !c.verified).length + (r?.dua ?? []).filter((x) => x.reports > 0 && !x.hidden).length)),
    n(rpc<{ reports: number; hidden: boolean }[]>('lm_admin_posts').then((r) => (r ?? []).filter((x) => x.reports > 0 && !x.hidden).length)),
  ]);
  return { reports: chat + story + dm, nikah, guides: gq + gr, teach, halal, blog, open: open + posts };
}
