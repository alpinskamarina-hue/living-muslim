import { useHere } from '../hqHere';
import { RegLine } from './RegStatus';
import { RefLinks } from './RefLinks';
import { refDot } from '../refLink';
import { CHECK_EVENT } from './AutoPlace';
import { cityName } from '../autoPlace';
import { BadgeShelf } from './Badges';
import { CyclePage, type CyView } from './Cycle';
import { SisterPrivacyCard, SistersPage } from './Sisters';
import { isSister, sisDayN, sisNow } from '../sisters';
import { Ic, IcT } from './LIcon';
import { themeMode } from '../theme';
import { themeLabel } from './ThemeSwitch';
import { GuidePage } from './Guide';
import { useIsAdmin } from '../isAdmin';
import { lazyNamed } from '../lazy';
// «Для владельца» is downloaded only when the owner opens it.
// the owner in the Штаб inside the app is «in the Штаб» too
function HereBeat() { useHere(true, ''); return null; }
const AdminPage = lazyNamed(() => import('./Admin').then((m) => m.AdminPage));
import { inTeamCached } from '../team';
import type { GoTo } from '../guide';
import { WordCard } from './Words';
import { LogoLockup } from './Logo';
import { ProPlans } from './Pro';
import { LIMITS_ON, SOFT, usePlan } from '../plan';
import { payMode } from '../svcStore';
import { Advice } from './Plan';
import { GiftPass } from './GiftPass';
import { Garden } from './Garden';
import { garden, journey } from '../gamify';
import { authMe, mailMe, mailSet, signInUrl, signOut } from '../auth';
import { LoginWays } from './PasswordSheet';
import { askEmail } from '../emailAsk';
import { sendFeedback } from '../feedback';
import { DOCS_VER, getConsent, needConsent, withdrawFaith } from '../consent';
import { useEffect, useRef, useState } from 'react';
import { ShareRow } from './ShareRow';
import { FreqPick } from './RemindAsk';
import { RamadanPushFields } from './Ramadan';
import { AdhanSettings, tryAdhan } from './Adhan';
import { adhanOf, reciterName } from '../adhan';
import { track } from '../usage';
import { TgOpen, TgWait } from './RemindAsk';
import { mailAsk, mailOffered, mailRemind, useMailOn } from '../mailRemind';
import { tgCheck, tgOff, tgOffered, useTgOn } from '../tgRemind';
import { canPrompt, DEFAULT_PREFS, disablePush, enablePush, isIOS, isStandalone, onInstallChange, promptInstall, pushState, pushSupported } from '../push';
import { isCloud, nicksReady, forgetIdentity, signupName, cloudMe } from '../cloud';
import { MyProfile, Ava, cachedProfile, refreshProfile } from './Nick';
import { HiddenNick } from './NickTake';
import { NikahPage } from './Nikah';
import { NikahApp } from './NikahApp';
import { useNikahAppReady } from '../nikahApp';
import { SeekPage } from './Person';
import { SeekBoard } from './SeekBoard';
import { DmSettingsPage } from './Dm';
import { useDmReady } from '../dm';
import { usePersonReady, openPerson, myIntents, INTENTS, modeOf, type Intent } from '../person';
import { usePathReady, buildPath } from '../path';
import { AssistantSettings, IdeasPage, PingsPage } from './Assistant';
import { PlansPage, takePlanStart } from './Plans';
import { dayPlans, planRings } from '../plans';
import { aiName } from '../assistant';
import { useNikahReady, useNikahMe, nikahTodo } from '../nikah';
import type { Anchor, AppState, Habit, MethodId } from '../types';
import { ANCHOR_LABEL } from '../types';
import { DAY_TIMES, METHODS, type DayTimes } from '../prayer';
import { CityPicker } from './CityPicker';
import { addDays, dayKey, daysBetween, hhmm, plural } from '../dates';
import { activeLimit, initialState, slotsUsed } from '../store';
import { _t, _tj, LANG, LOC } from '../i18n';
import { TeacherPage } from './Teacher';
import { FoundersPage, FounderTerms, tierName, type FounderStart } from './Founders';
import { FounderBadge } from './FounderBadge';
import { DaysPage, DaysRow, FirstBadge } from './Rewards';
import { useFoundersReady, cachedFounder } from '../founders';
import { useSadaqaReady } from '../sadaqa';
import { SupportPage } from './SadaqaPay';
import { useSisCirclesReady } from '../sisCircles';
import { openSec } from '../usage';
import { cloudAt, fileAt, fileFresh, fileSaved, setCloud, shield, statsOf } from '../dataSafe';
import { InstallSheet } from './InstallBanner';
import { ShieldIc } from './DataGuard';

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  replace: (s: AppState) => void;
  times: DayTimes;
  onEdit: (h: Habit) => void;
  start?: Page;
  onGo?: (t: GoTo) => void;
}

export function Profile({ state, update, replace, times, onEdit, start, onGo }: Props) {
  const s = state.settings;
  const set = (patch: Partial<AppState['settings']>) => update((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const [page, setPage] = useState<Page>(start ?? 'main');
  const [founderStart] = useState(takeFounderStartOnce); // read once: /app/?founder=… or ?gift=…
  const [, bump] = useState(0);
  const [nicks, setNicks] = useState(false);
  const nikahOn = useNikahReady();
  const pathOn = usePathReady();
  const personOn = usePersonReady();
  const dmOn = useDmReady();
  const nk = useNikahMe(nikahOn);
  const nkTodo = nikahTodo(nk);
  const nikahApp = useNikahAppReady();
  const admin = useIsAdmin();
  const teachOn = useSisCirclesReady();
  const foundersOn = useFoundersReady();
  const sadaqaOn = useSadaqaReady();
  const plan = usePlan();
  useEffect(() => { nicksReady().then(setNicks); }, []);
  // Anonymous section counter (owner analytics). «Мой цикл» is never counted.
  useEffect(() => { if (COUNTED.has(page)) openSec(page); }, [page]);
  useEffect(() => {
    if (isCloud && page === 'main') refreshProfile().then((ch) => {
      // The name saved in the profile wins over a name this device got from Google or an old copy (07.12).
      const saved = (cachedProfile()?.name || '').trim();
      if (saved && saved !== s.name.trim()) set({ name: saved });
      if (ch) bump((n) => n + 1);
    });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pages opened from «Настройки» go back there; everything else goes back to the profile.
  const [parent, setParent] = useState<Page>('main');
  const [cyView, setCyView] = useState<CyView>('main');
  const [sq, setSq] = useState('');
  const [seek, setSeek] = useState<Intent[]>([]);
  useEffect(() => {
    if (!isCloud || !personOn || page !== 'main') return;
    let alive = true;
    myIntents().then((r) => { if (alive && r) setSeek(r.list.filter((i) => !i.until || i.until >= dayKey(new Date()))); });
    return () => { alive = false; };
  }, [personOn, page]);
  const go = (p: Page) => { setParent(page === 'settings' ? 'settings' : 'main'); setPage(p); window.scrollTo(0, 0); };
  const back = () => { setPage(page === 'settings' ? 'main' : parent); setParent('main'); window.scrollTo(0, 0); };
  const bl = parent === 'settings' && page !== 'settings' ? _t("← Настройки") : undefined;
  const pathNowSum = page === 'main' ? buildPath(state, dayKey(new Date())) : null;
  const bestRun = Math.max(0, ...(pathNowSum?.habits ?? []).map((h) => h.run));
  const studyN = pathNowSum?.study?.length ?? 0;

  if (page === 'garden') return <Sub title={_t("Мой сад")} onBack={back} label={bl}><Garden state={state} today={dayKey(new Date())} /><WordCard t="garden" state={state} today={dayKey(new Date())} /></Sub>;
  if (page === 'pro') return <ProPlans onBack={back} />;
  if (page === 'gift') return <Sub title={_t("Садака")} onBack={back} label={bl}><GiftPass /></Sub>;
  if (page === 'prayer') return <Sub title={_t("Намазы")} onBack={back} label={bl}><PrayerSettings s={s} set={set} times={times} /></Sub>;
  if (page === 'habits') return <Sub title={_t("Мои привычки")} onBack={back} label={bl}><HabitsSettings state={state} update={update} onEdit={onEdit} /></Sub>;
  if (page === 'adhan') return <Sub title={_t("Азан")} onBack={back} label={bl}><AdhanSettings s={s} set={set} times={times} onTry={tryAdhan} /></Sub>;
  if (page === 'remind') return <Sub title={_t("Напоминания")} onBack={back} label={bl}><RemindPage s={s} set={set} times={times} /></Sub>;
  if (page === 'words') return <Sub title={_t("Фразы и напоминания")} onBack={back} label={bl}><WordsSettings s={s} set={set} /></Sub>;
  if (page === 'lang') return <Sub title="Язык · Language" onBack={back} label={bl}><LangSettings s={s} set={set} /></Sub>;
  if (page === 'look') return <Sub title={_t("Вид и тон")} onBack={back} label={bl}><LookSettings s={s} set={set} /><h3 className="pf-sub">{_t("Фразы и тон")}</h3><WordsSettings s={s} set={set} /></Sub>;
  if (page === 'refs') return <Sub title={_t("Твои ссылки")} onBack={back} label={bl}><RefLinks onShare={onGo ? () => onGo({ tab: 'services' }) : undefined} /></Sub>;
  if (page === 'days') return <Sub title={_t("Мои часы")} onBack={back} label={bl}><DaysPage onGo={(t) => onGo?.(t)} /></Sub>;
  if (page === 'data') return <Sub title={_t("Данные")} onBack={back} label={bl}><DataSettings state={state} replace={replace} /></Sub>;
  if (page === 'seek') return <Sub title={_t("Что я сейчас ищу")} onBack={back} label={bl}><SeekPage state={state} onNikah={() => go('nikah')} /></Sub>;
  if (page === 'seekers') return <SeekBoard onBack={back} sister={state.settings.me === 'f'} />;
  if (page === 'dm') return <Sub title={_t("Личные сообщения")} onBack={back} label={bl}><DmSettingsPage /></Sub>;
  if (page === 'nikah') return nikahApp ? <NikahApp onExit={back} /> : <Sub title={_t("Никах")} onBack={back} label={bl}><NikahPage /></Sub>;
  if (page === 'admin') return <Sub title={_t("Для владельца")} onBack={back} label={bl}><AdminPage /><HereBeat /></Sub>;
  if (page === 'guide') return <Sub title={_t("Как пользоваться")} onBack={back} label={bl}><GuidePage go={(t) => onGo?.(t)} /></Sub>;
  if (page === 'assistant') return <Sub title={aiName(s)} onBack={back} label={bl}><AssistantSettings s={s} set={set} admin={admin} onOpen={() => onGo?.({ assistant: true })} /></Sub>;
  if (page === 'plans') return <Sub title={_t("Планы")} onBack={back} label={bl}><PlansPage state={state} update={update} today={dayKey(new Date())} start={takePlanStart()} onAsk={() => onGo?.({ assistant: true })} /></Sub>;
  if (page === 'pings') return <Sub title={_t("Мои напоминания")} onBack={back} label={bl}><PingsPage state={state} update={update} onAsk={() => onGo?.({ assistant: true })} onRemind={() => go('remind')} /></Sub>;
  if (page === 'ideas') return <Sub title={_t("Мои идеи")} onBack={back} label={bl}><IdeasPage state={state} update={update} onAsk={() => onGo?.({ assistant: true })} /></Sub>;
  if (page === 'help') return <Sub title={_t("Помощь")} onBack={back} label={bl}><HelpPage /></Sub>;
  if (page === 'me') return <Sub title={_t("Аккаунт и приватность")} onBack={back} label={bl}><MyProfile name={s.name.trim() || cloudMe()?.name || signupName() || authMe()?.name || ''} onName={(n) => set({ name: n })} onSex={(g) => set({ me: g })} />{!onClaude && <><h3 className="pf-sub">{_t("Вход по почте")}</h3><AccountCard /><LoginWays /></>}</Sub>;
  if (page === 'teacher') return <Sub title={_t("Я учительница")} onBack={back} label={bl}><TeacherPage /></Sub>;
  if (page === 'support') return <Sub title={_t("Поддержать Living Muslim")} onBack={back} label={bl}><SupportPage onFounders={foundersOn ? () => go('founders') : undefined} /></Sub>;
  if (page === 'founders') return <Sub title={_t("Круг основателей")} onBack={back} label={bl}><FoundersPage start={founderStart} admin={admin} onTerms={() => { setParent('founders'); setPage('founders-terms'); window.scrollTo(0, 0); }} /></Sub>;
  if (page === 'founders-terms') return <Sub title={_t("Условия Круга основателей")} onBack={() => { if (parent === 'founders') { setPage('founders'); setParent('main'); window.scrollTo(0, 0); } else back(); }} label={parent === 'founders' ? _t("← Круг основателей") : bl}><FounderTerms /></Sub>;
  if (page === 'sisters') return <Sub title={_t("Для сестёр")} onBack={back} label={bl}><SisterPrivacyCard state={state} update={update} onOwn={() => go(isCloud && nicks ? 'me' : 'account')} /><SistersPage state={state} update={update} today={dayKey(new Date())} onPrivacy={() => go(isCloud && nicks ? 'me' : 'account')} onCycle={() => { setParent('sisters'); setCyView('main'); setPage('cycle'); window.scrollTo(0, 0); }} /></Sub>;
  if (page === 'cycle') {
    const cyBack = () => { if (cyView !== 'main') { setCyView(cyView === 'setpin' ? 'privacy' : 'main'); window.scrollTo(0, 0); } else if (parent === 'sisters') { setPage('sisters'); setParent('main'); window.scrollTo(0, 0); } else back(); };
    const cyTitle = { main: _t("Мой цикл"), qada: _t("Посты восполнить"), madhab: _t("Мазхаб"), privacy: _t("Приватность"), setpin: _t("PIN-код") }[cyView];
    const cyLabel = cyView !== 'main' ? _t("← Мой цикл") : parent === 'sisters' ? _t("← Для сестёр") : bl;
    return <Sub title={cyTitle} onBack={cyBack} label={cyLabel}><CyclePage state={state} update={update} today={dayKey(new Date())} view={cyView} setView={(v) => { setCyView(v); window.scrollTo(0, 0); }} /></Sub>;
  }
  if (page === 'account') return <Sub title={_t("Аккаунт")} onBack={back} label={bl}><AccountPage s={s} set={set} /></Sub>;

  const me = authMe();
  const prof = isCloud ? cachedProfile() : null;
  const st = stats(state);
  const today = dayKey(new Date());
  const gd = garden(journey(state, today).lit);
  const used = slotsUsed(state);
  const name = s.name.trim() || me?.name || signupName() || _t("Друг");
  const methodName = METHODS.find((m) => m.id === s.method)?.ru ?? '';
  const theme = themeLabel(themeMode(s)).toLowerCase();
  const myUid = cloudMe()?.uid;
  const editMe = () => go(isCloud && nicks ? 'me' : 'account');
  const pings = (state.pings ?? []).filter((p) => p.at > Date.now()).length + planRings(state).filter((p) => p.at > Date.now()).length;
  const plansToday = dayPlans(state, today).length;

  if (page === 'settings') {
    const groups: [string, { icon: string; title: string; sub: string; go: () => void; keys?: string }[]][] = [
      [_t("Намаз"), [
        { icon: '🕌', title: _t("Время намазов"), sub: `${s.place} · ${methodName}`, go: () => go('prayer'), keys: 'намаз город метод prayer' },
        { icon: '📢', title: _t("Азан"), sub: adhanOf(s).on ? _tj("Включён · {0}", reciterName(adhanOf(s).reciter)) : _t("Выключен · выбери чтеца"), go: () => go('adhan'), keys: 'adhan' },
        ...(isCloud ? [{ icon: '🔔', title: _t("Напоминания"), sub: s.reminders?.on ? (s.reminders.freq === 'day' ? _t("Включены · раз в день") : s.reminders.freq === 'fri' ? _t("Включены · по пятницам") : _t("Включены · {0} из 5 намазов", s.reminders.prayers.length)) : (isStandalone() ? _t("Выключены") : _t("Установить на телефон, напоминания")), go: () => go('remind'), keys: 'пуш уведомления push установить' }] : []),
      ]],
      [_t("Приложение"), [
        { icon: '🌐', title: 'Язык · Language', sub: LANG === 'en' ? 'English' : 'Русский', go: () => go('lang'), keys: 'english' },
        { icon: '🎨', title: _t("Вид и тон"), sub: _t("Тема {0} · фразы {1}", theme, (s.words ?? 'calm') === 'normal' ? _t("обычно") : (s.words ?? 'calm') === 'calm' ? _t("спокойно") : _t("только фразы")), go: () => go('look'), keys: 'тема тёмная шрифт текст фразы брат сестра внешний вид' },
      ]],
      [_t("Аккаунт"), [
        onClaude ? { icon: '👤', title: _t("Имя"), sub: name, go: () => go('account') }
          : { icon: '👤', title: isCloud && nicks ? _t("Аккаунт и приватность") : _t("Аккаунт"), sub: isCloud && nicks ? (prof?.nick ? _t("@{0} · почта, фото, кто может писать", prof.nick) : _t("Ник, почта, фото, кто может писать")) : me ? _t("{0} · имя «{1}»", me.email, name) : _t("Войти по почте, имя"), go: editMe, keys: 'почта ник фото вход email профиль' },
        { icon: '💾', title: _t("Данные"), sub: _t("Где хранятся, копия, перенос"), go: () => go('data'), keys: 'копия удалить облако главный экран' },
      ]],
      [_t("Помощь"), [
        { icon: '📖', title: _t("Как пользоваться"), sub: _t("Гид по всем разделам и частые вопросы"), go: () => go('guide'), keys: 'гид' },
        { icon: '🤝', title: SUPPORT_EMAIL ? _t("Написать нам") : _t("Помощь"), sub: SUPPORT_EMAIL ? _t("Поделиться приложением, конфиденциальность") : _t("Поделиться приложением, конфиденциальность"), go: () => go('help'), keys: 'помощь поддержка' },
      ]],
    ];
    const q = sq.trim().toLowerCase();
    const hit = (r: { title: string; sub: string; keys?: string }) => !q || `${r.title} ${r.sub} ${r.keys ?? ''}`.toLowerCase().includes(q);
    const shown = groups.map(([g, rows]) => [g, rows.filter(hit)] as const).filter(([, rows]) => rows.length);
    return (
      <Sub title={_t("Настройки")} onBack={back} label={bl}>
        <input className="pf-search" type="search" value={sq} onChange={(e) => setSq(e.target.value)} placeholder={_t("🔍 Найти настройку: азан, тема, язык…")} />
        {shown.map(([g, rows]) => (
          <div key={g}>
            <div className="pf-h">{g}</div>
            <div className="menu">{rows.map((r) => <Row key={r.title} icon={r.icon} title={r.title} sub={r.sub} onClick={r.go} />)}</div>
          </div>
        ))}
        {!shown.length && <p className="tiny">{_t("Ничего не нашлось. Попробуй другое слово.")}</p>}
        <LogoLockup />
        <p className="tiny ver">{_t("Версия 0.2")}<br />{_t("«Самые любимые дела у Аллаха — самые постоянные, даже если их мало»")}</p>
      </Sub>
    );
  }

  const tiles: { icon: string; title: string; sub: string; n?: number; go: () => void }[] = [
    { icon: '✨', title: aiName(s), sub: _t("спросить"), go: () => onGo ? onGo({ assistant: true }) : go('assistant') },
    { icon: '🗓', title: _t("Планы"), sub: plansToday ? _t("сегодня {0}", plansToday) : _t("день и неделя"), go: () => go('plans') },
    { icon: '⏰', title: _t("Напоминания"), sub: pings ? _t("впереди {0}", pings) : _t("мои и намазы"), n: pings || undefined, go: () => go('pings') },
    { icon: '💡', title: _t("Идеи"), sub: state.ideas?.length ? String(state.ideas.length) : _t("записать"), go: () => go('ideas') },
    { icon: '🌱', title: _t("Привычки"), sub: _t("активных: {0}", used), go: () => go('habits') },
    { icon: '🌳', title: _t("Мой сад"), sub: _tj("{0} {1}", gd.leaves, plural(gd.leaves, _t("лист"), _t("листа"), _t("листьев"))), go: () => go('garden') },
  ];
  const people = isCloud && (nikahOn || personOn || dmOn);

  return (
    <div className="page">
      <div className="me-card pf-card">
        <div className="me-top">
          <button type="button" className="pf-who" onClick={editMe} aria-label={_t("Изменить профиль")}>
            {isCloud && nicks && prof?.avatar ? <Ava pick={prof.avatar} color={prof.color} photo={prof.photo} name={name} size={56} />
              : <span className="me-av" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
            <span className="me-txt">
              <b>{name}</b>
              <small>{[prof?.nick ? `@${prof.nick}` : (!isCloud || !nicks) && !me && '', _tj("с нами {0}  {1}", st.days, plural(st.days, _t("день"), _t("дня"), _t("дней")))].filter(Boolean).join(' · ')}</small>
              {prof?.bio && <small>{prof.bio}</small>}
            </span>
          </button>
          <button type="button" className="pf-gear" onClick={() => go('settings')} aria-label={_t("Настройки")}><Ic e="⚙" /></button>
        </div>
        {myUid && <FirstBadge uid={myUid} />}
        <RegLine she={s.me === 'f'} />
        {isCloud && nicks && prof?.nick && prof.findable === false && <HiddenNick nick={prof.nick} onOn={() => bump((x) => x + 1)} />}
        {isCloud && personOn && (
          <div className="pf-chips">
            {seek.map((i) => <button key={i.kind} type="button" className="pf-chip" onClick={() => go('seek')}>{INTENTS[i.kind].ic} {i.kind === 'nikah' ? _t("Ищу никах") : modeOf(i).tag}</button>)}
            <button type="button" className="pf-chip add" onClick={() => go('seek')}><IcT t={seek.length ? _t("✎ Что я ищу") : _t("+ Что я сейчас ищу")} /></button>
          </div>
        )}
        <div className="pf-path">
          <div><b>{Math.round((st.onTime / 35) * 100)}%</b><small>{_t("намазов вовремя за неделю")}</small></div>
          <div><b>{bestRun}</b><small>{_t("лучшая серия привычки")}</small></div>
          <div><b>{studyN}</b><small>{_t("изучаю сейчас")}</small></div>
        </div>
        <div className="pf-btns">
          <button type="button" onClick={editMe}><IcT t={_t("✎ Изменить")} /></button>
          {isCloud && personOn && myUid && <button type="button" onClick={() => openPerson(myUid)}><IcT t={pathOn ? _t("👁 Как видят другие") : _t("👁 Мой профиль")} /></button>}
        </div>
      </div>

      <DaysRow onOpen={() => go('days')} />

      {isCloud && !onClaude && (() => { const sh = shield(); return (
        <button type="button" className="ds-card" onClick={() => go('data')}>
          <ShieldIc c="currentColor" s={26} />
          <span><b>{_t("Данные под твоим контролем")}</b><small>{sh.n === 3 ? _t("Хранятся на телефоне. Все 3 шага защиты") : !fileFresh() && fileAt() ? _t("Пора сохранить копию файлом. Одно касание") : _t("Хранятся на этом телефоне. {0} из 3 шагов защиты", sh.n)}</small></span>
          <i aria-hidden="true">›</i>
        </button>
      ); })()}

      {isCloud && !onClaude && (
        <button type="button" className="pro-entry rf-entry" onClick={() => go('refs')}>
          <span className="pro-badge rf-pbadge" aria-hidden="true">🤍{refDot() && <i className="rf-dot" />}</span>
          <span><b>{_t("Твои ссылки")}</b><small>{_t("Пригласить друга и увидеть, сколько людей пришло")}</small></span>
          <i aria-hidden="true">›</i>
        </button>
      )}

      {(admin || inTeamCached()) && (
        <a className="pro-entry adm-entry hq-entry" href="/hq">
          <span className="pro-badge adm-badge">☪</span>
          <span><b>{_t("Штаб")}</b><small>{admin ? _t("Помощники, люди команды, журнал. Видно только тебе") : _t("Твои разделы в команде Living Muslim")}</small></span>
          <i aria-hidden="true">›</i>
        </a>
      )}

      {foundersOn && (
        <button type="button" className="pro-entry fd-entry" onClick={() => go('founders')}>
          <span className="pro-badge fd-pbadge">{cachedFounder()?.tier ? <FounderBadge tier={cachedFounder()!.tier!} size={24} /> : '◆'}</span>
          <span>{cachedFounder()?.tier ? <><b>{_tj("Мой вклад · {0}", tierName(cachedFounder()!.tier!))}</b><small>{_t("Сертификат, подарочные «Всё включено», стена основателей")}</small></> : <><b>{_t("Круг основателей · от €100")}</b><small>{_t("«Всё включено», имя на стене, сертификат. Войти в круг тех, кто сделал приложение")}</small></>}</span>
          <i aria-hidden="true">›</i>
        </button>
      )}

      {(sadaqaOn || isCloud) && (
        <button type="button" className="pro-entry sq-entry" onClick={() => go('support')}>
          <span className="pro-badge sq-pbadge" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z" fill="currentColor" /></svg></span>
          <span><b>{_t("Поддержать Living Muslim")}</b><small>{_t("От €5, один раз или каждый месяц. Значок «Сторонник»")}</small></span>
          <i aria-hidden="true">›</i>
        </button>
      )}

      {/* 06.12.2026: while tariffs are off, only the owner with ?store=pay (to check crypto payment) and people who paid see this row («Мой тариф»). */}
      {(LIMITS_ON || (plan.owner && payMode()) || (plan.founder && !cachedFounder()?.tier)) && (
      <button type="button" className="pro-entry" onClick={() => go('pro')}>
        <span className="pro-badge">PRO</span>
        <span><b>Living Muslim Pro</b><small>{plan.owner ? _t("Ты владелец: всё открыто. Здесь можно проверить оплату криптой") : plan.founder && !cachedFounder()?.tier ? (plan.founderUntil ? _t("Мой тариф: Pro до {0}", plan.founderUntil.toLocaleDateString(LOC, { day: 'numeric', month: 'long' })) : _t("Мой тариф: Pro навсегда")) : plan.gift ? _t("Pro в подарок на первый год") : plan.early ? _t("Ты в списке первых: Pro открыт") : plan.trial ? _t("Pro открыт ещё {0} {1}. Потом по 3", plan.daysLeft, plural(plan.daysLeft, _t("день"), _t("дня"), _t("дней"))) : _t("Сейчас бесплатный: по 3. Первый год Pro −37%")}</small></span>
        <i aria-hidden="true">›</i>
      </button>
      )}

      <div className="pf-h">{_t("Каждый день")}</div>
      <div className="pf-tiles">
        {tiles.map((t) => (
          <button key={t.title} type="button" className="pf-tile" onClick={t.go}>
            {t.n ? <em className="pf-dot">{t.n}</em> : null}
            <span className="mi" aria-hidden="true"><Ic e={t.icon} /></span>
            <b>{t.title}</b><small>{t.sub}</small>
          </button>
        ))}
      </div>

      {isSister(state) && (
        <>
          <div className="pf-h">{_t("Для сестёр")}</div>
          <div className="menu">
            <Row icon="🌙" title={_t("Для сестёр")} sub={sisNow(state) && !state.sis?.lock ? _tj("Дни без намаза: день {0}", sisDayN(state, today)) : _t("Мой цикл, приватность, режим «Мама»")} onClick={() => go('sisters')} />
            {teachOn && <Row icon="🎓" title={_t("Я учительница")} sub={_t("Значок «проверенная учительница» на твоих кругах")} onClick={() => go('teacher')} />}
          </div>
        </>
      )}

      {people && (
        <>
          <div className="pf-h">{_t("Люди")}</div>
          <div className="menu">
            {nikahOn && <Row icon="💍" title={_t("Никах")} n={nkTodo.props + nkTodo.wali.length} sub={nkTodo.props || nkTodo.wali.length ? _t("Новое: {0}", [nkTodo.props && `${nkTodo.props} ${plural(nkTodo.props, _t("предложение"), _t("предложения"), _t("предложений"))}`, nkTodo.wali.length && _t("просьба быть вали")].filter(Boolean).join(', ')) : nk?.mine ? _t("Моя анкета, предложения, шаги") : _t("Ищу пару через свои круги, с вали")} onClick={() => go('nikah')} />}
            {dmOn && <Row icon="💬" title={_t("Личные сообщения")} sub={_t("Кто может мне писать, заблокированные")} onClick={() => go('dm')} />}
            {personOn && <Row icon="🧭" title={_t("Кто что ищет")} sub={_t("Чем можно помочь людям из твоих кругов")} onClick={() => go('seekers')} />}
          </div>
        </>
      )}

      <BadgeShelf state={state} update={update} onOpen={onGo ? () => onGo({ practice: 'videos' }) : undefined} />

      {payMode() && <button type="button" className="pf-gift" onClick={() => go('gift')}>
        <b>€10</b><span>{_t("Подари пропуск на умру тому, кто не может оплатить")}</span><i aria-hidden="true">›</i>
      </button>}
    </div>
  );
}

const COUNTED = new Set<string>(['plans', 'pings', 'ideas', 'nikah', 'sisters', 'adhan', 'seek', 'founders', 'support', 'teacher', 'garden', 'guide', 'words', 'remind', 'pro', 'me', 'look']);

export type Page = 'days' | 'cycle' | 'support' | 'founders' | 'founders-terms' | 'teacher' | 'sisters' | 'settings' | 'dm' | 'seek' | 'seekers' | 'assistant' | 'ideas' | 'pings' | 'plans' | 'adhan' | 'lang' | 'nikah' | 'admin' | 'guide' | 'main' | 'gift' | 'words' | 'me' | 'garden' | 'remind' | 'pro' | 'account' | 'prayer' | 'habits' | 'look' | 'data' | 'help' | 'refs';
const onClaude = typeof location !== 'undefined' && /claude|anthropic/.test(location.hostname);
const SUPPORT_EMAIL = 'hello@living-muslim.app';
const ANCHORS: Anchor[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

function stats(state: AppState) {
  const today = dayKey(new Date());
  let onTime = 0;
  for (let i = 0; i < 7; i++) {
    const d = state.prayers[addDays(today, -i)] ?? {};
    for (const a of ANCHORS) if (d[a] === 'ontime') onTime++;
  }
  const keys = [...Object.keys(state.log), ...Object.keys(state.prayers), ...state.habits.map((h) => h.createdAt)].filter(Boolean).sort();
  const days = keys.length ? Math.max(1, daysBetween(keys[0], today) + 1) : 1;
  return { onTime, formed: state.habits.filter((h) => h.formed).length, chapters: state.summaryRead?.length ?? 0, days };
}

function takeFounderStartOnce(): FounderStart | null {
  try { const x = sessionStorage.getItem('lm.founderStart'); sessionStorage.removeItem('lm.founderStart'); return x ? JSON.parse(x) : null; } catch { return null; }
}

function Row({ icon, title, sub, n, onClick }: { icon: string; title: string; sub: string; n?: number; onClick: () => void }) {
  return (
    <button type="button" className="menu-row" onClick={onClick}>
      <span className="mi" aria-hidden="true"><Ic e={icon} /></span>
      <span className="mt"><b>{title}</b><small>{sub}</small></span>
      {n ? <em className="pf-n">{n}</em> : <i aria-hidden="true">›</i>}
    </button>
  );
}

function Sub({ title, onBack, label, children }: { title: string; onBack: () => void; label?: string; children: React.ReactNode }) {
  return (
    <div className="page">
      <button type="button" className="link-btn pro-back" onClick={onBack}><IcT t={label ?? _t("← Профиль")} /></button>
      <h1 className="page-h">{title}</h1>
      {children}
    </div>
  );
}

type SetFn = (patch: Partial<AppState['settings']>) => void;

function AccountPage({ s, set }: { s: AppState['settings']; set: SetFn }) {
  return (
    <>
      <label className="field">
        <span>{_t("Как к тебе обращаться")}</span>
        <input value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder={_t("Имя")} maxLength={40} />
      </label>
      <AccountCard />
      <LoginWays />
      {!onClaude && <p className="tiny">{_t("Вход не обязателен: привычки и заметки и так хранятся на этом телефоне. Войди, если хочешь копию в облаке.")}</p>}
    </>
  );
}

function PrayerSettings({ s, set, times }: { s: AppState['settings']; set: SetFn; times: DayTimes }) {
  const [geo, setGeo] = useState('');
  const locate = () => {
    if (!navigator.geolocation) return setGeo(_t("Геолокация недоступна, выбери город из списка."));
    setGeo(_t("Определяю…"));
    navigator.geolocation.getCurrentPosition(
      async (p) => { const { latitude: lat, longitude: lng } = p.coords; set({ lat, lng, place: await cityName(lat, lng), placeBy: 'phone' }); setGeo(_t("Готово")); },
      () => setGeo(_t("Не получилось, выбери город из списка.")),
      { timeout: 10000 },
    );
  };
  const off = s.offsets ?? {};
  const bump = (a: Anchor, d: number) => {
    const v = Math.max(-30, Math.min(30, (off[a] ?? 0) + d));
    set({ offsets: { ...off, [a]: v } });
  };
  const anyOff = ANCHORS.some((a) => off[a]);
  return (
    <>
      <div className="adj">
        {DAY_TIMES.map((a) => {
          if (a === 'sunrise') return (
            <div key={a} className="adj-row sunrise">
              <span className="ar">{'شروق'}</span>
              <span className="an"><b>{_t("Восход (шурук)")}</b><small>{_t("до него читают Фаджр")}</small></span>
              <b className="at">{hhmm(times.sunrise)}</b>
            </div>
          );
          const v = off[a] ?? 0;
          return (
            <div key={a} className="adj-row">
              <span className="ar">{ANCHOR_LABEL[a].ar}</span>
              <span className="an"><b>{ANCHOR_LABEL[a].ru}</b><small>{v ? _t("{0}{1} мин", v > 0 ? '+' : '−', Math.abs(v)) : _t("по расчёту")}</small></span>
              <button type="button" aria-label={_t("{0} на минуту раньше", ANCHOR_LABEL[a].ru)} onClick={() => bump(a, -1)}>−</button>
              <b className="at">{hhmm(times[a])}</b>
              <button type="button" aria-label={_t("{0} на минуту позже", ANCHOR_LABEL[a].ru)} onClick={() => bump(a, 1)}>+</button>
            </div>
          );
        })}
      </div>
      <p className="tiny">{_t("Сверь время с мечетью рядом и поправь кнопками − и + по минуте.")}{anyOff && <> <button type="button" className="link-btn" onClick={() => set({ offsets: {} })}>{_t("Сбросить поправки")}</button></>}</p>

      <CityPicker key={s.place} value={{ name: s.place, lat: s.lat, lng: s.lng }} onPick={(p) => set({ place: p.name, lat: p.lat, lng: p.lng, placeBy: 'me' })} />
      <button type="button" className="ghost-btn" onClick={locate}>{_t("Определить по геолокации")}</button>
      {geo && <p className="tiny">{geo}</p>}
      <div className="nk-grp">
        <label className="nk-r"><span>{_t("Определять место автоматически")}<small>{_t("При открытии приложения, если геолокация уже разрешена. Переехал больше чем на 10 км: город и время намаза обновятся сами. Больше 80 км: предложим «Сафар».")}</small></span>
          <span className="switch"><input type="checkbox" checked={s.autoPlace !== false} onChange={(e) => { set({ autoPlace: e.target.checked }); if (e.target.checked) { if (navigator.geolocation) navigator.geolocation.getCurrentPosition(() => window.dispatchEvent(new Event(CHECK_EVENT)), () => setGeo(_t("Разреши геолокацию в браузере, чтобы место определялось само.")), { timeout: 10000 }); } }} /><span /></span></label>
      </div>
      <label className="field">
        <span>{_t("Метод расчёта")}</span>
        <select value={s.method} onChange={(e) => set({ method: e.target.value as MethodId })}>
          {METHODS.map((m) => <option key={m.id} value={m.id}>{m.ru}</option>)}
        </select>
      </label>
      <label className="field">
        <span>{_t("Аср по мазхабу")}</span>
        <select value={s.madhab} onChange={(e) => set({ madhab: e.target.value as 'shafi' | 'hanafi' })}>
          <option value="shafi">{_t("Шафии, Малики, Ханбали")}</option>
          <option value="hanafi">{_t("Ханафи (Аср позже)")}</option>
        </select>
      </label>
    </>
  );
}

function HabitsSettings({ state, update, onEdit }: { state: AppState; update: Props['update']; onEdit: Props['onEdit'] }) {
  const byStatus = (st: Habit['status']) => state.habits.filter((h) => h.status === st);
  const setStatus = (id: string, status: Habit['status']) =>
    update((x) => ({ ...x, habits: x.habits.map((h) => (h.id === id ? { ...h, status } : h)) }));
  const remove = (id: string) => update((x) => ({ ...x, habits: x.habits.filter((h) => h.id !== id) }));
  const used = slotsUsed(state);
  return (
    <>
      <p className="page-sub">{SOFT ? _tj("Активных: {0}. Нажми на привычку, чтобы изменить её.", used) : _tj("{0} из {1} мест занято. Нажми на привычку, чтобы изменить её.", used, activeLimit())}</p>
      <Advice k="habits" n={used} adding={0} />
      <HabitGroup title={_t("Активные")} list={byStatus('active')} onEdit={onEdit} action={(h) => [_t("В архив"), () => setStatus(h.id, 'archived')]} />
      <HabitGroup title={_t("Очередь «Скоро»")} list={byStatus('queued')} onEdit={onEdit} action={(h) => [_t("Убрать"), () => setStatus(h.id, 'archived')]} />
      <HabitGroup
        title={_t("Архив")}
        list={byStatus('archived')}
        onEdit={onEdit}
        action={(h) => (used < activeLimit() ? [_t("Вернуть"), () => setStatus(h.id, 'active')] : [_t("Удалить"), () => remove(h.id)])}
      />
      {!state.habits.length && <p className="tiny">{_t("Привычек пока нет. Добавь первую на экране «Сегодня».")}</p>}
    </>
  );
}

function WordsSettings({ s, set }: { s: AppState['settings']; set: SetFn }) {
  const mode = s.words ?? 'calm';
  const sex = s.me ?? '';
  return (
    <>
      <p className="page-sub">{_t("Исламские фразы на твои дела, аяты и хадисы с источником, ответы братьям и сёстрам в Круге.")}</p>
      <h2 className="sub-h">{_t("Я")}</h2>
      <div className="seg3" role="radiogroup" aria-label={_t("Я")}>
        {([['m', _t("Брат")], ['f', _t("Сестра")]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={sex === v} onClick={() => set({ me: v })}>{l}</button>
        ))}
      </div>
      <p className="tiny">{_tj("От этого зависят формы: «{0}», «БаракАллаху {1}».", sex === 'f' ? _t("выполнила") : _t("выполнил"), sex === 'f' ? _t("фики") : _t("фик"))}</p>
      <h2 className="sub-h">{_t("Как часто")}</h2>
      <div className="seg3" role="radiogroup" aria-label={_t("Как часто")}>
        {([['normal', _t("Обычно")], ['calm', _t("Спокойно")], ['phrases', _t("Только фразы")]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => set({ words: v })}>{l}</button>
        ))}
      </div>
      <p className="tiny">{_tj("{0} Коран, Садака и другие разделы встречают одним напоминанием в день. Внизу экранов Сегодня и Цели есть напоминание дня, его можно скрыть. Один и тот же текст не повторяется чаще раза в неделю.", mode === 'normal' ? _t("Короткая фраза на каждое дело, до 3 аятов или хадисов в день.") : mode === 'calm' ? _t("Короткая фраза на дело, аят или хадис изредка, не больше 2 в день.") : _t("Только короткие фразы: Альхамдулиллях, МашаАллах. Без аятов и хадисов."))}</p>
      <h2 className="sub-h">{_t("Дуа по погоде")}</h2>
      <div className="nk-grp">
        <label className="nk-r"><span>{_t("Дождь на «Сегодня» и напоминание о дуа")}<small>{_t("Погода по месту для намаза, раз в 15 минут")}</small></span>
          <span className="switch"><input type="checkbox" checked={s.rainDua !== false} onChange={(e) => set({ rainDua: e.target.checked })} /><span /></span></label>
      </div>
      <div className="wc" style={{ margin: '14px 0' }}>
        <div className="wc-top"><em>{_t("Хадис")}</em></div>
        <p>{_t("Самые любимые дела у Аллаха — самые постоянные, даже если их мало.")}</p>
        <small className="wd-src">{_t("аль-Бухари, 6464; Муслим, 783")}</small>
      </div>
    </>
  );
}

/** Switching the language reloads the app: every screen reads it once at start. */
function LangSettings({ s, set }: { s: AppState['settings']; set: SetFn }) {
  const pick = (lang: 'ru' | 'en') => {
    if (lang === LANG) return;
    set({ lang });
    setTimeout(() => location.reload(), 200);
  };
  return (
    <>
      <div className="seg3" role="radiogroup" aria-label="Язык · Language" style={{ gridTemplateColumns: '1fr 1fr' }}>
        {([['ru', 'Русский'], ['en', 'English']] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={LANG === v} onClick={() => pick(v)}>{l}</button>
        ))}
      </div>
      <p className="tiny">{_t("Весь интерфейс, напоминания Рамадана и даты переключатся на выбранный язык. Твои привычки и заметки останутся как есть.")}</p>
      {s.lang == null && <p className="tiny">{_t("Сейчас язык выбран по языку телефона.")}</p>}
    </>
  );
}

function LookSettings({ s, set }: { s: AppState['settings']; set: SetFn }) {
  const theme = themeMode(s);
  const size = s.textScale ?? 1;
  return (
    <>
      <h2 className="sub-h">{_t("Тема")}</h2>
      <div className="seg3 seg4" role="radiogroup" aria-label={_t("Тема")}>
        {([['prayer', _t("После Магриба")], ['light', _t("Светлая")], ['dark', _t("Тёмная")], ['auto', _t("Как в телефоне")]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={theme === v} onClick={() => set({ theme: v })}>{l}</button>
        ))}
      </div>
      <p className="tiny">{_t("«После Магриба»: тёмная с Магриба до Фаджра, днём светлая. Переключить можно и на «Сегодня», значок вверху справа.")}</p>
      <h2 className="sub-h">{_t("Размер текста")}</h2>
      <div className="seg3" role="radiogroup" aria-label={_t("Размер текста")}>
        {([[1, _t("Обычный")], [1.1, _t("Крупнее")], [1.2, _t("Крупный")]] as const).map(([v, l]) => (
          <button key={v} type="button" role="radio" aria-checked={size === v} onClick={() => set({ textScale: v })} style={{ fontSize: `${14 * v}px` }}>{l}</button>
        ))}
      </div>
      <p className="tiny">{_t("Настройки сохраняются на этом устройстве.")}</p>
    </>
  );
}

function RemindPage({ s, set, times }: { s: AppState['settings']; set: SetFn; times: DayTimes }) {
  const [, tick] = useState(0);
  useEffect(() => onInstallChange(() => tick((n) => n + 1)), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const r = { ...DEFAULT_PREFS, ...s.reminders };
  const setR = (patch: Partial<typeof r>) => set({ reminders: { ...r, ...patch } });
  const standalone = isStandalone();
  const ios = isIOS();
  // «On» in the settings does not mean that this phone still gets them: the subscription can be gone.
  const [lost, setLost] = useState(false);
  const isOn = Boolean(s.reminders?.on);
  useEffect(() => {
    if (!isOn) { setLost(false); return; }
    let live = true;
    // After the quiet repair of App.tsx (syncPush, 1.5 s).
    const t = setTimeout(() => { pushState().then((x) => { if (live) setLost(x !== 'on'); }).catch(() => {}); }, 2500);
    return () => { live = false; clearTimeout(t); };
  }, [isOn]);

  const turnOn = async () => {
    setBusy(true); setMsg('');
    try {
      const next = { on: true, since: new Date().toISOString() };
      const e = await enablePush(s, { ...r, ...next });
      if (!e) { setLost(false); setR(next); setMsg(freq === 'all' ? _t("Готово. Первое напоминание придёт к ближайшему намазу.") : _t("Готово.")); }
      else if (e === 'ios-install') setMsg(_t("На iPhone напоминания работают только после установки на экран «Домой». Сначала установи приложение, как написано ниже."));
      else if (e === 'denied') setMsg(_t("Уведомления запрещены. Разреши их для этого сайта в настройках браузера или телефона и попробуй снова."));
      else setMsg(_t("Этот браузер не умеет присылать напоминания. Попробуй Chrome на Android или установи приложение на iPhone."));
    } catch { setMsg(_t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")); }
    setBusy(false);
  };
  const turnOff = async () => { setBusy(true); await disablePush(); setR({ on: false }); setMsg(_t("Напоминания выключены.")); setBusy(false); };
  const togglePrayer = (a: Anchor) => setR({ prayers: r.prayers.includes(a) ? r.prayers.filter((x) => x !== a) : ANCHORS.filter((x) => x === a || r.prayers.includes(x)) });
  const freq = r.freq ?? 'all';
  const every = freq === 'all';
  const she = s.me === 'f';
  const who = aiName(s);
  const works = r.on && !lost;
  const phone = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const tg = useTgOn();
  const [tgWait, setTgWait] = useState(false);
  useEffect(() => { void tgCheck(); }, []); // «Остановить» or «Включить снова» in the bot
  const tgStop = async () => { setBusy(true); setMsg(await tgOff() ? _t("Telegram отключён.") : _t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.")); setBusy(false); };
  const mail = useMailOn();
  const mailTo = authMe()?.email ?? '';
  const setMail = async (v: boolean) => {
    setBusy(true); setMsg('');
    const r = v ? await mailAsk(s, dayKey(new Date()), 'page') : (await mailRemind(false, s, dayKey(new Date()), 'page')) ? 'ok' : 'fail';
    if (r === 'ok' && v && s.reminders?.friday === false) setR({ friday: true }); // the letter is the Friday one
    setMsg(r === 'fail' ? _t("Не получилось связаться с сервером. Проверь интернет и попробуй ещё раз.") : r === 'no' ? '' : v ? _t("Готово. Письмо придёт в пятницу утром.") : _t("Писем с напоминаниями больше не будет."));
    setBusy(false);
  };
  const row = (title: string, sub: string, on: boolean, change: (v: boolean) => void, off = false) => (
    <label className={`rmd-row${off ? ' off' : ''}`}>
      <span><b>{title}</b>{sub && <small>{sub}</small>}</span>
      <span className="switch"><input type="checkbox" role="switch" checked={on} disabled={off} onChange={(e) => change(e.target.checked)} /><span /></span>
    </label>
  );
  const notNow = freq === 'fri' ? _t("сейчас выбрано «По пятницам»") : _t("сейчас выбрано «Раз в день»");

  return (
    <>
      <div className="pf-h">{_t("Куда")}</div>
      <div className="rmd-box">
        <label className="rmd-row">
          <span><b>{phone ? _t("На этот телефон") : _t("На этот компьютер")}</b><small>{busy ? _t("минуту…") : works ? _t("включено") : r.on ? (phone ? _t("телефон отключил их, включи ещё раз") : _t("здесь выключено")) : _t("выключено")}</small></span>
          <span className="switch"><input type="checkbox" role="switch" checked={works} disabled={busy} onChange={(e) => { if (e.target.checked) void turnOn(); else void turnOff(); }} /><span /></span>
        </label>
        {tgOffered() && (tg ? (
          <label className="rmd-row">
            <span><b>Telegram</b><small>{works ? _t("подключён, {0} пишет туда, время намаза приходит на телефон", who) : _t("подключён")}</small></span>
            <span className="switch"><input type="checkbox" role="switch" checked disabled={busy} onChange={() => void tgStop()} /><span /></span>
          </label>
        ) : tgWait ? <TgWait s={s} onDone={() => { track('push', 'tg_yes'); setTgWait(false); setMsg(_t("Готово. Telegram подключён.")); }} onBack={() => setTgWait(false)} /> : (
          <TgOpen s={s} className="rmd-row" onOpen={() => { track('push', 'tg_open'); setTgWait(true); }}>
            <span><b>Telegram</b><small>{_t("номер телефона не нужен")}</small></span><span className="rmd-go">{_t("Подключить")}</span>
          </TgOpen>
        ))}
        {mailOffered() && (
          <label className="rmd-row">
            <span><b>{_t("Почта")}</b><small>{works || tg || freq === 'fri' || r.back === false ? _t("письмо по пятницам") : _t("по пятницам и если давно нет")}{mail && mailTo ? <><br />{mailTo}</> : null}</small></span>
            <span className="switch"><input type="checkbox" role="switch" checked={mail} disabled={busy} onChange={(e) => void setMail(e.target.checked)} /><span /></span>
          </label>
        )}
        {msg && <p className="rmd-msg" role="status">{msg}</p>}
        {!pushSupported() && !msg && <p className="rmd-msg">{ios && !standalone ? _t("На iPhone сначала установи приложение на экран «Домой».") : _t("В этом браузере напоминания могут не работать.")}</p>}
      </div>
      {!standalone && (
        <div className="inst">
          {canPrompt() ? (
            <>
              <p><b>{_t("Установи Living Muslim на телефон.")}</b>{_t(" Иконка на экране, открывается без браузера и работает без интернета.")}</p>
              <button type="button" className="pri-btn big-btn" onClick={() => promptInstall()}>{_t("Установить")}</button>
            </>
          ) : ios ? (
            <>
              <p><b>{_t("Установи на iPhone в два касания.")}</b>{_t(" Без этого iPhone не присылает напоминания.")}</p>
              <ol><li>{_t("Открой сайт в Safari и нажми ")}<b>{_t("Поделиться")}</b>{_t(" (квадрат со стрелкой внизу экрана).")}</li><li>{_t("Выбери ")}<b>{_t("«На экран „Домой“»")}</b>{_t(" и нажми «Добавить».")}</li><li>{_t("Открой Living Muslim с иконки и вернись сюда.")}</li></ol>
            </>
          ) : (
            <p><b>{_t("Установи на телефон.")}</b>{_t(" В Chrome открой меню ")}<b>⋮</b>{_t(" и выбери ")}<b>{_t("«Установить приложение»")}</b>{_t(" или «Добавить на главный экран».")}</p>
          )}
        </div>
      )}

      <div className="pf-h">{_t("Как часто")}</div>
      <div className="rmd-box"><FreqPick v={freq} onPick={(f) => setR({ freq: f })} /></div>

      <div className="pf-h">{_t("О чём")}</div>
      <div className="rmd-box">
        {row(_t("Время намаза"), every ? '' : notNow, every && r.prayers.length > 0, (v) => setR({ prayers: v ? [...ANCHORS] : [] }), !every)}
        {row(_t("Мои привычки"), every ? _t("после намаза, если дело ещё не отмечено") : notNow, every && r.habits !== false, (v) => setR({ habits: v }), !every)}
        {row(_t("{0} пишет раз в день", who), freq === 'fri' ? notNow : _t("привычки, Коран, цели, книги, уроки, круг"), freq !== 'fri' && r.tips !== false, (v) => setR({ tips: v }), freq === 'fri')}
        {row(_t("Если меня давно нет"), freq === 'fri' ? notNow : _t("на 2-й и 7-й день, потом тишина"), freq !== 'fri' && r.back !== false, (v) => setR({ back: v }), freq === 'fri')}
        {row(_t("Польза в пятницу"), _t("утром, вместо обычного сообщения"), r.friday !== false, (v) => setR({ friday: v, ...(!v && (r.sadaqa ?? 'fri') === 'fri' ? { sadaqa: 'off' as const } : {}) }))}
        {row(_t("Новый курс"), freq === 'fri' ? notNow : '', freq !== 'fri' && r.courses !== false, (v) => setR({ courses: v }), freq === 'fri')}
        {row(_t("Сообщения в кругу"), _t("во время намаза ждут"), r.chat !== false, (v) => setR({ chat: v }))}
      </div>

      <details className="rmd-more">
        <summary>{_t("Точная настройка")}</summary>
        {every && (
          <>
            <h2 className="sub-h">{_t("Напоминания о намазах")}</h2>
            <div className="chips5">
              {ANCHORS.map((a) => (
                <button key={a} type="button" aria-pressed={r.prayers.includes(a)} onClick={() => togglePrayer(a)}>
                  <span className="ar">{ANCHOR_LABEL[a].ar}</span>{ANCHOR_LABEL[a].ru}<small>{hhmm(times[a])}</small>
                </button>
              ))}
            </div>
            <label className="field">
              <span>{_t("Когда напоминать")}</span>
              <select value={r.before} onChange={(e) => setR({ before: Number(e.target.value) })}>
                <option value={0}>{_t("В момент намаза")}</option>
                <option value={5}>{_t("За 5 минут")}</option>
                <option value={10}>{_t("За 10 минут")}</option>
                <option value={15}>{_t("За 15 минут")}</option>
                <option value={30}>{_t("За 30 минут")}</option>
              </select>
            </label>
          </>
        )}
        <label className="field">
          <span>{_t("Вечерняя мухасаба")}</span>
          <select value={r.muhasaba} onChange={(e) => setR({ muhasaba: e.target.value })}>
            <option value="">{_t("Не напоминать")}</option>
            {['20:00', '20:30', '21:00', '21:30', '22:00', '22:30', '23:00'].map((t) => <option key={t} value={t}>{_tj("В {0}", t)}</option>)}
          </select>
        </label>
        {every && (
          <>
            <h2 className="sub-h">{_t("Рамадан")}</h2>
            <p className="tiny">{_t("Приходят только в Рамадан, на языке приложения (Профиль → Язык).")}</p>
            <RamadanPushFields l={s.lang ?? 'ru'} prefs={r} onChange={(x) => setR({ ramadan: x })} />
          </>
        )}
      </details>
      <p className="tiny">{she ? _t("Напоминания, которые ты поставила сама (в Планах или через помощника), приходят всегда.") : _t("Напоминания, которые ты поставил сам (в Планах или через помощника), приходят всегда.")}</p>
      <p className="tiny">{_t("Сервер знает только твой город, время намазов, сколько дел ждёт после каждого намаза, какие разделы начаты и в какой день приложение открывали. Названия привычек, целей и заметки остаются на телефоне.")}</p>
      {tgOffered() && <p className="tiny">{_t("Если подключён Telegram, туда уходит только сам текст напоминания. Имя и номер из Telegram мы не храним. Остановить можно и там: напиши «стоп».")}</p>}
      {mailOffered() && <p className="tiny">{_t("Для писем сервер хранит почту, имя, язык, часовой пояс и день, когда приложение открывали. Отписаться можно в каждом письме.")}</p>}
    </>
  );
}

function DataSettings({ state, replace }: { state: AppState; replace: Props['replace'] }) {
  const [msg, setMsg] = useState('');
  const [wipe, setWipe] = useState('');
  const [steps, setSteps] = useState(false);
  const [, tick] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { const f = () => tick((n) => n + 1); window.addEventListener('lm-cloud', f); const off = onInstallChange(f); return () => { window.removeEventListener('lm-cloud', f); off(); }; }, []);
  const st = statsOf(state);
  const sh = shield();
  const me = authMe();

  const download = () => {
    const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `living-muslim-${dayKey(new Date())}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    fileSaved(); tick((n) => n + 1);
    setMsg(_t("Файл сохранён. Храни его в надёжном месте, например в облаке телефона."));
  };
  const load = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as AppState;
      if (d.version !== 1 || !Array.isArray(d.habits)) throw new Error();
      if (!confirm(_t("Заменить все данные на этом устройстве данными из файла?"))) return;
      replace({ ...initialState(), ...d });
      setMsg(_t("Данные загружены из файла."));
    } catch { setMsg(_t("Это не файл резервной копии Living Muslim.")); }
  };
  const install = async () => { if (canPrompt()) { await promptInstall(); tick((n) => n + 1); } else setSteps(true); };
  const ago = (t: number) => { const d = Math.floor((Date.now() - t) / 864e5); return d <= 0 ? _t("сегодня") : _tj("{0} {1} назад", d, plural(d, _t("день"), _t("дня"), _t("дней"))); };
  const mins = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? _t("только что") : m < 60 ? _t("{0} мин назад", m) : _t("{0} ч назад", Math.round(m / 60)); };

  return (
    <>
      <div className="ds-hero">
        <b>{_t("Твои данные — только у тебя")}</b>
        <span>{_t("Привычки, намазы и заметки лежат на твоём телефоне, а не на чужом сервере. Без рекламы и без продажи данных. Решаешь ты.")}</span>
      </div>
      <div className="pf-h">{_t("Защита прогресса")}</div>
      <div className="ds-steps">
        <div className="ds-st"><span className="ds-d ok">✓</span><span className="ds-t"><b>{_t("Хранится на этом телефоне")}</b><small>{_tj("{0} {1} пути · {2} {3} · {4} {5}", st.days, plural(st.days, _t("день"), _t("дня"), _t("дней")), st.habits, plural(st.habits, _t("привычка"), _t("привычки"), _t("привычек")), st.marks, plural(st.marks, _t("отметка"), _t("отметки"), _t("отметок")))}</small></span></div>
        {isCloud && (
          <div className="ds-st"><span className={`ds-d ${sh.home ? 'ok' : 'no'}`}>{sh.home ? '✓' : '1'}</span><span className="ds-t"><b>{sh.home ? _t("На главном экране") : _t("Поставить на главный экран")}</b><small>{sh.home ? _t("Телефон бережёт данные приложения, чистка браузера их не трогает") : _t("Телефон не сотрёт данные при чистке браузера")}</small></span>
            {!sh.home && <button type="button" className="ds-mini" onClick={install}>{_t("Поставить")}</button>}</div>
        )}
        <div className="ds-st"><span className={`ds-d ${sh.file ? 'ok' : 'no'}`}>{sh.file ? '✓' : '2'}</span><span className="ds-t"><b>{_t("Копия файлом")}</b><small>{fileAt() ? (sh.file ? _t("Сохранена {0}. Напомним через месяц", ago(fileAt())) : _t("Последняя {0}. Пора сохранить новую", ago(fileAt()))) : _t("Один файл со всем прогрессом. Раз в месяц напомним")}</small></span>
          <button type="button" className="ds-mini" onClick={download}>{_t("Скачать")}</button></div>
        {isCloud && (me ? (
          <label className="ds-st"><span className={`ds-d ${sh.cloud ? 'ok' : 'no'}`}>{sh.cloud ? '✓' : '3'}</span><span className="ds-t"><b>{_t("Копия в облаке")}</b><small>{sh.cloud ? (cloudAt() ? _t("Одинаково на всех твоих устройствах · {0}", mins(cloudAt())) : _t("Включена, сохранится после следующей отметки")) : _t("Выключена. Включи, чтобы отметки были одинаковыми на телефоне и ноутбуке")}</small></span>
            <input type="checkbox" className="ds-sw" checked={sh.cloud} onChange={async (e) => {
              const on = e.target.checked;
              if (!on && !confirm(_t("Выключить копию в облаке? Копия будет удалена с сервера, а данные останутся на этом телефоне."))) return;
              await setCloud(on); if (on) window.dispatchEvent(new Event('lm-sync'));
            }} /></label>
        ) : (
          <div className="ds-st"><span className="ds-d no">3</span><span className="ds-t"><b>{_t("Копия в облаке")} <em className="ds-tag gold">{_t("по желанию")}</em></b><small>{_t("Вернётся на новом телефоне. Нужен вход через Google или почту")}</small></span>
            <button type="button" className="ds-mini" onClick={() => void askEmail('backup')}>{_t("Включить")}</button></div>
        ))}
      </div>
      {msg && <p className="tiny">{msg}</p>}
      <p className="tiny">{_t("Главный экран не поможет, если удалить приложение или сменить телефон. Для этого есть копия файлом и облако.")}</p>
      <button type="button" className="link-btn" onClick={() => file.current?.click()}>{_t("Загрузить из файла")}</button>
      <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; }} />

      <h2 className="sub-h">{_t("Удалить всё")}</h2>
      <p className="tiny">{sh.cloud ? _t("Сотрёт все привычки, отметки и заметки на всех твоих устройствах, где ты вошёл в аккаунт. Отменить нельзя. Чтобы подтвердить, напиши слово УДАЛИТЬ.") : _t("Сотрёт все привычки, отметки и заметки на этом устройстве. Отменить нельзя. Чтобы подтвердить, напиши слово УДАЛИТЬ.")}</p>
      <div className="row2">
        <input className="wipe" value={wipe} onChange={(e) => setWipe(e.target.value)} placeholder={_t("УДАЛИТЬ")} aria-label={_t("Подтверждение удаления")} />
        <button type="button" className="danger" disabled={wipe.trim().toUpperCase() !== _t("УДАЛИТЬ")} onClick={() => { replace(initialState()); setWipe(''); setMsg(_t("Всё очищено.")); }}>{_t("Стереть")}</button>
      </div>
      <MyConsents />
      <DeleteAccount />
      {steps && <InstallSheet onClose={() => setSteps(false)} />}
    </>
  );
}

/** «Мои согласия» (макет 07.12.2026, screen 6): what was accepted and when; withdrawing is as easy as giving.
 *  Withdrawing the faith consent turns the cloud copy off at once and asks the team to take the person out of circles
 *  and hide the nikah profile (done by hand, like account deletion). Data on the phone stays. */
function MyConsents() {
  const [c, setC] = useState(getConsent);
  const [ga, setGa] = useState(() => { try { return localStorage.getItem('lm.consent'); } catch { return null; } });
  const [ask, setAsk] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    const f = () => { setC(getConsent()); try { setGa(localStorage.getItem('lm.consent')); } catch { /* */ } };
    window.addEventListener('lm-consent', f); window.addEventListener('focus', f);
    return () => { window.removeEventListener('lm-consent', f); window.removeEventListener('focus', f); };
  }, []);
  const when = (t?: number) => (t ? new Date(t).toLocaleString(LOC, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const ver = new Date(`${DOCS_VER}T12:00:00`).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });
  const withdraw = async () => {
    setAsk(false);
    withdrawFaith();
    const me = authMe();
    if (me) {
      await setCloud(false).catch(() => {});
      await sendFeedback({ kind: 'question', trig: 'withdraw', sec: 'account', title: _t("Отозвано согласие о вере"), notify: true,
        body: `Отозвано согласие по ст. 9 GDPR. Убрать человека из кругов и скрыть анкету никаха. Почта: ${me.email}. ID: ${me.id}` });
    }
    setNote(_t("Согласие отозвано. Копия в облаке выключена, из кругов и никаха уберём в течение 30 дней. Всё на телефоне осталось."));
  };
  return (
    <>
      <h2 className="sub-h">{_t("Мои согласия")}</h2>
      <div className="cs-list">
        <div className="cs-row"><span><b>{_t("Условия и конфиденциальность")}</b><small>{c.v ? _t("Версия от {0} · принято {1}", c.v === DOCS_VER ? ver : c.v, when(c.at)) : _t("Действуют с первого открытия приложения")}</small></span>
          <a href="/terms" target="_blank" rel="noopener">{_t("Читать")}</a></div>
        <div className="cs-row"><span><b>{_t("Данные о религиозной практике")}</b><small>{c.faith ? _t("Принято {0}", when(c.faith)) : c.off ? _t("Отозвано {0}", when(c.off)) : _t("Не давалось: всё хранится только на телефоне")}</small></span>
          {c.faith ? <button type="button" className="link-btn" onClick={() => setAsk(true)}>{_t("Отозвать")}</button>
            : <button type="button" className="link-btn" onClick={() => void needConsent('cloud').then(() => setC(getConsent()))}>{_t("Дать")}</button>}</div>
        <div className="cs-row"><span><b>Google Analytics + PostHog</b><small>{ga === 'yes' ? _t("Разрешено") : ga === 'no' ? _t("Отказался") : _t("Не выбрано")}</small></span>
          <button type="button" className="link-btn" onClick={() => (window as { lmConsent?: () => void }).lmConsent?.()}>{_t("Изменить")}</button></div>
      </div>
      {ask && (
        <div className="cs-warn">
          <p>{_t("Отозвать согласие о вере? Выключим копию в облаке, уберём тебя из кругов и скроем анкету никаха. Всё на телефоне останется. Удалить аккаунт полностью можно ниже.")}</p>
          <div className="row2"><button type="button" className="danger" onClick={() => void withdraw()}>{_t("Отозвать")}</button><button type="button" className="link-btn" onClick={() => setAsk(false)}>{_t("Отмена")}</button></div>
        </div>
      )}
      {note && <p className="tiny">{note}</p>}
    </>
  );
}

/** «Удалить аккаунт» (06.12.2026, legal docs): GDPR erasure. A request goes to the team («Обращения», trig 'delete')
 *  with the sign-in email; the team deletes the account and server data within 30 days and replies by email.
 *  Without sign-in there is no account on the server: the button opens a letter to admin@ instead. */
function DeleteAccount() {
  const me = authMe();
  const [state, setState] = useState<'' | 'ask' | 'busy' | 'sent' | 'fail'>('');
  const mail = `mailto:admin@living-muslim.app?subject=${encodeURIComponent(_t("Удалить аккаунт"))}`;
  const send = async () => {
    if (!me) return;
    setState('busy');
    const id = await sendFeedback({
      kind: 'question', trig: 'delete', sec: 'account', title: _t("Удалить аккаунт"), notify: true,
      body: `Прошу удалить мой аккаунт Living Muslim и все мои данные на сервере (GDPR, ст. 17). Почта входа: ${me.email}. ID: ${me.id}`,
    });
    setState(id ? 'sent' : 'fail');
  };
  return (
    <>
      <h2 className="sub-h">{_t("Удалить аккаунт")}</h2>
      <p className="tiny">{_t("Удалит аккаунт и всё, что о тебе хранится на сервере: профиль, круги, сообщения, посты, анкету никаха, копию в облаке. Сделаем в течение 30 дней и напишем на почту.")} <a href="/privacy#rights">{_t("Подробнее")}</a></p>
      {!me ? <a className="link-btn" href={mail}>{_t("Написать на admin@living-muslim.app")}</a>
        : state === 'sent' ? <p className="tiny"><b>{_t("Запрос отправлен.")}</b> {_tj("Мы удалим аккаунт в течение 30 дней и напишем на {0}.", me.email)}</p>
        : state === 'ask' || state === 'busy' ? (
          <div className="row2">
            <button type="button" className="danger" disabled={state === 'busy'} onClick={() => void send()}>{state === 'busy' ? _t("Отправляю…") : _t("Да, удалить аккаунт")}</button>
            <button type="button" className="link-btn" onClick={() => setState('')}>{_t("Отмена")}</button>
          </div>
        ) : (
          <>
            <button type="button" className="link-btn" onClick={() => setState('ask')}>{_t("Удалить аккаунт…")}</button>
            {state === 'fail' && <p className="tiny">{_t("Не получилось отправить.")} <a href={mail}>{_t("Напиши нам на почту")}</a></p>}
          </>
        )}
    </>
  );
}

function HelpPage() {
  const [open, setOpen] = useState(false);
  const url = typeof location !== 'undefined' && !onClaude ? location.origin + '/' : 'https://living-muslim.app/';
  const text = _t("Living Muslim: привычки вокруг пяти намазов, без рекламы и без вины за пропуски.");
  return (
    <div className="menu">
      <button type="button" className="menu-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="mi" aria-hidden="true"><Ic e="💌" /></span>
        <span className="mt"><b>{_t("Поделиться приложением")}</b><small>{_t("Садака джария: за каждого, кто начнёт молиться вовремя")}</small></span>
        <i aria-hidden="true">{open ? '⌃' : '›'}</i>
      </button>
      {open && <div className="menu-share"><ShareRow text={text} url={url} /></div>}
      {SUPPORT_EMAIL && (
        <a className="menu-row" href={`mailto:${SUPPORT_EMAIL}?subject=Living%20Muslim`}>
          <span className="mi" aria-hidden="true"><Ic e="✉" /></span>
          <span className="mt"><b>{_t("Написать нам")}</b><small>{_t("Идеи, ошибки, вопросы")}</small></span>
          <i aria-hidden="true">›</i>
        </a>
      )}
      <a className="menu-row" href="/privacy" target="_blank" rel="noopener">
        <span className="mi" aria-hidden="true"><Ic e="🔒" /></span>
        <span className="mt"><b>{_t("Конфиденциальность")}</b><small>{_t("Что мы храним и что нет")}</small></span>
        <i aria-hidden="true">›</i>
      </a>
      <a className="menu-row" href="/terms" target="_blank" rel="noopener">
        <span className="mi" aria-hidden="true"><Ic e="⚖" /></span>
        <span className="mt"><b>{_t("Условия и правила")}</b><small>{_t("Условия использования, оплата и возврат, правила сообщества")}</small></span>
        <i aria-hidden="true">›</i>
      </a>
      <a className="menu-row" href="/contacts" target="_blank" rel="noopener">
        <span className="mi" aria-hidden="true"><Ic e="📄" /></span>
        <span className="mt"><b>{_t("Контакты")}</b><small>{_t("Почта и реквизиты компании")}</small></span>
        <i aria-hidden="true">›</i>
      </a>
    </div>
  );
}

function HabitGroup({ title, list, onEdit, action }: {
  title: string; list: Habit[]; onEdit: (h: Habit) => void; action: (h: Habit) => [string, () => void];
}) {
  if (!list.length) return null;
  return (
    <div className="hgroup">
      <h4>{title}</h4>
      {list.map((h) => {
        const [label, fn] = action(h);
        return (
          <div className="hg" key={h.id} data-sphere={h.sphere}>
            <i />
            <button type="button" className="hg-name" onClick={() => onEdit(h)}>
              {h.action}<small>{ANCHOR_LABEL[h.anchor].after}{h.formed ? _t(" · закреплена") : ''}</small>
            </button>
            <button type="button" className="hg-act" onClick={fn}>{label}</button>
          </div>
        );
      })}
    </div>
  );
}

/** Email account: who is signed in (with the newsletter switch), or a way to sign in right here. Hidden inside claude.ai. */
function AccountCard() {
  const me = authMe();
  const [news, setNews] = useState<boolean | null>(null);
  useEffect(() => { if (me) void mailMe().then((r) => setNews(r ? r.news : null)); }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (typeof location !== 'undefined' && /claude|anthropic/.test(location.hostname)) return null;
  if (!me) {
    return (
      <a className="acct" href={signInUrl} onClick={(e) => { e.preventDefault(); void askEmail('profile'); }}>
        <span><b>{_t("Копия в облаке")}</b><small>{_t("По желанию: войди, и прогресс вернётся на новом телефоне")}</small></span>
        <i aria-hidden="true">›</i>
      </a>
    );
  }
  return (
    <>
      <div className="acct">
        <span><b>{me.email}</b><small>{_t("Данные сохранены, можно войти на любом телефоне")}</small></span>
        <button type="button" className="link-btn" onClick={async () => {
          if (!confirm(_t("Выйти из аккаунта на этом устройстве? Круги и профиль вернутся, когда снова войдёшь по этой почте."))) return;
          const wipe = confirm(_t("Удалить с этого телефона и твои привычки, намазы и заметки? Нажми «Отмена», если телефон только твой и их надо оставить."));
          await signOut(); forgetIdentity();
          if (wipe) { try { Object.keys(localStorage).filter((k) => k.startsWith('lm.') || k === 'qadam.v1' || k === 'istiqama.v1').forEach((k) => localStorage.removeItem(k)); } catch { /* */ } }
          location.replace(wipe ? '/?home' : '/app/'); // a wiped phone opens the sign-up page for the next person
        }}>{_t("Выйти")}</button>
      </div>
      <label className="acct-news">
        <span><b>{_t("Полезное раз в месяц")}</b><small>{news === null ? _t("Курсы, Рамадан, новости. Чеки и коды входа приходят всегда.") : news ? _t("Включено. Отписаться можно здесь или по ссылке в письме.") : _t("Курсы, Рамадан, новости. Чеки и коды входа приходят всегда.")}</small></span>
        <input type="checkbox" checked={Boolean(news)} onChange={async (e) => { const on = e.target.checked; setNews(on); if (!(await mailSet({ news: on, why: 'profile' }))) setNews(!on); }} />
      </label>
    </>
  );
}
