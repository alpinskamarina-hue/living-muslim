// «Делать вместе» (step 1 of the services' growth, mockup approved 05.12.2026): from a service (azkar first) one tap
// makes a small circle with a shared deed, or adds the deed to a circle I already have, and gives a personal link.
// The circle stays whole in the app; the service only starts it and invites.
// No new server table: the deed and the days each person did it travel in the member docs of the circle
// (like the weekly goal and challenges, src/cweek.ts). Only «did it today» is shared, never how much.
import type { AppState } from './types';
import type { Member } from './circle';
import { addDays } from './dates';
import { azkarOf } from './azkar';
import { cloudMe, cloudRpc, inviteLink, myCircles } from './cloud';
import { health } from './health';
import { ramadanMonth, ramadanOf } from './ramadan';
import { _t } from './i18n';

export type TgKind = 'azkar' | 'quran' | 'workout' | 'arabic' | 'english' | 'fast';
/** A shared deed: what, from which day, for how many days (0 = no end), who started it. */
export interface Together { k: TgKind; s: string; n: number; by?: string; at: string }
/** Days (last 31) each part of the deed was done: azkar m = morning, e = evening; others one part. */
export type TgDays = Record<string, string[]>;

export interface TgKindSpec {
  title: () => string;
  /** For «{name} зовёт тебя: {what}». */
  what: () => string;
  /** The card under the service: heading, text, button. */
  card: () => [string, string, string];
  /** Under the sheet's heading. */
  sub: () => string;
  /** «прочитал сегодня» / «сделал сегодня». */
  did: () => string;
  /** The friend's invite: how it works, first line, and the link to look first. */
  how: () => string;
  look: () => string;
  /** The message to send: n days (0 = no end). */
  invite: (n: number, days: string) => string;
  parts: { id: string; label: () => string; ic: string }[];
  href: string;
  worship: boolean;
  /** Lengths offered in the sheet (0 = no end); the first is chosen. */
  lens: number[];
  days: (s: AppState, from: string, today: string) => TgDays;
}

const inR = (l: string[] | undefined, from: string, today: string) => (l ?? []).filter((d) => d >= from && d <= today).sort();
const lesson = (lang: 'ar' | 'en'): TgKindSpec['days'] => (s, from, today) => ({ l: inR(s.langs?.days?.[lang], from, today) });

export const TG_KINDS: Record<TgKind, TgKindSpec> = {
  azkar: {
    title: () => _t("Азкары вместе"),
    what: () => _t("утренние и вечерние азкары"),
    card: () => [_t("Читать вместе легче"), _t("Позови семью или друзей. Каждый день будет видно, кто уже прочитал, и можно мягко напомнить."), _t("👥 Позвать и читать вместе")],
    sub: () => _t("Утро и вечер. В круге видно только «прочитал сегодня» или нет."),
    did: () => _t("прочитал сегодня"),
    how: () => _t("Читаешь азкары здесь или на странице азкаров"),
    look: () => _t("Сначала посмотреть азкары ›"),
    invite: (n, d) => (n > 0 ? _t("Ассаляму алейкум! Давай {0} {1} читать {2} вместе, будем напоминать друг другу 🤍", n, d, _t("утренние и вечерние азкары")) : _t("Ассаляму алейкум! Давай читать {0} вместе, будем напоминать друг другу 🤍", _t("утренние и вечерние азкары"))),
    parts: [{ id: 'm', label: () => _t("Утренние"), ic: '☀️' }, { id: 'e', label: () => _t("Вечерние"), ic: '🌙' }],
    href: '/azkar', worship: true, lens: [7, 30, 0],
    days: (s, from, today) => { const a = azkarOf(s); return { m: inR(a.m, from, today), e: inR(a.e, from, today) }; },
  },
  quran: {
    title: () => _t("Хатм вместе"),
    what: () => _t("хатм Корана"),
    card: () => [_t("Прочитать Коран вместе"), _t("Общий хатм: каждый берёт свободные джузы, в круге видно, сколько уже прочитано всеми."), _t("👥 Начать хатм с друзьями")],
    sub: () => _t("Каждый берёт свои джузы. В круге видно, сколько прочитано вместе."),
    did: () => _t("читает"),
    how: () => _t("Берёшь свободные джузы в круге и читаешь здесь или на странице Корана"),
    look: () => _t("Сначала открыть Коран ›"),
    invite: (n, d) => _t("Ассаляму алейкум! Давай за {0} {1} вместе прочитаем Коран целиком: каждый возьмёт свои джузы 🤍", n || 30, d),
    parts: [{ id: 'q', label: () => _t("Джузы"), ic: '📖' }],
    href: '/quran', worship: true, lens: [14, 30, 60],
    days: () => ({}),
  },
  workout: {
    title: () => _t("Тренировка вместе"),
    what: () => _t("тренировки по 12 минут"),
    card: () => [_t("Вместе легче не бросить"), _t("Позови друга или семью: каждый день будет видно, кто уже сделал тренировку, и можно мягко напомнить."), _t("👥 Позвать тренироваться вместе")],
    sub: () => _t("12 минут в день. В круге видно только «сделал сегодня» или нет."),
    did: () => _t("сделал сегодня"),
    how: () => _t("Делаешь тренировку 12 минут здесь или на странице тренировок"),
    look: () => _t("Сначала посмотреть тренировки ›"),
    invite: (n, d) => (n > 0 ? _t("Ассаляму алейкум! Давай {0} {1} делать тренировку по 12 минут вместе, будем напоминать друг другу 💪", n, d) : _t("Ассаляму алейкум! Давай делать тренировку по 12 минут вместе, будем напоминать друг другу 💪")),
    parts: [{ id: 'w', label: () => _t("Тренировка"), ic: '💪' }],
    href: '/workout', worship: false, lens: [7, 30, 0],
    days: (s, from, today) => ({ w: inR(Object.keys(health(s).workouts).filter((d) => (health(s).workouts[d]?.length ?? 0) > 0), from, today) }),
  },
  arabic: {
    title: () => _t("Арабский вместе"),
    what: () => _t("учить арабский"),
    card: () => [_t("Учить вместе веселее"), _t("Позови друга: каждый день будет видно, кто уже позанимался, и можно мягко напомнить."), _t("👥 Позвать учить вместе")],
    sub: () => _t("Урок дня 10–15 минут. В круге видно только «позанимался сегодня»."),
    did: () => _t("позанимался сегодня"),
    how: () => _t("Проходишь урок дня здесь или на странице «Арабский»"),
    look: () => _t("Сначала посмотреть урок ›"),
    invite: (n, d) => (n > 0 ? _t("Ассаляму алейкум! Давай {0} {1} учить арабский вместе, по уроку в день. Будем напоминать друг другу 🤍", n, d) : _t("Ассаляму алейкум! Давай учить арабский вместе, по уроку в день. Будем напоминать друг другу 🤍")),
    parts: [{ id: 'l', label: () => _t("Урок"), ic: '📚' }],
    href: '/arabic/app', worship: false, lens: [7, 30, 0],
    days: lesson('ar'),
  },
  english: {
    title: () => _t("Английский вместе"),
    what: () => _t("учить английский"),
    card: () => [_t("Учить вместе веселее"), _t("Позови друга: каждый день будет видно, кто уже позанимался, и можно мягко напомнить."), _t("👥 Позвать учить вместе")],
    sub: () => _t("Урок дня 10–15 минут. В круге видно только «позанимался сегодня»."),
    did: () => _t("позанимался сегодня"),
    how: () => _t("Проходишь урок дня здесь или на странице «Английский»"),
    look: () => _t("Сначала посмотреть урок ›"),
    invite: (n, d) => (n > 0 ? _t("Ассаляму алейкум! Давай {0} {1} учить английский вместе, по уроку в день. Будем напоминать друг другу 🤍", n, d) : _t("Ассаляму алейкум! Давай учить английский вместе, по уроку в день. Будем напоминать друг другу 🤍")),
    parts: [{ id: 'l', label: () => _t("Урок"), ic: '📚' }],
    href: '/english/app', worship: false, lens: [7, 30, 0],
    days: lesson('en'),
  },
  fast: {
    title: () => _t("Постимся вместе"),
    what: () => _t("пост в Рамадан"),
    card: () => [_t("Поститься вместе"), _t("Позови семью и друзей: в круге видно только «постился сегодня». Причины пропуска не видит никто."), _t("👥 Позвать поститься вместе")],
    sub: () => _t("Весь Рамадан. В круге видно только «постился сегодня», причины пропуска не видит никто."),
    did: () => _t("постился сегодня"),
    how: () => _t("Отмечаешь пост в приложении или на странице Рамадана"),
    look: () => _t("Сначала посмотреть Рамадан ›"),
    invite: () => _t("Ассаляму алейкум! Давай держать пост в Рамадан вместе и напоминать друг другу о сухуре 🤍"),
    parts: [{ id: 'f', label: () => _t("Пост"), ic: '🌙' }],
    href: '/ramadan', worship: true, lens: [],
    // only «fasted»: a missed day and its reason never leave the phone
    days: (s, from, today) => ({ f: inR(Object.keys(ramadanOf(s).fasts).filter((d) => ramadanOf(s).fasts[d] === 'fast'), from, today) }),
  },
};
/** The Ramadan to fast together: from today (or its first day) to its end; null after it. */
export function fastSpan(today: string): { s: string; n: number } | null {
  const r = ramadanMonth(today);
  if (r.state === 'past' || !r.days.length) return null;
  const left = r.days.filter((d) => d >= today);
  return left.length ? { s: left[0], n: left.length } : null;
}
export const isTgKind = (k: unknown): k is TgKind => typeof k === 'string' && k in TG_KINDS;

const LS = 'lm.tg';
type Map_ = Record<string, Together>;
const read = (): Map_ => { try { return JSON.parse(localStorage.getItem(LS) || '{}') as Map_; } catch { return {}; } };
const write = (m: Map_) => { try { localStorage.setItem(LS, JSON.stringify(m)); } catch { /* */ } };

/** The deed I keep for a circle (set when I started it or joined by its link). */
export const myTogether = (code?: string | null): Together | null => (code ? read()[code] ?? null : null);
export function setTogether(code: string, t: Together | null) {
  const m = read();
  if (t) m[code] = t; else delete m[code];
  write(m);
}
/** Codes of my circles that have a deed. */
export const togetherCodes = () => Object.keys(read()).filter((c) => myCircles().some((x) => x.code === c));

/** The circle's deed: the newest one anybody set (mine counts too). */
export function tgOf(members: Member[], code?: string | null): Together | null {
  let best = myTogether(code);
  for (const m of members) if (m.tg && isTgKind(m.tg.k) && (!best || m.tg.at > best.at)) best = m.tg;
  return best;
}
/** Last day of the deed ('' when it has no end). */
export const tgEnd = (t: Together) => (t.n > 0 ? addDays(t.s, t.n - 1) : '');
/** Day number of the deed, 1-based. */
export function tgDay(t: Together, today: string): number {
  let n = 1;
  for (let d = t.s; d < today && n < 400; d = addDays(d, 1)) n++;
  return n;
}
export const tgOver = (t: Together, today: string) => t.n > 0 && today > tgEnd(t);

/** My days for the deed, last 31. */
export function tgDays(s: AppState, k: TgKind, today: string): TgDays {
  return TG_KINDS[k].days(s, addDays(today, -30), today);
}
/** Did I do this part on this day (from this phone, fresher than my member doc). */
export const tgMine = (s: AppState, k: TgKind, part: string, d: string) => Boolean(tgDays(s, k, d)[part]?.includes(d));
export const tgHit = (m: Member | undefined, part: string, d: string) => Boolean(m?.td?.[part]?.includes(d));

/** What goes into my member doc of a circle with a deed. */
export function tgFields(s: AppState, members: Member[], code: string | null | undefined, today: string): { tg?: Together; td?: TgDays } {
  const t = tgOf(members, code);
  if (!t) return {};
  return { tg: t, td: tgDays(s, t.k, today) };
}

// ── The invite link ──
export function tgLink(code: string, t: Together): string {
  return inviteLink(code, { t: t.k, d: String(t.n), ts: t.s, ...(t.by ? { by: t.by.slice(0, 30) } : {}) });
}
/** The deed that came with an invite link (?t=…&d=…&s=…&by=…), kept until the person joins. */
export function pendingTogether(): Together | null {
  try {
    const u = new URLSearchParams(location.search);
    if (u.get('c') && isTgKind(u.get('t'))) {
      const n = Math.max(0, Math.min(365, parseInt(u.get('d') || '7', 10) || 0));
      const s = /^\d{4}-\d{2}-\d{2}$/.test(u.get('ts') || '') ? u.get('ts')! : '';
      sessionStorage.setItem('lm.inviteTg', JSON.stringify({ k: u.get('t'), n, s, by: (u.get('by') || '').slice(0, 30), at: '' }));
    }
    const t = JSON.parse(sessionStorage.getItem('lm.inviteTg') || 'null');
    return t && isTgKind(t.k) ? (t as Together) : null;
  } catch { return null; }
}
/** After joining by the link: keep the deed for that circle. */
export function takePendingTogether(code: string, today: string) {
  const t = pendingTogether();
  try { sessionStorage.removeItem('lm.inviteTg'); } catch { /* */ }
  if (t) setTogether(code, { ...t, s: t.s || today, at: t.at || new Date().toISOString() });
}

// ── Keeping my days in circles that are not open right now ──
// The app writes my member doc only for the open circle. For other circles with a deed (and on the service's own
// page, where the app is not running) my doc there is read, the deed fields are merged in, and it is written back.
const SENT = 'lm.tg.sent';
type State = { docs: { coll: string; key: string; data: any }[] } | null;
export async function tgSync(s: AppState, today: string, skip?: string | null) {
  const me = cloudMe();
  if (!me) return;
  let sent: Record<string, string> = {};
  try { sent = JSON.parse(localStorage.getItem(SENT) || '{}'); } catch { /* */ }
  for (const code of togetherCodes()) {
    if (code === skip) continue;
    const t = myTogether(code)!;
    const fields = { tg: t, td: tgDays(s, t.k, today) };
    const key = JSON.stringify(fields);
    if (sent[code] === key) continue;
    try {
      const st = await cloudRpc<State>('lm_state', { p_uid: me.uid, p_token: me.token, p_code: code });
      if (!st) continue;
      const mine = st.docs.find((d) => d.coll === 'circle' && d.key === me.uid)?.data ?? { day: today, done: 0, total: 0, prayers: 0, ontime: 0 };
      // a newer deed set by someone else wins over mine
      const theirs = st.docs.filter((d) => d.coll === 'circle' && d.key !== me.uid && d.data?.tg?.at > t.at).map((d) => d.data.tg as Together).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (theirs && isTgKind(theirs.k)) { setTogether(code, theirs); fields.tg = theirs; fields.td = tgDays(s, theirs.k, today); }
      const ok = await cloudRpc<boolean>('lm_write', { p_uid: me.uid, p_token: me.token, p_code: code, p_coll: 'circle', p_data: { ...mine, ...fields, updated: new Date().toISOString() } });
      if (ok) sent[code] = JSON.stringify(fields);
    } catch { /* next time */ }
  }
  try { localStorage.setItem(SENT, JSON.stringify(sent)); } catch { /* */ }
}

/** «Хатм вместе»: the deed is the circle's shared khatm (src/khatm.ts), started in my name. */
export async function startKhatm(code: string, t: Together): Promise<boolean> {
  const me = cloudMe();
  if (!me) return false;
  const due = tgEnd(t) || addDays(t.s, 29);
  return cloudRpc<boolean>('lm_write', { p_uid: me.uid, p_token: me.token, p_code: code, p_coll: 'khatm', p_data: { title: _t("Хатм вместе"), due, created: new Date().toISOString() } }).catch(() => false);
}
