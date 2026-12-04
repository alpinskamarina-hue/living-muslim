// Services on their own addresses (wave 1, mockup approved 04.12.2026), made like /halal:
// living-muslim.app/prayer, /qibla, /zakat and /test/umrah | salah | hard (and /en/…). Wave 2 (approved the same
// day): /quran (/quran/36, /quran/94/5), /azkar, /khutba, /courses and /course/<id>, /new. They open without the
// landing, the app's tabs or signing in; signing in is needed only where AI works (khutba) or to go on
// (a course after lesson 1, «Новый путь» after step 3). They use the same data on this phone as the app (one store), so a
// person who already uses the app sees their own city, madhab and zakat. No limit (nothing here costs money);
// signing in is offered gently once, on the second visit, to keep everything on any phone.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAppState } from '../store';
import { dayKey, hhmm } from '../dates';
import { prayerTimes, windowState } from '../prayer';
import { ANCHOR_LABEL, type Anchor } from '../types';
import { cityName, ipSpot, phoneSpot, placeUnset } from '../autoPlace';
import { authMe } from '../auth';
import { LANG, LOC, _t, _tj } from '../i18n';
import { track } from '../usage';
import { EmailSheet } from './EmailSheet';
import { CityPicker } from './CityPicker';
import { Qibla } from './Safar';
import { Mosques } from './Mosques';
import { Zakat } from './Zakat';
import { UmrahTest } from './UmrahTest';
import { SalahTest } from './SalahTest';
import { SelfTest } from './SelfTest';
import { Moon, ShareBtn, type SvcKey, type TestKey } from './SvcShare';
import { booksHomeSpec, coursesSpec, foodSpec, khutbaSpec, prayerSpec, qiblaSpec, quranHomeSpec, umrahSpec } from './SvcSpecs';
import { basketPeek } from '../basketCloud';
import { lazyNamed } from '../lazy';
import type { OutGo } from './NewPathScreens';

const Quran = lazyNamed(() => import('./Quran').then((m) => m.Quran));
const Azkar = lazyNamed(() => import('./Azkar').then((m) => m.Azkar));
const Khutba = lazyNamed(() => import('./Khutba').then((m) => m.Khutba));
const Videos = lazyNamed(() => import('./Videos').then((m) => m.Videos));
const PathScreen = lazyNamed(() => import('./NewPathScreens').then((m) => m.PathScreen));
const Umrah = lazyNamed(() => import('./Umrah').then((m) => m.Umrah));
const Basket = lazyNamed(() => import('./Basket').then((m) => m.Basket));
const Books = lazyNamed(() => import('./Books').then((m) => m.Books));
const PhotoEntry = lazyNamed(() => import('./FoodPhoto').then((m) => m.PhotoEntry));

export interface Route { s: SvcKey; k?: string }

/** Which service this address is, or null. */
export function svcRoute(path = location.pathname): Route | null {
  const m = path.match(/^\/(?:en\/)?(prayer|qibla|zakat|test|quran|azkar|khutba|courses|course|new|food|umrah|basket|books)(?:\/([^?#]*?))?\/?$/);
  if (!m) return null;
  const s = m[1] as SvcKey, k = m[2] ?? '';
  if (s === 'test') return /^(umrah|salah|hard)?$/.test(k) ? { s, k: (k as TestKey) || 'umrah' } : null;
  if (s === 'quran') return /^(\d{1,3}(\/\d{1,3})?)?$/.test(k) ? { s, k: k || undefined } : null;
  if (s === 'course') return /^[\w-]{1,64}$/.test(k) ? { s, k } : null;
  if (s === 'basket') return !k ? { s } : /^[a-z0-9]{4,12}$/i.test(k) ? { s, k: k.toUpperCase() } : null;
  return k ? null : { s };
}

const pre = () => (LANG === 'en' ? '/en' : '');
/** The address now, without /en (the Quran and courses move it as the person reads). */
const here = () => location.pathname.replace(/^\/en(?=\/)/, '').replace(/\/$/, '') || '/';
const SEC: Partial<Record<SvcKey, string>> = { zakat: 'sadaqa', courses: 'videos', course: 'videos', new: 'newpath' };
const secOf = (r: Route) => (r.s === 'test' ? (r.k === 'hard' ? 'tests' : `test-${r.k}`) : SEC[r.s] ?? r.s);
/** Keeps the address in step without a reload. */
const moveTo = (p: string) => { try { if (pre() + p !== location.pathname) history.replaceState(null, '', pre() + p); } catch { /* */ } };

const NAMES: Record<SvcKey, () => string> = {
  prayer: () => _t("Время намаза"), qibla: () => _t("Кибла"), zakat: () => _t("Закят"), test: () => _t("Тесты"),
  quran: () => _t("Коран"), azkar: () => _t("Азкары"), khutba: () => _t("Перевод хутбы"), courses: () => _t("Курсы"), course: () => _t("Курсы"), new: () => _t("Новый путь"),
  food: () => _t("Калории по фото"), umrah: () => _t("Умра"), basket: () => _t("Покупки"), books: () => _t("Книги"),
};
const TESTS: [TestKey, () => string][] = [['umrah', () => _t("Умра")], ['salah', () => _t("Намаз и Коран")], ['hard', () => _t("Что труднее")]];

// Signing in, offered once per service from the second visit.
const VISITS = 'lm.svc.visits';
const ASKED = 'lm.svc.asked';
function visit(s: string): number {
  try { const v = JSON.parse(localStorage.getItem(VISITS) || '{}'); v[s] = (Number(v[s]) || 0) + 1; localStorage.setItem(VISITS, JSON.stringify(v)); return v[s]; } catch { return 1; }
}
const asked = (s: string) => { try { return (JSON.parse(localStorage.getItem(ASKED) || '[]') as string[]).includes(s); } catch { return true; } };
const markAsked = (s: string) => { try { const a = JSON.parse(localStorage.getItem(ASKED) || '[]'); localStorage.setItem(ASKED, JSON.stringify([...a, s])); } catch { /* */ } };

const ASK: Record<SvcKey, () => string> = {
  prayer: () => _t("Сохранить твой город и мазхаб?"),
  qibla: () => _t("Сохранить твоё место?"),
  zakat: () => _t("Сохранить расчёт закята?"),
  test: () => _t("Сохранить результат и план?"),
  quran: () => _t("Сохранить закладку и чтеца?"),
  azkar: () => _t("Сохранить серию азкаров?"),
  khutba: () => _t("Сохранить переводы хутб?"),
  courses: () => _t("Сохранить прогресс курса?"),
  course: () => _t("Сохранить прогресс курса?"),
  new: () => _t("Сохранить твой путь?"),
  food: () => _t("Сохранить дневник еды?"),
  umrah: () => _t("Сохранить подготовку и свои дуа?"),
  basket: () => _t("Сохранить список покупок?"),
  books: () => _t("Сохранить полку и закладки?"),
};

/** When signing in is needed to go on (not just offered). */
const NEED: Partial<Record<SvcKey, [() => string, () => string]>> = {
  khutba: [() => _t("Войди, чтобы начать перевод"), () => _t("Перевод делает ИИ, поэтому нужен вход. Это бесплатно, через Google или почту. После входа сразу вернёшься сюда.")],
  course: [() => _t("Войди, чтобы смотреть дальше"), () => _t("Первый урок открыт всем. Чтобы продолжить и сохранить прогресс, войди. Это бесплатно.")],
  courses: [() => _t("Войди, чтобы смотреть дальше"), () => _t("Первый урок открыт всем. Чтобы продолжить и сохранить прогресс, войди. Это бесплатно.")],
  food: [() => _t("Войди, чтобы считать по фото"), () => _t("Фото распознаёт ИИ, поэтому нужен вход. Это бесплатно, через Google или почту. Штрихкод работает и без входа.")],
  basket: [() => _t("Войди, чтобы присоединиться"), () => _t("Так ты сможешь отмечать «куплено» и добавлять своё, а все в списке увидят это сразу. Это бесплатно.")],
  books: [() => _t("Войди, чтобы пересказать главу"), () => _t("Пересказ делает ИИ, поэтому нужен вход. Читать свои книги можно и без него. Это бесплатно.")],
  new: [() => _t("Войди, чтобы идти дальше"), () => _t("Первые 3 шага открыты всем. Дальше войди, чтобы путь сохранился и мы напоминали по шагу в день. Это бесплатно.")],
};
/** Services that are a full screen inside the app: on their page they sit in the page's flow. */
const SESS: SvcKey[] = ['quran', 'azkar', 'khutba', 'new', 'umrah', 'basket', 'books'];
const ALL: [SvcKey, string?][] = [['prayer'], ['qibla'], ['quran'], ['azkar'], ['zakat'], ['umrah'], ['food'], ['books'], ['basket'], ['test', 'umrah'], ['courses'], ['new'], ['khutba']];

export function SvcPage({ route }: { route: Route }) {
  const [state, update] = useAppState();
  const today = dayKey(new Date());
  const [ask, setAsk] = useState(false);
  const [need, setNeed] = useState(false);
  const [me, setMe] = useState(authMe());
  const key = route.s === 'course' ? 'courses' : route.s;

  useEffect(() => {
    track(secOf(route), 'page');
    const n = visit(key);
    if (n >= 2 && !authMe() && !asked(key) && key !== 'khutba') {
      const t = setTimeout(() => { markAsked(key); setAsk(true); track(secOf(route), 'signin_offer'); }, 8000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Google sends the person back to /app/: from there auth.ts returns to the address of this moment.
  const keepBack = () => { try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: pre() + here(), at: Date.now() })); } catch { /* */ } };
  const signIn = () => { keepBack(); setAsk(true); };
  useEffect(() => { if (ask) keepBack(); }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps
  /** For steps that need an account: true when signed in, else asks. */
  const gate = () => {
    if (authMe()) return true;
    keepBack(); setNeed(true); setAsk(true); track(secOf(route), 'signin_need');
    return false;
  };
  // Screens inside (books) ask for signing in with an event.
  useEffect(() => { const on = () => { gate(); }; window.addEventListener('lm:signin', on); return () => window.removeEventListener('lm:signin', on); }); // eslint-disable-line react-hooks/exhaustive-deps

  const lang = (l: 'ru' | 'en') => {
    if (l === LANG) return;
    try { localStorage.setItem('lm.halal.lang', l); } catch { /* */ }
    location.href = l === 'en' ? `/en${here()}` : here();
  };

  // A test opens straight on its own screens (they bring their own header).
  const toApp = (q = '') => { track(secOf(route), 'open_app'); location.href = `/app/${q}`; };
  let body: ReactNode;
  if (route.s === 'prayer') body = <PrayerBody state={state} update={update} />;
  else if (route.s === 'qibla') body = <QiblaBody state={state} update={update} today={today} />;
  else if (route.s === 'zakat') body = <Zakat state={state} update={update} l={LANG} />;
  else if (route.s === 'quran') body = <QuranBody state={state} update={update} k={route.k} />;
  else if (route.s === 'azkar') body = <AzkarBody state={state} update={update} today={today} />;
  else if (route.s === 'khutba') body = <KhutbaBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'courses' || route.s === 'course') body = <CoursesBody state={state} update={update} id={route.k} gate={gate} />;
  else if (route.s === 'new') body = <NewBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'food') body = <FoodBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'umrah') body = <UmrahBody state={state} update={update} />;
  else if (route.s === 'basket') body = <BasketBody state={state} update={update} today={today} code={route.k} gate={gate} />;
  else if (route.s === 'books') body = <BooksBody state={state} update={update} />;
  else {
    const k = route.k ?? 'umrah';
    body = (
      <>
        <div className="seg sv-tests" role="group" aria-label={_t("Тесты")}>
          {TESTS.map(([t, n]) => <a key={t} href={`${pre()}/test/${t}`} aria-pressed={t === k} aria-current={t === k ? 'page' : undefined}>{n()}</a>)}
        </div>
        <div className="sv-test">
          {k === 'umrah' && <UmrahTest standalone state={state} update={update} today={today} onExit={() => toApp('?tab=practice')} onUmrah={() => toApp('?umrah')} />}
          {k === 'salah' && <SalahTest standalone state={state} update={update} today={today} onExit={() => toApp('?tab=practice')} onOpen={() => toApp('?tab=practice')} />}
          {k === 'hard' && <SelfTest standalone state={state} update={update} today={today} onExit={() => toApp('?tab=practice')} />}
        </div>
      </>
    );
  }

  const lead = route.s === 'prayer' ? _t("Точное время пяти намазов на сегодня для любого города мира.")
    : route.s === 'qibla' ? _t("Направление на Каабу из любого места и мечети рядом.")
    : route.s === 'zakat' ? _t("Нисаб по золоту или серебру, 2,5% от того, что лежит год. Цифры остаются только на твоём телефоне.")
    : route.s === 'quran' ? _t("114 сур с переводом смыслов и транскрипцией. 240 чтецов, слушать бесплатно.")
    : route.s === 'azkar' ? _t("Утренние и вечерние азкары по «Крепости мусульманина», счётчик нажатием.")
    : route.s === 'khutba' ? _t("Телефон слушает имама и показывает перевод текстом. С арабского, турецкого и английского.")
    : route.s === 'courses' || route.s === 'course' ? _t("Короткие видеоуроки с заметками и тестами. Первый урок каждого курса без входа.")
    : route.s === 'new' ? _t("Для тех, кто недавно принял ислам. 40 маленьких шагов, по одному в день.")
    : route.s === 'food' ? _t("Сфотографируй тарелку, а мы посчитаем калории, белки, жиры и углеводы.")
    : route.s === 'umrah' ? _t("Обряды шаг за шагом, счётчик кругов тавафа и саи, свои дуа. Без входа.")
    : route.s === 'basket' ? (route.k ? _t("Общий список покупок. Все в списке видят, что уже куплено.") : _t("Список покупок с бюджетом. Можно вести вместе с семьёй."))
    : route.s === 'books' ? _t("Читай свои книги: PDF, EPUB, TXT. Пересказ глав по желанию.")
    : _t("Короткие тесты: 3 минуты, ответы видишь только ты.");

  return (
    <div className={`hp sv${SESS.includes(route.s) ? ' sv-wide' : ''}`}>
      <header className="hp-top">
        <div className="hp-bar">
          <b className="hp-brand"><Moon />{NAMES[route.s]()}</b>
          <div className="hp-lang" role="group" aria-label={_t("Язык")}>
            <button type="button" aria-pressed={LANG === 'ru'} onClick={() => lang('ru')}>RU</button>
            <button type="button" aria-pressed={LANG === 'en'} onClick={() => lang('en')}>EN</button>
          </div>
          {me && <span className="hp-me" title={me.email} aria-label={me.email}>{(me.name || me.email || '?').trim()[0]?.toUpperCase()}</span>}
        </div>
        <p>{lead}</p>
      </header>
      <main className="hp-body sv-body">
        {body}
        {!me && <p className="hp-cnt"><span>{route.s === 'khutba' ? _t("Пример без входа, перевод после входа.") : route.s === 'food' ? _t("Штрихкод без входа, фото еды после входа.") : route.s === 'books' ? _t("Читать без входа, пересказ после входа.") : _t("Бесплатно и без регистрации.")}</span><button type="button" className="link-btn" onClick={signIn}>{_t("Войти, чтобы сохранить")}</button></p>}
        <span className="hs-grow" />
        <nav className="sv-more" aria-label={_t("Ещё сервисы")}>
          <small className="fd-lbl">{_t("Ещё бесплатно")}</small>
          <div>
            {ALL.filter(([s]) => s !== route.s && !(s === 'courses' && route.s === 'course')).map(([s, k]) => (
              <a key={s} href={`${pre()}/${k ? `${s}/${k}` : s}`} onClick={() => track(secOf(route), `go_${s}`)}>{NAMES[s]()}</a>
            ))}
            <a href={`${pre()}/halal`} onClick={() => track(secOf(route), 'go_halal')}>{_t("Халяль-сканер")}</a>
            <a href={`${pre()}/services`} onClick={() => track(secOf(route), 'go_services')}>{_t("Все сервисы")}</a>
          </div>
        </nav>
        <a className="hp-lm" href="/app/" onClick={() => track(secOf(route), 'open_app')}>
          <span className="hp-lm-ic" aria-hidden="true"><Moon /></span>
          <span><b>{_t("Это часть Living Muslim")}</b><small>{_t("Намаз, привычки, Коран и круги в одном приложении")}</small></span>
          <em>{_t("Открыть")}</em>
        </a>
        <p className="fp-note"><a href="/privacy.html">{_t("Приватность")}</a></p>
      </main>
      {ask && (
        <div className="hp-ask">
          <EmailSheet why="svc" name={authMe()?.name || ''}
            head={need && NEED[route.s] ? NEED[route.s]![0]() : ASK[route.s]()}
            text={need && NEED[route.s] ? NEED[route.s]![1]() : _t("Войди одним нажатием, и всё, что ты здесь отметил, будет с тобой в Living Muslim на любом телефоне. Это бесплатно.")}
            onClose={(r) => {
              setAsk(false); setNeed(false);
              try { localStorage.removeItem('lm.halalBack'); } catch { /* */ }
              if (r?.signedIn) { setMe(authMe()); track(secOf(route), 'signin_done'); }
            }} />
        </div>
      )}
    </div>
  );
}

type Upd = ReturnType<typeof useAppState>[1];
type St = ReturnType<typeof useAppState>[0];

/** The place: from the link a friend sent, else roughly from the internet; «Где я» asks the phone. */
function usePlace(state: St, update: Upd) {
  const [busy, setBusy] = useState('');
  const set = (p: { name: string; lat: number; lng: number }, by: 'ip' | 'phone' | 'me') =>
    update((s) => ({ ...s, settings: { ...s.settings, place: p.name, lat: p.lat, lng: p.lng, placeBy: by } }));
  useEffect(() => {
    if (!placeUnset(state)) return;
    const q = new URLSearchParams(location.search);
    const lat = Number(q.get('lat')), lng = Number(q.get('lng')), c = (q.get('c') || '').slice(0, 40);
    // A friend's link: their city is a good first guess (people share with those nearby), then the internet.
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && q.has('lat') && c) { set({ name: c, lat, lng }, 'ip'); return; }
    setBusy('ip');
    void ipSpot().then((p) => { if (p) set(p, 'ip'); setBusy(''); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const whereAmI = async () => {
    setBusy('phone');
    const r = await phoneSpot();
    if ('pos' in r) set({ name: await cityName(r.pos.lat, r.pos.lng), ...r.pos }, 'phone');
    setBusy(r && 'err' in r ? r.err : '');
  };
  return { busy, whereAmI, pick: (p: { name: string; lat: number; lng: number }) => set(p, 'me') };
}

function PlaceRow({ state, place }: { state: St; place: ReturnType<typeof usePlace> }) {
  const [edit, setEdit] = useState(false);
  const s = state.settings;
  return (
    <>
      <div className="sv-place">
        <span>{place.busy === 'ip' || place.busy === 'phone' ? _t("Ищу, где ты…") : s.place}</span>
        <button type="button" className="sv-chip" onClick={() => setEdit(!edit)} aria-expanded={edit}>{_t("Сменить город")}</button>
        <button type="button" className="sv-chip" onClick={place.whereAmI} disabled={place.busy === 'phone'}>{_t("Где я")}</button>
      </div>
      {place.busy === 'denied' && <p className="tiny">{_t("Телефон не дал место. Выбери город сам.")}</p>}
      {edit && <CityPicker value={{ name: s.place, lat: s.lat, lng: s.lng }} onPick={(p) => { place.pick(p); setEdit(false); }} />}
    </>
  );
}

function PrayerBody({ state, update }: { state: St; update: Upd }) {
  const place = usePlace(state, update);
  const s = state.settings;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const times = useMemo(() => prayerTimes(s, now), [s, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps
  const { next } = windowState(times, now);
  // After Isha the next one is tomorrow's Fajr.
  const nextAt = next ? times[next] : prayerTimes(s, new Date(now.getTime() + 864e5)).fajr;
  const nextName = ANCHOR_LABEL[next ?? 'fajr'].ru;
  const mins = Math.max(0, Math.round((nextAt.getTime() - now.getTime()) / 60000));
  const left = mins >= 60 ? _tj("{0} ч {1} мин", Math.floor(mins / 60), mins % 60) : _tj("{0} мин", mins);
  const day0 = new Intl.DateTimeFormat(LOC, { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const day = day0.charAt(0).toUpperCase() + day0.slice(1);
  const friday = now.getDay() === 5;
  const row = (a: Anchor | 'sunrise') => {
    const name = a === 'sunrise' ? _t("Восход") : a === 'dhuhr' && friday ? `${ANCHOR_LABEL.dhuhr.ru} · ${_t("Джума")}` : ANCHOR_LABEL[a].ru;
    return <div key={a} className={`sv-pt${a === (next ?? 'fajr') ? ' now' : ''}`}><span>{name}</span><b>{hhmm(times[a])}</b></div>;
  };
  return (
    <>
      <PlaceRow state={state} place={place} />
      <div className="h-card sv-next"><small>{day}</small><b>{_tj("{0} через {1}", nextName, left)}</b></div>
      <div className="h-card sv-times">{(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map(row)}</div>
      <div className="seg" role="group" aria-label={_t("Мазхаб для Асра")}>
        {(['shafi', 'hanafi'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={s.madhab === m} onClick={() => update((x) => ({ ...x, settings: { ...x.settings, madhab: m } }))}>
            {m === 'shafi' ? _t("Аср: шафии, малики, ханбали") : _t("Аср: ханафи")}
          </button>
        ))}
      </div>
      <ShareBtn label={_t("Поделиться временем намаза")} spec={prayerSpec(s, times)} />
      <a className="ghost-btn sv-link" href={`${pre()}/qibla`}>{_t("Кибла отсюда")}</a>
      <p className="tiny">{_t("Расчёт: Всемирная исламская лига. В приложении можно выбрать другой способ и подогнать минуты под свою мечеть, там же азан.")}</p>
    </>
  );
}

function QiblaBody({ state, update, today }: { state: St; update: Upd; today: string }) {
  const place = usePlace(state, update);
  const s = state.settings;
  const [tab, setTab] = useState<'qibla' | 'mosques'>('qibla');
  return (
    <>
      <PlaceRow state={state} place={place} />
      <div className="seg">
        {([['qibla', _t("Кибла")], ['mosques', _t("Мечети рядом")]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div className="h-wrap sv-qibla">
        {tab === 'qibla' ? <Qibla lat={s.lat} lng={s.lng} place={s.place} /> : <Mosques state={state} update={update} today={today} />}
      </div>
      <ShareBtn label={_t("Поделиться киблой")} spec={qiblaSpec()} />
      <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза здесь")}</a>
    </>
  );
}


// ───── Wave 2 ─────

/** /quran, /quran/36, /quran/94/5: the app's Quran in the page; the address follows the open surah and ayah. */
function QuranBody({ state, update, k }: { state: St; update: Upd; k?: string }) {
  const [n, a] = (k ?? '').split('/').map(Number);
  const okN = n >= 1 && n <= 114 ? n : undefined;
  return (
    <>
      <div className="sv-sess">
        <Quran page state={state} update={update} startSurah={okN} startAyah={okN && a > 0 ? a : undefined}
          onExit={() => undefined} onFinish={() => undefined}
          onRoute={(s, ay) => moveTo(s ? `/quran/${s}${ay ? `/${ay}` : ''}` : '/quran')} />
      </div>
      <ShareBtn ghost label={_t("Поделиться Кораном")} spec={quranHomeSpec()} />
    </>
  );
}

/** /azkar: morning or evening by the time of day, the tap counter, «Напомнить другу». */
function AzkarBody({ state, update, today }: { state: St; update: Upd; today: string }) {
  return (
    <div className="sv-sess sv-dark">
      <Azkar page state={state} update={update} today={today} onExit={() => undefined} />
    </div>
  );
}

/** /khutba: what it does and an example without signing in; listening needs an account (the translation is AI). */
function KhutbaBody({ state, update, today, gate }: { state: St; update: Upd; today: string; gate: () => boolean }) {
  const d = new Date();
  const days = (5 - d.getDay() + 7) % 7;
  const when = days === 0 ? _t("Джума сегодня") : days === 1 ? _t("Джума завтра") : _tj("Джума через {0} дн.", days);
  return (
    <>
      <div className="h-card sv-kh-ex">
        <small className="fd-lbl">{LANG === 'en' ? _t("Пример · арабский → английский") : _t("Пример · арабский → русский")}</small>
        <p lang="ar" dir="rtl" className="sv-kh-ar">اتَّقُوا اللَّهَ وَاعْلَمُوا أَنَّكُمْ مُلَاقُوهُ</p>
        <p>{_t("«…Бойтесь Аллаха и знайте, что вы встретитесь с Ним. Будьте добры к родителям…»")}</p>
        <small>{when}</small>
      </div>
      <div className="sv-sess">
        <Khutba page gate={gate} state={state} update={update} today={today} onClose={() => undefined} />
      </div>
      <ShareBtn ghost label={_t("Поделиться")} spec={khutbaSpec()} />
    </>
  );
}

/** /courses and /course/<id>: lesson 1 of every course for everyone, the rest after signing in. */
function CoursesBody({ state, update, id, gate }: { state: St; update: Upd; id?: string; gate: () => boolean }) {
  const [open, setOpen] = useState(id);
  return (
    <>
      <Videos state={state} update={update} open={id} onExit={() => undefined} onFinish={() => undefined}
        page={{
          locked: (i) => i > 0 && !authMe(),
          onLocked: () => { gate(); },
          onRoute: (c) => { setOpen(c); moveTo(c ? `/course/${c}` : '/courses'); },
        }} />
      {!open && <ShareBtn ghost label={_t("Поделиться курсами")} spec={coursesSpec()} />}
    </>
  );
}

/** /new: «Новый путь», the first three steps for everyone. */
function NewBody({ state, update, today, gate }: { state: St; update: Upd; today: string; gate: () => boolean }) {
  const prayer = windowState(prayerTimes(state.settings, new Date()), new Date()).current ?? 'fajr';
  const OUT: Record<OutGo, string> = { qibla: '/qibla', mosques: '/qibla', azkar: '/azkar', quran: '/quran', circle: '/app/?tab=circle', habit: '/app/?tab=practice' };
  return (
    <>
      <div className="sv-sess">
        <PathScreen page state={state} update={update} today={today} prayer={prayer} start={{ v: 'list' }}
          onClose={() => undefined}
          onGo={(g) => { location.href = OUT[g].startsWith('/app') ? OUT[g] : pre() + OUT[g]; }}
          locked={(n) => n > 3 && !authMe()} onLocked={() => { gate(); }} />
      </div>
    </>
  );
}


// ───── Wave 3 (04.12.2026) ─────

const MEALS = (): Record<'b' | 'l' | 'd', string> => ({ b: _t("Завтрак"), l: _t("Обед"), d: _t("Ужин") });
type FoodLog = NonNullable<NonNullable<St['food']>['log']>[string];
/** /food: calories by a photo of the plate (signed in, the same daily limit as in the app) or by a barcode (free). */
function FoodBody({ state, update, today, gate }: { state: St; update: Upd; today: string; gate: () => boolean }) {
  const h = new Date().getHours();
  const meal: 'b' | 'l' | 'd' = h < 11 ? 'b' : h < 16 ? 'l' : 'd';
  const log: FoodLog = state.food?.log?.[today] ?? [];
  const tot = log.reduce((a, x) => ({ k: a.k + (x.k || 0), p: a.p + (x.p || 0), f: a.f + (x.f || 0), c: a.c + (x.c || 0) }), { k: 0, p: 0, f: 0, c: 0 });
  const add = (items: FoodLog) => update((s) => {
    const f = { meals: {}, rules: ['sweet'], clean: {}, sunna: {}, weight: {}, ...(s.food ?? {}) };
    return { ...s, food: { ...f, log: { ...(f.log ?? {}), [today]: [...(f.log?.[today] ?? []), ...items] } } };
  });
  const box = (v: number, l: string) => <div><b>{Math.round(v)}</b><small>{l}</small></div>;
  return (
    <>
      {log.length ? (
        <div className="h-card sv-food">
          <small className="fd-lbl">{_t("Сегодня")}</small>
          <div className="sv-kc">{box(tot.k, _t("ккал"))}{box(tot.p, _t("белки"))}{box(tot.f, _t("жиры"))}{box(tot.c, _t("углеводы"))}</div>
          <ul className="sv-food-l">{log.slice(-6).map((x) => <li key={x.id}><span>{x.n}</span><small>{_tj("{0} г · {1} ккал", x.g, x.k)}</small></li>)}</ul>
        </div>
      ) : (
        <div className="h-card sv-food">
          <small className="fd-lbl">{_t("Пример")}</small>
          <b className="sv-food-h">{_t("Плов с курицей · ~350 г")}</b>
          <div className="sv-kc">{box(620, _t("ккал"))}{box(32, _t("белки"))}{box(21, _t("жиры"))}{box(74, _t("углеводы"))}</div>
          <p className="tiny">{_t("Оценка по фото, точность ±20–30%. Граммы можно поправить.")}</p>
        </div>
      )}
      <PhotoEntry today={today} meal={meal} mealLabel={MEALS()[meal]} onAdd={add} gate={gate} />
      <ShareBtn ghost label={_t("Посоветовать другу")} spec={foodSpec()} />
      <a className="ghost-btn sv-link" href="/app/?tab=practice">{_t("Весь дневник питания в приложении")}</a>
    </>
  );
}

/** /umrah: the guide (rites, preparation, own duas) with the tawaf and sa'i counters; groups and trips stay in the app. */
function UmrahBody({ state, update }: { state: St; update: Upd }) {
  // No assistant here: its button lives in the app.
  const st = useMemo(() => ({ ...state, settings: { ...state.settings, aiFab: false } }), [state]);
  return (
    <>
      <div className="sv-sess"><Umrah page state={st} update={update} onExit={() => undefined} /></div>
      <ShareBtn ghost label={_t("Отправить гид тому, кто едет")} spec={umrahSpec()} />
      <a className="ghost-btn sv-link" href="/app/?umrah">{_t("Группа, гиды и поездка в приложении")}</a>
    </>
  );
}

/** /basket: the list with a budget; /basket/CODE: someone's family list, seen before signing in, joined after. */
function BasketBody({ state, update, today, code, gate }: { state: St; update: Upd; today: string; code?: string; gate: () => boolean }) {
  const [peek, setPeek] = useState<Awaited<ReturnType<typeof basketPeek>> | null>(null);
  useEffect(() => { if (code) void basketPeek(code).then(setPeek); }, [code]);
  if (!code) return <div className="sv-sess"><Basket page state={state} update={update} today={today} onExit={() => undefined} /></div>;
  const join = () => { track('basket', 'join_page'); if (gate()) location.href = `/app/?basket=${encodeURIComponent(code)}`; };
  const p = peek && typeof peek === 'object' ? peek : null;
  const todo = p ? p.items.filter((x) => !x.got) : [];
  const got = p ? p.items.filter((x) => x.got) : [];
  return (
    <>
      <div className="h-card sv-bk">
        {!peek && <p className="tiny">{_t("Открываю список…")}</p>}
        {peek === 'nocode' && <p>{_t("Такого списка нет. Возможно, его уже удалили. Попроси прислать ссылку ещё раз.")}</p>}
        {(peek === 'net' || peek === 'nosql') && <p>{_tj("Список с кодом {0}. Чтобы увидеть его, присоединись.", code)}</p>}
        {p && (
          <>
            <b className="sv-bk-h">{p.name ? _tj("Список: {0}", p.name) : _t("Общий список покупок")}</b>
            <small className="tiny">{_tj("В списке {0} чел. · код {1}", p.members, code)}</small>
            {todo.length > 0 && <small className="fd-lbl">{_tj("Нужно купить · {0}", todo.length)}</small>}
            <ul className="sv-bk-l">
              {todo.map((x, i) => <li key={`t${i}`}><i aria-hidden="true" /><span>{x.name}{x.qty > 1 ? ` × ${x.qty}` : ''}</span>{x.by && <small>{x.by}</small>}</li>)}
              {got.map((x, i) => <li key={`g${i}`} className="on"><i aria-hidden="true">✓</i><span>{x.name}</span><small>{_t("куплено")}</small></li>)}
            </ul>
            {!p.items.length && <p className="tiny">{_t("Пока пусто. Присоединись и добавь первое.")}</p>}
          </>
        )}
      </div>
      {peek !== 'nocode' && <button type="button" className="pri-btn" onClick={join}>{_t("Присоединиться к списку")}</button>}
      {!authMe() && peek !== 'nocode' && <p className="tiny sv-c">{_t("Вход через Google или почту, 10 секунд")}</p>}
      <a className="ghost-btn sv-link" href={`${pre()}/basket`}>{_t("Свой список покупок")}</a>
    </>
  );
}

/** /books: own books stay on the phone; AI retelling after signing in. */
function BooksBody({ state, update }: { state: St; update: Upd }) {
  return (
    <>
      <div className="sv-sess"><Books page state={state} update={update} onExit={() => undefined} onFinish={() => undefined} /></div>
      <ShareBtn ghost label={_t("Поделиться")} spec={booksHomeSpec()} />
    </>
  );
}
