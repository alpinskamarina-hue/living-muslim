// «Хадиджа на связи» (27.12.2026): she sits in a small round picture over the whole app and talks by voice, the person walks
// around the app meanwhile. Green rings: she listens, golden: she speaks. A tap opens a small panel. The talk itself: src/live.ts.
import { type PointerEvent as PE, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AppState, Settings } from '../types';
import type { GoTo } from '../guide';
import { AiFace } from '../aiLook';
import { aiName } from '../assistant';
import { _t } from '../i18n';
import { type Live, type LiveView, canStartAlone, live } from '../live';
import { meetOffToday, meetShown, meetWho } from '../meet';

interface Props {
  state: AppState;
  /** 'hello': she offers to talk on entering the app; 'tap': the person has just called her. */
  start: 'hello' | 'tap';
  apply: (s: AppState) => void; context: (s: AppState) => string; about: () => string;
  onGo: (t: GoTo) => void; onChat: () => void; onEnd: () => void;
}
const SIZE = 64, POS = 'lm.live.pos', CAP = 'lm.live.cap', WAIT_MS = 45_000;
type Pos = { left: boolean; /** px from the bottom */ b: number };
const savedPos = (): Pos | null => { try { const p = JSON.parse(localStorage.getItem(POS) || 'null'); return p && Number.isFinite(p.b) ? p : null; } catch { return null; } };
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function LiveTalk(props: Props) {
  const p = useRef(props); p.current = props;
  const s = props.state.settings;
  const name = aiName(s) === _t("Помощник") && meetWho() ? _t("Марьям") : aiName(s);
  const face: Settings = s.me ? s : { ...s, me: 'f' };
  const [v, setV] = useState<LiveView>({ at: 'touch', cap: '', note: '', mute: false, on: 0 });
  const [panel, setPanel] = useState(false);
  const [caps, setCaps] = useState(() => { try { return localStorage.getItem(CAP) !== '0'; } catch { return true; } });
  const line = useRef<Live | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const at = useRef(v.at); at.current = v.at;

  useEffect(() => {
    let gone = false;
    const l = line.current = live({
      state: () => p.current.state, apply: (x) => p.current.apply(x), context: (x) => p.current.context(x), about: () => p.current.about(),
      go: (t) => { setPanel(false); p.current.onGo(t); }, view: setV,
      level: (x) => box.current?.style.setProperty('--lv', x.toFixed(2)), end: () => { if (!gone) { meetShown(); p.current.onEnd(); } },
    });
    let t = 0;
    if (props.start === 'tap') l.start();
    else {
      void canStartAlone().then((ok) => { if (ok && !gone && at.current === 'touch') l.start(); });
      // nobody answered: she goes back to being the usual button
      t = window.setTimeout(() => { if (at.current === 'touch') l.stop(); }, WAIT_MS);
    }
    return () => { gone = true; clearTimeout(t); l.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The picture can be moved: it stays by the nearer edge, where it was put.
  const [pos, setPos] = useState<Pos | null>(savedPos);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; on: boolean } | null>(null);
  const place = () => {
    const el = box.current; if (!el) return;
    if (!pos) { el.style.left = el.style.top = el.style.bottom = el.style.right = ''; return; }
    const top = Math.min(window.innerHeight - SIZE - 12, Math.max(60, window.innerHeight - pos.b - SIZE));
    el.style.top = `${top}px`; el.style.bottom = 'auto';
    el.style.left = pos.left ? '16px' : 'auto'; el.style.right = pos.left ? 'auto' : '16px';
  };
  useLayoutEffect(() => { place(); window.addEventListener('resize', place); return () => window.removeEventListener('resize', place); }, [pos, panel]); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e: PE) => { const r = box.current!.getBoundingClientRect(); drag.current = { x: e.clientX, y: e.clientY, ox: r.left, oy: r.top, on: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PE) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on && Math.hypot(dx, dy) < 9) return;
    d.on = true;
    const el = box.current!;
    el.classList.add('moving'); el.style.right = el.style.bottom = 'auto';
    el.style.left = `${Math.min(window.innerWidth - SIZE - 6, Math.max(6, d.ox + dx))}px`; el.style.top = `${Math.min(window.innerHeight - SIZE - 12, Math.max(20, d.oy + dy))}px`;
  };
  const moved = useRef(false);
  const up = () => {
    const d = drag.current; drag.current = null;
    if (!d?.on) return;
    moved.current = true; setTimeout(() => { moved.current = false; }, 0);
    const el = box.current!, r = el.getBoundingClientRect();
    el.classList.remove('moving');
    const n = { left: r.left + SIZE / 2 < window.innerWidth / 2, b: window.innerHeight - r.bottom };
    setPos(n); try { localStorage.setItem(POS, JSON.stringify(n)); } catch { /* */ }
  };

  const tap = () => {
    if (moved.current) return;
    if (v.at === 'touch' || v.at === 'pause' || v.at === 'fail') line.current?.start();
    else setPanel(true);
  };
  const end = () => line.current?.stop();
  const showCaps = (on: boolean) => { setCaps(on); try { localStorage.setItem(CAP, on ? '1' : '0'); } catch { /* */ } };
  const ring = v.at === 'say' ? 'say' : v.at === 'listen' ? (v.mute ? 'mute' : 'listen') : v.at === 'think' || v.at === 'join' ? 'think' : 'rest';
  const label = v.at === 'say' || v.cap ? _t("{0} говорит", name) : v.at === 'listen' ? (v.mute ? _t("Микрофон выключен") : _t("{0} слушает", name)) : v.at === 'think' ? _t("{0} думает", name) : v.at === 'join' ? _t("Соединяюсь…") : name;
  const quiet = v.at === 'touch' || v.at === 'pause' || v.at === 'fail';
  const words = v.at === 'touch' ? _t("Ас-саляму алейкум! Коснись меня, и поговорим.") : quiet ? v.note : caps ? v.cap : '';

  return (
    <>
      {panel && (
        <div className="lt-back" onClick={() => setPanel(false)}>
          <div className="lt-panel" role="dialog" aria-label={_t("Разговор голосом")} onClick={(e) => e.stopPropagation()}>
            <div className="lt-who"><AiFace s={face} size={54} /><div><b>{name}</b><small>{v.on ? _t("на связи {0}", mmss(v.on)) : _t("Соединяюсь…")}</small></div></div>
            <div className="lt-btns">
              <button type="button" aria-pressed={v.mute} onClick={() => line.current?.mute(!v.mute)}>{v.mute ? _t("Микрофон включить") : _t("Микрофон выключить")}</button>
              <button type="button" onClick={() => { setPanel(false); props.onChat(); }}>{_t("Открыть чат")}</button>
              <button type="button" className="end" onClick={end}>{_t("Закончить разговор")}</button>
            </div>
            <label className="lt-cap-on"><input type="checkbox" checked={caps} onChange={(e) => showCaps(e.target.checked)} />{_t("Показывать её слова рядом")}</label>
            <small className="lt-legal">{_t("Отвечает ИИ, это не фетва. Запись голоса не хранится.")}</small>
          </div>
        </div>
      )}
      <div ref={box} className={`lt lt-${ring}${pos?.left ? ' lt-left' : ''}${panel ? ' lt-hid' : ''}`}>
        {words && (
          <div className="lt-cap" role="status">
            <b>{label}</b>
            <p>{words}</p>
            {quiet && (
              <div>
                <button type="button" className="go" onClick={() => line.current?.start()}>{v.at === 'pause' ? _t("Продолжить") : _t("Поговорить")}</button>
                {v.at === 'touch' && <button type="button" onClick={() => { meetOffToday(); end(); }}>{_t("Не сегодня")}</button>}
                {v.at !== 'touch' && <button type="button" onClick={end}>{_t("Закрыть")}</button>}
              </div>
            )}
          </div>
        )}
        <button type="button" className="lt-face" aria-label={quiet ? _t("Поговорить: {0}", name) : label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap}>
          <i /><i /><AiFace s={face} size={SIZE} />
          {v.mute && !quiet && <em aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M9 5a3 3 0 0 1 6 0v6M9 9v2a3 3 0 0 0 4 2.8M5 11a7 7 0 0 0 10 6.3M12 18v3M4 3l16 18" /></svg></em>}
        </button>
      </div>
    </>
  );
}
