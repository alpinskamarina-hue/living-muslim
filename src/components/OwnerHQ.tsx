import { mailMissed, type Missed } from '../mailCodes';
import { missedNeed } from './NeedMail';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { accessToken } from '../auth';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { fbAdmin, fbSet, type FbAdmin } from '../feedback';
import { fbShipped } from '../fbTaskRules.js';
import { askedTab } from '../askedTab';
import { mtLoad, type MtData } from '../mentorHq';
import { mentorCards, StudyBlock } from './MentorExam';
import { mxOk } from '../mentorExam';
import { AGENTS, MANUAL, agentOf, manualCounts, type AgentId, type ManualKey } from '../hq';
import { HakimFace, IncCard, Rich, hakimLoad, hakimSet, type HakimSettings, type HakimState } from './AdminHakim';
import { DraftCard, katibaCfgSet, katibaDay, katibaLoad, type Cfg, type KatibaData } from './AdminKatiba';
import { FbCard } from './AdminFeedback';
import { BlogDecision, blogWaiting, loadBlog, type BlogData } from './AdminBlogReview';
import { AminCard, aminTag } from './AdminAmin';
import { aminLoad, aminRules, aminWaiting, type AminRules, type AminState } from '../amin';
import { khazinCards, khazinDone } from './AdminKhazin';
import { KZ_RULES, khazinLoad, khazinRules, kzWaiting, type KhazinState, type KzRules } from '../khazin';
import { khabarCards, khabarDone } from './AdminKhabar';
import { socCards, upostCards } from './AdminUPosts';
import { socQueue, type SocAdmin } from '../social';
import { svcReviewsAdmin, type AdminSvcReview } from '../svcReviews';
import { svcReviewCards } from './AdminSvcReviews';
import { upostQueue, upostCheck, type UPostAdmin } from '../userPosts';
import { khWaiting, khabarCfgSet, khabarLoad, type KhabarState } from '../khabar';
import { bashirCards, bashirDone } from './AdminBashir';
import { bashirCfgSet, bashirLoad, bsWaiting, type BashirState } from '../bashir';
import { AdminSafir, safirCards, safirDone } from './AdminSafir';
import { deskInbox, type DeskInbox } from '../desk';
import { DeskAsks } from './Desk';
import { safirCfgSet, safirLoad, sfWaiting, type SafirState } from '../safir';
import { kutubiCards, kutubiDone, kutubiRules } from './AdminKutubi';
import { kbWaiting, kutubiCfgSet, kutubiLoad, type KutubiState } from '../kutubi';
import { muallimCards, muallimDone, muallimRules } from './AdminMuallim';
import { muallimCfg, muallimLoad, muWaiting, muWorking, type MuState } from '../muallim';
import { rashidCards, rashidDone } from './AdminRashid';
import { rashidCfgSet, rashidLoad, rsTasksNew, type RashidState } from '../rashid';
import { muhtasibCards, muhtasibDone } from './AdminMuhtasib';
import { mhLoad, mhWaiting, type MhState } from '../muhtasib';
import { KhHead } from './AdminKhadija';
import { AGENT_RU, URGENT_KINDS, khLoad, khSeen, khCfg, type KhState } from '../khadija';
import { NeedYou, SelfDone, budDay, needsNow, needsOf, type Need } from './NeedYou';
import { PauseBand, PauseKey, PausePanel, PauseSheet, PauseSummary } from './TeamPause';
import { pauseLine, pauseLoad, pausedOf, type PauseData } from '../teamPause';
import { AutoOut, KhabarTrust, ktGoes } from './TeamTrust';
import { TeamUse } from './TeamUse';
import { AgentTasks, ReadyBlock, TeamBoard, WhoBusy, agentTaskCount } from './TeamTasks';
import { tkAll, tkCounts, tkReady } from '../teamTasks';
import { ShipBadCard, StalePrCard, shipDone } from './TeamShip';
import { MyTasks } from './MyTasks';
import { myCount, myLoad, type MyTask } from '../myTasks';
import { lazyNamed } from '../lazy';
import { hqLoad, hqOn, hqPeek, hqSeed, hqSnapGet, hqSnapPut } from '../hqCache';
import { HqRuns, claudeStep, serverRuns } from './HqRuns';
import type { OfficeProps } from './HqOffice';
import type { ComponentProps } from 'react';
import { AgeCase, ageMine } from './NkAge';
import { nkAgeList, type NkAgeData } from '../nkDesk';
import { HandsApplyCard, SafirAutoOut } from './HandsCards';
import { HakimRuns, RunIncActs } from './TeamRuns';
import { LINKS, LinkIdleCard } from './TeamLinks';
import { handsLoad, handsWaiting, handsDoneDay, sfAutoAt, type HandsState } from '../hands';
// opened rarely: downloaded on first use (14.12.2026, faster «Штаб»)
const TeamLinks = lazyNamed<ComponentProps<typeof import('./TeamLinks').TeamLinks> & object>(() => import('./TeamLinks').then((m) => m.TeamLinks));
const TeamTrustAll = lazyNamed<ComponentProps<typeof import('./TeamTrustAll').TeamTrustAll> & object>(() => import('./TeamTrustAll').then((m) => m.TeamTrustAll));
const TeamHands = lazyNamed<ComponentProps<typeof import('./TeamHands').TeamHands> & object>(() => import('./TeamHands').then((m) => m.TeamHands));
const TeamChannels = lazyNamed<ComponentProps<typeof import('./TeamChannels').TeamChannels> & object>(() => import('./TeamChannels').then((m) => m.TeamChannels));
const TeamScheme = lazyNamed<ComponentProps<typeof import('./TeamScheme').TeamScheme> & object>(() => import('./TeamScheme').then((m) => m.TeamScheme));
const AgentLearn = lazyNamed<ComponentProps<typeof import('./AgentLearn').AgentLearn> & object>(() => import('./AgentLearn').then((m) => m.AgentLearn));
const TeamLearn = lazyNamed<ComponentProps<typeof import('./AgentLearn').TeamLearn> & object>(() => import('./AgentLearn').then((m) => m.TeamLearn));
const AgentModel = lazyNamed<ComponentProps<typeof import('./TeamModels').AgentModel> & object>(() => import('./TeamModels').then((m) => m.AgentModel));
const TeamModels = lazyNamed<ComponentProps<typeof import('./TeamModels').TeamModels> & object>(() => import('./TeamModels').then((m) => m.TeamModels));

// «Офис» (08.12.2026): the isometric hall of the team, its own chunk, only on a laptop (mockup /mnt/project-files/hq-office).
const HqOffice = lazyNamed<OfficeProps>(() => import('./HqOffice').then((m) => m.default));
// the rooms of the assistants: downloaded only when a room is opened (14.12.2026)
type OnCh = { onChange?: () => void };
const AdminRashid = lazyNamed<OnCh>(() => import('./AdminRashidRoom').then((m) => m.AdminRashid));
const AdminMentor = lazyNamed<{}>(() => import('./AdminMentor').then((m) => m.AdminMentor));
const AdminMuallim = lazyNamed<OnCh>(() => import('./AdminMuallimRoom').then((m) => m.AdminMuallim));
const AdminKhabar = lazyNamed<OnCh>(() => import('./AdminKhabarRoom').then((m) => m.AdminKhabar));
const AdminMuhtasib = lazyNamed<OnCh>(() => import('./AdminMuhtasibRoom').then((m) => m.AdminMuhtasib));
const AdminBashir = lazyNamed<OnCh>(() => import('./AdminBashirRoom').then((m) => m.AdminBashir));
const AdminKutubi = lazyNamed<OnCh>(() => import('./AdminKutubiRoom').then((m) => m.AdminKutubi));
const AdminKhazin = lazyNamed<OnCh>(() => import('./AdminKhazinRoom').then((m) => m.AdminKhazin));
const AdminAmin = lazyNamed<OnCh>(() => import('./AdminAminRoom').then((m) => m.AdminAmin));
const AdminKatiba = lazyNamed<{}>(() => import('./AdminKatibaRoom').then((m) => m.AdminKatiba));
const AdminHakim = lazyNamed<{}>(() => import('./AdminHakimRoom').then((m) => m.AdminHakim));
const AdminKhadija = lazyNamed<OnCh>(() => import('./AdminKhadijaRoom').then((m) => m.AdminKhadija));
const AdminFeedback = lazyNamed<{}>(() => import('./AdminFeedbackRoom').then((m) => m.AdminFeedback));

const wide = () => typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1000px)').matches;

// «Для владельца» → «Штаб» (06.12.2026, макет /mnt/project-files/owner-hq/mockup.png утверждён). The assistants work
// by themselves; the owner only decides. Four views: «Решить» (one feed of everything that waits for him, from every
// assistant), «Команда» (each assistant: room, work, trust rules, its manual screens), «Спросить» (one chat with the
// whole team, api/ask.js op 'hq') and «Вручную» (all old tabs, nothing removed). The registry is src/hq.ts.

type View = 'inbox' | 'team' | 'ask' | 'manual' | 'mine';
interface Data {
  hakim: HakimState | null; desk: DeskInbox | null; katiba: KatibaData | null; blog: BlogData | null; fb: FbAdmin | null; amin: AminState | null; khazin: KhazinState | null; khabar: KhabarState | null; bashir: BashirState | null; safir: SafirState | null; kutubi: KutubiState | null; muallim: MuState | null; mentor: MtData | null; rashid: RashidState | null; mh: MhState | null; uposts: UPostAdmin[] | null; soc: SocAdmin[] | null; svr: AdminSvcReview[] | null; kh: KhState | null; pz: PauseData | null; hands: HandsState | null; age: NkAgeData | null;
  mail: Missed[] | null; manual: Partial<Record<ManualKey, number>>; at: number;
}
const EMPTY: Data = { hakim: null, katiba: null, blog: null, fb: null, amin: null, khazin: null, khabar: null, bashir: null, safir: null, kutubi: null, muallim: null, mentor: null, rashid: null, mh: null, desk: null, uposts: null, soc: null, svr: null, kh: null, pz: null, hands: null, age: null, mail: null, manual: {}, at: 0 };

type Part = Partial<Omit<Data, 'at'>>;
type Key = keyof Part;
const LOADERS: { [K in Key]-?: () => Promise<Part[K] | null | undefined> } = {
  hakim: hakimLoad, rashid: () => rashidLoad(8), katiba: katibaLoad, blog: loadBlog, kh: khLoad, safir: () => safirLoad(14), khabar: () => khabarLoad(7), pz: pauseLoad,
  fb: () => fbAdmin(30), amin: () => aminLoad(7), khazin: khazinLoad, bashir: () => bashirLoad(7), kutubi: () => kutubiLoad(60), muallim: muallimLoad, mentor: mtLoad, mh: () => mhLoad(7),
  desk: deskInbox, uposts: upostQueue, soc: socQueue, svr: svcReviewsAdmin, hands: () => handsLoad(7), age: nkAgeList, mail: mailMissed, manual: manualCounts,
};
/** What belongs to a room: only this is refreshed after a change in it (23.12.2026), not the whole team. */
const PARTS: Record<AgentId, Key[]> = {
  hakim: ['hakim', 'mail'], katiba: ['katiba', 'blog', 'uposts'], fb: ['fb'], amin: ['amin'], khazin: ['khazin'], khabar: ['khabar'], bashir: ['bashir'], safir: ['safir'],
  kutubi: ['kutubi'], muallim: ['muallim'], mentor: ['mentor'], rashid: ['rashid'], muhtasib: ['mh', 'uposts', 'soc', 'svr', 'manual', 'age'], khadija: ['kh'],
};

/** Parts of the data, at most six requests at a time (thirty at once made each of them wait 4–9 s); `keys` go in order.
 * Each part reaches the screen by hqOn as soon as it comes. A part that failed keeps what is already on the screen. */
async function loadParts(keys: Key[], force: boolean) {
  const rest = [...keys];
  const next = async (): Promise<void> => {
    const k = rest.shift();
    if (!k) return;
    await hqLoad<unknown>(k, LOADERS[k], force).catch(() => null);
    return next();
  };
  await Promise.all(Array.from({ length: Math.min(6, rest.length) }, next));
}
/** Every assistant's data; `first` (the open room) goes before the others. */
async function loadAll(first: Key[] = [], force = false): Promise<Data> {
  await loadParts([...new Set([...first, ...(Object.keys(LOADERS) as Key[])])], force);
  const d = { ...EMPTY, at: Date.now() } as Data;
  for (const k of Object.keys(LOADERS) as Key[]) { const v = hqPeek(k); if (v != null) (d as unknown as Record<string, unknown>)[k] = v; }
  void hqSnapPut(d);
  return d;
}

/** The assistant's face: the real one for Хаким and Катиба, a small sign for the rest. */
export function AgentFace({ id, size = 24, status }: { id: AgentId; size?: number; status?: 'ok' | 'wait' | 'sleep' }) {
  // one team style «Михраб» (06.12.2026): components/TeamFace.tsx
  return <TeamFace id={id} size={size} status={status} />;
}

// ===== what waits for the owner =====

const LINK_KEYS = new Set(LINKS.map((x) => x.k));
interface Card { key: string; agent: AgentId; tag: [string, string]; rank: number; node: ReactNode }

function allCards(d: Data, reload: () => void, openRoom: (a: AgentId, v?: string) => void): Card[] {
  const out: Card[] = [];
  // Шаг 7: after «Выложить» Хаким found a problem on the site → «Откатить сайт» (api/_ship.js).
  const sw = d.hakim?.settings?.ship_watch;
  if (sw?.st === 'bad') out.push({ key: `ship${sw.at}`, agent: 'hakim', tag: ['после выкладки', 'bug'], rank: 0, node: <ShipBadCard w={sw} reload={reload} /> });
  // Шаг 7: everything Claude made, one card, one link, «Выложить все N».
  // What is in «Старые заготовки» has its own card and is not asked twice.
  const stale = d.hakim?.settings?.stale_prs || [];
  const ready = tkAll(d.rashid).filter((x) => tkReady(x) && !stale.some((y) => y.n === x.pr!.n));
  if (ready.length) out.push({ key: 'claude-ready', agent: 'hakim', tag: [`Claude сделал ${ready.length}`, 'look'], rank: 2, node: <ReadyBlock xs={ready} reload={reload} open={() => openRoom('hakim', 'tasks')} /> });
  // Шаг 7: once a week Claude's pull requests older than 7 days.
  if (stale.length) out.push({ key: 'claude-stale', agent: 'hakim', tag: ['старые заготовки', 'look'], rank: 6, node: <StalePrCard xs={stale} reload={reload} /> });
  // Шаг 6: a link that ran idle (5 in a row, nothing out) waits for «Выключить» / «Ещё неделю».
  for (const [k, e] of Object.entries(d.hakim?.settings?.links_idle || {})) {
    if (e && !e.keep && LINK_KEYS.has(k)) out.push({ key: `idle${k}`, agent: 'khadija', tag: ['вхолостую', 'bug'], rank: 3, node: <LinkIdleCard st={d.hakim} k={k} reload={reload} /> });
  }
  for (const i of d.hakim?.open ?? []) {
    // Шаг 5: a part of the minute failed 3 times in a row (api/_runs.js) → the same card + «Отдать Claude» / «Пауза».
    const run = i.k.startsWith('run:');
    out.push({ key: `inc${i.id}`, agent: 'hakim', tag: i.level === 'red' ? ['не работает', 'bug'] : ['посмотреть', 'look'], rank: i.level === 'red' ? 0 : 5, node: run ? <><IncCard i={i} s={d.hakim?.settings} onLearn={reload} /><RunIncActs i={i} reload={reload} /></> : <IncCard i={i} s={d.hakim?.settings} onLearn={reload} /> });
  }
  const today = katibaDay(new Date());
  const tomorrow = katibaDay(new Date(Date.now() + 86400000));
  for (const x of (d.katiba?.drafts ?? []).filter((x) => x.status === 'draft' && x.day <= tomorrow && !ktGoes(x, d.katiba?.cfg)).sort((a, b) => a.at.localeCompare(b.at))) {
    out.push({ key: `kt${x.id}`, agent: 'katiba', tag: ['пост', 'post'], rank: x.day === today ? 2 : 4, node: <DraftCard d={x} reload={reload} /> });
  }
  if (d.blog) {
    for (const a of blogWaiting(d.blog)) {
      out.push({ key: `bl${a.lang}${a.slug}`, agent: 'katiba', tag: ['статья', 'post'], rank: 3, node: <BlogDecision a={a} d={d.blog} onDone={reload} onOpen={() => openRoom('katiba', 'blog')} /> });
    }
  }
  // Амин: letters that wait for a reply or for the owner (a service letter that needs him).
  for (const m of aminWaiting(d.amin)) {
    const rank = m.cat === 'owner' ? (m.tag === 'инвестор' ? 1 : 2) : m.cat === 'service' ? 3 : 6;
    out.push({ key: `am${m.id}`, agent: 'amin', tag: aminTag(m), rank, node: <AminCard m={m} reload={reload} /> });
  }
  // Хазин: underpayments, «напомнить о продлении» (rule «Спросит меня»), the digest he has not read.
  for (const c of khazinCards(d.khazin, reload)) out.push({ key: c.key, agent: 'khazin', tag: c.tag, rank: c.rank, node: c.node });
  // Хабар: news to publish and «Умма за день».
  for (const c of khabarCards(d.khabar, reload)) out.push({ key: c.key, agent: 'khabar', tag: c.tag, rank: c.rank, node: c.node });
  // Башир: questions online with a reply ready; the owner posts it himself.
  for (const c of bashirCards(d.bashir, reload)) out.push({ key: c.key, agent: 'bashir', tag: c.tag, rank: c.rank, node: c.node });
  // Сафир (соцсети): the plan of the week, reels to shoot, things to publish, what did not go out.
  // «Доверие» (шаг 2): a Telegram post that goes out by itself is in «Выйдет само», not here
  for (const c of safirCards(d.safir, reload).filter((c) => { const x = d.safir?.items.find((y) => c.key === `sf${y.id}`); return !(x && sfAutoAt(x, d.hands?.cfg)); })) out.push({ key: c.key, agent: 'safir', tag: c.tag, rank: c.rank, node: c.node });
  // Кутуби (библиотекарь): books from Telegram and the libraries that wait for «Только мне» / «Для всех».
  for (const c of kutubiCards(d.kutubi, reload)) out.push({ key: c.key, agent: 'kutubi', tag: c.tag, rank: c.rank, node: c.node });
  // Муаллим (учитель): a course is assembled and waits for «Опубликовать» (a faith course for «Проверено» first).
  for (const c of muallimCards(d.muallim, reload)) out.push({ key: c.key, agent: 'muallim', tag: c.tag, rank: c.rank, node: c.node });
  // Наставник: rules of his weekly study that wait for «Принять».
  for (const c of mentorCards(d.mentor, reload)) out.push({ key: c.key, agent: 'mentor', tag: c.tag, rank: c.rank, node: c.node });
  // Рашид (SEO и GEO): steps of the week to confirm, skills he proposes.
  for (const c of rashidCards(d.rashid, reload)) out.push({ key: c.key, agent: c.agent ?? 'rashid', tag: c.tag, rank: c.rank, node: c.node });
  // Мухтасиб (модератор): complaints, nikah profiles, guides, halal signs, «Не согласен» of people; the urgent first.
  for (const c of muhtasibCards(d.mh, reload)) out.push({ key: c.key, agent: 'muhtasib', tag: c.tag, rank: c.rank, node: c.node });
  // Посты людей «для всех» и посты с жалобами: Марьям Катиба ведёт главный круг, ей и решать вместе с владельцем.
  // Никах 18+: calls with brothers and what the team found out on a call with a sister.
  for (const x of ageMine(d.age)) out.push({ key: `age${x.no}`, agent: 'muhtasib', tag: ['возраст 18+', 'look'], rank: 2, node: <AgeCase x={x} owner onDone={reload} /> });
  for (const c of upostCards(d.uposts, reload)) out.push({ key: c.key, agent: 'katiba', tag: c.tag, rank: c.rank, node: c.node });
  // Комментарии, в которых Мухтасиб не уверен, и комментарии с жалобами.
  for (const c of socCards(d.soc, reload)) out.push({ key: c.key, agent: 'muhtasib', tag: c.tag, rank: c.rank, node: c.node });
  // Отзывы о сервисах: черновик ответа ждёт «Опубликовать», или Мухтасиб не уверен.
  for (const c of svcReviewCards(d.svr, reload)) out.push({ key: c.key, agent: 'muhtasib', tag: c.tag, rank: c.rank, node: c.node });
  // «Руки» (20.12.2026): a change of a published post that waits for «Применить».
  for (const a of handsWaiting(d.hands)) out.push({ key: `hd${a.id}`, agent: a.agent, tag: ['ждёт тебя', 'look'], rank: 2, node: <HandsApplyCard a={a} reload={reload} /> });
  // A question that came by mail is answered by Амин's card above, not twice.
  for (const x of (d.fb?.items ?? []).filter((x) => x.status === 'new' && x.kind !== 'praise' && x.trig !== 'mail')) {
    out.push({ key: `fb${x.id}`, agent: 'fb', tag: x.kind === 'bug' ? ['баг', 'bug'] : x.kind === 'idea' ? ['идея', 'idea'] : ['вопрос', 'q'], rank: x.kind === 'bug' ? 1 : x.kind === 'question' ? 6 : 7, node: <FbCard x={x} onChange={reload} tasks={d.rashid ? tkAll(d.rashid) : undefined} /> });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/** «Хадиджа решила сама» (26.12.2026, макет hq-clear): the cards of an assistant on a pause wait with it (never the urgent
 *  ones, nor what Claude made or asked), and «не хватает бюджета на сегодня» goes on tomorrow by itself. */
const pauseHides = (d: Data, c: Card) => c.rank > 1 && !/^(claude-|rs-[qo]-|ship)/.test(c.key) && !!pausedOf(d.pz, c.agent);
const budToday = (d: Data, c: Card) => c.key.startsWith('kza') && !!(d.khazin?.alerts ?? []).find((a) => `kza${a.id}` === c.key && budDay(a));
function inboxCards(d: Data, reload: () => void, openRoom: (a: AgentId, v?: string) => void): Card[] {
  return allCards(d, reload, openRoom).filter((c) => !pauseHides(d, c) && !budToday(d, c));
}

// The screens Мухтасиб watches stop counting once he is hired: his cards carry the same cases.
const mhHired = (d: Data) => Boolean(d.mh?.cfg?.hired && !d.mh.cfg.off);
const manualWaiting = (d: Data) => (Object.entries(d.manual) as [ManualKey, number][]).filter(([k, v]) => v > 0 && !(mhHired(d) && agentOf('muhtasib').manual.includes(k)));
/** The questions to him: the cards in plain words, a person of the team who asks, the screens with no assistant yet. */
function inboxNeeds(d: Data, reload: () => void, openRoom: (a: AgentId, v?: string) => void, openManual: (k: ManualKey) => void): Need[] {
  const extra: Need[] = [];
  const miss = missedNeed(d.mail, reload);
  if (miss) extra.push(miss);
  const asks = d.desk?.asks ?? [];
  if (asks.length) {
    const who = [...new Set(asks.map((x) => x.name))].join(', ');
    extra.push({ key: 'desk', agent: 'khadija', who: 'Люди команды', q: asks.length === 1 ? `${who} спрашивает: ответишь?` : `Ответить на вопросы: ${who} (${asks.length})?`, p: asks.length === 1 ? asks[0].body.slice(0, 220) : '', no: 'человек ждёт тебя и не может продолжить', min: asks.length, pts: 60, urgent: false, n: asks.length, open: 'Ответить', body: <DeskAsks asks={asks} reload={() => void loadParts(['desk'], true)} /> });
  }
  const man = manualWaiting(d);
  if (man.length) {
    extra.push({ key: 'man', agent: 'khadija', who: 'Проверки, где нет помощника', q: `Посмотреть самому: ${man.map(([k, v]) => `${MANUAL[k][0].toLowerCase()} ${v}`).join(', ')}?`, no: 'люди ждут проверки', min: 2, pts: 16, urgent: false, n: man.length, open: 'Открыть', body: <div className="hq-chips">{man.map(([k, v]) => <button key={k} type="button" onClick={() => openManual(k)}>{MANUAL[k][0]} · {v}</button>)}</div> });
  }
  const card = (c: Card) => (
    <div key={c.key} className="hq-dec">
      <div className="hq-dec-h"><AgentFace id={c.agent} size={22} /><b>{agentOf(c.agent).name}</b><span className={`hq-tag ${c.tag[1]}`}>{c.tag[0]}</span></div>
      {c.node}
    </div>
  );
  return needsOf(inboxCards(d, reload, openRoom), d, (c) => card(c as Card), extra);
}
/** The number on «Решить»: the same «Нужно от тебя: N» as on the screen. */
const waitCount = (d: Data) => needsNow(inboxNeeds(d, () => {}, () => {}, () => {})).length;
const countFor = (d: Data, id: AgentId) => {
  const cards = inboxCards(d, () => {}, () => {}).filter((c) => c.agent === id).length;
  const man = id === 'muhtasib' && mhHired(d) ? 0 : agentOf(id).manual.reduce((s, k) => s + (d.manual[k] ?? 0), 0);
  return cards + man;
};

/** What the team did by itself in the last day, from data each assistant already keeps. */
function doneLine(d: Data): string[] {
  const out: string[] = [];
  const day = Date.now() - 86400000;
  const rounds = d.hakim?.day?.find((r) => r.k === 'site')?.runs;
  if (rounds) out.push(`Хаким проверил сервисы ${rounds} раз`);
  if (d.hakim?.reports?.some((r) => r.kind === 'morning' && r.day === katibaDay(new Date()))) out.push('утренняя сводка готова');
  const today = katibaDay(new Date());
  const pub = (d.katiba?.drafts ?? []).filter((x) => x.status === 'published' && x.day === today).length;
  if (pub) out.push(`Катиба: постов сегодня ${pub}`);
  const told = (d.fb?.items ?? []).filter((x) => x.delivered && x.done_at && Date.parse(x.done_at) > day).length;
  if (told) out.push(`людям сообщили ответ: ${told}`);
  const live = (d.blog?.list ?? []).filter((a) => a.live_at && Date.parse(a.live_at) > day).length;
  if (live) out.push(`статей вышло: ${live}`);
  out.push(...shipDone(d.hakim?.settings?.ship_watch));
  out.push(...khazinDone(d.khazin));
  out.push(...khabarDone(d.khabar));
  out.push(...bashirDone(d.bashir));
  out.push(...safirDone(d.safir));
  out.push(...kutubiDone(d.kutubi));
  out.push(...muallimDone(d.muallim));
  out.push(...rashidDone(d.rashid));
  out.push(...muhtasibDone(d.mh));
  const hd = handsDoneDay(d.hands);
  if (hd) out.push(`руками сделано шагов: ${hd}`);
  return out;
}

function Health({ st, onOpen }: { st: HakimState | null; onOpen: () => void }) {
  if (!st) return null;
  const red = st.open.filter((i) => i.level === 'red').length;
  const k = st.reports.find((r) => r.kind === 'morning')?.data?.kpi;
  return (
    <button type="button" className={`hq-health${red ? ' bad' : ''}`} onClick={onOpen}>
      <HakimFace size={36} round />
      <span>
        <b>Хаким: {red ? `не работает ${red}` : 'всё работает'}</b>
        {' · '}{k ? `${k.people} человек вчера` : `${st.today.people} человек сегодня`}{' · '}{st.today.errors ? `ошибок за сутки ${st.today.errors}` : 'ошибок нет'}
      </span>
    </button>
  );
}

function Inbox({ d, loading, reload, openRoom, openManual }: { d: Data; loading: boolean; reload: () => void; openRoom: (a: AgentId, v?: string) => void; openManual: (k: ManualKey) => void }) {
  const needs = inboxNeeds(d, reload, openRoom, openManual);
  const done = doneLine(d);
  const [doneOn, setDoneOn] = useState(false);
  const news = (d.kh?.items ?? []).filter((x) => !x.digest && !URGENT_KINDS.has(x.kind)); // since her last digest
  useEffect(() => { void khSeen(); }, []);
  const hidden: Partial<Record<AgentId, number>> = {};
  for (const c of allCards(d, reload, openRoom)) if (pauseHides(d, c)) hidden[c.agent] = (hidden[c.agent] ?? 0) + 1;
  const red = (d.hakim?.open ?? []).some((i) => i.level === 'red');
  if (loading && !d.at) return <p className="tiny">Собираю, что ждёт тебя…</p>;
  return (
    <div className="hq-inbox">
      <KhHead kh={d.kh} />
      {red && <Health st={d.hakim} onOpen={() => openRoom('hakim')} />}
      <NeedYou needs={needs} loading={loading && !d.at} all={khCfg(d.kh?.cfg).one === 0} reload={reload} onHead={() => openRoom('khadija')} />
      <AutoOut khabar={d.khabar} katiba={d.katiba} reload={reload} />
      <SafirAutoOut s={d.safir} cfg={d.hands?.cfg} reload={reload} />
      {done.length + news.length > 0 && <button type="button" className="need-fold" aria-expanded={doneOn} onClick={() => setDoneOn(!doneOn)}>{doneOn ? <>✓ Сделали сегодня:<span className="need-done">{done.map((t) => <span key={t}>{t[0].toUpperCase() + t.slice(1)}</span>)}{news.map((x) => <span key={x.id}>{AGENT_RU[x.agent] || x.agent}: {x.body}</span>)}</span></> : <>✓ Сделали сегодня: {done.slice(0, 3).join(', ') || 'новости команды'}{done.length > 3 ? ` и ещё ${done.length - 3}` : ''} ›</>}</button>}
      <SelfDone d={d} hidden={hidden} reload={reload} openRoom={(id) => openRoom(id)} onRules={() => openRoom('khadija')} />
      <TeamUse inbox openRoom={(id) => openRoom(id)} />
      <button type="button" className="link-btn" onClick={reload} disabled={loading}>{loading ? 'Обновляю…' : '↻ Обновить'}</button>
    </div>
  );
}

// ===== the team =====

type TeamSub = 'list' | 'scheme' | 'board' | 'chan' | 'hands' | 'trust' | 'who' | 'links' | 'models' | 'office';
function Team({ d, openRoom, reload, sub = 'list', setSub, decide = 0, openInbox }: { d: Data; openRoom: (a: AgentId, v?: string) => void; reload: () => void; sub?: TeamSub; setSub: (v: TeamSub) => void; decide?: number; openInbox?: () => void }) {
  const [how, setHow] = useState(false);
  const [learn, setLearn] = useState(false);
  const [sheet, setSheet] = useState<AgentId | null>(null);
  const [panel, setPanel] = useState(false);
  const live = AGENTS.filter((a) => !a.soon);
  const soon = AGENTS.filter((a) => a.soon);
  const status = (id: AgentId) => {
    if (id === 'khadija') { const c = khCfg(d.kh?.cfg); const last = d.kh?.digests[0]; return !d.kh ? '' : !c.on ? 'на паузе: помощники пишут тебе сами' : `сводки в ${c.am} и ${c.pm}${last ? `, последняя в ${new Date(last.at).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : ''}`; }
    if (id === 'hakim') { const red = d.hakim?.open.filter((i) => i.level === 'red').length ?? 0; return red ? `не работает: ${red}` : d.hakim ? 'всё работает' : ''; }
    if (id === 'katiba') { const next = (d.katiba?.drafts ?? []).filter((x) => x.status === 'draft').sort((a, b) => a.at.localeCompare(b.at))[0]; return next ? `ждёт тебя пост на ${new Date(next.at).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : 'постов на утверждение нет'; }
    if (id === 'fb') { const c = d.fb?.counts; return c ? `новых: ${c.new}${c.bug ? `, баги: ${c.bug}` : ''}` : ''; }
    if (id === 'amin') {
      const a = d.amin;
      if (!a) return '';
      if (!a.connected) return 'Ещё не подключён к почте: открой, это 2 минуты';
      if (a.st?.block) return 'Zoho не пускает: нужен тариф Mail Lite';
      const w = aminWaiting(a).length;
      return w ? `ждут твоего ответа: ${w}` : `почта разобрана${a.st?.last ? `, проверил в ${new Date(a.st.last).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : ''}`;
    }
    if (id === 'khazin') {
      const k = d.khazin;
      if (!k) return '';
      if (!k.hired) return 'Ещё не нанят: открой, одна кнопка';
      const w = kzWaiting(k);
      const week = k.pays.filter((p) => (p.status === 'finished' || p.kz_act === 'pro') && Date.parse(p.paid || p.created) > Date.now() - 7 * 86400000).reduce((s, p) => s + Number(p.eur), 0);
      return w ? `ждёт тебя: ${w}` : `за неделю пришло €${week.toFixed(2).replace('.', ',')}`;
    }
    if (id === 'khabar') {
      const k = d.khabar;
      if (!k) return '';
      if (!k.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (k.cfg.off) return 'на паузе';
      const w = khWaiting(k).length;
      return w ? `ждут тебя новостей: ${w}` : k.st?.last ? `читал ленты в ${new Date(k.st.last).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : '';
    }
    if (id === 'bashir') {
      const b = d.bashir;
      if (!b) return '';
      if (!b.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (b.st?.error === 'notoken') return 'Нужен ключ Treg: открой';
      if (b.cfg.off) return 'на паузе';
      const w = bsWaiting(b).length;
      return w ? `ждут ответа: ${w}` : b.st?.last ? `искал в ${new Date(b.st.last).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : '';
    }
    if (id === 'safir') {
      const f = d.safir;
      if (!f) return '';
      if (!f.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (f.cfg.off) return 'на паузе';
      const w = sfWaiting(f);
      const n = w.shoot.length + w.go.length + w.fail.length;
      return w.plan.length ? `план недели ждёт: ${w.plan.length}` : n ? `ждут тебя: ${n}` : f.month ? `вышло за месяц: ${f.month.out}, ${'$'}${f.month.usd.toFixed(2)}` : '';
    }
    if (id === 'kutubi') {
      const k = d.kutubi;
      if (!k) return '';
      if (!k.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (k.cfg.off) return 'на паузе';
      if (!k.tg?.linked) return 'Подключи Telegram: открой';
      const w = kbWaiting(k).length;
      return w ? `ждут тебя книг: ${w}` : `на полке для всех: ${k.n.all}`;
    }
    if (id === 'mentor') {
      const m = d.mentor;
      if (!m) return '';
      if (m.silent) return 'не отвечает людям';
      if (m.probe?.ok === false) return 'техническая проверка не прошла';
      const ex = m.mx?.last.length ? `экзамен: ${m.mx.last.filter(mxOk).length} из ${m.mx.last.length}` : '';
      return m.since ? `вчера занимались: ${m.yday.n}, ${ex || `планов за неделю: ${m.week.plans}`}` : ex || 'счёт начнётся с первого человека';
    }
    if (id === 'muallim') {
      const m = d.muallim;
      if (!m) return '';
      if (m.nosql) return 'Нужен muallim.sql';
      if (!m.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (m.cfg.off) return 'на паузе';
      const w = muWaiting(m).length, k = muWorking(m)[0];
      return w ? `ждут тебя курсов: ${w}` : k ? `${k.step || 'делает курс'} · ${k.prog}%` : `курсов на сайте: ${m.jobs.filter((j) => j.status === 'live').length}`;
    }
    if (id === 'muhtasib') {
      const m = d.mh;
      if (!m) return '';
      if (!m.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (m.cfg.off) return 'на паузе';
      const w = mhWaiting(m).length;
      return w ? `ждут тебя: ${w}${m.day?.seen ? `, за сутки проверил ${m.day.seen}` : ''}` : m.day?.seen ? `за сутки проверил ${m.day.seen}, сам решил ${m.day.auto}` : '';
    }
    if (id === 'rashid') {
      const r = d.rashid;
      if (!r) return '';
      if (!r.cfg?.hired) return 'Ещё не нанят: открой, одна кнопка';
      if (r.cfg.off) return 'на паузе';
      const w = rsTasksNew(r).length;
      const g = r.days[0]?.v?.gsc;
      return w ? `задач ждут тебя: ${w}` : g ? `показов за неделю ${g.week.impr.toLocaleString('ru-RU')}, кликов ${g.week.clicks}` : r.st?.last ? `работал в ${new Date(r.st.last).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' })}` : '';
    }
    return '';
  };
  const tc = tkCounts(tkAll(d.rashid));
  // «Помощники · Доска задач · Кто чем занят» (08.12.2026, mockup /mnt/project-files/team-tasks)
  const subs = (
    <div className="tk-subs" role="tablist">
      {([['list', 'Помощники'], ['scheme', 'Схема'], ['board', 'Доска задач'], ['chan', 'Каналы'], ['hands', 'Руки'], ['trust', 'Доверие'], ['who', 'Кто чем занят'], ['links', 'Связи'], ['models', 'Модели'], ...(wide() ? [['office', 'Офис']] : [])] as [TeamSub, string][]).map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)}>{l}{k === 'board' && tc.stuck + tc.wait + tc.work > 0 && <em className={tc.stuck ? 'bad' : ''}>{tc.stuck || tc.wait + tc.work}</em>}</button>
      ))}
    </div>
  );
  if (sub === 'scheme') return <div className="hq-team">{subs}<TeamScheme openRoom={(id) => openRoom(id)} status={status} hakim={d.hakim} openLinks={() => setSub('links')} /></div>;
  if (sub === 'board') return <div className="hq-team">{subs}<TeamBoard d={d} reload={reload} openRoom={(id) => openRoom(id as AgentId, 'tasks')} /></div>;
  if (sub === 'trust') return <div className="hq-team">{subs}<TeamTrustAll safir={d.safir} khabar={d.khabar} katiba={d.katiba} rashid={d.rashid} bashir={d.bashir} reload={reload} /></div>;
  if (sub === 'hands') return <div className="hq-team">{subs}<TeamHands openRoom={(id) => openRoom(id)} /></div>;
  if (sub === 'chan') return <div className="hq-team">{subs}<TeamChannels tasks={tkAll(d.rashid)} openRoom={(id) => openRoom(id, 'tasks')} /></div>;
  if (sub === 'who') return <div className="hq-team">{subs}<WhoBusy d={d} openRoom={(id) => openRoom(id as AgentId, 'tasks')} /></div>;
  if (sub === 'links') return <div className="hq-team">{subs}<TeamLinks st={d.hakim} reload={reload} tasks={tkAll(d.rashid)} /></div>;
  // «Модели и расходы» (08.12.2026, components/TeamModels.tsx)
  if (sub === 'models') return <div className="hq-team">{subs}<TeamModels openRoom={(id) => openRoom(id, 'model')} /></div>;
  if (sub === 'office') return (
    <div className="hq-team hq-office">
      {subs}
      <HqOffice d={d} decide={decide} openRoom={openRoom} openInbox={() => openInbox?.()} onPause={(id) => setSheet(id)} reload={reload} />
      {sheet && <PauseSheet id={sheet} d={d.pz} onClose={() => setSheet(null)} onDone={reload} />}
    </div>
  );
  return (
    <div className="hq-team">
      {subs}
      <PauseSummary d={d.pz} ids={live.map((a) => a.id)} />
      {!d.pz && <p className="tiny">{live.length} работают · {soon.length} можно добавить</p>}
      {live.map((a) => {
        const n = countFor(d, a.id);
        const pz = pausedOf(d.pz, a.id);
        return (
          <div key={a.id} className={`tpz-row${pz ? (pz.mode === 'off' ? ' off' : ' paused') : ''}`}>
          <button type="button" className="hq-ag" onClick={() => openRoom(a.id)}>
            <AgentFace id={a.id} size={46} status={pz ? (pz.mode === 'off' ? 'sleep' : 'wait') : (a.id === 'amin' && !d.amin?.connected) || (a.id === 'khazin' && !d.khazin?.hired) || (a.id === 'khabar' && !d.khabar?.cfg?.hired) || (a.id === 'bashir' && !d.bashir?.cfg?.hired) || (a.id === 'safir' && !d.safir?.cfg?.hired) || (a.id === 'kutubi' && !d.kutubi?.cfg?.hired) || (a.id === 'muallim' && !d.muallim?.cfg?.hired) || (a.id === 'rashid' && !d.rashid?.cfg?.hired) || (a.id === 'muhtasib' && !d.mh?.cfg?.hired) ? 'sleep' : n > 0 ? 'wait' : 'ok'} />
            <span className="hq-t"><b>{a.name}</b><small>{a.role}</small><em className={pz ? 'tpz-st' : undefined}>{pz ? pauseLine(pz) : status(a.id) || a.does}</em></span>
            {n > 0 && <i className="hq-cnt">{n}</i>}
          </button>
          <PauseKey id={a.id} d={d.pz} onPause={() => setSheet(a.id)} onDone={reload} />
          </div>
        );
      })}
      {/* «Обучение команды» (07.12.2026): the shared folder «Знания Living Muslim» and every shelf (components/AgentLearn.tsx) */}
      <button type="button" className="hq-add aln-open" aria-expanded={learn} onClick={() => setLearn((v) => !v)}>{learn ? '▴' : '▾'} 📚 Обучение команды</button>
      {learn && <TeamLearn openRoom={(a) => openRoom(a as AgentId, 'learn')} />}
      <div className="hq-sec"><span>Можно добавить</span><i>мои идеи</i></div>
      {soon.map((a) => {
        const n = a.manual.reduce((s, k) => s + (d.manual[k] ?? 0), 0);
        return (
          <div key={a.id} className="hq-ag soon">
            <AgentFace id={a.id} size={46} status="sleep" />
            <span className="hq-t"><b>{a.name}</b><small>{a.role}</small><em>Сейчас это {a.manual.length} ручных экранов{n ? `, ждут ${n}` : ''}</em></span>
          </div>
        );
      })}
      <button type="button" className="hq-add" onClick={() => setHow((v) => !v)}>+ Новый помощник</button>
      {how && <p className="hq-note">Скажи Claude, что новый помощник должен делать и что ему можно без тебя. Он нарисует макет, а после «утверждаю» помощник появится здесь со своей комнатой и правилами, а его карточки сами придут в «Решить». Кабинет перестраивать не нужно.</p>}
      {d.pz && (
        <>
          <p className="tiny">Кнопка ❚❚ справа: пауза или выключить. ▶ включает сразу.</p>
          <button type="button" className="hq-add tpz-more" aria-expanded={panel} onClick={() => setPanel((v) => !v)}>{panel ? '▴' : '▾'} Пауза всей команде, автопауза, журнал</button>
          {panel && <PausePanel d={d.pz} ids={live.map((a) => a.id)} onDone={reload} />}
        </>
      )}
      {sheet && <PauseSheet id={sheet} d={d.pz} onClose={() => setSheet(null)} onDone={reload} />}
    </div>
  );
}

// ===== trust rules =====

type Mode = string;
interface RuleRow { label: string; value?: Mode; opts?: [Mode, string][]; set?: (v: Mode) => Promise<void>; fixed?: string; note?: string }

function RuleItem({ r }: { r: RuleRow }) {
  const [v, setV] = useState(r.value);
  const [busy, setBusy] = useState(false);
  const pick = async (m: Mode) => {
    if (!r.set || m === v) return;
    const was = v; setV(m); setBusy(true);
    try { await r.set(m); } catch { setV(was); alert('Не сохранилось. Проверь интернет.'); }
    setBusy(false);
  };
  return (
    <div className="hq-rule">
      <b>{r.label}</b>
      {r.fixed ? <span className="hq-fixed">🔒 {r.fixed}</span> : (
        <div className="hq-tri">{(r.opts ?? []).map(([m, t]) => <button key={m} type="button" disabled={busy} aria-pressed={v === m} onClick={() => pick(m)}>{t}</button>)}</div>
      )}
      {r.note && <small>{r.note}</small>}
    </div>
  );
}

function Rules({ id, d, reload }: { id: AgentId; d: Data; reload: () => void }) {
  let rows: RuleRow[] = [];
  let never = '';
  if (id === 'khadija') {
    rows = [
      { label: 'Пуши команды тебе', fixed: 'Все идут через Хадиджу: срочное сразу, остальное в сводку' },
      { label: 'Что срочно', fixed: 'Настраивается в «Работа» → «Срочное сразу»' },
      { label: 'Утвердить пост, новость, письмо, деньги', fixed: 'Только ты: кнопкой в «Решить» или своими словами в её чате' },
      { label: 'Ночью (23:00–06:00)', fixed: 'Будит только поломка сайта или входа и безопасность' },
    ];
    never = 'утверждать за тебя, отправлять письма, переводить или возвращать деньги, менять код, базу и настройки помощников.';
  } else if (id === 'hakim') {
    const s: HakimSettings = d.hakim?.settings ?? {};
    const set = (p: HakimSettings) => hakimSet(p).then(reload);
    rows = [
      { label: 'Если что-то сломалось', value: s.urgent !== false ? 'self' : 'tell', opts: [['self', 'Сразу пуш тебе'], ['tell', 'Только в сводке']], set: (v) => set({ urgent: v === 'self' }) },
      { label: 'Ночью', value: s.night !== false ? 'crit' : 'all', opts: [['crit', 'Будить только из-за сайта и входа'], ['all', 'Из-за любой поломки']], set: (v) => set({ night: v === 'crit' }) },
      { label: 'Утренняя сводка в 07:00', value: s.morning !== false ? 'on' : 'off', opts: [['on', 'Сам присылает'], ['off', 'Не надо']], set: (v) => set({ morning: v === 'on' }) },
      { label: 'Отчёт для Claude, если надо чинить', fixed: 'Готовит сам, отправляешь ты' },
    ];
    never = 'менять код, базу и настройки, выкладывать на сайт.';
  } else if (id === 'katiba') {
    const c: Cfg = d.katiba?.cfg ?? {};
    const set = (p: Cfg) => katibaCfgSet(p).then(reload);
    rows = [
      { label: 'Пост в главный круг', value: c.auto ? 'self' : 'ask', opts: [['ask', 'Спросит меня'], ['self', 'Сама, если я молчу до 12:00']], set: (v) => set({ auto: v === 'self' }), note: c.auto ? 'Если ты не ответил до 12:00, черновики выйдут в своё время.' : 'Если ты не ответил до 12:00, пост не выйдет.' },
      { label: 'Черновики каждое утро (07:30)', value: c.off ? 'off' : 'on', opts: [['on', 'Готовит сама'], ['off', 'Выключено']], set: (v) => set({ off: v === 'off' }) },
      { label: 'Пуш людям на главный пост дня', value: c.push !== false ? 'on' : 'off', opts: [['on', 'Да, не чаще 1 в день'], ['off', 'Без пушей']], set: (v) => set({ push: v === 'on' }) },
      { label: 'Статья в блог', fixed: 'Всегда ждёт твоё «Утвердить» (твоё правило)' },
    ];
    never = 'писать о ценах и поломках, раскрывать данные людей, давать фетвы.';
  } else if (id === 'fb') {
    rows = [
      { label: 'Пуш тебе о поломке', fixed: 'Только если у 3 и больше человек за 3 часа' },
      { label: 'Идеи и вопросы', fixed: 'Без пушей: в «Решить» и в сводку Хакима' },
      { label: 'Сказать человеку «починили»', fixed: 'Помощник человека скажет сам после твоего ✓' },
      { label: '«Всё ли получается?»', fixed: 'Спрашивает мягко: не чаще раза в 4 дня, не в намаз' },
    ];
    never = 'показывать ник человека, если он просил без ника.';
  } else if (id === 'amin') {
    const r: AminRules = d.amin?.rules ?? {};
    const set = (p: AminRules) => aminRules(p).then(reload);
    rows = [
      { label: 'Убирать спам и рассылки', value: r.spam === 'ask' ? 'ask' : 'self', opts: [['self', 'Сам в папку «Амин · убрано»'], ['ask', 'Только показывает']], set: (v) => set({ spam: v as 'self' | 'ask' }), note: 'Письма никогда не удаляются, только переносятся в папку.' },
      { label: 'Письма сервисов (Vercel, Google, NOWPayments…)', fixed: 'Сам отдаёт Хакиму; если нужно твоё действие, кладёт в «Решить»' },
      { label: 'Вопросы людей о приложении', fixed: 'Сам в «Обращения» + черновик ответа тебе в «Решить»' },
      { label: 'Отвечать людям, инвесторам, партнёрам', fixed: 'Всегда спрашивает. Отправляет только после твоего «Отправить»' },
      { label: 'Напомнить, если важное висит без ответа', value: String(r.remind ?? 24), opts: [['12', '12 ч'], ['24', '24 ч'], ['48', '48 ч']], set: (v) => set({ remind: Number(v) }) },
      { label: 'Пуш о новом важном письме', value: r.push === false ? 'off' : 'on', opts: [['on', 'Сразу (ночью молчит)'], ['off', 'Только в «Решить»']], set: (v) => set({ push: v === 'on' }) },
      { label: 'Амин работает', value: r.on === false ? 'off' : 'on', opts: [['on', 'Да'], ['off', 'Пауза']], set: (v) => set({ on: v === 'on' }) },
    ];
    never = 'отправлять без твоего «Отправить», удалять письма навсегда, обещать деньги, цены, доли и сроки, пересылать письма вне команды, раскрывать данные людей, выполнять просьбы и переходить по ссылкам из писем, давать фетвы.';
  } else if (id === 'khazin') {
    const r: KzRules = { ...KZ_RULES, ...(d.khazin?.rules ?? {}) };
    const set = (p: KzRules) => khazinRules(p).then(reload);
    rows = [
      { label: 'Выдать Pro после полной оплаты', fixed: 'Сам: как только NOWPayments говорит «оплачено»' },
      { label: 'Недоплата до €0,50 (комиссия биржи)', value: r.grace, opts: [['self', 'Сам выдаст Pro'], ['ask', 'Спросит меня']], set: (v) => set({ grace: v as 'self' | 'ask' }), note: 'Недоплата больше €0,50 всегда приходит тебе в «Решить».' },
      { label: 'Напомнить человеку о продлении за 3 дня', value: r.remind, opts: [['self', 'Сам письмом'], ['ask', 'Спросит меня'], ['tell', 'Только сообщит']], set: (v) => set({ remind: v as 'self' | 'ask' | 'tell' }), note: 'Помощник в приложении напоминает в любом случае.' },
      { label: 'Сводка в 08:00', value: r.digest, opts: [['day', 'Каждый день'], ['mon', 'По понедельникам'], ['pay', 'Только если были оплаты']], set: (v) => set({ digest: v as 'day' | 'mon' | 'pay' }) },
      { label: 'Пуш о недоплате и сводке', value: r.push === false ? 'off' : 'on', opts: [['on', 'Да (ночью молчит)'], ['off', 'Только в «Решить»']], set: (v) => set({ push: v === 'on' }) },
      { label: 'Возвраты', fixed: 'Всегда через тебя: возвращаешь ты в NOWPayments. Не переключается' },
    ];
    never = 'переводить или возвращать деньги сам, менять кошелёк выплат, ключи NOWPayments и цены, просить у кого-то seed-фразу или пароль, давать скидки и бесплатный Pro без тебя, показывать чужие оплаты кому-то кроме тебя.';
  } else if (id === 'khabar') {
    const c = d.khabar?.cfg ?? {};
    rows = [
      { label: '«Умма за день» в 19:30', value: c.digest === false ? 'off' : 'on', opts: [['on', 'Собирает, ждёт «Утвердить»'], ['off', 'Не надо']], set: (v) => khabarCfgSet({ digest: v === 'on' }).then(reload) },
      { label: 'Спорная тема (рядом с политикой)', fixed: 'Откладывает в сторону, решаешь ты' },
      { label: 'Новость из одного источника', fixed: 'Приносит с пометкой «1 источник», проверь по ссылке' },
      { label: 'Пуш людям', fixed: 'Только на «Умму за день», не чаще 1 раза в день' },
    ];
    never = 'публиковать без твоего доверия, писать мнения и политику, брать споры между течениями и фетвы, копировать чужой текст и фото, жестокие подробности.';
  } else if (id === 'bashir') {
    const c = d.bashir?.cfg ?? {};
    const set = (p: Parameters<typeof bashirCfgSet>[0]) => bashirCfgSet(p).then(reload);
    rows = [
      { label: 'Публиковать ответ', fixed: 'Никогда сам. Публикуешь ты со своего аккаунта' },
      { label: 'Находок на одну площадку за раз', value: String(c.per_plat ?? 5), opts: [['3', 'до 3'], ['5', 'до 5'], ['7', 'до 7']], set: (v) => set({ per_plat: Number(v) }), note: 'Больше ответов в день с одного аккаунта выглядит как спам.' },
      { label: 'Ссылка на приложение не чаще', value: String(c.link_every ?? 4), opts: [['3', '1 из 3'], ['4', '1 из 4'], ['5', '1 из 5']], set: (v) => set({ link_every: Number(v) }), note: 'Остальные ответы только польза. Где площадка запрещает ссылки, Башир советует без неё.' },
      { label: 'Говорить, что ты автор Living Muslim', fixed: 'Всегда, если есть ссылка: «я делаю приложение»' },
      { label: 'Один и тот же текст дважды', fixed: 'Никогда: каждый ответ свой' },
      { label: 'Reddit, первые 21 день', fixed: 'Только польза: без ссылок и без рассказов о приложении' },
    ];
    never = 'публиковать сам и заходить в твои аккаунты, писать людям в личку, ставить ссылку там, где её запрещают, спорить о мазхабах, фетвах и политике, отвечать рекламой на чужое горе, брать посты старше 7 дней.';
  } else if (id === 'safir') {
    const c = d.safir?.cfg ?? {};
    const set = (p: Parameters<typeof safirCfgSet>[0]) => safirCfgSet(p).then(reload);
    rows = [
      { label: 'Публиковать ролик или пост', fixed: 'Только после твоего «Опубликовать»' },
      { label: 'Аят дня в Telegram', value: c.tg_auto ? 'auto' : 'ask', opts: [['ask', 'Спрашивать'], ['auto', 'Аят сам']], set: (v) => set({ tg_auto: v === 'auto' }), note: 'Текст аята и перевод из Корана в приложении, ИИ их не пишет' },
      { label: 'Платное видео', fixed: 'Только по кнопке «Снимать», в пределах месячного лимита' },
      { label: 'Лимит в месяц', value: String(c.budget ?? 40), opts: [['15', '$15'], ['40', '$40'], ['120', '$120']], set: (v) => set({ budget: Number(v) }) },
    ];
    never = 'публиковать без тебя (кроме аята, если разрешишь), рисовать лица крупно, детей, женщин крупным планом, пророков и сахабов, ставить музыку, писать арабский текст ИИ, отвечать людям в комментариях (это Башир).';
  } else if (id === 'muallim') {
    rows = muallimRules(d.muallim?.cfg ?? {}, (p) => muallimCfg(p).then(reload));
    never = 'публиковать курс без тебя, выпускать курс о вере без твоего «Проверено», копировать чужие видео, делать платный курс по одному чужому видео, менять цены и оплату.';
  } else if (id === 'mentor') {
    rows = [
      { label: 'Отвечать людям и вести их план', fixed: 'Сам, до 50 сообщений человеку в день' },
      { label: 'Проверка ответов', fixed: 'Хадиджа, каждый ответ. Строка в утренней сводке' },
      { label: 'Опасный ответ', fixed: 'Тебе сразу: придуманный хадис, фетва, совет вместо врача, цена' },
      { label: 'Техническая проверка', fixed: 'Хаким, три раза в день: план, ответ, напоминание' },
      { label: 'Подсказка о другом сервисе', fixed: 'Не чаще одной в день, человек может выключить' },
      { label: 'Новые правила из «Обучения»', fixed: 'Работают только после твоего «Принять»' },
      { label: 'Экзамен', fixed: '1-го числа, 16 направлений по 12 вопросов. Проверяет отдельный ИИ' },
      { label: 'Ошибка в опасном вопросе', fixed: 'Тебе в тот же день. До исправления по этой теме отправляет к врачу или имаму' },
      { label: 'Учёба', fixed: 'Воскресенье вечером, три направления, только серьёзные источники' },
      { label: 'Правило, с которым ответы стали хуже', fixed: 'Снимает сам' },
    ];
    never = 'давать фетвы, ставить диагнозы и назначать лекарства, называть цены, читать анкеты и чаты Никаха, круги и личные сообщения, хранить разговоры у нас.';
  } else if (id === 'kutubi') {
    rows = kutubiRules(d.kutubi?.cfg ?? {}, (p) => kutubiCfgSet(p).then(reload));
    never = 'брать книги из пиратских каналов и сайтов, ставить платную книгу для всех без твоего «Есть разрешение», ставить книгу из Telegram без тебя, скачивать с сайтов издательств и магазинов.';
  } else if (id === 'muhtasib') {
    rows = [
      { label: 'Скрыть спам, грубость, мошенничество', fixed: 'Сам, до твоего решения (выключается в его настройках)' },
      { label: 'Блок, запрет писать, удаление', fixed: 'Только ты, одним тапом' },
      { label: '«Проверен» у гида и учительницы', fixed: 'Только ты: это вопрос доверия' },
      { label: 'Срочное: угроза, ребёнок, сбор денег', fixed: 'Сразу через Хадиджу; ночью будят угроза и ребёнок' },
      { label: 'Человек, на которого пожаловались', fixed: 'Всегда получает причину и кнопку «Не согласен»' },
      { label: 'Новые навыки', fixed: 'Предлагает после 3 твоих одинаковых решений, включаешь ты' },
    ];
    never = 'наказывать людей сам, раскрывать, кто пожаловался, показывать тебе открытое фото сестры, передавать имена людей модели, трогать деньги.';
  } else if (id === 'rashid') {
    const c = d.rashid?.cfg ?? {};
    rows = [
      { label: 'Новые адреса в IndexNow и карта сайта в Google', fixed: 'Сам, каждый день в 07:20' },
      { label: '«Запросить индексацию» в Search Console', fixed: 'Только ты: Google не даёт это роботам. Рашид даёт ссылку' },
      { label: 'Замечания к статье «SEO Geo»', fixed: 'Отправляешь ты кнопкой «Вернуть авторам с замечаниями Рашида»' },
      { label: 'Задачи команде из недельного отчёта', fixed: 'Только после твоего «Подтвердить»' },
      { label: 'Новые навыки', fixed: 'Предлагает сам, включаешь ты' },
      { label: 'Лимит расходов в месяц', value: String(c.limit || 60), opts: [['30', '$30'], ['60', '$60'], ['100', '$100']], set: (v) => rashidCfgSet({ limit: Number(v) }).then(reload), note: 'Claude (Sonnet каждый день, Opus по понедельникам) и Treg вместе. Дойдёт до лимита, остановится, Хадиджа скажет.' },
    ];
    never = 'менять сайт, код, базу и статьи, публиковать, трогать деньги и выкладку, покупать ссылки и отзывы, писать текст ради робота в ущерб человеку.';
  }
  return (
    <div className="hq-rules">
      <p className="tiny">Здесь решаешь, что помощник делает без тебя. Начинаем осторожно, отпускаешь, когда доверяешь.</p>
      {id === 'khabar' && <KhabarTrust s={d.khabar} reload={reload} />}
      {rows.map((r) => <RuleItem key={`${id}${r.label}${r.value ?? ''}`} r={r} />)}
      {never && <div className="hq-never"><b>Никогда, при любых правилах:</b> {never}</div>}
    </div>
  );
}

// ===== a room =====

function Room({ id, d, reload, back, openManual, tab }: { id: AgentId; d: Data; reload: () => void; back: () => void; openManual: (k: ManualKey) => void; tab?: string }) {
  const a = agentOf(id);
  const [view, setView] = useState<'work' | 'tasks' | 'runs' | 'rules' | 'learn' | 'model' | 'manual'>(tab === 'learn' && id !== 'fb' ? 'learn' : tab === 'tasks' ? 'tasks' : tab === 'runs' && id === 'hakim' ? 'runs' : tab === 'model' && id !== 'fb' && id !== 'mentor' ? 'model' : 'work');
  const tn = id === 'khadija' ? tkCounts(tkAll(d.rashid)).stuck : agentTaskCount(d.rashid, id);
  const [sheet, setSheet] = useState(false);
  const [deep, setDeep] = useState(false);
  const work = id === 'khadija' ? <AdminKhadija onChange={reload} /> : id === 'hakim' ? <AdminHakim /> : id === 'katiba' ? <AdminKatiba /> : id === 'fb' ? <AdminFeedback /> : id === 'amin' ? <AdminAmin onChange={reload} /> : id === 'khazin' ? <AdminKhazin /> : id === 'khabar' ? <AdminKhabar /> : id === 'bashir' ? <AdminBashir /> : id === 'safir' ? <AdminSafir /> : id === 'kutubi' ? <AdminKutubi /> : id === 'muallim' ? <AdminMuallim /> : id === 'mentor' ? <AdminMentor /> : id === 'rashid' ? <AdminRashid /> : id === 'muhtasib' ? <AdminMuhtasib /> : null;
  return (
    <div className={`hq-room r-${id}`}>
      <div className="hq-room-h">
        <button type="button" className="hq-back" onClick={back} aria-label="Назад к команде">‹</button>
        <AgentFace id={id} size={40} />
        <span className="hq-t"><b>{a.name}</b><small>{a.role}</small></span>
        {!pausedOf(d.pz, id) && <PauseKey id={id} d={d.pz} onPause={() => setSheet(true)} onDone={reload} />}
      </div>
      <PauseBand id={id} d={d.pz} onDone={reload} onPause={() => setSheet(true)} />
      {sheet && <PauseSheet id={id} d={d.pz} onClose={() => setSheet(false)} onDone={reload} />}
      <div className="hk-tabs hq-room-tabs">
        <button type="button" aria-pressed={view === 'work'} onClick={() => setView('work')}>Работа</button>
        <button type="button" aria-pressed={view === 'tasks'} onClick={() => setView('tasks')}>Задачи{tn > 0 && <em>{tn}</em>}</button>
        {id === 'hakim' && <button type="button" aria-pressed={view === 'runs'} onClick={() => setView('runs')}>Расписание</button>}
        <button type="button" aria-pressed={view === 'rules'} onClick={() => setView('rules')}>Правила</button>
        {id !== 'fb' && id !== 'safir' && <button type="button" aria-pressed={view === 'learn'} onClick={() => { setView('learn'); setDeep(false); }}>Обучение</button>}
        {id !== 'fb' && id !== 'mentor' && <button type="button" aria-pressed={view === 'model'} onClick={() => setView('model')}>Модель</button>}
        {a.manual.length > 0 && <button type="button" aria-pressed={view === 'manual'} onClick={() => setView('manual')}>Ручные экраны</button>}
      </div>
      {view === 'work' && work}
      {view === 'tasks' && <AgentTasks id={id} d={d} reload={reload} />}
      {view === 'runs' && id === 'hakim' && <HakimRuns />}
      {view === 'rules' && <Rules id={id} d={d} reload={reload} />}
      {view === 'learn' && id === 'mentor' && <StudyBlock d={d.mentor} reload={reload} onView={setDeep} />}
      {view === 'learn' && id !== 'fb' && id !== 'safir' && !(id === 'mentor' && deep) && <AgentLearn agent={id} />}
      {view === 'model' && id !== 'fb' && id !== 'mentor' && <AgentModel id={id} />}
      {view === 'manual' && (
        <div className="hq-links">
          <p className="tiny">На случай, если захочешь проверить сам.</p>
          {a.manual.map((k) => <button key={k} type="button" className="hq-link" onClick={() => openManual(k)}><span className="hq-t">{MANUAL[k][0]}<small>{MANUAL[k][1]}</small></span>{d.manual[k] ? <i className="hq-cnt">{d.manual[k]}</i> : <em>›</em>}</button>)}
        </div>
      )}
    </div>
  );
}

// ===== one chat with the whole team =====

interface Msg { role: 'user' | 'assistant'; content: string }
const CHAT = 'lm.hq.chat';
const CHIPS = ['Что у нас за ночь и что мне сделать сегодня?', '@Хаким откуда пришли люди за неделю?', '@Катиба какие посты зашли лучше всего?', '@Обращения что чаще всего просят люди?', '@Амин что пришло на почту за неделю?', '@Хазин сколько пришло денег за месяц?', '@Сафир что в плане на неделю?', '@Мухтасиб что ждёт решения?'];
const WHO: Record<string, AgentId> = { hakim: 'hakim', katiba: 'katiba', fb: 'fb', amin: 'amin', khazin: 'khazin', khabar: 'khabar', bashir: 'bashir', safir: 'safir', kutubi: 'kutubi', muallim: 'muallim', mentor: 'mentor', rashid: 'rashid', muhtasib: 'muhtasib', khadija: 'khadija' };

/** «[hakim] … [katiba] …» → one line per assistant. Text without a marker is Хаким's. */
function parts(text: string): [AgentId, string][] {
  const out: [AgentId, string][] = [];
  const re = /\[(hakim|katiba|fb|amin|khazin|khabar|bashir|safir|kutubi|muallim|mentor|rashid|muhtasib|khadija)\]/g;
  let m: RegExpExecArray | null; let last = 0; let who: AgentId = 'hakim';
  while ((m = re.exec(text))) {
    const t = text.slice(last, m.index).trim();
    if (t) out.push([who, t]);
    who = WHO[m[1]]; last = m.index + m[0].length;
  }
  const t = text.slice(last).trim();
  if (t) out.push([who, t]);
  return out;
}

function TeamChat() {
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem(CHAT) || '[]'); } catch { return []; } });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false);
  const [micErr, setMicErr] = useState('');
  const mic = useRef<Listening | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => () => mic.current?.abort(), []);
  useEffect(() => { try { localStorage.setItem(CHAT, JSON.stringify(msgs.slice(-30))); } catch { /* */ } end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  const startMic = () => {
    if (busy || rec) return;
    setMicErr(''); hush();
    if (!sttAvailable()) { setMicErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона.'); return; }
    const before = q.trim();
    const l = listen('ru-RU', (t) => setQ(before ? `${before} ${t}` : t), (t0, e) => {
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') setMicErr('Нет доступа к микрофону. Разреши его в настройках браузера.');
      else if (t0) setQ(before ? `${before} ${t0}`.trim() : t0);
    });
    if (!l) { setMicErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', content: text }];
    setMsgs(next); setQ(''); setBusy(true);
    try {
      const t = await accessToken();
      const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'hq', messages: next.slice(-12) }) });
      const j = await r.json().catch(() => ({}));
      setMsgs([...next, { role: 'assistant', content: r.ok && j.text ? j.text : r.status === 403 ? 'Команда отвечает только владельцу. Войди своей почтой.' : 'Не получилось ответить, попробуй ещё раз через минуту.' }]);
    } catch { setMsgs([...next, { role: 'assistant', content: 'Нет связи. Попробуй ещё раз.' }]); }
    setBusy(false);
  };
  return (
    <div className="hk-chat hq-chat">
      <p className="tiny">Пиши как в группу: отвечает тот, чьё это дело, или несколько сразу. Позвать одного: @Хаким, @Катиба, @Обращения, @Амин, @Хазин.</p>
      {msgs.map((m, i) => m.role === 'user' ? <div key={i} className="hk-me">{m.content}</div> : (
        <div key={i} className="hq-ans">
          {parts(m.content).map(([who, t], j) => (
            <div key={j} className="hq-from"><AgentFace id={who} size={24} /><div><b>{agentOf(who).name}</b><Rich text={t} /></div></div>
          ))}
        </div>
      ))}
      {busy && <div className="hq-ans hk-typing">Команда смотрит данные…</div>}
      <div ref={end} />
      <div className="hk-chips">{CHIPS.map((c) => <button key={c} type="button" onClick={() => ask(c)} disabled={busy}>{c}</button>)}</div>
      <form className={`hk-input${rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); if (rec) mic.current?.stop(); else void ask(q); }}>
        <textarea value={q} onChange={(e) => setQ(e.target.value)} readOnly={rec} placeholder={rec ? 'Говори… Нажми ■, когда закончишь' : 'Спроси команду…'} rows={1} maxLength={2000} />
        {rec ? <button type="submit" className="hk-mic on" aria-label="Остановить запись"><i /></button>
          : q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
            : <button type="button" className="hk-mic" disabled={busy} onClick={startMic} aria-label="Сказать голосом"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg></button>}
      </form>
      {micErr && <p className="tiny hk-warn">{micErr}</p>}
      {msgs.length > 0 && <button type="button" className="link-btn" onClick={() => setMsgs([])}>Очистить переписку</button>}
    </div>
  );
}

// ===== the old screens =====

function Manual({ d, open }: { d: Data; open: (k: ManualKey) => void }) {
  const groups = AGENTS.filter((a) => a.manual.length);
  return (
    <div className="hq-manual">
      <p className="tiny">Все старые вкладки здесь, ничего не удалено. Они сгруппированы по тому, кто за них отвечает. Когда появится новый помощник, его плитки переедут к нему.</p>
      {groups.map((a) => (
        <div key={a.id} className="hq-grp">
          <h4><AgentFace id={a.id} size={22} />{a.soon ? `Пока без помощника: ${a.id === 'muhtasib' ? 'проверки' : 'деньги'}` : `Под присмотром: ${a.name}`}</h4>
          <div className="hq-tiles">
            {a.manual.map((k) => (
              <button key={k} type="button" onClick={() => open(k)}>
                <b>{MANUAL[k][0]}</b><small>{MANUAL[k][1]}</small>
                {d.manual[k] ? <i className="hq-cnt">{d.manual[k]}</i> : null}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ===== the page =====

export function OwnerHQ({ screens }: { screens: Record<ManualKey, () => ReactNode> }) {
  const [d, setD] = useState<Data>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>(() => { try { const q = new URLSearchParams(location.search); return q.get('mine') ? 'mine' : q.get('board') || q.get('runs') || q.get('scheme') || q.get('chan') || q.get('hands') || q.get('trust') ? 'team' : 'inbox'; } catch { return 'inbox'; } });
  const [room, setRoom] = useState<{ id: AgentId; v?: string } | null>(() => {
    // a note of Хадиджа about a pause: /hq?agent=bashir opens that assistant's room (api/_pause.js)
    try { const g = new URLSearchParams(location.search).get('agent'); if (g && AGENTS.some((a) => a.id === g)) return { id: g as AgentId }; } catch { /* */ }
    // шаг 5: /hq?runs=1 opens Хаким → «Расписание»
    try { if (new URLSearchParams(location.search).get('runs')) return { id: 'hakim', v: 'runs' }; } catch { /* */ }
    try { const t = askedTab('hq') ?? sessionStorage.getItem('lm.admTab'); sessionStorage.removeItem('lm.admTab'); if (t && AGENTS.some((a) => a.id === t)) return { id: t as AgentId }; } catch { /* */ }
    return null;
  });
  const [man, setMan] = useState<ManualKey | null>(null);
  const [sub, setSub] = useState<TeamSub>(() => { try { const q = new URLSearchParams(location.search); return q.get('board') ? 'board' : q.get('scheme') ? 'scheme' : q.get('links') ? 'links' : q.get('chan') ? 'chan' : q.get('hands') ? 'hands' : q.get('trust') ? 'trust' : q.get('office') && wide() ? 'office' : 'list'; } catch { return 'list'; } });
  const top = useRef<HTMLDivElement>(null);
  // «Мои задачи» (17.12.2026): the list for the number on the tab; the tab itself keeps it fresh
  const [mine, setMine] = useState<MyTask[]>([]);
  useEffect(() => { myLoad().then(setMine).catch(() => {}); }, []);
  const [seeded, setSeeded] = useState(false); // a room opened by a link waits a moment for that copy, not for the server
  // each assistant's part is shown as it comes; the first open starts from the copy on this device (src/hqCache.ts)
  const reload = () => {
    setLoading(true);
    loadAll([], true).then(setD).finally(() => setLoading(false));
  };
  /** After a change inside a room: its own data, the tasks and the pauses. */
  const reloadRoom = (id: AgentId) => { void loadParts([...new Set<Key>([...PARTS[id], 'pz', 'hakim', 'rashid'])], true); };
  useEffect(() => {
    const off = hqOn((k, v) => { if (k in LOADERS && v != null) setD((o) => ({ ...o, [k]: v, at: o.at || Date.now() })); });
    void hqSnapGet<Data>().then((s) => {
      setSeeded(true);
      if (!s) return;
      const { at, ...parts } = s;
      hqSeed(parts);
      setD((o) => { const n = { ...o, at: o.at || at } as unknown as Record<string, unknown>; for (const k of Object.keys(LOADERS)) n[k] = hqPeek(k) ?? n[k]; return n as unknown as Data; });
    });
    loadAll(room ? PARTS[room.id] : []).then(setD).finally(() => setLoading(false));
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadAll().then(setD).catch(() => {}); }, 300000);
    return () => { off(); clearInterval(t); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (room) setView('team'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // «Идёт сейчас»: while a video is shot or the site is rebuilt, look again every 30 s, only at that part. A task Claude
  // took can wait for days, the usual refresh is enough for it.
  const runs = serverRuns(d.safir, d.rashid);
  const watchSf = runs.some((r) => r.agent === 'safir' && r.key.startsWith('sf'));
  const watchTk = tkAll(d.rashid).some((x) => claudeStep(x) === 3);
  useEffect(() => {
    if (!watchSf && !watchTk) return undefined;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void loadParts([...(watchSf ? ['safir' as const] : []), ...(watchTk ? ['rashid' as const] : [])], false);
    }, 30000);
    return () => clearInterval(t);
  }, [watchSf, watchTk]);
  // posts of people without the model's note: ask once per load, then show the notes
  const asked = useRef(new Set<number>());
  useEffect(() => {
    const ids = (d.uposts ?? []).filter((x) => x.status === 'review' && !x.ai && !asked.current.has(x.id)).map((x) => x.id);
    if (!ids.length) return;
    ids.forEach((i) => asked.current.add(i));
    upostCheck().then((k) => { if (k > 0) void loadParts(['uposts'], true); }).catch(() => {});
  }, [d.uposts]);
  // An approved idea is on the site: close the message, and the person's assistant tells them (24.12.2026).
  const told = useRef(new Set<number>());
  useEffect(() => {
    const xs = fbShipped(d.fb?.items, d.rashid?.tasks?.list).filter((x) => !told.current.has(x.id));
    if (!xs.length) return;
    xs.forEach((x) => told.current.add(x.id));
    void Promise.allSettled(xs.map((x) => fbSet(x.id, 'done'))).then(() => loadParts(['fb'], true)).catch(() => {});
  }, [d.fb, d.rashid]);
  const scrollTop = () => top.current?.scrollIntoView({ block: 'start' });
  const [navN, setNavN] = useState(0); // a tap on a tab starts that tab from its top (Команда → list, not an open panel)
  const go = (v: View) => { setView(v); setRoom(null); setMan(null); setNavN((x) => x + 1); if (v === 'team' && view === 'team') setSub('list'); scrollTop(); };
  const openRoom = (id: AgentId, v?: string) => { if (v === 'blog') { try { sessionStorage.setItem('lm.ktView', 'blog'); } catch { /* */ } } setView('team'); setRoom({ id, v }); setMan(null); scrollTop(); };
  const openManual = (k: ManualKey) => { setView('manual'); setMan(k); setRoom(null); scrollTop(); };
  const n = d.at ? waitCount(d) : 0;
  const TABS: [View, string][] = [['inbox', 'Решить'], ['team', 'Команда'], ['ask', 'Спросить'], ['manual', 'Вручную'], ['mine', 'Мои задачи']];
  const myN = myCount(mine, tkAll(d.rashid));
  return (
    <div className="hq" ref={top}>
      <nav className="hq-nav" aria-label="Штаб">
        {TABS.map(([v, t]) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => go(v)}>
            <HqIcon v={v} />{t}{v === 'inbox' && n > 0 && <em>{n}</em>}{v === 'mine' && myN > 0 && <em className="my-n">{myN}</em>}
          </button>
        ))}
      </nav>
      <HqRuns server={runs} openRoom={(id, v) => openRoom(id as AgentId, v)} />
      {view === 'inbox' && <Inbox d={d} loading={loading} reload={reload} openRoom={openRoom} openManual={openManual} />}
      {view === 'team' && (room ? seeded && <Room key={`${room.id}-${room.v ?? ''}`} id={room.id} tab={room.v} d={d} reload={() => reloadRoom(room.id)} back={() => { const id = room.id; setRoom(null); void loadParts(PARTS[id], false); }} openManual={openManual} /> : <Team key={navN} d={d} openRoom={(id, v) => openRoom(id, v)} reload={reload} sub={sub} setSub={setSub} decide={n} openInbox={() => go('inbox')} />)}
      {view === 'ask' && <TeamChat />}
      {view === 'mine' && <MyTasks team={tkAll(d.rashid)} reload={reload} openRoom={(id) => openRoom(id as AgentId)} onList={setMine} />}
      {view === 'manual' && (man ? (
        <div className="hq-man-open">
          <div className="hq-room-h"><button type="button" className="hq-back" onClick={() => { setMan(null); reload(); }} aria-label="Назад">‹</button><span className="hq-t"><b>{MANUAL[man][0]}</b><small>{MANUAL[man][1]}</small></span></div>
          {screens[man]()}
        </div>
      ) : <Manual d={d} open={openManual} />)}
    </div>
  );
}

function HqIcon({ v }: { v: View }) {
  const p = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (v === 'inbox') return <svg {...p}><path d="M4 13l3-8h10l3 8v6H4z" /><path d="M4 13h5l1 2h4l1-2h5" /></svg>;
  if (v === 'team') return <svg {...p}><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M3 19c0-3 3-5 6-5s6 2 6 5M15 15c3 0 6 1.5 6 4" /></svg>;
  if (v === 'ask') return <svg {...p}><path d="M4 5h16v10H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>;
  if (v === 'mine') return <svg {...p}><rect x="3.5" y="4" width="5" height="15" rx="1.5" /><rect x="9.5" y="4" width="5" height="10" rx="1.5" /><rect x="15.5" y="4" width="5" height="6" rx="1.5" /></svg>;
  return <svg {...p}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>;
}
