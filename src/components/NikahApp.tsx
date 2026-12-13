import { useEffect, useRef, useState } from 'react';
import { _t, _tj } from '../i18n';
import { cloudMe } from '../cloud';
import { track } from '../usage';
import { currentTheme } from '../theme';
import { access, eur, META, payMode, startTrial, storeSync, trialLeft, TRIAL_DAYS } from '../svcStore';
import { PaySheet } from './Services';
import { answerWali, deleteNikah, refreshNikah, useNikahMe, useNikahReady, type NkMine, type NkWard } from '../nikah';
import { distKm, match, nikahLikeAnswer, nikahLikes, refreshMine2, show, useMine2, type NkLikeIn, type NkLikeOut, type NkMine2 } from '../nikahOpen';
import { Badges, Consent, NikahWizard, OpenProfile, PhotoArch, whoName } from './NikahOpen';
import { Facts, NkCheck, WaliLink, CountryField } from './Nikah';
import { Checklist, Istikhara, Questions, ReadyTest } from './NikahSvc';
import { ShareBox } from './NikahShare';
import { saveFull } from '../nikahShare';
import {
  ROOM_QS, Q_N, STAGES, TIPS, ago, roomDay, stageIdx, useNikahAppReady,
  nikahBoost, nikahClose, nikahContact, nikahMeet, nikahNear2, nikahRoom, nikahRooms, nikahSay, nikahSelfie, nikahStage, nikahToday, nikahViewsMe,
  type NkCard2, type NkFilter, type NkMsg, type NkRoom, type NkSort, type NkToday, type NkViews, type Stage,
} from '../nikahApp';
import { meRpc } from '../cloud';
import { SvcAbout } from './SvcAbout';
import { LANG } from '../i18n';

// Никах как мини-приложение «от анкеты до никаха» (mockup approved by Ильгиз 13.12.2026). Four tabs: Сегодня (what is new
// and the next step), Анкеты (filters, sort, trust badges), Знакомства (rooms inside the app: 10 questions by turns, the
// wali reads, contacts only when both press «Обменяться»), Мой никах (profile, selfie check, «кто смотрел», the tariff).
// The pair walks the stages знакомство → встреча семей → истихара → никах → «мы заключили никах». Server: supabase/nikah-app.sql.

type Tab = 'today' | 'cards' | 'rooms' | 'my';
type View = { k: 'home' } | { k: 'wizard' } | { k: 'card'; c: NkCard2 } | { k: 'room'; id: string } | { k: 'stages'; id: string } | { k: 'views' } | { k: 'wali' } | { k: 'tool'; t: 'test' | 'questions' | 'istikhara' | 'checklist' } | { k: 'about' };
const SVC = 'nikah';
const KM = (): [number, string][] => [[30, _t("мой город")], [100, _t("до 100 км")], [800, _t("моя страна")], [0, _t("весь мир")]];

interface Props {
  /** ✕ in the app; on /nikah there is none and the bar sits under the content. */
  onExit?: () => void;
  page?: boolean;
}

export function NikahApp({ onExit, page }: Props) {
  const ready = useNikahReady();
  const appOn = useNikahAppReady();
  const me = useNikahMe(ready);
  const m2 = useMine2(ready);
  const [tab, setTab] = useState<Tab>('today');
  const [view, setView] = useState<View>({ k: 'home' });
  const [today, setToday] = useState<NkToday | null>(null);
  const [pay, setPay] = useState(false);
  const [acc, setAcc] = useState(() => access(SVC));
  const dark = currentTheme() === 'dark';
  const mine = me?.mine ?? null;
  const g: 'm' | 'f' = mine?.gender ?? 'm';

  useEffect(() => {
    if (page) return;
    document.body.classList.add('la-on');
    return () => document.body.classList.remove('la-on');
  }, [page]);
  useEffect(() => { track('nikah', 'app'); void storeSync().then(() => setAcc(access(SVC))); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab, view.k]);
  const loadToday = () => { if (appOn) void nikahToday().then((t) => { if (t) setToday(t); }); };
  useEffect(loadToday, [appOn, tab, view.k]); // eslint-disable-line react-hooks/exhaustive-deps
  // A push «?go=nikah&room=…» opens that room.
  useEffect(() => {
    try { const r = sessionStorage.getItem('lm.nkRoom'); if (r && appOn) { sessionStorage.removeItem('lm.nkRoom'); setTab('rooms'); setView({ k: 'room', id: r }); } } catch { /* */ }
  }, [appOn]);

  const tryFree = () => {
    startTrial(SVC); setAcc(access(SVC));
    void meRpc('lm_nikah_trial').catch(() => null).then(() => storeSync()).then(() => { setAcc(access(SVC)); loadToday(); });
  };
  const paySheet = pay && <PaySheet id={SVC} title={_t("Никах")} onClose={() => setPay(false)} onTry={() => { tryFree(); setPay(false); }} onPaid={() => { void storeSync().then(() => { setAcc(access(SVC)); loadToday(); }); setPay(false); }} />;
  const paid = Boolean(today?.paid);
  const openPay = () => { if (payMode()) setPay(true); };

  const cls = `um-app la-app nk-app${dark ? ' um-dk' : ''}${page ? ' la-page' : ''}`;
  const top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => (
    <div className="la-top">
      {(back || !page) && <button type="button" className="la-x" onClick={back ?? onExit} aria-label={back ? _t("Назад") : _t("В Living Muslim")}>{back ? '‹' : '✕'}</button>}
      <div className="la-ttl"><b>{title}</b><small>{sub}</small></div>
      {right}
    </div>
  );
  const home = () => setView({ k: 'home' });
  const openRoom = (id: string) => { setTab('rooms'); setView({ k: 'room', id }); };

  if (!ready || !me) return <div className={cls}>{top(_t("Никах"), _t("Загружаю…"))}<p className="tiny la-c">{ready ? _t("Загружаю…") : _t("Этот раздел скоро откроется.")}</p></div>;

  if (view.k === 'wizard') return <div className={cls}>{top(mine ? _t("Моя анкета") : _t("Анкета"), _t("5 коротких шагов, имя по желанию"), home)}<NikahWizard mine={mine} onDone={() => { home(); void refreshNikah(); void refreshMine2(); setTab('my'); }} /></div>;
  if (view.k === 'card' && mine) return <div className={cls}>{top(whoName(view.c.gender, view.c.data), view.c.data.city || '', home)}<OpenProfile app c={view.c} me={mine} g={g} onBack={home} onRoom={openRoom} /></div>;
  if (view.k === 'room') return <div className={cls}><Room id={view.id} top={top} onBack={() => setView({ k: 'home' })} onStages={() => setView({ k: 'stages', id: view.id })} /></div>;
  if (view.k === 'stages') return <div className={cls}><Stages id={view.id} top={top} onBack={() => setView({ k: 'room', id: view.id })} /></div>;
  if (view.k === 'views') return <div className={cls}><ViewsMe top={top} onBack={home} onCard={(c) => setView({ k: 'card', c })} onPay={openPay} />{paySheet}</div>;
  if (view.k === 'wali') return <div className={cls}><WaliHub me={me} top={top} onBack={home} onRoom={openRoom} onCard={(c) => setView({ k: 'card', c })} /></div>;
  if (view.k === 'tool') {
    const T = { test: [_t("Готов ли я?"), _t("Тест, 12 вопросов")], questions: [_t("Вопросы семьям"), _t("Для первой встречи")], istikhara: [_t("Истихара"), _t("Дуа и как совершать")], checklist: [_t("Чек-лист никаха"), _t("Вали, махр, свидетели")] }[view.t];
    return <div className={cls}>{top(T[0], T[1], home)}<div className="nks nk-tool">
      {view.t === 'test' && <ReadyTest onStart={() => { home(); setTab('my'); }} />}{view.t === 'questions' && <Questions />}{view.t === 'istikhara' && <Istikhara />}{view.t === 'checklist' && <Checklist />}
    </div></div>;
  }

  // «О приложении» (13.12.2026, Ильгиз): the words «о никахе в Living Muslim» live here, not under the app.
  if (view.k === 'about') return <div className={cls}>{top(_t("О приложении"), _t("Никах в Living Muslim"), home)}<About /></div>;

  // No profile yet: the door.
  if (!mine) {
    const asks = me.wards.filter((w) => !w.ok);
    return (
      <div className={cls}>
        {top(_t("Никах"), _t("От анкеты до никаха, по сунне"))}
        <WardAsks asks={asks} />
        <div className="la-card la-dark nk-door">
          <small>{_t("ИЩУ ПАРУ ДЛЯ НИКАХА")}</small>
          <h3>{_t("Анкета, знакомство в приложении, встреча семей, никах")}</h3>
          <p>{_t("5 коротких шагов, имя по желанию. Братья или сёстры рядом с тобой, вали по твоему выбору. После обоюдного «да» открывается комната знакомства здесь, а не телефон.")}</p>
          <div className="nk-stats">
            <span><b>{today?.listed ?? '…'}</b><small>{_t("анкет сейчас")}</small></span>
            <span><b>{today?.pairs ?? '…'}</b><small>{_t("пар заключили никах")}</small></span>
          </div>
          <button type="button" className="la-gold" onClick={() => setView({ k: 'wizard' })}>{_t("Заполнить анкету")}</button>
        </div>
        {me.wards.some((w) => w.ok) && <button type="button" className="la-card nk-row" onClick={() => setView({ k: 'wali' })}><b>{_t("Я вали")}</b><small>{_t("Кто интересуется подопечной, комнаты, встреча")}</small><i>›</i></button>}
        <div className="la-card">
          <b>{_t("Инструменты без анкеты")}</b>
          <div className="nk-tools">
            {(['test', 'questions', 'istikhara', 'checklist'] as const).map((t) => <button key={t} type="button" onClick={() => setView({ k: 'tool', t })}>{{ test: _t("Готов ли я?"), questions: _t("Вопросы семьям"), istikhara: _t("Истихара"), checklist: _t("Чек-лист") }[t]}</button>)}
          </div>
        </div>
        <p className="tiny la-c">{_t("Имя не показывается никому. Фото только по твоему выбору, контакт только по обоюдному решению. Анкеты проверяет Мухтасиб.")}</p>
        <button type="button" className="link-btn nk-aboutlink" onClick={() => setView({ k: 'about' })}>{_t("О приложении")}</button>
      </div>
    );
  }

  const unread = (today?.unread ?? 0) + (today?.likes_new ?? 0);
  const NAV: { k: Tab; l: string }[] = [{ k: 'today', l: _t("Сегодня") }, { k: 'cards', l: _t("Анкеты") }, { k: 'rooms', l: _t("Знакомства") }, { k: 'my', l: _t("Мой никах") }];
  return (
    <div className={cls}>
      {tab === 'today' && <TodayTab me={me} mine={mine} m2={m2} today={today} g={g} top={top} onCards={() => setTab('cards')} onRooms={() => setTab('rooms')} onRoom={openRoom} onCard={(c) => setView({ k: 'card', c })} onEdit={() => setView({ k: 'wizard' })} onWali={() => setView({ k: 'wali' })} onPay={openPay} acc={acc} />}
      {tab === 'cards' && <CardsTab mine={mine} g={g} top={top} paid={paid} onCard={(c) => setView({ k: 'card', c })} onEdit={() => setView({ k: 'wizard' })} onPay={openPay} />}
      {tab === 'rooms' && <RoomsTab g={g} top={top} onRoom={openRoom} onCard={(c) => setView({ k: 'card', c })} onPay={openPay} onWali={() => setView({ k: 'wali' })} />}
      {tab === 'my' && <MyTab me={me} mine={mine} m2={m2} today={today} g={g} top={top} paid={paid} acc={acc} onEdit={() => setView({ k: 'wizard' })} onViews={() => setView({ k: 'views' })} onTool={(t) => setView({ k: 'tool', t })} onPay={openPay} onTry={tryFree} onWali={() => setView({ k: 'wali' })} onCards={() => setTab('cards')} onAbout={() => setView({ k: 'about' })} />}

      <nav className="um-nav la-nav" aria-label={_t("Никах")}>
        {NAV.map((n) => (
          <button key={n.k} type="button" className={tab === n.k ? 'on' : ''} aria-current={tab === n.k ? 'page' : undefined} onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } setTab(n.k); home(); }}>
            <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[n.k]}</svg>{n.k === 'rooms' && unread > 0 && <i className="nav-badge">{unread > 9 ? '9+' : unread}</i>}</span>
            <small>{n.l}</small>
          </button>
        ))}
      </nav>
      {paySheet}
    </div>
  );
}

type Top = (title: string, sub: string, back?: () => void, right?: JSX.Element) => JSX.Element;

// ── Сегодня ──
function TodayTab({ me, mine, m2, today, g, top, onCards, onRooms, onRoom, onCard, onEdit, onWali, onPay, acc }: {
  me: NonNullable<ReturnType<typeof useNikahMe>>; mine: NkMine; m2: NkMine2 | null; today: NkToday | null; g: 'm' | 'f'; top: Top;
  onCards: () => void; onRooms: () => void; onRoom: (id: string) => void; onCard: (c: NkCard2) => void; onEdit: () => void; onWali: () => void; onPay: () => void; acc: ReturnType<typeof access>;
}) {
  const name = mine.data.name?.trim() || cloudMe()?.name?.split(' ')[0] || '';
  const tip = TIPS()[new Date().getDate() % TIPS().length];
  const asks = me.wards.filter((w) => !w.ok);
  const mh = m2?.mh ?? null;
  const left = acc === 'trial' ? trialLeft(SVC) : undefined;
  const qs = ROOM_QS();
  return (
    <>
      {top(_t("Никах"), [_tj("Ассаляму алейкум{0}", name ? `, ${name}` : ''), today && today.pairs > 0 ? _tj("{0} пар заключили никах", today.pairs) : ''].filter(Boolean).join(' · '))}
      <WardAsks asks={asks} />
      {mh && mh !== 'ok' && <div className="nk nk-in"><NkCheck mh={mh} fix={m2?.mh_fix ?? ''} at={m2?.mh_at} g={g} onEdit={onEdit} onNear={onCards} /></div>}
      {payMode() && acc === 'locked' && <div className="la-ban">{_t("3 бесплатных дня тарифа прошли. Анкета и 1 знакомство остаются.")} <button type="button" onClick={onPay}>{_t("Тарифы")}</button></div>}
      {payMode() && left !== undefined && left <= 1 && <div className="la-ban soft">{_tj("Бесплатные дни тарифа заканчиваются {0}.", left === 1 ? _t("завтра") : _t("сегодня"))} <button type="button" onClick={onPay}>{_t("Тарифы")}</button></div>}

      {(today?.likes_new ?? 0) > 0 && (
        <button type="button" className="la-card la-dark nk-row nk-hot" onClick={onRooms}>
          <small>{_t("ЖДУТ ТВОЕГО ОТВЕТА")}</small>
          <b>{g === 'f' ? _tj("Тобой заинтересовались: {0}", today!.likes_new) : _tj("Тобой заинтересовались: {0}", today!.likes_new)}</b>
          <span>{_t("«Да» откроет комнату знакомства здесь, в приложении.")}</span>
        </button>
      )}
      {(today?.yes_new ?? 0) > 0 && !today?.rooms.length && <div className="la-card nk-row"><b>{_t("Ответ «да»")}</b><small>{_t("Комната откроется, как только освободится место для знакомства.")}</small></div>}

      {today?.rooms.filter((r) => r.role !== 'wali').map((r) => {
        const myTurn = r.q_idx < Q_N && ((r.q_turn === 0 && r.role === 'm') || (r.q_turn === 1 && r.role === 'f'));
        return (
          <div key={r.id} className="la-card nk-next">
            <small>{_t("СЛЕДУЮЩИЙ ШАГ")}</small>
            <b>{_tj("знакомство: {0}", whoName(r.other.gender, r.other.data))}</b>
            <p>{r.stage !== 'talk' ? _tj("Этап: {0}.", STAGES()[stageIdx(r.stage)].t) : r.q_idx >= Q_N ? _t("10 вопросов пройдены, свободный разговор.") : myTurn ? _tj("Вопрос {0} из {1}: «{2}». {3}", r.q_idx + 1, Q_N, qs[r.q_idx], r.role === 'm' ? _t("Ответь первым, это принято.") : _t("Твой ответ.")) : _tj("Вопрос {0} из {1}: ждём ответа {2}.", r.q_idx + 1, Q_N, r.other.gender === 'f' ? _t("сестры") : _t("брата"))}</p>
            <div className="nk-meta">{_tj("День {0}", roomDay(r))}{r.wali_on && r.wali_name ? ` · ${_tj("вали {0} читает", r.wali_name)}` : ''}{r.unread ? ` · ${_tj("{0} новых", r.unread)}` : ''}</div>
            <button type="button" className="la-pri sm" onClick={() => onRoom(r.id)}>{_t("Открыть знакомство")}</button>
          </div>
        );
      })}

      {(today?.new_cards.length ?? 0) > 0 && (
        <div className="la-card">
          <div className="nk-h"><b>{_t("Новые анкеты рядом")}</b><button type="button" className="link-btn" onClick={onCards}>{_t("Все анкеты")}</button></div>
          {today!.new_cards.map((c) => <CardRow key={c.uid} c={c} mine={mine} g={g} onOpen={() => onCard(c)} />)}
        </div>
      )}
      {!today?.new_cards.length && (
        <button type="button" className="la-card nk-row" onClick={onCards}><b>{g === 'm' ? _t("Анкеты сестёр рядом") : _t("Анкеты братьев рядом")}</b><small>{today && today.left >= 0 ? _tj("Сегодня осталось {0} из 10 новых", today.left) : _t("Без лимита")}</small><i>›</i></button>
      )}
      {me.wards.some((w) => w.ok) && <button type="button" className="la-card nk-row" onClick={onWali}><b>{_t("Я вали")}</b><small>{_t("Кто интересуется подопечной, комнаты, встреча семей")}</small><i>›</i></button>}
      <div className="la-card nk-tip"><small>{_t("СОВЕТ ДНЯ")}</small><p>{tip}</p></div>
    </>
  );
}

function WardAsks({ asks }: { asks: NkWard[] }) {
  if (!asks.length) return null;
  return <>{asks.map((w) => (
    <div key={w.uid} className="la-card nk-ask">
      <small>{_t("ПРОСЬБА БЫТЬ ВАЛИ")}</small>
      <p><b>{w.name}</b>{_tj(" просит тебя быть вали{0} в поиске пары для никаха. Ты увидишь, кто интересуется, будешь читать комнату знакомства и одобрять встречу.", w.rel ? ` (${w.rel})` : '')}</p>
      <div className="nk"><Facts d={w.data} g={w.gender} /></div>
      <div className="nko-two">
        <button type="button" className="la-pri sm" onClick={async () => { await answerWali(w.uid, true); void refreshNikah(); }}>{_t("Подтвердить")}</button>
        <button type="button" className="nko-gh" onClick={async () => { await answerWali(w.uid, false); void refreshNikah(); }}>{_t("Отказаться")}</button>
      </div>
    </div>
  ))}</>;
}

/** One line of the catalogue: the photo arch, who, where, the badges and «8 из 9». */
function CardRow({ c, mine, g, onOpen, sub }: { c: NkCard2; mine: NkMine; g: 'm' | 'f'; onOpen: () => void; sub?: string }) {
  const m = match(mine.data, c.data, c.km, g);
  const line = sub ?? [c.data.city, c.km ? _tj("{0} км", c.km) : '', show('madhab', c.data.madhab, c.gender), c.data.have && c.data.have !== 'none' ? _tj("дети: {0}", show('have', c.data.have, c.gender)) : '', c.data.work].filter(Boolean).join(' · ');
  return (
    <button type="button" className="nko-pc nk-pc" onClick={onOpen}>
      <PhotoArch c={c} />
      <span className="t"><b>{whoName(c.gender, c.data)}{c.fresh && <em className="nk-new">{_t("новая")}</em>}</b><small>{line}</small><Badges c={c} small /></span>
      {m.of > 0 && <span className="nko-match">{_tj("{0} из {1}", m.n, m.of)}<br />{_t("совпало")}</span>}
    </button>
  );
}

// ── Анкеты ──
function CardsTab({ mine, g, top, paid, onCard, onEdit, onPay }: { mine: NkMine; g: 'm' | 'f'; top: Top; paid: boolean; onCard: (c: NkCard2) => void; onEdit: () => void; onPay: () => void }) {
  const [km, setKm] = useState(() => distKm(mine.data.wDist));
  const [f, setF] = useState<NkFilter>(() => ({ age_lo: mine.data.wAgeFrom || '', age_hi: mine.data.wAgeTo || '' }));
  const [sort, setSort] = useState<NkSort>('match');
  const [more, setMore] = useState(false);
  const [r, setR] = useState<Awaited<ReturnType<typeof nikahNear2>> | 'load'>('load');
  const load = () => { setR('load'); void nikahNear2(km, f, sort).then(setR); };
  useEffect(load, [km, sort, f.country, f.madhab, f.have, f.poly, f.selfie]); // eslint-disable-line react-hooks/exhaustive-deps
  const them = g === 'm' ? _t("сёстры") : _t("братья");
  const head = (sub: string) => top(_t("Анкеты"), sub, undefined, <button type="button" className="nk-filt" aria-pressed={more} onClick={() => setMore(!more)}>{_t("Фильтры")}</button>);
  if (r === 'load') return <>{head(_t("Загружаю…"))}<p className="tiny la-c">{_t("Загружаю…")}</p></>;
  if (!r || r.state === 'auth') return <>{head('')}<div className="la-card"><div className="warn">{_t("Не получилось загрузить. Проверь интернет.")}</div><button type="button" className="nko-gh" onClick={load}>{_t("Ещё раз")}</button></div></>;
  if (r.state === 'profile') return <>{head('')}<div className="la-card"><b>{_t("Сначала заполни свою анкету")}</b><p className="tiny">{_t("Нужны хотя бы возраст, город и намаз. Анкеты других видят только те, кто заполнил свою.")}</p><button type="button" className="la-pri sm" onClick={onEdit}>{_t("Заполнить анкету")}</button></div></>;
  if (r.state === 'place') return <>{head('')}<div className="la-card"><b>{_t("Нужен твой город")}</b><p className="tiny">{_t("Выбери город в «Время намаза», потом открой анкету и нажми «Сохранить». Мы показываем только примерное расстояние.")}</p><a className="la-pri sm" href="/prayer">{_t("Выбрать город")}</a></div></>;
  if (r.state === 'consent') return <>{head('')}<div className="nko nk-in"><Consent g={g} onOk={load} /></div></>;
  if (r.state !== 'ok') return null;
  const list = r.list.map((c) => ({ c, m: match(mine.data, c.data, c.km, g) }));
  if (sort === 'match') list.sort((a, b) => (b.m.of ? b.m.n / b.m.of : 0) - (a.m.of ? a.m.n / a.m.of : 0) || a.c.km - b.c.km);
  const isPaid = r.paid || paid;
  const chip = (on: boolean, t: string, fn: () => void, lock?: boolean) => <button key={t} type="button" aria-pressed={on} className={lock ? 'lock' : ''} onClick={lock ? onPay : fn}>{lock ? '🔒 ' : ''}{t}</button>;
  const ageT = f.age_lo || f.age_hi ? `${f.age_lo || '…'}–${f.age_hi || '…'}` : _t("возраст");
  return (
    <>
      {head([_tj("{0} · {1}", them, km ? _tj("до {0} км", km) : _t("весь мир")), r.left >= 0 ? _tj("осталось сегодня {0} из 10", r.left) : _tj("{0} анкет", list.length)].join(' · '))}
      <div className="nko-chips nk-chips">
        {chip(true, ageT, () => setMore(true))}
        {chip(Boolean(f.country), f.country ? _t("страна ✓") : _t("страна"), () => setMore(true), !isPaid)}
        {chip(Boolean(f.madhab), f.madhab ? show('madhab', f.madhab, g) : _t("мазхаб"), () => setMore(true), !isPaid)}
        {chip(Boolean(f.have), f.have === 'yes' ? _t("дети: есть") : f.have === 'no' ? _t("дети: нет") : _t("дети"), () => setMore(true), !isPaid)}
        {g === 'm' && chip(f.poly === 'ok', _t("вторая жена: готова"), () => setF({ ...f, poly: f.poly ? '' : 'ok' }), !isPaid)}
        {chip(f.selfie === '1', _t("фото ✓"), () => setF({ ...f, selfie: f.selfie ? '' : '1' }), !isPaid)}
      </div>
      {more && (
        <div className="la-card nk-filters">
          <div className="lab">{_t("Расстояние")}</div>
          <div className="nko-chips nko-rad">{KM().map(([v, t]) => <button key={v} type="button" aria-pressed={km === v} onClick={() => setKm(v)}>{t}</button>)}</div>
          <div className="lab">{_t("Возраст")}</div>
          <div className="nk-range"><input inputMode="numeric" placeholder={_t("от")} value={f.age_lo ?? ''} onChange={(e) => setF({ ...f, age_lo: e.target.value.replace(/\D/g, '').slice(0, 2) })} onBlur={load} /><span>–</span><input inputMode="numeric" placeholder={_t("до")} value={f.age_hi ?? ''} onChange={(e) => setF({ ...f, age_hi: e.target.value.replace(/\D/g, '').slice(0, 2) })} onBlur={load} /></div>
          {isPaid ? (
            <>
              <div className="lab">{_t("Страна")}</div>
              <div className="nk"><CountryField v={f.country ?? ''} set={(v) => setF({ ...f, country: v })} /></div>
              <div className="lab">{_t("Мазхаб")}</div>
              <div className="nko-chips">{['', 'hanafi', 'shafii', 'maliki', 'hanbali'].map((v) => <button key={v} type="button" aria-pressed={(f.madhab ?? '') === v} onClick={() => setF({ ...f, madhab: v })}>{v ? show('madhab', v, g) : _t("не важно")}</button>)}</div>
              <div className="lab">{_t("Дети сейчас")}</div>
              <div className="nko-chips">{([['', _t("не важно")], ['no', _t("нет")], ['yes', _t("есть")]] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={(f.have ?? '') === v} onClick={() => setF({ ...f, have: v })}>{t}</button>)}</div>
            </>
          ) : (
            <div className="la-ban">{_t("Страна, мазхаб, дети, «фото ✓» — в тарифе.")} <button type="button" onClick={onPay}>{_tj("{0}/мес", eur(META[SVC].price?.m ?? 1.99))}</button></div>
          )}
        </div>
      )}
      <div className="la-seg nk-sort">{([['match', _t("По совпадению")], ['km', _t("Поближе")], ['new', _t("Новые")]] as [NkSort, string][]).map(([v, t]) => <button key={v} type="button" aria-pressed={sort === v} onClick={() => setSort(v)}>{t}</button>)}</div>
      <div className="la-card nk-list">
        {list.map(({ c }) => <CardRow key={c.uid} c={c} mine={mine} g={g} onOpen={() => { onCard(c); track('nikah', 'open_profile'); }} />)}
        {!list.length && <div className="nk-empty"><b>{_t("Пока никого по этим фильтрам")}</b><p className="tiny">{_t("Попробуй расстояние больше или сними фильтр. Новые анкеты появляются каждый день.")}</p></div>}
      </div>
      {!isPaid && <p className="tiny la-c">{_tj("Без тарифа: 10 анкет в день и фильтры «возраст» и «расстояние». В тарифе {0}/мес: без лимита, все фильтры, «кто смотрел мою анкету».", eur(META[SVC].price?.m ?? 1.99))}{payMode() && <> <button type="button" className="link-btn" onClick={onPay}>{_t("Подробнее")}</button></>}</p>}
      <div className="nko-shield nk-in">{_t("Имя и контакт только по обоюдному решению. «Скрыть» и «Пожаловаться» на каждой анкете.")}</div>
    </>
  );
}

// ── Знакомства ──
function RoomsTab({ g, top, onRoom, onCard, onPay, onWali }: { g: 'm' | 'f'; top: Top; onRoom: (id: string) => void; onCard: (c: NkCard2) => void; onPay: () => void; onWali: () => void }) {
  const [rs, setRs] = useState<Awaited<ReturnType<typeof nikahRooms>> | 'load'>('load');
  const [likes, setLikes] = useState<{ in: NkLikeIn[]; out: NkLikeOut[] } | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => { void nikahRooms().then(setRs); void nikahLikes().then(setLikes); };
  useEffect(load, []);
  const act = async (id: string, a: 'yes' | 'no') => {
    if (a === 'no' && !confirm(_t("Ответить «с уважением, нет»? Отказ мягкий: анкета просто уйдёт из списка."))) return;
    const r = await nikahLikeAnswer(id, a); track('nikah', `answer_${a}`);
    if (r === 'rooms') setMsg(_t("Чтобы открыть второе знакомство, закрой первое или подключи тариф (до 3 одновременно)."));
    else if (r === 'ok' && a === 'yes') setMsg(_t("Комната открыта. Первый вопрос ждёт брата."));
    load();
  };
  const list = rs !== 'load' && rs ? rs.list : [];
  const open = list.filter((r) => r.status === 'open' && r.role !== 'wali');
  const asWali = list.filter((r) => r.role === 'wali' && r.status === 'open');
  const closed = list.filter((r) => r.status !== 'open' && r.role !== 'wali');
  const waiting = (likes?.in ?? []).filter((l) => l.status === 'new' && !l.for);
  const forWard = (likes?.in ?? []).filter((l) => l.status === 'new' && l.for);
  const out = (likes?.out ?? []).filter((l) => l.status !== 'yes');
  const cap = rs !== 'load' && rs ? rs.cap : 1;
  const RoomRow = ({ r }: { r: NkRoom }) => (
    <button type="button" className="nko-pc nk-pc nk-room" onClick={() => onRoom(r.id)}>
      <PhotoArch c={r.other} />
      <span className="t"><b>{r.role === 'wali' && r.ward ? _tj("{0} и {1}", r.ward.name, whoName(r.other.gender, r.other.data)) : whoName(r.other.gender, r.other.data)}</b>
        {r.status === 'open' ? <small>{[_tj("День {0}", roomDay(r)), r.stage === 'talk' ? (r.q_idx < Q_N ? _tj("вопрос {0} из {1}", r.q_idx + 1, Q_N) : _t("свободный разговор")) : STAGES()[stageIdx(r.stage)].t, r.unread ? _tj("{0} новых", r.unread) : ''].filter(Boolean).join(' · ')}</small>
          : <small>{r.status === 'done' ? _t("🎉 никах заключён") : _tj("закрыто {0} · {1}", r.closed_at ? ago(r.closed_at) : '', r.closed_why === 'silence' ? _t("14 дней тишины") : r.closed_why === 'nikah' ? _t("никах с другим человеком") : _t("«не сложилось, да воздаст Аллах»"))}</small>}
        {r.status === 'open' && r.wali_on && r.wali_name && <small>{_tj("вали {0} читает", r.wali_name)}</small>}</span>
      {r.unread > 0 && <i className="nk-dot">{r.unread}</i>}<i className="nk-arr">›</i>
    </button>
  );
  return (
    <>
      {top(_t("Знакомства"), rs === 'load' ? _t("Загружаю…") : _tj("{0} открытых из {1} · {2} ждут ответа", open.length, cap, waiting.length + forWard.length))}
      {msg && <p className="nko-note nko-ok nk-in">{msg}</p>}
      {open.length > 0 && <div className="lab">{_t("Открытые")}</div>}
      {open.length > 0 && <div className="la-card nk-list">{open.map((r) => <RoomRow key={r.id} r={r} />)}</div>}
      {waiting.length > 0 && <div className="lab">{_t("Ждут твоего ответа")}</div>}
      {waiting.map((l) => (
        <div key={l.id} className="la-card nk-wait">
          <button type="button" className="nko-pc nk-pc flat" onClick={() => onCard(l.card as NkCard2)}><PhotoArch c={l.card} /><span className="t"><b>{whoName(l.card.gender, l.card.data)}</b><small>{_tj("«{0}» {1}", l.card.gender === 'f' ? _t("Интересен") : _t("Интересна"), ago(l.created))}</small><Badges c={l.card as NkCard2} small /></span></button>
          <div className="nko-two"><button type="button" className="la-pri sm" onClick={() => act(l.id, 'yes')}>{_t("да")}</button><button type="button" className="nko-gh" onClick={() => act(l.id, 'no')}>{_t("нет")}</button></div>
        </div>
      ))}
      {rs !== 'load' && rs && open.length >= cap && !rs.paid && <div className="la-ban soft">{_t("Чтобы открыть второе знакомство, закрой первое или подключи тариф (до 3 одновременно). Одно дело за раз.")} {payMode() && <button type="button" onClick={onPay}>{_t("Тариф")}</button>}</div>}
      {(forWard.length > 0 || asWali.length > 0) && <button type="button" className="la-card nk-row" onClick={onWali}><b>{_t("Я вали")}</b><small>{_tj("{0} интересуются подопечной · {1} комнат", forWard.length, asWali.length)}</small><i>›</i></button>}
      {out.length > 0 && <div className="lab">{_t("Мой интерес")}</div>}
      {out.length > 0 && <div className="la-card nk-list">{out.map((l) => <button key={l.id} type="button" className="nko-pc nk-pc" onClick={() => onCard(l.card as NkCard2)}><PhotoArch c={l.card} /><span className="t"><b>{whoName(l.card.gender, l.card.data)}</b><small>{_tj("отправлено {0} · ждём ответа", ago(l.created))}</small></span></button>)}</div>}
      {closed.length > 0 && <div className="lab">{_t("Закрытые")}</div>}
      {closed.length > 0 && <div className="la-card nk-list nk-closed">{closed.map((r) => <RoomRow key={r.id} r={r} />)}</div>}
      {rs !== 'load' && !open.length && !waiting.length && !out.length && !closed.length && <div className="la-card nk-empty"><b>{_t("Пока нет знакомств")}</b><p className="tiny">{g === 'm' ? _t("Открой «Анкеты» и нажми «Интересна». Если она ответит «да», комната откроется здесь.") : _t("Когда брат нажмёт «Интересна», он появится здесь. Твоё «да» откроет комнату знакомства.")}</p></div>}
      <p className="tiny la-c">{_t("Если в комнате 14 дней тишины, она закрывается сама и обеим сторонам приходит мягкое сообщение. Никто не висит без ответа.")}</p>
    </>
  );
}

// ── Комната знакомства ──
function Room({ id, top, onBack, onStages }: { id: string; top: Top; onBack: () => void; onStages: () => void }) {
  const [room, setRoom] = useState<NkRoom | null>(null);
  const [msgs, setMsgs] = useState<NkMsg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const last = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const qs = ROOM_QS();
  const load = async (full = false) => {
    const r = await nikahRoom(id, full ? 0 : last.current);
    if (!r) return;
    setRoom(r.room);
    if (r.msgs.length) {
      setMsgs((m) => (full ? r.msgs : [...m, ...r.msgs.filter((x) => !m.some((y) => y.id === x.id))]));
      last.current = Math.max(last.current, ...r.msgs.map((x) => x.id));
    }
  };
  useEffect(() => { void load(true); const t = setInterval(() => void load(), 8000); return () => clearInterval(t); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  const send = async () => {
    const b = text.trim();
    if (!b || !room) return;
    setBusy(true); setErr('');
    const r = await nikahSay(id, b);
    setBusy(false);
    if (r === 'ok') { setText(''); track('nikah', 'say'); void load(); }
    else setErr(r === 'contact' ? _t("Номера, ссылки и ники мессенджеров здесь не проходят. Контакты откроются, когда вы оба нажмёте «Обменяться контактами».") : r === 'limit' ? _t("На сегодня хватит: 60 сообщений в день в одной комнате.") : r === 'closed' ? _t("Знакомство закрыто.") : _t("Не отправилось. Проверь интернет."));
  };
  const contact = async () => {
    const r = await nikahContact(id);
    if (!r) return;
    if (r.state === 'nocontact') { setErr(_t("Сначала укажи свой контакт в анкете (шаг «Вали, фото и кто видит»).")); return; }
    track('nikah', 'contact'); if (r.room) setRoom(r.room); void load();
  };
  const close = async (why: string) => { await nikahClose(id, why); track('nikah', 'close'); setClosing(false); void load(true); };
  if (!room) return <>{top(_t("Знакомство"), _t("Загружаю…"), onBack)}<p className="tiny la-c">{_t("Загружаю…")}</p></>;
  const other = whoName(room.other.gender, room.other.data);
  const title = room.role === 'wali' && room.ward ? _tj("{0} и {1}", room.ward.name, other) : other;
  const turnName = room.q_turn === 0 ? (room.role === 'm' ? _t("отвечаешь ты") : _t("отвечает брат")) : (room.role === 'f' ? _t("отвечаешь ты") : _t("отвечает сестра"));
  const lastOther = [...msgs].reverse().find((m) => m.kind === 'text');
  const waliRead = room.wali_on && room.wali_read && lastOther && room.wali_read >= lastOther.id;
  const nameOf = (m: NkMsg) => (m.who === 'wali' ? _tj("Вали {0}", room.wali_name || '') : m.who === 'm' ? (room.role === 'm' ? _t("Ты") : (room.other.gender === 'm' ? other : room.ward?.name || _t("Брат"))) : (room.role === 'f' ? _t("Ты") : (room.other.gender === 'f' ? other : room.ward?.name || _t("Сестра"))));
  return (
    <>
      {top(title, [_tj("День {0}", roomDay(room)), room.wali_on && room.wali_name ? _tj("вали {0} читает", room.wali_name) : '', room.status === 'open' ? _t("закроется при 14 днях тишины") : ''].filter(Boolean).join(' · '), onBack,
        <button type="button" className="nk-filt" onClick={onStages}>{_t("Этапы")}</button>)}
      {room.status === 'open' && room.stage === 'talk' && room.q_idx < Q_N && (
        <div className="la-card la-dark nk-q"><small>{_tj("ВОПРОС {0} ИЗ {1} · {2}", room.q_idx + 1, Q_N, turnName)}</small><h3>{qs[room.q_idx]}</h3></div>
      )}
      {room.status === 'open' && room.stage === 'talk' && room.q_idx >= Q_N && <p className="tiny la-c">{_t("10 вопросов пройдены. Свободный разговор; дальше — «Этапы»: встреча семей.")}</p>}
      {room.status === 'open' && room.stage !== 'talk' && <button type="button" className="la-ban soft nk-stageban" onClick={onStages}>{_tj("Этап: {0} ›", STAGES()[stageIdx(room.stage)].t)}</button>}
      <div className="nk-chat">
        {msgs.map((m) => m.kind === 'sys' ? <div key={m.id} className="nk-sys">{m.body}</div> : (
          <div key={m.id} className={`nk-bub${m.me ? ' me' : ''}${m.who === 'wali' ? ' wali' : ''}`}>
            {m.q !== null && m.q !== undefined && <small className="nk-qlab">{_tj("Ответ на вопрос {0}", m.q + 1)}</small>}
            <p>{m.body}</p>
            <small>{nameOf(m)} · {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
          </div>
        ))}
        {waliRead && <div className="nk-sys nk-read">{_tj("Вали {0} прочитал", room.wali_name || '')}{room.stage === 'talk' && room.q_idx < Q_N ? ` · ${_tj("{0} вопросов осталось, потом свободный разговор", Q_N - room.q_idx)}` : ''}</div>}
        <div ref={endRef} />
      </div>
      {room.status === 'open' && room.role !== 'wali' && (
        <div className="la-card nk-contact">
          {room.contacts ? (
            <><b>{_t("Контакты открыты")}</b><p>{room.role === 'm' ? _tj("Её контакт: {0}", room.contacts.f) : _tj("Его контакт: {0}", room.contacts.m)}</p><p className="tiny">{_t("Твой контакт тоже виден. Дальше можно общаться где удобно; этапы остаются здесь.")}</p></>
          ) : (
            <><div className="nk-h"><b>{_t("Обменяться контактами")}</b><small>{_tj("нажали {0} из 2 · откроется, когда нажмёте оба", room.c_n)}</small></div>
              <button type="button" className={room.c_me ? 'nko-gh' : 'la-pri sm'} disabled={room.c_me} onClick={contact}>{room.c_me ? _t("Ты нажал(а) ✓") : _t("Нажать")}</button></>
          )}
        </div>
      )}
      {room.status === 'open' && room.role === 'wali' && room.contacts && <div className="la-card nk-contact"><b>{_t("Контакты открыты обоими")}</b></div>}
      {err && <div className="warn nk-in">{err}</div>}
      {room.status === 'open' ? (
        <div className="nk-input">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={room.role === 'wali' ? _t("Написать как вали…") : _t("Написать…")} maxLength={700} onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} />
          <button type="button" disabled={busy || !text.trim()} onClick={send} aria-label={_t("Отправить")}>➤</button>
        </div>
      ) : <div className="nko-shield nk-in">{room.status === 'done' ? _t("Баракаллаху лякума ва барака алейкума ва джамаа байнакума фи хайр.") : _t("Знакомство закрыто. Пусть Аллах даст каждому лучшее.")}</div>}
      <p className="tiny la-c">{_t("Номера, ссылки и ники мессенджеров не проходят: контакты — только через «Обменяться». Фото в комнате нет. На грубость — «Пожаловаться» в анкете.")}</p>
      {room.status === 'open' && room.role !== 'wali' && (!closing
        ? <button type="button" className="link-btn la-w nk-close" onClick={() => setClosing(true)}>{_t("Не сложилось")}</button>
        : <div className="la-card"><b>{_t("Закрыть знакомство?")}</b><p className="tiny">{_t("Комната закроется, анкеты останутся открытыми. Другой стороне придёт только мягкое «не сложилось», без объяснений.")}</p>
          <div className="nko-two"><button type="button" className="nko-gh red" onClick={() => close('')}>{_t("Закрыть")}</button><button type="button" className="nko-gh" onClick={() => setClosing(false)}>{_t("Отмена")}</button></div></div>)}
    </>
  );
}

// ── Этапы пары ──
function Stages({ id, top, onBack }: { id: string; top: Top; onBack: () => void }) {
  const [room, setRoom] = useState<NkRoom | null>(null);
  const [when, setWhen] = useState('');
  const [place, setPlace] = useState('');
  const [setting, setSetting] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => { void nikahRoom(id, 1e12).then((r) => { if (r) setRoom(r.room); }); };
  useEffect(load, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!room) return <>{top(_t("Этапы"), _t("Загружаю…"), onBack)}<p className="tiny la-c">{_t("Загружаю…")}</p></>;
  const cur: Stage | 'done' = room.status === 'done' ? 'done' : room.stage;
  const ci = stageIdx(cur);
  const other = whoName(room.other.gender, room.other.data);
  const title = room.role === 'wali' && room.ward ? _tj("{0} и {1}", room.ward.name, other) : _tj("{0} и {1}", room.role === 'm' ? (cloudMe()?.name?.split(' ')[0] || _t("Я")) : other, room.role === 'm' ? other : (cloudMe()?.name?.split(' ')[0] || _t("Я")));
  const go = async (s: Stage | 'done') => {
    if (s === 'done' && !confirm(_t("Вы заключили никах? Обе анкеты закроются, другие знакомства завершатся."))) return;
    const r = await nikahStage(id, s); if (r === 'ok') { track('nikah', `stage_${s}`); load(); } else setMsg(_t("Не получилось. Попробуй ещё раз."));
  };
  const m = room.meet || {};
  const meOk = room.role === 'm' ? m.ok_m : room.role === 'f' ? m.ok_f : m.ok_w;
  const setMeet = async () => { if (!when.trim()) return; const r = await nikahMeet(id, 'set', when, place); if (r) { setRoom(r); setSetting(false); track('nikah', 'meet_set'); } };
  const okMeet = async () => { const r = await nikahMeet(id, 'ok'); if (r) { setRoom(r); track('nikah', 'meet_ok'); } };
  const stageBody = (k: Stage | 'done') => {
    if (k === 'talk') return <small>{room.q_idx >= Q_N ? _t("10 вопросов пройдены") : _tj("вопрос {0} из {1}", room.q_idx + 1, Q_N)} · {_tj("{0} дн.", roomDay(room))}{room.wali_on ? ` · ${_t("вали читает")}` : ''}</small>;
    if (k === 'meet') return <small>{m.when ? _tj("{0}{1}", m.when, m.place ? `, ${m.place}` : '') : _t("Назначьте дату и место.")}{room.wali_on && !m.ok_w ? ` ${_tj("Вали {0} должен одобрить.", room.wali_name || '')}` : ''}</small>;
    if (k === 'istikhara') return <small>{_t("Оба делают дуа истихары и 2 ракаата (Бухари, 1162), потом говорят, что на сердце.")}</small>;
    if (k === 'nikah') return <small>{_t("Чек-лист: махр, вали, 2 свидетеля, имам, валима")}</small>;
    return <small>{_t("Анкеты закрываются, круг получит весточку и просьбу о дуа")}</small>;
  };
  return (
    <>
      {top(title, _tj("Этап {0} из 5 · {1}", ci + 1, STAGES()[ci].t), onBack)}
      <div className="la-card nk-tl">
        {STAGES().map((s, i) => (
          <div key={s.k} className={`nk-st${i < ci ? ' done' : i === ci ? ' cur' : ''}`}>
            <i>{i < ci ? '✓' : i + 1}</i>
            <div><b>{s.t}</b>{stageBody(s.k)}</div>
          </div>
        ))}
      </div>
      {msg && <p className="nko-note nk-in">{msg}</p>}
      {room.status === 'open' && cur === 'talk' && (
        <div className="la-card"><b>{_t("Знакомство")}</b><p className="tiny">{room.q_idx >= Q_N ? _t("Вопросы пройдены. Когда оба готовы, переходите к встрече семей: дата, место, вали.") : _t("Сначала 10 вопросов по очереди в комнате. Переходить к встрече семей можно и раньше, если оба готовы.")}</p>
          {room.role !== 'wali' && <button type="button" className="la-pri sm" onClick={() => go('meet')}>{_t("Перейти к встрече семей")}</button>}</div>
      )}
      {room.status === 'open' && cur === 'meet' && (
        <>
          <div className="la-card nk-meet">
            <div className="nk-h"><b>{_t("Встреча семей")}</b>{m.when && <small>{_t("предложено")}</small>}</div>
            {m.when ? (
              <>
                <p className="nk-when">{m.when}{m.place ? <><br /><span>{m.place}</span></> : ''}</p>
                <p className="tiny">{[m.ok_m ? (room.role === 'm' ? _t("ты согласен") : _t("брат согласен")) : (room.role === 'm' ? _t("ждём твоего «согласен»") : _t("ждём брата")), m.ok_f ? (room.role === 'f' ? _t("ты согласна") : _t("сестра согласна")) : (room.role === 'f' ? _t("ждём твоего «согласна»") : _t("ждём сестру")), room.wali_on ? (m.ok_w ? _tj("вали {0} одобрил", room.wali_name || '') : _tj("ждём «одобряю» от вали {0}", room.wali_name || '')) : ''].filter(Boolean).join(' · ')}</p>
                {!meOk && <button type="button" className="la-pri sm" onClick={okMeet}>{room.role === 'wali' ? _t("Одобряю встречу") : room.role === 'f' ? _t("Согласна") : _t("Согласен")}</button>}
                {meOk && m.ok_m && m.ok_f && (!room.wali_on || m.ok_w) && <p className="nko-note nko-ok">{_t("✓ Встреча согласована всеми. Первая встреча при махраме или в людном месте.")}</p>}
                <button type="button" className="link-btn la-w" onClick={() => setSetting(true)}>{_t("Предложить другое время")}</button>
              </>
            ) : !setting && <button type="button" className="la-pri sm" onClick={() => setSetting(true)}>{_t("Предложить дату")}</button>}
            {setting && (
              <div className="nk-meetform">
                <input value={when} onChange={(e) => setWhen(e.target.value)} placeholder={_t("Когда: сб 20 дек, 15:00")} maxLength={60} />
                <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder={_t("Где: мечеть, кафе, дом семьи")} maxLength={120} />
                <div className="nko-two"><button type="button" className="la-pri sm" disabled={!when.trim()} onClick={setMeet}>{_t("Предложить")}</button><button type="button" className="nko-gh" onClick={() => setSetting(false)}>{_t("Отмена")}</button></div>
              </div>
            )}
          </div>
          <details className="la-card nk-det"><summary>{_t("Вопросы для встречи семей")}</summary><div className="nks"><Questions /></div></details>
          <div className="la-card"><b>{_t("Что взять с собой")}</b><p className="tiny">{_t("Вали или махрама, список вопросов, честные ответы о работе, жилье и махре. Без уединения, в людном месте.")}</p></div>
          {room.role !== 'wali' && <button type="button" className="nko-gh nk-in" onClick={() => go('istikhara')}>{_t("Встреча прошла → истихара")}</button>}
        </>
      )}
      {room.status === 'open' && cur === 'istikhara' && (
        <>
          <div className="la-card nks nk-det"><Istikhara /></div>
          {room.role !== 'wali' && <div className="nko-two nk-in"><button type="button" className="la-pri sm" onClick={() => go('nikah')}>{_t("Сердце спокойно → никах")}</button><button type="button" className="nko-gh" onClick={() => go('meet')}>{_t("Ещё одна встреча")}</button></div>}
        </>
      )}
      {room.status === 'open' && cur === 'nikah' && (
        <>
          <div className="la-card nks nk-det"><Checklist /></div>
          {room.role !== 'wali' && <button type="button" className="la-gold nk-in" onClick={() => go('done')}>{_t("Мы заключили никах 🎉")}</button>}
        </>
      )}
      {room.status === 'done' && <div className="la-card la-dark nk-done"><div className="nko-moon">🌙</div><h3>{_t("Баракаллаху лякума!")}</h3><p>{_t("Пусть Аллах благословит вас и соединит в благе. Анкеты закрыты. Расскажите кругу, пусть сделает дуа.")}</p></div>}
      {room.status === 'open' && room.role !== 'wali' && <p className="tiny la-c">{_t("На каждом этапе обе стороны могут нажать «Не сложилось» в комнате. Анкеты останутся открытыми, никто ничего не объясняет.")}</p>}
    </>
  );
}

// ── Страница вали ──
function WaliHub({ me, top, onBack, onRoom, onCard }: { me: NonNullable<ReturnType<typeof useNikahMe>>; top: Top; onBack: () => void; onRoom: (id: string) => void; onCard: (c: NkCard2) => void }) {
  const [rs, setRs] = useState<NkRoom[]>([]);
  const [likes, setLikes] = useState<NkLikeIn[]>([]);
  const [msg, setMsg] = useState('');
  const load = () => { void nikahRooms().then((r) => setRs(r?.list.filter((x) => x.role === 'wali') ?? [])); void nikahLikes().then((l) => setLikes(l?.in.filter((x) => x.for && x.status === 'new') ?? [])); };
  useEffect(load, []);
  const wards = me.wards.filter((w) => w.ok);
  const act = async (id: string, a: 'yes' | 'no') => {
    if (a === 'no' && !confirm(_t("Ответить «с уважением, нет» от её имени?"))) return;
    const r = await nikahLikeAnswer(id, a); if (r === 'rooms') setMsg(_t("У неё уже открыто знакомство. Сначала закрыть его или подключить тариф.")); load();
  };
  return (
    <>
      {top(wards.length === 1 ? _tj("Я вали {0}", wards[0].name) : _t("Я вали"), wards.map((w) => `${w.name}${w.rel ? ` · ${w.rel}` : ''}`).join(', '), onBack)}
      <WardAsks asks={me.wards.filter((w) => !w.ok)} />
      {msg && <p className="nko-note nk-in">{msg}</p>}
      {likes.length > 0 && <div className="lab">{_tj("Интересуются · {0}", likes.length)}</div>}
      {likes.map((l) => (
        <div key={l.id} className="la-card nk-wait">
          <button type="button" className="nko-pc nk-pc flat" onClick={() => onCard(l.card as NkCard2)}><PhotoArch c={l.card} /><span className="t"><b>{whoName(l.card.gender, l.card.data)}</b><small>{_tj("для {0} · {1}", l.for, ago(l.created))}</small><Badges c={l.card as NkCard2} small /></span></button>
          <div className="nko-two"><button type="button" className="la-pri sm" onClick={() => act(l.id, 'yes')}>{_t("да")}</button><button type="button" className="nko-gh" onClick={() => act(l.id, 'no')}>{_t("нет")}</button></div>
        </div>
      ))}
      <p className="tiny la-c">{_t("«Да» или «нет» говорит сестра; ты видишь то же, что она, и можешь ответить за неё или написать своё мнение в комнате.")}</p>
      {rs.length > 0 && <div className="lab">{_t("Комнаты")}</div>}
      {rs.map((r) => (
        <div key={r.id} className="la-card nk-wroom">
          <div className="nk-h"><b>{_tj("Комната с {0}", whoName(r.other.gender, r.other.data))}</b><small>{_tj("день {0}", roomDay(r))}</small></div>
          <p className="tiny">{r.status !== 'open' ? (r.status === 'done' ? _t("Никах заключён 🎉") : _t("Закрыта")) : r.stage === 'talk' ? _tj("Вопрос {0} из {1}{2}. Ты читаешь всё, писать можешь обеим сторонам.", Math.min(r.q_idx + 1, Q_N), Q_N, r.unread ? ` · ${_tj("{0} новых", r.unread)}` : '') : _tj("Этап: {0}.", STAGES()[stageIdx(r.stage)].t)}</p>
          {r.status === 'open' && r.stage === 'meet' && r.meet?.when && <div className="nk-wmeet"><b>{_t("Встреча семей")}</b><span>{r.meet.when}{r.meet.place ? `, ${r.meet.place}` : ''}</span>{r.meet.ok_w ? <small>{_t("✓ ты одобрил")}</small> : <button type="button" className="la-pri sm" onClick={async () => { const x = await nikahMeet(r.id, 'ok'); if (x) load(); }}>{_t("Одобряю встречу")}</button>}</div>}
          <button type="button" className="nko-gh" onClick={() => onRoom(r.id)}>{_t("Читать комнату")}</button>
        </div>
      ))}
      {!wards.length && <div className="la-card nk-empty"><b>{_t("Пока никто не выбрал тебя вали")}</b><p className="tiny">{_t("Сестра зовёт вали из анкеты: по ссылке или из своего круга.")}</p></div>}
      <div className="nko-shield nk-in">{_t("Что делает вали в приложении: видит интерес, читает комнату, одобряет встречу, присутствует на никахе. Остальное решает сестра.")}</div>
    </>
  );
}

// ── Кто смотрел ──
function ViewsMe({ top, onBack, onCard, onPay }: { top: Top; onBack: () => void; onCard: (c: NkCard2) => void; onPay: () => void }) {
  const [v, setV] = useState<NkViews | null>(null);
  useEffect(() => { void nikahViewsMe().then(setV); }, []);
  return (
    <>
      {top(_t("Кто смотрел"), v ? _tj("{0} за 7 дней", v.n) : _t("Загружаю…"), onBack)}
      {v && !v.paid && <div className="la-card la-dark la-lock"><small>{_t("В ТАРИФЕ")}</small><h3>{_tj("{0} человек смотрели твою анкету", v.n)}</h3><p>{_t("Кто именно — видно в тарифе «Никах». Там же без лимита анкет и «поднять анкету».")}</p>{payMode() && <button type="button" className="la-gold" onClick={onPay}>{_tj("Выбрать тариф · от {0} в месяц", eur(META[SVC].price?.m ?? 1.99))}</button>}</div>}
      {v?.paid && <div className="la-card nk-list">{v.list.map((c) => <button key={c.uid} type="button" className="nko-pc nk-pc" onClick={() => onCard(c)}><PhotoArch c={c} /><span className="t"><b>{whoName(c.gender, c.data)}</b><small>{c.data.city}</small><Badges c={c} small /></span></button>)}{!v.list.length && <p className="tiny">{_t("Пока никто за эту неделю.")}</p>}</div>}
    </>
  );
}

// ── Мой никах ──
function MyTab({ me, mine, m2, today, g, top, paid, acc, onEdit, onViews, onTool, onPay, onTry, onWali, onCards, onAbout }: {
  me: NonNullable<ReturnType<typeof useNikahMe>>; mine: NkMine; m2: NkMine2 | null; today: NkToday | null; g: 'm' | 'f'; top: Top; paid: boolean; acc: ReturnType<typeof access>;
  onEdit: () => void; onViews: () => void; onTool: (t: 'test' | 'questions' | 'istikhara' | 'checklist') => void; onPay: () => void; onTry: () => void; onWali: () => void; onCards: () => void; onAbout: () => void;
}) {
  const [selfie, setSelfie] = useState<'' | 'busy' | 'yes' | 'no' | 'unsure' | 'nopic' | 'limit' | 'net' | 'signin'>('');
  const [boost, setBoost] = useState('');
  const [fresh, setFresh] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const mh = m2?.mh ?? null;
  const price = META[SVC].price ?? {};
  const onSelfie = async (f: File | undefined) => { if (!f) return; setSelfie('busy'); const r = await nikahSelfie(f); setSelfie(r); if (r === 'yes') { track('nikah', 'selfie_ok'); void refreshMine2(); } };
  const doBoost = async () => { const r = await nikahBoost(); if (r === 'paid') onPay(); setBoost(r === 'ok' ? _t("✓ Анкета поднята на сутки.") : r === 'wait' ? _t("Поднимать можно раз в сутки.") : ''); };
  const toggle = async (patch: Partial<NkMine2>) => { await saveFull(mine, m2 ? { ...m2, ...patch } : null, {}); void refreshMine2(); };
  const selfieOk = Boolean(m2?.selfie) || selfie === 'yes';
  return (
    <>
      {top(_t("Мой никах"), [whoName(g, mine.data), mh === 'ok' ? _t("анкета проверена Мухтасибом ✓") : mh ? _t("анкета на проверке") : ''].filter(Boolean).join(' · '))}
      {mh && mh !== 'ok' && <div className="nk nk-in"><NkCheck mh={mh} fix={m2?.mh_fix ?? ''} at={m2?.mh_at} g={g} onEdit={onEdit} onNear={onCards} /></div>}
      <div className="nk-stats3">
        <button type="button" onClick={onViews}><b>{today?.views7 ?? '…'}</b><small>{_t("смотрели за неделю")}</small></button>
        <span><b>{today?.likes_new ?? 0}</b><small>{g === 'f' ? _t("«Интересна»") : _t("«Интересен»")}</small></span>
        <span><b>{today?.rooms.filter((r) => r.role !== 'wali').length ?? 0}</b><small>{_t("знакомство")}</small></span>
      </div>
      <div className="la-card nk-prof">
        <div className="nk"><Facts d={mine.data} g={g} />{mine.about && <q className="nk-about">{mine.about}</q>}</div>
        <button type="button" className="nko-gh" onClick={onEdit}>{_t("Изменить анкету")}</button>
      </div>
      <div className="la-card nk-set">
        <label className="nk-tog"><span><b>{g === 'm' ? _t("Показывать анкету сёстрам") : _t("Показывать анкету братьям")}</b><small>{m2?.listed ? _t("показывается рядом") : m2?.open ? (!m2.place ? _t("нужен город: «Время намаза» → сохранить анкету") : g === 'f' && !m2.self_wali && !mine.wali_ok ? _t("после подтверждения вали") : mh && mh !== 'ok' ? _t("после проверки Мухтасиба") : _t("скоро")) : _t("только мои круги")}</small></span><input type="checkbox" checked={Boolean(m2?.open)} onChange={(e) => toggle({ open: e.target.checked })} /></label>
        <button type="button" className="nk-rowb" onClick={onEdit}><span><b>{_tj("Фото: {0}", m2?.photo === 'open' ? _t("видно") : m2?.photo === 'blur' ? _t("размыто до «да»") : _t("нет"))}</b><small>{_t("Изменить в анкете")}</small></span><i>›</i></button>
        {m2?.pic && (
          <div className="nk-rowb">
            <span><b>{_t("Подтвердить фото селфи")}</b><small>{selfieOk ? _t("сделано ✓ · значок «фото ✓» на анкете") : selfie === 'busy' ? _t("сравниваю…") : selfie === 'no' ? _t("не похоже на фото анкеты, попробуй другое") : selfie === 'unsure' ? _t("не уверен, попробуй при свете") : selfie === 'limit' ? _t("5 попыток в день, завтра ещё") : selfie === 'net' || selfie === 'signin' ? _t("не получилось, попробуй позже") : _t("селфи не сохраняется, только значок «фото ✓»")}</small></span>
            {!selfieOk && <button type="button" className="nko-gh" disabled={selfie === 'busy'} onClick={() => fileRef.current?.click()}>{_t("Селфи")}</button>}
            <input ref={fileRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => { void onSelfie(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        )}
        {g === 'm' && mine.data.wPoly && <button type="button" className="nk-rowb" onClick={onEdit}><span><b>{show('wPoly', mine.data.wPoly, g)}</b><small>{_t("Изменить")}</small></span><i>›</i></button>}
        {!(m2?.self_wali) && !mine.wali_ok && <div className="nk nk-wl"><p className="tiny">{mine.wali ? _tj("Вали: {0} · ждём подтверждения", mine.wali_name) : _t("Вали ещё не выбран.")}</p><WaliLink /></div>}
        {mine.wali_ok && <p className="tiny">{_tj("Вали: {0}{1} ✓", mine.wali_name, mine.wali_rel ? `, ${mine.wali_rel}` : '')}</p>}
        <div className="nk-rowb"><span><b>{_t("Поднять анкету")}</b><small>{boost || (paid ? _t("на сутки первой в списках") : _t("в тарифе · раз в сутки"))}</small></span><button type="button" className="nko-gh" onClick={doBoost}>{paid ? _t("Поднять") : '🔒'}</button></div>
      </div>
      <ShareBox mine={mine} m2={m2} fresh={fresh} onNear={onCards} onClose={() => setFresh(false)} />
      {me.wards.some((w) => w.ok) && <button type="button" className="la-card nk-row" onClick={onWali}><b>{_t("Я вали")}</b><small>{_t("Подопечные, комнаты, встреча")}</small><i>›</i></button>}

      {payMode() && (
        <div className="la-card la-dark nk-tariff">
          <div className="nk-h"><small>{_t("ТАРИФ «НИКАХ»")}</small>{acc === 'trial-new' && <em>{_tj("{0} дня бесплатно", TRIAL_DAYS)}</em>}{acc === 'trial' && <em>{_tj("бесплатно ещё {0} дн.", trialLeft(SVC) ?? 0)}</em>}{(paid || acc === 'open') && <em>{_t("активен ✓")}</em>}</div>
          <div className="nk-plans">
            <div><b>{_t("Бесплатно")}</b><span>{_t("анкета и значки")}</span><span>{_t("10 анкет в день")}</span><span>{_t("1 знакомство")}</span></div>
            <div className="g"><b>{eur(price.m ?? 1.99)}<small>{_t("/ мес")}</small></b><span>{_t("без лимита анкет")}</span><span>{_t("все фильтры")}</span><span>{_t("3 знакомства")}</span><span>{_t("кто смотрел")}</span><span>{_t("поднять анкету")}</span></div>
          </div>
          {!paid && acc !== 'open' && <button type="button" className="la-gold" onClick={acc === 'trial-new' ? onTry : onPay}>{acc === 'trial-new' ? _tj("Попробовать {0} дня бесплатно", TRIAL_DAYS) : _tj("Месяц {0} · 3 месяца {1} · Всё включено", eur(price.m ?? 1.99), eur(price.q ?? 4.99))}</button>}
          {!paid && acc !== 'open' && acc !== 'trial-new' && <p className="tiny">{_t("Оплата криптой · USDT, BTC, ETH. Карта и Apple Pay скоро. Ничего не продлевается само.")}</p>}
        </div>
      )}
      <div className="la-card">
        <b>{_t("Инструменты")}</b>
        <div className="nk-tools">{(['test', 'questions', 'istikhara', 'checklist'] as const).map((t) => <button key={t} type="button" onClick={() => onTool(t)}>{{ test: _t("Готов ли я?"), questions: _t("Вопросы семьям"), istikhara: _t("Истихара"), checklist: _t("Чек-лист") }[t]}</button>)}</div>
      </div>
      <div className="nko-two nk-in">
        <button type="button" className="link-btn" onClick={async () => { await saveFull(mine, m2, { active: !mine.active }); void refreshNikah(); void refreshMine2(); }}>{mine.active ? _t("Скрыть анкету") : _t("Показать анкету")}</button>
        <button type="button" className="link-btn cg-del" onClick={async () => { if (confirm(_t("Удалить анкету и все предложения к ней?"))) { await deleteNikah(); void refreshNikah(); } }}>{_t("Удалить анкету")}</button>
      </div>
      <button type="button" className="la-card nk-row" onClick={onAbout}><b>{_t("О приложении")}</b><small>{_t("Как это устроено, правила, приватность, язык")}</small><i>›</i></button>
      <p className="tiny la-c">{_t("🔒 Имя не показывается никому. Фото только по твоему выбору, контакт только по обоюдному решению. Сообщения комнат видят только её участники; жалоба уходит Мухтасибу.")}</p>
    </>
  );
}

/** «О приложении»: the service words (SvcAbout, the same as the server noscript), rules, privacy, language, Living Muslim. */
function About() {
  const onSvc = /\/nikah(\/|$)/.test(location.pathname);
  const lang = (l: 'ru' | 'en') => {
    if (l === LANG) return;
    try { localStorage.setItem('lm.halal.lang', l); } catch { /* */ }
    location.href = l === 'en' ? '/en/nikah/app' : '/nikah/app';
  };
  return (
    <div className="nk-abt">
      <SvcAbout s="nikah" />
      <div className="la-card nk-aboutlinks">
        {onSvc && <div className="nk-langrow"><b>{_t("Язык")}</b><div className="la-seg" role="group"><button type="button" aria-pressed={LANG === 'ru'} onClick={() => lang('ru')}>RU</button><button type="button" aria-pressed={LANG === 'en'} onClick={() => lang('en')}>EN</button></div></div>}
        <a href="/rules">{_t("Правила сообщества")}<i>›</i></a>
        <a href="/privacy">{_t("Приватность")}<i>›</i></a>
        <a href="/terms">{_t("Условия")}<i>›</i></a>
        <a href="/contacts">{_t("Написать нам")}<i>›</i></a>
      </div>
      {onSvc && <button type="button" className="la-card nk-row" onClick={() => { location.href = "/app/"; }}><b>{_t("Это часть Living Muslim")}</b><small>{_t("Намаз, привычки, Коран и круги в одном приложении")}</small><i>›</i></button>}
      <p className="tiny la-c">{_t("Анкеты проверяет Мухтасиб. Только с 18 лет.")}</p>
    </div>
  );
}

const ICONS: Record<Tab, JSX.Element> = {
  today: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  cards: <><rect x="4" y="3" width="16" height="18" rx="3" /><circle cx="12" cy="10" r="3" /><path d="M7 18c1.5-2 3.5-3 5-3s3.5 1 5 3" /></>,
  rooms: <><path d="M4 5h16v10H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
  my: <><circle cx="9" cy="13" r="5" /><circle cx="15" cy="13" r="5" /><path d="M9 8l3-4 3 4" /></>,
};
