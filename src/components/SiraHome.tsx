import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { authMe } from '../auth';
import { cloudMe } from '../cloud';
import { plural } from '../dates';
import { ayahUrl, reciterById } from '../quranAudio';
import { addDone, answered, deedNow, doneEps, dueQs, EPISODES, openEpisode, openExtra, openRuns, optName, setDeed, siraProg, still, type Deed, type Episode, type Extra, type Question, type SiraMe, type SiraProg, type Walker } from '../sira';
import { warmEpisode } from '../siraFiles';
import type { Pad, Pin, SiraMap } from '../siraMap3d';
import { MECCAN, MEDINAN, PARTS, PLACES, TOTAL, WHOLE, WHOLE_WIDE, type PlaceId, type Sura, type View } from '../siraPlan';
import { Guests } from './SiraGuests';
import { Ava } from './Nick';
import { SvcShare, type ShareSpec } from './SvcShare';
import { ogPic } from '../svcShop';
import { createPortal } from 'react-dom';

// «Сира» as its own app (27.12.2026), by the mockup /mnt/project-files/sira/mockup.png: Карта · Путь · Откровения · Вместе.
// An episode is followed by a stop (the ayah, how surely it is known), questions on the map and one deed for today.
// No person is ever drawn; the map shows the land and the light of the way.

type Tab = 'map' | 'path' | 'rev' | 'us';
type Over = { k: 'play' | 'after' | 'read' | 'ep'; ep: Episode } | { k: 'quiz' } | null;
const Svg = ({ d, fill }: { d: string; fill?: boolean }) => <svg viewBox="0 0 24 24" aria-hidden="true" className={fill ? 'f' : ''}><path d={d} /></svg>;
const PLAY = 'M8 5l11 7-11 7z', PAUSE = 'M7 5h3.5v14H7zM13.5 5H17v14h-3.500z', X = 'M6 6l12 12M18 6L6 18', CHECK = 'M5 12.500l4.500 4.500L19 7.500', NEXT = 'M9 6l6 6-6 6';
const TABS: { k: Tab; t: string; d: string }[] = [
  { k: 'map', t: 'Карта', d: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  { k: 'path', t: 'Путь', d: 'M6 20a2 2 0 100-4 2 2 0 000 4zM18 8a2 2 0 100-4 2 2 0 000 4zM8 18h7a3 3 0 000-6H9a3 3 0 010-6h7' },
  { k: 'rev', t: 'Откровения', d: 'M12 6c-2-1.600-5-2-8-2v14c3 0 6 .4 8 2 2-1.600 5-2 8-2V4c-3 0-6 .4-8 2zM12 6v14' },
  { k: 'us', t: 'Вместе', d: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 2.700-5 6-5s6 2 6 5M16 6a3 3 0 010 5M17 14c2.500.5 4 2.400 4 5' },
];
const epOf = (n: number) => EPISODES.find((e) => e.n === n);
/** The first episode of the plan that is not ready yet. */
const SOON = PARTS.flatMap((p) => p.eps).find(([n]) => !epOf(n));
const NONE: Pad = [0, 0, 0];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The keys of the episodes may still be on the way (wait); check() asks the server again. */
const Door = createContext<{ wait: boolean; check: () => void }>({ wait: false, check: () => { /* */ } });
/** What is watched after this episode: the next one, or the next that is ready. */
const follow = (n: number) => EPISODES.find((e) => e.n > n);

export function SiraHome({ me, onCheck, onLeave, onEnter }: { me: SiraMe; onCheck: () => void; onLeave: () => void; onEnter: () => void }) {
  const [tab, setTab] = useState<Tab>('map');
  const [over, setOver] = useState<Over>(null);
  const [done, setDone] = useState(doneEps);
  const [deed, setDeedS] = useState(deedNow);
  const [due, setDue] = useState(dueQs);
  const [prog, setProg] = useState<SiraProg | null>(null);
  const keys = me.keys, wait = Boolean(me.wait);
  const door = useMemo(() => ({ wait, check: onCheck }), [wait, onCheck]);
  // The episode the person is most likely to open next is downloaded before the tap.
  const soon = !over ? nextEp(done)?.n : over.k === 'ep' ? over.ep.n : over.k === 'after' ? follow(over.ep.n)?.n : undefined, warm = soon !== undefined && soon in keys ? soon : undefined;
  useEffect(() => { if (warm !== undefined) warmEpisode(warm).catch(() => { /* the tap asks again */ }); }, [warm]);

  const sync = useCallback((l: number[]) => { siraProg(l).then((p) => { if (p.ok) { setProg(p); if (p.done?.length) setDone(addDone(p.done)); } }).catch(() => { /* the server does not know it yet, or no net */ }); }, []);
  useEffect(() => { sync(doneEps()); }, [sync]);
  const finish = (n: number) => { const l = addDone([n]); setDone(l); sync(l); };

  // «Назад» on the phone closes what is open, not the whole app.
  const open = (o: Over) => { if (o && !history.state?.sira) history.pushState({ sira: 1 }, ''); setOver(o); };
  const close = useCallback(() => { if (history.state?.sira) history.back(); else setOver(null); }, []);
  useEffect(() => {
    const pop = () => setOver(null); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('popstate', pop); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('keydown', key); };
  }, [close]);
  useEffect(() => { if (!over) setDue(dueQs()); }, [over]);
  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0); };

  return (
    <Door.Provider value={door}><div className={`sra${tab === 'map' ? ' dark' : ''}`}>
      <div {...(over ? { inert: '' } : {})} hidden={over !== null && over.k !== 'ep'}>
        {tab === 'map' && over?.k !== 'play' && <MapTab done={done} due={due.length} deed={deed} onPlay={(ep) => open({ k: 'play', ep })} onQuiz={() => open({ k: 'quiz' })} onDeed={(d) => setDeedS(setDeed(d.ep, d.t, true))} />}
        {tab === 'path' && <PathTab done={done} onEp={(ep) => open({ k: 'ep', ep })} />}
        {tab === 'rev' && <RevTab />}
        {tab === 'us' && <UsTab me={me} done={done} prog={prog} onLeave={onLeave} onEnter={onEnter} />}
        <nav className="sra-nav" aria-label="Разделы">
          {TABS.map((t) => <button key={t.k} type="button" aria-current={tab === t.k ? 'page' : undefined} onClick={() => go(t.k)}><Svg d={t.d} />{t.t}</button>)}
        </nav>
      </div>
      {over?.k === 'play' && <Player ep={over.ep} k={keys[over.ep.n]} onEnd={() => { finish(over.ep.n); setOver({ k: 'after', ep: over.ep }); }} onClose={close} />}
      {over?.k === 'after' && <After key={over.ep.n} ep={over.ep} k={keys[over.ep.n]} onDeed={(t) => setDeedS(setDeed(over.ep.n, t))} onNext={(ep) => setOver({ k: 'play', ep })} onClose={close} />}
      {over?.k === 'read' && <Read ep={over.ep} k={keys[over.ep.n]} onDone={() => { finish(over.ep.n); setOver({ k: 'after', ep: over.ep }); }} onClose={close} />}
      {over?.k === 'ep' && <EpSheet ep={over.ep} done={done.includes(over.ep.n)} go={(k) => setOver({ k, ep: over.ep })} onClose={close} />}
      {over?.k === 'quiz' && <Repeat due={due} keys={keys} onClose={close} />}
    </div></Door.Provider>
  );
}

// ---- the map ----

function MapBox({ view, pins, way, pad = NONE, grow, onPin, className }: { view: View; pins: Pin[]; way: number[]; pad?: Pad; grow?: boolean; onPin: (id: PlaceId) => void; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), map = useRef<SiraMap | null>(null);
  const tap = useRef(onPin); tap.current = onPin;
  const [st, setSt] = useState<'load' | 'ok' | 'err'>('load');
  const [again, setAgain] = useState(0);
  const now = useRef({ view, pins, way, pad }); now.current = { view, pins, way, pad };
  useEffect(() => {
    let off = false; setSt('load');
    import('../siraMap3d').then(async (m) => {
      if (off || !cv.current || !box.current) return;
      const n = now.current, far: View = { ...n.view, d: n.view.d * 1.35, p: Math.min(76, n.view.p + 12) };
      const x = await m.openMap(cv.current, box.current, (id) => tap.current(id), grow ? far : n.view, calm(), n.pad);
      if (off) { x.close(); return; }
      map.current = x; x.pins(now.current.pins);
      if (grow) { x.fly(now.current.view, 2200); x.way(m.wayTo(now.current.way), 2600); } else x.way(m.wayTo(now.current.way));
      setSt('ok');
    }).catch(() => { if (!off) setSt('err'); });
    return () => { off = true; map.current?.close(); map.current = null; };
  }, [again]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { map.current?.fly(view); }, [view]);
  useEffect(() => { map.current?.pins(pins); }, [pins]);
  useEffect(() => { map.current?.pad(pad); }, [pad]);
  useEffect(() => { if (map.current) void import('../siraMap3d').then((m) => map.current?.way(m.wayTo(way), 2000)); }, [way]);
  return (
    <div ref={box} className={`sra-map ${className ?? ''}`} data-st={st}>
      {/* a lost context cannot be used again: a new try takes a new canvas */}
      <canvas key={again} ref={cv} aria-label="Карта пути от Мекки до Медины" role="img" />
      {st === 'load' && <p className="sra-mapmsg" role="status">Открываю карту…</p>}
      {st === 'err' && <div className="sra-mapmsg"><p role="status">Карта не загрузилась.</p><button type="button" className="sra-b ghost" onClick={() => setAgain((n) => n + 1)}>Повторить</button></div>}
    </div>
  );
}

/** The part of the screen covered by the cards: the way is shown in the free part. */
function useCover() {
  const dock = useRef<HTMLDivElement>(null);
  const [c, setC] = useState<{ wide: boolean; pad: Pad }>(() => ({ wide: innerWidth >= 900, pad: innerWidth >= 900 ? [60, 0, 420] : [100, 235, 0] }));
  useEffect(() => {
    const f = () => { const wide = innerWidth >= 900, h = Math.round((dock.current?.offsetHeight ?? 0) + 22); if (dock.current?.offsetHeight) setC((o) => (o.wide === wide && (wide || o.pad[1] === h) ? o : { wide, pad: wide ? [60, 0, 420] : [100, h, 0] })); };
    const ro = new ResizeObserver(f); if (dock.current) ro.observe(dock.current); window.addEventListener('resize', f); f();
    return () => { ro.disconnect(); window.removeEventListener('resize', f); };
  }, []);
  return [dock, c] as const;
}

const nextEp = (done: number[]) => EPISODES.find((e) => !done.includes(e.n));

function MapTab({ done, due, deed, onPlay, onQuiz, onDeed }: { done: number[]; due: number; deed: Deed | null; onPlay: (e: Episode) => void; onQuiz: () => void; onDeed: (d: Deed) => void }) {
  const [at, setAt] = useState<PlaceId | null>(null);
  const [dock, { wide, pad }] = useCover();
  const tall = pad[1] > 270; // a reminder above the card: the way steps back to stay whole
  const next = nextEp(done), ready = EPISODES.filter((e) => done.includes(e.n)).length;
  const view = useMemo<View>(() => (at ? { to: PLACES[at].at, d: PLACES[at].near, az: 350, p: 40 } : wide ? WHOLE_WIDE : { ...WHOLE, d: WHOLE.d * (tall ? 1.24 : 1) }), [at, wide, tall]);
  const pins = useMemo<Pin[]>(() => (at
    ? [...new Set<PlaceId>(['mecca', 'hira', 'thawr', 'usfan', 'juhfa', 'abwa', 'badr', 'quba', 'medina', at])].map((id) => ({ id, big: id === at }))
    : [{ id: 'medina', big: true }, { id: 'juhfa' }, { id: 'usfan' }, { id: 'mecca', big: true }]), [at]);
  const p = at ? PLACES[at] : null, pe = p?.ep ? epOf(p.ep) : undefined;
  return (
    <main className="sra-home">
      <MapBox view={view} pins={pins} way={done} pad={pad} grow onPin={setAt} />
      <header className="sra-top">
        <a className="sra-x" href="/app/?go=services" aria-label="Закрыть «Сиру»"><Svg d={X} /></a>
        <div><h1>Сира</h1><p>Жизнь Пророка Мухаммада ﷺ</p></div>
      </header>
      <div className="sra-prog">
        <p><b>Пройдено {done.length} из {TOTAL}</b><span>Открыты серии {openRuns()}</span></p>
        <div aria-hidden="true">{PARTS.map((x) => { const n = x.eps.filter(([i]) => done.includes(i)).length; return <i key={x.t} style={{ flex: x.eps.length }}><u style={{ width: `${(n / x.eps.length) * 100}%` }} /></i>; })}</div>
      </div>
      <div ref={dock} className="sra-dock">
        {!at && due > 0 && <button type="button" className="sra-chip" onClick={onQuiz}><b>Вспомни путь</b><span>{due} {plural(due, 'вопрос', 'вопроса', 'вопросов')}</span><Svg d={NEXT} /></button>}
        {!at && deed && !deed.ok && <div className="sra-chip"><span className="sra-w"><small>Дело на сегодня</small>{deed.t}</span><button type="button" onClick={() => onDeed(deed)}>Сделано</button></div>}
        {at && p ? (
          <section className="sra-card">
            <button type="button" className="sra-cx" aria-label="Вся карта" onClick={() => setAt(null)}><Svg d={X} /></button>
            <h2>{p.name}</h2><p>{p.text}</p>
            {pe && <button type="button" className="sra-b" onClick={() => onPlay(pe)}><Svg fill d={PLAY} />Серия {pe.n}. {pe.title}</button>}
          </section>
        ) : next ? (
          <section className="sra-card">
            <small>Серия {next.n} · {next.min}</small><h2>{next.title}</h2><p>{next.about}</p>
            <button type="button" className="sra-b" onClick={() => onPlay(next)}><Svg fill d={PLAY} />{ready ? 'Продолжить путь' : 'Начать путь'}</button>
          </section>
        ) : (
          <section className="sra-card">
            <small>Ты прошёл все открытые серии</small><h2>Ты дошёл до Медины</h2><p>{SOON && `Серия ${SOON[0]} «${SOON[1]}» готовится. `}А пока нажми на любое место на карте.</p>
            <button type="button" className="sra-b" onClick={() => onPlay(EPISODES[0]!)}><Svg fill d={PLAY} />Пройти путь ещё раз</button>
          </section>
        )}
      </div>
    </main>
  );
}

// ---- the path ----

const Head = ({ t, sub }: { t: string; sub: string }) => (
  <header className="sra-head"><a className="sra-x" href="/app/?go=services" aria-label="Закрыть «Сиру»"><Svg d={X} /></a><div><h1>{t}</h1><p>{sub}</p></div></header>
);

function PathTab({ done, onEp }: { done: number[]; onEp: (e: Episode) => void }) {
  return (
    <main className="sra-pg">
      <Head t="Путь" sub="40 серий, 5 частей" />
      <div className="sra-parts">
        {PARTS.map((p) => {
          const live = p.eps.some(([n]) => epOf(n));
          return (
            <details key={p.t} className={`sra-part ${live ? 'now' : `era-${p.k}`}`} open={live}>
              <summary><b>{p.t}</b><small>Серии {p.eps[0]![0]}–{p.eps[p.eps.length - 1]![0]} · {p.y}</small></summary>
              <ul>
                {[...p.eps].sort((a, b) => Number(Boolean(epOf(b[0]))) - Number(Boolean(epOf(a[0]))) || a[0] - b[0]).map(([n, t]) => {
                  const e = epOf(n), ok = done.includes(n);
                  return e ? <li key={n}><button type="button" onClick={() => onEp(e)}><img src={still(n)} alt="" width={720} height={450} /><span><b>{n}. {t}</b><small>{e.when} · {e.min}</small></span>{ok ? <em><Svg d={CHECK} />пройдена</em> : <Svg d={NEXT} />}</button></li>
                    : <li key={n} className="soon"><i />{n}. {t}</li>;
                })}
              </ul>
              {!live && <p>Эта часть готовится.</p>}
            </details>
          );
        })}
      </div>
      <p className="sra-fine">Источники стоят после каждой серии. Порядок и даты будущих серий ещё уточняем. Голоса созданы ИИ (ElevenLabs). Нашёл неточность? Напиши нам: hello@living-muslim.app</p>
    </main>
  );
}

function EpSheet({ ep, done, go, onClose }: { ep: Episode; done: boolean; go: (k: 'play' | 'read' | 'after') => void; onClose: () => void }) {
  const x = useRef<HTMLButtonElement>(null);
  useEffect(() => { x.current?.focus(); }, []);
  return (
    <div className="sra-shade" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sra-sheet" role="dialog" aria-modal="true" aria-label={ep.title}>
        <img src={still(ep.n)} alt="" width={720} height={450} />
        <button ref={x} type="button" className="sra-x" aria-label="Закрыть" onClick={onClose}><Svg d={X} /></button>
        <div>
          <small>Серия {ep.n} · {ep.min}</small><h2>{ep.title}</h2><p>{ep.about}</p>
          <button type="button" className="sra-b" onClick={() => go('play')}><Svg fill d={PLAY} />Слушать на карте</button>
          <button type="button" className="sra-row" onClick={() => go('read')}><span><b>Читать</b><small>Тот же рассказ текстом</small></span><Svg d={NEXT} /></button>
          <button type="button" className="sra-row" disabled={!done} onClick={() => go('after')}><span><b>Аят, источники и вопросы</b><small>{done ? 'Пройти остановку ещё раз' : 'Откроется после серии'}</small></span>{done && <Svg d={NEXT} />}</button>
        </div>
      </section>
    </div>
  );
}

// ---- an episode ----

function Player({ ep, k, onEnd, onClose }: { ep: Episode; k?: string; onEnd: () => void; onClose: () => void }) {
  const { wait, check } = useContext(Door);
  const [url, setUrl] = useState('');
  const [part, setPart] = useState(0);
  const [err, setErr] = useState(false);
  const [again, setAgain] = useState(0);
  const x = useRef<HTMLButtonElement>(null);
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    let off = false; let free = () => {};
    setErr(!k && !wait); setUrl(''); setPart(0);
    if (!k) return undefined;
    openEpisode(ep.n, k, (x) => { if (!off) setPart(Math.floor(x * 100)); }).then((r) => { if (off) { r.close(); return; } free = r.close; setUrl(r.url); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; free(); };
  }, [ep.n, k, wait, again]);
  useEffect(() => {
    x.current?.focus();
    const msg = (e: MessageEvent) => { if (e.origin === location.origin && e.data === 'sira-end') end.current(); };
    window.addEventListener('message', msg);
    return () => window.removeEventListener('message', msg);
  }, []);
  return (
    <div className="sira-play" role="dialog" aria-modal="true" aria-label={ep.title}>
      {url ? <iframe src={url} title={ep.title} allow="autoplay" />
        : <div className="sira-wait"><img src={still(ep.n)} alt="" /><p role="status">{err ? 'Серия не загрузилась. Проверь интернет.' : <>Загружаю серию «{ep.title}»{part > 0 && part < 100 ? <span aria-hidden="true">, {part}%</span> : '…'}</>}</p>
          {err && <button type="button" className="sira-btn" onClick={() => (k ? setAgain((n) => n + 1) : check())}>Повторить</button>}</div>}
      <button ref={x} type="button" className="sira-x" aria-label="Закрыть серию" onClick={onClose}><Svg d={X} /></button>
    </div>
  );
}

function useExtra(n: number, k?: string) {
  const { wait, check } = useContext(Door);
  const [x, setX] = useState<Extra | 'load' | 'err'>('load');
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true; setX('load');
    if (!k) { if (!wait) setX('err'); return undefined; }
    openExtra(n, k).then((r) => { if (on) setX(r); }).catch(() => { if (on) setX('err'); });
    return () => { on = false; };
  }, [n, k, wait, again]);
  return [x, () => (k ? setAgain((a) => a + 1) : check())] as const;
}
const Wait = ({ err, retry }: { err: boolean; retry: () => void }) => (
  <div className="sra-wait"><p role="status">{err ? 'Не загрузилось. Проверь интернет.' : 'Загружаю…'}</p>{err && <button type="button" className="sra-b" onClick={retry}>Повторить</button>}</div>
);
/** A full screen over the tabs, with ✕, a title and the focus on it. */
function Full({ t, sub, dark, onClose, children }: { t: string; sub: string; dark?: boolean; onClose: () => void; children: ReactNode }) {
  const x = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { x.current?.focus(); }, []);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [t]);
  return (
    <div ref={box} className={`sra-full${dark ? ' dark' : ''}`} role="dialog" aria-modal="true" aria-label={t}>
      <header className="sra-head"><button ref={x} type="button" className="sra-x" aria-label="Закрыть" onClick={onClose}><Svg d={X} /></button><div><h1>{t}</h1><p>{sub}</p></div></header>
      {children}
    </div>
  );
}

function Read({ ep, k, onDone, onClose }: { ep: Episode; k?: string; onDone: () => void; onClose: () => void }) {
  const [x, retry] = useExtra(ep.n, k);
  return (
    <Full t={ep.title} sub={`Серия ${ep.n} · текст`} onClose={onClose}>
      {typeof x === 'string' ? <Wait err={x === 'err'} retry={retry} /> : (
        <article className="sra-read">{x.read.map((p, i) => <p key={i}>{p}</p>)}<button type="button" className="sra-b" onClick={onDone}>Дальше: аят и вопросы</button></article>
      )}
    </Full>
  );
}

/** One voice at a time; the ayat of a passage follow each other. */
function useAyat() {
  const [on, setOn] = useState('');
  const [err, setErr] = useState('');
  const au = useRef<HTMLAudioElement | null>(null);
  const stop = useCallback(() => { if (au.current) { au.current.onended = null; au.current.onerror = null; au.current.pause(); au.current = null; } setOn(''); }, []);
  useEffect(() => stop, [stop]);
  const play = (s: number, a: number, b = a) => {
    const id = `${s}:${a}`; const was = on === id; stop(); setErr(''); if (was) return;
    const el = new Audio(); au.current = el; let i = a; setOn(id);
    const bad = () => { if (au.current === el) { stop(); setErr(id); } };
    const run = () => { el.src = ayahUrl(reciterById('alafasy')!, s, i); el.play().catch(bad); };
    el.onended = () => { if (++i > b) stop(); else run(); }; el.onerror = bad; run();
  };
  return { on, err, play, stop };
}

function After({ ep, k, onDeed, onNext, onClose }: { ep: Episode; k?: string; onDeed: (t: string) => void; onNext: (e: Episode) => void; onClose: () => void }) {
  const [x, retry] = useExtra(ep.n, k);
  const [step, setStep] = useState<'stop' | 'quiz' | 'take'>('stop');
  const [took, setTook] = useState(false);
  const [n, setN] = useState(0);
  const { on, err, play, stop } = useAyat();
  const next = epOf(ep.n + 1), later = next ? undefined : EPISODES.find((e) => e.n > ep.n), soon = PARTS.flatMap((p) => p.eps).find(([i]) => i === ep.n + 1);
  if (typeof x === 'string') return <Full t={ep.title} sub={`Серия ${ep.n}`} dark onClose={onClose}><Wait err={x === 'err'} retry={retry} /></Full>;
  const id = `${x.ayah.s}:${x.ayah.a}`;
  if (step === 'stop') return (
    <Full t={ep.title} sub={`Серия ${ep.n} · остановка`} dark onClose={onClose}>
      <div className="sra-stop">
        <img src={still(ep.n)} alt="" width={720} height={450} />
        <section>
          <h2 className="sra-k">Аллах говорит об этом в Коране</h2>
          <p className="sra-ar" lang="ar" dir="rtl">{x.ayah.ar}</p>
          <p className="sra-ru">«{x.ayah.ru}»</p>
          <p className="sra-ref">Сура {x.ayah.s} «{x.ayah.name}», из аята {x.ayah.a}. Перевод по смыслу</p>
          <button type="button" className="sra-voice" onClick={() => play(x.ayah.s, x.ayah.a)}><i><Svg fill d={on === id ? PAUSE : PLAY} /></i>{on === id ? 'Остановить' : 'Слушать весь аят, Мишари Рашид'}</button>
          {err === id && <p className="sra-ref" role="status">Аят не загрузился. Проверь интернет.</p>}
          <p className="sra-nt">{x.ayah.note}</p>
          <div className="sra-note">
            <h2>Как точно это известно</h2>
            {x.sure.map(([t, s, u]) => <p key={t}><em>Надёжно.</em> {t}: <a href={u} target="_blank" rel="noopener noreferrer">{s}</a></p>)}
            {x.said.map(([t, s]) => <p key={t}><em className="sra-w">Учёные разошлись.</em> {t}. {s}</p>)}
          </div>
          <button type="button" className="sra-b" onClick={() => { stop(); setStep('quiz'); }}>Дальше</button>
        </section>
      </div>
    </Full>
  );
  if (step === 'quiz') return <Quiz title="Вспомни путь" list={x.qs.map((q) => ({ q, ep: ep.n }))} onDone={() => setStep('take')} onClose={onClose} />;
  return (
    <Full t={`Серия ${ep.n} пройдена`} sub="Унеси с собой" onClose={onClose}>
      <div className="sra-take">
        <img src={still(ep.n)} alt="" width={720} height={450} />
        <section>
          <h2 className="sra-k">Чему это учит</h2><p className="sra-big">{x.lesson}</p>
          <div className="sra-act"><small>Дело на сегодня</small><b>{x.deed}</b>
            <button type="button" className="sra-b" disabled={took} onClick={() => { setTook(true); onDeed(x.deed); }}>{took ? 'Записал, напомню на карте' : 'Сделаю сегодня'}</button></div>
          <button type="button" className="sra-row" onClick={() => setN((v) => Math.min(10, v + 1))}><span><b>Салават</b><small>{n < 10 ? 'Скажи 10 раз, нажимай на каждый' : 'Да примет Аллах'}</small></span><strong aria-live="polite">{n}/10</strong></button>
          {next ? <button type="button" className="sra-b g" onClick={() => onNext(next)}><Svg fill d={PLAY} />Серия {next.n}. {next.title}</button>
            : <><p className="sra-soon"><small>Дальше, серия {ep.n + 1}</small><b>{soon?.[1]}</b>Эта серия готовится.</p>
              {later && <button type="button" className="sra-b g" onClick={() => onNext(later)}><Svg fill d={PLAY} />Пока: серия {later.n}. {later.title}</button>}
              <button type="button" className={later ? 'sra-b ghost' : 'sra-b g'} onClick={onClose}>К карте пути</button></>}
          <Share ep={ep} />
          <More />
        </section>
      </div>
    </Full>
  );
}

// ---- questions ----

function Quiz({ title, list, onDone, onClose }: { title: string; list: { q: Question; ep: number }[]; onDone: () => void; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [ans, setAns] = useState('');
  const [days, setDays] = useState(0);
  const { q, ep } = list[i]!;
  const pick = (o: string) => { if (ans) return; setAns(o); setDays(answered(ep, q.id, o === q.right)); };
  const opts = useMemo(() => { const l = [...q.opts]; const s = Math.floor(Math.random() * l.length); return [...l.slice(s), ...l.slice(0, s)]; }, [q]);
  const pins = useMemo<Pin[]>(() => [
    ...(q.map && q.id === '18a' ? [{ id: 'mecca' as PlaceId, big: true }] : []),
    ...q.opts.map((id) => ({ id: id as PlaceId, big: !ans, mark: ans ? (id === q.right ? 'right' as const : id === ans ? 'wrong' as const : 'dim' as const) : undefined })),
  ], [q, ans]);
  const way = useMemo<number[]>(() => [], []);
  const ok = ans === q.right;
  return (
    <Full t={title} sub={`Вопрос ${i + 1} из ${list.length}`} onClose={onClose}>
      <div className="sra-quiz">
        <h2>{q.t}</h2>
        {q.map ? <><MapBox key={q.id} className="sra-qmap" view={q.map} pins={pins} way={way} onPin={(id) => { if (q.opts.includes(id)) pick(id); }} />{!ans && <p className="sra-fine">Нажми на место на карте.</p>}</>
          : <div className="sra-opts">{opts.map((o) => <button key={o} type="button" disabled={ans !== ''} className={ans ? (o === q.right ? 'sra-r' : o === ans ? 'sra-w' : 'sra-d') : ''} onClick={() => pick(o)}>{optName(o)}</button>)}</div>}
        <div role="status">{ans && <div className={`sra-ok${ok ? '' : ' sra-no'}`}><b>{ok ? 'Верно' : `Нет, верный ответ: ${optName(q.right)}`}</b><p>{q.why}</p></div>}</div>
        {ans && <><button type="button" className="sra-b g" onClick={() => { if (i + 1 < list.length) { setI(i + 1); setAns(''); } else onDone(); }}>Дальше</button>
          <p className="sra-fine sra-c">Этот вопрос вернётся {days === 1 ? 'завтра' : `через ${days} ${plural(days, 'день', 'дня', 'дней')}`}, чтобы запомнилось надолго</p></>}
      </div>
    </Full>
  );
}

function Repeat({ due, keys, onClose }: { due: { id: string; ep: number }[]; keys: Record<string, string>; onClose: () => void }) {
  const { wait, check } = useContext(Door);
  const [list, setList] = useState<{ q: Question; ep: number }[] | 'load' | 'err'>('load');
  const [again, setAgain] = useState(0);
  const [end, setEnd] = useState(false);
  useEffect(() => {
    let on = true; setList('load');
    if (wait) return undefined;
    Promise.all(due.slice(0, 6).map(async (d) => { const q = (await openExtra(d.ep, keys[d.ep]!)).qs.find((x) => x.id === d.id); return q ? { q, ep: d.ep } : null; }))
      .then((l) => { if (on) setList(l.filter((x) => x !== null)); }).catch(() => { if (on) setList('err'); });
    return () => { on = false; };
  }, [again, wait]); // eslint-disable-line react-hooks/exhaustive-deps
  if (typeof list === 'string') return <Full t="Вспомни путь" sub="Вопросы вернулись" onClose={onClose}><Wait err={list === 'err'} retry={() => (Object.keys(keys).length ? setAgain((n) => n + 1) : check())} /></Full>;
  if (end || !list.length) return <Full t="Вспомни путь" sub="Готово" onClose={onClose}><div className="sra-wait"><p className="sra-big">На сегодня вопросов больше нет.</p><button type="button" className="sra-b g" onClick={onClose}>К карте пути</button></div></Full>;
  return <Quiz title="Вспомни путь" list={list} onDone={() => setEnd(true)} onClose={onClose} />;
}

// ---- revelation ----

function RevTab() {
  const { on, err, play } = useAyat();
  const row = (s: Sura, k: string) => (
    <li key={`${s.s}:${s.a}`} className={k}>
      <button type="button" aria-label={`${on === `${s.s}:${s.a}` ? 'Остановить' : 'Слушать'}: ${s.name}`} onClick={() => play(s.s, s.a, s.b)}><Svg fill d={on === `${s.s}:${s.a}` ? PAUSE : PLAY} /></button>
      <a href={`/quran/${s.s}/${s.a}`}><span><b>{s.name}</b><small>{err === `${s.s}:${s.a}` ? 'Не загрузилось. Проверь интернет.' : `Серия ${s.ep} · ${s.sub}`}</small></span><span className="sra-ara" lang="ar" dir="rtl">{s.ar}</span></a>
    </li>
  );
  return (
    <main className="sra-pg">
      <Head t="Откровения" sub="23 года, две эпохи" />
      <div className="sra-duo">
        <div className="era-mk"><small>Мекка · 610–622</small><b>86 сур</b><p>Вера, терпение, рассказы о пророках</p></div>
        <div className="era-md"><small>Медина · 622–632</small><b>28 сур</b><p>Община, закон, семья, мир</p></div>
      </div>
      <h2 className="sra-lab">Рядом с сериями</h2>
      <ul className="sra-su">{MECCAN.map((s) => row(s, 'era-mk'))}</ul>
      <p className="sra-hij"><span>Хиджра · 622 год</span></p>
      <ul className="sra-su">{MEDINAN.map((s) => row(s, 'era-md'))}</ul>
      <p className="sra-fine">Слева слушаешь отрывок, по названию открываешь его в Коране. О некоторых сурах учёные расходятся, мекканские они или мединские. Подбор к сериям пока черновой.</p>
    </main>
  );
}

// ---- together ----

/** «Поделиться» of «Сира»: the same sheet as at every service (30.12.2026), an episode by its name. */
const siraSpec = (ep?: Episode): ShareSpec => ({
  s: 'sira', sec: 'sira', noName: true, pic: ogPic('sira'), kick: 'Сира', foot: 'Бесплатно, без входа',
  body: <><b className="sv-pc-h">{ep ? `«${ep.title}», серия ${ep.n}` : 'Жизнь Пророка Мухаммада ﷺ на живой карте'}</b><small>{ep ? 'Жизнь Пророка Мухаммада ﷺ на живой карте' : 'Рассказ голосом, карта пути, аяты и источники.'}</small></>,
  text: ep ? `«${ep.title}», серия ${ep.n} из «Сиры»: жизнь Пророка Мухаммада ﷺ на живой карте` : '«Сира»: жизнь Пророка Мухаммада ﷺ на живой карте',
});
function Share({ ep }: { ep?: Episode }) {
  const [on, setOn] = useState(false);
  return <>
    <button type="button" className="sra-row" onClick={() => setOn(true)}><span><b>Поделиться «Сирой»</b><small>{cloudMe() ? 'Всему миру, своим кругам или в другие приложения' : 'Отправь ссылку тому, кому это близко'}</small></span><Svg d={NEXT} /></button>
    {on && createPortal(<SvcShare spec={siraSpec(ep)} onClose={() => setOn(false)} />, document.body)}
  </>;
}
/** For whoever came from outside and has no Living Muslim yet: one quiet line, after an episode and in «Вместе». */
const More = () => (cloudMe() ? null : <a className="sra-row" href="/app/"><span><b>Living Muslim</b><small>Намаз, Коран, азкары и привычки в одном приложении, бесплатно</small></span><Svg d={NEXT} /></a>);

function Install() {
  const [ev, setEv] = useState<any>(() => (window as any).lmSiraInstall ?? null);
  useEffect(() => { const f = () => setEv((window as any).lmSiraInstall ?? null); window.addEventListener('lm:sirainstall', f); return () => window.removeEventListener('lm:sirainstall', f); }, []);
  if (matchMedia('(display-mode: standalone)').matches && !document.referrer) return null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    <section className="sra-inst">
      <img src="/sira-icon-192.png" alt="" width={56} height={56} />
      <div><h2>«Сира» отдельной иконкой</h2>
        <p>{ev ? 'Поставь на экран телефона и открывай сразу карту.' : ios ? 'Открой living-muslim.app/sira в Safari, нажми «Поделиться», потом «На экран „Домой“».' : 'Открой living-muslim.app/sira в Chrome, нажми меню ⋮ и «Добавить на главный экран».'}</p>
        {ev && <button type="button" className="sra-b g" onClick={async () => { ev.prompt(); await ev.userChoice?.catch(() => null); (window as any).lmSiraInstall = null; setEv(null); }}>Поставить на телефон</button>}</div>
    </section>
  );
}

function UsTab({ me, done, prog, onLeave, onEnter }: { me: SiraMe; done: number[]; prog: SiraProg | null; onLeave: () => void; onEnter: () => void }) {
  const all = EPISODES.length, mine = EPISODES.filter((e) => done.includes(e.n)).length;
  const row = (w: Pick<Walker, 'name' | 'color' | 'avatar' | 'n'>, key: string) => (
    <li key={key}><Ava pick={w.avatar} color={w.color} name={w.name} size={40} /><span><b>{w.name || 'Без имени'}</b><i><u style={{ width: `${(Math.min(w.n, all) / all) * 100}%` }} /></i></span><strong>{Math.min(w.n, all)} из {all}</strong></li>
  );
  const others = [...(prog?.host ? [prog.host] : []), ...(prog?.people ?? [])];
  return (
    <main className="sra-pg us">
      <Head t="Вместе" sub="Кто идёт этим путём" />
      <section className="sra-box">
        <h2>Пройдено серий</h2>
        <ul className="sra-men">
          <li><span><b>Ты</b><i><u style={{ width: `${(mine / all) * 100}%` }} /></i></span><strong>{mine} из {all}</strong></li>
          {others.map((w) => row(w, w.uid))}
        </ul>
        {prog?.host && <p className="sra-fine">{prog.host.name || 'Тот, кто тебя пригласил,'} видит, сколько серий ты прошёл, а ты видишь его путь.</p>}
        {me.owner && prog?.people?.length === 0 && <p className="sra-fine">Пригласи человека ниже, и здесь появится, сколько серий он прошёл.</p>}
      </section>
      <section className="sra-box"><h2>Позови близких</h2><p className="sra-fine">«Сира» открыта всем: без входа и бесплатно.</p><Share /></section>
      <Install />
      <More />
      {me.owner && <Guests />}
      <p className="sra-fine">Дальше здесь появятся детская версия серий и рассказ на месте, когда ты в Мекке или Медине.</p>
      {authMe() && <button type="button" className="sra-out" onClick={onLeave}>Выйти ({authMe()?.email})</button>}
      {!authMe() && <button type="button" className="sra-out" onClick={onEnter}>Уже есть профиль Living Muslim? Войти</button>}
    </main>
  );
}
