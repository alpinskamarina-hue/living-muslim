import { useState } from 'react';
import { blogHide, blogShow, type BComment } from '../hqBlog';

/** «Показать и ответить» / «Скрыть» under a comment that waits: in «Нужно от тебя» and on the screen of the article. */
export function CommentActs({ c, done }: { c: BComment; done: () => void }) {
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (f: () => Promise<string>) => {
    setBusy(true); setMsg('');
    const e = await f();
    setBusy(false);
    if (e) setMsg(e); else done();
  };
  return (
    <div className="hqb-acts">
      <textarea value={a} onChange={(e) => setA(e.target.value)} rows={2} maxLength={2000} aria-label="Твой ответ" placeholder="Твой ответ, если хочешь…" />
      <div className="need-b">
        <button type="button" className="p" disabled={busy} onClick={() => void run(() => blogShow(c, a))}>{busy ? '…' : a.trim() ? 'Показать и ответить' : 'Показать'}</button>
        <button type="button" disabled={busy} onClick={() => void run(() => blogHide(c))}>Скрыть</button>
      </div>
      {msg && <p className="need-msg" role="status">{msg}</p>}
    </div>
  );
}

const when = (at: string) => new Date(at).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export function CommentText({ c, tag }: { c: BComment; tag?: string }) {
  return <div className="hqb-c"><small><b>{c.name || 'Читатель'}</b> · {when(c.at)}{c.parent && !c.team ? ' · ответ другому читателю' : ''}{tag && <em>{tag}</em>}</small><p>{c.body}</p></div>;
}
