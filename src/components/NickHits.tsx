// People from all of Living Muslim by the first letters of a nick, in the searches of «Круг» (24.12.2026, Ильгиз: whoever
// took a nick must be found at once). The server applies the person's own privacy (lm_find_many).
import { useEffect, useState } from 'react';
import { findNicks, type Found } from '../cloud';
import { openPerson, usePersonReady } from '../person';
import { _t } from '../i18n';
import { Ava } from './Nick';

/** Found people without those already on the screen; [] while there is nothing to look for. `busy` until the answer comes. */
export function useNickHits(q: string, skip: string[] = []): { hits: Found[]; busy: boolean } {
  const on = usePersonReady();
  const n = q.trim().replace(/^@/, '').toLowerCase();
  const ask = on && /^[a-z0-9_.]{2,20}$/.test(n) ? n : '';
  const [res, setRes] = useState<{ n: string; l: Found[] }>({ n: '', l: [] });
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const t = setTimeout(() => { void findNicks(ask).then((r) => { if (live) setRes({ n: ask, l: Array.isArray(r) ? r : [] }); }); }, 280);
    return () => { live = false; clearTimeout(t); };
  }, [ask]);
  const ready = Boolean(ask) && res.n === ask;
  return { hits: ready ? res.l.filter((x) => !skip.includes(x.uid)) : [], busy: Boolean(ask) && !ready };
}

export function NickHits({ hits }: { hits: Found[] }) {
  if (!hits.length) return null;
  return (
    <div className="nkt-hits">
      <div className="nk-sec">{_t("Нашлись по нику")}</div>
      <div className="nk-hits">{hits.map((x) => (
        <button key={x.uid} type="button" className="nk-hit" onClick={() => openPerson(x.uid)}>
          <Ava pick={x.avatar} color={x.color} photo={x.photo} name={x.name} size={42} />
          <span className="nk-hit-t"><b>{x.name || _t("Без имени")}</b><small>@{x.nick}</small></span>
          <em>{_t("Профиль")}</em>
        </button>
      ))}</div>
    </div>
  );
}
