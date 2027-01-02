// A person's profile others can open, «Сейчас ищу» and asks to get in touch (supabase/intents.sql).
import { useEffect, useState } from 'react';
import { isCloud, meRpc, serverHas, cloudMe, addCircleQuiet, myCircles, type CircleRef } from './cloud';
import type { AvatarPick } from './avatar';
import { _t } from './i18n';
import { keepWishes, wishesChanged, wishesFresh } from './seekHelp';

export type IntentKind = 'umrah' | 'nikah' | 'job' | 'biz' | 'study' | 'home' | 'ride' | 'advice' | 'help';
export type AskKind = 'hi' | 'umrah' | 'job' | 'biz' | 'study' | 'home' | 'ride' | 'advice' | 'help' | 'meet' | 'question' | 'learn' | 'dua' | 'other';
/** ищу / могу помочь (10.12, supabase/seek.sql) */
export type Side = 'seek' | 'help';
/** who sees: my circles / my city / all brothers (or sisters) */
export type Scope = 'circles' | 'city' | 'all';
export interface Intent { kind: IntentKind; mode: string; title: string; note: string; vis: 'circles' | 'all'; updated: string; until: string; side?: Side; scope?: Scope; hidden?: boolean; checked?: boolean; days?: number }
export interface Person {
  uid: string; name: string; nick: string | null; bio: string; avatar: AvatarPick; color: string; gender: string; city: string; since: string; photo: string;
  shared: string[]; intents: Intent[]; can: Partial<Record<AskKind, string>>; asked: boolean; chat: string | null; helped?: number;
}
export interface FeedItem { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; gender: string; city: string; photo: string; code: string | null; kind: IntentKind; mode: string; title: string; note: string; updated: string; side?: Side; scope?: Scope; resp?: number; tips?: number; match?: boolean; asked?: boolean }
/** A tip («Подсказать») or thanks («Нашёл ✓») addressed to me. */
export interface SeekNote { id: number; kind: 'tip' | 'thanks'; ikind: IntentKind; title: string; created: string; from: { uid: string; name: string; color: string; avatar: AvatarPick; photo: string }; owner: { uid: string; name: string; color: string; avatar: AvatarPick; photo: string }; req: { mode: string; title: string; note: string; side: Side } | null }
export interface SeekFeed { scope: Scope; city: string; gender: string; young: boolean; items: FeedItem[]; mine: Intent[]; notes: SeekNote[]; stats: Record<string, number> }
export interface MineItem extends Intent { views: number; people: { uid: string; name: string; color: string; avatar: AvatarPick; how: 'ask' | 'tip'; via: string | null }[] }
export interface Ask { id: string; kind: AskKind; note: string; created: string; from: { uid: string; name: string; nick: string | null; color: string; avatar: AvatarPick; city: string; photo: string; since?: string; shared?: string[] } }

interface Mode { id: string; label: string; tag: string; btn: string }
export interface IntentMeta { ic: string; label: string; sub: string; cls: string; modes: Mode[]; ph: string; ph2: string; help?: { tag: string; btn: string; ph: string } }
export const INTENTS: Record<IntentKind, IntentMeta> = {
  umrah: { ic: '🕋', label: _t("Умра"), sub: _t("Еду на умру или собираю группу"), cls: 'u', ph: _t("Когда и откуда, например: 12–20 марта из Казани"), ph2: _t("Например: ищем ещё двоих братьев"),
    modes: [{ id: 'go', label: _t("Еду"), tag: _t("Едет на умру"), btn: _t("Хочу с вами") }, { id: 'group', label: _t("Собираю группу"), tag: _t("Собирает группу на умру"), btn: _t("Хочу с вами") }],
    help: { tag: _t("Поможет с умрой"), btn: _t("Спросить"), ph: _t("Чем, например: был 3 раза, подскажу с визой и отелем") } },
  nikah: { ic: '💍', label: _t("Никах"), sub: _t("В профиле только значок. Анкета, вали и знакомство идут через раздел «Никах»"), cls: 'n', ph: '', ph2: '',
    modes: [{ id: '', label: '', tag: _t("Ищет никах"), btn: '' }] },
  job: { ic: '💼', label: _t("Работа"), sub: _t("Ищу работу или нанимаю людей"), cls: 'j', ph: _t("Кем, например: дизайнер интерфейсов"), ph2: _t("Опыт, где: удалённо, Казань, с января"),
    modes: [{ id: 'seek', label: _t("Ищу работу"), tag: _t("Ищет работу"), btn: _t("Есть предложение") }, { id: 'hire', label: _t("Нанимаю"), tag: _t("Нанимает"), btn: _t("Откликнуться") }, { id: 'part', label: _t("Подработка"), tag: _t("Ищет подработку"), btn: _t("Есть подработка") }],
    help: { tag: _t("Поможет с работой"), btn: _t("Попросить"), ph: _t("Чем, например: посмотрю резюме, знаю вакансии в IT") } },
  biz: { ic: '🚀', label: _t("Бизнес и стартап"), sub: _t("Свой проект, кофаундер или помощь другим"), cls: 'b', ph: _t("Проект, например: халяль-кофейня в Казани"), ph2: _t("Кого ищу, например: партнёра с опытом в общепите"),
    modes: [{ id: 'partner', label: _t("Ищу партнёра"), tag: _t("Ищет партнёра"), btn: _t("Связаться") }, { id: 'invest', label: _t("Ищу инвестора"), tag: _t("Ищет инвестора"), btn: _t("Связаться") }, { id: 'clients', label: _t("Ищу клиентов"), tag: _t("Ищет клиентов"), btn: _t("Связаться") }, { id: 'share', label: _t("Делюсь опытом"), tag: _t("Делится опытом"), btn: _t("Спросить совета") }, { id: 'cofounder', label: _t("Ищу кофаундера"), tag: _t("Ищет кофаундера"), btn: _t("Хочу в команду") }, { id: 'join', label: _t("Хочу в стартап"), tag: _t("Хочет в стартап"), btn: _t("Позвать в команду") }],
    help: { tag: _t("Поможет с бизнесом"), btn: _t("Спросить совета"), ph: _t("Чем, например: регистрация фирмы, бухгалтерия") } },
  study: { ic: '🎓', label: _t("Учёба"), sub: _t("Ищу напарника для Корана, арабского или курса"), cls: 's', ph: _t("Что учу, например: арабский по дням, A1"), ph2: _t("Например: 15 минут в день, после Иши"),
    modes: [{ id: 'quran', label: _t("Коран"), tag: _t("Учит Коран"), btn: _t("Учиться вместе") }, { id: 'arabic', label: _t("Арабский"), tag: _t("Учит арабский"), btn: _t("Учиться вместе") }, { id: 'other', label: _t("Другое"), tag: _t("Ищет напарника по учёбе"), btn: _t("Учиться вместе") }],
    help: { tag: _t("Поможет с учёбой"), btn: _t("Попросить"), ph: _t("Чем, например: объясню таджвид, проверю арабский") } },
  home: { ic: '🏠', label: _t("Жильё"), sub: _t("Ищу комнату или квартиру, или сдаю"), cls: 'h', ph: _t("Что и где, например: комната рядом с мечетью, с февраля"), ph2: _t("Например: один, без вредных привычек, до 600 €"),
    modes: [{ id: 'rent', label: _t("Ищу жильё"), tag: _t("Ищет жильё"), btn: _t("Помочь") }, { id: 'mate', label: _t("Ищу соседа"), tag: _t("Ищет соседа"), btn: _t("Написать") }, { id: 'let', label: _t("Сдаю"), tag: _t("Сдаёт жильё"), btn: _t("Написать") }],
    help: { tag: _t("Поможет с жильём"), btn: _t("Попросить"), ph: _t("Например: знаю хозяев, подскажу район") } },
  ride: { ic: '🚗', label: _t("Попутчик"), sub: _t("Еду и ищу попутчика, или ищу, с кем поехать"), cls: 'r', ph: _t("Куда и когда, например: в Брюссель в пятницу"), ph2: _t("Например: есть 2 места, бензин пополам"),
    modes: [{ id: 'drive', label: _t("Еду, есть места"), tag: _t("Едет, есть места"), btn: _t("Поехать с ним") }, { id: 'need', label: _t("Ищу, с кем поехать"), tag: _t("Ищет попутчика"), btn: _t("Могу подвезти") }],
    help: { tag: _t("Подвезёт"), btn: _t("Попросить"), ph: _t("Например: часто езжу в Утрехт по субботам") } },
  advice: { ic: '❓', label: _t("Совет"), sub: _t("Нужен совет: документы, учёба, врач, переезд"), cls: 'a', ph: _t("О чём, например: как перевести диплом"), ph2: _t("Например: Нидерланды, срочно"),
    modes: [{ id: 'need', label: _t("Нужен совет"), tag: _t("Просит совета"), btn: _t("Подсказать ответ") }],
    help: { tag: _t("Даст совет"), btn: _t("Спросить"), ph: _t("В чём, например: документы, налоги, школы") } },
  help: { ic: '🤲', label: _t("Помощь"), sub: _t("Нужны руки: переезд, ремонт, присмотреть, отвезти"), cls: 'p', ph: _t("Что нужно, например: помочь с переездом в субботу"), ph2: _t("Например: 2 часа, машина есть"),
    modes: [{ id: 'need', label: _t("Нужна помощь"), tag: _t("Нужна помощь"), btn: _t("Помочь") }],
    help: { tag: _t("Готов помочь"), btn: _t("Попросить"), ph: _t("Чем, например: есть машина, могу починить") } },
};
export const KINDS: IntentKind[] = ['umrah', 'nikah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help'];
/** Topics of the quick add in «Ищут» (nikah goes through its own section). */
export const SEEK_KINDS: IntentKind[] = ['umrah', 'job', 'biz', 'study', 'home', 'ride', 'advice', 'help'];
/** What the card says and what its button does, for both sides. */
export function faceOf(i: { kind: IntentKind; mode: string; side?: Side }) {
  const m = INTENTS[i.kind];
  if (i.side === 'help' && m.help) return { tag: m.help.tag, btn: m.help.btn };
  const x = modeOf(i); return { tag: x.tag, btn: x.btn };
}
export const modeOf = (i: { kind: IntentKind; mode: string }) => INTENTS[i.kind].modes.find((m) => m.id === i.mode) ?? INTENTS[i.kind].modes[0];
export const ASK_LABEL: Record<AskKind, string> = { hi: _t("хочет написать тебе"), umrah: _t("про умру"), job: _t("про работу"), biz: _t("про бизнес"), study: _t("про учёбу"),
  home: _t("про жильё"), ride: _t("про поездку"), advice: _t("за советом"), help: _t("про помощь"),
  meet: _t("хочет познакомиться"), question: _t("с вопросом"), learn: _t("про учёбу вместе"), dua: _t("с просьбой о дуа"), other: _t("хочет написать тебе") };

let readyP: Promise<boolean> | null = null;
export function personReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  try { if (sessionStorage.getItem('lm.person') === '1') return Promise.resolve(true); } catch { /* */ }
  readyP ??= serverHas('lm_intents_feed', { p_uid: null, p_token: '' }).then((ok) => { if (ok) try { sessionStorage.setItem('lm.person', '1'); } catch { /* */ } return ok; });
  return readyP;
}
/** Already known to be on (no waiting): for taps in lists. */
export function personOk(): boolean { try { return sessionStorage.getItem('lm.person') === '1'; } catch { return false; } }
export function usePersonReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { personReady().then(setOk); }, []);
  return ok;
}

/** Opens someone's profile over the app. */
export function openPerson(uid: string) {
  if (!uid) return;
  window.dispatchEvent(new CustomEvent('lm-person', { detail: { uid } }));
}

export const getPerson = (uid: string) => meRpc<Person | null>('lm_person', { p_other: uid }).catch(() => null);
export const myIntents = () => meRpc<{ city: string; list: Intent[] } | null>('lm_intents_mine').then((r) => { const u = cloudMe()?.uid; if (r && u) keepWishes(u, r.list ?? []); return r; }).catch(() => null);
const changed = <T,>(r: T): T => { const u = cloudMe()?.uid; if (u) wishesChanged(u); return r; };
export const setIntent = (kind: IntentKind, p: Partial<Intent> | null) => meRpc<string>('lm_intent_set', { p_kind: kind, p }).then(changed).catch(() => 'error');
/** The copy of my wishes for the assistant (src/seekHelp.ts): from the server once a day and after a change. */
export async function syncWishes() { const u = cloudMe()?.uid; if (u && !wishesFresh(u) && await personReady()) await myIntents(); }
export const setCity = (city: string) => meRpc<boolean>('lm_city_set', { p_city: city }).catch(() => false);
export const intentsFeed = () => meRpc<FeedItem[] | null>('lm_intents_feed').then((x) => x ?? []).catch(() => [] as FeedItem[]);
// «Ищут» v2 (supabase/seek.sql); seekOk tells whether that SQL has been run
let seekP: Promise<boolean> | null = null;
export function seekReady(): Promise<boolean> {
  if (!isCloud) return Promise.resolve(false);
  seekP ??= serverHas('lm_seek_feed', { p_uid: null, p_token: '', p_scope: 'circles' });
  return seekP;
}
export function useSeekReady() {
  const [ok, setOk] = useState(false);
  useEffect(() => { seekReady().then(setOk); }, []);
  return ok;
}
export const seekFeed = (scope: Scope) => meRpc<SeekFeed | null>('lm_seek_feed', { p_scope: scope }).catch(() => null);
export const seekMine = () => meRpc<MineItem[] | null>('lm_seek_mine').then((x) => x ?? []).catch(() => [] as MineItem[]);
export const seekTip = (owner: string, kind: IntentKind, to: string) => meRpc<string>('lm_seek_tip', { p_owner: owner, p_kind: kind, p_to: to }).catch(() => 'error');
export const seekNoteSeen = (id: number) => meRpc<boolean>('lm_seek_note_seen', { p_id: id }).catch(() => false);
export const seekFound = (kind: IntentKind, helpers: string[]) => meRpc<{ ok?: boolean; thanked?: number; stats?: Record<string, number>; error?: string } | null>('lm_seek_found', { p_kind: kind, p_helpers: helpers }).then(changed).catch(() => null);
/** The link of a request for WhatsApp or Telegram: opens «Ищут» and that person's profile. */
export const seekLink = (uid: string) => `https://living-muslim.app/app/?seek=1&p=${uid}`;
export const reportAsk = (id: string) => meRpc<boolean>('lm_ask_report', { p_id: id }).catch(() => false);
export const sendAsk = (to: string, kind: AskKind, note: string) => meRpc<string>('lm_ask', { p_to: to, p_kind: kind, p_note: note }).catch(() => 'error');
export async function answerAsk(id: string, yes: boolean): Promise<CircleRef | null | false> {
  const r = await meRpc<{ ok: boolean; code?: string; title?: string } | null>('lm_ask_answer', { p_id: id, p_yes: yes }).catch(() => null);
  if (!r?.ok) return false;
  return r.code ? { code: r.code, title: r.title || _t("Чат"), kind: 'friends' } : null;
}

/** Asks to me; chats that people opened for my asks are added to my circles quietly. */
export async function loadAsks(): Promise<Ask[]> {
  if (!cloudMe()) return [];
  const r = await meRpc<{ in: Ask[]; out: { code: string; title: string }[] } | null>('lm_asks').catch(() => null);
  if (!r) return [];
  const have = new Set(myCircles().map((c) => c.code));
  for (const o of r.out ?? []) if (!have.has(o.code)) addCircleQuiet({ code: o.code, title: o.title || _t("Чат"), kind: 'friends' });
  return r.in ?? [];
}
export function useAsks(on: boolean, pollMs = 0) {
  const [list, setList] = useState<Ask[]>([]);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    loadAsks().then((x) => { if (alive) setList(x); });
    return () => { alive = false; };
  }, [on, n]);
  useEffect(() => {
    if (!on || !pollMs) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') setN((x) => x + 1); }, pollMs);
    const f = () => setN((x) => x + 1);
    window.addEventListener('lm-asks-changed', f);
    return () => { clearInterval(t); window.removeEventListener('lm-asks-changed', f); };
  }, [on, pollMs]);
  return { list, reload: () => setN((x) => x + 1) };
}

/** «12 марта»-style range from two YYYY-MM-DD days. */
export function rangeOf(from?: string, to?: string, loc = 'ru-RU') {
  if (!from) return '';
  const f = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, { day: 'numeric', month: 'long' });
  return to && to !== from ? `${f(from)} – ${f(to)}` : f(from);
}
