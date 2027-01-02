// «Что это · Какая тебе польза · Как начать»: Юсуф / Марьям explain a service in three short answers (src/seekHelp.ts).
import { useEffect, useState } from 'react';
import type { AppState } from '../types';
import type { GoTo } from '../guide';
import type { Intent } from '../person';
import { _t } from '../i18n';
import { AiFace } from '../aiLook';
import { aiName } from '../assistant';
import { adviseOn, countGo, EXPLAIN, openExplain, svcFor, type ExplainOpen } from '../seekHelp';
import { track } from '../usage';
import { Sheet } from './NickTake';

/** Mounted once in App, opens by openExplain(). */
export function ExplainHost({ state, onGo, onAsk }: { state: AppState; onGo: (t: GoTo) => void; onAsk: (q: string) => void }) {
  const [open, setOpen] = useState<ExplainOpen | null>(null);
  useEffect(() => {
    const f = (e: Event) => setOpen((e as CustomEvent<ExplainOpen>).detail);
    window.addEventListener('lm:explain', f);
    return () => window.removeEventListener('lm:explain', f);
  }, []);
  if (!open) return null;
  const x = EXPLAIN[open.id], s = state.settings;
  const close = () => setOpen(null);
  return (
    <Sheet label={x.title} onClose={close}>
      <div className="nkt-who"><AiFace s={s} size={40} /><span><b>{aiName(s)}</b><small>{_t("объясняю за полминуты")}</small></span></div>
      <h3>{x.title}</h3>
      <div className="sxp">
        <h4>{_t("Что это")}</h4><p>{x.what}</p>
        <h4>{_t("Какая тебе польза")}</h4><p>{x.good}</p>
        <h4>{_t("Как начать")}</h4>
        <ol>{x.how.map((t) => <li key={t}>{t}</li>)}</ol>
      </div>
      <button type="button" className="pri-btn big-btn" onClick={() => { if (open.from === 'seek') countGo(open.id); close(); onGo(x.go); }}>{x.btn}</button>
      <div className="sxp-row">
        <button type="button" className="link-btn" onClick={() => { close(); onAsk(_t("Расскажи подробнее про «{0}»: что это, чем поможет именно мне и с чего начать?", x.name)); }}>{_t("Спросить ещё")}</button>
        <button type="button" className="link-btn" onClick={close}>{_t("Позже")}</button>
      </div>
    </Sheet>
  );
}

/** Right under the wish that was just switched on in «Что я сейчас ищу». */
export function WishHelp({ state, wish, onGo, onClose }: { state: AppState; wish: Pick<Intent, 'kind' | 'mode' | 'side'>; onGo: (t: GoTo) => void; onClose: () => void }) {
  const s = state.settings;
  const id = s.aiFab !== false && adviseOn(s) ? svcFor(wish.kind, wish.mode, wish.side) : null;
  useEffect(() => { if (id) track('seek', `offer_${id}`); }, [id]);
  if (!id) return null;
  const x = EXPLAIN[id];
  return (
    <div className="sxp-card" role="note">
      <div className="nkt-who"><AiFace s={s} size={30} /><b>{aiName(s)}</b></div>
      <p>{x.line}</p>
      <button type="button" className="pri-btn" onClick={() => { countGo(id); onGo(x.go); }}>{x.btn}</button>
      <div className="sxp-row">
        <button type="button" className="link-btn" onClick={() => openExplain(id)}>{_t("Что это и как пользоваться")}</button>
        <button type="button" className="link-btn" onClick={onClose}>{_t("Не сейчас")}</button>
      </div>
    </div>
  );
}
