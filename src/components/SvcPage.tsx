// Services on their own addresses (wave 1, mockup approved 04.12.2026), made like /halal:
// living-muslim.app/prayer, /qibla, /zakat and /test/umrah | salah | hard (and /en/…). They open without the
// landing, the app's tabs or signing in. They use the same data on this phone as the app (one store), so a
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
import { prayerSpec, qiblaSpec } from './SvcSpecs';

export interface Route { s: SvcKey; k?: TestKey }

/** Which service this address is, or null. */
export function svcRoute(path = location.pathname): Route | null {
  const m = path.match(/^\/(?:en\/)?(prayer|qibla|zakat|test)(?:\/(umrah|salah|hard))?\/?$/);
  if (!m) return null;
  if (m[1] === 'test') return { s: 'test', k: (m[2] as TestKey) || 'umrah' };
  return m[2] ? null : { s: m[1] as SvcKey };
}

const pre = () => (LANG === 'en' ? '/en' : '');
const pathOf = (r: Route) => `${pre()}/${r.s === 'test' ? `test/${r.k}` : r.s}`;
const secOf = (r: Route) => (r.s === 'test' ? (r.k === 'hard' ? 'tests' : `test-${r.k}`) : r.s === 'zakat' ? 'sadaqa' : r.s);

const NAMES: Record<SvcKey, () => string> = {
  prayer: () => _t("Время намаза"), qibla: () => _t("Кибла"), zakat: () => _t("Закят"), test: () => _t("Тесты"),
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
};

export function SvcPage({ route }: { route: Route }) {
  const [state, update] = useAppState();
  const today = dayKey(new Date());
  const [ask, setAsk] = useState(false);
  const [me, setMe] = useState(authMe());
  const key = route.s;

  useEffect(() => {
    track(secOf(route), 'page');
    const n = visit(key);
    if (n >= 2 && !authMe() && !asked(key)) {
      const t = setTimeout(() => { markAsked(key); setAsk(true); track(secOf(route), 'signin_offer'); }, 8000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const signIn = () => {
    // Google sends the person back to /app/: from there auth.ts returns here.
    try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: pathOf(route), at: Date.now() })); } catch { /* */ }
    setAsk(true);
  };
  useEffect(() => { if (ask) try { localStorage.setItem('lm.halalBack', JSON.stringify({ u: pathOf(route), at: Date.now() })); } catch { /* */ } }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps

  const lang = (l: 'ru' | 'en') => {
    if (l === LANG) return;
    try { localStorage.setItem('lm.halal.lang', l); } catch { /* */ }
    const p = `/${route.s === 'test' ? `test/${route.k}` : route.s}`;
    location.href = l === 'en' ? `/en${p}` : p;
  };

  // A test opens straight on its own screens (they bring their own header).
  const toApp = (q = '') => { track(secOf(route), 'open_app'); location.href = `/app/${q}`; };
  let body: ReactNode;
  if (route.s === 'prayer') body = <PrayerBody state={state} update={update} />;
  else if (route.s === 'qibla') body = <QiblaBody state={state} update={update} today={today} />;
  else if (route.s === 'zakat') body = <Zakat state={state} update={update} l={LANG} />;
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
    : _t("Короткие тесты: 3 минуты, ответы видишь только ты.");

  return (
    <div className="hp sv">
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
        {!me && <p className="hp-cnt"><span>{_t("Бесплатно и без регистрации.")}</span><button type="button" className="link-btn" onClick={signIn}>{_t("Войти, чтобы сохранить")}</button></p>}
        <span className="hs-grow" />
        <nav className="sv-more" aria-label={_t("Ещё сервисы")}>
          <small className="fd-lbl">{_t("Ещё бесплатно")}</small>
          <div>
            {(['prayer', 'qibla', 'zakat', 'test'] as SvcKey[]).filter((s) => s !== route.s).map((s) => (
              <a key={s} href={`${pre()}/${s === 'test' ? 'test/umrah' : s}`} onClick={() => track(secOf(route), `go_${s}`)}>{NAMES[s]()}</a>
            ))}
            <a href={`${pre()}/halal`} onClick={() => track(secOf(route), 'go_halal')}>{_t("Халяль-сканер")}</a>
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
            head={ASK[route.s]()}
            text={_t("Войди одним нажатием, и всё, что ты здесь отметил, будет с тобой в Living Muslim на любом телефоне. Это бесплатно.")}
            onClose={(r) => {
              setAsk(false);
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

