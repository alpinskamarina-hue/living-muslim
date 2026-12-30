import { MentorStrip } from './MentorStrip';
import { Hint } from './Guide';
import { Ic, IcT } from './LIcon';
import { currentTheme } from '../theme';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shareCard } from '../share';
import { svcUrl } from './SvcShare';
import type { AppState, UmrahState } from '../types';
import { askedTab } from '../askedTab';
import type { UmrahApi } from '../umrahCircle';
import { IHRAM_RULES, PREP, STEPS, type Step } from '../umrah/guide';
import { AskAi, DuaList, StepView, umrahOf } from './Umrah';
import { UmrahTrips } from './UmrahTrips';
import { CircleChat } from './CircleChat';
import { useChat } from '../chat';
import type { CircleApi } from '../circle';
import { isCloud, currentCircle, inviteLink, nicksReady, myCircles, switchCircle } from '../cloud';
import { InviteByNick } from './Nick';
import { QiblaScreen } from './Mosques';
import { MiqatView } from './Miqat';
import { UmrahSavings } from './UmrahSavings';
import { UmrahLive } from './UmrahLive';
import { TalbiyaLearn, TALBIYA_LINES, WalkPlan } from './UmrahPrep';
import { LeaveForPrayer, LostCard, OnSiteSetup } from './UmrahOnSite';
import { Diary, FortyDays, StoryButton, YearAgo } from './UmrahAfter';
import { Badal, MadinahGuide, WhenToGo } from './UmrahExtra';
import { pathModel, umrahReady, HEART, DEED_STEP } from '../umrah/path';
import { openTasks, programDay, streakOf, weekOf, STEP_DUE, PROGRAM_DAYS, type DayTask } from '../umrah/program';
import { UmrahBook } from './UmrahBook';
import { PassCard, UmrahPlan } from './UmrahPlan';
import { RollCall, DayPlan, activeRoll } from './UmrahDash';
import { UmrahDocs } from './UmrahDocs';
import { umrahCall } from './UmrahBanner';
import { AsksToMe, OpenGroups, OpenSwitch, useOpenList } from './UmrahOpen';
import { GuidesPane } from './UmrahGuides';
import { useGuides } from '../guides';
import { openMine, useUmrahAsks } from '../umrahOpen';
import { GroupRadar, useStopSharingAfter } from './UmrahGroup';
import { plural } from '../dates';
import { UMRAH_VIDEOS, embed, mins } from '../umrah/videos';
import { _t, _tj, LANG } from '../i18n';

type PView = 'mine' | 'guides' | 'open';

// One place for the whole umrah: what matters today, the heart, my duas, the rites and the trip.
// Both Practice and the Circle open this screen.

export type HubTab = 'now' | 'heart' | 'duas' | 'rites' | 'trip' | 'group';

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  today: string;
  api: UmrahApi;
  nameOf: (id: string) => string;
  onExit: () => void;
  backLabel: string;
  start?: HubTab;
  /** The Circle, for the trip chat and the faces. */
  circle?: CircleApi;
  joined?: boolean;
  /** Opens the Circle tab (a group trip lives there). */
  onCircle?: () => void;
}

const patch = (s: AppState, p: Partial<UmrahState>): AppState => ({ ...s, umrah: { ...umrahOf(s), ...p } });
const diff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const dLabel = (d: string) => { const [, m, day] = d.split('-').map(Number); return `${day} ${[_t("янв"), _t("фев"), _t("мар"), _t("апр"), _t("мая"), _t("июн"), _t("июл"), _t("авг"), _t("сен"), _t("окт"), _t("ноя"), _t("дек")][m - 1]}`; };

export function UmrahHub({ state, update, today, api: rawApi, nameOf, onExit, backLabel, start, circle, joined, onCircle }: Props) {
  const openCircle = onCircle ?? (() => { location.assign('/app/?tab=circle'); });
  const [step, setStep] = useState<Step | null>(null);
  const [miqat, setMiqat] = useState(false);
  const [lost, setLost] = useState(false);
  const [qibla, setQibla] = useState(false);
  const [diary, setDiary] = useState(false);
  const [inviting, setInviting] = useState<'' | 'sheet' | 'nick'>('');
  const [stepI, setStepI] = useState(0);
  const [umOpen] = useState(() => { try { const v = sessionStorage.getItem('lm.umOpen') ?? ''; sessionStorage.removeItem('lm.umOpen'); return v; } catch { return ''; } });
  const [peopleView, setPeopleView] = useState<PView>(umOpen === 'guides' || umOpen === 'become' ? 'guides' : umOpen ? 'open' : 'mine');
  const u = umrahOf(state);
  const { me, trips, rsvp, duas } = rawApi;

  // Travel days: the chosen dates of the group trip I am going on, else my own.
  const myTrips = me ? Object.entries(rsvp[me] ?? {}).filter(([h, r]) => r.s === 'go' && trips[h]).map(([h]) => h) : [];
  const groupDates = myTrips.map((h) => trips[h].dates?.find((d) => d.id === trips[h].chosen)).find(Boolean);
  const from = groupDates?.from ?? u.from;
  const to = groupDates?.to ?? u.to;
  const left = from ? diff(today, from) : null;
  // What the dates say; the person's own choice (u.stage) wins: the calendar never puts anyone in Makkah by itself.
  const datePhase = !from ? 'none' : left! > 30 ? 'far' : left! > 6 ? 'month' : left! > 0 ? 'week' : to && diff(today, to) >= 0 ? 'there' : to && diff(to, today) <= 40 ? 'after' : 'done';
  const phase: 'none' | 'far' | 'month' | 'week' | 'there' | 'after' | 'done' =
    u.stage === 'there' ? 'there'
    : u.stage === 'after' ? (datePhase === 'done' ? 'done' : 'after')
    : datePhase === 'there' || datePhase === 'after' || datePhase === 'done' ? (from ? 'week' : 'none') : datePhase;
  const onSite = phase === 'there';
  // The dates and the choice disagree: ask once on the screen, never switch by itself.
  const stageAsk: 'there' | 'after' | null = u.stage === 'there' ? (datePhase === 'after' || datePhase === 'done' ? 'after' : null)
    : u.stage === 'after' ? null : datePhase === 'there' ? 'there' : datePhase === 'after' ? 'after' : null;
  const setStage = (st: UmrahState['stage']) => update((s) => {
    const cur = umrahOf(s);
    const p: Partial<UmrahState> = { stage: st };
    if (st === 'prep' && !cur.began) p.began = today;
    if (st === 'after' && !cur.returned) p.returned = cur.to && cur.to <= today ? cur.to : today;
    if (st !== 'after' && cur.returned) p.returned = undefined;
    return patch(s, p);
  });
  // The segment on top: the person says where they are; the screen follows at once.
  const pickStage = (st: NonNullable<UmrahState['stage']>) => {
    setStage(st);
    if (st === 'prep' && !mode && !groupHost) setMode('dream');
    if (st !== 'prep' && !mode && !groupHost) setMode('solo');
    go(st === 'there' ? 'rite' : 'today');
  };
  // «Я ещё не еду»: back to preparing with clean dates (group dates come back from the group by themselves).
  const notGoingYet = () => { update((s) => patch(s, { stage: 'prep', from: undefined, to: undefined, ihram: undefined })); go('path'); setStepI(1); setTab('step'); };
  // «Планирую снова»: a new trip from the start, the rite counters at zero.
  const planAgain = () => { update((s) => patch(s, { stage: 'prep', from: undefined, to: undefined, tawaf: 0, saee: 0, ihram: undefined, asked: [], returned: undefined, began: today, days: [] })); go('today'); };

  const [asked] = useState(() => askedTab<UTab | 'rites'>('umrah'));
  const [tab, setTab] = useState<UTab>(() => (asked === 'rites' ? (onSite ? 'rite' : 'know') : asked ? asked : start === 'group' ? 'people' : start === 'duas' ? 'duas' : start === 'heart' ? 'know' : start === 'rites' ? (onSite ? 'rite' : 'know') : onSite ? 'rite' : 'today'));
  const gProbe = useGuides(isCloud && tab === 'step');
  const go = (t: UTab) => { setTab(t); setKn(null); window.scrollTo(0, 0); };
  // «Знания»: one screen of tiles; a tile opens its own page.
  const [kn, setKn] = useState<KnPage | null>(() => (start === 'heart' ? 'heart' : (start === 'rites' || asked === 'rites') && !onSite ? 'rites' : null));
  const openKn = (k: KnPage) => { setKn(k); window.scrollTo(0, 0); };

  // Light or dark like the whole app (auto follows the phone); the moon/sun switches it for the whole app.
  // On site the screen is always dark: large keys, less light at night in the Haram.
  const dark = currentTheme() === 'dark' || onSite;
  const flipTheme = () => update((s) => ({ ...s, settings: { ...s.settings, theme: dark ? 'light' : 'dark' } }));

  // The umrah is its own app: the main tabs hide while it is open.
  useEffect(() => {
    document.body.classList.add('um-on');
    return () => document.body.classList.remove('um-on', 'um-dark');
  }, []);
  useEffect(() => { document.body.classList.toggle('um-dark', dark); }, [dark]);

  // The trip I look at in «Группа»: the one I go on, else one I answered, else the newest.
  const answered = me ? Object.keys(rsvp[me] ?? {}).filter((h) => trips[h]) : [];
  const newest = Object.keys(trips).sort((a, b) => (trips[b].created ?? '').localeCompare(trips[a].created ?? ''));
  // Opened from a call («Насим зовёт тебя на умру»): show that trip.
  const [pick, setPick] = useState<string | null>(() => { try { const h = sessionStorage.getItem('lm.umHost'); sessionStorage.removeItem('lm.umHost'); return h; } catch { return null; } });
  const tripHost = (pick && trips[pick] ? pick : null) ?? myTrips[0] ?? answered[0] ?? newest[0] ?? null;

  // The trip chat: a branch of the Circle chat, so it needs the Circle and the chat server.
  const chatCode = isCloud && joined && circle?.me ? currentCircle()?.code : undefined;
  const chat = useChat(chatCode, tab === 'people');
  const chatOn = Boolean(chat.ready && chatCode && me);
  const emit = (host: string, text: string) => { if (chatOn) chat.send(text, { tr: host }, 'event'); };

  // Everything people do on the trip also lands in its chat: «Юсуф: еду», «Али купил билет», the dates, the amir, tasks done.
  const api: UmrahApi = useMemo(() => ({
    ...rawApi,
    respond: (host, p) => {
      const cur = me ? rawApi.rsvp[me]?.[host] : undefined;
      if (p.s && p.s !== cur?.s) emit(host, p.s === 'go' ? _t("едет") : p.s === 'maybe' ? _t("пока думает") : _t("в этот раз не едет"));
      if (p.bought && !cur?.bought) emit(host, _t("купил билет ✈"));
      const t = rawApi.trips[host]?.tasks ?? [];
      for (const id of p.done ?? []) if (!cur?.done?.includes(id)) { const x = t.find((y) => y.id === id); if (x) emit(host, _t("выполнил задачу: «{0}» ✓", x.text)); }
      return rawApi.respond(host, p);
    },
    saveTrip: (tr) => {
      const old = me ? rawApi.trips[me] : undefined;
      if (me && old) {
        if (tr.chosen && tr.chosen !== old.chosen) { const d = tr.dates?.find((x) => x.id === tr.chosen); if (d) emit(me, _t("выбрал даты: {0} – {1} ✈", dLabel(d.from), dLabel(d.to))); }
        if (tr.amir && tr.amir !== old.amir) emit(me, _t("назначил амира группы: {0}", nameOf(tr.amir)));
      }
      return rawApi.saveTrip(tr);
    },
  }), [rawApi, me, chatOn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Just made an umrah circle: make its trip once the circle is connected, then offer «Позвать» right away.
  useEffect(() => {
    if (!rawApi.ready || !me) return;
    let n: { title: string; month: string } | null = null;
    try { n = JSON.parse(sessionStorage.getItem('lm.umNew') || 'null'); } catch { /* */ }
    if (!n) return;
    try { sessionStorage.removeItem('lm.umNew'); } catch { /* */ }
    if (!rawApi.trips[me]) rawApi.saveTrip({ title: n.title || _t("Умра с братьями"), month: n.month, city: '', tasks: [], created: new Date().toISOString() });
    rawApi.respond(me, { s: 'go', ready: umrahReady(state) });
    setPick(me); setTab('path'); setInviting('sheet');
  }, [rawApi.ready, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const setMode = (m: UmrahState['mode']) => update((s) => patch(s, { mode: m }));
  const togglePrep = (id: string) => update((s) => patch(s, { prep: umrahOf(s).prep.includes(id) ? umrahOf(s).prep.filter((x) => x !== id) : [...umrahOf(s).prep, id] }));

  // Requests for dua from the Circle for the trips I am going on.
  const asks = Object.entries(duas).flatMap(([who, m]) => myTrips.flatMap((h) => (m?.[h] ?? []).map((text, i) => ({ key: `${who}:${h}:${i}`, who, text }))));
  // While in Makkah, ticked requests are shared back, so the person who asked learns it was made.
  const askedKey = (u.asked ?? []).join(',');
  // The group trip on «Сейчас»: one I go on, else the one I am gathering myself even before I pressed «Еду».
  const groupHost: string | undefined = myTrips[0] ?? (me && trips[me] ? me : undefined);
  const groupMembers = groupHost ? [...new Set([groupHost, ...Object.entries(rsvp).filter(([, r]) => r[groupHost]?.s === 'go').map(([id]) => id)])] : [];
  useStopSharingAfter(state, update, rawApi, onSite);
  useEffect(() => {
    if (!onSite || !me) return;
    for (const h of myTrips) {
      const made = (u.asked ?? []).filter((k) => k.split(':')[1] === h).sort();
      const cur = [...(rsvp[me]?.[h]?.made ?? [])].sort();
      if (made.join(',') !== cur.join(',')) rawApi.respond(h, { made });
    }
  }, [askedKey, phase, me, myTrips.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleAsk = (k: string) => update((s) => { const a = umrahOf(s).asked ?? []; return patch(s, { asked: a.includes(k) ? a.filter((x) => x !== k) : [...a, k] }); });

  // «Моя умра»: one path for every way of going, one readiness number.
  const goingIds = groupHost ? groupMembers.filter((id) => rsvp[id]?.[groupHost]?.s === 'go' || id === groupHost) : [];
  const model = pathModel(state, groupHost ? { api: rawApi, host: groupHost, going: goingIds } : null);
  const mode = model.mode;
  const away = !groupHost && u.tripAt && u.tripAt.code !== chatCode && myCircles().some((c) => c.code === u.tripAt!.code) ? u.tripAt : null;

  // The one number lives in the state (Goals, Practice) and in my answer to each trip (the group sees it);
  // the group's chosen dates become my dates, so the Profile and the countdowns read the same days.
  useEffect(() => {
    const p: Partial<UmrahState> = {};
    if (u.ready !== model.ready && !away) p.ready = model.ready;
    if (groupDates && (u.from !== groupDates.from || u.to !== groupDates.to)) { p.from = groupDates.from; p.to = groupDates.to; }
    if (groupHost && chatCode && u.tripAt?.code !== chatCode) p.tripAt = { code: chatCode, title: currentCircle()?.title ?? '' };
    if (Object.keys(p).length) update((s) => patch(s, p));
    if (me) for (const h of myTrips) if (rsvp[me]?.[h]?.ready !== model.ready) rawApi.respond(h, { ready: model.ready });
  }, [model.ready, groupDates?.from, groupDates?.to, me, myTrips.join(','), groupHost, chatCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // My trip lives in another of my circles: one tap opens it there.
  const awayCard = away ? (
    <button type="button" className="um-card mp-away" onClick={() => switchCircle(away.code, '/app/?umrah')}>
      <b><Ic e="🕋" cls="lead" />{_t("Моя поездка")}</b><small>{_tj("в круге «{0}» · открыть ›", away.title || _t("Круг"))}</small>
    </button>
  ) : null;

  const vCourse = UMRAH_VIDEOS.find((x) => x.lang === (u.vlang ?? LANG)) ?? UMRAH_VIDEOS[0];
  const tAll = TALBIYA_LINES.length;
  // The programme: one small task a day, the most pressing first; a tick on the card or a done item marks the day.
  const tasks = openTasks({ u, model, lessons: vCourse.lessons, talbiyaAll: tAll });
  const task: DayTask | undefined = tasks[0];
  const days = u.days ?? [];
  const dayDone = days.includes(today);
  const markDay = () => update((s) => { const d = umrahOf(s).days ?? []; return d.includes(today) ? s : patch(s, { days: [...d, today] }); });
  const taskIds = tasks.map((x) => x.id).join(',');
  const lastTask = useRef<string | null>(null);
  useEffect(() => {
    if (lastTask.current && !tasks.some((x) => x.id === lastTask.current) && !dayDone && !onSite) markDay();
    lastTask.current = task?.id ?? null;
  }, [taskIds]); // eslint-disable-line react-hooks/exhaustive-deps

  if (step) return <div className={`um-app${dark ? ' um-dk' : ''}`}><StepView step={step} state={state} update={update} asks={asks.map((a) => ({ ...a, who: nameOf(a.who) }))} onBack={() => setStep(null)}
    onNext={() => { const i = STEPS.findIndex((x) => x.id === step.id); setStep(STEPS[i + 1] ?? null); }} /></div>;
  // SOS and Qibla are full-screen cards; they must sit inside .um-app, or the umrah CSS hides them.
  if (lost) return <div className="um-app"><LostCard state={state} onClose={() => setLost(false)} /></div>;
  if (miqat) return <div className={`um-app${dark ? ' um-dk' : ''}`}><MiqatView state={state} update={update} onBack={() => setMiqat(false)} /></div>;
  // The call to a trip: a mark the person sees in the Circle and on Today (a second tap the same day must not take it back),
  // and a line in the circle's main chat that brings a notification and an unread mark, even if another circle is open.
  const callTo = (uid: string, name: string, host: string | null = tripHost) => {
    const mine = (me && circle?.reacts[me]) || {};
    if (!(mine[`u:${uid}`]?.e === '🕋' && mine[`u:${uid}`].day === today)) circle?.react(`u:${uid}`, '🕋', today);
    if (chatOn && host) chat.send(_tj("🕋 Зовёт на умру «{0}»: {1}", trips[host]?.title ?? _t("Умра"), name || _t("Участник")), { um: host, to: uid }, 'event');
  };
  if (inviting === 'nick' && chatCode) {
    const t = tripHost ? trips[tripHost] : null;
    const url = inviteLink(chatCode, { umrah: 'group' });
    const mine = (me && circle?.reacts[me]) || {};
    const called = Object.keys(mine).filter((k) => k.startsWith('u:') && diff(mine[k].day, today) <= 30).map((k) => k.slice(2));
    return (
      <div className={`um-app${dark ? ' um-dk' : ''}`}>
        <InviteByNick code={chatCode} onBack={() => { setInviting(''); window.scrollTo(0, 0); }}
          trip={{ title: t?.title ?? _t("Умра"), url, called,
            text: _tj("Ассаляму алейкум! Собираемся на умру вместе: «{0}». Присоединяйся, там даты, задачи и наш чат:", t?.title ?? _t("Умра")),
            onCall: (uid, name) => callTo(uid, name) }} />
      </div>
    );
  }
  if (qibla) return <div className="um-app"><QiblaScreen state={state} update={update} today={today} start="qibla" onClose={() => setQibla(false)} /></div>;

  const canCall = Boolean(me && groupHost && (me === groupHost || trips[groupHost]?.amir === me));
  const roll = groupHost ? activeRoll(rawApi, groupHost) : null;
  const rollCall = groupHost ? <RollCall api={rawApi} host={groupHost} going={goingIds} me={me} nameOf={nameOf} canCall={canCall} emit={(t) => emit(groupHost, t)} /> : null;
  const openStep = (i: number) => { if (model.steps[i].id === 'docs') { go('docs'); return; } setStepI(i); go('step'); };


  // The rite in progress on site: tawaf until 7, then sa'i.
  const riteStep = STEPS.find((s) => s.counter && u[s.counter] < 7) ?? null;
  const riteN = riteStep?.counter ? u[riteStep.counter] : 7;
  const lap = (d: number) => riteStep?.counter && update((s) => patch(s, { [riteStep.counter!]: Math.max(0, Math.min(7, umrahOf(s)[riteStep.counter!] + d)) }));

  // The gold bar: always the one next step. The heart comes first while the trip is far away.
  const heartDue = PREP.find((p) => HEART.includes(p.id) && !u.prep.includes(p.id));
  const stepNext = model.now >= 0 ? model.steps[model.now] : null;
  const next: { k: string; t: string; go: () => void } | null =
    onSite ? (riteStep ? { k: _t("Сейчас"), t: _tj("{0}: круг {1} из 7", riteStep.title, riteN + 1), go: () => go('rite') } : null)
    : phase === 'after' ? { k: _t("Сейчас"), t: _t("Сохрани умру: картинка и 40 дней"), go: () => go('path') }
    : !mode ? null
    : heartDue && (!stepNext || model.now >= 4 || (left !== null && left > 30 && model.now >= 2)) ? { k: _t("Следующий шаг · сердце"), t: heartDue.text, go: () => go('know') }
    : stepNext ? { k: _tj("Следующий шаг · {0}", stepNext.t), t: model.now === 0 && mode === 'group' && !chatCode ? _t("Открыть Круг и собрать группу") : stepNext.next, go: () => (model.now === 0 && mode === 'group' ? (chatCode ? setInviting('sheet') : openCircle()) : openStep(model.now)) }
    : null;

  // «Знания» tiles and the one «Продолжить» card.
  const vSeen = vCourse.lessons.filter((l) => (u.watched ?? []).includes(l.id)).length;
  const vMin = Math.round(vCourse.lessons.reduce((a, l) => a + l.s, 0) / 60);
  const tKnown = (u.talbiyaKnown ?? []).length;
  const heartN = PREP.filter((p) => HEART.includes(p.id) && u.prep.includes(p.id)).length;
  const asksDone = asks.filter((a) => u.asked?.includes(a.key)).length;
  const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const knTiles: { k: KnPage | 'duas'; t: string; s: string; n: string; p: number }[] = [
    { k: 'video', t: _t("Видеоурок"), s: _tj("{0} уроков · {1} мин", vCourse.lessons.length, vMin), n: `${vSeen}/${vCourse.lessons.length}`, p: pc(vSeen, vCourse.lessons.length) },
    { k: 'rites', t: _t("Обряды по шагам"), s: _tj("Микат и {0} шагов", STEPS.length), n: String(STEPS.length), p: u.prep.includes('learn') ? 100 : 0 },
    { k: 'talbiya', t: _t("Тальбия"), s: _tj("Наизусть, {0} строки", tAll), n: `${tKnown}/${tAll}`, p: pc(tKnown, tAll) },
    { k: 'heart', t: _t("Сердце"), s: _t("Намерение, покаяние, долги"), n: `${heartN}/${HEART.length}`, p: pc(heartN, HEART.length) },
    { k: 'duas', t: _t("Дуа"), s: asks.length ? _tj("Мои {0} · просят {1}", u.duas.length, asks.length) : _t("Мои и просьбы Круга"), n: asks.length ? `${asksDone}/${asks.length}` : String(u.duas.length), p: pc(asksDone, asks.length) },
    { k: 'madinah', t: _t("Медина"), s: _t("Места и умра за другого"), n: '', p: 0 },
  ];
  const vNext = vCourse.lessons.findIndex((l) => !(u.watched ?? []).includes(l.id));
  const knNext: { k: KnPage; t: string; s: string } | null =
    vNext >= 0 ? { k: 'video', t: _tj("Урок {0}: {1}", vNext + 1, vCourse.lessons[vNext].t), s: _tj("Видеоурок · {0} · {1} из {2}", mins(vCourse.lessons[vNext].s), vSeen, vCourse.lessons.length) }
    : heartDue ? { k: 'heart', t: heartDue.text, s: _tj("Сердце · {0} из {1}", heartN, HEART.length) }
    : tKnown < tAll ? { k: 'talbiya', t: _t("Выучить тальбию наизусть"), s: _tj("Тальбия · {0} из {1} строк", tKnown, tAll) }
    : { k: 'rites', t: _t("Повторить обряды по шагам"), s: _t("Всё остальное пройдено, машаАллах") };

  const goTask = (x: DayTask) => {
    if (x.go.k === 'know') { setTab('know'); setKn(x.go.page); window.scrollTo(0, 0); }
    else if (x.go.k === 'docs') go('docs');
    else openStep(x.go.i);
  };
  const pDay = programDay(left);
  const streak = streakOf(days, today);
  const stageOn: NonNullable<UmrahState['stage']> = onSite ? 'there' : phase === 'after' || phase === 'done' ? 'after' : 'prep';
  const DOW = [_t("пн"), _t("вт"), _t("ср"), _t("чт"), _t("пт"), _t("сб"), _t("вс")];
  const weekCard = (done: string[], note: string) => (
    <div className="um-card uq-week">
      <span>
        <b>{_t("Эта неделя")}</b>
        <span className="uq-days">{weekOf(today).map((d, i) => <i key={d} className={done.includes(d) ? 'd' : d === today ? 't' : d > today ? 'f' : ''}>{DOW[i]}</i>)}</span>
        <small>{note}</small>
      </span>
    </div>
  );
  const stageSeg = (
    <div className="um-stg" role="group" aria-label={_t("Где я на пути")}>
      {([['prep', _t("Готовлюсь")], ['there', _t("На месте")], ['after', _t("Вернулся")]] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={stageOn === k} onClick={() => { if (stageOn !== k) pickStage(k); }}>{l}</button>
      ))}
    </div>
  );
  // Deadlines of the path steps, counted back from the flight.
  const dueOf = (st: { id: keyof typeof STEP_DUE; ok: boolean }) => {
    if (st.ok) return { t: _t("готово"), red: false };
    if (!from) return null;
    const d = new Date(Date.parse(from) - STEP_DUE[st.id] * 86400000).toISOString().slice(0, 10);
    const late = diff(today, d) < 0;
    return { t: late ? _tj("было к {0}", dLabel(d)) : _tj("к {0}", dLabel(d)), red: late };
  };

  const NAV: { k: UTab | 'lost' | 'qibla'; l: string }[] = onSite
    ? [{ k: 'rite', l: _t("Обряд") }, { k: 'pray', l: _t("Намаз") }, { k: 'lost', l: 'SOS' }, { k: 'qibla', l: _t("Кибла") }, { k: 'people', l: _t("Люди") }]
    : [{ k: 'today', l: _t("Сегодня") }, { k: 'path', l: _t("Путь") }, { k: 'people', l: _t("Люди") }, { k: 'know', l: _t("Знания") }];
  const navOn = tab === 'step' || tab === 'docs' ? 'path' : tab === 'duas' ? 'know' : tab;
  const unread = chatOn && tab !== 'people' ? chat.msgs.filter((m) => m.ref?.tr === tripHost && m.id > chat.seen && m.uid !== me).length : 0;

  const trip = tripHost ? trips[tripHost] : null;
  const title = groupHost && trips[groupHost] ? trips[groupHost].title : _t("Моя умра");

  // Called or looking at someone else's trip and not answered yet: the answer comes first, where it can't be missed.
  const myS = me && tripHost ? rsvp[me]?.[tripHost]?.s : undefined;
  const call = circle ? umrahCall(rawApi, circle.reacts, today) : null;
  const caller = call && call.h === tripHost ? call.c : tripHost;
  const answer = (s: 'go' | 'maybe' | 'no') => { if (tripHost) api.respond(tripHost, { s, ready: model.ready }); };
  const ask = trip && tripHost && me && me !== tripHost && myS !== 'go' && myS !== 'no' ? (
    <div className="um-ask">
      <small>{caller && call?.h === tripHost ? _tj("{0} зовёт тебя на умру", nameOf(caller)) : _tj("{0} собирает умру", nameOf(tripHost))}</small>
      <b>{trip.title}</b>
      {trip.month && <span>{trip.month}{trip.city ? _t(" · из {0}", trip.city) : ''}</span>}
      <div className="um-ask-b">
        <button type="button" className="gold-btn" onClick={() => answer('go')}>{_t("Еду")}</button>
        <button type="button" className="ghost-btn" aria-pressed={myS === 'maybe'} onClick={() => answer('maybe')}>{myS === 'maybe' ? _t("Думаю ✓") : _t("Думаю")}</button>
        <button type="button" className="link-btn" onClick={() => answer('no')}>{_t("Не в этот раз")}</button>
      </div>
    </div>
  ) : null;
  const people = tripHost ? <>{ask}<People host={tripHost} api={api} names={circle?.names} nameOf={nameOf} onInvite={chatCode ? () => setInviting('sheet') : undefined} onOpen={() => go('people')} /></> : null;

  const deedList = (step: number) => {
    const l = PREP.filter((p) => DEED_STEP[p.id] === step && p.id !== 'tickets');
    if (!l.length) return null;
    return (
      <div className="mp-deeds">
        {l.map((p) => (
          <div key={p.id} className="pp-deed">
            <label className="chk"><input type="checkbox" checked={u.prep.includes(p.id)} onChange={() => togglePrep(p.id)} /><span><b>{p.text}{p.must && <em className="pp-must">{_t("обязательно")}</em>}</b><small>{_tj("за {0} до поездки", p.when)}</small></span></label>
            {p.how && <details><summary>{_t("Как это сделать")}</summary><p>{p.how}</p></details>}
          </div>
        ))}
      </div>
    );
  };

  const ritesSteps = (
    <>
      <button type="button" className="q-row" onClick={() => setMiqat(true)}>
        <span className="q-n"><Ic e="✈" /></span>
        <span className="q-t"><b>{u.ihram ? _t("Я в ихраме") : _t("Микат в самолёте")}</b><small>{u.ihram ? _t("Тальбия и запреты") : _t("Таймер до намерения по времени посадки")}</small></span>
      </button>
      {STEPS.map((s, i) => (
        <button type="button" key={s.id} className="q-row" onClick={() => setStep(s)}>
          <span className="q-n">{i + 1}</span>
          <span className="q-t"><b>{s.title}</b><small>{s.short}{s.counter ? ` · ${u[s.counter]}/7` : ''}</small></span>
        </button>
      ))}
    </>
  );
  const rulesList = <ul className="rules">{IHRAM_RULES.map((r) => <li key={r}>{r}</li>)}</ul>;
  const madhab = <p className="tiny">{_t("Гид описывает умру по сунне в общих чертах. Детали различаются по мазхабам: уточняй у своего имама или руководителя группы.")}</p>;
  const MODES: { m: NonNullable<UmrahState['mode']>; ic: string; t: string; s: string }[] = [
    { m: 'group', ic: '👥', t: _t("Еду с братьями или семьёй"), s: _t("Соберу группу или меня позвали. Даты, билеты, жильё и деньги вместе") },
    { m: 'solo', ic: '🚶', t: _t("Еду один"), s: _t("Свой путь без группы. По желанию попутчики") },
    { m: 'agency', ic: '🧳', t: _t("Еду с агентством"), s: _t("Билеты и отель берёт агентство. Остаются сердце, документы, знания") },
    { m: 'dream', ic: '🌱', t: _t("Пока только мечтаю"), s: _t("Копилка и подготовка сердца. Поездку добавишь позже") },
  ];
  const pickMode = (m: NonNullable<UmrahState['mode']>) => {
    setMode(m);
    if (m === 'group' && !groupHost) go(chatCode ? 'people' : 'path');
    else if (m === 'agency' && !u.agency) { setStepI(0); go('step'); }
    else go('path');
  };
  const modeChips = (
    <div className="mp-modes">
      {MODES.map((x) => <button key={x.m} type="button" aria-pressed={mode === x.m} onClick={() => pickMode(x.m)}><Ic e={x.ic} cls="lead" />{x.t}</button>)}
    </div>
  );

  const dateInputs = (
    <div className="up-add">
      <input type="date" defaultValue={u.from} onChange={(e) => update((s) => patch(s, { from: e.target.value || undefined }))} aria-label={_t("Вылет")} />
      <input type="date" defaultValue={u.to} onChange={(e) => update((s) => patch(s, { to: e.target.value || undefined }))} aria-label={_t("Возвращение")} />
    </div>
  );
  const plan = (show: number[]) => groupHost && trips[groupHost] ? <UmrahPlan host={groupHost} trip={trips[groupHost]} api={api} nameOf={nameOf} going={goingIds} show={show} /> : null;

  const guideCard = isCloud && gProbe.ok ? <button type="button" className="um-card" onClick={() => { setPeopleView('guides'); go('people'); }}><b><Ic e="🧭" cls="lead" />{_t("Найти гида")}</b><small>{_t("проверенные гиды в Мекке, Медине и готовые вылететь ›")}</small></button> : null;

  function stepBody(i: number) {
    switch (model.steps[i].id) {
      case 'gather': return (
        <>
          {groupHost ? (
            <>
              {people}
              {chatCode && <button type="button" className="pri-btn" onClick={() => setInviting('sheet')}>{_t("+ Позвать в поездку")}</button>}
              {plan([0])}
              {guideCard}
            </>
          ) : (
            <>
              <p className="tiny">{_t("Как ты едешь? Путь один и тот же, меняются только шаги про билеты и деньги.")}</p>
              {modeChips}
              {mode === 'group' && chatCode && <button type="button" className="um-card" onClick={() => go('people')}><b><Ic e="👥" cls="lead" />{_t("Собрать группу")}</b><small>{_t("в Круге: позови братьев или найди группу ›")}</small></button>}
              {mode === 'group' && !chatCode && <button type="button" className="um-card" onClick={openCircle}><b><Ic e="👥" cls="lead" />{_t("Поездка группы живёт в Круге")}</b><small>{me ? _t("открой Круг и выбери вид «Умра» ›") : _t("войди в Круг, там даты, жильё и общая касса ›")}</small></button>}
              {mode === 'solo' && <button type="button" className="um-card" onClick={() => { setPeopleView('open'); go('people'); }}><b><Ic e="👀" cls="lead" />{_t("Найти попутчиков")}</b><small>{_t("группы, которые ищут людей ›")}</small></button>}
              {(mode === 'solo' || mode === 'group') && guideCard}
              {mode === 'agency' && (
                <label className="field"><span>{_t("Агентство")}</span><input defaultValue={u.agency ?? ''} placeholder={_t("Название агентства")} onBlur={(e) => update((s) => patch(s, { agency: e.target.value.trim() || undefined }))} /></label>
              )}
              {mode === 'dream' && <p className="tiny">{_t("Начни с копилки и сердца. Когда решишь, как поедешь, просто выбери вариант выше.")}</p>}
            </>
          )}
        </>
      );
      case 'dates': return (
        <>
          {groupHost ? plan([1]) : (
            <>
              <p className="tiny">{mode === 'agency' ? _t("Даты из договора с агентством.") : _t("Укажи дни, и путь будет подсказывать, что делать сейчас.")}</p>
              {dateInputs}
            </>
          )}
          <WhenToGo today={today} />
        </>
      );
      case 'travel': return (
        <>
          {mode === 'agency' ? <p className="tiny">{_t("Билеты и отель берёт агентство. Добавь их брони в «Документы», чтобы они были с тобой без интернета.")}</p>
            : groupHost ? plan([2, 3])
            : <UmrahBook state={state} update={update} from={from} to={to} />}
        </>
      );
      case 'money': return (
        <>
          <UmrahSavings state={state} update={update} today={today} api={rawApi} nameOf={nameOf} />
          {groupHost && <h3>{_t("Общая касса")}</h3>}
          {plan([5])}
          <PassCard isHost={!groupHost || me === groupHost} going={Math.max(1, goingIds.length)} />
        </>
      );
      case 'road': return (
        <>
          <button type="button" className="pri-btn" onClick={() => setMiqat(true)}><IcT t={_t("✈ Микат в самолёте: указать рейс")} /></button>
          <OnSiteSetup state={state} update={update} />
          {guideCard}
          {plan([6])}
          <WalkPlan state={state} update={update} today={today} left={left} />
          <h3>{_t("План дня на месте")}</h3>
          <DayPlan state={state} update={update} today={today} />
          {from && left !== null && left <= 1 && !onSite && <button type="button" className="um-card" onClick={() => setStage('there')}><b><Ic e="🕋" cls="lead" />{_t("Я уже на месте")}</b><small>{_t("включить режим на месте: обряд, SOS, кибла ›")}</small></button>}
        </>
      );
      default: return null;
    }
  }

  const ring = (
    <div className="mp-ready">
      <div className="mp-ring" style={{ background: `conic-gradient(var(--um-ok, #2f9e66) 0 ${model.ready}%, var(--um-track, rgba(140,120,80,.18)) ${model.ready}% 100%)` }}><b>{model.ready}%</b></div>
      <div className="mp-bars">
        {[[_t("Сердце"), model.heart], ...(mode === 'dream' ? [] : [[_t("Дела"), model.tasks]]), [_t("Деньги"), model.money]].map(([l, v]) => (
          <div key={l as string}><span>{l}</span><i><em style={{ width: `${v}%` }} /></i><small>{v}%</small></div>
        ))}
        <small className="mp-cap">{_t("Готовность к умре · та же цифра в Целях")}</small>
      </div>
    </div>
  );

  return (
    <div className={`um-app${dark ? ' um-dk' : ''}${tab === 'people' && chatOn && peopleView === 'mine' ? ' um-chat' : ''}`}>
      <div className="um-top">
        <button type="button" className="um-out" onClick={tab === 'step' || tab === 'docs' ? () => go('path') : tab === 'duas' || (tab === 'know' && kn) ? () => go(onSite ? 'rite' : 'know') : tab === 'pray' || (onSite && tab !== 'rite') ? () => go('rite') : tab !== 'today' && !onSite ? () => go('today') : onExit}>
          ← {tab === 'step' || tab === 'docs' ? _t("Путь") : tab === 'duas' || (tab === 'know' && kn) ? (onSite ? _t("Обряд") : _t("Знания")) : tab === 'pray' || (onSite && tab !== 'rite') ? _t("Обряд") : tab !== 'today' && !onSite ? _t("Сегодня") : backLabel === _t("Круг") ? _t("Круг") : 'Living Muslim'}
        </button>
        <span className="um-top-r">
          {!onSite && <button type="button" className="um-theme" onClick={flipTheme} aria-label={dark ? _t("Светлая тема") : _t("Тёмная тема")}><Ic e={dark ? 'sunny' : 'moon'} /></button>}
          <span className="um-badge">{onSite ? _t("Умра · на месте") : _t("Умра")}</span>
        </span>
      </div>
      {tab !== 'people' && <MentorStrip state={state} dir="umrah" today={today} />}

      {onSite && tab !== 'people' && (
        <div className="um-stage">
          <span>{_t("Режим «на месте» включён")}</span>
          <button type="button" onClick={() => { setStage(datePhase === 'after' || datePhase === 'done' ? 'after' : 'prep'); go('today'); }}>{datePhase === 'after' || datePhase === 'done' ? _t("Я вернулся ›") : _t("Выключить ›")}</button>
        </div>
      )}
      {!onSite && stageAsk && tab === 'today' && (
        <div className="um-now um-ask-stage">
          <b>{stageAsk === 'there' ? _t("По датам ты уже в пути. Ты на месте?") : _t("По датам поездка позади. Ты вернулся?")}</b>
          <p>{_tj("Даты: {0}{1}. Приложение само режим не переключает.", from ? dLabel(from) : '', to ? ` – ${dLabel(to)}` : '')}</p>
          <div className="um-ask-b">
            <button type="button" className="gold-btn" onClick={() => setStage(stageAsk)}>{stageAsk === 'there' ? _t("Да, я в Мекке") : _t("Да, вернулся")}</button>
            <button type="button" className="ghost-btn" onClick={notGoingYet}>{_t("Нет, изменить даты")}</button>
          </div>
        </div>
      )}

      {roll && me !== roll.by && tab !== 'people' && rollCall}

      {tab === 'today' && !u.stage && !mode && !tripHost && (
        <div className="um-sec">
          <div className="um-title"><h1>{_t("Где ты сейчас на пути к умре?")}</h1><small>{_t("Ответ можно поменять в любой момент")}</small></div>
          {awayCard}
          {!away && isCloud && myCircles().length > 1 && (
            <div className="um-other">
              <b>{_tj("Поездки группы живут в Круге. Сейчас открыт «{0}», здесь поездок нет.", currentCircle()?.title ?? _t("Круг"))}</b>
              <small>{_t("Если поездка в другом круге, открой его:")}</small>
              <div>{myCircles().filter((c) => c.code !== currentCircle()?.code).map((c) => (
                <button key={c.code} type="button" onClick={() => { try { sessionStorage.setItem('lm.umrahGo', '1'); } catch { /* */ } switchCircle(c.code); }}>{c.title || _t("Круг")} ›</button>
              ))}</div>
            </div>
          )}
          <div className="mp-start">
            {([
              ['prep', '🌱', _t("Готовлюсь"), _t("Даты есть или пока мечтаю. Программа на 40 дней: сердце, знания, дела, деньги")],
              ['there', '🕋', _t("Я уже в Мекке или Медине"), _t("Счётчик тавафа, выход к намазу, SOS, кибла. Работает без интернета")],
              ['after', '🤲', _t("Вернулся с умры"), _t("Сохранить состояние: 40 дней после, картинка, дневник")],
            ] as const).map(([k, ic, t, sb]) => (
              <button key={k} type="button" onClick={() => pickStage(k)}>
                <span className="ic"><Ic e={ic} /></span><span><b>{t}</b><small>{sb}</small></span>
              </button>
            ))}
          </div>
          <div className="um-card uq-how"><span><b>{_t("Как едешь?")}</b>
            <span className="mp-modes">
              {MODES.filter((x) => x.m !== 'dream').map((x) => <button key={x.m} type="button" aria-pressed={mode === x.m} onClick={() => { setMode(x.m); pickStage('prep'); if (x.m === 'agency') { setStepI(0); go('step'); } }}><Ic e={x.ic} cls="lead" />{x.m === 'group' ? _t("С группой") : x.m === 'solo' ? _t("Один") : _t("С агентством")}</button>)}
            </span></span></div>
          {isCloud && <button type="button" className="um-card mp-open" onClick={() => { setPeopleView('open'); go('people'); }}><b><Ic e="👀" cls="lead" />{_t("Группы, которые ищут людей")}</b><small>{_t("присоединиться ›")}</small></button>}
          <p className="tiny">{_t("Группы, которые ищут людей, и проверенные гиды — во вкладке «Люди».")}</p>
        </div>
      )}

      {tab === 'today' && (u.stage || mode || tripHost) && stageOn !== 'after' && (
        <div className="um-sec uq">
          {stageSeg}
          <div className="um-title">
            <h1>{pDay ? _tj("День {0} из {1}", pDay, PROGRAM_DAYS) : title}</h1>
            <small>{from && left! > 0
              ? _tj("Вылет {0} · через {1} {2}", dLabel(from), left, plural(left!, _t("день"), _t("дня"), _t("дней"))) + (groupHost && goingIds.length ? _tj(" · {0} {1}", goingIds.length, goingIds.length === 1 ? _t("едет") : _t("едут")) : '') + (!pDay ? _tj(" · программа 40 дней начнётся {0}", dLabel(new Date(Date.parse(from) - PROGRAM_DAYS * 86400000).toISOString().slice(0, 10))) : '')
              : _tj("Пока без дат · неделя {0} подготовки", u.began ? Math.floor(Math.max(0, diff(u.began, today)) / 7) + 1 : 1)}</small>
          </div>
          {awayCard}
          {ask}
          {u.ihram && <button type="button" className="um-ihram" onClick={() => setMiqat(true)}><b>{_t("Ты в ихраме")}</b><small>{_t("тальбия и запреты ›")}</small></button>}
          {dayDone ? (
            <div className="uq-gold done">
              <button type="button" onClick={() => task && goTask(task)}><span><em>{_t("Сегодня")}</em><b>{_t("Задание дня сделано ✓")}</b><small>{task ? _tj("Хочешь ещё: {0}", task.t) : _t("Всё по программе сделано, машаАллах")}</small></span>{task && <i>›</i>}</button>
            </div>
          ) : task ? (
            <div className="uq-gold">
              <button type="button" onClick={() => goTask(task)}><span><em>{pDay || from ? _tj("Сегодня · {0} мин", task.min) : _tj("На этой неделе · {0} мин", task.min)}</em><b>{task.t}</b><small>{task.s}{tasks[1] ? _tj(" · потом: {0}", tasks[1].t) : ''}</small></span><i>›</i></button>
              {task.tick && <button type="button" className="uq-tick" onClick={() => { togglePrep(task.tick!); markDay(); }}>{_t("Сделал ✓")}</button>}
            </div>
          ) : (
            <div className="uq-gold done"><button type="button" onClick={() => go('path')}><span><em>{_t("Сегодня")}</em><b>{_t("Всё по программе сделано, машаАллах")}</b><small>{_t("Открыть Путь ›")}</small></span></button></div>
          )}
          {ring}
          {weekCard(days, `${streak ? _tj("Серия {0} {1}", streak, plural(streak, _t("день"), _t("дня"), _t("дней"))) : _t("Начни серию сегодня")} · ${_t("пропустил день — задание просто переедет")}`)}
          {groupHost && trips[groupHost] && (
            <button type="button" className="um-card" onClick={() => go('people')}>
              <span><b><Ic e="👥" cls="lead" />{unread > 0 ? _tj("Группа · {0} новых в чате", unread) : _tj("Группа · едут {0}", goingIds.length)}</b><small>{trips[groupHost].amir ? _tj("Амир: {0}", nameOf(trips[groupHost].amir!)) : trips[groupHost].title}{from ? _t(" · даты выбраны") : _t(" · даты ещё не выбраны")}</small></span><small>›</small>
            </button>
          )}
          {!from && (
            <>
              <WhenToGo today={today} />
              <button type="button" className="um-card uq-dates" onClick={() => openStep(1)}><span><b>{_t("Появились даты? →")}</b><small>{_t("включится программа «40 дней до вылета» и карта со сроками")}</small></span></button>
              {isCloud && mode !== 'agency' && <button type="button" className="um-card mp-open" onClick={() => { setPeopleView('open'); go('people'); }}><b><Ic e="👀" cls="lead" />{_t("Группы, которые ищут людей")}</b><small>{_t("присоединиться ›")}</small></button>}
            </>
          )}
          {left !== null && left > 0 && <UmrahShareBtn left={left} group={groupMembers.length > 1} />}
          <UmrahLive />
          <YearAgo state={state} today={today} />
        </div>
      )}

      {tab === 'today' && stageOn === 'after' && (() => {
        const ret = u.returned ?? (to && to <= today ? to : undefined) ?? u.keep?.start;
        const aDay = ret ? Math.min(PROGRAM_DAYS, Math.max(1, diff(ret, today) + 1)) : null;
        const k = u.keep;
        const kDone = Boolean(k && k.days.includes(today));
        const flipKeep = () => update((s) => { const c = umrahOf(s).keep; if (!c) return s; return patch(s, { keep: { ...c, days: kDone ? c.days.filter((x) => x !== today) : [...c.days, today] } }); });
        return (
          <div className="um-sec uq">
            {stageSeg}
            <div className="um-title">
              <h1>{aDay ? _tj("День {0} из {1} после умры", aDay, PROGRAM_DAYS) : _t("После умры")}</h1>
              <small>{_t("Да примет Аллах")}{ret ? _tj(" · вернулся {0}", dLabel(ret)) : ''}</small>
            </div>
            {k ? (
              <div className={`uq-gold${kDone ? ' done' : ''}`}>
                <button type="button" onClick={flipKeep}><span><em>{_t("Сегодня")}</em><b>{k.what}</b><small>{streakOf(k.days, today) ? _tj("Твоя привычка из поездки · серия {0} {1}", streakOf(k.days, today), plural(streakOf(k.days, today), _t("день"), _t("дня"), _t("дней"))) : _t("Твоя привычка из поездки · начни серию сегодня")}</small></span><i>{kDone ? '✓' : '○'}</i></button>
              </div>
            ) : <FortyDays state={state} update={update} today={today} />}
            {k && weekCard(k.days, _tj("{0} из {1} дней сделано. Пропустил день? Не пропускай второй.", k.days.length, aDay ?? k.days.length))}
            <div className="uq-two">
              <div className="um-card uq-story"><span><b>{_t("Картинка «Моя умра»")}</b><small>{_t("для сторис и друзей")}</small><StoryButton state={state} from={from} to={to} /></span></div>
              <button type="button" className="um-card" onClick={() => setDiary((v) => !v)}><span><b>{_t("Дневник")}</b><small>{_tj("{0} записей", (u.diary ?? []).length)}{_t(" · через год напомним ›")}</small></span></button>
            </div>
            {diary && <Diary state={state} update={update} today={today} prompt={_t("Что ты привёз из умры? Что хочешь сохранить?")} />}
            {k && <button type="button" className="link-btn" onClick={() => update((s) => patch(s, { keep: undefined }))}>{_t("Выбрать другую привычку")}</button>}
            <button type="button" className="um-card uq-again" onClick={planAgain}><span><b>{_t("Планирую снова")}</b><small>{_t("новые даты, путь с нуля")}</small></span><small>›</small></button>
            <YearAgo state={state} today={today} />
          </div>
        );
      })()}

      {tab === 'path' && (
        <div className="um-sec">
          <div className="um-title"><h1>{_t("Путь")}</h1><small>{from && left! > 0 ? _tj("До вылета {0} {1} · что и к какому дню", left, plural(left!, _t("день"), _t("дня"), _t("дней"))) : groupHost && trips[groupHost] ? trips[groupHost].title : _t("6 шагов · что и к какому дню")}</small></div>
          {awayCard}
          {people}
          {unread > 0 && <button type="button" className="um-card um-unread" onClick={() => go('people')}><b><Ic e="💬" cls="lead" />{_tj("Новых в чате группы: {0}", unread)}</b><small>{_t("Открыть ›")}</small></button>}
          {!mode && !groupHost && (
            <>
              <p className="tiny">{_t("Как ты едешь? Путь один и тот же, меняются только шаги про билеты и деньги.")}</p>
              {modeChips}
            </>
          )}
          {ring}
          <div className="mp-tl">
            {model.steps.map((st, i) => {
              const d = dueOf(st);
              return (
                <button key={st.id} type="button" className={`${st.ok ? 'ok' : ''}${i === model.now ? ' now' : ''}`} onClick={() => openStep(i)}>
                  <i>{st.ok ? '✓' : i + 1}</i>
                  <span><b>{st.t}</b><small>{st.s}</small>{i === model.now && <em>{st.next} ›</em>}</span>
                  {d && <small className={`dl${d.red ? ' red' : ''}`}>{d.t}</small>}
                </button>
              );
            })}
          </div>
          <Hint id="umrah" />
          <p className="tiny">{_t("Проверенный гид или наставник — в «Люди → Гиды». Документы живут в шаге 4.")}</p>
        </div>
      )}

      {tab === 'step' && (
        <div className="um-sec mp-step">
          <div className="um-title"><small>{_tj("Шаг {0} из 6", stepI + 1)}</small><h1>{model.steps[stepI].t}</h1><small>{model.steps[stepI].s}</small></div>
          {stepBody(stepI)}
          {deedList(stepI)}
          {stepI < 5 && <button type="button" className="ghost-btn mp-nextstep" onClick={() => openStep(stepI + 1)}>{_tj("Дальше: {0} ›", model.steps[stepI + 1].t)}</button>}
        </div>
      )}

      {tab === 'rite' && (
        <div className="um-sec os">
          {riteStep ? (
            <div className="um-rite">
              <button type="button" className="um-rite-h" onClick={() => setStep(riteStep)}><b>{riteStep.title}</b><small>{riteStep.short} ›</small></button>
              <Ring n={riteN} />
              <div className="um-rite-btns">
                <button type="button" className="um-rite-undo" disabled={riteN === 0} onClick={() => lap(-1)} aria-label={_t("Назад на круг")}>−1</button>
                <button type="button" className="um-rite-go" onClick={() => { try { navigator.vibrate?.(20); } catch { /* */ } lap(1); }}>{riteN === 6 ? _t("Последний круг ✓") : _t("Круг пройден ✓")}</button>
              </div>
              <button type="button" className="link-btn" onClick={() => setStep(riteStep)}>{_t("Дуа и подсказки этого обряда ›")}</button>
            </div>
          ) : (
            <div className="um-rite"><b className="um-rite-done">{_t("Таваф и саи завершены. Да примет Аллах")}</b><p className="tiny">{_t("Дальше бритьё или укорачивание волос, и ты выходишь из ихрама.")}</p><button type="button" className="link-btn" onClick={() => setStep(STEPS[STEPS.length - 1])}>{_t("Бритьё или укорачивание ›")}</button></div>
          )}
          <WakeLock />
          <div className="os-two">
            <button type="button" className="os-cell" onClick={() => go('pray')}><LeaveForPrayer state={state} /></button>
            <button type="button" className="os-cell os-grp" onClick={() => go(groupHost ? 'people' : 'step')}>
              <b>{groupHost ? _t("Группа") : _t("Точка встречи")}</b>
              <small>{groupHost ? _tj("едут {0}", goingIds.length) + (u.site?.meet ? _tj(" · встреча: {0}", u.site.meet) : '') : u.site?.meet ? u.site.meet : _t("впиши отель и место встречи ›")}</small>
            </button>
          </div>
          {canCall && rollCall}
          <div className="os-chips">
            <button type="button" onClick={() => go('duas')}><Ic e="🤲" cls="lead" />{asks.length ? _tj("Дуа: {0} просьб", asks.length) : _t("Дуа")}</button>
            <button type="button" onClick={() => setStep(STEPS.find((x) => x.id === 'zamzam')!)}>{_t("Замзам")}</button>
            {STEPS.filter((x) => x.counter && x !== riteStep).map((x) => <button key={x.id} type="button" onClick={() => setStep(x)}>{x.title.split(':')[0]} {u[x.counter!]}/7</button>)}
            <button type="button" onClick={() => { setTab('know'); setKn('rites'); window.scrollTo(0, 0); }}>{_t("Все обряды")}</button>
            <button type="button" onClick={() => go('pray')}>{_t("Дневник")}</button>
            <button type="button" onClick={() => { setStepI(5); go('step'); }}><Ic e="📍" cls="lead" />{u.site?.meet ? u.site.meet : _t("Точка встречи")}</button>
          </div>
        </div>
      )}

      {tab === 'pray' && (
        <div className="um-sec os">
          <div className="um-title"><h1>{_t("Намаз и день")}</h1><small>{_t("Время по Мекке · работает без интернета")}</small></div>
          <LeaveForPrayer state={state} />
          <OnSiteSetup state={state} update={update} />
          <DayPlan state={state} update={update} today={today} />
          <Diary state={state} update={update} today={today} />
        </div>
      )}

      {tab === 'know' && !kn && (
        <div className="um-sec kn">
          <div className="um-title"><h1>{_t("Знания")}</h1><small>{_t("Работает без интернета")}</small></div>
          {knNext && (
            <button type="button" className="kn-go" onClick={() => openKn(knNext.k)}>
              <span className="kn-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span>
              <span><em>{_t("Продолжить")}</em><b>{knNext.t}</b><small>{knNext.s}</small></span>
            </button>
          )}
          <div className="kn-grid">
            {knTiles.map((t) => (
              <button key={t.k} type="button" className="kn-tile" onClick={() => (t.k === 'duas' ? go('duas') : openKn(t.k))}>
                <span className="kn-top"><span className="kn-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{KN_ICONS[t.k]}</svg></span><small>{t.n}</small></span>
                <b>{t.t}</b><small>{t.s}</small>
                <i className="kn-bar"><em style={{ width: `${t.p}%` }} /></i>
              </button>
            ))}
          </div>
          <button type="button" className="um-card" onClick={() => openKn('rules')}><span><b>{_t("Запреты в ихраме")}</b><br /><small className="kn-sub">{_tj("{0} правил, коротко", IHRAM_RULES.length)}</small></span><small>›</small></button>
          {madhab}
        </div>
      )}

      {tab === 'know' && kn && (
        <div className="um-sec">
          {kn === 'video' && <><div className="um-title"><h1>{_t("Видеоурок")}</h1></div><UmrahVideos u={u} update={update} /></>}
          {kn === 'rites' && <><div className="um-title"><h1>{_t("Обряды по шагам")}</h1></div>{ritesSteps}{madhab}</>}
          {kn === 'talbiya' && <><div className="um-title"><h1>{_t("Тальбия")}</h1></div><TalbiyaLearn state={state} update={update} /></>}
          {kn === 'heart' && (
            <>
              <div className="um-title"><h1>{_t("Сердце")}</h1><small>{_tj("Подготовка души к поездке · {0}%", model.heart)}</small></div>
              {PREP.filter((p) => HEART.includes(p.id)).map((p) => (
                <label key={p.id} className="chk"><input type="checkbox" checked={u.prep.includes(p.id)} onChange={() => togglePrep(p.id)} /><span><b>{p.text}</b><small>{_tj("за {0} до поездки", p.when)}</small></span></label>
              ))}
              <p className="tiny">{_t("Отмеченное здесь считается и в «Пути».")}</p>
            </>
          )}
          {kn === 'madinah' && <><div className="um-title"><h1>{_t("Медина")}</h1></div><MadinahGuide /><h3>{_t("Умра за другого")}</h3><Badal /></>}
          {kn === 'rules' && <><div className="um-title"><h1>{_t("Запреты в ихраме")}</h1></div>{rulesList}<AskAi state={state} label={_t("Спросить помощника про запреты")} q={_t("Я в ихраме. Что делать, если я по ошибке нарушил запрет ихрама?")} />{madhab}</>}
        </div>
      )}

      {tab === 'duas' && (
        <div className="um-sec">
          <div className="um-title"><h1>{_t("Дуа")}</h1></div>
          {asks.length > 0 && (
            <>
              <h3>{_t("Просят из Круга ")}<small>{_tj("{0} из {1}", asks.filter((a) => u.asked?.includes(a.key)).length, asks.length)}</small></h3>
              {asks.map((a) => (
                <label key={a.key} className="chk">
                  <input type="checkbox" checked={Boolean(u.asked?.includes(a.key))} onChange={() => toggleAsk(a.key)} />
                  <span><b style={u.asked?.includes(a.key) ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{a.text}</b><small>{nameOf(a.who)}</small></span>
                </label>
              ))}
              <h3>{_t("Мои")}</h3>
            </>
          )}
          <DuaList state={state} update={update} />
        </div>
      )}

      {tab === 'docs' && (
        <>
          <UmrahDocs state={state} update={update} today={today} api={rawApi} hosts={myTrips} host={groupHost ?? null} going={goingIds} canSee={canCall} nameOf={nameOf} to={to} />
          <div className="um-sec">{deedList(3) && <><h3>{_t("Разрешения и прививка")}</h3>{deedList(3)}</>}</div>
        </>
      )}

      {tab === 'people' && (
        <PeopleTab away={awayCard} becomeFirst={umOpen === 'become'} code={chatCode} onAccepted={(uid, name) => callTo(uid, name, me)} view={peopleView} setView={setPeopleView} api={api} me={me} tripHost={tripHost} hosts={newest} onPick={setPick}
          people={ask} roll={rollCall} rollOn={Boolean(roll)} canCall={canCall} names={circle?.names} myReady={model.ready} nameOf={nameOf} onInvite={chatCode && tripHost ? () => setInviting('sheet') : undefined}
          radar={onSite && groupHost && me ? <GroupRadar state={state} update={update} api={rawApi} host={groupHost} members={groupMembers} nameOf={nameOf} /> : null}
          chat={chatOn && tripHost && circle?.me ? (
            <CircleChat chat={chat} me={circle.me} names={circle.names} members={circle.members} reacts={circle.reacts} today={today} isOwner={circle.isOwner} state={state} update={update}
              draft={null} onDraftUsed={() => {}} onAmin={(asker) => circle.react(`a:${asker}`, '🤲', today)} title={trips[tripHost]?.title ?? _t("Умра")}
              topic={tripHost} placeholder={_t("Написать группе поездки…")} emptyNote={_t("Здесь переписка только этой поездки: билеты, отель, встреча. Голос, фото и файлы тоже можно. Видят люди Круга.")} />
          ) : null}
          onCircle={openCircle} noChat={!me ? _t("Чтобы поехать группой, войди в Круг: там собираются поездки, даты, жильё и общая касса.") : !chatCode ? _t("Чат поездки работает в Круге на сайте Living Muslim.") : ''} />
      )}

      {next && tab === 'path' && !onSite && (
        <button type="button" className="um-next" onClick={next.go}><span><em>{next.k}</em><b>{next.t}</b></span><i>›</i></button>
      )}

      {inviting === 'sheet' && chatCode && <InviteSheet code={chatCode} title={trip?.title ?? _t("Умра")} onNick={() => setInviting('nick')} onClose={() => setInviting('')} />}

      <nav className={`um-nav${onSite ? ' five' : ''}`} aria-label={_t("Умра")}>
        {NAV.map((n) => (
          <button key={n.k} type="button" className={`${navOn === n.k ? 'on' : ''}${n.k === 'lost' ? ' sos' : ''}`} aria-current={navOn === n.k ? 'page' : undefined}
            onClick={() => { try { navigator.vibrate?.(8); } catch { /* */ } if (n.k === 'lost') setLost(true); else if (n.k === 'qibla') setQibla(true); else go(n.k); }}>
            <span className="k" aria-hidden="true">{n.k === 'lost' ? '!' : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{UM_ICONS[n.k] ?? UM_ICONS.path}</svg>}{n.k === 'people' && unread > 0 && <i className="nav-badge">{unread > 9 ? '9+' : unread}</i>}</span>
            <small>{n.l}</small>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Line icons for the umrah keys, drawn like the main app's tab keys. */
const UM_ICONS: Record<string, React.ReactNode> = {
  path: <><path d="M5 20c3-3 2-7 7-8s6-5 6-8" /><circle cx="5" cy="20" r="1.5" /><circle cx="18" cy="4" r="1.5" /></>,
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></>,
  pray: <><path d="M12 3v4M8 7h8" /><path d="M5 21v-7a7 7 0 0114 0v7" /><path d="M3 21h18" /></>,
  know: <><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 5.5V19" /></>,
  rite: <><path d="M4 8l8-4 8 4v10l-8 3-8-3z" /><path d="M4 8l8 3 8-3M12 11v10" /><path d="M4 11.5l8 3 8-3" /></>,
  prep: <><path d="M9 4h6v3H9z" /><path d="M7 5H5v16h14V5h-2" /><path d="M8.5 13l2.5 2.5 4.5-5" /></>,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" /><circle cx="17" cy="9" r="2.6" /><path d="M16 14.2c2.9.1 5 2.3 5 5.3" /></>,
  docs: <><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><path d="M8 13h8M8 16h5" /></>,
  money: <><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M3 11h18" /><circle cx="16.5" cy="15.5" r="1.4" /><path d="M6 7l9-3.5 2 3.5" /></>,
  duas: <><path d="M8 21v-6l-3-4 1-6 2 5" /><path d="M16 21v-6l3-4-1-6-2 5" /><path d="M12 3v3M10 5h4" /></>,
  qibla: <><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
};

type UTab = 'today' | 'path' | 'step' | 'people' | 'docs' | 'know' | 'duas' | 'rite' | 'pray';
type KnPage = 'video' | 'rites' | 'talbiya' | 'heart' | 'madinah' | 'rules';

/** Line icons for the «Знания» tiles. */
const KN_ICONS: Record<KnPage | 'duas', React.ReactNode> = {
  video: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10 9l5 3-5 3z" /></>,
  rites: <><path d="M4 8l8-4 8 4v10l-8 3-8-3z" /><path d="M4 8l8 3 8-3M12 11v10" /></>,
  talbiya: <><path d="M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3z" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></>,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.5-7 10-7 10z" />,
  duas: <><path d="M8 21v-6l-3-4 1-6 2 5" /><path d="M16 21v-6l3-4-1-6-2 5" /></>,
  madinah: <><path d="M3 21h18M5 21V11l7-5 7 5v10" /><path d="M10 21v-5h4v5" /></>,
  rules: <path d="M12 9v4M12 17h.01M10.3 3.9L2 18a2 2 0 001.7 3h16.6a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />,
};

/** The tawaf or sa'i ring: 7 arcs, the done ones gold. */
function Ring({ n }: { n: number }) {
  const R = 70, C = 2 * Math.PI * R, seg = C / 7;
  return (
    <div className="um-ring">
      <svg viewBox="0 0 170 170" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx="85" cy="85" r={R} fill="none" strokeWidth="12" strokeLinecap="round"
            stroke={i < n ? 'var(--gold)' : 'rgba(255,255,255,.12)'} strokeDasharray={`${seg - 6} ${C - seg + 6}`} strokeDashoffset={-i * seg + C / 4} />
        ))}
      </svg>
      <div><b>{Math.min(7, n + (n < 7 ? 1 : 0))}</b><small>{n >= 7 ? _t("все 7") : _t("круг из 7")}</small></div>
    </div>
  );
}

/** Keeps the screen on while the rite screen is open. */
function WakeLock() {
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    let lock: Lock | null = null; let off = false;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } };
    const get = () => nav.wakeLock?.request('screen').then((l) => { if (off) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', vis);
    return () => { off = true; lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return <p className="tiny um-awake"><IcT t={_t("☀ Экран не гаснет, пока открыт обряд")} /></p>;
}

/** Brothers of the trip as avatars: going, thinking, silent, and a button to call someone in. */
function People({ host, api, names, nameOf, onInvite, onOpen }: { host: string; api: UmrahApi; names?: CircleApi['names']; nameOf: (id: string) => string; onInvite?: () => void; onOpen?: () => void }) {
  const t = api.trips[host];
  const st = (id: string) => api.rsvp[id]?.[host]?.s;
  const ids = [...new Set([host, ...Object.keys(api.rsvp).filter((id) => st(id))])].filter((id) => st(id) !== 'no');
  ids.sort((a, b) => Number(st(b) === 'go') - Number(st(a) === 'go'));
  const label = (id: string) => (t?.amir === id ? _t("амир") : st(id) === 'go' ? _t("едет") : st(id) === 'maybe' ? _t("думает") : _t("молчит"));
  return (
    <div className="um-ppl">
      {ids.map((id) => {
        const p = names?.[id];
        const nm = (p?.name || nameOf(id) || '?');
        return (
          <button type="button" key={id} className={`um-av ${st(id) ?? 'silent'}`} onClick={onOpen}>
            {p?.avatarUrl ? <img src={p.avatarUrl} alt="" /> : <span style={{ background: p?.color || '#d9ad55' }}>{nm.slice(0, 1).toUpperCase()}</span>}
            <small>{nm.split(' ')[0]}</small><em>{label(id)}</em>
          </button>
        );
      })}
      {onInvite && <button type="button" className="um-av add" onClick={onInvite}><span>+</span><small>{_t("Позвать")}</small><em>&nbsp;</em></button>}
    </div>
  );
}

/** «Позвать в поездку»: send the link to WhatsApp, Telegram or anywhere, or invite by nick inside the app.
 *  The link joins the Circle and opens this umrah's group. */
function InviteSheet({ code, title, onNick, onClose }: { code: string; title: string; onNick: () => void; onClose: () => void }) {
  const [nicks, setNicks] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { nicksReady().then(setNicks); }, []);
  const url = inviteLink(code, { umrah: 'group' });
  const text = _tj("Ассаляму алейкум! Собираемся на умру вместе: «{0}». Присоединяйся, там даты, задачи и наш чат:", title);
  const full = `${text}\n${url}`;
  const more = async () => { try { if (navigator.share) await navigator.share({ title: _t("Умра вместе"), text, url }); else { await navigator.clipboard.writeText(full); setNote(_t("Ссылка скопирована")); } } catch { /* cancelled */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(full); setNote(_t("Ссылка скопирована")); } catch { setNote(url); } };
  return (
    <div className="um-sheet-bg" onClick={onClose}>
      <div className="um-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={_t("Позвать в поездку")}>
        <div className="um-sheet-h"><b>{_t("Позвать в поездку")}</b><button type="button" onClick={onClose} aria-label={_t("Закрыть")}><Ic e="✕" /></button></div>
        <p className="tiny">{_t("Человек откроет ссылку, вступит в Круг и сразу попадёт в группу поездки.")}</p>
        <div className="um-sgrid">
          <a href={`https://wa.me/?text=${encodeURIComponent(full)}`} target="_blank" rel="noopener noreferrer" className="wa"><i><Ic e="🟢" /></i>WhatsApp</a>
          <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="tg"><i><Ic e="✈" /></i>Telegram</a>
          <button type="button" onClick={more}><i>↗</i>{_t("Другое")}</button>
          <button type="button" onClick={copy}><i><Ic e="🔗" /></i>{_t("Копировать")}</button>
        </div>
        {nicks && <button type="button" className="um-nick" onClick={onNick}><b>@ {_t("Найти по нику в Living Muslim")}</b><small>{_t("Приглашение придёт ему в приложение, в Круг")}</small></button>}
        {note && <p className="tiny um-note">{note}</p>}
      </div>
    </div>
  );
}

/** «Люди»: my group (faces, roll call, chat) and the groups that look for people, behind one switch. */
function PeopleTab({ away, becomeFirst, code, onAccepted, view, setView, api, me, tripHost, hosts, onPick, people, roll, rollOn, canCall, names, myReady, nameOf, chat, noChat, radar, onInvite, onCircle }: {
  away?: React.ReactNode; becomeFirst?: boolean; code?: string; onAccepted: (uid: string, name: string) => void; view: PView; setView: (v: PView) => void;
  api: UmrahApi; me: string | null; tripHost: string | null; hosts: string[]; onPick: (h: string) => void; people: React.ReactNode; myReady: number;
  roll: React.ReactNode; rollOn: boolean; canCall: boolean; names?: CircleApi['names'];
  nameOf: (id: string) => string; chat: React.ReactNode; noChat: string; radar: React.ReactNode; onInvite?: () => void; onCircle: () => void;
}) {
  const asks = useUmrahAsks(isCloud);
  const open = useOpenList(isCloud);
  const guides = useGuides(isCloud);
  // The group screen is the chat: one strip on top, the rest opens in sheets.
  const [sheet, setSheet] = useState<'' | 'group' | 'seek'>('');
  const [listing, setListing] = useState<{ places: number } | null | undefined>(undefined);
  const amHost = Boolean(tripHost && me && tripHost === me);
  useEffect(() => { if (amHost && code && asks.ok !== false && sheet === '') openMine().then((m) => setListing(m ?? null)); }, [amHost, code, asks.ok, sheet]);
  useEffect(() => { if (view === 'open') open.reload(); if (view === 'guides') guides.reload(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const gOn = guides.ok !== false, oOn = asks.ok !== false;
  const seg = isCloud && (gOn || oOn) ? (
    <div className="seg uo-seg">
      <button type="button" aria-pressed={view === 'mine'} onClick={() => setView('mine')}>{_t("Группа")}</button>
      {gOn && <button type="button" aria-pressed={view === 'guides'} onClick={() => setView('guides')}>{guides.list?.length ? _tj("Гиды · {0}", guides.list.length) : _t("Гиды")}</button>}
      {oOn && <button type="button" aria-pressed={view === 'open'} onClick={() => setView('open')}>{open.list?.length ? _tj("Ищут людей · {0}", open.list.length) : _t("Ищут людей")}</button>}
    </div>
  ) : null;
  const head = <div className="um-title"><h1>{_t("Люди")}</h1></div>;
  if (view === 'open' && seg && oOn) return <div className="um-sec um-group">{head}{seg}<OpenGroups list={open.list} reload={open.reload} /></div>;
  if (view === 'guides' && seg && gOn) return <div className="um-sec um-group">{head}{seg}<GuidesPane becomeFirst={becomeFirst} list={guides.list} reload={guides.reload} code={tripHost && code ? code : null} /></div>;
  const circleBtn = <button type="button" className="um-card" onClick={onCircle}><b><Ic e="👥" cls="lead" />{_t("Открыть Круг")}</b><small>{_t("там поездки, даты, жильё и общая касса ›")}</small></button>;
  if (!me) return <div className="um-sec">{head}{seg}<p className="tiny">{noChat}</p>{circleBtn}</div>;
  if (!tripHost) return <div className="um-sec">{head}{seg}{away}<UmrahTrips api={api} myReady={myReady} nameOf={nameOf} embedded /></div>;
  const trip = api.trips[tripHost];
  const going = 1 + Object.keys(api.rsvp).filter((id) => id !== tripHost && api.rsvp[id]?.[tripHost]?.s === 'go').length;
  const myAsks = me && api.trips[me] ? <AsksToMe asks={asks.to_me} title={api.trips[me].title} onAccepted={onAccepted} /> : null;
  const st = (id: string) => api.rsvp[id]?.[tripHost]?.s;
  const ids = [...new Set([tripHost, ...Object.keys(api.rsvp).filter((id) => st(id))])].filter((id) => st(id) !== 'no');
  ids.sort((a, b) => Number(b === trip.amir) - Number(a === trip.amir) || Number(st(b) === 'go') - Number(st(a) === 'go'));
  const label = (id: string) => (trip.amir === id ? _t("амир") : st(id) === 'go' || id === tripHost ? _t("едет") : st(id) === 'maybe' ? _t("думает") : _t("молчит"));
  const first = (id: string) => (names?.[id]?.name || nameOf(id) || '?').split(' ')[0];
  const face = (id: string) => { const p = names?.[id]; const nm = p?.name || nameOf(id) || '?'; return p?.avatarUrl ? <img src={p.avatarUrl} alt="" /> : <span style={{ background: p?.color || '#d9ad55' }}>{nm.slice(0, 1).toUpperCase()}</span>; };
  const who = ids.slice(0, 2).map((id) => `${first(id)} ${label(id)}`).join(' · ');
  const seekOn = amHost && code && asks.ok !== false;
  return (
    <div className="um-sec um-group">
      <div className="um-title"><h1>{_t("Люди")}</h1><small>{trip.title}{trip.month ? ` · ${trip.month}` : ''}{trip.city ? _t(" · из {0}", trip.city) : ''}</small></div>
      {seg}
      {myAsks}
      {hosts.length > 1 && (
        <div className="um-trips">{hosts.map((h) => <button key={h} type="button" aria-pressed={h === tripHost} onClick={() => onPick(h)}>{api.trips[h].title}</button>)}</div>
      )}
      {people}
      <div className="pg-strip">
        <button type="button" className="pg-ppl" onClick={() => setSheet('group')} aria-label={_t("Вся группа")}>
          <span className="pg-faces">{ids.slice(0, 4).map((id) => <i key={id}>{face(id)}</i>)}{ids.length > 4 && <i className="more"><span>+{ids.length - 4}</span></i>}</span>
          <span className="pg-who"><b>{who}{ids.length > 2 ? _tj(" и ещё {0}", ids.length - 2) : ''}</b><small>{_tj("Едут {0}", going)}{listing ? _tj(" · нужно ещё {0}", listing.places) : ''} ›</small></span>
        </button>
        <div className="pg-chips">
          {canCall && <button type="button" className={rollOn ? 'on' : ''} onClick={() => setSheet('group')}><Ic e="📣" cls="lead" />{_t("Перекличка")}</button>}
          {seekOn && <button type="button" className={listing ? 'ok' : ''} onClick={() => setSheet('seek')}>{listing ? '✓ ' : ''}{_t("Ищем людей")} ›</button>}
          {onInvite && <button type="button" onClick={onInvite}>+ {_t("Позвать")}</button>}
        </div>
      </div>
      {rollOn && !canCall && roll}
      {!chat && noChat && <><p className="tiny">{noChat}</p>{circleBtn}</>}
      {chat}
      {sheet && (
        <div className="um-sheet-bg" onClick={() => setSheet('')}>
          <div className="um-sheet pg-sheet" role="dialog" aria-modal="true" aria-label={sheet === 'seek' ? _t("Ищем людей") : _t("Вся группа")} onClick={(e) => e.stopPropagation()}>
            <span className="pg-grab" aria-hidden="true" />
            {sheet === 'seek' && code && <OpenSwitch code={code} going={going} title={trip.title} month={trip.month} amir={nameOf(me!)} />}
            {sheet === 'group' && (
              <>
                <div className="um-sheet-h"><b>{_tj("Группа · едут {0}", going)}</b><button type="button" onClick={() => setSheet('')} aria-label={_t("Закрыть")}><Ic e="✕" /></button></div>
                <div className="pg-list">
                  {ids.map((id) => {
                    const r = api.rsvp[id]?.[tripHost]?.ready;
                    return (
                      <div key={id} className="pg-row"><i>{face(id)}</i><span><b>{names?.[id]?.name || nameOf(id) || _t("Участник")}</b><small>{label(id)}{typeof r === 'number' && st(id) === 'go' ? _tj(" · готов на {0}%", r) : ''}</small></span></div>
                    );
                  })}
                </div>
                {roll}
                {radar}
                {onInvite && <button type="button" className="ghost-btn mp-invite" onClick={() => { setSheet(''); onInvite(); }}>{_t("+ Позвать в поездку")}</button>}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Video lessons: how to perform umrah, in Russian or English, played right here. */
function UmrahVideos({ u, update }: { u: UmrahState; update: Props['update'] }) {
  const [lang, setLang] = useState<'ru' | 'en'>(u.vlang ?? LANG);
  const [play, setPlay] = useState<string | null>(null);
  const c = UMRAH_VIDEOS.find((x) => x.lang === lang)!;
  const seen = u.watched ?? [];
  const done = c.lessons.filter((l) => seen.includes(l.id)).length;
  const mark = (id: string) => update((s) => { const w = umrahOf(s).watched ?? []; return patch(s, { watched: w.includes(id) ? w : [...w, id] }); });
  const pick = (l: 'ru' | 'en') => { setLang(l); setPlay(null); update((s) => patch(s, { vlang: l })); };
  return (
    <div className="um-vid">
      <div className="um-vid-top">
        <span><b>{_t("▶ Как совершить умру")}</b><small>{_tj("{0} · {1} из {2}", c.by, done, c.lessons.length)}</small></span>
        <div className="um-lang">{(['ru', 'en'] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => pick(l)}>{l.toUpperCase()}</button>)}</div>
      </div>
      {play && (
        <div className="um-player">
          <iframe src={embed(play)} title={_t("Видеоурок")} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      )}
      <div className="um-lessons">
        {c.lessons.map((l, i) => (
          <button key={l.id} type="button" className={`${play === l.id ? 'on' : ''}${seen.includes(l.id) ? ' seen' : ''}`} onClick={() => { setPlay(l.id); mark(l.id); }}>
            <em>{seen.includes(l.id) ? '✓' : i + 1}</em>
            <span>{l.t}</span>
            <small>{mins(l.s)}</small>
          </button>
        ))}
      </div>
      <small className="um-vid-src">{_t("Видео с YouTube, канал автора. Детали различаются по мазхабам, уточняй у своего имама.")}</small>
    </div>
  );
}

/** «Еду на умру»: a picture for family and friends, inviting them to send what to ask for at the Kaaba. */
function UmrahShareBtn({ left, group }: { left: number; group: boolean }) {
  const [st, setSt] = useState('');
  const days = `${left} ${plural(left, _t("день"), _t("дня"), _t("дней"))}`;
  const go = async () => {
    setSt(_t("Готовлю…"));
    const text = _t("{0} на умру, иншаАллах, через {1} 🕋\nНапиши, о чём сделать за тебя дуа у Каабы 🤲\n\nГотовимся в Living Muslim: https://{2}", group ? _t("Мы едем") : _t("Я еду"), days, svcUrl('umrah').replace(/^https?:\/\//, ''));
    const r = await shareCard({
      theme: 'night', kicker: _t("Умра · иншаАллах"), title: group ? _t("Мы едем на умру") : _t("Я еду на умру"),
      ar: 'لَبَّيْكَ اللَّهُمَّ لَبَّيْكَ', stats: [[String(left), plural(left, _t("день до вылета"), _t("дня до вылета"), _t("дней до вылета"))]],
      note: _t("Напиши, о чём сделать за тебя дуа у Каабы 🤲"),
    }, 'umra', text);
    setSt(r === 'saved' ? _t("✓ Картинка сохранена, текст скопирован") : r === 'shared' ? _t("✓ Отправлено") : '');
  };
  return <button type="button" className="um-share" onClick={go}>{st || _t("🕋 Рассказать близким и собрать просьбы о дуа")}</button>;
}
