// The page of the Quran and the board of an online lesson (02.01.2027): the same for the teacher, for a student and in a
// recording. What is on them is src/lessonStage.ts; here it is only drawn, and the teacher's taps become steps.
import { useEffect, useMemo, useRef, useState, type PointerEvent as PEv } from 'react';
import { Ic } from './LIcon';
import { loadQuran } from '../quranText';
import { surahName } from '../goals';
import { _t, isEn } from '../i18n';
import { BOARD_H, BOARD_W, pagesOf, path, thin, type InkColor, type Op, type Stage } from '../lessonStage';

const arNum = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** Arabic of a surah, ayah by ayah; null while it loads, [] when it did not. */
export function useSurah(s: number | undefined): string[] | null {
  const [x, setX] = useState<{ s: number; a: string[] } | null>(null);
  useEffect(() => { if (!s) return; let on = true; loadQuran(isEn ? 'en' : 'ru').then((q) => { if (on) setX({ s, a: q[s - 1]?.[4].map((v) => v[0]) ?? [] }); }, () => { if (on) setX({ s, a: [] }); }); return () => { on = false; }; }, [s]);
  return x && x.s === s ? x.a : null;
}

export function QuranPage({ st, act, teach }: { st: Stage; /** the teacher: a tap on a word marks it */ act?: (...l: Op[]) => void; teach?: boolean }) {
  const [s, a1, a2] = st.q ?? [1, 1, 7];
  const ar = useSurah(s);
  const pages = useMemo(() => (ar ? pagesOf(ar) : []), [ar]);
  const at = pages.findIndex((p) => p[0] <= a1 && p[1] >= a1);
  const go = (i: number) => { const p = pages[i]; if (p) act?.(['q', s, p[0], p[1]]); };
  const tap = (k: string) => { const m = st.m[k]; act?.(['m', k, m === 'y' ? 'r' : m === 'r' ? '' : 'y']); };
  const any = Object.keys(st.m).some((k) => k.startsWith(`${s}:`));
  return (
    <div className="lq">
      <p className="lq-h">{surahName(s)}{ar && a2 - a1 + 1 < ar.length ? ` ${a1}–${a2}` : ''} · {teach ? _t("все видят эту страницу") : _t("страница учителя")}</p>
      <div className="lq-t" dir="rtl" lang="ar">
        {ar === null ? <span className="lq-w">{_t("Открываем страницу…")}</span> : !ar.length ? <span className="lq-w">{_t("Страница не открылась. Проверь интернет.")}</span>
          : ar.slice(a1 - 1, a2).map((t, i) => { const a = a1 + i; return (
            <span key={a}>{t.split(/\s+/).filter(Boolean).map((w, j) => { const k = `${s}:${a}:${j}`, m = st.m[k]; return act ? <span key={j}><button type="button" className={m ? `m-${m}` : ''} onClick={() => tap(k)}>{w}</button> </span> : <span key={j}><i className={m ? `m-${m}` : ''}>{w}</i> </span>; })}<small>﴿{arNum(a)}﴾</small> </span>
          ); })}
      </div>
      {act && <div className="lq-f">
        <button type="button" aria-label={_t("Предыдущая страница")} disabled={at <= 0} onClick={() => go(at - 1)}>‹</button>
        <select aria-label={_t("Сура")} value={s} onChange={(e) => { const n = Number(e.target.value); void loadQuran(isEn ? 'en' : 'ru').then((q) => { const p = pagesOf(q[n - 1][4].map((v) => v[0]))[0]; act(['q', n, p[0], p[1]]); }, () => {}); }}>
          {Array.from({ length: 114 }, (_, i) => <option key={i} value={i + 1}>{i + 1}. {surahName(i + 1)}</option>)}</select>
        <button type="button" aria-label={_t("Следующая страница")} disabled={at < 0 || at >= pages.length - 1} onClick={() => go(at + 1)}>›</button>
        {any && <button type="button" className="t" onClick={() => act(['x'])}>{_t("Снять отметки")}</button>}
      </div>}
      {act && !any && <p className="lq-n">{_t("Нажми на слово: оно станет жёлтым у всех. Ещё раз: красным, это ошибка.")}</p>}
    </div>
  );
}

/** Words that begin in Arabic go to the left from the place of the tap. */
const rtl = (t: string) => /^[^\p{L}]*[\u0600-\u06ff]/u.test(t), wide = (t: string) => t.replace(/[\u064b-\u065f\u0670]/g, '').length * 25;
const COLORS: Record<InkColor, string> = { k: '#2b2219', r: '#c8452f', g: '#1f7a4d' };
/** `act`: the teacher, lines go to everybody while they are drawn. `send`: a student who was let, a line goes when it is finished. */
export function Board({ st, act, send }: { st: Stage; act?: (...l: Op[]) => void; send?: (c: InkColor, w: number, p: number[]) => Promise<boolean> }) {
  const [c, setC] = useState<InkColor>('k');
  const [tool, setTool] = useState<'pen' | 'eraser' | 'text'>('pen');
  const [mine, setMine] = useState<{ c: InkColor; p: number[] }[]>([]);
  const [word, setWord] = useState<{ x: number; y: number; t: string } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const now = useRef<{ id: string; p: number[]; sent: number; by: number } | null>(null);
  const [, redraw] = useState(0);
  const can = Boolean(act || send);
  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const b = svg.current!.getBoundingClientRect(), k = Math.min(b.width / BOARD_W, b.height / BOARD_H);
    return [Math.round((e.clientX - b.left - (b.width - BOARD_W * k) / 2) / k), Math.round((e.clientY - b.top - (b.height - BOARD_H * k) / 2) / k)];
  };
  const wipe = (x: number, y: number) => { for (const i of st.b) { if (i.t ? Math.abs(i.p[1] - 15 - y) < 40 && (rtl(i.t) ? x < i.p[0] + 20 && x > i.p[0] - wide(i.t) : x > i.p[0] - 20 && x < i.p[0] + wide(i.t)) : i.p.some((v, k) => k % 2 === 0 && Math.hypot(v - x, i.p[k + 1] - y) < 26)) act?.(['u', i.id]); } };
  const down = (e: PEv) => {
    if (!can || now.current) return;
    const [x, y] = at(e);
    if (tool === 'text' && act) { e.preventDefault(); setWord({ x, y, t: '' }); return; }
    svg.current?.setPointerCapture(e.pointerId);
    now.current = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), p: [x, y], sent: 0, by: e.pointerId };
    if (tool === 'eraser' && act) wipe(x, y); else if (act) { act(['i', now.current.id, c, 6, [x, y]]); now.current.sent = 2; }
  };
  const move = (e: PEv) => {
    const n = now.current; if (!n || n.by !== e.pointerId) return;
    const l = e.nativeEvent.getCoalescedEvents?.() ?? []; for (const q of l.length ? l : [e.nativeEvent]) n.p.push(...at(q));
    if (tool === 'eraser' && act) { wipe(n.p[n.p.length - 2], n.p[n.p.length - 1]); return; }
    if (act) { const p = thin(n.p.slice(Math.max(0, n.sent - 2))).slice(n.sent ? 2 : 0); if (p.length) { act(['i', n.id, c, 6, p]); n.sent = n.p.length; } } else redraw((v) => v + 1);
  };
  const up = (e: PEv) => {
    const n = now.current; if (!n || n.by !== e.pointerId) return; now.current = null;
    if (send && !act) { const p = thin(n.p), line = { c, p }; setMine((l) => [...l, line]); void send(c, 6, p).finally(() => setTimeout(() => setMine((l) => l.filter((x) => x !== line)), 2500)); }
  };
  const type = () => { const t = word?.t.trim(), w = t ? Math.min(980, wide(t)) : 0; if (word && t) act?.(['t', Date.now().toString(36), c, Math.round(rtl(t) ? Math.max(w, Math.min(990, word.x)) : Math.max(10, Math.min(990 - w, word.x))), Math.max(50, Math.min(BOARD_H - 15, word.y)), t]); setWord(null); };
  const last = st.b[st.b.length - 1];
  return (
    <div className={`lb${can ? ' can' : ''}`}>
      {can && <div className="lb-bar">
        <button type="button" aria-pressed={tool === 'pen'} aria-label={_t("Ручка")} onClick={() => setTool('pen')}><Ic e="pen" /></button>
        {act && <button type="button" aria-pressed={tool === 'text'} aria-label={_t("Написать буквами")} onClick={() => setTool('text')}><b>{isEn ? 'Aa' : 'Аа'}</b></button>}
        {(['k', 'r', 'g'] as InkColor[]).map((k) => <button key={k} type="button" className="c" aria-pressed={c === k && tool !== 'eraser'} aria-label={k === 'k' ? _t("Чёрный") : k === 'r' ? _t("Красный") : _t("Зелёный")} onClick={() => { setC(k); if (tool === 'eraser') setTool('pen'); }}><i style={{ background: COLORS[k] }} /></button>)}
        {act && <><button type="button" aria-pressed={tool === 'eraser'} aria-label={_t("Ластик")} onClick={() => setTool('eraser')}><Ic e="eraser" /></button>
          <button type="button" aria-label={_t("Отменить последнее")} disabled={!last} onClick={() => act(['u', last.id])}><Ic e="undo" /></button>
          <button type="button" className="t" disabled={!last} onClick={() => { if (confirm(_t("Стереть всю доску?"))) act(['c']); }}>{_t("Стереть всё")}</button></>}
      </div>}
      <div className="lb-fit"><div className="lb-in">
        <svg ref={svg} viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} role="img" aria-label={_t("Доска")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {st.b.map((i) => (i.t ? <text key={i.id} x={i.p[0]} y={i.p[1]} fill={COLORS[i.c]} direction={rtl(i.t) ? 'rtl' : 'ltr'} className={/[\u0600-\u06ff]/.test(i.t) ? 'ar' : ''}>{i.t}</text> : <path key={i.id} d={path(i.p)} stroke={COLORS[i.c]} strokeWidth={i.w} />))}
          {mine.map((m, k) => <path key={k} d={path(m.p)} stroke={COLORS[m.c]} strokeWidth={6} />)}
          {!act && now.current && <path d={path(now.current.p)} stroke={COLORS[c]} strokeWidth={6} />}
        </svg>
        {!st.b.length && !now.current && <p>{act ? _t("Пиши пальцем или мышкой, это видят все.") : send ? _t("Учитель дал тебе доску. Пиши пальцем.") : _t("Учитель открыл доску")}</p>}
        {word && <form onSubmit={(e) => { e.preventDefault(); type(); }}><input autoFocus dir="auto" maxLength={38} value={word.t} placeholder={_t("Слова на доске")} aria-label={_t("Слова на доске")} onChange={(e) => setWord({ ...word, t: e.target.value })} /><button type="submit">{_t("Поставить")}</button><button type="button" onClick={() => setWord(null)} aria-label={_t("Отмена")}><Ic e="close" /></button></form>}
      </div></div>
    </div>
  );
}
