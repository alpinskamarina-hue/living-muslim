// «Мухтасиб · модератор» (07.12.2026, mockup /mnt/project-files/muhtasib approved): data of «Штаб» → Мухтасиб
// (supabase/muhtasib.sql) and his server action «Проверить сейчас» (api/ask.js op 'muhtasib' → api/_muhtasib.js).
// He hides and marks; blocking, deletion, «проверен» and «фейк» are only the owner's tap. The person always learns why.
import { accessToken } from './auth';
import { cloudMe, cloudRpc } from './cloud';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

export type MhSrc = 'chat' | 'dm' | 'story' | 'cpost' | 'upost' | 'dua' | 'post' | 'nikah_rep' | 'guide_rep' | 'nikah' | 'guide' | 'teach' | 'halal';
export type MhQueue = 'reports' | 'nikah' | 'guides' | 'halal' | 'posts';
export const MH_QUEUE: Record<MhSrc, MhQueue> = {
  chat: 'reports', dm: 'reports', story: 'reports', cpost: 'reports', upost: 'reports', dua: 'reports', nikah_rep: 'reports', guide_rep: 'reports',
  post: 'posts', nikah: 'nikah', guide: 'guides', teach: 'guides', halal: 'halal',
};
export const MH_QUEUES: { k: MhQueue; t: string; s: string; ic: string }[] = [
  { k: 'reports', t: 'Жалобы', s: 'круги, личные, посты, сторис, дуа', ic: '⚑' },
  { k: 'nikah', t: 'Анкеты Никаха', s: 'фото, контакты в обход вали, фейки', ic: '♡' },
  { k: 'guides', t: 'Гиды и учителя', s: 'документы; «проверен» ставишь ты', ic: '✓' },
  { k: 'halal', t: 'Халяль-знаки', s: 'знаки сертификатов и состав', ic: '☪' },
  { k: 'posts', t: 'Посты и открытые круги', s: 'ссылки-ловушки, сборы денег, реклама', ic: '✎' },
];
export const MH_WHERE: Record<MhSrc, string> = {
  chat: 'сообщение в круге', dm: 'личные сообщения', story: 'сторис', cpost: 'пост круга', upost: 'пост в Ленте', dua: 'общие дуа', post: 'новый пост',
  nikah_rep: 'жалоба на анкету никаха', guide_rep: 'жалоба на гида', nikah: 'анкета никаха', guide: 'гид умры', teach: 'учительница для сестёр', halal: 'халяль-знак',
};
export const MH_LABEL: Record<string, [string, string]> = {
  spam: ['спам', 'post'], rude: ['грубость', 'bug'], danger: ['угроза', 'bug'], scam: ['мошенничество', 'bug'], child: ['ребёнок', 'bug'], sexual: ['непристойное', 'bug'],
  false: ['ложная жалоба', 'look'], other: ['другое', 'look'], contact: ['контакты', 'look'], fake: ['похоже на фейк', 'bug'], photo: ['фото', 'look'], docs: ['документы', 'look'],
  sign_ok: ['знак', 'post'], sign_doubt: ['спорно', 'look'], ok: ['чисто', 'post'],
};
export const MH_ACT: Record<string, string> = {
  warn: 'Предупредить', mute7: 'Запрет писать 7 дней', ban: 'Блок навсегда', ban_del: 'Блок + удалить', del: 'Удалить', restore: 'Вернуть', false: 'Жалоба ложная',
  ok: 'Одобрить', fix: 'Вернуть на правку', fake: 'Не показывать (фейк)', verify: '✓ Поставить «проверен»', reject: 'Отказать', ask: 'Попросить документ',
  sign_ok: 'Знак настоящий', sign_no: 'Не знак', later: 'Потом',
};
/** What the owner may press for a case, the first is the main one. */
export function mhActs(x: MhItem): string[] {
  if (x.src === 'nikah') return ['fake', 'fix', 'ok'];
  if (x.src === 'guide' || x.src === 'teach') return ['verify', 'ask', 'reject'];
  if (x.src === 'halal') return ['sign_ok', 'sign_no'];
  const all = ['mute7', 'warn', 'restore', 'ban'];
  if (x.label === 'scam' || x.label === 'child' || x.label === 'danger' || x.label === 'spam') return ['ban_del', 'mute7', 'restore', 'warn'];
  if (x.label === 'false') return ['false', 'warn'];
  return all;
}

export interface MhCheck { ok: 'yes' | 'no' | 'unsure'; t: string }
export interface MhAround { w: 'author' | 'reporter' | 'other'; g: string; t: string; me: boolean }
export interface MhItem {
  id: number; src: MhSrc; ref: string; who: string | null; by_uid: string | null; label: string; sev: 'urgent' | 'wait' | 'auto'; status: 'wait' | 'done' | 'auto';
  did: string; note: string; propose: string; fix: string; decision: string | null; decided: string | null; created: string;
  ctx: {
    t?: string; reason?: string; n?: number; past?: number; circle?: string; around?: MhAround[]; checks?: MhCheck[]; g?: string; flags?: string[]; links?: string[];
    name?: string; kind?: string; place?: string; until?: string; subjects?: string[]; ref_person?: string; signs?: number; body?: string; bad?: string[];
    data?: { age?: unknown; city?: string; country?: string }; photo?: string; later?: string;
    /** Никах: a person of the team decides (desk), the owner chose «Ко мне» (me). Absent: the owner's. */
    who?: 'desk' | 'me';
  };
  who_nick?: string; who_g?: string; by_g?: string; reports?: number; muted?: string | null; pic?: string | null;
}
/** An application he has not looked at yet, and what is kept inside a queue (supabase/teachers-desk.sql). */
export interface MhFresh { src: 'teach' | 'guide'; uid: string; name: string; nick: string | null; g: string | null; created: string; subjects: string[]; has_ref: boolean }
export interface MhKeptRow extends Omit<MhLog, 'sev'> { name: string; nick: string | null }
export interface MhGuideRow { uid: string; name: string; nick: string | null; kind: string; place: string; status: 'pending' | 'ok' | 'no'; paused: boolean; lic_until: string; decided: string | null; created: string }
export interface MhKept { log: MhKeptRow[]; guides: MhGuideRow[] }
export interface MhLog { id: number; src: MhSrc; label: string; sev: string; status: string; did: string; note: string; decision: string | null; decided: string | null; created: string; t: string }
export interface MhRule { id: string; t: string; on?: boolean; at: string; from?: string }
export interface MhProp { id: string; at: string; src: MhSrc; label: string; act: string }
export interface MhCfg {
  hired?: boolean; off?: boolean; limit?: number;
  auto?: { spam?: boolean; nikah?: boolean; halal?: boolean; falsep?: boolean };
  rules?: MhRule[]; props?: MhProp[]; props_no?: string[];
  /** Nikah profiles (10.12.2026): the rules «можно / нельзя / к Ильгизу» and how he decides. */
  nk_rules?: NkRules; nk_mode?: 'ask' | 'report' | 'silent';
  /** Who decides in Никах (26.12.2026, supabase/nikah-desk2.sql): Мухтасиб, a person of the team, the owner. */
  nk_who?: import('./nkDesk').NkWho;
}
export interface NkRules { yes: string[]; no: string[]; owner: string[] }
/** The start rules of nikah profiles; the same list is in api/_muhtasibBase.js NK_RULES. */
export const NK_RULES: NkRules = {
  yes: [
    'Анкета заполнена: возраст 18+, город, намаз, кого ищу',
    'Текст своими словами, вежливо, о вере, семье, характере',
    'Имя без фамилии; нет фото или фото одного настоящего человека в скромной одежде',
    'Готовность ко второму браку, переезду, дети от прошлого брака',
  ],
  no: [
    'Контакты: телефон, почта, ник, WhatsApp, Telegram, Instagram, ссылки',
    'Фамилия, точный адрес, место работы с названием',
    'Деньги: «ищу спонсора», просьбы о помощи, реклама, услуги свах',
    'Намёки на харам, непристойные слова, «временный брак»',
    'Грубость, насмешки над народами и мазхабами',
    'Фото: не человек, несколько людей, картинка из интернета, откровенная одежда',
    'Пустая анкета или набор букв',
  ],
  owner: [
    'Похоже на фейк: фото на другой анкете, пол не совпадает',
    'На фото ребёнок или возраст меньше 18 (срочно, даже ночью)',
    'Третья правка подряд не помогла',
    'Человек нажал «Не согласен»',
    'Спорный вопрос фикха или Мухтасиб не уверен',
  ],
};
export const nkRulesOf = (c?: MhCfg): NkRules => ({
  yes: c?.nk_rules?.yes ?? NK_RULES.yes, no: c?.nk_rules?.no ?? NK_RULES.no, owner: c?.nk_rules?.owner ?? NK_RULES.owner,
});
/** «Анкеты» in his room (supabase/nikah-mh.sql lm_mh_nikah). */
export interface MhNkRow {
  id: number; status: 'wait' | 'done' | 'auto'; did: string; decision: string | null; label: string; sev: string; note: string; fix: string; propose: string;
  created: string; rechk: boolean; g: string | null; age: string | null; city: string | null; name: string | null; t: string;
}
export interface MhNk { ok: number; fix: number; owner: number; queue: number; rechk: number; shown: number; avg_min: number | null; list: MhNkRow[] }
export interface MhAppeal { id: number; kind: string; ru: string; appeal: string; at: string; item: number; nick: string | null; src: MhSrc | null }
export interface MhState {
  cfg: MhCfg;
  fresh?: MhFresh[];
  st: { last?: string; err?: string; spent?: { m: string; usd: number } };
  wait: MhItem[]; log: MhLog[]; appeals: MhAppeal[];
  mutes: { uid: string; until: string; why: string; nick: string | null }[];
  day: { seen: number; auto: number; hidden: number; closed: number; wait: number; by: Partial<Record<MhSrc, number>> } | null;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}
export async function mhOp<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { error?: string }> {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'muhtasib', ...body }) });
  return r.json().catch(() => ({ error: 'net' }));
}

export const mhLoad = async (days = 7): Promise<MhState | null> => {
  const [s, fresh] = await Promise.all([rpc<MhState | null>('lm_mh_state', { p_days: days }), rpc<MhFresh[] | null>('lm_mh_fresh').catch(() => null)]);
  return s && { ...s, fresh: fresh ?? [] };
};
/** Decided cases of one queue, for its tile; null before the SQL. */
export const mhKept = (q: MhQueue) => rpc<MhKept | null>('lm_mh_kept', { p_srcs: (Object.keys(MH_QUEUE) as MhSrc[]).filter((k) => MH_QUEUE[k] === q) }).catch(() => null);
/** Decide an application before Мухтасиб has read it. */
export const teacherDecide = (uid: string, ok: boolean) => rpc<boolean>('lm_admin_teacher_set', { p_uid: uid, p_ok: ok });
/** The photo of the document: only teachers and guides, only on a tap. */
export async function docPhotos(src: string, uid: string): Promise<string[]> {
  if (src === 'teach') return [(await rpc<{ uid: string; proof: string }[] | null>('lm_admin_teachers'))?.find((x) => x.uid === uid)?.proof ?? ''].filter(Boolean);
  const g = (await rpc<{ uid: string; diploma_photo?: string; license_photo?: string }[] | null>('lm_guide_queue'))?.find((x) => x.uid === uid);
  return [g?.diploma_photo, g?.license_photo].filter(Boolean).map((b) => `data:image/jpeg;base64,${b}`);
}
/** What a teacher teaches, in Russian for the Штаб. */
export const TEACH_RU: Record<string, string> = { tajwid: 'таджвид', hifz: 'хифз', arabic: 'арабский', new: 'основы для новых', fiqh: 'фикх для сестёр', kids: 'для детей' };
export const mhCfgSet = (c: MhCfg) => rpc<MhCfg>('lm_mh_cfg_set', { p_cfg: c });
export const mhDecide = (id: number, act: string, note = '') => rpc<{ ok?: boolean; error?: string }>('lm_mh_decide', { p_id: id, p_act: act, p_note: note });
export const mhNikah = (days = 7) => rpc<MhNk | null>('lm_mh_nikah', { p_days: days });
export const mhAppealAnswer = (id: number, ok: boolean, text = '') => rpc<boolean>('lm_mh_appeal_answer', { p_id: id, p_ok: ok, p_text: text });

/** Cases that wait for the owner (not «Потом» in the last 12 hours; what a person of the team decides comes after 24 hours without an answer), urgent first. */
export const mhWaiting = (s: MhState | null) => (s?.cfg?.hired ? (s.wait || []).filter((x) => (!x.ctx?.later || Date.now() - Date.parse(x.ctx.later) > 12 * 3600000)
  && !(x.ctx?.who === 'desk' && x.sev !== 'urgent' && Date.now() - Date.parse(x.created) < 24 * 3600000)) : []);
/** Skill proposals the owner has not answered. */
export const mhPropsNew = (s: MhState | null) => {
  if (!s?.cfg?.hired) return [];
  const no = new Set(s.cfg.props_no || []);
  const have = new Set((s.cfg.rules || []).map((r) => r.from));
  return (s.cfg.props || []).filter((p) => !no.has(p.id) && !have.has(p.id));
};
export const mhPropText = (p: MhProp) => `${MH_WHERE[p.src] ? `${MH_WHERE[p.src][0].toUpperCase()}${MH_WHERE[p.src].slice(1)}` : 'Случай'}, «${MH_LABEL[p.label]?.[0] ?? p.label}»: сразу предлагать «${MH_ACT[p.act] ?? p.act}»`;

// ---------- the person: notices with the reason and «Не согласен» ----------
export interface MhNotice { id: number; kind: string; ru: string; en: string; at: string; can_appeal: boolean; appeal_st: '' | 'wait' | 'ok' | 'no' }
const me = () => { const m = cloudMe(); return { p_uid: m?.uid ?? null, p_token: m?.token ?? null }; };
export async function mhMine(): Promise<{ notices: MhNotice[]; muted: string | null } | null> {
  if (!cloudMe()) return null;
  return cloudRpc<{ notices: MhNotice[]; muted: string | null } | null>('lm_mh_my', me()).catch(() => null);
}
export const mhSeen = (id: number) => cloudRpc<boolean>('lm_mh_seen', { ...me(), p_id: id }).catch(() => false);
export const mhAppeal = (id: number, text: string) => cloudRpc<boolean>('lm_mh_appeal', { ...me(), p_id: id, p_text: text });
export const mhUnmute = (uid: string) => rpc<boolean>('lm_mh_unmute', { p_uid: uid });
