// «Напомнить мне завтра» (step 4 of the services' growth, mockup approved 05.12.2026, /mnt/project-files/services-return/).
// On a service's own page, after a result (or from the second visit): a reminder in the person's own calendar (a
// subscription from /api/plans-ics?svc=…, times follow the prayers of their city) or this service's icon on the home
// screen (its own manifest, api/_svc.js). No account. Offered once per service; «Не сейчас» hides it for two weeks.
import { useEffect, useState } from 'react';
import type { AppState } from '../types';
import { LANG, _t } from '../i18n';
import { addDays, dayKey, hhmm } from '../dates';
import { prayerTimes } from '../prayer';
import { canPrompt, isIOS, isStandalone, onInstallChange, promptInstall } from '../push';
import { track } from '../usage';
import type { SvcKey } from './SvcShare';

type Cal = 'prayer' | 'azkar' | 'quran' | 'ramadan' | 'arabic' | 'english' | 'workout' | 'zakat';
const CAL: Partial<Record<SvcKey, Cal>> = { prayer: 'prayer', azkar: 'azkar', quran: 'quran', ramadan: 'ramadan', arabic: 'arabic', english: 'english', workout: 'workout', zakat: 'zakat' };

const KEY = (s: string) => `lm.rt.${s}`;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
/** Hidden: added (forever) or «Не сейчас» less than two weeks ago. */
function hidden(s: string): boolean {
  const v = get(KEY(s));
  if (!v) return false;
  if (v === 'done') return true;
  const t = Number(v.replace('later:', ''));
  return Number.isFinite(t) && Date.now() - t < 14 * 864e5;
}
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const site = () => (/^(www\.)?living-muslim\.(app|vercel\.app)$/.test(location.hostname) ? 'https://living-muslim.app' : location.origin);

const WHY: Record<Cal, () => string> = {
  prayer: () => _t("Пять намазов твоего города на месяц вперёд"),
  azkar: () => _t("Чтобы азкары стали привычкой"),
  quran: () => _t("Джуз в день после выбранного намаза"),
  ramadan: () => _t("Сухур и ифтар каждый день Рамадана"),
  arabic: () => _t("Урок дня в удобное время"),
  english: () => _t("Урок дня в удобное время"),
  workout: () => _t("Тренировка в выбранные дни"),
  zakat: () => _t("Через лунный год напомним посчитать снова"),
};
const NAME: Partial<Record<SvcKey, () => string>> = {
  prayer: () => _t("Намаз"), qibla: () => _t("Кибла"), mosques: () => _t("Мечети"), zakat: () => _t("Закят"), test: () => _t("Тест"), quran: () => _t("Коран"),
  azkar: () => _t("Азкары"), khutba: () => _t("Хутба"), courses: () => _t("Курсы"), course: () => _t("Курс"), new: () => _t("Новый путь"), food: () => _t("Калории"),
  umrah: () => _t("Умра"), basket: () => _t("Покупки"), books: () => _t("Книги"), ramadan: () => _t("Рамадан"), arabic: () => _t("Арабский"), english: () => _t("Английский"),
  workout: () => _t("Тренировка"), ask: () => _t("Помощник"),
};
const WD = () => [_t("Пн"), _t("Вт"), _t("Ср"), _t("Чт"), _t("Пт"), _t("Сб"), _t("Вс")];

export function ReturnTomorrow({ s, sec, state, vk }: { s: SvcKey; sec: string; state: AppState; vk: string }) {
  const cal = CAL[s];
  const standalone = isStandalone();
  const [ready, setReady] = useState(() => {
    if (hidden(s)) return false;
    // From a later visit, but not on the same visit as the sign-in offer (SvcPage asks on the second visit):
    // read before this visit is counted, so ≥ 1 is the second visit, and that service's offer must be behind.
    try {
      const n = Number(JSON.parse(localStorage.getItem('lm.svc.visits') || '{}')[vk]) || 0;
      const asked = (JSON.parse(localStorage.getItem('lm.svc.asked') || '[]') as string[]).includes(vk);
      return n >= 1 && (asked || n >= 2);
    } catch { return false; }
  });
  const [gone, setGone] = useState(() => hidden(s));
  const [pick, setPick] = useState<'cal' | 'icon'>(cal ? 'cal' : 'icon');
  const [sheet, setSheet] = useState<false | 'cal' | 'android' | 'ios' | 'other'>(false);
  const [, bump] = useState(0);
  useEffect(() => onInstallChange(() => bump((n) => n + 1)), []);
  // A result on this page (ResultShare, step 3) is the moment to offer it.
  useEffect(() => { const f = () => setReady(true); window.addEventListener('lm:result', f); return () => window.removeEventListener('lm:result', f); }, []);
  useEffect(() => { if (ready && !gone && (cal || !standalone)) track(sec, 'rt_show'); }, [ready, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready || gone || (!cal && standalone)) return null;
  const done = () => { put(KEY(s), 'done'); setGone(true); setSheet(false); };
  const later = () => { track(sec, 'rt_later'); put(KEY(s), `later:${Date.now()}`); setGone(true); };
  const name = (NAME[s] ?? (() => 'Living Muslim'))();
  const go = () => {
    if (pick === 'cal') { setSheet('cal'); return; }
    if (canPrompt()) { setSheet('android'); return; }
    setSheet(isIOS() ? 'ios' : 'other');
  };
  return (
    <>
      <div className="rs-card rt-card">
        <span className="rs-tag rt-tag">{_t("вернуться завтра")}</span>
        <b className="rs-t">{_t("Напомнить мне завтра")}</b>
        <p className="rs-sub">{cal ? WHY[cal]() : _t("Иконка откроет сразу этот сервис")}</p>
        {cal && (
          <button type="button" className={`rt-opt${pick === 'cal' ? ' on' : ''}`} aria-pressed={pick === 'cal'} onClick={() => setPick('cal')}>
            <i aria-hidden="true">📅</i><span><b>{_t("В мой календарь")}</b><small>{_t("Google, Apple или Outlook, без входа")}</small></span>
          </button>
        )}
        {!standalone && (
          <button type="button" className={`rt-opt${pick === 'icon' ? ' on' : ''}`} aria-pressed={pick === 'icon'} onClick={() => setPick('icon')}>
            <i aria-hidden="true">📱</i><span><b>{_t("Иконка «{0}» на экран", name)}</b><small>{_t("Открывается сразу здесь")}</small></span>
          </button>
        )}
        <button type="button" className="pri-btn" onClick={() => { track(sec, `rt_go_${pick}`); go(); }}>{_t("Добавить")}</button>
        <button type="button" className="link-btn rs-no" onClick={later}>{_t("Не сейчас")}</button>
      </div>
      {sheet === 'cal' && cal && <CalSheet cal={cal} sec={sec} state={state} onClose={() => setSheet(false)} onDone={done} />}
      {sheet && sheet !== 'cal' && (
        <>
          <div className="dim hs-dim" onClick={() => setSheet(false)} />
          <div className="sheet hs-sheet rt-sheet" role="dialog" aria-modal="true" aria-label={_t("Иконка на экран")}>
            <span className="em-grab" aria-hidden="true" />
            <b className="sv-sh-h">{_t("Иконка «{0}» на экран", name)}</b>
            <div className="rt-ic"><span className="rt-app" aria-hidden="true"><img src="/icon-192.png" alt="" /></span><span><b>{name}</b><small>{location.host}{location.pathname}</small></span></div>
            {sheet === 'android' && (
              <>
                <p className="rt-hint">{_t("Телефон спросит: «Добавить на главный экран?» Нажми «Добавить».")}</p>
                <button type="button" className="pri-btn" onClick={async () => { track(sec, 'rt_icon'); const ok = await promptInstall(); if (ok) done(); else setSheet(false); }}>{_t("Поставить иконку")}</button>
              </>
            )}
            {sheet === 'ios' && (
              <>
                <ol className="rt-steps">
                  <li>{_t("Внизу Safari нажми «Поделиться» ⬆︎")}</li>
                  <li>{_t("Пролистай и выбери «На экран \"Домой\"»")}</li>
                  <li>{_t("Нажми «Добавить». Иконка откроет этот сервис.")}</li>
                </ol>
                <button type="button" className="pri-btn" onClick={() => { track(sec, 'rt_icon_ios'); setSheet(false); }}>{_t("Понятно")}</button>
              </>
            )}
            {sheet === 'other' && (
              <>
                <p className="rt-hint">{_t("Открой меню браузера (⋮ или ⋯) и выбери «Добавить на главный экран» или «Установить».")}</p>
                <button type="button" className="pri-btn" onClick={() => { track(sec, 'rt_icon_other'); setSheet(false); }}>{_t("Понятно")}</button>
              </>
            )}
            <button type="button" className="link-btn rs-no" onClick={done}>{_t("Уже добавил")}</button>
          </div>
        </>
      )}
    </>
  );
}

export function CalSheet({ cal, sec, state, onClose, onDone, zone, title }: { cal: Cal; sec: string; state: AppState; onClose: () => void; onDone: () => void; zone?: string; title?: string }) {
  const st = state.settings;
  const [a, setA] = useState(cal === 'azkar' ? 'fajr' : 'fajr');
  const [o, setO] = useState(20);
  const [t, setT] = useState(cal === 'workout' ? '19:00' : '20:00');
  const [w, setW] = useState('135');
  const lastPaid = state.sadaqa?.zakat?.paid?.slice(-1)[0]?.date;
  const q: Record<string, string> = { svc: cal, tz: zone || tz() || 'UTC', ...(LANG === 'en' ? { lang: 'en' } : {}) };
  const place = typeof st.lat === 'number' && typeof st.lng === 'number' && !(st.lat === 0 && st.lng === 0);
  if (place) Object.assign(q, { lat: st.lat.toFixed(2), lng: st.lng.toFixed(2), m: st.method, z: st.madhab });
  if (cal === 'azkar') Object.assign(q, { a: a === 'both' ? 'fajr,asr' : a, o: String(o) });
  if (cal === 'quran') Object.assign(q, { a, o: String(o) });
  if (cal === 'arabic' || cal === 'english') q.t = t;
  if (cal === 'workout') Object.assign(q, { t, w });
  if (cal === 'zakat') q.d = addDays(lastPaid || dayKey(new Date()), 354);
  const url = `${site()}/api/plans-ics?${new URLSearchParams(q)}`;
  const webcal = url.replace(/^https?:/, 'webcal:');
  const calName = `Living Muslim · ${(NAME[cal as SvcKey] ?? (() => ''))()}`;
  // tomorrow's time, as the calendar will show it
  const next = (() => {
    if (!place || (cal !== 'azkar' && cal !== 'quran')) return '';
    if (zone) return '';
    try { const d = new Date(); d.setDate(d.getDate() + 1); const pt = prayerTimes(st, d) as unknown as Record<string, Date>; const at = pt[a === 'both' ? 'fajr' : a]; return at ? hhmm(new Date(at.getTime() + o * 60000)) : ''; } catch { return ''; }
  })();
  const needPlace = !place && (cal === 'prayer' || cal === 'azkar' || cal === 'quran' || cal === 'ramadan');
  const open = (how: 'google' | 'apple' | 'outlook') => {
    track(sec, `rt_cal_${how}`);
    if (how === 'apple') location.href = webcal;
    else window.open(how === 'google' ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` : `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(calName)}`, '_blank', 'noopener');
    setTimeout(onDone, 400);
  };
  const pills = <T extends string | number>(v: T, set: (x: T) => void, list: [T, string][]) => (
    <div className="tg-pills">{list.map(([x, l]) => <button key={String(x)} type="button" aria-pressed={v === x} onClick={() => set(x)}>{l}</button>)}</div>
  );
  return (
    <>
      <div className="dim hs-dim" onClick={onClose} />
      <div className="sheet hs-sheet rt-sheet" role="dialog" aria-modal="true" aria-label={_t("Напоминание в календарь")}>
        <span className="em-grab" aria-hidden="true" />
        <b className="sv-sh-h">{title ?? _t("Напоминание в календарь")}</b>
        {cal === 'azkar' && <><small className="fd-lbl">{_t("Когда")}</small>{pills(a, setA, [['fajr', _t("После Фаджра")], ['asr', _t("После Асра")], ['both', _t("Оба")]])}</>}
        {cal === 'quran' && <><small className="fd-lbl">{_t("После какого намаза")}</small>{pills(a, setA, [['fajr', _t("Фаджр")], ['dhuhr', _t("Зухр")], ['asr', _t("Аср")], ['maghrib', _t("Магриб")], ['isha', _t("Иша")]])}</>}
        {(cal === 'azkar' || cal === 'quran') && <><small className="fd-lbl">{_t("Через сколько")}</small>{pills(o, setO, [[0, _t("Сразу")], [20, _t("20 мин")], [60, _t("1 час")]])}</>}
        {cal === 'workout' && (
          <><small className="fd-lbl">{_t("Дни")}</small>
            <div className="tg-pills rt-wd">{WD().map((l, i) => { const d = String((i + 1) % 7); const on = w.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => setW(on ? w.replace(d, '') || w : (w + d).split('').sort().join(''))}>{l}</button>; })}</div></>
        )}
        {(cal === 'arabic' || cal === 'english' || cal === 'workout') && (
          <><small className="fd-lbl">{_t("Во сколько")}</small><input className="rt-time" type="time" value={t} onChange={(e) => e.target.value && setT(e.target.value)} /></>
        )}
        {cal === 'zakat' && <p className="rt-hint">{_t("Одно событие через 354 дня (лунный год). Суммы в календарь не попадают.")}</p>}
        {needPlace ? <p className="rt-hint">{_t("Сначала выбери город наверху страницы: время намаза считается по нему.")}</p> : (
          <>
            <small className="fd-lbl">{_t("Календарь")}</small>
            <div className="rt-cals">
              <button type="button" onClick={() => open('google')}>Google</button>
              <button type="button" onClick={() => open('apple')}>Apple</button>
              <button type="button" onClick={() => open('outlook')}>Outlook</button>
            </div>
            {(cal === 'prayer' || cal === 'azkar' || cal === 'quran' || cal === 'ramadan') && <p className="rt-note">{next ? `${_t("Завтра в {0}.", next)} ` : ''}{_t("Время меняется само вместе с намазом твоего города.")}</p>}
          </>
        )}
        <p className="fp-note">{_t("В ссылке только город и время, без имени и почты. Удалить можно в самом календаре.")}</p>
      </div>
    </>
  );
}
