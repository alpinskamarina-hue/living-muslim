import { MentorStrip } from './MentorStrip';
import { TgStart } from './Together';
import { isCloud } from '../cloud';
import { dayKey } from '../dates';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, Mark } from '../types';
import { askedTab } from '../askedTab';
import { _t, _tj, LANG } from '../i18n';
import { surahTr } from '../quranTr';
import { track } from '../usage';
import { DEF_RECITER, canDl, dlList, hasSurah, isDl, isWhole, reciterById, useQuranPlayer, type Reciter, type Repeat } from '../quranAudio';
import { hifzAyahs, hifzMap, hifzRefs } from '../goals';
import { DlButton, Downloads, PlayerBar, ReciterPicker, ReciterStrip, RepeatSheet, SleepSheet } from './QuranListen';
import { ShareBtn, SvcShare } from './SvcShare';
import { quranSpec } from './SvcSpecs';

// [arabic name, transliteration, russian name, meccan|medinan, [[arabic, russian], ...]]
type Surah = [string, string, string, string, [string, string][]];

export type QLang = 'ru' | 'en' | 'tr';
export const Q_LANGS: { id: QLang; label: string; src: string }[] = [
  { id: 'ru', label: _t("Русский"), src: _t("перевод смыслов Э. Кулиева") },
  { id: 'en', label: 'English', src: 'Saheeh International' },
  { id: 'tr', label: 'Türkçe', src: _t("перевод на турецкий") },
];

const cache: Partial<Record<QLang, Promise<Surah[]>>> = {};
export function loadQuran(lang: QLang) {
  if (!cache[lang]) {
    // From the site root, so the Quran's own pages (/quran/94/5) find it too; the one-file build keeps it beside.
    const p = fetch(`${import.meta.env.BASE_URL === '/' ? '/' : './'}quran-${lang}.json`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Surah[]>;
    });
    p.catch(() => { delete cache[lang]; });
    cache[lang] = p;
  }
  return cache[lang]!;
}

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  habitName?: string;
  /** Opens this surah right away (from a goal). */
  startSurah?: number;
  onExit: () => void;
  onFinish: (m: Mark) => void;
  /** On the Quran's own page (/quran): no exit, a share button instead of «Закончить». */
  page?: boolean;
  /** Opens on this ayah of startSurah and lights it up (a shared link /quran/94/5). */
  startAyah?: number;
  /** The surah (0 = the list) and the lit ayah changed: the page keeps its address in step. */
  onRoute?: (surah: number, ayah?: number) => void;
}

// ───── Grouping of the surah list ─────
/** Ayahs in each surah (1–114). */
const AYAHS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
/** Where each of the 30 juz starts: [surah, ayah]. */
const JUZ: [number, number][] = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
/** The juz (1–30) an ayah is in. */
export function juzOf(n: number, a = 1): number {
  let j = 1;
  JUZ.forEach(([s, x], i) => { if (n > s || (n === s && a >= x)) j = i + 1; });
  return j;
}
/** The surahs (and ayah ranges) of a juz. */
export function juzParts(j: number): { n: number; from: number; to: number }[] {
  const [s0, a0] = JUZ[j - 1];
  const [s1, a1] = JUZ[j] ?? [115, 1];
  const out: { n: number; from: number; to: number }[] = [];
  for (let n = s0; n <= Math.min(s1, 114); n++) {
    const from = n === s0 ? a0 : 1;
    const to = n === s1 ? a1 - 1 : AYAHS[n - 1];
    if (to >= from) out.push({ n, from, to });
  }
  return out;
}
/** Read most often, with when (Friday, before sleep). a = open at this ayah. */
const POPULAR: { n: number; a?: number; tag?: string; sub?: string; name?: string }[] = [
  { n: 1, sub: "Открывающая · в каждом намазе" },
  { n: 36 },
  { n: 18, tag: "пятница" },
  { n: 67, tag: "перед сном" },
  { n: 55 },
  { n: 56 },
  { n: 2, a: 255, name: "Аят аль-Курси", sub: "2:255 · сразу к аяту" },
  { n: 2, a: 285, name: "Конец «Аль-Бакары»", sub: "2:285–286 · перед сном" },
];

const DEF = { surah: 1, ayah: 1, translation: true, size: 26, lang: 'ru' as QLang, tr: true, reciter: DEF_RECITER, fav: [] as string[], rate: 1, mq: undefined as Reciter | undefined };
const RATES = [0.75, 1, 1.25, 1.5];

export function Quran({ state, update, habitName, startSurah, onExit, onFinish, page, startAyah, onRoute }: Props) {
  const q = { ...DEF, ...(state.quran ?? {}) };
  const setQ = (patch: Partial<typeof DEF>) => update((s) => ({ ...s, quran: { ...DEF, ...(s.quran ?? {}), ...patch } }));
  const [data, setData] = useState<Surah[] | null>(null);
  const [err, setErr] = useState(false);
  const okStart = startSurah && startSurah >= 1 && startSurah <= 114 ? startSurah : 0;
  const [view, setView] = useState<'list' | 'read' | 'reciters' | 'downloads'>(() => (okStart ? 'read' : askedTab<'reciters'>('quran') ?? 'list'));
  const [surah, setSurah] = useState(okStart || q.surah);
  // The ayah from a shared link: lit up until another is picked.
  const [lit, setLit] = useState(okStart && startAyah ? startAyah : 0);
  useEffect(() => { if (view === 'read') onRoute?.(surah, lit || undefined); else if (view === 'list') onRoute?.(0); }, [view, surah, lit]); // eslint-disable-line react-hooks/exhaustive-deps
  const [find, setFind] = useState('');
  // The list is grouped (04.12.2026, mockup approved): often read, by juz, short surahs. Search shows all 114.
  const [tab, setTab] = useState<'pop' | 'juz' | 'short'>('pop');
  const [juz, setJuz] = useState(() => juzOf(q.surah, q.ayah));
  // A surah opened at an ayah from the list (Ayat al-Kursi, the middle of a juz).
  const [jump, setJump] = useState<{ n: number; a: number } | null>(null);
  const [finish, setFinish] = useState(false);
  const seen = useRef(new Set<string>());
  const [seenCount, setSeenCount] = useState(0);

  // The translation follows the app's language (RU → Russian, everything else → English); no picker.
  const lang: QLang = LANG === 'ru' ? 'ru' : 'en';
  useEffect(() => { setErr(false); loadQuran(lang).then(setData, () => setErr(true)); }, [lang]);

  // ───── Listening ─────
  const rc = q.mq && q.mq.id === q.reciter ? q.mq : reciterById(q.reciter);
  const whole = isWhole(rc);
  const [dlTick, setDlTick] = useState(0);
  const dlN = useMemo(() => Object.keys(dlList()).length, [dlTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sheet, setSheet] = useState<'' | 'repeat' | 'sleep'>('');
  const [note, setNote] = useState('');
  const sName = (n: number) => (data ? data[n - 1][1] : String(n));
  const hifzGoals = (n: number) => (state.goals ?? []).filter((g) => g.source === 'hifz' && g.status === 'active' && hifzRefs(g.ref).includes(n));
  const countGoal = (n: number, rp: Repeat) => {
    if (!rp.goal || !hifzGoals(n).length) return;
    // Surah 2 in a hifz goal means its last two ayahs (285–286).
    const learned = n === 2 ? Math.max(0, Math.min(2, rp.to - 284)) : Math.min(hifzAyahs(n), rp.to);
    if (!learned) return;
    update((s) => ({
      ...s,
      goals: (s.goals ?? []).map((g) => {
        if (g.source !== 'hifz' || g.status !== 'active' || !hifzRefs(g.ref).includes(n)) return g;
        const m = { ...hifzMap(g) };
        m[n] = Math.max(m[n] ?? 0, learned);
        return { ...g, hifz: m, manual: Math.min(g.target, Object.values(m).reduce((a, x) => a + x, 0)) };
      }),
    }));
    setNote(_t("Засчитано в цель «Выучить суры»: {0}, аяты 1–{1}.", sName(n), rp.to));
    track('quran', 'hifz');
  };
  const pl = useQuranPlayer({ reciter: rc, rate: q.rate, names: sName, onPassage: countGoal });
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(''), 6000); return () => window.clearTimeout(t); }, [note]);
  const listen = (n: number, a = 0) => { if (!hasSurah(rc, n)) return; pl.play(n, a); track('quran', 'listen'); };
  const pickReciter = (x: Reciter) => setQ({ reciter: x.id, ...(isWhole(x) ? { mq: x } : {}) });
  const nextRate = () => setQ({ rate: RATES[(RATES.indexOf(q.rate) + 1) % RATES.length] ?? 1 });
  // While listening, the reader follows the surah being played.
  useEffect(() => { if (view === 'read' && pl.v.surah && pl.v.playing && pl.v.surah !== surah) setSurah(pl.v.surah); }, [pl.v.surah]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    if (!data) return [];
    const f = find.trim().toLowerCase();
    return data.map((s, i) => ({ s, n: i + 1 })).filter(({ s, n }) => !f || String(n) === f || s[1].toLowerCase().includes(f) || s[2].toLowerCase().includes(f) || s[0].includes(f));
  }, [data, find]);

  const open = (n: number, a = 0) => { setSurah(n); setLit(a); setJump(a ? { n, a } : null); setView('read'); track('quran', `list_${tab}`); };
  const pickTab = (t: typeof tab) => { setTab(t); track('quran', `tab_${t}`); };
  const row = (n: number, sub?: string, tag?: string, a = 0, name?: string) => {
    const s = data![n - 1];
    return (
      <div key={`${n}-${a}`} className="q-line">
        <button type="button" className="q-row" onClick={() => open(n, a)}>
          <span className="q-n">{n}</span>
          <span className="q-t"><b>{name ?? s[1]}{tag && <em className="q-tag">{tag}</em>}</b><small>{sub ?? _tj("{0} · {1} аятов · {2}", s[2], s[4].length, s[3] === 'meccan' ? _t("мекканская") : _t("мединская"))}{isDl(rc, n) && <span className="qa-off"> · ✓ {_t("офлайн")}</span>}</small></span>
          <span className="ar">{s[0]}</span>
        </button>
        {pl.v.surah === n
          ? <button type="button" className="qa-pl on" onClick={pl.toggle} aria-label={pl.v.playing ? _t("Пауза") : _t("Слушать")}>{pl.v.playing ? '❚❚' : '▶'}</button>
          : <button type="button" className="qa-pl" disabled={!hasSurah(rc, n)} onClick={() => listen(n, a)} aria-label={hasSurah(rc, n) ? _t("Слушать суру {0}", s[1]) : _t("У этого чтеца нет этой суры")}>▶</button>}
      </div>
    );
  };
  const tile = (n: number) => (
    <button key={n} type="button" className="q-tile" onClick={() => open(n)}>
      <span className="ar">{data![n - 1][0]}</span><b>{n}</b><small>{data![n - 1][1]} · {data![n - 1][4].length}</small>
    </button>
  );
  const back = useRef<'list' | 'read'>('list');
  const toReciters = () => { back.current = view === 'read' ? 'read' : 'list'; setView('reciters'); };

  return (
    <div className="sess light-sess">
      <div className="sess-top">
        {(!page || view !== 'list') && (
          <button type="button" className="icon-btn" onClick={view !== 'list' ? () => setView('list') : onExit} aria-label={view !== 'list' ? _t("К списку сур") : _t("Выйти")}>
            {view !== 'list' ? '‹' : '✕'}
          </button>
        )}
        <div>
          <b>{view === 'read' && data ? `${surah}. ${data[surah - 1][1]}` : view === 'reciters' ? _t("Выбрать чтеца") : view === 'downloads' ? _t("Без интернета") : _t("Коран")}</b>
          <small>{view === 'read' && data ? _t("{0} · {1} аятов", data[surah - 1][2], data[surah - 1][4].length) : view === 'reciters' ? _t("Больше {0} чтецов, слушать бесплатно", 250) : view === 'downloads' ? _t("Скачанные суры") : habitName ?? _t("Чтение и слушание")}</small>
        </div>
        {view === 'read' && !page && (
          <button type="button" className="done-btn" onClick={() => setFinish(true)}>{_t("Закончить")}</button>
        )}
        {view === 'read' && page && data && <ShareBtn cls="done-btn" label={_t("Поделиться")} spec={quranSpec(surah, data[surah - 1][1])} />}
      </div>

      {err && <p className="q-msg">{_t("Не удалось загрузить текст Корана. Проверь интернет и открой ещё раз.")}</p>}
      {!data && !err && <p className="q-msg">{_t("Загружаю текст…")}</p>}

      {data && view === 'list' && (
        <div className="q-list">
          <MentorStrip state={state} dir="quran" today={dayKey(new Date())} />
          <button type="button" className="q-continue" onClick={() => open(q.surah)}>
            <small>{_t("Продолжить")}</small>
            <b>{_tj("{0}. {1}, аят {2}", q.surah, data[q.surah - 1][1], q.ayah)}</b>
            <span className="ar">{data[q.surah - 1][0]}</span>
          </button>
          <ReciterStrip rc={rc} onOpen={toReciters} />
          {canDl() && (
            <button type="button" className="qa-dlrow" onClick={() => setView('downloads')}>
              <span>{_t("Слушать без интернета")}</span>
              <small>{dlN ? _t("скачано сур: {0} ›", dlN) : _t("скачать суры ›")}</small>
            </button>
          )}
          <input className="q-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder={_t("Найти суру: номер или название")} />
          {find.trim() ? list.map(({ n }) => row(n)) : (
            <>
              <div className="q-tabs" role="tablist">
                {([['pop', _t("Часто читают")], ['juz', _t("По джузам")], ['short', _t("Короткие")]] as const).map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => pickTab(k)}>{l}</button>
                ))}
              </div>
              {tab === 'pop' && (
                <>
                  {POPULAR.map((x) => row(x.n, x.sub ? _t(x.sub) : undefined, x.tag ? _t(x.tag) : undefined, x.a, x.name ? _t(x.name) : undefined))}
                  <button type="button" className="q-more" onClick={() => pickTab('juz')}>{_t("Все 114 сур — по джузам ›")}</button>
                </>
              )}
              {tab === 'juz' && JUZ.map((_, i) => {
                const j = i + 1;
                const parts = juzParts(j);
                const isOpen = juz === j;
                const mine = juzOf(q.surah, q.ayah) === j;
                return (
                  <div key={j} className={`q-juz${isOpen ? ' open' : ''}`}>
                    <button type="button" className="q-jh" aria-expanded={isOpen} onClick={() => setJuz(isOpen ? 0 : j)}>
                      <span className="q-jn">{j}</span>
                      <span className="q-t"><b>{_t("Джуз {0}", j)}{mine && <em className="q-tag">{_t("ты здесь")}</em>}</b><small>{parts.map((p) => `${data[p.n - 1][1]}${p.from === 1 && p.to === data[p.n - 1][4].length ? '' : ` ${p.from}–${p.to}`}`).join(' · ')}</small></span>
                      <span className="q-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                    </button>
                    {isOpen && (
                      <div className="q-jb">
                        {parts.map((p) => row(p.n, p.from === 1 && p.to === data[p.n - 1][4].length ? undefined : _t("аяты {0}–{1}", p.from, p.to), undefined, p.from > 1 ? p.from : 0))}
                      </div>
                    )}
                  </div>
                );
              })}
              {tab === 'short' && (
                <>
                  <small className="q-lbl">{_t("Для намаза")}</small>
                  <div className="q-tiles">{[112, 113, 114, 108, 103, 110].map(tile)}</div>
                  <small className="q-lbl">{_t("Все короткие · 78–114")}</small>
                  <div className="q-tiles">{Array.from({ length: 37 }, (_, i) => 78 + i).map(tile)}</div>
                </>
              )}
            </>
          )}
          {isCloud && !find.trim() && <TgStart k="quran" state={state} today={dayKey(new Date())} />}
          <p className="q-src">{_tj("Арабский текст и перевод ({0}): «Энциклопедия Корана» (quranenc.com), через проект quran-json.", Q_LANGS.find((l) => l.id === lang)?.src)} {_t("Аудио: EveryAyah.com и MP3Quran.net.")}</p>
        </div>
      )}

      {view === 'reciters' && (
        <ReciterPicker
          cur={rc.id}
          fav={q.fav}
          onPick={(x) => { pickReciter(x); track('quran', 'reciter'); setView(back.current); }}
          onFav={(id) => setQ({ fav: q.fav.includes(id) ? q.fav.filter((x) => x !== id) : [...q.fav, id] })}
        />
      )}

      {data && view === 'downloads' && (
        <Downloads
          rc={rc} names={sName} tick={dlTick} onChange={() => setDlTick((x) => x + 1)}
          onPlay={(it) => { pickReciter(it.rc); pl.play(it.s, 0, it.rc); track('quran', 'offline'); }}
        />
      )}

      {data && view === 'read' && (
        <Reader
          key={surah}
          n={surah}
          s={data[surah - 1]}
          startAyah={jump && jump.n === surah ? jump.a : lit && surah === okStart ? lit : surah === 2 && okStart === 2 && !page ? 285 : surah === q.surah ? q.ayah : 1}
          lit={lit}
          setLit={setLit}
          translation={q.translation}
          tr={q.tr}
          size={q.size}
          lang={lang}
          setQ={setQ}
          onSeen={(id) => { if (!seen.current.has(id)) { seen.current.add(id); track('quran', 'ayah'); setSeenCount(seen.current.size); } }}
          onNext={surah < 114 ? () => { setSurah(surah + 1); setLit(0); } : undefined}
          playing={pl.v.surah === surah ? (whole ? -2 : pl.v.ayah) : -1}
          canListen={hasSurah(rc, surah)}
          dl={<DlButton rc={rc} s={surah} onDone={() => setDlTick((x) => x + 1)} onManage={() => setView('downloads')} />}
          onListen={(a) => listen(surah, a)}
          onToggle={pl.toggle}
          onReciter={toReciters}
        />
      )}

      {pl.v.surah > 0 && view !== 'reciters' && (
        <PlayerBar
          v={pl.v} rc={rc} rate={q.rate} name={sName(pl.v.surah)} note={note}
          onOpen={view !== 'read' ? () => open(pl.v.surah) : undefined} seek={pl.seek}
          toggle={pl.toggle} next={pl.next} prev={pl.prev} close={pl.close}
          onRate={nextRate} onRepeat={() => setSheet('repeat')} onSleep={() => setSheet('sleep')}
        />
      )}
      {sheet === 'repeat' && pl.v.surah > 0 && (
        <RepeatSheet
          surah={pl.v.surah} name={sName(pl.v.surah)} ayah={pl.v.ayah} cur={pl.v.repeat}
          canGoal={hifzGoals(pl.v.surah).length > 0} rate={q.rate} onRate={(r) => setQ({ rate: r })}
          onStart={(rp) => { pl.setRepeat(rp); setSheet(''); track('quran', 'repeat'); if (view === 'list') open(pl.v.surah); }}
          onOff={() => { pl.setRepeat(null); setSheet(''); }}
          onClose={() => setSheet('')}
        />
      )}
      {sheet === 'sleep' && <SleepSheet cur={pl.v.sleep} onPick={pl.setSleep} onClose={() => setSheet('')} />}

      {finish && (
        <div className="finish-sheet">
          <b>{_tj("Прочитано аятов: {0}", seenCount)}</b>
          <p>{habitName ? _t("Отметить «{0}»?", habitName) : _t("Закладка сохранена.")}</p>
          <div className="row2 light">
            {habitName ? (
              <>
                <button type="button" onClick={() => { onFinish('min'); onExit(); }}>{_t("Минимум")}</button>
                <button type="button" className="pri-btn" onClick={() => { onFinish('done'); onExit(); }}>{_t("Сделано")}</button>
              </>
            ) : (
              <button type="button" className="pri-btn" onClick={onExit}>{_t("Закрыть")}</button>
            )}
          </div>
          <button type="button" className="link-btn" onClick={() => setFinish(false)}>{_t("Читать дальше")}</button>
        </div>
      )}
    </div>
  );
}

function Reader(props: {
  n: number; s: Surah; startAyah: number; lit: number; setLit: (a: number) => void; translation: boolean; tr: boolean; size: number; lang: QLang;
  setQ: (p: Partial<typeof DEF>) => void; onSeen: (id: string) => void; onNext?: () => void;
  /** The ayah being recited in this surah (0 = basmala), −1 when this surah is not playing. */
  playing: number; onListen: (ayah: number) => void; onToggle: () => void; onReciter: () => void; canListen: boolean; dl: React.ReactNode;
}) {
  const { n, s, startAyah, lit, setLit, translation, tr, size, lang, setQ, onSeen, onNext, playing, onListen, onToggle, onReciter, canListen, dl } = props;
  const [share, setShare] = useState(0);
  const [copied, setCopied] = useState(0);
  const copy = async (a: number) => {
    const [ar, t] = s[4][a - 1];
    try { await navigator.clipboard.writeText(`${ar}\n\n${t}\n(${_t("Коран")} ${n}:${a})`); setCopied(a); track('quran', 'ayah_copy'); setTimeout(() => setCopied(0), 2500); } catch { /* blocked */ }
  };
  useEffect(() => {
    if (playing < 1) return;
    box.current?.querySelector(`[data-a="${playing}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [playing]);
  const box = useRef<HTMLDivElement>(null);
  // Russian letters for Russian speakers, Latin for everyone else.
  const reading = useMemo(() => (tr ? surahTr(n, s[4], LANG === 'ru' ? 'ru' : 'lat') : null), [n, s, tr]);

  useEffect(() => { track('quran', 'surah'); if (tr) track('quran', 'tr'); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current?.querySelector(`[data-a="${startAyah}"]`);
    // A shared ayah: its start just under the reader's sticky top line (the page scrolls on /quran/…).
    if (el && startAyah > 1) { el.scrollIntoView({ block: 'start' }); if (lit && box.current && box.current.scrollHeight <= box.current.clientHeight + 4) window.scrollBy(0, -76); }
    else box.current?.scrollTo({ top: 0 });
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    let last = 0;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const a = Number((e.target as HTMLElement).dataset.a);
          onSeen(`${n}:${a}`);
          if (a > last) last = a;
        }
        // Bookmark follows the reader, at most once a second.
        if (last) setQ({ surah: n, ayah: last });
      },
      // On the Quran's own page the whole page scrolls, not the reader.
      { root: root.scrollHeight > root.clientHeight + 4 ? root : null, threshold: 0.6 },
    );
    root.querySelectorAll('[data-a]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="q-tools">
        <button type="button" className="qa-listen" disabled={!canListen} aria-pressed={playing !== -1} onClick={() => (playing !== -1 ? onToggle() : onListen(startAyah > 1 ? startAyah : 0))}>{_t("Слушать")}</button>
        <button type="button" onClick={onReciter} aria-label={_t("Выбрать чтеца")}>{_t("Чтец")}</button>
        {dl}
        <button type="button" aria-pressed={tr} onClick={() => setQ({ tr: !tr })}>{_t("Чтение")}</button>
        <button type="button" aria-pressed={translation} onClick={() => setQ({ translation: !translation })}>{_t("Перевод")}</button>
        <button type="button" onClick={() => setQ({ size: Math.max(20, size - 2) })} aria-label={_t("Мельче")}>A−</button>
        <button type="button" onClick={() => setQ({ size: Math.min(40, size + 2) })} aria-label={_t("Крупнее")}>A+</button>
      </div>
      <div className="q-read" ref={box}>
        {!lit && <p className="q-hint">{_t("Нажми на аят, чтобы послушать, скопировать или поделиться.")}</p>}
        {n !== 1 && n !== 9 && <p className={'basmala' + (playing === 0 ? ' on' : '')}>بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</p>}
        {s[4].map(([ar, ru], i) => (
          <div className={'ayah' + (playing === i + 1 ? ' on' : '') + (lit === i + 1 ? ' lit' : '')} key={i} data-a={i + 1}
            onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) setLit(lit === i + 1 ? 0 : i + 1); }}>
            <p className="ayah-ar" lang="ar" dir="rtl" style={{ fontSize: size }}>
              {ar} <button type="button" className="ayah-n" onClick={() => onListen(i + 1)} aria-label={_t("Слушать с аята {0}", i + 1)}>{i + 1}</button>
            </p>
            {reading && <p className="ayah-tr">{reading[i]}</p>}
            {translation && <p className="ayah-ru" lang={lang}><span>{n}:{i + 1}</span> {ru}</p>}
            {lit === i + 1 && (
              <div className="ayah-act">
                <button type="button" disabled={!canListen} onClick={() => onListen(i + 1)}>▶ {_t("Слушать")}</button>
                <button type="button" onClick={() => { setShare(i + 1); track('quran', 'ayah_share'); }}>↗ {_t("Поделиться")}</button>
                <button type="button" onClick={() => copy(i + 1)}>{copied === i + 1 ? `✓ ${_t("Скопировано")}` : _t("Копировать")}</button>
              </div>
            )}
          </div>
        ))}
        {onNext && <button type="button" className="pri-btn next-surah" onClick={onNext}>{_t("Следующая сура")}</button>}
        {share > 0 && <SvcShare spec={quranSpec(n, s[1], share, s[4][share - 1][0], s[4][share - 1][1])} onClose={() => setShare(0)} />}
        {reading && <p className="q-src">{_t("Чтение русскими буквами составлено по правилам из арабского текста. Оно помогает читать вместе с арабским, но не передаёт все правила таджвида. Сверяйся с арабским текстом и чтецом.")}</p>}
      </div>
    </>
  );
}
