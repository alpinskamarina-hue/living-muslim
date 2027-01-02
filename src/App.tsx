import { EmailHost } from './components/EmailSheet';
import { ConsentHost } from './components/ConsentSheet';
import { MhNoticeHost } from './components/MhNotice';
import { CryptoSubLink } from './components/CryptoSubs';
import { DataGuard } from './components/DataGuard';
import { askEmail } from './emailAsk';
import { QuitCheck, QuitScreen, type QuitView } from './components/Quit';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { WordCard, WordsLayer } from './components/Words';
import { todayTrigger, useWordsWatch } from './wordsWatch';
import { say } from './words';
import { isCloud, currentCircle, myCircles, switchCircle, signupName, cloudMe as consentCloudMe } from './cloud';
import { authMe, linkEasy, linkEnd } from './auth';
import { askMeet, meetWho } from './meet';
import type { Called } from './ears';
import { Ears } from './components/Ears';
import { kept, wakeSound } from './live';
import { LiveTalk } from './components/LiveTalk';
import { askTab } from './askedTab';
import { askSvc } from './svcShop';
import { META } from './svcStore';
import { IcT } from './components/LIcon';
import { shown, useChatMen, useChatUnread } from './chat';
import { cmSum, useCmNew, useCmPoll } from './cmNew';
import { markFajrOnce } from './openCircles';
import type { Anchor, AppState, Habit } from './types';
import { useAppState } from './store';
import { dayKey, addDays, fromKey, plural } from './dates';
import { prayerTimes, windowState } from './prayer';
import { useWide } from './wide';
import { startDeskCols } from './deskCols';
import { DeskRail } from './components/DeskRail';
import { LogoMark } from './components/Logo';
import { AiFace } from './aiLook';
import { workoutRings } from './health';
import { AdhanPlayer, AdhanToast, useAdhanClock } from './components/Adhan';
import { adhanServer } from './adhan';
import { CallHost } from './components/Calls';
import { RoomHost } from './components/Room';
import { LessonHost } from './components/Lesson';
import { Today } from './components/Today';
import { PlansPage, usePlansCloud, setPlanStart } from './components/Plans';
import { HabitSheet } from './components/HabitSheet';
import { Practice } from './components/Practice';
import { Progress } from './components/Progress';
import { Profile } from './components/Profile';
import { DEFAULT_PREFS, syncPush, setNudge, nudgeOf, setPings, setTips, setDaysPush, setAzkarPush } from './push';
import { setBadge } from './appBadge';
import { TIP_GO, tipCodes } from './tips';
import { syncTg, useTgOn } from './tgRemind';
import { mailSync } from './mailRemind';
import { RemindHost } from './components/RemindAsk';
import { comebackDue, comebackDemo, nextBack, type BackInfo } from './comeback';
import { ComebackSheet, ComebackMore } from './components/Comeback';
import { planRings } from './plans';
import { effectiveTheme, themeMode, setCurrentTheme, sysPrefersDark } from './theme';
import { Circle } from './components/Circle';
import { useCircle } from './circle';
import { useUmrahCircle } from './umrahCircle';
import { umrahTabOn } from './umrahTab';
import { useUmrahAsks } from './umrahOpen';
import { umrahCall } from './components/UmrahBanner';
import { UmrahMadeCard } from './components/UmrahMade';
import { GiftNudge } from './components/GiftPass';
import { umrahReady } from './umrah/path';
import { Goals } from './components/Goals';
import { progress, snapshot } from './goals';
import { useKhatm } from './khatm';
import { useIftar } from './iftar';
import { inRamadan } from './rplan';
import { isCounted } from './store';
import { autoTicks, mentorRings, stripOf } from './mentor';
import { placeOf } from './voiceSections';
import { here, tripOn, safarRings } from './safar';
import { Safar } from './components/Safar';
import { Khutba } from './components/Khutba';
import { HalalScan } from './components/HalalScan';
import { Assistant, AssistantFab } from './components/Assistant';
import { deliverPings } from './assistant';
import { deliverFbNews, fbInit } from './feedback';
import { firstName } from './aiNudge';
import { buildContext, liveAbout } from './aiContext';
import { QiblaScreen, type QiblaTab } from './components/Mosques';
import { Ramadan } from './components/Ramadan';
import { ramadanHidden } from './rplan';
import { weekTotals } from './gamify';
import { prayersSeen } from './sisters';
import { askTeachCircle } from './sisCircles';
import { useSisSync } from './components/Sisters';
import { famOf, kidSummaries, myLitDays, togWeek } from './family';
import type { Page as ProfilePage } from './components/Profile';
import { takeFounderStart } from './founders';
import { takeSadaqaReturn } from './sadaqa';
import { FirstWeek, Hint } from './components/Guide';
import { refreshInvites, useInvites, Ava, cachedProfile } from './components/Nick';
import { useNikahReady, useNikahMe, nikahTodo } from './nikah';
import { bizToday, takeBizPick, addBizHabits, useMyShura, useMyAdvice } from './biz';
import { activeLimit, slotsUsed } from './store';
import { useMyCC, courseOfCircle, progOf, shownBadge, syncDone } from './courseSocial';
import { weekStart, totals, useMyGoals, isFriday, addWeeks, useMyAsk, askLive, activeDays, chDays, useMyChallenges, useMyAmir, CH_KINDS } from './cweek';
import type { GoTo } from './guide';
import { usePlan, dueSheet, PRO_EVENT } from './plan';
import { dayPlan, goalsWaiting } from './dayplan';
import { TrialDial, PlanSheet } from './components/Plan';
import { useIsAdmin } from './isAdmin';
import { inTeamCached } from './team';
import { LANG, _t, _tj } from './i18n';
import { PathChoice, PathToday, PATH_EVENT, type PathView } from './components/NewPath';
import { OnboardCard, onbState, useOnb } from './components/Onboard';
import { syncAwaited } from './dataSafe';
import { useMeetNew } from './meetNew';
import { npOf } from './newpath';
import { lazyNamed } from './lazy';
import type { OutGo } from './components/NewPathScreens';
import { PersonHost } from './components/Person';
import { ChatMediaHost } from './components/ChatMedia';
import { SocialHost } from './components/SocialHost';
import { openPostParam } from './social';
import { usePersonReady, useAsks } from './person';
import { syncPath, usePathReady } from './path';
import { openSec, track } from './usage';
import { tellHabits } from './habitHits';
import { PlaceWatch } from './components/AutoPlace';
import { placeGuess, type Spot } from './autoPlace';
import { tgFields, tgSync } from './together';
import { refDot, refFromLanding, refInUrl, refNews, refOpened, refStarted, type RefStats } from './refLink';
import { one, refSecName } from './components/RefLinks';
import { NickHost, OpenedNotice } from './components/NickTake';
import { ExplainHost } from './components/SvcExplain';
import { openExplain } from './seekHelp';
import { openFind } from './openCircles';
import { syncWishes } from './person';
import { nickMissing, openNick } from './nickPick';
import { RewardHost } from './components/Rewards';
import { daysPush, useDays } from './rewards';
import { MePeek, RegDot, WelcomeHost, regLabel } from './components/RegStatus';
import { KnowMeHost } from './components/SavePath';
import { EasyInHost } from './components/EasyIn';
import { useMe } from './regStatus';
import { openJobChat, useJobChat } from './jobsChat';
import { openJobsCircle } from './jobsCircle';
const PathScreen = lazyNamed(() => import('./components/NewPathScreens').then((m) => m.PathScreen));

type Tab = 'today' | 'practice' | 'services' | 'circle' | 'umrah' | 'progress' | 'profile';
/** Opened in «Сервисы» (04.12.2026); the rest of Practice's screens are «Развитие». */
const SVC_MODES = new Set(['games', 'sadaqa', 'basket', 'food', 'workout', 'health', 'umrah', 'body']);
const UmrahHub = lazyNamed(() => import('./components/UmrahHub').then((m) => m.UmrahHub));

const ICONS: Record<Tab, JSX.Element> = {
  today: <path d="M12 3l2.6 5.4L20 9.2l-4 4 .9 5.8L12 16.3 7.1 19l.9-5.8-4-4 5.4-.8z" />,
  practice: <path d="M4 5.5A1.5 1.5 0 015.5 4H11v16H5.5A1.5 1.5 0 014 18.5zM13 4h5.5A1.5 1.5 0 0120 5.5v13a1.5 1.5 0 01-1.5 1.5H13z" />,
  services: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  circle: <><circle cx="9" cy="8" r="3.5" /><circle cx="17" cy="9" r="2.5" /><path d="M2.5 20a6.5 6.5 0 0113 0M15 20a5 5 0 017-4.5" /></>,
  umrah: <><path d="M4 7l8-4 8 4v10l-8 4-8-4z" /><path d="M4 7l8 4 8-4M12 11v10M4 10.5l8 4 8-4" /></>,
  progress: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0116 0" /></>,
};
const LABELS: Record<Tab, string> = { today: _t("Сегодня"), practice: _t("Развитие"), services: _t("Сервисы"), circle: _t("Круг"), umrah: _t("Умра"), progress: _t("Цели"), profile: _t("Профиль") };
/** The bottom bar: five tabs; the profile opens from the circle at the top right, umrah lives in «Сервисы». */
const NAV: Tab[] = ['today', 'practice', 'services', 'circle', 'progress'];

/** The profile circle at the top right of every tab (04.12.2026, instead of the «Профиль» tab). */
function MeBtn({ name, onOpen, light }: { name: string; onOpen: () => void; light?: boolean }) {
  const prof = isCloud ? cachedProfile() : null;
  // the dot: someone came by my link and I have not looked at «Твои ссылки» yet
  const [dot, setDot] = useState(refDot());
  useEffect(() => { const f = () => setDot(refDot()); window.addEventListener('lm:refdot', f); return () => window.removeEventListener('lm:refdot', f); }, []);
  const signed = Boolean(useMe());
  return (
    <button type="button" className={`me-btn${light ? ' light' : ''}${dot ? ' rf-has' : ''}`} onClick={onOpen} aria-label={regLabel(signed)}>
      {prof?.avatar ? <Ava pick={prof.avatar} color={prof.color} photo={prof.photo} name={name} size={34} /> : <span className="me-btn-l" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
      <RegDot />
    </button>
  );
}

export function App() {
  const [state, update, replace, saved] = useAppState();
  const [tab, setTab] = useState<Tab>(() => {
    try { const t = sessionStorage.getItem('lm.tab'); sessionStorage.removeItem('lm.tab'); if (t === 'circle') return 'circle' as Tab; } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.get('c')) { if (q.has('umrah')) sessionStorage.setItem('lm.umrahGo', '1'); return 'circle' as Tab; } if (q.has('umrah') || q.get('course') || q.get('learn')) return 'practice' as Tab; } catch { /* */ }
    try { const q = new URLSearchParams(location.search); const b = q.get('blog'); if (b && /^\/(en\/)?blog\/[a-z0-9-]+\/$/.test(b)) { sessionStorage.setItem('lm.blogShare', JSON.stringify({ u: b, h: (q.get('bt') || '').slice(0, 160) })); return 'circle' as Tab; } } catch { /* */ }
    try { if (/^[up]\d+$/.test(new URLSearchParams(location.search).get('post') || '')) { sessionStorage.setItem('lm.circleTab', 'feed'); return 'circle' as Tab; } } catch { /* */ } // SocialHost opens the post itself
    try { if (new URLSearchParams(location.search).has('news')) { sessionStorage.setItem('lm.newsGo', '1'); return 'circle' as Tab; } } catch { /* */ }
    try { if (new URLSearchParams(location.search).has('common')) { sessionStorage.setItem('lm.commonGo', '1'); return 'circle' as Tab; } } catch { /* */ }
    try { if (new URLSearchParams(location.search).has('asks')) { sessionStorage.setItem('lm.asksGo', '1'); return 'circle' as Tab; } } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.has('seek')) { sessionStorage.setItem('lm.seekGo', /^[0-9a-f-]{36}$/.test(q.get('p') || '') ? q.get('p')! : '1'); sessionStorage.setItem('lm.circleTab', 'feed'); return 'circle' as Tab; } } catch { /* */ }
    try { const c = new URLSearchParams(location.search).get('chat'); if (c) { sessionStorage.setItem('lm.chat', c); return 'circle' as Tab; } } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.has('founder') || q.has('gift')) return 'profile' as Tab; } catch { /* */ }
    try { if (new URLSearchParams(location.search).get('basket')) return 'practice' as Tab; } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.has('sadaqa')) return (q.get('k') === 'support' ? 'profile' : 'practice') as Tab; } catch { /* */ }
    // Blog «Попробуй в Living Muslim» links: /app/?tab=practice|circle|goals|profile
    try { const t = new URLSearchParams(location.search).get('tab'); const m: Record<string, Tab> = { practice: 'practice', services: 'services', circle: 'circle', goals: 'progress', profile: 'profile' }; if (t && m[t]) return m[t]; } catch { /* */ }
    return 'today';
  });
  // Anonymous section counter for the owner's analytics; Практика counts itself (its home and each section).
  useEffect(() => { if (tab !== 'practice') openSec(tab === 'progress' ? 'goals' : tab); }, [tab]);
  const [umStart, setUmStart] = useState(0);
  /** Where ✕ goes from the profile and the umrah screen (they are not in the bottom bar). */
  const [back, setBack] = useState<Tab>('today');
  const [umFrom, setUmFrom] = useState<'group' | undefined>();
  const chatUnread = useChatUnread();
  useChatMen(chatUnread);
  useCmPoll();
  const cmTotal = cmSum(useCmNew());
  const chatTotal = Object.values(chatUnread).reduce((a, n) => a + n, 0);
  const jobN = useJobChat()?.unread ?? 0; // «Работа» wrote in the morning
  useEffect(() => setBadge('chat', chatTotal + jobN), [chatTotal, jobN]);
  // A chat notification was tapped: open that circle's chat (another circle: the app is built anew, a call goes on).
  const openChatOf = useRef<(code: string) => void>(() => {});
  useEffect(() => {
    const open = openChatOf.current = (code: string) => {
      if (!isCloud || !code) return;
      try { sessionStorage.setItem('lm.chat', code); } catch { /* */ }
      if (currentCircle()?.code !== code && myCircles().some((c) => c.code === code)) { switchCircle(code); return; }
      // The first message of a new chat of two: this phone does not know the chat yet.
      if (!myCircles().some((c) => c.code === code)) void import('./dm').then(async (m) => { await m.loadDms(); if (myCircles().some((c) => c.code === code)) switchCircle(code); });
      setTab('circle');
      window.dispatchEvent(new Event('lm-open-chat'));
    };
    try {
      const u = new URL(location.href);
      const c = u.searchParams.get('chat');
      if (c) { u.searchParams.delete('chat'); history.replaceState(null, '', u.toString()); open(c); }
    } catch { /* */ }
    if (linkEnd && !(linkEnd === 'ok' && linkEasy)) go({ profile: 'account' }); // back from Google after «Привязать»: the answer is on that page
    const onMsg = (e: MessageEvent) => { try { if (e.data?.type === 'open') open(new URL(e.data.url, location.origin).searchParams.get('chat') || ''); } catch { /* */ } };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, []);
  const [now, setNow] = useState(() => new Date());
  const invites = useInvites(isCloud);
  const [sheet, setSheet] = useState<null | { editing?: Habit; anchor: Anchor }>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    const vis = () => setNow(new Date());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const today = dayKey(now);
  const place = here(state, today);
  const { lat, lng, method, madhab } = place;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const offKey = JSON.stringify(state.settings.offsets ?? {});
  const times = useMemo(() => prayerTimes({ ...place, offsets: state.settings.offsets }, now), [today, lat, lng, method, madhab, offKey]);
  const adhan = useAdhanClock(state.settings, times, today, now);
  const setSettings = (patch: Partial<AppState['settings']>) => update((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const nudge = nudgeOf(state, today);
  setNudge(nudge);
  const tips = useMemo(() => tipCodes(state, today), [state, today]);
  setTips(tips);
  const az = { d: today, m: state.azkar?.m?.includes(today) ? 1 : 0, e: state.azkar?.e?.includes(today) ? 1 : 0 } as const;
  setAzkarPush(az);
  useDays(); // new days: the reminder of day 2 names how many there are
  const rwPush = daysPush();
  setDaysPush(rwPush);
  const wRings = workoutRings(state, today, (d) => { const [y, m, dd] = d.split('-').map(Number); return prayerTimes({ ...here(state, d), offsets: state.settings.offsets }, new Date(y, m - 1, dd, 12)) as unknown as Record<string, Date>; });
  const tOf = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return prayerTimes({ ...here(state, d), offsets: state.settings.offsets }, new Date(y, m - 1, dd, 12)) as unknown as Record<string, Date>; };
  const pingKey = JSON.stringify(setPings(state.pings, planRings(state), wRings, [...safarRings(state, today), ...mentorRings(state, today, tOf)]));
  const remKey = pingKey + JSON.stringify(state.settings.reminders ?? null) + (state.settings.lang ?? '') + JSON.stringify(adhanServer(state.settings)) + JSON.stringify(nudge) + JSON.stringify(az) + tips.join() + JSON.stringify(rwPush);
  const tgLive = useTgOn();
  useEffect(() => {
    if (!state.settings.reminders?.on && !tgLive) return;
    // Ticking habits changes the counts often: wait a moment so a burst of ticks is one save.
    // On a trip the server computes prayer reminders for the destination.
    const t = setTimeout(async () => {
      if (state.settings.reminders?.on) await syncPush(place, state.settings.reminders);
      // «Раз в день» or «не пиши о курсах» said to the bot in Telegram comes back into the settings here.
      const said = tgLive ? await syncTg(place, state.settings.reminders) : null;
      if (said) update((x) => ({ ...x, settings: { ...x.settings, reminders: { ...DEFAULT_PREFS, ...x.settings.reminders, ...said } } }));
    }, 1500);
    return () => clearTimeout(t);
  }, [lat, lng, method, madhab, offKey, remKey, tgLive]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Почта» (src/mailRemind.ts): once a day, and when what the letters need has changed.
  const mailKey = [today, state.settings.lang, state.settings.name, state.settings.me, state.settings.reminders?.back, state.settings.reminders?.friday, state.settings.reminders?.freq, state.settings.reminders?.on || tgLive].join('|');
  useEffect(() => {
    const t = setTimeout(() => { void mailSync(state.settings, today, Boolean(state.settings.reminders?.on || tgLive)); }, 3000);
    return () => clearTimeout(t);
  }, [mailKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // How long habits are kept: common counters without names (src/habitHits.ts, /privacy).
  useEffect(() => { const t = setTimeout(() => { void tellHabits(state, today, (hw) => update((s) => ({ ...s, hw }))); }, 20000); return () => clearTimeout(t); }, [today, state.habits, state.log]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Что я сейчас ищу» for the assistant (src/seekHelp.ts): once a day.
  useEffect(() => { if (!isCloud || state.settings.aiSeek === false) return; const t = setTimeout(() => { void syncWishes(); }, 8000); return () => clearTimeout(t); }, [today, state.settings.aiSeek]);
  // A few facts about my account for the team (src/acctFacts.ts, /privacy): once a day and right after signing in.
  const remindOn = Boolean(state.settings.reminders?.on) || tgLive;
  useEffect(() => {
    if (!isCloud) return;
    let t = 0;
    const go = () => { clearTimeout(t); t = window.setTimeout(() => { if (authMe()) void import('./acctFacts').then((m) => m.syncAcct(state.settings.me, remindOn)).catch(() => {}); }, 9000); };
    go(); window.addEventListener('lm:auth', go);
    return () => { clearTimeout(t); window.removeEventListener('lm:auth', go); };
  }, [today, state.settings.me, remindOn]);
  const { textScale = 1 } = state.settings;
  const [sysDark, setSysDark] = useState(sysPrefersDark);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const f = () => setSysDark(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  const theme = effectiveTheme(themeMode(state.settings), times, now, sysDark);
  setCurrentTheme(theme);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('lm.theme', theme); } catch { /* private mode */ }
  }, [theme]);
  useEffect(() => { document.body.style.zoom = textScale === 1 ? '' : String(textScale); }, [textScale]);
  const season = inRamadan(today) && state.settings.ramadanTheme !== false ? 'ramadan' : '';
  useEffect(() => {
    const r = document.documentElement;
    if (season) r.setAttribute('data-season', season); else r.removeAttribute('data-season');
  }, [season]);
  const [safar, setSafar] = useState(false);
  const [safarAt, setSafarAt] = useState<Spot | undefined>();
  const [khutba, setKhutba] = useState(() => { try { return new URLSearchParams(location.search).has('khutba'); } catch { return false; } });
  const [halal, setHalal] = useState<'' | 'cam' | 'hist'>('');
  // /app/?ask (from living-muslim.app/ask once signed in): the assistant opens at once; ?ask=… sends that question.
  // «Каждый месяц криптой»: the link from the monthly letter or push opens that month's payment (components/CryptoSubs.tsx).
  const [cpay, setCpay] = useState('');
  const [aiOpen, setAiOpen] = useState(() => { try { return new URLSearchParams(location.search).has('ask'); } catch { return false; } });
  // First week in the app (earliest marked prayer or habit): the assistant's button shows the topics tip.
  const newbie = useMemo(() => {
    const first = [...Object.keys(state.prayers ?? {}), ...state.habits.map((h) => h.createdAt)].filter(Boolean).sort()[0];
    return !first || Date.parse(today) - Date.parse(first) < 7 * 864e5;
  }, [state.prayers, state.habits, today]);
  const [aiAsk, setAiAsk] = useState(() => { try { return (new URLSearchParams(location.search).get('ask') || '').slice(0, 500); } catch { return ''; } });
  // «Делать вместе» in a circle: «Прочитать» opens the azkar.
  useEffect(() => { const f = () => { setPracticeStart((x) => ({ n: x.n + 1, mode: 'azkar' })); setTab('practice'); window.scrollTo(0, 0); }; window.addEventListener('lm:azkar', f); return () => window.removeEventListener('lm:azkar', f); }, []);
  // Личная ссылка: a friend's code in the address (circle invites carry it too), «начали сами», and my own news.
  const [refNote, setRefNote] = useState<RefStats | null>(null);
  useEffect(() => {
    if (!isCloud) return;
    refFromLanding();
    try { if (refInUrl()) refOpened(new URLSearchParams(location.search).get('c') ? 'circle' : 'app'); } catch { /* */ }
    refStarted();
    const t = setTimeout(() => { void refNews().then((s) => { if (s) { setRefNote(s); setTimeout(() => setRefNote(null), 9000); } }); }, 4000);
    return () => clearTimeout(t);
  }, []);
  // «Делать вместе»: the circle's deed opens its service (src/components/Together.tsx)
  useEffect(() => {
    const f = (e: Event) => {
      const k = String((e as CustomEvent).detail || '');
      if (k === 'fast') { setRamadan('auto'); return; }
      const to: Record<string, { mode: string; ref?: string }> = { azkar: { mode: 'azkar' }, quran: { mode: 'quran' }, workout: { mode: 'workout' }, arabic: { mode: 'langs', ref: 'ar' }, english: { mode: 'langs', ref: 'en' } };
      const x = to[k]; if (!x) return;
      setPracticeStart((p) => ({ n: p.n + 1, ...x })); setTab('practice'); window.scrollTo(0, 0);
    };
    window.addEventListener('lm:tg', f); return () => window.removeEventListener('lm:tg', f);
  }, []);
  useEffect(() => { const f = (e: Event) => { setAiAsk(String((e as CustomEvent).detail || '')); setAiOpen(true); }; window.addEventListener('lm:ai', f); return () => window.removeEventListener('lm:ai', f); }, []);
  // Reminders the assistant set: when one comes due, it goes into her chat as a message (the FAB shows how many are new).
  const pingsNow = useRef(state.pings);
  pingsNow.current = state.pings;
  const meNow = useRef(state.settings.me);
  meNow.current = state.settings.me;
  useEffect(() => { fbInit(state); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (aiOpen) return;
    // «Спасибо, починили»: news about the person's own messages to the team (src/feedback.ts, at most every 10 min).
    const tick = () => { if (document.visibilityState === 'visible') { deliverPings(pingsNow.current); void deliverFbNews(meNow.current === 'f', firstName()); } };
    tick();
    const t = setInterval(tick, 20000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [aiOpen]);
  const [qiblaOpen, setQiblaOpen] = useState<QiblaTab | null>(null);
  const [pathOpen, setPathOpen] = useState<PathView | null>(null);
  useEffect(() => {
    const f = (e: Event) => setPathOpen({ ...((e as CustomEvent).detail as PathView) });
    window.addEventListener(PATH_EVENT, f);
    try { if (new URLSearchParams(location.search).get('path') === 'new' && !state.settings.path) setPathOpen({ v: 'list' }); } catch { /* */ }
    return () => window.removeEventListener(PATH_EVENT, f);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // «С возвращением»: greet once after 3+ missed days (?back=1 shows it on the test link), then remember today as seen.
  const [backInfo, setBackInfo] = useState<BackInfo | null>(null);
  useEffect(() => {
    let demo = false;
    try { const u = new URL(location.href); if (u.searchParams.get('back') === '1') { demo = true; u.searchParams.delete('back'); history.replaceState(null, '', u.toString()); } } catch { /* */ }
    const b = demo ? comebackDemo(state, today) : comebackDue(state, today);
    if (b) setBackInfo(b);
    if (state.seen !== today) update((s) => ({ ...s, seen: today }));
  }, [today]); // eslint-disable-line react-hooks/exhaustive-deps
  const backMore = useMemo(() => (backInfo ? null : nextBack(state, today)), [backInfo, state.back, state.log, state.prayers, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [backMoreOff, setBackMoreOff] = useState('');
  const [ramadan, setRamadan] = useState<false | string>(false);
  const [goalOpen, setGoalOpen] = useState<string | null>(null);
  const [quitOpen, setQuitOpen] = useState<{ id?: string; view?: QuitView } | null>(null);
  // ?umrah opens the umrah app right away (the phone shortcut and /umrah links).
  const [practiceStart, setPracticeStart] = useState<{ n: number; mode?: string; ref?: string }>(() => {
    // ?basket=CODE: an invite into a family shopping list (Корзина).
    try { const c = new URLSearchParams(location.search).get('basket'); if (c) return { n: 0, mode: 'basket', ref: c.replace(/[^A-Za-z0-9]/g, '').slice(0, 6) }; } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.has('sadaqa') && q.get('k') !== 'support') { const r = takeSadaqaReturn(); try { sessionStorage.setItem('lm.sadaqaBack', r?.ok ? 'ok' : 'cancel'); } catch { /* */ } return { n: 0, mode: 'sadaqa', ref: 'gift' }; } } catch { /* */ }
    try { const q = new URLSearchParams(location.search); if (q.has('umrah') && !q.get('c')) { const r = q.get('umrah') || undefined; if (r === 'open' || r === 'guides' || r === 'become') try { sessionStorage.setItem('lm.umOpen', r === 'open' ? '1' : r); } catch { /* */ } return { n: 0, mode: 'umrah', ref: r === 'open' || r === 'guides' || r === 'become' ? 'group' : r }; } if (q.get('course')) return { n: 0, mode: 'videos', ref: q.get('course') || undefined }; const lg = q.get('learn'); if (lg === 'ar' || lg === 'en') return { n: 0, mode: 'langs', ref: lg }; } catch { /* */ }
    return { n: 0 };
  });
  const [reviewOpen, setReviewOpen] = useState(false);
  const [profileStart, setProfileStart] = useState<{ p: ProfilePage; n: number }>(() => {
    // /app/?founder=… or ?gift=…: straight to «Круг основателей» (the details wait in sessionStorage for the page)
    const f = takeFounderStart();
    if (f) { try { sessionStorage.setItem('lm.founderStart', JSON.stringify(f)); } catch { /* */ } return { p: f.terms ? 'founders-terms' : 'founders', n: 0 }; }
    const sq = new URLSearchParams(location.search).get('k') === 'support' ? takeSadaqaReturn() : null;
    if (sq) { try { sessionStorage.setItem('lm.sadaqaBack', sq.ok ? 'ok' : 'cancel'); } catch { /* */ } return { p: 'support', n: 0 }; }
    return { p: 'main', n: 0 };
  });
  const openGarden = () => { setProfileStart((x) => ({ p: 'garden', n: x.n + 1 })); setTab('profile'); window.scrollTo(0, 0); };
  useEffect(() => { update((s) => snapshot(s, today)); }, [today, state.quran, state.books, state.summaryRead, state.course, state.prayers, state.health, state.umrah, state.log, state.goals?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = windowState(times, now).current ?? 'fajr';
  useWordsWatch(state, today);

  const save = (h: Habit, replaceId?: string) => {
    update((s) => {
      const exists = s.habits.some((x) => x.id === h.id);
      let habits = exists ? s.habits.map((x) => (x.id === h.id ? h : x)) : [...s.habits, h];
      if (replaceId) habits = habits.map((x) => (x.id === replaceId ? { ...x, status: 'archived' as const } : x));
      return { ...s, habits };
    });
    setSheet(null);
  };

  const circle = useCircle();
  const umrah = useUmrahCircle();
  const khatm = useKhatm();
  const iftar = useIftar();
  const paused = tripOn(state, today) ? state.trip?.paused ?? [] : [];
  const active = state.habits.filter((h) => h.status === 'active' && !paused.includes(h.id) && !ramadanHidden(state, h, today));
  // First day with the helper: for people who start fresh (no habits, no path), or who are midway through it.
  const onb = useOnb();
  const [onbFor, setOnbFor] = useState(() => onb !== 'done' && onb !== 'skip' && (onb !== '' || (active.length === 0 && !state.settings.path)));
  useEffect(() => { if (onb === 'again') setOnbFor(true); }, [onb]);
  // A second device of the same person (28.12.2026): what they have comes from the cloud first, and then they are no newcomer here.
  const [awaited, setAwaited] = useState(syncAwaited);
  const newHere = useRef(false);
  newHere.current = active.length === 0 && !state.settings.path;
  useEffect(() => {
    if (!onbFor) return;
    const was = newHere.current;
    const f = () => { setAwaited(false); setTimeout(() => { if (was && !newHere.current && onbState() === '') setOnbFor(false); }, 50); };
    window.addEventListener('lm-synced', f, { once: true });
    const t = setTimeout(() => setAwaited(false), 8000);
    return () => { window.removeEventListener('lm-synced', f); clearTimeout(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMeetNew({ state, update, today, fresh: onb === '' && onbFor, toCircle: () => setTab('circle') });
  // The live talk by voice (27.12.2026): only for the two people the server names. The app works as usual until she is called by
  // her name (components/Ears.tsx) or by the button in the chat; then she sits in her round picture over the app.
  const [talk, setTalk] = useState<'' | 'tap' | Called>(() => (kept.l ? 'tap' : ''));
  const callHer = () => { wakeSound(); setTalk('tap'); };
  const [who, setWho] = useState(meetWho);
  useEffect(() => {
    if (!isCloud || !authMe()) return;
    const see = () => { if (!document.hidden) void askMeet().then((w) => { if (w !== null) setWho(w); }); };
    const t = window.setTimeout(see, 900);
    document.addEventListener('visibilitychange', see);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', see); };
  }, []);
  // A sister's days without prayer look like ordinary days to the circle: a dhikr at a prayer time counts (sisters.ts).
  useSisSync(state);
  const prayersToday = prayersSeen(state, today);
  // the common circle counts everyone who marked Fajr today (supabase/open-circles.sql)
  const fajrMarked = Boolean(prayersToday.fajr);
  useEffect(() => { if (fajrMarked) markFajrOnce(today); }, [fajrMarked, today]);
  const [myGoals, setMyGoal] = useMyGoals();
  const [myAsk, setMyAsk] = useMyAsk();
  const myCh = useMyChallenges(today);
  const [myAmir, setMyAmir] = useMyAmir();
  const [myShura, setMyShura] = useMyShura();
  const nikahOn = useNikahReady();
  const nk = useNikahMe(nikahOn);
  const [myAdv, giveAdv] = useMyAdvice(today);
  const [myCC, setMyCC] = useMyCC();
  const circleCourse = courseOfCircle(circle.members, today);
  // The certificate is earned on this phone; tell the server so the course can be rated (course-reviews.sql).
  useEffect(() => { syncDone(state.videos); }, [Object.keys(state.videos?.doneC ?? {}).length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Finished the circle's course: keep it for the «Прошёл с кругом» badge.
  useEffect(() => {
    const id = circleCourse?.id;
    if (id && state.videos?.doneC?.[id] && !state.videos.withCircle?.[id]) update((s) => ({ ...s, videos: { ...s.videos!, withCircle: { ...(s.videos!.withCircle ?? {}), [id]: s.videos!.doneC![id] } } }));
  }, [circleCourse?.id, state.videos?.doneC?.[circleCourse?.id ?? '']]); // eslint-disable-line react-hooks/exhaustive-deps
  // Business habits picked while creating or joining a business circle (the page reloaded since).
  useEffect(() => { const p = takeBizPick(); if (p?.length) update((s) => addBizHabits(s, p, today, activeLimit(), slotsUsed(s))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = {
    day: today,
    done: active.filter((h) => isCounted(state.log[today]?.[h.id])).length,
    total: active.length,
    prayers: Object.keys(prayersToday).length,
    ontime: Object.values(prayersToday).filter((m) => m === 'ontime').length,
    ...(inRamadan(today) && state.ramadan?.fasts?.[today] === 'fast' ? { fast: true } : {}),
    week: weekTotals(state, today),
    wk: totals(state, weekStart(today), today),
    pw: totals(state, addWeeks(weekStart(today), -1), today),
    cgs: myGoals,
    ask: askLive(myAsk, today) ? myAsk : null,
    act: activeDays(state, today),
    ...chDays(state, today),
    chs: myCh.chs,
    acc: myCh.acc,
    amir: myAmir && myAmir.w === weekStart(today) ? myAmir : null,
    cc: myCC,
    cp: circleCourse ? progOf(state.videos, circleCourse) : null,
    bd: shownBadge(state.videos),
    goals: (state.goals ?? []).filter((g) => g.status === 'active' && g.shared && (!isCloud || !g.circles?.length || g.circles.includes(currentCircle()?.code ?? ''))).map((g) => ({ t: g.title, p: progress(state, g, today).pct })),
  };
  const joined = Boolean(circle.me && circle.members.some((m) => m.id === circle.me));
  // Business circles share counts of business habits, my shura lines and the advice I gave.
  const bizOn = isCloud && currentCircle()?.kind === 'biz';
  if (bizOn) {
    Object.assign(summary, {
      biz: bizToday(state, today, active),
      shura: myShura && myShura.w === weekStart(today) ? myShura : null,
      adv: myAdv,
    });
  }
  // Family circles share more: counted days, the children kept on this phone, prayers together.
  const fam = famOf(state);
  const ck = isCloud ? currentCircle()?.kind : undefined;
  const familyOn = (!ck || ck === 'family') && Boolean((circle.isOwner && fam.on) || circle.members.some((m) => m.fam && m.id !== circle.me));
  const litKey = useMemo(() => (familyOn ? myLitDays(state, today) : []), [familyOn, today, state.log, state.prayers, state.habits]); // eslint-disable-line react-hooks/exhaustive-deps
  if (familyOn) {
    Object.assign(summary, {
      lit: litKey,
      kids: kidSummaries(state, today),
      tog: { day: today, a: fam.together[today] ?? [], week: togWeek(state, today) },
      ...(circle.isOwner ? { fam: Boolean(fam.on), promise: fam.promise ?? null } : {}),
    });
  }
  // «Делать вместе»: the circle's shared deed and my days for it (src/together.ts).
  if (isCloud) Object.assign(summary, tgFields(state, circle.members, currentCircle()?.code, today));
  const summaryKey = JSON.stringify(summary);
  const azKey = `${state.azkar?.m?.slice(-3).join()}|${state.azkar?.e?.slice(-3).join()}|${Object.keys(state.health?.workouts ?? {}).length}|${state.langs?.days?.ar?.length ?? 0}|${state.langs?.days?.en?.length ?? 0}|${Object.keys(state.ramadan?.fasts ?? {}).length}`;
  // Other circles with a deed get my days too (the app writes only to the open circle).
  useEffect(() => {
    if (!isCloud) return;
    const t = setTimeout(() => { void tgSync(state, today, currentCircle()?.code); }, 2500);
    return () => clearTimeout(t);
  }, [azKey, today]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep my circle total in step with what I mark; push only when it actually changes.
  useEffect(() => {
    if (!joined) return;
    const t = setTimeout(() => circle.push(summary), 1500);
    return () => clearTimeout(t);
  }, [summaryKey, joined]); // eslint-disable-line react-hooks/exhaustive-deps
  const circleToday = circle.members.filter((m) => m.id !== circle.me && m.day === today && (m.done > 0 || m.prayers > 0));

  // Support from the circle for me today: who made dua and who nudged me.
  const support: { text: string; onOpen: () => void; cls?: string; first?: boolean }[] = [];
  // Someone called me to their umrah trip and I have not answered: first, it is a real invitation.
  const uCall = joined && circle.me ? umrahCall(umrah, circle.reacts, today) : null;
  const umAsks = useUmrahAsks(isCloud);
  if (uCall && !uCall.answered) support.push({ cls: 'invite',
    text: _t("🕋 {0} зовёт тебя на умру «{1}»", circle.names[uCall.c]?.name || umrah.names[uCall.c] || _t("Брат"), umrah.trips[uCall.h]?.title || _t("Умра")),
    onOpen: () => { window.scrollTo(0, 0); try { sessionStorage.setItem('lm.umHost', uCall.h); } catch { /* */ } setUmFrom(undefined); setUmStart((n) => n + 1); setBack('today'); setTab('umrah'); } });
  // Someone asks to join my open umrah group («Ищут людей»).
  if (umAsks.to_me.length) support.push({ cls: 'invite',
    text: umAsks.to_me.length === 1 ? _t("🕋 {0} просится в твою поездку на умру", umAsks.to_me[0].name || _t("Брат")) : _t("🕋 Просятся в твою поездку на умру: {0}", umAsks.to_me.length),
    onOpen: () => { window.scrollTo(0, 0); setUmFrom('group'); setUmStart((n) => n + 1); setBack('today'); setTab('umrah'); } });
  const nkTodo = nikahTodo(nk);
  if (nkTodo.wali.length) support.push({ cls: 'invite', text: _t("💍 {0} просит тебя быть вали в поиске пары", nkTodo.wali[0].name), onOpen: () => go({ profile: 'nikah' }) });
  if (nkTodo.props) support.push({ cls: 'invite', text: _t("💍 {0} для никаха", nkTodo.props === 1 ? _t("Новое предложение") : _t("{0} новых предложения", nkTodo.props)), onOpen: () => go({ profile: 'nikah' }) });
  if (invites.length) {
    const f = invites[0];
    support.push({ cls: 'invite', first: true, onOpen: () => { window.scrollTo(0, 0); setTab('circle'); window.dispatchEvent(new Event('lm-open-asks')); },
      text: invites.length === 1 ? _t("🔔 {0} зовёт тебя в круг «{1}»", f.from.name || _t("Кто-то"), f.title || _t("Круг")) : _t("🔔 {0} приглашения в круги ждут ответа", invites.length) });
  }
  if (chatTotal > 0) {
    const codes = Object.keys(chatUnread);
    const title = codes.length === 1 ? myCircles().find((c) => c.code === codes[0])?.title : '';
    support.push({ cls: 'invite', onOpen: () => { window.scrollTo(0, 0); try { if (codes.length === 1) sessionStorage.setItem('lm.chat', codes[0]); } catch { /* */ } if (codes.length === 1 && currentCircle()?.code !== codes[0]) { switchCircle(codes[0]); return; } setTab('circle'); window.dispatchEvent(new Event('lm-open-chat')); },
      text: _t("💬 {0} {1} в {2}", chatTotal, plural(chatTotal, _t("новое сообщение"), _t("новых сообщения"), _t("новых сообщений")), title ? _t("круге «{0}»", title) : _t("кругах")) });
  }
  if (joined && circle.me) {
    const name = (id: string) => circle.names[id]?.name || _t("Друг");
    const duaFrom: string[] = [], nudgeFrom: string[] = [];
    for (const [from, map] of Object.entries(circle.reacts)) {
      if (from === circle.me) continue;
      if (map?.[circle.me]?.e === '🤲' && map[circle.me].day === today) duaFrom.push(name(from));
      if (map?.[`n:${circle.me}`]?.day === today) nudgeFrom.push(name(from));
    }
    const open = () => setTab('circle');
    if (nudgeFrom.length && summary.done === 0 && summary.prayers === 0) support.push({ text: _t("{0} {1}: даже минимум считается", nudgeFrom.join(', '), nudgeFrom.length > 1 ? _t("напоминают") : _t("напоминает")), onOpen: open });
    if (duaFrom.length) support.push({ text: _t("🤲 {0} {1} за тебя дуа", duaFrom.join(', '), duaFrom.length > 1 ? _t("сделали") : _t("сделал(а)")), onOpen: open });
  }

  if (joined && circle.me) {
    for (const m of circle.members) {
      if (m.id === circle.me || !askLive(m.ask, today)) continue;
      if ((circle.reacts[circle.me]?.[`a:${m.id}`]?.day ?? '') >= m.ask.d) continue;
      support.push({ cls: 'invite', text: _t("🤲 {0} просит дуа: «{1}»", circle.names[m.id]?.name || _t("Брат из круга"), m.ask.t), onOpen: () => { window.scrollTo(0, 0); setTab('circle'); } });
    }
  }
  if (joined && circle.me) {
    for (const m of circle.members) for (const c of m.chs ?? []) {
      if (c.to !== circle.me || myCh.acc.includes(c.id) || addDays(c.start, 2) < today) continue;
      support.push({ cls: 'invite', text: _t("⚔️ {0} бросает тебе вызов: {1}", circle.names[m.id]?.name || _t("Брат"), CH_KINDS[c.k].label), onOpen: () => { window.scrollTo(0, 0); setTab('circle'); } });
    }
  }
  if (joined && bizOn && circle.members.length > 1 && fromKey(today).getDay() === 4 && !(myShura && myShura.w === weekStart(today))) {
    support.push({ cls: 'invite', text: _t("🧭 Сегодня шура круга: что сделал, где застрял, о чём спросить братьев"), onOpen: () => { window.scrollTo(0, 0); setTab('circle'); } });
  }
  if (joined && circle.members.length > 1 && isFriday(today) && now.getHours() >= 14) {
    support.push({ text: _t("📊 Итог недели круга готов: посмотри и отправь братьям"), onOpen: () => { window.scrollTo(0, 0); setTab('circle'); } });
  }

  // Guide buttons: open any part of the app.
  const personOn = usePersonReady();
  // «Просят написать»: one line on Today, the request itself waits in «Круги» until I accept.
  const pAsks = useAsks(personOn && isCloud, 180000);
  if (pAsks.list.length) support.push({ cls: 'invite',
    text: pAsks.list.length === 1 ? _t("📩 {0} просит написать тебе", pAsks.list[0].from.name || _t("Брат")) : _t("📩 Просят написать тебе: {0}", pAsks.list.length),
    onOpen: () => { window.scrollTo(0, 0); try { sessionStorage.setItem('lm.asksGo', '1'); } catch { /* */ } setTab('circle'); window.dispatchEvent(new Event('lm-open-asks')); } });
  // «Путь» in my profile: a short summary of the good things, sent when it changes (at most every 10 minutes).
  const pathOn = usePathReady();
  useEffect(() => {
    if (!pathOn) return;
    const t = setTimeout(() => { syncPath(state, today); }, 4000);
    return () => clearTimeout(t);
  }, [pathOn, state, today]);
  // Sections are drawn anew when a tab inside is asked for, so an open goal or chat gives way and the section takes that tab.
  const [voiceN, setVoiceN] = useState(0);
  const go = (t: GoTo) => {
    window.scrollTo(0, 0);
    askTab(t.in);
    if (t.in) { setVoiceN((n) => n + 1); setGoalOpen(null); setReviewOpen(t.in[1] === 'review'); }
    if ('tab' in t) { if (t.tab === 'profile') setProfileStart((x) => ({ p: 'main', n: x.n + 1 })); setTab(t.tab); return; }
    if ('practice' in t) { setPracticeStart((x) => ({ n: x.n + 1, mode: t.practice, ref: t.ref })); setTab('practice'); return; }
    if ('profile' in t) { setProfileStart((x) => ({ p: t.profile, n: x.n + 1 })); setTab('profile'); return; }
    if ('add' in t) { setTab('today'); setSheet({ anchor: current }); return; }
    if ('ramadan' in t) { setRamadan('auto'); return; }
    if ('safar' in t) { setSafar(true); return; }
    if ('path' in t) { setPathOpen({ v: 'list' }); return; }
    if ('assistant' in t) { setAiOpen(true); return; }
    if ('explain' in t) { openExplain(t.explain, 'tip'); return; }
    if ('find' in t) { setTab('circle'); openFind(t.find); return; }
    if ('nick' in t) { void nickMissing().then((x) => { if (x) { track('nick', 'ask_ai'); openNick('ai'); } else go({ profile: 'me' }); }); return; }
    if ('open' in t) { if (t.open === 'halal') setHalal('cam'); else if (t.open === 'khutba') setKhutba(true); else if (t.open === 'quit') setQuitOpen({}); else if (t.open === 'sira') location.href = `${LANG === 'en' ? '/en' : ''}/sira`; else setQiblaOpen(t.open); return; }
    if ('muhasaba' in t) { setTab('today'); setTimeout(() => document.querySelector('.muhasaba')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); }
  };
  // «Хадиджа, открой сервисы»: whatever lies over the tabs gives way to what she opens.
  const uncover = () => { setGoalOpen(null); setReviewOpen(false); setPathOpen(null); setAiOpen(false); setSheet(null); setPeek(false); setQuitOpen(null); setRamadan(false); setSafar(false); setKhutba(false); setHalal(''); setQiblaOpen(null); };
  const voiceGo = (t: GoTo) => { setVoiceN((n) => n + 1); uncover(); if ('tab' in t) setPracticeStart((x) => ({ n: x.n + 1 })); go(t); };
  // «Наставник» (30.12.2026): «Открыть» in its plan goes to the place, the line inside a service opens the plan.
  const mGo = useRef(voiceGo); mGo.current = voiceGo;
  // «Работа» and its chat in «Круг» open each other (src/jobsChat.ts)
  useEffect(() => {
    const jobs = () => mGo.current({ practice: 'jobs' }), chat = () => { mGo.current({ tab: 'circle' }); window.dispatchEvent(new Event('lm-open-asks')); };
    const circle = () => { if (!document.querySelector('.cf-feed, .wa-list, .jcx')) mGo.current({ tab: 'circle' }); };
    window.addEventListener('lm-jobs-open', jobs); window.addEventListener('lm-jobscircle-open', circle); window.addEventListener('lm-jobchat-open', chat);
    return () => { window.removeEventListener('lm-jobs-open', jobs); window.removeEventListener('lm-jobscircle-open', circle); window.removeEventListener('lm-jobchat-open', chat); };
  }, []);
  useEffect(() => {
    const go1 = (e: Event) => { const p = placeOf(String((e as CustomEvent<string>).detail)); if (p) mGo.current(p); };
    const open1 = (e: Event) => { e.preventDefault(); mGo.current({ practice: 'mentor' }); };
    window.addEventListener('lm-mentor-go', go1); window.addEventListener('lm-mentor-open', open1);
    return () => { window.removeEventListener('lm-mentor-go', go1); window.removeEventListener('lm-mentor-open', open1); };
  }, []);
  // A task done in its service gets its tick by itself; coming back from /sira counts too.
  const [mtNote, setMtNote] = useState<{ t: string; s: string } | null>(null);
  const [mtLook, setMtLook] = useState(0);
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') setMtLook((n) => n + 1); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useEffect(() => {
    const r = autoTicks(state, today);
    if (!r) return;
    update((s) => { const x = autoTicks(s, today); return x ? { ...s, mentor: x.m } : s; });
    if (!r.got.length || document.querySelector('.mnt')) return;
    const x = stripOf(r.m, r.got[0].dir, today);
    setMtNote({ t: r.got.map((g) => (g.dir === 'quit' || g.dir === 'nikah' ? '' : g.t)).filter(Boolean).join('; '), s: x?.next ?? '' });
  }, [state, today, mtLook]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!mtNote) return; const t = setTimeout(() => setMtNote(null), 6000); return () => clearTimeout(t); }, [mtNote]);
  // «Открой чат с Кариной», «напиши Карине»: that very chat.
  const voiceChat = (code: string) => {
    if (tab === 'circle' && shown.code === code) { uncover(); return true; }
    try { sessionStorage.setItem('lm.chat', code); } catch { /* */ }
    if (currentCircle()?.code !== code) switchCircle(code); else voiceGo({ tab: 'circle' });
    return true;
  };
  // A tap on a reminder notification opens /app/?go=pings (Мои напоминания) or ?go=plans&pl=…&do=…&d=… (a plan,
  // with «Сделано», «Через час», «Завтра» from the notification buttons). Also when the app is already open.
  useEffect(() => {
    const handle = (href: string) => {
      const u = new URL(href, location.origin);
      if (openPostParam(u.searchParams.get('post'))) return true; // a like or a comment: the post over whatever is open
      const g = u.searchParams.get('go');
      // Which notification brought the person back (numbers for Штаб → Аналитика).
      const from = u.searchParams.get('from');
      if (from && /^(tg_|mail_)?(prayer|habits|azkar|tip|friday|back2|back7|circle|month|ramadan|welcome)$/.test(from)) track('push', `tap_${from}`);
      if (g === 'to') { const k = u.searchParams.get('s') || '', t = TIP_GO[k]; if (k === 'ramadan_nights') askTab(['ramadan', 'nights']); if (t) go(t); return true; }
      // «Тимур зовёт тебя в круг»: the list of circles, the invitation is on top of it.
      if (g === 'invites') { refreshInvites(true); go({ tab: 'circle' }); window.dispatchEvent(new Event('lm-open-asks')); return true; }
      // «Ты проверенная учительница» → «Создать круг для учениц» (MhNotice.tsx, Teacher.tsx)
      if (g === 'teach') { go({ tab: 'circle' }); askTeachCircle(); return true; }
      if (g === 'jobchat') { openJobChat(); return true; }
      if (g === 'jobscircle') { openJobsCircle(u.searchParams.get('talk') ? -1 : 0); return true; }
      if (g === 'jobs') { go({ practice: 'jobs' }); return true; }
      if (g === 'remind') { go({ profile: 'remind' }); return true; }
      if (g === 'privacy') { go({ profile: 'privacy' }); return true; }
      if (g === 'days') { go({ profile: 'days' }); return true; }
      if (g === 'workouts') { go({ practice: 'workout' }); return true; }
      if (g === 'ai') { setAiOpen(true); return true; }
      // A push from «Хаким» opens «Для владельца» (the Hakim tab is the first one).
      // «Оплаты» moved from Хаким to Хазин (06.12.2026): old pushes ?go=hakim&tab=pay open Хазин → Расходы.
      if (g === 'hakim') { try { if (u.searchParams.get('tab') === 'pay') { sessionStorage.setItem('lm.admTab', 'khazin'); sessionStorage.setItem('lm.kzView', 'spend'); } } catch { /* */ } go({ profile: 'admin' }); return true; }
      // Хадиджа (07.12): her digest and urgent pushes open «Штаб» → «Решить».
      if (g === 'hq') { go({ profile: 'admin' }); return true; }
      if (g === 'khazin') { try { sessionStorage.setItem('lm.admTab', 'khazin'); const t = u.searchParams.get('tab'); if (t) sessionStorage.setItem('lm.kzView', t); } catch { /* */ } go({ profile: 'admin' }); return true; }
      // «Pro заканчивается» letter from Хазин: straight to «Мой тариф».
      if (g === 'pro') { go({ profile: 'pro' }); return true; }
      // «Амин» (почта): his push, or the way back from Zoho after «Разрешить» (?go=amin&amin=ok|plan|…).
      if (g === 'amin') { try { sessionStorage.setItem('lm.admTab', 'amin'); const r = u.searchParams.get('amin'); if (r) sessionStorage.setItem('lm.aminRes', r); } catch { /* */ } go({ profile: 'admin' }); return true; }
      // «Хабар» (новости уммы): his push «принёс новости» / «Умма за день».
      if (g === 'khabar') { try { sessionStorage.setItem('lm.admTab', 'khabar'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      if (g === 'bashir') { try { sessionStorage.setItem('lm.admTab', 'bashir'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      // «Сафир» (соцсети): his push, or the way back from Google / Instagram after «Разрешить» (?go=safir&safir=yt-ok|ig-denied|…).
      if (g === 'safir') { try { sessionStorage.setItem('lm.admTab', 'safir'); const r = u.searchParams.get('safir'); if (r) sessionStorage.setItem('lm.safirRes', r); const t = u.searchParams.get('tab'); if (t) sessionStorage.setItem('lm.sfTab', t); } catch { /* */ } go({ profile: 'admin' }); return true; }
      // «Рашид» (SEO и GEO): his notes through Хадиджа; ?go=rashid&tab=geo opens a tab of his room.
      // «Мухтасиб» (модератор): his notes through Хадиджа.
      if (g === 'muallim') { try { sessionStorage.setItem('lm.admTab', 'muallim'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      if (g === 'kutubi') { try { sessionStorage.setItem('lm.admTab', 'kutubi'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      if (g === 'muhtasib' || g === 'muhtasib_nk') { try { sessionStorage.setItem('lm.admTab', 'muhtasib'); if (g === 'muhtasib_nk') sessionStorage.setItem('lm.mhTab', 'nk'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      if (g === 'rashid') { try { sessionStorage.setItem('lm.admTab', 'rashid'); const t = u.searchParams.get('tab'); if (t) sessionStorage.setItem('lm.rsTab', t); } catch { /* */ } go({ profile: 'admin' }); return true; }
      if (g === 'katiba') { try { sessionStorage.setItem('lm.admTab', 'katiba'); if (u.searchParams.get('blog')) sessionStorage.setItem('lm.ktView', 'blog'); if (u.searchParams.get('jobs')) sessionStorage.setItem('lm.ktView', 'jobs'); } catch { /* */ } go({ profile: 'admin' }); return true; }
      // Никах (мини-приложение, 13.12): its pushes open «Профиль → Никах»; ?room=<id> opens that room.
      if (g === 'nikah') { try { const r = u.searchParams.get('room'); if (r) sessionStorage.setItem('lm.nkRoom', r); } catch { /* */ } go({ profile: 'nikah' }); return true; }
      if (g === 'sadaqa' || g === 'tasbih' || g === 'focus') { go({ practice: g }); return true; }
      // the links of Сафир's posts in groups to the services without a page of their own
      if (g === 'safar') { go({ safar: true }); return true; }
      if (g === 'quit') { go({ open: 'quit' }); return true; }
      if (g === 'books') { go({ practice: 'books' }); return true; }
      // «Наставник» (src/mentor.ts): its morning plan and evening question.
      if (g === 'mentor') { go({ practice: 'mentor' }); return true; }
      // «В приложение» from the Штаб (/hq): back to the Profile, where the «Штаб» button is.
      if (g === 'me') { go({ tab: 'profile' }); return true; }
      // «Детские игры» (components/KidsGames.tsx): a link to them, the button in the older invitations.
      if (g === 'games') { go({ practice: 'games' }); return true; }
      // the sign-in asked for inside Telegram goes on here, in the real browser (public/tg-bar.js)
      if (g === 'login') { if (!authMe()) void askEmail('back'); return true; }
      if (g === 'services') { go({ tab: 'services' }); return true; }
      // a friend's link to a service (/s/<id>, api/_svc.js svcGo): its page in «Сервисы»
      if (g === 'svc') { const s = u.searchParams.get('s') || ''; if (Object.prototype.hasOwnProperty.call(META, s)) askSvc(s); setPracticeStart((x) => ({ n: x.n + 1 })); go({ tab: 'services' }); return true; }
      if (g === 'cpay') { const s = u.searchParams.get('s') || ''; if (/^[0-9a-f-]{36}$/.test(s)) setCpay(s); return true; }
      if (g !== 'pings' && g !== 'ideas' && g !== 'plans' && g !== 'cycle') return false;
      if (g === 'plans') setPlanStart({ plan: u.searchParams.get('pl') || undefined, act: u.searchParams.get('do') || undefined, day: u.searchParams.get('d') || undefined });
      go({ profile: g });
      return true;
    };
    try {
      if (!new URL(location.href).searchParams.has('post') && (handle(location.href) || new URL(location.href).searchParams.has('from'))) { const u = new URL(location.href); ['go', 'pl', 'do', 'd', 'amin', 's', 'room', 'from', 'via', ...(authMe() ? ['ask'] : [])].forEach((k) => u.searchParams.delete(k)); history.replaceState(null, '', u.toString()); }
    } catch { /* */ }
    const onMsg = (e: MessageEvent) => { try { if (e.data?.type === 'open') handle(e.data.url); } catch { /* */ } };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  usePlansCloud(state, update);

  // Tariff: 7 days of Pro from the first day, then Free «по 3». Re-check the limits when the plan changes,
  // show the reminder sheets on day 5, day 7 and day 8, and open the Pro screen from anywhere.
  const plan = usePlan();
  // Gold numbers on Practice and Goals: what is planned for today and not started yet.
  const planN = useMemo(() => dayPlan(state, today).length, [state, today]);
  const goalsN = useMemo(() => goalsWaiting(state, today).length, [state, today]);
  const isOwner = useIsAdmin(); // marks the owner, who never sees a tariff
  const hqOn = isOwner || inTeamCached();
  const [planSheet, setPlanSheet] = useState<5 | 7 | 8 | null>(null);
  useEffect(() => { update((s) => s); }, [plan.pro]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = dueSheet(); if (k && k !== planSheet) setPlanSheet(k); }, [plan.day, plan.trial, plan.early]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = () => { setPlanSheet(null); go({ profile: 'pro' }); window.scrollTo(0, 0); };
    window.addEventListener(PRO_EVENT, f);
    return () => window.removeEventListener(PRO_EVENT, f);
  });

  // «Новый путь»: the card on Today, the prayer the teacher opens with, and lesson buttons that lead elsewhere.
  const npOn = Boolean(npOf(state).on);
  const ws = windowState(times, now);
  const teachA: Anchor = ws.current ?? ws.next ?? 'fajr';
  const choice = !state.settings.path && active.length === 0 ? <PathChoice state={state} update={update} today={today} /> : null;
  const onbOver = onb === 'done' || onb === 'skip';
  const pathCard = npOn ? <PathToday state={state} update={update} today={today} prayer={teachA} />
    : awaited && onb === '' ? null : onbFor ? <><OnboardCard state={state} update={update} times={times} today={today} onGo={(t) => (t === 'circle' ? go({ tab: 'circle' }) : t === 'privacy' ? go({ profile: 'privacy' }) : setAiOpen(true))} />{onbOver && choice}</>
    : choice;
  const pathGo = (g: OutGo) => {
    setPathOpen(null);
    if (g === 'qibla' || g === 'mosques') { setQiblaOpen(g); return; }
    if (g === 'azkar' || g === 'quran') { setPracticeStart((x) => ({ n: x.n + 1, mode: g })); setTab('practice'); window.scrollTo(0, 0); return; }
    if (g === 'circle') { setTab('circle'); window.scrollTo(0, 0); return; }
    setTab('today'); setSheet({ anchor: current });
  };

  // «Умра» in the bottom bar while an umrah is ahead; gone once it is made.
  const umTab = umrahTabOn(state, umrah, Boolean(uCall && !uCall.answered), today);
  const tabs = NAV;
  const svcView = tab === 'services' || (tab === 'practice' && SVC_MODES.has(practiceStart.mode ?? ''));
  const shownTab: Tab = svcView || tab === 'umrah' ? 'services' : tab;
  const myName = state.settings.name.trim() || consentCloudMe()?.name || signupName() || authMe()?.name || _t("Друг");
  const openMe = () => { setBack(shownTab === 'profile' ? 'today' : shownTab); setProfileStart((x) => ({ p: 'main', n: x.n + 1 })); setTab('profile'); window.scrollTo(0, 0); };
  // «Ты зарегистрирован» (06.12): a tap on the photo first shows the account status (guest / registered), Profile is one tap further.
  const [peek, setPeek] = useState(false);
  const openPeek = () => (/claude|anthropic/.test(location.hostname) ? openMe() : setPeek(true));
  const me = <MeBtn name={myName} onOpen={openPeek} />;
  useEffect(() => { if (tab === 'umrah' && !umTab) setTab('today'); }, [tab, umTab]);

  const nextUp = state.habits.find((h) => h.status === 'active' && h.anchor === current && !state.log[today]?.[h.id]);

  // «Ноутбук и планшет» (07.12.2026): the same app, only the layout changes. Menu on the left from 700px,
  // the useful column on the right from 1100px (in Круг only next to «Лента»: a chat needs the room; not in Profile).
  const wide = useWide();
  const [circleRail, setCircleRail] = useState(false);
  const railOn = wide === 'desk' && (tab === 'circle' ? circleRail : tab !== 'profile');
  const appBox = useRef<HTMLDivElement>(null);
  useEffect(() => (wide !== 'phone' && appBox.current ? startDeskCols(appBox.current) : undefined), [wide]);
  const toToday = () => { setTab('today'); window.scrollTo(0, 0); };

  return (
    <div ref={appBox} className={`app${wide !== 'phone' ? ` wide ${wide}` : ''}${railOn ? ' rail-on' : ''}`} data-tab={tab}>
      <main className="screen" data-tab={tab}>
        {tab === 'today' && <UmrahMadeCard state={state} update={update} api={umrah} />}
        {tab === 'today' && (
          <Today state={state} update={update} today={today} now={now} times={times} avatar={<MeBtn name={myName} onOpen={openPeek} light />}
            circleLine={joined && circleToday.length ? { names: circleToday.map((m) => circle.names[m.id]?.name || _t("Участник")), onOpen: () => setTab('circle') } : undefined}
            onEdit={(h) => setSheet({ editing: h, anchor: h.anchor })} onAdd={(a) => setSheet({ anchor: a })} onSafar={() => setSafar(true)} onKhutba={() => setKhutba(true)} onAssistant={state.settings.aiFab === false ? () => setAiOpen(true) : undefined} onQibla={(t) => setQiblaOpen(t)} onRamadan={(t?: unknown) => setRamadan(typeof t === 'string' ? t : 'auto')} onGarden={openGarden} support={support} plan={<TrialDial />}
            onPlans={() => go({ profile: 'plans' })} onQuit={(id) => setQuitOpen({ id, view: 'home' })}
            notes={<><WordCard t={todayTrigger(now, times)} state={state} today={today} /><GiftNudge today={today} /></>}
            quitCheck={<QuitCheck state={state} update={update} today={today} onSlip={(id) => setQuitOpen({ id, view: 'tawba' })} />} firstWeek={npOn || (onbFor && !onbOver) ? null : <FirstWeek state={state} joined={joined} go={go} />} pathCard={pathCard}
            onGoal={(id) => { setGoalOpen(id); setReviewOpen(false); setTab('progress'); }} onReview={() => { setGoalOpen(null); setReviewOpen(true); setTab('progress'); }}
            onPractice={(g) => { setPracticeStart((x) => ({ n: x.n + 1, mode: g })); setTab('practice'); window.scrollTo(0, 0); }} />
        )}
        {(tab === 'circle' || (tab === 'progress' && (goalOpen || reviewOpen))) && <div className="me-bar">{me}</div>}
        {tab === 'circle' && <Hint id="circle" />}
        {tab === 'circle' && (
          <Circle key={voiceN} onRail={setCircleRail} circle={circle} joined={joined} today={today} summary={summary} onCircleGoal={setMyGoal} myAsk={askLive(myAsk, today) ? myAsk : null} onAsk={setMyAsk} ch={myCh} amir={myAmir} onAmir={setMyAmir} shura={myShura} onShura={setMyShura} adv={myAdv} giveAdv={giveAdv} chatUnread={chatUnread} myCC={myCC} onCC={setMyCC} onOpenCourse={(id) => { window.scrollTo(0, 0); setPracticeStart((x) => ({ n: x.n + 1, mode: 'videos', ref: id })); setTab('practice'); }} onNikah={() => go({ profile: 'nikah' })} onJoin={() => circle.join(summary)} onLeave={() => circle.leave()} umrah={umrah} myReady={umrahReady(state)} khatm={khatm} iftar={iftar} state={state} update={update} current={current} />
        )}
        {tab === 'umrah' && <UmrahHub key={umStart} start={umFrom} state={state} update={update} today={today} api={umrah} nameOf={(id) => umrah.names[id] || _t("Участник")} circle={circle} joined={joined} backLabel="Living Muslim" onCircle={() => { setTab('circle'); window.scrollTo(0, 0); }} onExit={() => { setTab(back === 'umrah' ? 'today' : back); window.scrollTo(0, 0); }} />}
        {(tab === 'practice' || tab === 'services') && <Practice onDays={() => go({ profile: 'days' })} view={svcView ? 'services' : undefined} avatar={me} times={times} onQibla={(t) => setQiblaOpen(t ?? 'qibla')} onAsk={(q?: string) => { setAiAsk(typeof q === 'string' ? q : ''); setAiOpen(true); }} umPinned={umTab} umBadge={umAsks.to_me.length} onUmrah={() => { setBack('services'); setUmFrom(umAsks.to_me.length ? 'group' : undefined); setUmStart((n) => n + 1); window.scrollTo(0, 0); setTab('umrah'); }} umrah={umrah} circle={circle} joined={joined} umrahStart={practiceStart.mode === 'umrah' ? (practiceStart.ref === 'group' ? 'group' : 'now') : undefined} key={`${svcView ? 's' : 'p'}${practiceStart.n}`} start={practiceStart.mode ? { mode: practiceStart.mode, ref: practiceStart.ref } : undefined} state={state} update={update} today={today} suggestedId={nextUp?.id} onSafar={() => setSafar(true)} onKhutba={() => setKhutba(true)} onHalal={() => setHalal('cam')} onRamadan={() => { say('ramadan_open'); setRamadan('auto'); }} onQuit={() => setQuitOpen({})} onTab={(t) => { window.scrollTo(0, 0); setTab(t); }} />}
        {tab === 'progress' && (
          <div className="page">
            {!goalOpen && !reviewOpen && <Hint id="goals" />}
            <Goals key={voiceN} avatar={me} state={state} update={update} today={today} openId={goalOpen} setOpenId={setGoalOpen} reviewOpen={reviewOpen} setReviewOpen={setReviewOpen} stats={<Progress state={state} today={today} onOpenGoal={setGoalOpen} />}
              plans={<PlansPage state={state} update={update} today={today} onAsk={() => go({ assistant: true })} />}
              onDo={(st) => { window.scrollTo(0, 0); if (st.action === 'today') { setTab('today'); return; } setPracticeStart((x) => ({ n: x.n + 1, mode: st.action, ref: st.ref })); setTab('practice'); }}
              onCircle={() => { window.scrollTo(0, 0); setTab('circle'); }} />
            {!goalOpen && !reviewOpen && <WordCard t="goals_open" state={state} today={today} />}
          </div>
        )}
        {tab === 'profile' && <button type="button" className="link-btn pro-back me-back" onClick={() => { setTab(back === 'profile' ? 'today' : back); window.scrollTo(0, 0); }}><IcT t={`← ${LABELS[back === 'profile' ? 'today' : back]}`} /></button>}
        {tab === 'profile' && (
          <Profile onGo={go} key={profileStart.n} start={profileStart.p} state={state} update={update} replace={replace} times={times} onEdit={(h) => setSheet({ editing: h, anchor: h.anchor })} />
        )}
      </main>

      {tab === 'today' && (
        <button type="button" className="fab" onClick={() => setSheet({ anchor: current })} aria-label={_t("Добавить привычку")}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M12 5v14M5 12h14" /></svg>
          {_t("Добавить")}
        </button>
      )}

      {!aiOpen && !talk && <AssistantFab state={state} newbie={newbie} facts={{ placeGuess: placeGuess(state), nick: isCloud ? (cachedProfile() ?? undefined)?.nick : undefined }} onGo={go} onOpen={(q) => { setAiAsk(q ?? ''); setAiOpen(true); }} />}

      {railOn && <DeskRail state={state} times={times} now={now} place={place.place} nextUp={nextUp} onStart={() => (nextUp ? toToday() : setSheet({ anchor: current }))} onAsk={() => { setAiAsk(''); setAiOpen(true); }} />}

      <nav className={`nav${tabs.length > 5 ? ' six' : ''}`} aria-label={_t("Разделы")} style={{ '--tabs': tabs.length } as CSSProperties}>
        {wide !== 'phone' && <button type="button" className="nav-logo" onClick={toToday} aria-label="Living Muslim"><LogoMark size={26} /><b>Living Muslim</b></button>}
        {tabs.map((t) => (
          <button key={t} type="button" className={shownTab === t ? 'on' : ''} onPointerDown={() => { try { navigator.vibrate?.(8); } catch { /* */ } }} aria-current={shownTab === t ? 'page' : undefined} aria-label={t === 'circle' && invites.length ? _t("{0}, приглашений: {1}", LABELS[t], invites.length) : undefined} onClick={() => { if (t === 'practice' || t === 'services') { setPracticeStart((x) => ({ n: x.n + 1 })); window.scrollTo(0, 0); } setTab(t); }}>
            <span className="k" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[t]}</svg>{t === 'practice' && planN > 0 && <i className="nav-badge gold">{planN}</i>}{t === 'progress' && goalsN > 0 && <i className="nav-badge gold">{goalsN}</i>}{t === 'services' && umAsks.to_me.length > 0 && <i className="nav-badge gold">{umAsks.to_me.length}</i>}{t === 'circle' && invites.length + chatTotal + cmTotal + jobN > 0 && <i className="nav-badge">{invites.length + chatTotal + cmTotal + jobN > 9 ? '9+' : invites.length + chatTotal + cmTotal + jobN}</i>}</span>
            <small>{LABELS[t]}</small>
          </button>
        ))}
        {tabs.includes(shownTab) && <span className="nav-ind" aria-hidden="true" style={{ '--i': tabs.indexOf(shownTab) } as CSSProperties} />}
        {wide !== 'phone' && (
          <div className="nav-foot">
            {hqOn && <a className="nav-hq" href="/hq"><span className="nav-hq-a" aria-hidden="true">☪</span><small><b>{_t("Штаб")}</b>{_t("команда и помощники")}</small></a>}
            <button type="button" className="nav-ask" onClick={() => { setAiAsk(''); setAiOpen(true); }}><AiFace s={state.settings} size={28} /><small>{wide === 'desk' && tab !== 'circle' ? _t("Спросить помощника") : _t("Помощник")}</small></button>
            <button type="button" className={`nav-me${tab === 'profile' ? ' on' : ''}`} onClick={openMe}><span className="nav-me-a" aria-hidden="true">{(myName.trim()[0] || '·').toUpperCase()}</span><small><b>{myName}</b>{_t("Профиль")}</small></button>
          </div>
        )}
      </nav>

      {isCloud && <CallHost times={times} onChat={(code) => openChatOf.current(code)} />}
      {isCloud && <LessonHost onChat={(code) => openChatOf.current(code)} />}
      {isCloud && <RoomHost onChat={(code) => openChatOf.current(code)} />}
      {isCloud && <SocialHost />}
      {personOn && <PersonHost state={state} update={update} onSeek={() => go({ profile: 'seek' })} />}
      {personOn && <ChatMediaHost state={state} />}
      <WordsLayer state={state} today={today} />
      <EmailHost state={state} today={today} />
      <RemindHost state={state} times={times} now={now} ready={onb === 'done' || onb === 'skip' || !onbFor} set={setSettings} />
      <ConsentHost hasServer={Boolean(authMe() || consentCloudMe())} />
      {/* Мухтасиб (07.12.2026): the reason of a moderation decision and «Не согласен» */}
      <MhNoticeHost />
      {peek && <MePeek state={state} name={myName} onProfile={openMe} onClose={() => setPeek(false)} />}
      <NickHost state={state} inCircle={tab === 'circle'} ready={onb === 'done' || onb === 'skip'} onCircle={() => { setTab('circle'); window.scrollTo(0, 0); }} />
      <ExplainHost state={state} onGo={go} onAsk={(q) => { setAiAsk(q); setAiOpen(true); }} />
      <RewardHost state={state} ready={onb === 'done' || onb === 'skip'} onGo={go} />
      <OpenedNotice state={state} ready={onb === 'done' || onb === 'skip'} />
      <WelcomeHost name={myName} she={state.settings.me === 'f'} s={state.settings} state={state} set={setSettings} />
      <KnowMeHost />
      <EasyInHost ready={onb === 'done' || onb === 'skip' || !onbFor} she={state.settings.me === 'f'} />
      <DataGuard state={saved} today={today} replace={replace} hold={Boolean(backInfo || backMore)} />
      {quitOpen && <QuitScreen state={state} update={update} today={today} start={quitOpen} onClose={() => setQuitOpen(null)} />}
      {ramadan && <Ramadan key={voiceN} state={state} update={update} today={today} start={ramadan === 'auto' ? undefined : (ramadan as 'day')} onClose={() => setRamadan(false)} />}
      {khutba && <Khutba state={state} update={update} today={today} onClose={() => setKhutba(false)} />}
      {halal && <HalalScan madhab={state.settings.madhab} today={today} start={halal} onClose={() => setHalal('')} />}
      {safar && <Safar key={voiceN} state={state} update={update} today={today} at={safarAt} onClose={() => { setSafar(false); setSafarAt(undefined); }} circle={circle} joined={joined} />}
      <PlaceWatch state={state} update={update} today={today} onSafar={(p) => { setSafarAt(p); setSafar(true); }} />
      {cpay && <CryptoSubLink id={cpay} onClose={() => setCpay('')} />}
      {aiOpen && <Assistant talking={Boolean(talk)} onVoice={talk ? undefined : callHer} state={state} topic={document.body.classList.contains('um-on') ? 'umrah' : undefined} question={aiAsk} onClose={() => { setAiOpen(false); setAiAsk(''); }} onSignIn={() => { setAiOpen(false); void askEmail('other'); }} context={(st) => buildContext(st, today, new Date(), times, circle) + (document.body.classList.contains('um-on') ? '\nThe person opened you from the Umrah section of the app: answer about umrah and their trip first.' : '')} apply={(st) => update(() => st)} onGo={(t) => { setAiOpen(false); go(t); }} />}
      {who && !talk && !(onbFor && onb !== 'done' && onb !== 'skip') && <Ears dot={!aiOpen} onCall={setTalk} />}
      {talk && <LiveTalk state={state} start={talk} apply={(st) => update(() => st)} context={(st) => buildContext(st, today, new Date(), times, circle)} about={() => liveAbout(state, times)} onGo={voiceGo} onOpenChat={voiceChat} onChat={() => { setAiAsk(''); setAiOpen(true); }} onEnd={() => setTalk('')} />}
      {adhan.open && <AdhanPlayer key={adhan.open.n} open={adhan.open} s={state.settings} set={setSettings} onClose={adhan.close} />}
      {adhan.toast && <AdhanToast a={adhan.toast} onClose={adhan.closeToast} />}
      {mtNote && (
        <button type="button" className="mn-toast" role="status" onClick={() => { setMtNote(null); voiceGo({ practice: 'mentor' }); }}>
          <span className="mn-av" aria-hidden="true">ن</span><span><b>{_t("Отметил в плане ✓")}</b><small>{[mtNote.t, mtNote.s].filter(Boolean).join(' · ')}</small></span>
        </button>
      )}
      {refNote && (
        <button type="button" className="rf-toast" onClick={() => { setRefNote(null); go({ profile: 'refs' }); }}>
          <span>🤍 {refNote.newsec ? _tj(one(refNote.new) ? "По твоей ссылке ({0}) пришёл ещё {1}" : "По твоей ссылке ({0}) пришли ещё {1}", refSecName(refNote.newsec), `${refNote.new} ${plural(refNote.new, _t("человек"), _t("человека"), _t("человек"))}`) : _tj(one(refNote.new) ? "По твоим ссылкам пришёл ещё {0}" : "По твоим ссылкам пришли ещё {0}", `${refNote.new} ${plural(refNote.new, _t("человек"), _t("человека"), _t("человек"))}`)}</span>
          <small>{_t("Да воздаст тебе Аллах. Подробнее в Профиле ›")}</small>
        </button>
      )}
      {pathOpen && <PathScreen state={state} update={update} today={today} prayer={teachA} start={pathOpen} onClose={() => setPathOpen(null)} onGo={pathGo} />}
      {qiblaOpen && <QiblaScreen state={state} update={update} today={today} start={qiblaOpen} onClose={() => setQiblaOpen(null)} />}

      {backInfo && !sheet && (backInfo.demo || onbOver || !onbFor) && <ComebackSheet state={state} update={update} today={today} info={backInfo} onClose={() => setBackInfo(null)} />}
      {!backInfo && backMore && backMoreOff !== backMore.id + today && tab === 'today' && !sheet && !planSheet && (
        <ComebackMore state={state} update={update} today={today} habit={backMore} onClose={() => setBackMoreOff(backMore.id + today)} />
      )}
      {planSheet && !sheet && !backInfo && <PlanSheet k={planSheet} state={state} today={today} onClose={() => setPlanSheet(null)} />}

      {sheet && (
        <HabitSheet
          key={sheet.editing?.id ?? 'new'}
          state={state}
          editing={sheet.editing}
          defaultAnchor={sheet.anchor}
          onSave={save}
          onDelete={(id) => { update((s) => ({ ...s, habits: s.habits.map((h) => (h.id === id ? { ...h, status: 'archived' } : h)) })); setSheet(null); }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
