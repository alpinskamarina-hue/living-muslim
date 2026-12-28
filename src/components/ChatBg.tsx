// «Вид» in a personal chat's ⋯ and in a circle's data: the font and size of messages (src/chatFont.ts), the picture under the messages, the gallery, and trying one on over your own chat (src/chatBg.ts).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t } from '../i18n';
import { isDm } from '../cloud';
import { useLayer } from '../layer';
import { toast } from '../social';
import { CHAT_FONTS, STEP_MAX, STEP_MIN, setChatFont, useChatFont } from '../chatFont';
import { CHAT_BGS, keepBg, savedBg, tryBg, useChatBg } from '../chatBg';

/** Lies under the messages and stays in place while they scroll. */
export function ChatBgLayer({ code }: { code: string | undefined }) {
  const bg = useChatBg(code);
  if (!bg.id) return null;
  return <div className="cbg" aria-hidden="true"><i data-cbg={bg.id}><b style={{ opacity: bg.dim * 0.006 }} /></i></div>;
}

type Tab = 'font' | 'bg';
function LookTabs({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <div className="cbg-seg cf-tabs" role="group" aria-label={_t("Вид чата")}>
      <button type="button" aria-pressed={tab === 'font'} onClick={() => onTab('font')}>{_t("Шрифт")}</button>
      <button type="button" aria-pressed={tab === 'bg'} onClick={() => onTab('bg')}>{_t("Фон")}</button>
    </div>
  );
}

/** Fonts and size: the chat above changes at once, nothing to confirm. */
function FontPanel({ onTab }: { onTab: (t: Tab) => void }) {
  const f = useChatFont();
  const box = useRef<HTMLDivElement>(null);
  const end = useRef(true); // the person was at the last messages: they stay in sight
  useLayoutEffect(() => {
    const h = document.documentElement;
    end.current = window.innerHeight + window.scrollY > h.scrollHeight - 80;
    // room for the panel under the last message, less what already lies below the messages (the bottom bar)
    const cc = document.querySelector('.page.cx.wa .cc')?.getBoundingClientRect(), top = box.current?.getBoundingClientRect().top ?? window.innerHeight;
    const below = cc ? h.scrollHeight - (cc.bottom + window.scrollY) : 0;
    h.style.setProperty('--cf-pad', `${Math.max(150, window.innerHeight - top + 14 - below)}px`);
    h.classList.add('cf-open');
    // a font that arrives late makes the messages taller: follow, unless the person scrolled away themselves
    const down = () => window.scrollTo(0, h.scrollHeight);
    const moved = (e: Event) => { if (!box.current?.contains(e.target as Node)) end.current = false; };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (end.current) down(); });
    const list = document.querySelector('.page.cx.wa .cc');
    if (list) ro?.observe(list);
    window.addEventListener('wheel', moved, { passive: true });
    window.addEventListener('touchmove', moved, { passive: true });
    return () => {
      ro?.disconnect(); window.removeEventListener('wheel', moved); window.removeEventListener('touchmove', moved);
      h.classList.remove('cf-open'); h.style.removeProperty('--cf-pad');
      // «Back» makes the browser restore the old place, wrong for the new size: go to the last messages again
      if (end.current) for (const ms of [0, 120]) setTimeout(down, ms);
    };
  }, []);
  useLayoutEffect(() => { if (end.current) window.scrollTo(0, document.documentElement.scrollHeight); }, [f]);
  const p = ((f.step - STEP_MIN) / (STEP_MAX - STEP_MIN)) * 100;
  return (
    <div className="cbg-try" ref={box} role="dialog" aria-label={_t("Вид чата")}>
      <LookTabs tab="font" onTab={onTab} />
      <div className="cf-grid" role="radiogroup" aria-label={_t("Шрифт")}>
        {CHAT_FONTS().map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={x.id === f.id} onClick={() => setChatFont({ ...f, id: x.id })}>
            <b data-cf-s={x.id} aria-hidden="true">{_t("Аа")}</b><span>{x.name}</span>
          </button>
        ))}
      </div>
      <label className="cbg-dim cf-size"><span aria-hidden="true">A</span>
        <input type="range" aria-label={_t("Размер текста")} min={STEP_MIN} max={STEP_MAX} step={1} value={f.step} style={{ ['--v' as string]: `${p}%` }} onChange={(e) => setChatFont({ ...f, step: Number(e.target.value) })} />
        <span aria-hidden="true">A</span></label>
      <p className="cf-note">{_t("Меняется сразу, во всех чатах. Видишь только ты.")}</p>
      <button type="button" className="pri-btn cbg-go" onClick={() => history.back()}>{_t("Готово")}</button>
    </div>
  );
}

export function ChatBgPick({ code, onClose }: { code: string; onClose: () => void }) {
  const list = CHAT_BGS();
  const [bg, setBg] = useState(() => savedBg(code));
  const [tab, setTab] = useState<Tab>('font');
  const [on, setOn] = useState(false);
  const [all, setAll] = useState(false);
  const done = useRef(false); // kept: one «Back» closes the try-on, and the gallery goes with it
  const x0 = useRef<number | null>(null);
  useLayer(true, onClose);          // the gallery
  useLayer(on, () => { if (done.current) return onClose(); setOn(false); tryBg(code, null); }); // trying on, over the gallery
  useEffect(() => () => tryBg(code, null), [code]);
  const at = Math.max(0, list.findIndex((x) => x.id === bg.id));
  const put = (b: typeof bg) => { setBg(b); tryBg(code, b); };
  const step = (n: number) => put({ ...bg, id: list[(at + n + list.length) % list.length].id });
  if (!on && tab === 'font') return <FontPanel onTab={setTab} />;
  if (!on) {
    return (
      <div className="soc-dim" onClick={() => history.back()}>
        <div className="soc-sheet cbg-sheet" role="dialog" aria-modal="true" aria-label={_t("Вид чата")} onClick={(e) => e.stopPropagation()}>
          <i className="rx8-g" />
          <div className="soc-sh-hd"><h3>{_t("Вид чата")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
          <LookTabs tab="bg" onTab={setTab} />
          <p className="soc-note">{isDm(code) ? _t("Видишь только ты, у собеседника ничего не меняется.") : _t("Видишь только ты, у других в круге ничего не меняется.")}</p>
          <div className="cbg-grid">
            {list.map((x) => (
              <button key={x.id} type="button" aria-pressed={x.id === bg.id} onClick={() => { put({ ...bg, id: x.id }); setOn(true); }}>
                <span className="cbg-th" data-cbg-s={x.id || 'plain'} data-bg={x.id || undefined}><u /><u className="me" />{x.id === bg.id && <em><Ic e="✓" /></em>}</span>
                {x.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="cbg-try" role="dialog" aria-label={_t("Фон чата")}
      onPointerDown={(e) => { x0.current = (e.target as HTMLElement).closest('input, button') ? null : e.clientX; }}
      onPointerUp={(e) => { const d = x0.current === null ? 0 : e.clientX - x0.current; x0.current = null; if (Math.abs(d) > 40) step(d < 0 ? 1 : -1); }}
      onPointerCancel={() => { x0.current = null; }}>
      <div className="cbg-dots" aria-hidden="true">{list.map((x, i) => <i key={x.id} className={i === at ? 'on' : undefined} />)}</div>
      <div className="cbg-nm">
        <button type="button" aria-label={_t("Предыдущий фон")} onClick={() => step(-1)}><Ic e="←" /></button>
        <div aria-live="polite"><h3>{list[at].name}</h3><small>{_t("Листай вбок, чтобы сравнить")}</small></div>
        <button type="button" className="next" aria-label={_t("Следующий фон")} onClick={() => step(1)}><Ic e="←" /></button>
      </div>
      <label className={`cbg-dim${bg.id ? '' : ' off'}`}><span>{_t("Темнее")}</span>
        <input type="range" min={0} max={100} step={5} value={bg.dim} disabled={!bg.id} style={{ ['--v' as string]: `${bg.dim}%` }} onChange={(e) => put({ ...bg, dim: Number(e.target.value) })} /></label>
      <div className="cbg-seg" role="group">
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>{_t("Только здесь")}</button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>{_t("Во всех чатах")}</button>
      </div>
      <button type="button" className="pri-btn cbg-go" onClick={() => { keepBg(code, bg, all); toast(all ? _t("Фон стоит во всех чатах и кругах") : _t("Фон стоит в этом чате")); done.current = true; history.back(); }}>{_t("Поставить фон")}</button>
    </div>
  );
}
