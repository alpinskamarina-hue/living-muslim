// Services on their own addresses (wave 1, mockup approved 04.12.2026), made like /halal:
// living-muslim.app/prayer, /qibla, /zakat and /test/umrah | salah | hard (and /en/…). Wave 2 (approved the same
// day): /quran (/quran/36, /quran/94/5), /azkar, /khutba, /courses and /course/<id>, /new. They open without the
// landing, the app's tabs or signing in; signing in is needed only where AI works (khutba) or to go on
// (a course after lesson 1, «Новый путь» after step 3). They use the same data on this phone as the app (one store), so a
// person who already uses the app sees their own city, madhab and zakat. No limit (nothing here costs money);
// signing in is offered gently once, on the second visit, to keep everything on any phone.
import { TgStart } from './Together';
import { ResultShare } from './ResultShare';
import { ReturnTomorrow } from './ReturnTomorrow';
import { posterHit } from '../poster';
import { PrayerCityBody, CitiesBody, MosquePrayerBody, isCity, cityLead } from './CityPrayer';
import { RamadanMail } from './RamadanMail';
import { RamadanCityBody, RamadanCitiesBody, isRmCity, rmLead } from './RamadanCity';
import { QiblaCityBody, isQiblaCity, qiblaLead } from './QiblaCity';
import { JobsApp, jobsLead } from './JobsPage';
import { TibbApp, isTibb, tibbLead } from './TibbPage';
import { BusinessApp, businessLead, isBusiness } from './BusinessPage';
import { DuaBody, DuaHomeBody, duaLead, isDua } from './DuaPage';
import { NamazBody, namazLead } from './NamazPage';
import { CountryBody } from './CityPrayer';
import { isCloud } from '../cloud';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAppState } from '../store';
import { dayKey, hhmm } from '../dates';
import { prayerTimes, windowState } from '../prayer';
import { ANCHOR_LABEL, type Anchor } from '../types';
import { cityName, ipSpot, phoneSpot, placeUnset } from '../autoPlace';
import { authMe } from '../auth';
import { LANG, LOC, _t, _tj, nw } from '../i18n';
import { deviceId, friendSignedIn, fromFriend, track } from '../usage';
import { refNameOf, refOpened, refStarted } from '../refLink';
import { EmailSheet } from './EmailSheet';
import { CityPicker } from './CityPicker';
import { Qibla } from './Safar';
import { Mosques, PrayerMosque } from './Mosques';
import { PlacePicker } from './GMap';
import { hasGmaps } from '../gmaps';
import { Zakat } from './Zakat';
import { ZakatFaq } from './ZakatFaq';
import { SvcAbout } from './SvcAbout';
import { useNikahAppReady } from '../nikahApp';
const NikahApp = lazyNamed(() => import('./NikahApp').then((m) => m.NikahApp));
const FoodApp = lazyNamed(() => import('./FoodApp').then((m) => m.FoodApp));
import { UmrahTest } from './UmrahTest';
import { SalahTest } from './SalahTest';
import { SelfTest } from './SelfTest';
import { Moon, ShareBtn, type SvcKey, type TestKey } from './SvcShare';
import { SvcMore } from './SvcMore';
import { arabicSpec, englishSpec, askSpec, booksHomeSpec, coursesSpec, foodSpec, khutbaSpec, mosquesSpec, prayerSpec, qiblaSpec, quranHomeSpec, ramadanSpec, umrahSpec, workoutSpec } from './SvcSpecs';
import { ramadanDay, ramadanMonth } from '../ramadan';
import { addDays, fromKey } from '../dates';
import { type AiMsg, loadChat, saveChat } from '../assistant';
import { basketPeek } from '../basketCloud';
import { lazyNamed } from '../lazy';
import { NikahBody } from './NikahSvc';
import { ThemeSwitch } from './ThemeSwitch';
import { AccountBtn } from './AccountBtn';
import { SvcOwnAi } from './SvcOwnAi';
import { effectiveTheme, setCurrentTheme, sysPrefersDark, themeMode } from '../theme';
import { here as placeOf } from '../safar';
import type { OutGo } from './NewPathScreens';

const Quran = lazyNamed(() => import('./Quran').then((m) => m.Quran));
const Azkar = lazyNamed(() => import('./Azkar').then((m) => m.Azkar));
const Khutba = lazyNamed(() => import('./Khutba').then((m) => m.Khutba));
const Videos = lazyNamed(() => import('./Videos').then((m) => m.Videos));
const PathScreen = lazyNamed(() => import('./NewPathScreens').then((m) => m.PathScreen));
const Umrah = lazyNamed(() => import('./Umrah').then((m) => m.Umrah));
const Basket = lazyNamed(() => import('./Basket').then((m) => m.Basket));
const WorkoutApp = lazyNamed(() => import('./WorkoutApp').then((m) => m.WorkoutApp));
const BooksApp = lazyNamed(() => import('./BooksApp').then((m) => m.BooksApp));
const PhotoEntry = lazyNamed(() => import('./FoodPhoto').then((m) => m.PhotoEntry));
const Ramadan = lazyNamed(() => import('./Ramadan').then((m) => m.Ramadan));
const ArabicApp = lazyNamed(() => import('./ArabicApp').then((m) => m.ArabicApp));
const EnglishApp = lazyNamed(() => import('./EnglishApp').then((m) => m.EnglishApp));
const Health = lazyNamed(() => import('./Health').then((m) => m.Health));

export interface Route { s: SvcKey; k?: string }

/** Which service this address is, or null. */
export function svcRoute(path = location.pathname): Route | null {
  // QR-плакаты для мечетей: /m/<code> is one mosque's prayer times
  const mm = path.match(/^\/(?:en\/)?m\/([a-z0-9-]{3,30})\/?$/);
  if (mm) return { s: 'prayer', k: `m:${mm[1]}` };
  // «Рамадан 2027 в <городе>» (06.12.2026): /ramadan-2027 and /ramadan-2027/<city>
  const rc = path.match(/^\/(?:en\/)?ramadan-2027(?:\/([a-z0-9-]{2,40}))?\/?$/);
  if (rc) { const k = rc[1] ?? 'cities'; return isRmCity(k) ? { s: 'ramadan', k } : null; }
  // «Дуа на каждый случай» (06.12.2026): /dua and /dua/<slug>
  const du = path.match(/^\/(?:en\/)?dua(?:\/([a-z0-9-]{2,60}))?\/?$/);
  if (du) return isDua(du[1]) ? { s: 'dua', k: du[1] } : null;
  // «Работа» (30.12.2026)
  if (/^\/(?:en\/)?jobs(?:\/app)?\/?$/.test(path)) return { s: 'jobs' }; // /jobs itself is a landing, the service opens at /jobs/app
  // «Медицина Пророка ﷺ» (30.12.2026): /tibb and /tibb/<a situation or a remedy>
  const tb = path.match(/^\/(?:en\/)?tibb(?:\/([a-z0-9-]{2,60}))?\/?$/);
  if (tb) return !tb[1] || tb[1] === 'app' ? { s: 'tibb' } : isTibb(tb[1]) ? { s: 'tibb', k: tb[1] } : null; // /tibb itself is a landing, the reference opens at /tibb/app
  // «Исламский бизнес» (30.12.2026): /business and /business/<a situation>
  const bz = path.match(/^\/(?:en\/)?business(?:\/([a-z0-9-]{2,60}))?\/?$/);
  if (bz) return !bz[1] || bz[1] === 'app' ? { s: 'business' } : isBusiness(bz[1]) ? { s: 'business', k: bz[1] } : null; // /business itself is a landing, the service opens at /business/app
  // «Как совершать намаз» (06.12.2026): /namaz, /en/how-to-pray
  if (/^\/(?:en\/)?(?:namaz|how-to-pray)\/?$/.test(path)) return { s: 'namaz' };
  const m = path.match(/^\/(?:en\/)?(prayer|qibla|mosques|zakat|test|quran|azkar|khutba|courses|course|new|food|umrah|basket|books|ramadan|arabic|english|workout|ask|nikah)(?:\/([^?#]*?))?\/?$/);
  if (!m) return null;
  const s = m[1] as SvcKey, k = m[2] ?? '';
  if (s === 'test') return /^(umrah|salah|hard)?$/.test(k) ? { s, k: (k as TestKey) || 'umrah' } : null;
  if (s === 'quran') return /^(\d{1,3}(\/\d{1,3})?)?$/.test(k) ? { s, k: k || undefined } : null;
  if (s === 'course') return /^[\w-]{1,64}$/.test(k) ? { s, k } : null;
  if (s === 'prayer') return !k ? { s } : isCity(k.toLowerCase()) ? { s, k: k.toLowerCase() } : null;
  if (s === 'qibla') return !k ? { s } : isQiblaCity(k.toLowerCase()) ? { s, k: k.toLowerCase() } : null;
  if (s === 'basket') return !k ? { s } : /^[a-z0-9]{4,12}$/i.test(k) ? { s, k: k.toUpperCase() } : null;
  // /arabic and /english are the mini-apps' landings since 13.12.2026; the mini-apps themselves open at /<svc>/app.
  if (s === 'arabic' || s === 'english' || s === 'umrah' || s === 'food' || s === 'books' || s === 'workout') return !k || k === 'app' ? { s } : null;
  if (s === 'nikah') return !k || k === 'app' ? { s } : /^(tools|my|questions|test|(wali|a|m|p)\/[a-z0-9]{6,12})$/.test(k) ? { s, k } : null;
  return k ? null : { s };
}

const pre = () => (LANG === 'en' ? '/en' : '');
/** The address now, without /en (the Quran and courses move it as the person reads). */
const here = () => location.pathname.replace(/^\/en(?=\/)/, '').replace(/\/$/, '') || '/';
const SEC: Partial<Record<SvcKey, string>> = { zakat: 'sadaqa', courses: 'videos', course: 'videos', new: 'newpath', workout: 'health', ask: 'assistant' };
const secOf = (r: Route) => (r.s === 'test' ? (r.k === 'hard' ? 'tests' : `test-${r.k}`) : SEC[r.s] ?? r.s);
/** Keeps the address in step without a reload. */
const moveTo = (p: string) => { try { if (pre() + p !== location.pathname) history.replaceState(null, '', pre() + p); } catch { /* */ } };

/** The service's name as people see it (for the assistant on the page). */
export const svcName = (k: SvcKey) => NAMES[k]();
const NAMES: Record<SvcKey, () => string> = {
  halal: () => _t("Халяль-сканер"), services: () => _t("Сервисы"),
  prayer: () => _t("Время намаза"), qibla: () => _t("Кибла"), mosques: () => _t("Мечети рядом"), zakat: () => _t("Закят"), test: () => _t("Тесты"),
  quran: () => _t("Коран"), azkar: () => _t("Азкары"), khutba: () => _t("Перевод хутбы"), courses: () => _t("Курсы"), course: () => _t("Курсы"), new: () => _t("Новый путь"),
  food: () => _t("Калории по фото"), umrah: () => _t("Умра"), basket: () => _t("Покупки"), books: () => _t("Книги"),
  ramadan: () => _t("Рамадан"), arabic: () => _t("Арабский по дням"), english: () => _t("Английский по дням"), workout: () => _t("Тренировка дня"), ask: () => _t("Спроси помощника"), nikah: () => _t("Никах"),
  dua: () => _t("Дуа"), tibb: () => _t("Медицина Пророка ﷺ"), jobs: () => _t("Работа"), business: () => _t("Исламский бизнес"), namaz: () => _t("Как совершать намаз"), games: () => _t("Детские игры"),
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
  halal: () => _t("Сохранить твои проверки?"), services: () => _t("Сохранить твои сервисы?"),
  prayer: () => _t("Сохранить твой город и мазхаб?"),
  qibla: () => _t("Сохранить твоё место?"),
  mosques: () => _t("Сохранить твою мечеть?"),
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
  ramadan: () => _t("Сохранить подготовку и посты?"),
  arabic: () => _t("Сохранить прогресс курса?"),
  english: () => _t("Сохранить прогресс курса?"),
  workout: () => _t("Сохранить тренировки и серию?"),
  ask: () => _t("Продолжить разговор с помощником?"),
  nikah: () => _t("Сохранить ответы и начать анкету?"),
  dua: () => _t("Сохранить твои дуа?"),
  jobs: () => _t("Держать поиск работы под рукой?"),
  tibb: () => _t("Держать справочник под рукой?"),
  business: () => _t("Держать справочник под рукой?"),
  namaz: () => _t("Сохранить твой путь в намазе?"),
  games: () => '', // «Детские игры» have no page of this kind: /games is the landing
};

/** When signing in is needed to go on (not just offered). */
const NEED: Partial<Record<SvcKey, [() => string, () => string]>> = {
  khutba: [() => _t("Войди, чтобы начать перевод"), () => _t("Перевод делает ИИ, поэтому нужен вход. Это бесплатно, через Google или почту. После входа сразу вернёшься сюда.")],
  course: [() => _t("Войди, чтобы смотреть дальше"), () => _t("Первый урок открыт всем. Чтобы продолжить и сохранить прогресс, войди. Это бесплатно.")],
  courses: [() => _t("Войди, чтобы смотреть дальше"), () => _t("Первый урок открыт всем. Чтобы продолжить и сохранить прогресс, войди. Это бесплатно.")],
  food: [() => _t("Войди, чтобы считать по фото"), () => _t("Фото распознаёт ИИ, поэтому нужен вход. Это бесплатно, через Google или почту. Штрихкод работает и без входа.")],
  basket: [() => _t("Войди, чтобы присоединиться"), () => _t("Так ты сможешь отмечать «куплено» и добавлять своё, а все в списке увидят это сразу. Это бесплатно.")],
  books: [() => _t("Войди, чтобы пересказать главу"), () => _t("Пересказ делает ИИ, поэтому нужен вход. Читать свои книги можно и без него. Это бесплатно.")],
  arabic: [() => _t("Войди, чтобы учить дальше"), () => _t("Первые 3 дня открыты всем. Дальше войди, чтобы прогресс сохранился на любом телефоне. Это бесплатно.")],
  english: [() => _t("Войди, чтобы учить дальше"), () => _t("Первые 3 дня открыты всем. Дальше войди, чтобы прогресс сохранился на любом телефоне. Это бесплатно.")],
  ask: [() => _t("Войди, чтобы спрашивать дальше"), () => _t("Без входа 2 вопроса в день. После входа до 30 вопросов в день, и помощник помнит разговор. Это бесплатно.")],
  nikah: [() => _t("Войди для анкеты никаха"), () => _t("Анкета, вали и предложения доступны только после входа, чтобы всё было только твоим. Это бесплатно, через Google или почту. После входа сразу вернёшься сюда.")],
  new: [() => _t("Войди, чтобы идти дальше"), () => _t("Первые 3 шага открыты всем. Дальше войди, чтобы путь сохранился и мы напоминали по шагу в день. Это бесплатно.")],
};
/** Services that are a full screen inside the app: on their page they sit in the page's flow. */
const SESS: SvcKey[] = ['quran', 'azkar', 'khutba', 'new', 'umrah', 'basket', 'books', 'ramadan', 'arabic', 'english', 'workout'];

export function SvcPage({ route }: { route: Route }) {
  const [state, update] = useAppState();
  const today = dayKey(new Date());
  const [ask, setAsk] = useState(false);
  const [need, setNeed] = useState(false);
  const [me, setMe] = useState(authMe());
  const nikahApp = useNikahAppReady();
  const [from, setFrom] = useState('');
  const key = route.s === 'course' ? 'courses' : route.s;
  // The theme as in the app (05.12.2026, Nasim): «после Магриба», light, dark or like the phone; switch in the header.
  const [now, setNow] = useState(new Date());
  const [sysDark, setSysDark] = useState(sysPrefersDark);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => setSysDark(m.matches);
    m.addEventListener?.('change', f);
    return () => { clearInterval(t); m.removeEventListener?.('change', f); };
  }, []);
  const pl = placeOf(state, today);
  const times = useMemo(() => prayerTimes({ ...pl, offsets: state.settings.offsets }, now), [today, pl.lat, pl.lng, pl.method, pl.madhab]); // eslint-disable-line react-hooks/exhaustive-deps
  const theme = effectiveTheme(themeMode(state.settings), times, now, sysDark);
  setCurrentTheme(theme);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('lm.theme', theme); } catch { /* */ }
  }, [theme]);

  useEffect(() => {
    track(secOf(route), 'page');
    if (/[?&]pwa=1\b/.test(location.search)) track(secOf(route), 'pwa_open');
    // the Friday table card of a mosque poster (QR-плакаты): /khutba?mq=<code>
    if (route.s === 'khutba') { const mq = new URLSearchParams(location.search).get('mq'); if (mq) posterHit(mq.toLowerCase(), 'khutba', 'open'); }
    if (/[?&]r=s\b/.test(location.search)) fromFriend(secOf(route), Boolean(authMe()));
    const f = refOpened(secOf(route));
    if (f) void refNameOf(f).then((n) => n && setFrom(n));
    refStarted(Boolean(authMe()));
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
    location.href = route.s === 'namaz' ? (l === 'en' ? '/en/how-to-pray' : '/namaz') : l === 'en' ? `/en${here()}` : here();
  };

  // A test opens straight on its own screens (they bring their own header).
  const toApp = (q = '') => { track(secOf(route), 'open_app'); location.href = `/app/${q}`; };
  let body: ReactNode;
  if (route.s === 'prayer' && route.k?.startsWith('m:')) body = <MosquePrayerBody code={route.k.slice(2)} state={state} update={update} />;
  else if (route.s === 'prayer' && route.k?.startsWith('country/')) body = <CountryBody slug={route.k.slice(8)} />;
  else if (route.s === 'prayer' && route.k) body = route.k === 'cities' ? <CitiesBody /> : <PrayerCityBody slug={route.k} state={state} />;
  else if (route.s === 'prayer') body = <PrayerBody state={state} update={update} />;
  else if (route.s === 'qibla' && route.k) body = <QiblaCityBody slug={route.k} />;
  else if (route.s === 'qibla') body = <QiblaBody state={state} update={update} />;
  else if (route.s === 'mosques') body = <MosquesBody state={state} update={update} today={today} />;
  else if (route.s === 'zakat') body = <><Zakat state={state} update={update} l={LANG} /><ZakatFaq /></>;
  else if (route.s === 'quran') body = <QuranBody state={state} update={update} k={route.k} />;
  else if (route.s === 'azkar') body = <AzkarBody state={state} update={update} today={today} />;
  else if (route.s === 'khutba') body = <KhutbaBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'courses' || route.s === 'course') body = <CoursesBody state={state} update={update} id={route.k} gate={gate} />;
  else if (route.s === 'new') body = <NewBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'food') body = <FoodBody state={state} update={update} today={today} gate={gate} />;
  else if (route.s === 'umrah') body = <UmrahBody state={state} update={update} />;
  else if (route.s === 'basket') body = <BasketBody state={state} update={update} today={today} code={route.k} gate={gate} />;
  else if (route.s === 'books') body = <BooksBody state={state} update={update} />;
  else if (route.s === 'ramadan' && route.k) body = route.k === 'cities' ? <RamadanCitiesBody /> : <RamadanCityBody slug={route.k} state={state} />;
  else if (route.s === 'ramadan') body = <RamadanBody state={state} update={update} today={today} />;
  else if (route.s === 'arabic' || route.s === 'english') body = <LangBody lang={route.s === 'arabic' ? 'ar' : 'en'} state={state} update={update} gate={gate} />;
  else if (route.s === 'workout') body = <WorkoutBody state={state} update={update} today={today} />;
  else if (route.s === 'ask') body = <AskBody state={state} update={update} gate={gate} />;
  else if (route.s === 'nikah') body = <NikahBody k={route.k} gate={gate} />;
  else if (route.s === 'namaz') body = <NamazBody />;
  else if (route.s === 'jobs') body = <JobsApp />;
  else if (route.s === 'tibb') body = <TibbApp k={route.k} />;
  else if (route.s === 'business') body = <BusinessApp k={route.k} state={state} update={update} />;
  else if (route.s === 'dua') body = route.k ? <DuaBody slug={route.k} /> : <DuaHomeBody />;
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

  const lead = route.s === 'namaz' ? namazLead() : route.s === 'dua' ? duaLead(route.k) : route.s === 'jobs' ? jobsLead() : route.s === 'tibb' ? tibbLead(route.k) : route.s === 'business' ? businessLead()
    : route.s === 'ramadan' && route.k ? rmLead(route.k)
    : route.s === 'qibla' && route.k ? qiblaLead(route.k)
    : route.s === 'prayer' && route.k ? cityLead(route.k)
    : route.s === 'prayer' ? _t("Точное время пяти намазов на сегодня для любого города мира.")
    : route.s === 'qibla' ? _t("Направление на Каабу из любого места.")
    : route.s === 'mosques' ? _t("Мечети и молельные комнаты рядом на карте: рейтинг, часы работы, маршрут.")
    : route.s === 'zakat' ? _t("Нисаб по золоту или серебру, 2,5% от того, что лежит год. Цифры видишь только ты.")
    : route.s === 'quran' ? _t("114 сур с переводом смыслов и транскрипцией. 240 чтецов, слушать бесплатно.")
    : route.s === 'azkar' ? _t("Утренние и вечерние азкары по «Крепости мусульманина», счётчик нажатием.")
    : route.s === 'khutba' ? _t("Телефон слушает имама и показывает перевод текстом. С арабского, турецкого и английского.")
    : route.s === 'courses' || route.s === 'course' ? _t("Короткие видеоуроки с заметками и тестами. Первый урок каждого курса без входа.")
    : route.s === 'new' ? _t("Для тех, кто недавно принял ислам. 40 маленьких шагов, по одному в день.")
    : route.s === 'food' ? _t("Сфотографируй тарелку, а мы посчитаем калории, белки, жиры и углеводы.")
    : route.s === 'umrah' ? _t("Обряды шаг за шагом, счётчик кругов тавафа и саи, свои дуа. Без входа.")
    : route.s === 'basket' ? (route.k ? _t("Общий список покупок. Все в списке видят, что уже куплено.") : _t("Список покупок с бюджетом. Можно вести вместе с семьёй."))
    : route.s === 'books' ? _t("Читай свои книги: PDF, EPUB, TXT. Пересказ глав по желанию.")
    : route.s === 'ramadan' ? _t("Время сухура и ифтара для твоего города, подготовка, посты и хатм Корана.")
    : route.s === 'arabic' ? _t("Арабский по 10 минут в день: фразы со звуком и транскрипцией. Первые 3 дня без входа.")
    : route.s === 'english' ? _t("Английский по 10 минут в день: фразы со звуком, диалоги, разговор вслух. Первые 3 дня без входа.")
    : route.s === 'workout' ? _t("Тренировка дома на 10–15 минут: таймер, голос и картинки «как правильно».")
    : route.s === 'ask' ? _t("Спроси про намаз, Коран, привычки или Рамадан. Ответы ИИ, не фетва.")
    : route.s === 'nikah' ? _t("Путь к никаху по сунне: анкета с именем по желанию, вали по выбору сестры, анкеты рядом с тобой и шаги до никаха.")
    : _t("Короткие тесты: 3 минуты, ответы видишь только ты.");

  // 13.12.2026 (Ильгиз: «должно смотреться как нормальное приложение»): a signed-in person on /nikah gets the mini-app
  // on the whole screen, with no service header or «О сервисе» under it; those words live inside the app («О приложении»).
  // «Питание» (13.12): signed in, the mini-app fills the page; the words about the service live inside it («О приложении»).
  if (route.s === 'food' && me) {
    return <div className="sv-app"><FoodApp state={state} update={update} today={today} page onExit={() => { location.href = '/app/'; }} onBasket={() => { location.href = '/app/?tab=practice'; }} /></div>;
  }
  // «Тренировки» (13.12): signed in, the mini-app «Личный тренер» fills the page (/workout/app; /workout is the landing).
  if (route.s === 'workout' && me) {
    return <div className="sv-app"><WorkoutApp state={state} update={update} today={today} page onExit={() => { location.href = '/app/'; }} /></div>;
  }
  if (route.s === 'nikah' && nikahApp && me && !(route.k && (route.k.startsWith('wali/') || route.k.startsWith('a/'))) && (!route.k || route.k === 'my' || route.k === 'app')) {
    return <div className="sv-app"><NikahApp onExit={() => { track('nikah', 'open_app'); location.href = '/app/'; }} /></div>;
  }

  return (
    <div className={`hp sv${SESS.includes(route.s) && !(route.s === 'ramadan' && route.k) ? ' sv-wide' : ''}${(route.s === 'ramadan' && route.k) || route.s === 'dua' || route.s === 'tibb' || route.s === 'jobs' || route.s === 'business' || route.s === 'namaz' ? ' rmc-page' : ''}${route.s === 'nikah' ? ' sv-nikah' : ''}`}>
      <header className="hp-top">
        <div className="hp-bar">
          <b className="hp-brand"><Moon />{NAMES[route.s]()}</b>
          <div className="hp-lang" role="group" aria-label={_t("Язык")}>
            <button type="button" aria-pressed={LANG === 'ru'} onClick={() => lang('ru')}>RU</button>
            <button type="button" aria-pressed={LANG === 'en'} onClick={() => lang('en')}>EN</button>
          </div>
          <ThemeSwitch state={state} update={update} times={times} />
          <AccountBtn />
        </div>
        <p>{lead}</p>
      </header>
      <main className="hp-body sv-body">
        {from && <div className="rf-from"><span aria-hidden="true">🤍</span><span>{_tj("Тебе это советует {0}", from)}</span></div>}
        {body}
        {!((route.s === 'prayer' || route.s === 'ramadan' || route.s === 'qibla') && route.k) && route.s !== 'nikah' && route.s !== 'dua' && route.s !== 'tibb' && route.s !== 'jobs' && route.s !== 'business' && route.s !== 'namaz' && <ReturnTomorrow s={route.s} sec={secOf(route)} state={state} vk={key} />}
        {!me && <p className="hp-cnt"><span>{route.s === 'business' ? _t("Пока бесплатно, без регистрации.") : route.s === 'khutba' ? _t("Пример без входа, перевод после входа.") : route.s === 'food' ? _t("Штрихкод без входа, фото еды после входа.") : route.s === 'books' ? _t("Читать без входа, пересказ после входа.") : route.s === 'arabic' || route.s === 'english' ? _t("3 дня без входа, дальше после входа.") : route.s === 'ask' ? _t("2 вопроса без входа, дальше после входа.") : route.s === 'nikah' ? _t("Инструменты без входа, анкета после входа.") : _t("Бесплатно и без регистрации.")}</span><button type="button" className="link-btn" onClick={signIn}>{_t("Войти, чтобы сохранить")}</button></p>}
        <SvcAbout s={route.s} k={route.k} />
        <span className="hs-grow" />
        <SvcMore page={route.s} sec={secOf(route)} />
        <a className="hp-lm" href="/app/" onClick={() => track(secOf(route), 'open_app')}>
          <span className="hp-lm-ic" aria-hidden="true"><Moon /></span>
          <span><b>{_t("Это часть Living Muslim")}</b><small>{_t("Намаз, привычки, Коран и круги в одном приложении")}</small></span>
          <em>{_t("Открыть")}</em>
        </a>
        <p className="fp-note"><a href="/privacy">{_t("Приватность")}</a></p>
      </main>
      {me && route.s !== 'ask' && <SvcOwnAi sec={secOf(route)} state={state} update={update} today={today} times={times} />}
      {ask && (
        <div className="hp-ask">
          <EmailSheet why="svc" name={authMe()?.name || ''}
            head={need && NEED[route.s] ? NEED[route.s]![0]() : ASK[route.s]()}
            text={need && NEED[route.s] ? NEED[route.s]![1]() : _t("Войди одним нажатием, и всё, что ты здесь отметил, будет с тобой в Living Muslim на любом телефоне. Это бесплатно.")}
            onClose={(r) => {
              setAsk(false); setNeed(false);
              try { localStorage.removeItem('lm.halalBack'); } catch { /* */ }
              if (r?.signedIn) { setMe(authMe()); track(secOf(route), 'signin_done'); friendSignedIn(); }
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
  const [onMap, setOnMap] = useState(false);
  const s = state.settings;
  return (
    <>
      <div className="sv-place">
        <span>{place.busy === 'ip' || place.busy === 'phone' ? _t("Ищу, где ты…") : s.place}</span>
        <button type="button" className="sv-chip" onClick={() => { setEdit(!edit); setOnMap(false); }} aria-expanded={edit}>{_t("Сменить город")}</button>
        <button type="button" className="sv-chip" onClick={place.whereAmI} disabled={place.busy === 'phone'}>{_t("Где я")}</button>
        {hasGmaps() && <button type="button" className="sv-chip" onClick={() => { setOnMap(!onMap); setEdit(false); }} aria-expanded={onMap}>{_t("На карте")}</button>}
      </div>
      {place.busy === 'denied' && <p className="tiny">{_t("Телефон не дал место. Выбери город сам.")}</p>}
      {edit && <CityPicker value={{ name: s.place, lat: s.lat, lng: s.lng }} onPick={(p) => { place.pick(p); setEdit(false); }} />}
      {onMap && <PlacePicker start={{ name: s.place, lat: s.lat, lng: s.lng }} onPick={(p) => { place.pick(p); setOnMap(false); }} onCancel={() => setOnMap(false)} />}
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
      <PrayerMosque state={state} today={dayKey(now)} next={next ?? 'fajr'} moreHref={`${pre()}/mosques`} />
      <div className="seg" role="group" aria-label={_t("Мазхаб для Асра")}>
        {(['shafi', 'hanafi'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={s.madhab === m} onClick={() => update((x) => ({ ...x, settings: { ...x.settings, madhab: m } }))}>
            {m === 'shafi' ? _t("Аср: шафии, малики, ханбали") : _t("Аср: ханафи")}
          </button>
        ))}
      </div>
      <ShareBtn label={_t("Поделиться временем намаза")} spec={prayerSpec(s, times)} />
      <a className="ghost-btn sv-link" href={`${pre()}/qibla`}>{_t("Кибла отсюда")}</a>
      <a className="link-btn ct-all" href={`${pre()}/prayer/cities`}>{_t("Время намаза по городам ›")}</a>
      <p className="tiny">{_t("Расчёт: Всемирная исламская лига. В приложении можно выбрать другой способ и подогнать минуты под свою мечеть, там же азан.")}</p>
    </>
  );
}

function QiblaBody({ state, update }: { state: St; update: Upd }) {
  const place = usePlace(state, update);
  const s = state.settings;
  // Old links to the mosques tab now go to their own page.
  useEffect(() => { if (new URLSearchParams(location.search).get('tab') === 'mosques') location.replace(`${pre()}/mosques`); }, []);
  return (
    <>
      <PlaceRow state={state} place={place} />
      <div className="h-wrap sv-qibla"><Qibla lat={s.lat} lng={s.lng} place={s.place} /></div>
      <ShareBtn label={_t("Поделиться киблой")} spec={qiblaSpec()} />
      <div className="sv-two">
        <a className="ghost-btn sv-link" href={`${pre()}/mosques`}>{_t("Мечети рядом")}</a>
        <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза здесь")}</a>
      </div>
    </>
  );
}

/** /mosques: the Google map of mosques and prayer rooms around the person (or their city). */
function MosquesBody({ state, update, today }: { state: St; update: Upd; today: string }) {
  const place = usePlace(state, update);
  return (
    <>
      <PlaceRow state={state} place={place} />
      <div className="h-wrap sv-qibla"><Mosques state={state} update={update} today={today} /></div>
      <ShareBtn label={_t("Поделиться мечетями")} spec={mosquesSpec()} />
      <div className="sv-two">
        <a className="ghost-btn sv-link" href={`${pre()}/qibla`}>{_t("Кибла отсюда")}</a>
        <a className="ghost-btn sv-link" href={`${pre()}/prayer`}>{_t("Время намаза")}</a>
      </div>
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
  const OUT: Record<OutGo, string> = { qibla: '/qibla', mosques: '/mosques', azkar: '/azkar', quran: '/quran', circle: '/app/?tab=circle', habit: '/app/?tab=practice' };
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
      <div className="sv-sess la-svc"><BooksApp page state={state} update={update} today={dayKey(new Date())} onExit={() => undefined} onFinish={() => undefined} /></div>
      <ShareBtn ghost label={_t("Поделиться")} spec={booksHomeSpec()} />
    </>
  );
}

// ───── Wave 4 (04.12.2026) ─────

/** /ramadan: the countdown and the first day's times for the person's city (during Ramadan: today and the time to
 * iftar), then the whole Ramadan screen of the app (preparation, the day, fasts, khatm, nights, Eid), without signing in. */
const days = (n: number) => nw(LANG, n, ['день', 'дня', 'дней'], ['day', 'days']);
function RamadanBody({ state, update, today }: { state: St; update: Upd; today: string }) {
  const place = usePlace(state, update);
  const s = state.settings;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const mon = useMemo(() => ramadanMonth(today), [today]);
  const day = ramadanDay(today);
  const first = mon.days[0] ?? today;
  // Before: the first day's times. During: today's (after iftar, tomorrow's suhoor).
  const t = useMemo(() => prayerTimes(s, fromKey(mon.state === 'now' ? today : first)), [s, today, first, mon.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const tomorrow = useMemo(() => prayerTimes(s, fromKey(addDays(today, 1))), [s, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = (to: Date) => { const m = Math.max(0, Math.round((to.getTime() - now.getTime()) / 60000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const fasting = mon.state === 'now' && now >= t.fajr && now < t.maghrib;
  const suhoor = mon.state === 'now' && now >= t.maghrib ? tomorrow.fajr : t.fajr;
  const date = new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long', year: 'numeric' }).format(fromKey(first));
  const city = String(s.place || '').split(',')[0].trim();
  return (
    <>
      <PlaceRow state={state} place={place} />
      <div className="h-card sv-rm">
        {mon.state === 'now' && day ? (
          <>
            <small>{fasting ? _tj("День {0} из {1} · до ифтара", day, mon.days.length) : _tj("День {0} из {1} · до сухура", day, mon.days.length)}</small>
            <b className="sv-rm-big">{left(fasting ? t.maghrib : suhoor)}</b>
            <small>{_tj("Ифтар в {0} · сухур до {1}", hhmm(t.maghrib), hhmm(suhoor))}</small>
          </>
        ) : mon.state === 'next' ? (
          <>
            <small>{_tj("До Рамадана {0}", mon.year)}</small>
            <b className="sv-rm-big">{days(mon.daysTo)}</b>
            <small>{`≈ ${date}${city ? ` · ${city}` : ''}`}</small>
          </>
        ) : (
          <>
            <small>{_tj("Рамадан {0} прошёл", mon.year)}</small>
            <b className="sv-rm-big sm">{_t("Да примет Аллах")}</b>
            <small>{_t("Шесть дней Шавваля и возмещение пропущенных постов ниже.")}</small>
          </>
        )}
      </div>
      {mon.state !== 'past' && (
        <div className="sv-rm-tt">
          <div><small>{_t("Сухур до")}</small><b>{hhmm(suhoor)}</b><small>{mon.state === 'now' ? (now >= t.maghrib ? _t("завтра") : _t("сегодня")) : _t("первый день")}</small></div>
          <div><small>{_t("Ифтар")}</small><b>{hhmm(t.maghrib)}</b><small>{mon.state === 'now' ? _t("сегодня") : _t("первый день")}</small></div>
        </div>
      )}
      {mon.state === 'now' && day ? (
        <ResultShare id="ramadan" tag="wor" title={_t("Время ифтара для близких")} sub={_t("Друг увидит время для своего города. Не «я пощусь», а польза.")}
          card={{ kick: _t("Рамадан"), h: _tj("{0}-й день Рамадана", day), p: _tj("Ифтар {0} · дуа на разговение", hhmm(t.maghrib)) }}
          adv={_t("время ифтара")} spec={ramadanSpec(s, { state: mon.state, daysTo: mon.daysTo, day, suhoor, iftar: t.maghrib })}
          fallback={<ShareBtn label={_t("Поделиться временем ифтара")} spec={ramadanSpec(s, { state: mon.state, daysTo: mon.daysTo, day, suhoor, iftar: t.maghrib })} />} />
      ) : <ShareBtn label={mon.state === 'next' ? _tj("«Рамадан через {0}» другу", days(mon.daysTo)) : _t("Поделиться временем ифтара")} spec={ramadanSpec(s, { state: mon.state, daysTo: mon.daysTo, day, suhoor, iftar: t.maghrib })} />}
      <RamadanMail s={s} />
      {isCloud && <div className="sv-tg"><TgStart k="fast" state={state} today={today} /></div>}
      <div className="sv-sess"><Ramadan page state={state} update={update} today={today} onClose={() => undefined} /></div>
      <a className="link-btn ct-all" href={`${pre()}/ramadan-2027`}>{_t("Рамадан 2027 по городам ›")}</a>
      <p className="tiny">{_t("Сухур до Фаджра, ифтар в Магриб. Расчёт: Всемирная исламская лига; день начала по календарю Умм аль-Кура, в твоей стране он может отличаться на день.")}</p>
    </>
  );
}

/** /arabic and /english (05.12.2026): the same «Языки» screen as in the app, one language, the first 3 days without signing in. */
function LangBody({ lang, state, update, gate }: { lang: 'ar' | 'en'; state: St; update: Upd; gate: () => boolean }) {
  return (
    <>
      {lang === 'ar'
        ? <div className="sv-sess la-svc"><ArabicApp page state={state} update={update} today={dayKey(new Date())} gate={gate} onExit={() => undefined} onFinish={() => undefined} /></div>
        : <div className="sv-sess la-svc"><EnglishApp page state={state} update={update} today={dayKey(new Date())} gate={gate} onExit={() => undefined} onFinish={() => undefined} /></div>}
      <ShareBtn ghost label={lang === 'ar' ? _t("«Учу арабский, давай вместе»") : _t("«Учу английский, давай вместе»")} spec={lang === 'ar' ? arabicSpec() : englishSpec()} />
      <a className="ghost-btn sv-link" href={`/app/?learn=${lang}`}>{_t("Открыть в приложении: серия и напоминания")}</a>
    </>
  );
}

/** /workout: the home workouts with the timer and voice; the week and the streak stay on this phone. */
function WorkoutBody({ state, update, today }: { state: St; update: Upd; today: string }) {
  return (
    <>
      <div className="sv-sess"><Health page state={state} update={update} today={today} onExit={() => undefined} onFinish={() => undefined} /></div>
      <ShareBtn ghost label={_t("«Тренируйся со мной» другу")} spec={workoutSpec()} />
      <a className="ghost-btn sv-link" href="/app/?tab=practice">{_t("Сон, вода и посты сунны в приложении")}</a>
    </>
  );
}

const ASK_FREE = 2;
const ASK_KEY = 'lm.ask.free';
const askUsed = () => { try { const v = JSON.parse(localStorage.getItem(ASK_KEY) || '{}'); return v.d === dayKey(new Date()) ? Number(v.n) || 0 : 0; } catch { return 0; } };
const askCount = () => { try { localStorage.setItem(ASK_KEY, JSON.stringify({ d: dayKey(new Date()), n: askUsed() + 1 })); } catch { /* */ } };
/** **bold** and «- » lines; the landing's button marks ([[cta:…]]) are dropped. */
const richText = (t: string) => t.replace(/\[\[[^\]]*\]\]/g, '').replace(/^#{1,6}\s+/gm, '').replace(/^(\s*)[*-]\s+/gm, '$1• ').trim()
  .split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part.replace(/\*\*/g, '')));

/** /ask: Юсуф or Марьям, 2 questions without signing in (the landing's guest mode). The conversation is kept like the
 * app's own chat, so after signing in it goes on in the app (/app/?ask) with the full assistant. */
function AskBody({ state, update, gate }: { state: St; update: Upd; gate: () => boolean }) {
  const me = state.settings.me;
  const [msgs, setMsgs] = useState<AiMsg[]>(() => loadChat().filter((m) => !m.hidden && typeof m.content === 'string' && m.content).slice(-12));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useMemo(() => ({ el: null as HTMLDivElement | null }), []);
  const signed = Boolean(authMe());
  const toApp = () => { location.replace(`/app/?ask${LANG === 'en' ? '&lang=en' : ''}`); };
  // Signed in: the full assistant in the app (memory, 30 a day, actions).
  useEffect(() => { if (signed) toApp(); }, [signed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.el?.scrollIntoView({ block: 'nearest' }); }, [msgs, busy, end]);
  const name = me === 'f' ? _t("Марьям") : me === 'm' ? _t("Юсуф") : _t("Помощник");
  const pick = (x: 'm' | 'f') => update((s) => ({ ...s, settings: { ...s.settings, me: x } }));
  const send = async (q: string) => {
    q = q.trim().slice(0, 1000);
    if (!q || busy) return;
    if (askUsed() >= ASK_FREE) { if (gate()) toApp(); return; }
    const next: AiMsg[] = [...msgs, { role: 'user', content: q, at: Date.now() }];
    setMsgs(next); setText(''); setErr(''); setBusy(true);
    track('assistant', 'ask_page');
    try {
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guest: true, vid: deviceId(), page: 'ask', lang: LANG, me: me || '', messages: next.map((m) => ({ role: m.role, content: m.content })) }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) { setErr(_t("На сегодня вопросы без входа закончились. Войди, и можно спрашивать дальше.")); return; }
      if (!r.ok || !j.text) { setErr(j.refused ? _t("На это я не могу ответить. Спроси, пожалуйста, по-другому.") : _t("Не получилось ответить. Попробуй ещё раз через минуту.")); return; }
      askCount();
      const done: AiMsg[] = [...next, { role: 'assistant', content: String(j.text), at: Date.now() }];
      setMsgs(done); saveChat(done);
    } catch { setErr(_t("Нет связи. Проверь интернет.")); } finally { setBusy(false); }
  };
  const left = Math.max(0, ASK_FREE - askUsed());
  const chips = [_t("Как не пропускать Фаджр?"), _t("С чего начать читать Коран?"), _t("Как подготовиться к Рамадану?"), _t("Как вернуться к намазу после перерыва?")];
  if (signed) return <p className="tiny">{_t("Открываю помощника…")}</p>;
  return (
    <>
      <div className="sv-ask-who" role="group" aria-label={_t("Кто ты?")}>
        <button type="button" aria-pressed={me === 'm'} onClick={() => pick('m')}><span aria-hidden="true">🧔</span><b>{_t("Юсуф")}</b><small>{_t("для братьев")}</small></button>
        <button type="button" aria-pressed={me === 'f'} onClick={() => pick('f')}><span aria-hidden="true">🧕</span><b>{_t("Марьям")}</b><small>{_t("для сестёр")}</small></button>
      </div>
      <div className="h-card sv-ask">
        {!msgs.length && <p className="sv-ask-hi">{me ? _tj("Ас-саляму алейкум! Я {0}. Спроси о намазе, Коране, привычках или Рамадане.", name) : _t("Ас-саляму алейкум! Выбери, кто тебе ответит, и задай вопрос.")}</p>}
        {msgs.map((m, i) => <div key={i} className={`sv-ask-m ${m.role === 'user' ? 'me' : 'it'}`}>{m.role === 'user' ? m.content : richText(m.content)}</div>)}
        {busy && <div className="sv-ask-m it busy">{_tj("{0} пишет…", name)}</div>}
        <div ref={(el) => { end.el = el; }} />
        {!msgs.length && <div className="sv-ask-chips">{chips.map((c) => <button key={c} type="button" onClick={() => void send(c)}>{c}</button>)}</div>}
      </div>
      {err && <p className="sv-ask-err">{err}</p>}
      <form className="sv-ask-in" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <textarea rows={2} value={text} maxLength={1000} placeholder={_t("Напиши вопрос…")} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }} />
        <button type="submit" className="pri-btn" disabled={busy || !text.trim()}>{_t("Спросить")}</button>
      </form>
      <p className="tiny sv-c">{left > 0 ? _tj("Без входа осталось вопросов сегодня: {0}. Ответы ИИ, не фетва, важное уточняй у имама.", left) : _t("Вопросы без входа на сегодня закончились. Войди, и помощник продолжит этот разговор в приложении.")}</p>
      {left === 0 && <button type="button" className="pri-btn" onClick={() => { if (gate()) toApp(); }}>{_t("Войти и продолжить")}</button>}
      <ShareBtn ghost label={_t("Посоветовать другу")} spec={askSpec()} />
    </>
  );
}
