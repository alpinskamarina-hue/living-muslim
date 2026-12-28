// «@» in the chat of a circle (src/mentions.ts): the list of people over the field and the round «@» that leads to the
// messages that called me while I was away.
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CirclePerson } from '../cloud';
import type { ChatApi, Msg } from '../chat';
import { menFind, menQuery, menWord } from '../mentions';
import { same } from '../translit';
import { _t, _tj } from '../i18n';

type Row = { p: CirclePerson } | { ai: string };
export interface MenApi {
  open: boolean; rows: Row[]; at: number;
  track: (e: { currentTarget: HTMLTextAreaElement }) => void;
  key: (e: React.KeyboardEvent) => boolean;
  pick: (r: Row) => void;
}

/** `ai`: the name of the assistant when it can be called in this chat, else ''. */
export function useMenPick(ta: RefObject<HTMLTextAreaElement>, text: string, setText: (t: string) => void, people: CirclePerson[], me: string, msgs: Msg[], ai: string, onPick: (p: CirclePerson) => void): MenApi {
  const [cur, setCur] = useState(0);
  const [at, setAt] = useState(0);
  const [shut, setShut] = useState(-1); // Esc: this «@» stays closed
  const q = menQuery(text, Math.min(cur, text.length));
  let rows: Row[] = [];
  if (q && q.from !== shut) {
    const recent: string[] = [];
    for (let i = msgs.length - 1; i >= 0 && recent.length < 30; i--) if (!recent.includes(msgs[i].uid)) recent.push(msgs[i].uid);
    rows = menFind(people.filter((p) => p.uid !== me), q.q, recent).slice(0, 50).map((p) => ({ p }));
    if (ai && (!q.q || [ai, _t("помощник")].some((w) => same(w).startsWith(same(q.q))))) rows.push({ ai });
  }
  const word = q ? `${q.from}:${q.q}` : '';
  useEffect(() => { setAt(0); if (!word) setShut(-1); }, [word]);
  const pick = (r: Row) => {
    if (!q) return;
    const w = `${'p' in r ? menWord(r.p) : `@${r.ai}`} `, to = q.from + w.length;
    if ('p' in r) onPick(r.p);
    setText(text.slice(0, q.from) + w + text.slice(q.from + 1 + q.q.length).replace(/^ /, ''));
    setCur(to);
    // the cursor stands after the name once the new words are in the field
    requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(to, to); });
  };
  const n = rows.length, k = Math.min(at, n - 1);
  return {
    open: n > 0, rows, at: k, pick,
    track: (e) => setCur(e.currentTarget.selectionStart ?? 0),
    key: (e) => {
      if (!n) return false;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setAt((k + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
      else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') pick(rows[k]);
      else if (e.key === 'Escape') setShut(q!.from);
      else return false;
      e.preventDefault(); e.stopPropagation();
      return true;
    },
  };
}

export function MenPick({ m }: { m: MenApi }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [m.at]);
  if (!m.open) return null;
  return (
    <div className="men-pick" role="listbox" aria-label={_t("Кого упомянуть")} ref={box}>
      {m.rows.map((r, i) => {
        const p = 'p' in r ? r.p : null;
        // the field keeps the cursor and the keyboard stays open
        return (
          <button key={p?.uid ?? 'ai'} type="button" role="option" aria-selected={i === m.at} className={i === m.at ? 'on' : ''} onPointerDown={(e) => { if (e.pointerType === 'mouse') e.preventDefault(); }} onMouseDown={(e) => e.preventDefault()} onClick={() => m.pick(r)}>
            {p ? (p.avatarUrl ? <img src={p.avatarUrl} alt="" /> : <i style={{ background: p.color }}>{(p.name || p.nick).slice(0, 1).toUpperCase()}</i>) : <i className="men-ai" />}
            <span><b>{p ? p.name || p.nick : 'ai' in r ? r.ai : ''}</b><small>{p ? (p.nick ? `@${p.nick}` : _t("без ника")) : _t("ответит в этом чате")}</small></span>
          </button>
        );
      })}
    </div>
  );
}

/** Messages that called me and are not seen yet: a tap goes to the oldest one. What comes onto the screen drops out by itself. */
export function MenJump({ chat, mine, start, go }: { chat: ChatApi; mine: (m: Msg) => boolean; start: number[]; go: (id: number) => Promise<void> }) {
  const [ids, setIds] = useState<number[]>([]);
  const done = useRef(new Set<number>());
  const [busy, setBusy] = useState(false);
  const code = useRef(chat.code);
  const from = chat.seenAtOpen;
  const fresh = [...new Set([...start, ...(from === null ? [] : chat.msgs.filter((m) => !m.pending && m.id > from && mine(m)).map((m) => m.id))])].sort((a, b) => a - b).join();
  useEffect(() => {
    if (code.current !== chat.code) { code.current = chat.code; done.current.clear(); setIds([]); }
    if (!chat.loaded || !fresh) return;
    setIds((l) => { const next = [...new Set([...l, ...fresh.split(',').map(Number)])].filter((x) => !done.current.has(x)).sort((a, b) => a - b); return next.join() === l.join() ? l : next; });
  }, [chat.code, chat.loaded, fresh]);
  const key = ids.join();
  useEffect(() => {
    if (!key) return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      const gone = key.split(',').map(Number).filter((id) => { const r = document.querySelector(`.cc-list [data-mid="${id}"]`)?.getBoundingClientRect(); return r && r.bottom > 60 && r.top < window.innerHeight - 130; });
      if (gone.length) { gone.forEach((x) => done.current.add(x)); setIds((l) => l.filter((x) => !gone.includes(x))); }
    };
    const t = window.setInterval(look, 700);
    return () => clearInterval(t);
  }, [key]);
  if (!ids.length) return null;
  return (
    <button type="button" className="men-jump" disabled={busy} aria-label={_tj("К сообщению, где тебя упомянули: {0}", ids.length)}
      onClick={async () => { const id = ids[0]; setBusy(true); await go(id); setBusy(false); done.current.add(id); setIds((l) => l.filter((x) => x !== id)); }}>@{ids.length > 1 && <em>{ids.length}</em>}</button>
  );
}
