// «Фон» in a personal chat's ⋯ and in a circle's data: the picture under the messages, the gallery, and trying one on over your own chat (src/chatBg.ts).
import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { _t } from '../i18n';
import { isDm } from '../cloud';
import { useLayer } from '../layer';
import { toast } from '../social';
import { CHAT_BGS, keepBg, savedBg, tryBg, useChatBg } from '../chatBg';

/** Lies under the messages and stays in place while they scroll. */
export function ChatBgLayer({ code }: { code: string | undefined }) {
  const bg = useChatBg(code);
  if (!bg.id) return null;
  return <div className="cbg" aria-hidden="true"><i data-cbg={bg.id}><b style={{ opacity: bg.dim * 0.006 }} /></i></div>;
}

export function ChatBgPick({ code, onClose }: { code: string; onClose: () => void }) {
  const list = CHAT_BGS();
  const [bg, setBg] = useState(() => savedBg(code));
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
  if (!on) {
    return (
      <div className="soc-dim" onClick={() => history.back()}>
        <div className="soc-sheet cbg-sheet" role="dialog" aria-modal="true" aria-label={_t("Фон чата")} onClick={(e) => e.stopPropagation()}>
          <i className="rx8-g" />
          <div className="soc-sh-hd"><h3>{_t("Фон чата")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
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
