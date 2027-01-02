// The recording of a lesson on the screen (02.01.2027): right after the lesson, its card in the chat, the list in «Занятия» and the player.
// What is written and where it lives is src/lessonRec.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from './LIcon';
import { mmss } from './Calls';
import { Board, QuranPage } from './LessonPage';
import { surahName } from '../goals';
import { _t, _tj, LOC } from '../i18n';
import { plural } from '../dates';
import type { Stage } from '../lessonStage';
import { dropRec, fileRec, forget, isKept, lessonList, openRec, saveRec, segBlob, showRec, stageAt, timeline, useRec, type LessonRow, type Rec } from '../lessonRec';

const mb = (n: number) => _t("{0} МБ", Math.max(1, Math.round(n / 1048576)));
const till = (d: string) => new Date(d).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });
const mins = (ms: number) => _t("{0} мин", Math.max(1, Math.round(ms / 60000)));
const changed = () => window.dispatchEvent(new Event('lm-lrec'));

/** The teacher, when the lesson is over: nobody sees the recording until it is put into the circle. */
export function AfterRec({ id, absent }: { id: string; absent: string[] }) {
  const st = useRec();
  const [r, setR] = useState<Rec | null>(null), [play, setPlay] = useState(false), [tell, setTell] = useState(true);
  const [s, setS] = useState<'' | 'busy' | 'shown' | 'gone' | 'bad'>('');
  const waits = st.id === id && (st.live || st.left > 0), mine = st.id === id;
  useEffect(() => { if (mine && !waits) void openRec(id).then((x) => setR(x)); }, [id, mine, waits]);
  if (!mine || s === 'gone') return null;
  const show = async () => { setS('busy'); const ok = await showRec(id, tell && absent.length > 0); setS(ok ? 'shown' : 'bad'); if (ok) changed(); };
  const drop = async () => { if (!confirm(_t("Удалить запись навсегда? Вернуть её нельзя."))) return; setS('busy'); setS((await dropRec(id)) ? 'gone' : 'bad'); changed(); };
  const t = r ? timeline(r) : null;
  return (
    <div className="less-box">
      <b>{_t("Запись урока")}</b>
      {waits ? <p role="status">{_t("Отправляем последние минуты… Осталось {0}. Не закрывай приложение.", mb(st.left))}</p>
        : r && t ? <p>{_t("{0} · {1}", mins(t.all), mb(r.segs.reduce((n, x) => n + x.size, 0)))}<br />{s === 'shown' ? _t("Запись в круге. Удалится сама {0}.", till(r.till)) : _t("Пока видишь только ты. Удалится сама {0}.", till(r.till))}</p> : <p>{_t("Готовим запись…")}</p>}
      {st.bad && <p>{_t("Часть записи не сохранилась.")}</p>}
      {r && <button type="button" className="less-do" onClick={() => setPlay(true)}><Ic e="▶" /><span>{_t("Посмотреть самому")}<small>{_t("перед тем как показать кругу")}</small></span></button>}
      {s !== 'shown' && <>
        {absent.length > 0 && <label className="dm-tg"><span>{_t("Сообщить тем, кто не был")}<small>{absent.slice(0, 3).map((x) => x.split(' ')[0]).join(', ')}{absent.length > 3 ? ` ${_t("и ещё {0}", absent.length - 3)}` : ''}</small></span><input type="checkbox" role="switch" checked={tell} onChange={(e) => setTell(e.target.checked)} /></label>}
        <button type="button" className="pri-btn" disabled={waits || !r || s === 'busy'} onClick={() => void show()}>{_t("Положить запись в круг")}</button>
        <button type="button" className="link-btn less-del" disabled={waits || s === 'busy'} onClick={() => void drop()}>{_t("Удалить запись")}</button></>}
      {s === 'bad' && <p>{_t("Не получилось. Проверь интернет.")}</p>}
      {play && r && <Player id={id} first={r} onClose={() => setPlay(false)} />}
    </div>
  );
}

const lists = new Map<string, { at: number; l: LessonRow[] }>();
/** Past lessons of the circle, newest first. */
function useLessons(code: string) {
  const [l, setL] = useState<LessonRow[] | null>(lists.get(code)?.l ?? null);
  useEffect(() => {
    let on = true;
    const go = (fresh: boolean) => { const h = lists.get(code); if (!fresh && h && Date.now() - h.at < 30000) { setL(h.l); return; } void lessonList(code).then((x) => { if (x) lists.set(code, { at: Date.now(), l: x }); if (on && x) setL(x); }); };
    go(false); const f = () => go(true); window.addEventListener('lm-lrec', f);
    return () => { on = false; window.removeEventListener('lm-lrec', f); };
  }, [code]);
  return l;
}

/** The recording in the chat: «Ты пропустил урок» for who was not there. */
export function RecCard({ id, code }: { id: string; code: string }) {
  const l = useLessons(code), x = l?.find((y) => y.id === id), [play, setPlay] = useState(false);
  const gone = Boolean(l && !x?.rec);
  return (
    <div className="vroom-card less-card rec">
      <div><Ic e="rec" /><b>{x && !x.was && !x.mine && x.rec && !x.rec.seen ? _t("Ты пропустил урок") : _t("Запись урока")}</b>{x?.rec && <small>{mins(x.rec.ms)} · {mb(x.rec.size)}</small>}</div>
      {x?.title && <p>{_tj("Тема: {0}", x.title)}</p>}
      {gone ? <p>{_t("Запись удалена: они хранятся 30 дней. Конспект и домашка остались в круге.")}</p>
        : <div><small>{x?.rec ? _t("до {0}", till(x.rec.till)) : ''}{x?.mine && x.rec ? ` · ${_t("посмотрели: {0}", x.rec.seen_n)}` : ''}</small><button type="button" disabled={!x} onClick={() => setPlay(true)}>{_t("Смотреть")}</button></div>}
      {play && <Player id={id} onClose={() => { setPlay(false); changed(); }} />}
    </div>
  );
}

/** «Уроки» inside «Занятия». */
export function LessonsView({ code }: { code: string }) {
  const l = useLessons(code), [play, setPlay] = useState('');
  if (!l) return <p className="tiny bw-load">{_t("Загружаю…")}</p>;
  return <div className="bw-pane sy-pane">
    {!l.length && <div className="bw-card"><p className="bw-none">{_t("Онлайн-уроков ещё не было. Учитель начинает урок кнопкой с шапочкой вверху круга: до 50 учеников, голос, доска и страница Корана.")}</p></div>}
    {l.map((x) => <div key={x.id} className="bw-card less-past">
      <div className="bw-dech"><b>{x.title || _t("Урок")}</b><small className="bw-sm">{till(x.day)}</small></div>
      <p className="bw-sm">{[x.name, mins(x.sec * 1000), `${x.n} ${plural(x.n, _t("ученик"), _t("ученика"), _t("учеников"))}`, x.mine ? '' : x.was ? _t("ты был") : _t("ты не был")].filter(Boolean).join(' · ')}</p>
      {x.rec && <div className="sy-qa"><button type="button" className="pri-btn sy-sm" onClick={() => setPlay(x.id)}>{_t("Смотреть запись")}</button><small className="bw-sm">{x.rec.shown ? _t("до {0}", till(x.rec.till)) : _t("видишь только ты · до {0}", till(x.rec.till))}{isKept(x.id) ? ` · ${_t("скачано")}` : ''}</small></div>}
    </div>)}
    {play && <Player id={play} onClose={() => { setPlay(''); changed(); }} />}
  </div>;
}

/** What was shown when: «Коран: Аль-Фатиха», «Доска», «Экран». */
function chaptersOf(r: Rec) {
  const t = timeline(r), out: { at: number; ms: number; name: string }[] = [];
  const add = (at: number, name: string) => { const ms = t.play(at), l = out[out.length - 1]; if (l?.name === name) return; if (l && ms - l.ms < Math.min(15000, t.all / 40)) { l.name = name; if (out[out.length - 2]?.name === name) out.pop(); return; } out.push({ at, ms, name }); };
  const all: [number, string][] = t.v.map((s) => [s.at, _t("Экран учителя")]);
  let v: Stage['v'] = '', q: Stage['q'];
  for (const [at, o] of r.log) {
    if (o[0] === 's') { v = o[1].v; q = o[1].q; } else if (o[0] === 'v') v = o[1]; else if (o[0] === 'q') { v = 'quran'; q = [o[1], o[2], o[3]]; } else continue;
    all.push([at, v === 'board' ? _t("Доска") : v === 'quran' && q ? _tj("Коран: {0}", surahName(q[0])) : _t("Объяснение")]);
  }
  all.sort((a, b) => a[0] - b[0]).forEach(([a, n]) => add(a, n));
  if (out.length) out[0].ms = 0;
  return out;
}

const SPEED = [1, 1.25, 1.5, 2, 0.75];
export function Player({ id, first, onClose }: { id: string; first?: Rec; onClose: () => void }) {
  const [r, setR] = useState<Rec | null | undefined>(first);
  const [at, setAt] = useState(0), [on, setOn] = useState(false), [rate, setRate] = useState(1), [wait, setWait] = useState(true), [bad, setBad] = useState(false);
  const [load, setLoad] = useState<number | null>(null), [kept, setKept] = useState(isKept(id)), [note, setNote] = useState('');
  const au = useRef<HTMLAudioElement>(null), vi = useRef<HTMLVideoElement>(null);
  const seg = useRef(-1), want = useRef<{ ms: number; go: boolean } | null>(null);
  useEffect(() => { if (!first) void openRec(id).then(setR); }, [id, first]);
  const t = useMemo(() => (r ? timeline(r) : null), [r]);
  const parts = useMemo(() => (r ? chaptersOf(r) : []), [r]);
  const urls = useRef(new Map<number, string>());
  useEffect(() => { const m = urls.current; return () => m.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const urlOf = async (s: Rec['segs'][number]) => { let u = urls.current.get(s.seg); if (!u) { u = URL.createObjectURL(await segBlob(r!, s)); urls.current.set(s.seg, u); } return u; };

  const seek = async (ms: number, go = on) => {
    const a = au.current; if (!a || !t?.a.length) return;
    const to = Math.max(0, Math.min(t.all - 200, ms)), i = Math.max(0, t.a.findIndex((s, k) => s.t0 <= to && (t.a[k + 1]?.t0 ?? Infinity) > to));
    setAt(to);
    if (seg.current !== i) {
      seg.current = i; setWait(true); want.current = { ms: to, go };
      let u = ''; try { u = await urlOf(t.a[i]); } catch { seg.current = -1; setBad(true); setWait(false); return; }
      if (seg.current !== i) return;
      setBad(false); a.src = u; a.load(); return;
    }
    if (wait) { want.current = { ms: to, go }; return; }
    a.currentTime = (to - t.a[i].t0) / 1000; if (go) void a.play().catch(() => setOn(false));
  };
  useEffect(() => { if (t) void seek(0, false); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  // a file that was written live does not know its length: the browser finds it when asked for the end
  const meta = () => { const a = au.current!; if (a.duration === Infinity) a.currentTime = 1e7; else ready(); };
  const ready = () => {
    const a = au.current!, w = want.current; if (!w || a.duration === Infinity) return;
    want.current = null; a.playbackRate = rate; a.currentTime = Math.max(0, (w.ms - t!.a[seg.current].t0) / 1000); setWait(false);
    if (w.go) void a.play().catch(() => setOn(false));
  };
  const time = () => { const a = au.current!; if (want.current || seg.current < 0 || !t) return; setAt(t.a[seg.current].t0 + a.currentTime * 1000); };
  const ended = () => { if (want.current || !t) return; if (t.a[seg.current + 1]) void seek(t.a[seg.current + 1].t0, true); else { setOn(false); setAt(t.all); } };
  const toggle = () => { const a = au.current; if (!a) return; if (on) { setOn(false); a.pause(); if (want.current) want.current.go = false; } else { setOn(true); if (t && at >= t.all - 300) void seek(0, true); else if (want.current) want.current.go = true; else if (seg.current < 0) void seek(at, true); else void a.play().catch(() => setOn(false)); } };

  const real = t ? t.real(at) : 0;
  const film = t?.v.find((v) => real >= v.at && real < v.at + v.ms);
  const stage = useMemo(() => (r ? stageAt(r, real) : null), [r, Math.floor(real / 250)]); // eslint-disable-line react-hooks/exhaustive-deps
  // the screen runs without its own sound, after the voice
  const shown = useRef(-1);
  useEffect(() => { if (!film) { shown.current = -1; return; } if (shown.current === film.seg) return; shown.current = film.seg; void urlOf(film).then((u) => { if (vi.current && shown.current === film.seg) { vi.current.src = u; vi.current.load(); } }, () => {}); }, [film?.seg]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const v = vi.current; if (!v || !film || v.readyState < 1) return; const x = (real - film.at) / 1000; if (Math.abs(v.currentTime - x) > 0.6) v.currentTime = x; v.playbackRate = rate; if (on && !wait) void v.play().catch(() => {}); else v.pause(); }, [at, on, wait, rate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const size = r?.segs.reduce((n, s) => n + s.size, 0) ?? 0;
  const save = async () => { if (!r) return; if (kept) { if (confirm(_t("Убрать скачанную запись с этого устройства?"))) { await forget(id); setKept(false); } return; } setNote(''); setLoad(0); const ok = await saveRec(r, setLoad); setLoad(null); setKept(ok); if (!ok) setNote(_t("Не скачалось. Проверь интернет и место на устройстве.")); };
  const file = async () => { if (!r) return; setNote(''); setLoad(0); const ok = await fileRec(r, setLoad); setLoad(null); setNote(ok ? _t("Звук и показ экрана сохранены файлами. Доска и страницы Корана есть только в самой записи.") : _t("Не скачалось. Проверь интернет.")); };
  const now = parts.reduce((n, p, i) => (p.ms <= at ? i : n), 0);
  return createPortal(
    <div className="less-new less-play" role="dialog" aria-modal="true" aria-label={_t("Запись урока")}>
      <header><button type="button" aria-label={_t("Закрыть")} onClick={onClose}><Ic e="back" /></button><h2>{r?.title || _t("Запись урока")}</h2></header>
      {r === undefined ? <p className="less-none">{_t("Открываем запись…")}</p> : r === null ? <p className="less-none">{_t("Записи больше нет: они хранятся 30 дней. Или пропал интернет.")}</p> : <>
        <div className="less-stage">
          <video ref={vi} muted playsInline hidden={!film} />
          {!film && stage && (stage.v === 'quran' ? <QuranPage st={stage} /> : stage.v === 'board' ? <Board st={stage} /> : <p className="less-voice"><Ic e="🎙" />{_t("Учитель объясняет голосом")}</p>)}
        </div>
        <audio ref={au} preload="auto" onLoadedMetadata={meta} onDurationChange={ready} onTimeUpdate={time} onEnded={ended} />
        <div className="less-ctl">
          <input type="range" min={0} max={t!.all} step={1000} value={Math.min(at, t!.all)} aria-label={_t("Место в записи")} aria-valuetext={mmss(at / 1000)} onChange={(e) => void seek(Number(e.target.value))} />
          <p><span>{mmss(Math.floor(at / 1000))}</span><span>{mmss(Math.floor(t!.all / 1000))}</span></p>
          <div><button type="button" aria-label={_t("Назад на 15 секунд")} onClick={() => void seek(at - 15000)}>−15</button><button type="button" className="go" aria-label={on ? _t("Пауза") : _t("Слушать")} onClick={toggle}>{on && wait ? '…' : <Ic e={on ? '⏸' : '▶'} />}</button><button type="button" aria-label={_t("Вперёд на 15 секунд")} onClick={() => void seek(at + 15000)}>+15</button><button type="button" aria-label={_t("Скорость")} onClick={() => { const n = SPEED[(SPEED.indexOf(rate) + 1) % SPEED.length]; setRate(n); if (au.current) au.current.playbackRate = n; }}>{String(rate).replace('.', ',')}×</button></div>
          {bad && <p role="status">{_t("Не загрузилось. Проверь интернет и нажми ещё раз.")}</p>}
        </div>
        <div className="less-new-b">
          {parts.length > 1 && <div className="less-box"><b>{_t("Части урока")}</b>{parts.map((p, i) => <button key={i} type="button" className="less-ch" aria-current={i === now} onClick={() => void seek(p.ms, true).then(() => setOn(true))}><small>{mmss(Math.floor(p.ms / 1000))}</small>{p.name}</button>)}</div>}
          <div className="less-box">
            <button type="button" className="less-do" disabled={load !== null} onClick={() => void save()}><Ic e={kept ? 'check' : 'doc'} /><span>{load !== null ? _t("Скачиваем… {0}%", Math.round(load * 100)) : kept ? _t("Скачано, откроется без интернета") : _t("Скачать · {0}", mb(size))}<small>{kept ? _t("нажми, чтобы убрать") : _t("запись удалится {0}, скачанная тоже", till(r.till))}</small></span></button>
            {r.mine && <button type="button" className="less-do" disabled={load !== null} onClick={() => void file()}><Ic e="clip" /><span>{_t("Сохранить себе файлом")}<small>{_t("останется у тебя и после 30 дней")}</small></span></button>}
            {r.mine && !r.shown && <button type="button" className="less-do" onClick={() => void showRec(id, true).then((ok) => { if (ok) setR({ ...r, shown: true }); changed(); })}><Ic e="send" /><span>{_t("Положить запись в круг")}</span></button>}
            {r.mine && <button type="button" className="link-btn less-del" onClick={() => { if (confirm(_t("Удалить запись навсегда? Вернуть её нельзя."))) void dropRec(id).then((ok) => { if (ok) { changed(); onClose(); } }); }}>{_t("Удалить запись")}</button>}
            {note && <p role="status">{note}</p>}
          </div>
        </div></>}
    </div>, document.body);
}
