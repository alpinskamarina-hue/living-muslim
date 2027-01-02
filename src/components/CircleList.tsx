import { Fragment, lazy, Suspense, useEffect, useState } from 'react';
import { meRpc, cloudMe, myCircles, currentCircle, isDm, type CircleRef } from '../cloud';
import type { Member } from '../circle';
import { FounderMark } from './FounderBadge';
import { FirstMark } from './Rewards';
import { readsReady, readStateOf, type ChatCopy, type ListRes, type Msg, menOf } from '../chat';
import { snapGet, snapPut } from '../snap';
import { Ticks, shortOf } from './CircleChat';
import { _t, _tj, LOC } from '../i18n';
import { askedTab } from '../askedTab';
import { plural } from '../dates';
import { Ic, IcT } from './LIcon';
import { openPerson, usePersonReady, useAsks } from '../person';
import { NickHits, useNickHits } from './NickHits';
import { AsksBox } from './Person';
import { SeekBoard } from './SeekBoard';
import { InviteInbox, useInvites } from './Nick';
import { GonePage, GoneRow } from './CircleLeave';
import { useGone } from '../circleLeave';
import { isJoin, joinText } from '../circleInvite';
import type { AppState } from '../types';
import { useStories, type StoryGroup } from '../stories';
import { StoryStrip, StoryViewer, StoryCreate, StoryNudge } from './Stories';
import { askedFind, useOpenReady, openPending, savedGender } from '../openCircles';
import { usePostsReady } from '../posts';
import { cmSum, useCmNew } from '../cmNew';
import { FindCircle, CommonCircle, CommonRow, NewsRow } from './OpenCircles';
import { useDmReady, useDms } from '../dm';
import { DmRow, NewDm } from './Dm';
import { CircleFeed, useFeedPosts } from './CircleFeed';
import { useBlog } from '../blogFeed';
import { BlogRow } from './CircleBlog';
import { isMissed } from './Calls';
import { CallDetail, CallsTab, type HistOpen } from './CallHistory';
import { useHistReady, useMissed } from '../callHist';
import { StoryCamera, type StoryMedia } from './StoryCamera';
import { usePicsFresh } from '../circlePic';
import { CircleFace } from './CirclePic';
import { askedJobsCircle } from '../jobsCircle';
import { JobsCircleRow } from './JobsCircleRow';
import { askedJobChat, doneJobChat, useJobChat } from '../jobsChat';
import { typingLine, useTypers, useTypingHere } from '../typing';

const JobRow = lazy(() => import('./JobChat').then((m) => ({ default: m.JobRow })));
const JobsCircle = lazy(() => import('./CircleJobs').then((m) => ({ default: m.JobsCircle })));
const JobChat = lazy(() => import('./JobChat').then((m) => ({ default: m.JobChat })));

type Names = Record<string, { name: string; avatarUrl: string; color: string } | undefined>;
interface Row { last: Msg | null; who: Record<string, string>; rd: [number, number] | null; miss: number }

const KIND_BG: Record<string, string> = { family: '#fdeee0', brothers: '#e8f3ec', sisters: '#fbe8f0', biz: '#e7eefb', friends: '#eef0f3', masjid: '#efe7fb', study: '#e6f4f6', work: '#e7eefb', other: '#f6f0dc' };

function timeOf(iso: string) {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return _t("Вчера");
  if (now.getTime() - d.getTime() < 6 * 86400000) return d.toLocaleDateString(LOC, { weekday: 'short' });
  return d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' });
}

/** A row as it is kept on this phone. top: the newest message I know of, at: when the chat was last read in full, wat: when its names were. */
interface RowCopy extends Row { top: number; at: number; wat: number }
const FULL_MS = 2 * 60000;

/** Last message of each of my circles and the names of who wrote it. Only while «Чаты» is on the screen (`on`): the rows of last
 *  time at once, then every 30 s what is new; the whole chat again every 2 minutes, for deleted messages. */
function useLastMessages(circles: CircleRef[], on: boolean) {
  const [rows, setRows] = useState<Record<string, RowCopy>>(() => snapGet<Record<string, RowCopy>>('rows') ?? {});
  const codes = circles.map((c) => c.code).join(',');
  useEffect(() => {
    if (!on) return;
    let alive = true, t: number | undefined;
    const mine = cloudMe()?.uid ?? null;
    const membersOf = (s: { members: { uid: string; name: string }[] } | null) => Object.fromEntries((s?.members ?? []).map((m) => [m.uid, m.name]));
    const load = async () => {
      const had = snapGet<Record<string, RowCopy>>('rows') ?? {};
      const out: Record<string, RowCopy> = {};
      const rdP = readsReady().then((ok) => (ok ? meRpc<Record<string, [number, number]> | null>('lm_chat_reads', { p_code: null }).catch(() => null) : null));
      await Promise.all(circles.map(async (c) => {
        const old = had[c.code];
        const now = Date.now();
        const full = !old || now - old.at > FULL_MS;
        const r = await meRpc<ListRes | null>('lm_chat_list', { p_code: c.code, p_after: full ? 0 : old.top, p_before: 0 }).catch(() => null);
        if (!r) { if (old) out[c.code] = old; return; } // no connection: what was there stays
        if (full) snapPut(`chat.${c.code}`, { msgs: r.msgs, voice: r.voice !== false, owner: r.owner || '', more: r.msgs.length >= 60 } satisfies ChatCopy);
        const msgs = r.msgs.filter((m) => !m.deleted);
        let miss = 0; while (isMissed(msgs[msgs.length - 1 - miss], mine)) miss++;
        if (!full && miss === msgs.length) miss += old.miss;
        const last = msgs[msgs.length - 1] ?? (full ? null : old.last);
        let who = old?.who ?? {}, wat = old?.wat ?? 0;
        if (last && last.uid !== mine && (!who[last.uid] || now - wat > 86400000)) {
          const s = snapGet<{ members: { uid: string; name: string }[] }>(`state.${c.code}`);
          who = membersOf(s);
          // once a day, and for a person I don't know yet: the names from the server
          if (!who[last.uid] || now - wat > 86400000) { const f = await meRpc<{ members: { uid: string; name: string }[] } | null>('lm_state', { p_code: c.code }).catch(() => null); if (f) { who = membersOf(f); wat = now; } }
        }
        out[c.code] = { miss, last, who, wat, rd: old?.rd ?? null, top: r.msgs.reduce((a, m) => Math.max(a, m.id), full ? 0 : old.top), at: full ? now : old.at };
      }));
      const rd = await rdP;
      if (rd) for (const [k, x] of Object.entries(out)) x.rd = rd[k] ?? [0, 0];
      if (!alive) return;
      setRows(out);
      snapPut('rows', out);
    };
    const tick = async () => {
      if (document.visibilityState === 'visible') await load();
      if (alive) t = window.setTimeout(tick, 30000);
    };
    void tick();
    return () => { alive = false; clearTimeout(t); };
  }, [codes, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

/** The second line of a circle in the list: who types there now, else the last message. */
function LastLine({ code, children }: { code: string; children: React.ReactNode }) {
  const ty = typingLine(useTypers(code));
  return ty ? <span className="wa-ty">{ty}</span> : <span>{children}</span>;
}

/** Back button closes an overlay opened from the list. */
function useBack(open: boolean, close: () => void, key: string) {
  useEffect(() => {
    if (!open) return;
    history.pushState({ [key]: 1 }, ''); window.scrollTo(0, 0);
    // news or the blog opened over this overlay closes first (its own listener is behind this one)
    const f = (e: Event) => { if (document.querySelector('.lm-newsov, .cb-read')) return; e.stopImmediatePropagation(); close(); };
    window.addEventListener('popstate', f, true);
    return () => window.removeEventListener('popstate', f, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}

type Tab = 'feed' | 'chats' | 'calls';
type Filt = 'all' | 'unread' | 'circles' | 'dm';

/** «Круг» (06.12, Ильгиз): two tabs. «Лента»: stories, «Кто что ищет», news of Хабар and posts of Living Muslim.
 *  «Чаты»: only my circles and personal chats, one list like WhatsApp; «＋» opens: new circle, find a circle, write to a person. */
export function CircleList({ state, me, unread, members, names, today, onOpen: openOne, onNew, onWide, onJob, newcomer }: {
  state: AppState; me: string | null; unread: Record<string, number>; members: Member[]; names: Names; today: string;
  onOpen: (c: CircleRef) => void; onNew: () => void;
  /** Laptop (07.12.2026): true while the list shows something that needs the whole width (Лента, «Найти круг», «Ищут», общий круг); the chat on the right is then hidden. */
  onWide?: (wide: boolean) => void;
  /** Laptop (01.01.2027): «Работа» opens on the right like any other chat, so the parent draws it; gets its «Назад», or null when it is closed. */
  onJob?: (back: (() => void) | null) => void;
  /** No circle yet (07.12.2026, Ильгиз): the main circle Living Muslim and Living Muslim News are pinned in «Чаты», the Лента opens first. */
  newcomer?: boolean;
}) {
  useGone(); // draws the list again when a circle was deleted or came back
  usePicsFresh();
  const [, redraw] = useState(0); // another device of mine joined, renamed or left a circle (src/circlesSync.ts)
  useEffect(() => { const f = () => redraw((n) => n + 1); window.addEventListener('lm-circles', f); return () => window.removeEventListener('lm-circles', f); }, []);
  const all = myCircles();
  // «Личные»: chats of two (supabase/dm.sql)
  const dmOn = useDmReady();
  const dms = useDms(dmOn);
  const dmSet = new Set([...dms.list.map((d) => d.code), ...all.filter((c) => isDm(c.code)).map((c) => c.code)]);
  const circles = dmOn ? all.filter((c) => !dmSet.has(c.code)) : all;
  const cmNew = useCmNew();
  const cmOf = (code: string) => cmSum(cmNew, code);
  const byCode = new Map(all.map((c) => [c.code, c]));
  const [q, setQ] = useState('');
  const personOn = usePersonReady();
  const asks = useAsks(personOn);
  const invites = useInvites();
  const openOn = useOpenReady();
  const postsOn = usePostsReady();
  const feed = useFeedPosts(postsOn);
  const blog = useBlog();
  const feedNew = feed.fresh + blog.fresh;

  // the tab: remembered for the session; links ?news=1 / old «Личные» / «Найти круг» still land in the right place
  const histOn = useHistReady() && !newcomer;
  const [missN, missSeen] = useMissed(histOn);
  const [detail, setDetail] = useState<HistOpen | null>(null);
  useBack(Boolean(detail), () => setDetail(null), 'lmCallOne');
  const [tabRaw, setTabRaw] = useState<Tab>(() => {
    const asked = askedTab<Tab>('circle'); if (asked) return asked;
    try {
      if (sessionStorage.getItem('lm.newsGo')) return 'feed';
      if (sessionStorage.getItem('lm.asksGo') || askedJobChat()) return 'chats';
      const t = sessionStorage.getItem('lm.circleTab'); return t === 'chats' || t === 'calls' ? t : 'feed';
    } catch { return 'feed'; }
  });
  const tab: Tab = tabRaw === 'calls' && !histOn ? 'chats' : tabRaw;
  const rows = useLastMessages(all, tab === 'chats');
  useTypingHere(tab === 'chats' && Boolean(me));
  const setTab = (t: Tab) => { setTabRaw(t); try { sessionStorage.setItem('lm.circleTab', t); } catch { /* */ } window.scrollTo(0, 0); };
  const [newsOnly] = useState(() => { try { const g = sessionStorage.getItem('lm.newsGo'); sessionStorage.removeItem('lm.newsGo'); return Boolean(g); } catch { return false; } });
  const [f, setF] = useState<Filt>('all');

  useEffect(() => {
    if (!asks.list.length) return;
    let go = false; try { go = !!sessionStorage.getItem('lm.asksGo'); sessionStorage.removeItem('lm.asksGo'); } catch { /* */ }
    if (go) { setTab('chats'); setTimeout(() => document.getElementById('lm-asks')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150); }
  }, [asks.list.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const [seekers, setSeekers] = useState(false);
  useBack(seekers, () => setSeekers(false), 'lmSeek');
  const [common, setCommon] = useState(() => { try { const g = sessionStorage.getItem('lm.commonGo'); sessionStorage.removeItem('lm.commonGo'); return Boolean(g); } catch { return false; } });
  useBack(common, () => setCommon(false), 'lmCommon');
  const [finding, setFinding] = useState(askedFind);
  useEffect(() => { const f = () => setFinding(true); window.addEventListener('lm-find-open', f); return () => window.removeEventListener('lm-find-open', f); }, []);
  // «Работа» writes here in the morning (src/jobsChat.ts)
  const job = useJobChat(true);
  const [jobOpen, setJobOpen] = useState(askedJobChat);
  useBack(jobOpen, () => setJobOpen(false), 'lmJobChat');
  useEffect(() => {
    const go = () => { setTab('chats'); setJobsCircle(false); setJobOpen(true); };
    window.addEventListener('lm-jobchat-open', go);
    return () => window.removeEventListener('lm-jobchat-open', go);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { doneJobChat(); }, [jobOpen]); // only now: the tab may be drawn anew on the way here, and then the mark opens the chat
  // «Работа по миру» (src/jobsCircle.ts)
  const [jobsCircle, setJobsCircle] = useState(askedJobsCircle);
  useBack(jobsCircle, () => setJobsCircle(false), 'lmJobsCircle');
  useEffect(() => { const go = () => setJobsCircle(true); window.addEventListener('lm-jobscircle-open', go); return () => window.removeEventListener('lm-jobscircle-open', go); }, []);
  useEffect(() => { onJob?.(jobOpen ? () => history.back() : null); }, [jobOpen, Boolean(onJob)]); // eslint-disable-line react-hooks/exhaustive-deps
  const onOpen = (c: CircleRef) => { if (!jobOpen) return openOne(c); history.back(); setTimeout(() => openOne(c), 60); }; // another chat is picked while «Работа» is on the right
  const wideNow = tab === 'feed' || seekers || common || finding || jobsCircle;
  useEffect(() => { onWide?.(wideNow); }, [wideNow]); // eslint-disable-line react-hooks/exhaustive-deps
  useBack(finding, () => setFinding(false), 'lmFind');
  const [trash, setTrash] = useState(false);
  useBack(trash, () => setTrash(false), 'lmTrash');
  const [writing, setWriting] = useState(false);
  const [menu, setMenu] = useState(false);

  const stories = useStories();
  const [watch, setWatch] = useState<{ groups: StoryGroup[]; i: number } | null>(null);
  // «＋» on my face opens the camera first; text and achievements go straight to «Новая сторис»
  const [camera, setCamera] = useState(false);
  const [making, setMaking] = useState<{ kind?: 'ach' | 'text'; media?: StoryMedia } | null>(null);
  const cur = currentCircle();
  const sex = state.settings.me ?? '';
  const [pend, setPend] = useState<{ code: string; title: string; n: number }[]>([]);
  useEffect(() => { if (openOn) openPending().then(setPend); }, [openOn]);

  // ---------- «Чаты»: circles and personal chats in one list ----------
  const s = q.trim().toLowerCase().replace(/^@/, '');
  type Item = { code: string; dm: boolean; last: number };
  const dmShown = dmOn ? dms.list.filter((d) => !d.blocked && byCode.has(d.code)) : [];
  const by = useNickHits(q, [me ?? '', ...dmShown.map((d) => d.uid)]);
  const items: Item[] = [
    ...circles.filter((c) => !s || c.title.toLowerCase().includes(s)).map((c) => ({ code: c.code, dm: false, last: rows[c.code]?.last?.id ?? 0 })),
    ...dmShown.filter((d) => (s ? `${d.name} ${d.nick ?? ''}`.toLowerCase().includes(s) : !d.hidden || (unread[d.code] ?? 0) > 0)).map((d) => ({ code: d.code, dm: true, last: rows[d.code]?.last?.id ?? 0 })),
  ].filter((x) => f === 'all' || (f === 'unread' ? (unread[x.code] ?? 0) + cmOf(x.code) > 0 : f === 'dm' ? x.dm : !x.dm))
    .sort((a, b) => b.last - a.last);
  const unreadN = [...circles.map((c) => c.code), ...dmShown.map((d) => d.code)].filter((c) => (unread[c] ?? 0) + cmOf(c) > 0).length + (job?.unread ? 1 : 0);
  const jobShown = job && (job.on || job.msgs.length > 0) && (s ? [_t("Работа"), 'работа', 'work', 'job'].some((w) => w.toLowerCase().includes(s)) : true) && (f === 'all' || f === 'dm' || (f === 'unread' && job.unread > 0));
  const jobAt = Date.parse(job?.msgs[job.msgs.length - 1]?.at ?? '') || 0;
  const jobI = jobShown ? items.findIndex((x) => !(Date.parse(rows[x.code]?.last?.at ?? '') > jobAt)) : -2; // before this row; -1: last
  const chatsBadge = unreadN + asks.list.length + invites.length;

  const ringOf = (m: Member) => (m.day !== today ? 0 : Math.min(1, (m.prayers / 5) * 0.6 + (m.total ? (m.done / m.total) * 0.4 : 0)));
  const people = [...members].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : ringOf(b) - ringOf(a)));

  if (detail) return <CallDetail x={detail} chat={byCode.get(detail.code)} me={me} onOpen={onOpen} />;
  if (seekers) return <SeekBoard onBack={() => history.back()} sister={(sex || savedGender()) === 'f'} />;
  if (common) return <CommonCircle today={today} onBack={() => history.back()} onFind={() => { history.back(); setTimeout(() => setFinding(true), 50); }} />;
  if (jobsCircle) return <Suspense fallback={<div className="page" />}><JobsCircle onBack={() => history.back()} /></Suspense>;
  if (jobOpen && !onJob) return <Suspense fallback={<div className="page" />}><JobChat state={state} onBack={() => history.back()} /></Suspense>;
  if (trash) return <GonePage onBack={() => history.back()} />;
  if (writing) return <div className="page wa-list"><NewDm onClose={() => setWriting(false)} /></div>;
  if (finding) return (
    <div className="page wa-list cf-find">
      <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{_t("Найти круг")}</b></div>
      <FindCircle today={today} sex={sex} onCommon={() => { history.back(); setTimeout(() => setCommon(true), 50); }} />
    </div>
  );

  const storyStrip = newcomer && !cloudMe() ? null : stories.ready ? (
    <>
      <StoryStrip api={stories} me={me} members={members} names={names} today={today}
        onPerson={(id) => (personOn ? openPerson(id) : cur && onOpen(cur))} onCreate={() => setCamera(true)} onView={(groups, i) => setWatch({ groups, i })} />
      <StoryNudge state={state} today={today} api={stories} me={me} onCreate={() => setMaking({ kind: 'ach' })} />
    </>
  ) : people.length > 1 ? (
    <div className="wa-status" aria-label={_t("Как прошёл день в «{0}»", cur?.title || _t("Круг"))}>
      {people.map((m) => {
        const fr = ringOf(m);
        const p = names[m.id];
        return (
          <button key={m.id} type="button" onClick={() => (personOn ? openPerson(m.id) : cur && onOpen(cur))}>
            <span className="wa-ring" style={{ background: `conic-gradient(var(--wa-acc) ${fr * 360}deg, var(--line) 0)` }}>
              {p?.avatarUrl ? <img src={p.avatarUrl} alt="" /> : <i style={{ background: p?.color || '#1f7a4d' }}>{(p?.name || '?').slice(0, 1).toUpperCase()}</i>}
            </span>
            <small>{m.id === me ? _t("Ты") : (p?.name || _t("Участник")).split(' ')[0]}<FounderMark uid={m.id} size={12} /><FirstMark uid={m.id} /></small>
          </button>
        );
      })}
    </div>
  ) : null;

  const jobRow = jobShown ? <Suspense key="lm-job" fallback={null}><JobRow c={job} when={timeOf} onOpen={() => setJobOpen(true)} /></Suspense> : null;
  return (
    <div className={`page wa-list cf-${tab}`}>
      {/* one line (06.12, Ильгиз): «Круг», «Лента / Чаты», and the profile circle (App .me-bar sits over the right end) */}
      <div className="cf-head">
      <div className="wa-lt"><h1>{_t("Круг")}</h1></div>
      <div className="oc-seg cf-seg" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'feed'} onClick={() => setTab('feed')}>{_t("Лента")}{tab !== 'feed' && feedNew > 0 && <em className="dm-segn">{feedNew}</em>}</button>
        <button type="button" role="tab" aria-selected={tab === 'chats'} onClick={() => setTab('chats')}>{_t("Чаты")}{chatsBadge > 0 && <em className="dm-segn">{chatsBadge}</em>}</button>
        {histOn && <button type="button" role="tab" aria-selected={tab === 'calls'} onClick={() => setTab('calls')}>{_t("Звонки")}{tab !== 'calls' && missN > 0 && <em className="dm-segn miss" aria-label={_t("Пропущенные")}>{missN}</em>}</button>}
      </div>
      </div>

      {tab !== 'calls' && <InviteInbox />}
      {tab === 'feed' ? (
        <CircleFeed api={feed} blog={blog} postsOn={postsOn} newsOnly={newsOnly} strip={storyStrip} personOn={personOn} openOn={openOn}
          me={me ? names[me] : undefined} sister={(sex || savedGender()) === 'f'}
          onReply={(code) => { const c = byCode.get(code); if (c) onOpen(c); }}
          onSeekers={() => setSeekers(true)}
          onTogether={() => { try { sessionStorage.setItem('lm.commonTab', 'together'); } catch { /* */ } setCommon(true); }} />
      ) : tab === 'calls' ? (
        <CallsTab dms={dmShown} circles={byCode} onDetail={setDetail} onOpen={onOpen} onSeen={missSeen} />
      ) : <>
        {pend.filter((p) => circles.some((c) => c.code === p.code)).map((p) => (
          <button key={p.code} type="button" className="wa-asks oc-pend" onClick={() => { try { sessionStorage.setItem('lm.ocOwn', p.code); } catch { /* */ } onOpen(circles.find((c) => c.code === p.code)!); }}>
            <IcT t={_tj("📩 {0} {1} в «{2}» ›", p.n, plural(p.n, _t("просится"), _t("просятся"), _t("просятся")), p.title)} />
          </button>
        ))}
        {personOn && <AsksBox list={asks.list} reload={asks.reload} />}
        <input className="wa-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("🔍 Поиск по кругам и людям")} />
        <div className="wa-filt cf-filt">
          <button type="button" aria-pressed={f === 'all'} onClick={() => setF('all')}>{_t("Все")}</button>
          <button type="button" aria-pressed={f === 'unread'} onClick={() => setF('unread')}>{_t("Непрочитанные")}{unreadN ? ` ${unreadN}` : ''}</button>
          {dmOn && <button type="button" aria-pressed={f === 'circles'} onClick={() => setF('circles')}>{_t("Круги")}</button>}
          {dmOn && <button type="button" aria-pressed={f === 'dm'} onClick={() => setF('dm')}>{_t("Личные")}</button>}
        </div>
        {newcomer && !s && (
          <div className="wa-rows cf-pinned">
            {openOn && <CommonRow onOpen={() => setCommon(true)} />}
            <NewsRow />
            <BlogRow api={blog} />
          </div>
        )}
        {!s && f === 'all' && <div className="wa-rows cf-pinned"><JobsCircleRow mine /></div>}
        <div className="wa-rows">
          {items.map((it, k) => {
            const r = rows[it.code];
            const n = unread[it.code] ?? 0;
            const jr = k === jobI ? jobRow : null;
            if (it.dm) {
              const d = dmShown.find((x) => x.code === it.code)!;
              return <Fragment key={it.code}>{jr}<DmRow d={d} r={r} n={n} me={me} onOpen={() => onOpen(byCode.get(it.code)!)} /></Fragment>;
            }
            const c = byCode.get(it.code)!;
            const m = r?.last;
            const who = m ? (m.uid === me ? _t("Ты") : (r.who[m.uid] || '').split(' ')[0]) : '';
            const text = !m ? _t("Сообщений пока нет") : isJoin(m) ? joinText(m, m.uid === me, (r.who[m.uid] || _t("Участник")).split(' ')[0], sex, c.kind) : `${m.ref?.t === 'dua' ? '🤲 ' : ''}${who ? `${who}: ` : ''}${shortOf(m, 60)}`;
            return (
              <Fragment key={c.code}>{jr}<button type="button" className="wa-row" onClick={() => onOpen(c)}>
                <CircleFace code={c.code} kind={c.kind} cls="wa-av" style={{ background: KIND_BG[c.kind ?? 'other'] ?? '#eef0f3' }} />
                <span className="wa-rt">
                  <span className="wa-l1"><b>{c.title}</b>{m && <time className={n ? 'new' : ''}>{timeOf(m.at)}</time>}</span>
                  <span className="wa-l2"><LastLine code={c.code}>{m?.uid === me && m.kind !== 'event' ? <><Ticks s={r.rd ? readStateOf(r.rd[0], r.rd[1]) : 'sent'} /> </> : ''}{text}</LastLine>{n > 0 && menOf(c.code).length > 0 && <em className="men-at" title={_t("Тебя упомянули")} aria-label={_t("Тебя упомянули")}>@</em>}{cmOf(c.code) > 0 && <em className="cm-n" title={_t("Новые комментарии: {0}", cmOf(c.code))} aria-label={_t("Новые комментарии: {0}", cmOf(c.code))}><Ic e="speak" />{cmOf(c.code)}</em>}{n > 0 && <em>{n > 99 ? '99+' : n}</em>}</span>
                </span>
              </button></Fragment>
            );
          })}
          {jobI === -1 && jobRow}
          {!items.length && (newcomer && !s && f === 'all' ? (
            <div className="cf-start">
              <p className="wa-none">{_t("Здесь будут твои круги: семья, братья или сёстры, учёба, бизнес. Создай свой или вступи в открытый.")}</p>
              <button type="button" className="pri-btn" onClick={onNew}>{_t("Создать свой круг")}</button>
              {openOn && <button type="button" className="ghost-btn" onClick={() => setFinding(true)}>{_t("Найти круг")}</button>}
            </div>
          ) : by.hits.length || jobShown ? null : <p className="wa-none">{by.busy ? `${_t("Ищу")}…` : s || f !== 'all' ? _t("Ничего не найдено") : _t("Пока нет ни одного круга. Создай свой или найди открытый.")}</p>)}
        </div>
        <NickHits hits={by.hits} />
        {openOn && !(newcomer && !items.length) && <button type="button" className="cf-findrow" onClick={() => setFinding(true)}>＋ {_t("Найти круг")}</button>}
        {!s && f === 'all' && <GoneRow onOpen={() => setTrash(true)} />}
        {menu && (
          <div className="cf-menu-bg" onClick={() => setMenu(false)}>
            <div className="cf-menu" role="menu" onClick={(e) => e.stopPropagation()}>
              <button type="button" role="menuitem" onClick={() => { setMenu(false); onNew(); }}><Ic e="👥" cls="lead" /><span><b>{_t("Новый круг")}</b><small>{_t("семья, братья, бизнес, учёба")}</small></span></button>
              {openOn && <button type="button" role="menuitem" onClick={() => { setMenu(false); setFinding(true); }}><Ic e="🔎" cls="lead" /><span><b>{_t("Найти круг")}</b><small>{_t("открытые круги по темам")}</small></span></button>}
              {dmOn && <button type="button" role="menuitem" onClick={() => { setMenu(false); setWriting(true); }}><Ic e="✉️" cls="lead" /><span><b>{_t("Написать человеку")}</b><small>{_t("из твоих кругов или по нику")}</small></span></button>}
            </div>
          </div>
        )}
        <button type="button" className={`wa-fab${menu ? ' on' : ''}`} aria-label={menu ? _t("Закрыть") : _t("Новый круг или сообщение")} aria-expanded={menu}
          onClick={() => (openOn || dmOn ? setMenu((v) => !v) : onNew())}>{menu ? '×' : '＋'}</button>
      </>}

      {watch && <StoryViewer groups={watch.groups} start={watch.i} api={stories} me={me} onClose={() => setWatch(null)} onCreate={() => { history.back(); setTimeout(() => setCamera(true), 50); }} />}
      {camera && <StoryCamera onClose={() => setCamera(false)} onPick={(x) => { setCamera(false); setTimeout(() => setMaking(x), 30); }} />}
      {making && <StoryCreate state={state} today={today} api={stories} me={me} names={names} start={making.kind} media={making.media} onClose={() => setMaking(null)} />}
    </div>
  );
}
