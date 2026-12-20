// «Руки помощникам» (20.12.2026): the steps under a task and the «Применить» card of «Решить» (small, in the main chunk;
// the «Руки» tab itself is components/TeamHands.tsx).
import { useState } from 'react';
import { handsOp, type TeamAct, type TaskStep } from '../hands';

const NET: Record<string, string> = { tg: 'Telegram', yt: 'YouTube', ig: 'Instagram', fb: 'Facebook' };

/** The steps an assistant did for a task, under its answer. */
export function TaskSteps({ steps }: { steps?: TaskStep[] }) {
  if (!steps?.length) return null;
  return (
    <ol className="hnd-steps">
      {steps.map((s, i) => <li key={i} className={s.ok ? (s.wait ? 'w' : 'ok') : 'no'}><span>{s.t}</span><small>{s.ok ? (s.wait ? 'ждёт твоего «Применить»' : s.act ? 'сам, можно откатить' : 'проверка') : 'не получилось'}</small></li>)}
    </ol>
  );
}

/** «Решить»: a change of a published post, «было / стало», «Применить» / «Не надо». */
export function HandsApplyCard({ a, reload }: { a: TeamAct; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; link?: string; text?: string } | null>(null);
  const go = async (act: 'apply' | 'no') => {
    setBusy(true);
    const r = await handsOp({ act, id: a.id });
    setBusy(false);
    if (r.manual) { setMsg({ t: r.manual, link: r.link, text: a.data.text }); return; }
    if (r.error) { setMsg({ t: r.text ? `Не получилось: ${r.text}` : 'Не получилось, попробуй ещё раз.' }); return; }
    setMsg({ t: act === 'apply' ? `Готово: пост поправлен в ${NET[a.data.net || ''] || 'сети'}.` : 'Хорошо, не меняю.', link: r.link });
    setTimeout(reload, 1500);
  };
  return (
    <div className="hnd-apply">
      <p className="hnd-apply-h"><b>{a.data.topic ? `«${a.data.topic}»` : 'Вышедший пост'}</b> · {NET[a.data.net || ''] || a.data.net}{a.data.link && <> · <a href={a.data.link} target="_blank" rel="noreferrer">открыть</a></>}</p>
      {a.data.why && <p className="tiny">{a.data.why}</p>}
      <div className="hnd-diff">
        <p className="hnd-was">{a.data.before || '—'}</p>
        <p className="hnd-now">{a.data.title ? `${a.data.title}\n\n` : ''}{a.data.text}</p>
      </div>
      {msg ? (
        <div className="hnd-msg">
          <p>{msg.t}</p>
          {msg.text && <button type="button" className="link-btn" onClick={() => void navigator.clipboard?.writeText(msg.text || '')}>Скопировать новый текст</button>}
          {msg.link && <a href={msg.link} target="_blank" rel="noreferrer">Открыть пост ›</a>}
        </div>
      ) : (
        <div className="hnd-acts">
          <button type="button" className="hnd-p" disabled={busy} onClick={() => void go('apply')}>{busy ? 'Применяю…' : 'Применить'}</button>
          <button type="button" disabled={busy} onClick={() => void go('no')}>Не надо</button>
        </div>
      )}
    </div>
  );
}

