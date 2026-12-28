// «Офис» помощников: the team drawn as an isometric hall in the «Двор мечети» style (08.12.2026, mockup
// /mnt/project-files/hq-office/mockup.png approved by Ильгиз «Утверждаю»; only for the laptop).
// Nothing here is drawn for beauty alone: every desk shows the same data the Штаб already loads. A bubble = what the
// assistant does now (its task in work, a task waiting, what it did by itself today); a walk to another desk = a task
// sent in the last 20 minutes (owner's tasks are carried by Хадиджа from the golden desk); a red folder = a task stuck
// ≥ 3 days; a dark lamp and «zz» = pause or off. «Прокрутить день» replays the day from the task times.
// Plain SVG + CSS (no 3D engine), a separate chunk loaded only when «Офис» is opened.
import { useEffect, useMemo, useRef, useState } from 'react';
import { TeamFace, TEAM } from './TeamFace';
import { selfDone, type TkData } from './TeamTasks';
import { agentOf, type AgentId } from '../hq';
import { RS_TO, type RsTask } from '../rashid';
import { pauseLine, pausedOf, STOPS, type PauseData } from '../teamPause';
import { tkAll, tkFromFace, tkLater, tkWhen } from '../teamTasks';
import { currentTheme } from '../theme';
import { PauseKey } from './TeamPause';

export interface OfficeProps {
  d: TkData & { pz: PauseData | null };
  decide: number;
  openRoom: (id: AgentId, v?: string) => void;
  openInbox: () => void;
  onPause: (id: AgentId) => void;
  reload: () => void;
}

// ===== geometry: a 14 × 13 hall, tiles 60 × 30, walls 4.2 high =====
const TW = 30, TH = 15, ZH = 30, GW = 14, GD = 14, WALLH = 4.2;
const OX = GD * TW + 10, OY = WALLH * ZH + 20;
const VW = (GW + GD) * TW + 20, VH = (GW + GD) * TH + WALLH * ZH + 50;
type Pt = [number, number];
const P = (gx: number, gy: number, z = 0): Pt => [OX + (gx - gy) * TW, OY + (gx + gy) * TH - z * ZH];
const pts = (...ps: Pt[]) => ps.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
};

type Id = 'khadija' | 'hakim' | 'katiba' | 'amin' | 'khabar' | 'bashir' | 'rashid' | 'muhtasib' | 'khazin';
// Brothers in the main hall, sisters (Хадиджа, Катиба) in their own part behind a glass partition (Ильгиз, 08.12).
const IDS: Id[] = ['hakim', 'khazin', 'amin', 'rashid', 'muhtasib', 'khabar', 'bashir', 'katiba', 'khadija'];
const GRID: Pt[] = [[1.8, 2.3], [5.0, 2.3], [8.2, 2.3], [11.4, 2.3], [3.0, 5.9], [6.2, 5.9], [9.4, 5.9], [3.6, 10.6], [8.0, 10.6]];
const OWNER: Pt = [12.0, 5.8];
/** The glass partition: along gy = GLASS from the left wall to the door at its right end. */
const GLASS = 9.0, DOOR = 12.1;
const SHE = new Set<string>(['katiba', 'khadija']);
const SHORT: Record<Id, string> = { khadija: 'Хадиджа', hakim: 'Хаким', katiba: 'Катиба', amin: 'Амин', khabar: 'Хабар', bashir: 'Башир', rashid: 'Рашид', muhtasib: 'Мухтасиб', khazin: 'Хазин' };
const DAT: Record<string, string> = { hakim: 'Хакиму', rashid: 'Рашиду', katiba: 'Катибе', khabar: 'Хабару', bashir: 'Баширу', muhtasib: 'Мухтасибу', amin: 'Амину', khazin: 'Хазину', khadija: 'Хадидже', owner: 'тебе', blog: 'авторам блога' };
const SKIN: Record<string, string> = { brother: '#e6c3a3', brother2: '#c99572', brother3: '#f1d3b8', sister: '#a8754c', pair: '#e6c3a3' };
const BEARD: Record<string, string> = { brother: '#2a1d14', brother2: '#1c140e', brother3: '#4a3322', pair: '#2a1d14' };
const WALK_MS = 20 * 60000;
const BUB_W = 168, BUB_H = 22;
const DAY = 86400000;
const cut = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const hm = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
const amsDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' });

/** Start of today in Amsterdam at 08:00 (or the start of the day when it is earlier). */
function dayStart(now: number) {
  const d = amsDay(now);
  for (let h = -3; h <= 3; h++) {
    const t = Date.parse(`${d}T08:00:00Z`) - h * 3600000;
    if (hm(t) === '08:00' && amsDay(t) === d) return t <= now ? t : now - 3600000;
  }
  return now - 6 * 3600000;
}

// ===== what one task was at a moment T (for now and for the replay) =====
const tSent = (x: RsTask) => Date.parse(x.sent || x.at);
const tAt = (s?: string) => (s ? Date.parse(s) : Infinity);
type TSt = 'wait' | 'work' | 'done' | 'none';
function stAt(x: RsTask, T: number, live: boolean): TSt {
  if (live) {
    if (x.st === 'new' || tkLater(x)) return 'none';
    return x.st === 'done' || x.st === 'no' ? 'done' : x.st === 'took' ? 'work' : 'wait';
  }
  if (x.st === 'new' || tSent(x) > T) return 'none';
  if ((x.st === 'done' || x.st === 'no') && tAt(x.done || x.ans_at) <= T) return 'done';
  if (tAt(x.took) <= T) return 'work';
  return 'wait';
}
const stuckAt = (x: RsTask, T: number, live: boolean) => { const s = stAt(x, T, live); return (s === 'wait' || s === 'work') && T - tSent(x) >= 3 * DAY; };

interface Desk { id: Id; hired: boolean; pause: string | null; off: boolean; tone: 'ok' | 'wait' | 'bad' | 'zz' | 'away' | 'idle' | 'gray'; line: string; full: string; stuck: number; wait: number; work: number; done: number; self: number }
interface Walk { key: string; who: string; from: string; to: string; t: string; at: number }
interface Ev { at: number; who: string; t: string; sub?: string; bad?: boolean }

function hiredOf(d: OfficeProps['d'], id: Id) {
  if (id === 'amin') return !!d.amin?.connected;
  if (id === 'khazin') return !!d.khazin?.hired;
  if (id === 'khabar') return !!d.khabar?.cfg?.hired;
  if (id === 'bashir') return !!d.bashir?.cfg?.hired;
  if (id === 'rashid') return !!d.rashid?.cfg?.hired;
  if (id === 'muhtasib') return !!d.mh?.cfg?.hired;
  return true;
}

function compute(d: OfficeProps['d'], T: number, live: boolean) {
  const all = tkAll(d.rashid);
  const walks: Walk[] = [];
  for (const x of all) {
    const s = tSent(x);
    if (x.st !== 'new' && s <= T && T - s < WALK_MS && x.to !== 'blog') {
      const from = tkFromFace(x.from) ?? 'owner';
      const who = from === 'owner' ? 'khadija' : from;
      if (who !== x.to && (IDS as string[]).includes(who)) walks.push({ key: `s${x.id}`, who, from, to: x.to, t: x.t, at: s });
    }
    const a = tAt(x.ans_at || x.done);
    if (x.to !== 'owner' && (IDS as string[]).includes(x.to) && a <= T && T - a < WALK_MS && (x.st === 'done' || x.ans)) {
      const back = tkFromFace(x.from) ?? 'owner';
      if (back !== x.to) walks.push({ key: `a${x.id}`, who: x.to, from: x.to, to: back, t: `Ответ: ${x.t}`, at: a });
    }
  }
  walks.sort((a, b) => b.at - a.at);
  const walking = walks.filter((w, i) => walks.findIndex((v) => v.who === w.who) === i).slice(0, 3);
  const away = new Map(walking.map((w) => [w.who, w]));
  const desks: Desk[] = IDS.map((id) => {
    const mine = id === 'khadija' ? all.filter((x) => stuckAt(x, T, live)) : all.filter((x) => x.to === id);
    const sts = mine.map((x) => [x, stAt(x, T, live)] as const);
    const stuckL = mine.filter((x) => stuckAt(x, T, live));
    const workL = sts.filter(([, s]) => s === 'work').map(([x]) => x).sort((a, b) => (b.took || b.at).localeCompare(a.took || a.at));
    const waitL = sts.filter(([, s]) => s === 'wait').map(([x]) => x);
    const doneToday = sts.filter(([x, s]) => s === 'done' && amsDay(tAt(x.done || x.ans_at)) === amsDay(T)).length;
    const selfL = selfDone(d, id).filter((s) => !s.at || (Date.parse(s.at) <= T && amsDay(Date.parse(s.at)) === amsDay(T)));
    const hired = hiredOf(d, id);
    const pz = live ? pausedOf(d.pz, id as AgentId) : null;
    const base = { id, hired, pause: pz ? pauseLine(pz) : null, off: pz?.mode === 'off', stuck: stuckL.length, wait: id === 'khadija' ? 0 : waitL.length, work: id === 'khadija' ? 0 : workL.length, done: doneToday, self: selfL.length };
    const w = away.get(id);
    const free = `Свободен${SHE.has(id) ? 'а' : ''}`;
    if (!hired) return { ...base, tone: 'gray' as const, line: 'Ещё не нанят', full: 'Ещё не нанят: открой комнату, одна кнопка' };
    if (pz) return { ...base, tone: 'zz' as const, line: cut(pauseLine(pz), 22), full: pauseLine(pz) };
    if (w) return { ...base, tone: 'away' as const, line: w.to === 'owner' ? `Несёт тебе ответ` : `${SHE.has(id) ? 'Пошла' : 'Пошёл'} к ${DAT[w.to] ?? w.to}`, full: w.t };
    if (id === 'khadija' && stuckL.length) return { ...base, tone: 'bad' as const, line: `Зависло задач: ${stuckL.length}`, full: 'Напомнит в вечерней сводке' };
    if (stuckL[0]) return { ...base, tone: 'bad' as const, line: cut(stuckL[0].t, 24), full: `Стоит ${Math.floor((T - tSent(stuckL[0])) / DAY)} дн.: ${stuckL[0].t}` };
    if (workL[0]) return { ...base, tone: 'ok' as const, line: cut(workL[0].t), full: `Сейчас: ${workL[0].t}` };
    if (waitL[0]) return { ...base, tone: 'wait' as const, line: cut(`Ждёт: ${waitL[0].t}`), full: `Ждёт: ${waitL[0].t}` };
    if (id === 'amin' && d.amin?.st?.block) return { ...base, tone: 'bad' as const, line: 'Нужен тариф Zoho', full: 'Zoho не пускает: нужен тариф Mail Lite' };
    if (selfL[0]) return { ...base, tone: 'ok' as const, line: cut(selfL[0].t), full: `Сам сделал: ${selfL[0].t}` };
    return { ...base, tone: 'idle' as const, line: free, full: agentOf(id as AgentId)?.does ?? free };
  });
  // the feed of the day: tasks moving + what each did by itself, newest first
  const evs: Ev[] = [];
  const day = amsDay(T);
  const push = (at: number, e: Omit<Ev, 'at'>) => { if (at <= T && amsDay(at) === day) evs.push({ at, ...e }); };
  for (const x of all) {
    if (x.st === 'new') continue;
    const from = tkFromFace(x.from);
    const to = RS_TO[x.to] ?? x.to;
    push(tSent(x), { who: from ?? 'khadija', t: from ? `${SHORT[from as Id] ?? from} → ${to}: задача` : `Твоя задача → ${to}`, sub: x.t });
    if (x.took) push(Date.parse(x.took), { who: x.to, t: `${to} ${SHE.has(x.to) ? 'взяла' : 'взял'} в работу`, sub: x.t });
    if (x.ans_at) push(Date.parse(x.ans_at), { who: x.to, t: `${to} ${SHE.has(x.to) ? 'ответила' : 'ответил'}`, sub: x.t });
    if (x.st === 'done' && x.done) push(Date.parse(x.done), { who: x.to, t: `Сделано: ${to}`, sub: x.res || x.t });
  }
  for (const id of IDS) for (const s of selfDone(d, id)) if (s.at) push(Date.parse(s.at), { who: id, t: SHORT[id], sub: s.t + (s.ok && s.ok !== '✓' ? ` · ${s.ok}` : ''), bad: s.ok === 'стоит' || s.ok === 'ошибка' });
  for (const l of d.pz?.log ?? []) push(Date.parse(l.at), { who: l.agent, t: `${SHORT[l.agent as Id] ?? l.agent}: ${l.what}` });
  evs.sort((a, b) => b.at - a.at);
  return { desks, walking, evs: evs.slice(0, 40), stuckAll: all.filter((x) => stuckAt(x, T, live)) };
}

// ===== drawing =====
function Box({ x0, y0, z0, dx, dy, dz, top, left, right }: { x0: number; y0: number; z0: number; dx: number; dy: number; dz: number; top: string; left: string; right: string }) {
  const x1 = x0 + dx, y1 = y0 + dy, z1 = z0 + dz;
  return (
    <>
      <polygon points={pts(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1))} fill={left} />
      <polygon points={pts(P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1))} fill={right} />
      <polygon points={pts(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1))} fill={top} />
    </>
  );
}

function Person({ id, x, y, stand = false, sleep = false, cls = '' }: { id: string; x: number; y: number; stand?: boolean; sleep?: boolean; cls?: string }) {
  const m = TEAM[id] ?? TEAM.hakim;
  const look = m.look;
  const sister = look === 'sister';
  const skin = sleep ? shade(SKIN[look], 0.8) : SKIN[look];
  const shirt = shade(m.c2, sister ? 0.8 : 0.95);
  const b = stand ? -14 : 0;
  const hy = b - (sleep ? 33 : 38);
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={sleep ? 0.75 : 1}>
      <g className={cls}>
        {stand && <><rect x="-6" y="-16" width="5" height="16" rx="2" fill="#3a2a20" className="hqo-leg l" /><rect x="1" y="-16" width="5" height="16" rx="2" fill="#3a2a20" className="hqo-leg r" /></>}
        {sister ? (
          <>
            <path d={`M-13 ${b} C-13 ${b - 20} -9 ${b - 30} 0 ${b - 30} C9 ${b - 30} 13 ${b - 20} 13 ${b}Z`} fill={shirt} />
            <path d={`M-10 ${hy + 6} C-11 ${hy - 10} -5 ${hy - 13} 0 ${hy - 13} C5 ${hy - 13} 11 ${hy - 10} 10 ${hy + 6} C8 ${hy + 12} -8 ${hy + 12} -10 ${hy + 6}Z`} fill={shirt} />
            <ellipse cx="0" cy={hy} rx="6.5" ry="8" fill={skin} />
            <path d={`M-6 ${hy - 5} C-3 ${hy - 8} 3 ${hy - 8} 6 ${hy - 5}`} stroke="#f1d896" strokeWidth="1.2" fill="none" />
          </>
        ) : (
          <>
            <path d={`M-13 ${b} C-13 ${b - 20} -9 ${b - 28} 0 ${b - 28} C9 ${b - 28} 13 ${b - 20} 13 ${b}Z`} fill={shirt} />
            <path d={`M-4 ${b - 28} L0 ${b - 24} L4 ${b - 28}`} stroke="#f4f1e8" strokeWidth="1.2" fill="none" />
            <ellipse cx="0" cy={hy} rx="7.5" ry="9" fill={skin} />
            <path d={`M-7.5 ${hy} C-7.5 ${hy + 8} -4 ${hy + 12} 0 ${hy + 12.5} C4 ${hy + 12} 7.5 ${hy + 8} 7.5 ${hy} C6 ${hy + 4} 3 ${hy + 5} 0 ${hy + 5} C-3 ${hy + 5} -6 ${hy + 4} -7.5 ${hy}Z`} fill={BEARD[look] ?? '#2a1d14'} />
            {look === 'brother3'
              ? <path d={`M-7.5 ${hy - 2} C-8 ${hy - 11} 8 ${hy - 11} 7.5 ${hy - 2} C6 ${hy - 6} -6 ${hy - 6} -7.5 ${hy - 2}Z`} fill={BEARD[look]} />
              : <><path d={`M-7.5 ${hy - 4} C-7.5 ${hy - 12} 7.5 ${hy - 12} 7.5 ${hy - 4}Z`} fill="#f4f1e8" /><path d={`M-7 ${hy - 5} H7`} stroke="#d9b25f" strokeWidth=".8" strokeDasharray="1.5 1.5" /></>}
          </>
        )}
      </g>
    </g>
  );
}

function archPts(u0: number, u1: number, v0: number, v1: number, plane: (u: number, v: number) => Pt) {
  const w = u1 - u0;
  const out: [number, number][] = [[u0, v0], [u0, v1]];
  for (let i = 1; i <= 12; i++) { const a = ((180 - (60 * i) / 12) * Math.PI) / 180; out.push([u1 + w * Math.cos(a), v1 + w * Math.sin(a) * 0.75]); }
  for (let i = 12; i >= 0; i--) { const a = ((60 * i) / 12 * Math.PI) / 180; out.push([u0 + w * Math.cos(a), v1 + w * Math.sin(a) * 0.75]); }
  out.push([u1, v0]);
  return out.map(([u, v]) => plane(u, v));
}

/** A walk between two desks along the corridors between the rows. */
function route(a: Pt, b: Pt): Pt[] {
  const lanes = [4.45, 7.65, 10.85, 12.9];
  const lane = (x: number) => lanes.reduce((p, l) => (Math.abs(l - (x + 1.3)) < Math.abs(p - (x + 1.3)) ? l : p), lanes[0]);
  // from one side of the glass to the other: through the door at its right end
  const la = (a[1] < GLASS) !== (b[1] < GLASS) ? 12.9 : lane(a[0]);
  const ya = a[1] + 0.65, yb = b[1] + 0.65;
  const bx = b[0] + (la > b[0] ? 1.65 : -0.35);
  return [[a[0] + 1.6, ya], [la, ya], [la, yb], [bx, yb]];
}

export default function HqOffice({ d, decide, openRoom, openInbox, onPause, reload }: OfficeProps) {
  const [now, setNow] = useState(() => Date.now());
  const [replay, setReplay] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pick, setPick] = useState<Id | null>(null);
  const [night, setNight] = useState<boolean>(() => currentTheme() === 'dark');
  const [still, setStill] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [mirror, setMirror] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [w, setW] = useState(900);
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 900));
  useEffect(() => { const f = () => setVh(window.innerHeight); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const stage = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // zooming in keeps the middle of the hall in the middle; drag the scrollbars or the trackpad to look around
  useEffect(() => { const el = scroller.current; if (el) { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; el.scrollTop = (el.scrollHeight - el.clientHeight) / 2.4; } }, [zoom]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { const s = svg.current; if (!s) return; if (still) s.pauseAnimations(); else s.unpauseAnimations(); }, [still]);
  useEffect(() => { const f = () => { if (document.hidden) svg.current?.pauseAnimations(); else if (!still) svg.current?.unpauseAnimations(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [still]);
  const start = dayStart(now);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setReplay((r) => { const n = (r ?? start) + 10 * 60000; if (n >= Date.now()) { setPlaying(false); return null; } return n; }), 350);
    return () => clearInterval(t);
  }, [playing, start]);
  const live = replay == null;
  const T = replay ?? now;
  const { desks, walking, evs, stuckAll } = useMemo(() => compute(d, T, live), [d, T, live]);
  const pos = (i: number): Pt => (mirror ? [GRID[i][1], GRID[i][0]] : GRID[i]);
  const own: Pt = mirror ? [OWNER[1], OWNER[0]] : OWNER;
  const M = (gx: number, gy: number): Pt => (mirror ? [gy, gx] : [gx, gy]);
  const Q = (gx: number, gy: number, z = 0) => { const [a, b] = M(gx, gy); return P(a, b, z); };
  const deskOf = (id: string): Pt => (id === 'owner' ? [OWNER[0] - 0.2, OWNER[1] + 0.2] : GRID[Math.max(0, IDS.indexOf(id as Id))]);
  // fit the whole hall into the stage (width and the laptop's height), then the owner's zoom on top of it
  const fit = Math.max(0.5, Math.min(1.25, (w - 8) / VW, (Math.max(560, vh - 190) - 110) / VH));
  const k = fit * zoom;
  // bubbles stay the same size at any zoom (not scaled with the hall) and never cover each other
  const bubs = useMemo(() => {
    const placed: { x: number; y: number; w: number }[] = [];
    const list = desks.map((x, i) => {
      const [gx, gy] = pos(i);
      const [bx, by0] = P(gx - 0.2, gy - 0.2, 0.42);
      return { ...x, x: bx * k, y: (by0 - 44 + (x.tone === 'away' || x.tone === 'gray' ? 18 : 0)) * k, w: Math.min(BUB_W, 46 + (SHORT[x.id].length + x.line.length) * 6.1) };
    }).sort((a, b) => a.y - b.y);
    // a bubble that would cover another one moves one step up or down; if both are taken, it gets narrower instead
    const hit = (b: { x: number; y: number; w: number }) => placed.filter((p) => Math.abs(p.x - b.x) < (p.w + b.w) / 2 + 4 && Math.abs(p.y - b.y) < BUB_H + 3);
    for (const b of list) {
      const y0 = b.y;
      const free = [0, -(BUB_H + 3), BUB_H + 3].find((dy) => !hit({ ...b, y: y0 + dy }).length);
      if (free != null) b.y = y0 + free;
      else for (const p of hit(b)) b.w = Math.max(64, Math.min(b.w, 2 * (Math.abs(p.x - b.x) - p.w / 2 - 4)));
      placed.push(b);
    }
    return list;
  }, [desks, k, mirror]); // eslint-disable-line react-hooks/exhaustive-deps
  const theme = night ? 'n' : 'd';
  const trim = night ? '#8c7440' : '#c8a86a';
  const working = desks.filter((x) => x.hired && !x.pause).length;
  const paused = desks.filter((x) => x.pause).length;
  const doneToday = desks.reduce((s, x) => s + x.done + x.self, 0);

  // depth-sorted items
  const items: { z: number; el: JSX.Element }[] = [];
  const [dTop, dL, dR] = night ? ['#5e4129', '#4a3220', '#3d2919'] : ['#8a5a32', '#6d4425', '#5a371d'];
  desks.forEach((x, i) => {
    const [gx, gy] = pos(i);
    const m = TEAM[x.id];
    const sleep = x.tone === 'zz' || x.tone === 'gray';
    const lit = !sleep;
    items.push({ z: gx + gy - 1.1, el: (
      <g key={`c${x.id}`}>
        <Box x0={gx - 0.55} y0={gy - 0.55} z0={0} dx={0.6} dy={0.6} dz={0.42} top={shade(m.c2, 1.3)} left={m.c2} right={shade(m.c2, 0.8)} />
        <Box x0={gx - 0.62} y0={gy - 0.62} z0={0.42} dx={0.6} dy={0.14} dz={0.8} top={shade(m.c2, 1.3)} left={shade(m.c2, 1.1)} right={shade(m.c2, 0.9)} />
        <Box x0={gx - 0.62} y0={gy - 0.62} z0={0.42} dx={0.14} dy={0.6} dz={0.8} top={shade(m.c2, 1.3)} left={shade(m.c2, 1.1)} right={shade(m.c2, 0.9)} />
      </g>
    ) });
    if (x.hired && x.tone !== 'away') {
      const [sx, sy] = P(gx - 0.2, gy - 0.2, 0.42);
      items.push({ z: gx + gy - 0.4, el: <Person key={`p${x.id}`} id={x.id} x={sx} y={sy + 4} sleep={sleep} cls={x.tone === 'ok' ? 'hqo-bob' : ''} /> });
    }
    const [lx, ly] = P(gx + 0.65, gy + 0.65, 0.75);
    const a = P(gx + 0.2, gy + 0.75, 0.75), b = P(gx + 0.75, gy + 0.2, 0.75), c = P(gx + 0.75, gy + 0.2, 1.22), e = P(gx + 0.2, gy + 0.75, 1.22);
    const [mx, my] = P(gx + 0.475, gy + 0.475, 0.98);
    const [tx, ty] = P(gx + 1.05, gy + 0.3, 0.75);
    items.push({ z: gx + gy + 1, el: (
      <g key={`d${x.id}`} className="hqo-desk" onClick={() => setPick(x.id)} role="button" aria-label={`${SHORT[x.id]}: ${x.full}`}>
        <Box x0={gx} y0={gy} z0={0} dx={1.3} dy={1.3} dz={0.75} top={dTop} left={dL} right={dR} />
        {lit && <ellipse cx={lx} cy={ly} rx={night ? 30 : 16} ry={night ? 14 : 8} fill={`url(#hqo-glow-${theme})`} />}
        <polygon points={pts(a, b, c, e)} fill={lit ? '#2b2b2f' : '#4a4a4e'} />
        <circle cx={mx} cy={my} r="3" fill={lit ? m.c1 : '#777'} />
        {lit && <polyline points={pts(e, c)} stroke={m.c1} strokeWidth="2" opacity=".9" />}
        <rect x={tx - 3} y={ty - 11} width="6" height="9" rx="2" fill={lit ? '#f3c55e' : '#6b6253'} stroke="#8c6a2a" strokeWidth=".8" />
        <path d={`M${tx - 3} ${ty - 11} L${tx} ${ty - 15} L${tx + 3} ${ty - 11}Z`} fill="#8c6a2a" />
        {x.stuck > 0 && (
          <g className="hqo-folder">
            <Box x0={gx + 0.75} y0={gy + 0.75} z0={0.75} dx={0.45} dy={0.4} dz={0.07} top="#e04a3a" left="#a8321f" right="#8a2818" />
            <Box x0={gx + 0.78} y0={gy + 0.78} z0={0.82} dx={0.4} dy={0.35} dz={0.05} top="#fffbf4" left="#ddd" right="#ccc" />
            <Box x0={gx + 0.75} y0={gy + 0.75} z0={0.87} dx={0.45} dy={0.4} dz={0.06} top="#d63a2a" left="#a8321f" right="#8a2818" />
          </g>
        )}
        {pick === x.id && <ellipse cx={P(gx + 0.4, gy + 0.4)[0]} cy={P(gx + 0.4, gy + 0.4)[1] + 6} rx="74" ry="38" fill="rgba(217,178,95,.16)" stroke="#d9b25f" strokeWidth="3" strokeDasharray="8 5" />}
      </g>
    ) });
  });
  // owner's golden desk with the tray «на утверждение»
  const [ogx, ogy] = own;
  items.push({ z: ogx + ogy + 1.5, el: (
    <g key="own" className="hqo-desk" onClick={openInbox} role="button" aria-label={`Твой стол: ${decide} на утверждение`}>
      <Box x0={ogx} y0={ogy} z0={0} dx={mirror ? 2 : 1} dy={mirror ? 1 : 2} dz={0.8} top={night ? '#a8873f' : '#d9b25f'} left={night ? '#8c7036' : '#b8923f'} right={night ? '#735c2b' : '#a07c30'} />
      {decide > 0 && <Box x0={ogx + 0.25} y0={ogy + 0.4} z0={0.8} dx={0.5} dy={0.6} dz={Math.min(0.08 + decide * 0.03, 0.35)} top="#fffbf4" left="#d8ccb3" right="#cbbd9f" />}
    </g>
  ) });
  items.push({ z: ogx + ogy + 1.8, el: (
    <g key="ownc">
      <Box x0={mirror ? ogx + 0.6 : ogx + 1.25} y0={mirror ? ogy + 1.25 : ogy + 0.6} z0={0} dx={mirror ? 0.7 : 0.5} dy={mirror ? 0.5 : 0.7} dz={0.45} top="#1f7a4d" left="#17603c" right="#0f4a2d" />
      <Box x0={mirror ? ogx + 0.55 : ogx + 1.65} y0={mirror ? ogy + 1.65 : ogy + 0.55} z0={0.45} dx={mirror ? 0.8 : 0.12} dy={mirror ? 0.12 : 0.8} dz={0.8} top="#1f7a4d" left="#17603c" right="#0f4a2d" />
    </g>
  ) });
  for (const [pgx, pgy] of ([[0.6, 0.6], [GW - 0.7, 0.6], [0.6, GD - 0.8], [0.6, GLASS - 0.6]] as Pt[]).map(([a, b]) => M(a, b))) {
    const [px, py] = P(pgx, pgy, 0.5);
    const pc = night ? '#235c38' : '#2f7a4a';
    items.push({ z: pgx + pgy, el: (
      <g key={`pl${pgx}${pgy}`}>
        <Box x0={pgx - 0.25} y0={pgy - 0.25} z0={0} dx={0.5} dy={0.5} dz={0.5} top="#b4583a" left="#9a4a30" right="#7d3b26" />
        <path d={`M${px} ${py} C${px - 14} ${py - 10} ${px - 18} ${py - 26} ${px - 6} ${py - 34} C${px - 4} ${py - 22} ${px} ${py - 12} ${px} ${py}Z M${px} ${py} C${px + 14} ${py - 12} ${px + 18} ${py - 28} ${px + 6} ${py - 36} C${px + 4} ${py - 22} ${px} ${py - 12} ${px} ${py}Z M${px} ${py} C${px - 2} ${py - 16} ${px - 1} ${py - 32} ${px + 1} ${py - 42} C${px + 3} ${py - 30} ${px + 2} ${py - 14} ${px} ${py}Z`} fill={pc} />
      </g>
    ) });
  }
  // the glass partition, in 1-unit panes so it sorts in depth with the desks around it
  for (let u = 0; u < DOOR; u += 1) {
    const u1 = Math.min(DOOR, u + 1);
    const g = (x: number, z: number) => Q(x, GLASS, z);
    items.push({ z: u + 0.5 + GLASS + 0.2, el: (
      <g key={`gl${u}`} className="hqo-glass">
        <polygon points={pts(g(u, 0), g(u1, 0), g(u1, 2.3), g(u, 2.3))} fill={night ? 'rgba(150,190,220,.16)' : 'rgba(170,215,235,.32)'} />
        <polyline points={pts(g(u + 0.15, 0.4), g(u + 0.5, 1.9))} stroke="#fff" strokeWidth="1.2" opacity={night ? 0.25 : 0.55} />
        <polyline points={pts(g(u, 0), g(u, 2.3))} stroke={trim} strokeWidth="2" />
        <polyline points={pts(g(u, 2.3), g(u1, 2.3))} stroke={trim} strokeWidth="2.5" />
        <polyline points={pts(g(u, 0.08), g(u1, 0.08))} stroke={trim} strokeWidth="2.5" />
        {u1 === DOOR && <polyline points={pts(g(u1, 0), g(u1, 2.3))} stroke={trim} strokeWidth="2" />}
      </g>
    ) });
  }
  items.sort((a, b) => a.z - b.z);

  // walkers: a figure going along the corridors, again and again while the task is fresh (20 minutes)
  const walkEls = walking.map((wk) => {
    const path = route(deskOf(wk.from === 'owner' ? 'owner' : wk.who), deskOf(wk.to)).map(([gx, gy]) => Q(gx, gy));
    const dpath = `M${path.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L')}`;
    const len = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
    const dur = Math.max(4, len / 40);
    return (
      <g key={wk.key}>
        <path d={dpath} fill="none" stroke={TEAM[wk.who]?.c1 ?? '#8a3354'} strokeWidth="2.2" strokeDasharray="2 6" strokeLinecap="round" opacity=".85" />
        <g>
          <animateMotion dur={`${dur}s`} repeatCount="indefinite" path={dpath} keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="linear" />
          <Person id={wk.who} x={0} y={0} stand cls="hqo-walk" />
          <rect x="8" y="-34" width="10" height="13" rx="1.5" fill="#fffbf4" stroke={TEAM[wk.who]?.c1 ?? '#8a3354'} strokeWidth="1.2" transform="rotate(-12 13 -27)" />
        </g>
      </g>
    );
  });

  const sel = pick ? desks.find((x) => x.id === pick) ?? null : null;
  const selSelf = pick ? selfDone(d, pick).slice(0, 3) : [];
  return (
    <div className={`hqo${night ? ' hqo-night' : ''}${still ? ' hqo-still' : ''}`}>
      <div className="hqo-top">
        <span>Работают <b>{working}</b></span>
        {paused > 0 && <span>На паузе <b>{paused}</b></span>}
        {stuckAll.length > 0 && <span className="bad">Зависло <b>{stuckAll.length}</b></span>}
        <span>Сделано сегодня <b>{doneToday}</b></span>
        {!live && <span className="rp">Повтор · {hm(T)}</span>}
      </div>
      <div className="hqo-main">
        <div className="hqo-stage" ref={stage}>
          <div className={`hqo-scroll${zoom > 1 ? ' big' : ''}`} ref={scroller} onClick={(e) => { if (e.target === e.currentTarget) setPick(null); }}>
          <div className="hqo-room" style={{ width: VW * k, height: VH * k }}>
            <div className="hqo-in" style={{ width: VW, height: VH, transform: `scale(${k})` }}>
              <svg ref={svg} viewBox={`0 0 ${VW} ${VH}`} width={VW} height={VH} aria-hidden="false" role="img" aria-label="Офис помощников">
                <defs>
                  <linearGradient id={`hqo-sky-${theme}`} x1="0" y1="0" x2="0" y2="1">{night ? <><stop offset="0" stopColor="#0f1838" /><stop offset="1" stopColor="#2b2f5e" /></> : <><stop offset="0" stopColor="#9fcbe6" /><stop offset="1" stopColor="#f6dcb0" /></>}</linearGradient>
                  <radialGradient id={`hqo-glow-${theme}`}><stop offset="0" stopColor="#ffd27a" stopOpacity={night ? 0.75 : 0.35} /><stop offset="1" stopColor="#ffd27a" stopOpacity="0" /></radialGradient>
                  <pattern id={`hqo-tile-${theme}`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M6 0 L12 6 L6 12 L0 6Z" fill="none" stroke={night ? '#8c7440' : '#d9b25f'} strokeWidth=".6" opacity=".5" /></pattern>
                </defs>
                <polygon points={pts(P(0, 0), P(0, GD), P(0, GD, WALLH), P(0, 0, WALLH))} fill={night ? '#2f3547' : '#f2e4c8'} />
                <polygon points={pts(P(0, 0), P(GW, 0), P(GW, 0, WALLH), P(0, 0, WALLH))} fill={night ? '#262b3b' : '#e4d1ac'} />
                <polygon points={pts(P(0, 0), P(0, GD), P(0, GD, 0.9), P(0, 0, 0.9))} fill={`url(#hqo-tile-${theme})`} />
                <polygon points={pts(P(0, 0), P(GW, 0), P(GW, 0, 0.9), P(0, 0, 0.9))} fill={`url(#hqo-tile-${theme})`} />
                <polyline points={pts(P(0, GD, 0.9), P(0, 0, 0.9), P(GW, 0, 0.9))} fill="none" stroke={trim} strokeWidth="2" />
                <polyline points={pts(P(0, GD, WALLH), P(0, 0, WALLH), P(GW, 0, WALLH))} fill="none" stroke={trim} strokeWidth="3" />
                {[1.6, 5.2, 8.8].map((u) => <polygon key={`wr${u}`} points={pts(...archPts(u, u + 1.9, 1.3, 2.6, (a, b) => P(a, 0, b)))} fill={`url(#hqo-sky-${theme})`} stroke={trim} strokeWidth="3" />)}
                {[1.6, 5.6].map((u) => <polygon key={`wl${u}`} points={pts(...archPts(u, u + 1.9, 1.3, 2.6, (a, b) => P(0, a, b)))} fill={`url(#hqo-sky-${theme})`} stroke={trim} strokeWidth="3" />)}
                {night && (() => { const [cx, cy] = P(0, 2.55, 3.2); return <path d={`M${cx - 4} ${cy - 7} a8 8 0 1 0 8 12 a6.5 6.5 0 1 1 -8 -12Z`} fill="#f1d896" />; })()}
                {night && [1.6, 5.2, 8.8].map((u) => { const [cx, cy] = P(u + 0.95, 0, 3.0); return <g key={`st${u}`}><circle cx={cx + 6} cy={cy - 4} r="1.2" fill="#fff" /><circle cx={cx - 7} cy={cy + 8} r="1" fill="#fff" /></g>; })}
                {Array.from({ length: GW * GD }, (_, n) => { const i = n % GW, j = Math.floor(n / GW); return <polygon key={`f${n}`} points={pts(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1))} fill={(i + j) % 2 ? (night ? '#3a3f52' : '#efe3cb') : (night ? '#33384a' : '#e7d8bb')} />; })}
                <polygon points={pts(Q(1.0, 1.2), Q(GW - 0.6, 1.2), Q(GW - 0.6, GLASS - 0.5), Q(1.0, GLASS - 0.5))} fill={night ? '#5a221c' : '#7a2e24'} />
                <polygon points={pts(Q(1.4, 1.6), Q(GW - 1.0, 1.6), Q(GW - 1.0, GLASS - 0.9), Q(1.4, GLASS - 0.9))} fill="none" stroke="#d9b25f" strokeWidth="2" strokeDasharray="6 3" opacity=".8" />
                {/* the sisters' part: its own carpet behind the glass */}
                <polygon points={pts(Q(1.8, GLASS + 0.7), Q(11.4, GLASS + 0.7), Q(11.4, GD - 0.8), Q(1.8, GD - 0.8))} fill={night ? '#1f3d4a' : '#2f5f6e'} />
                <polygon points={pts(Q(2.2, GLASS + 1.1), Q(11.0, GLASS + 1.1), Q(11.0, GD - 1.2), Q(2.2, GD - 1.2))} fill="none" stroke="#d9b25f" strokeWidth="2" strokeDasharray="6 3" opacity=".8" />
                {items.map((x) => x.el)}
                {walkEls}
                {([[4.4, 0.25], [8.0, 0.25], [11.6, 0.25], [0.25, 4.3], [0.25, 11.3]] as Pt[]).map(([a, b]) => M(a, b)).map(([gx, gy]) => {
                  const [x, y] = P(gx, gy, 2.7);
                  const top = P(gx, gy, 3.6)[1];
                  return (
                    <g key={`ln${gx}${gy}`}>
                      <line x1={x} y1={Math.max(top, 0)} x2={x} y2={y - 10} stroke={trim} strokeWidth="1.2" />
                      <circle cx={x} cy={y} r={night ? 34 : 18} fill={`url(#hqo-glow-${theme})`} />
                      <path d={`M${x - 6} ${y - 8} L${x + 6} ${y - 8} L${x + 8} ${y + 2} L${x + 4} ${y + 9} L${x - 4} ${y + 9} L${x - 8} ${y + 2}Z`} fill={night ? '#f6c75a' : '#e8b54a'} stroke="#8c6a2a" strokeWidth="1" />
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="hqo-ov">
              {bubs.map((x) => (
                <button key={`b${x.id}`} type="button" className={`hqo-bub ${x.tone}`} style={{ left: x.x, top: x.y, maxWidth: x.w }} title={`${SHORT[x.id]}: ${x.full}`} onClick={() => setPick(x.id)}>
                  <TeamFace id={x.id} size={16} />
                  <b>{SHORT[x.id]}</b>
                  {x.tone === 'bad' ? <i className="hqo-fold" /> : x.tone === 'zz' ? <i className="hqo-zz">z<sup>z</sup></i> : x.tone === 'ok' ? <i className="hqo-dt g" /> : x.tone === 'wait' || x.tone === 'away' ? <i className="hqo-dt a" /> : null}
                  <span>{x.line}</span>
                </button>
              ))}
              {(() => { const [x, y] = P(ogx + (mirror ? 2 : 1) * 0.5, ogy + (mirror ? 1 : 2)); return (
                <button type="button" className="hqo-own" style={{ left: (x - 8) * k, top: (y + 6) * k }} onClick={openInbox}>
                  <span>★ Стол Ильгиза</span><em>{decide ? `${decide} на утверждение` : 'всё решено'}</em>
                </button>
              ); })()}
            </div>
          </div>
          </div>
          {sel && (
            <div className="hqo-card" role="dialog" aria-label={SHORT[sel.id]}>
              <button type="button" className="hqo-x" onClick={() => setPick(null)} aria-label="Закрыть">×</button>
              <div className="h"><TeamFace id={sel.id} size={52} status={!sel.hired || sel.off ? 'sleep' : sel.pause ? 'wait' : 'ok'} /><div><b>{agentOf(sel.id as AgentId)?.name ?? SHORT[sel.id]}</b><small>{agentOf(sel.id as AgentId)?.role}</small></div></div>
              <div className={`now ${sel.tone}`}>{sel.full}</div>
              <div className="row"><span>Задачи</span><b>{sel.wait} ждёт · {sel.work} в работе{sel.stuck ? ` · ${sel.stuck} зависло` : ''}</b></div>
              <div className="row"><span>Сделано сегодня</span><b>{sel.done + sel.self}</b></div>
              {STOPS[sel.id as AgentId] && <div className="row col"><span>Делает сам</span><b>{STOPS[sel.id as AgentId]![0]}</b></div>}
              {selSelf.length > 0 && <div className="self">{selSelf.map((s, i) => <p key={i}><em>{s.at ? tkWhen(s.at).replace(/^сегодня /, '') : ''}</em>{s.t}</p>)}</div>}
              <div className="btns">
                <button type="button" className="p" onClick={() => openRoom(sel.id as AgentId)}>Открыть комнату</button>
                <button type="button" onClick={() => openRoom(sel.id as AgentId, 'tasks')}>Задачи</button>
                <PauseKey id={sel.id as AgentId} d={d.pz} onPause={() => onPause(sel.id as AgentId)} onDone={reload} />
              </div>
            </div>
          )}
          <div className="hqo-tl">
            <button type="button" onClick={() => { if (playing) setPlaying(false); else { setReplay((r) => (r == null || r >= Date.now() - 60000 ? start : r)); setPlaying(true); } }}>{playing ? '❚❚' : '▶'} {playing ? 'пауза' : 'прокрутить день'}</button>
            <span>{hm(start)}</span>
            <input type="range" min={start} max={now} step={60000} value={T} aria-label="Время дня" onChange={(e) => { const v = Number(e.target.value); setPlaying(false); setReplay(v >= now - 60000 ? null : v); }} />
            <span>{live ? `сейчас ${hm(now)}` : hm(T)}</span>
            {!live && <button type="button" onClick={() => { setPlaying(false); setReplay(null); }}>Сейчас</button>}
          </div>
          <div className="hqo-ctrl">
            <button type="button" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))} aria-label="Крупнее">＋</button>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.1).toFixed(2)))} aria-label="Мельче">−</button>
            <button type="button" onClick={() => setMirror((v) => !v)}>⟲ повернуть</button>
            <button type="button" onClick={() => setNight((v) => !v)}>{night ? '☀ день' : '☾ ночь'}</button>
            <button type="button" onClick={() => setStill((v) => !v)}>{still ? '▶ анимация' : '❚❚ без анимации'}</button>
          </div>
        </div>
        <aside className="hqo-side">
          <div className="sec">{live ? 'Что происходит' : `Что было до ${hm(T)}`}{live && <em>● вживую</em>}</div>
          {stuckAll.length > 0 && (
            <button type="button" className="ev bad" onClick={() => openRoom(stuckAll[0].to as AgentId, 'tasks')}>
              <TeamFace id={(IDS as string[]).includes(stuckAll[0].to) ? stuckAll[0].to : 'khadija'} size={30} />
              <span>Красная папка: {RS_TO[stuckAll[0].to] ?? stuckAll[0].to}{stuckAll.length > 1 ? ` и ещё ${stuckAll.length - 1}` : ''}<small>{cut(stuckAll[0].t, 70)} · нажми, чтобы открыть</small></span>
            </button>
          )}
          {evs.length === 0 && <p className="tiny">Сегодня пока тихо: события появятся здесь.</p>}
          {evs.map((e, i) => (
            <button key={i} type="button" className={`ev${e.bad ? ' bad' : ''}`} onClick={() => (IDS as string[]).includes(e.who) && setPick(e.who as Id)}>
              <TeamFace id={(IDS as string[]).includes(e.who) ? e.who : 'khadija'} size={30} />
              <span>{e.t}<small>{e.sub ? `${cut(e.sub, 80)} · ` : ''}{hm(e.at)}</small></span>
            </button>
          ))}
          <div className="sec">На твоём столе</div>
          <button type="button" className="ev" onClick={openInbox}><TeamFace id="khadija" size={30} /><span>{decide ? `${decide} ждут твоего решения` : 'Всё решено'}<small>Открыть «Решить»</small></span></button>
        </aside>
      </div>
    </div>
  );
}
