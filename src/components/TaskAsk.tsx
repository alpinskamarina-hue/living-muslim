// «Ждёт тебя» on a task card (14.12.2026, mockup /mnt/project-files/katiba-news-ask approved by Ильгиз «Утверждаю»).
// Until now a task that waited for the owner's «давай» showed «Claude делает» for days, with no buttons. Now Claude (or
// Хаким) puts a question on the card through the hidden line on GitHub (api/_task_pr.js), the card turns gold, and the
// owner answers by a button or in his own words. The answer is saved on the task; Хаким gives it to Claude in the next
// review (07:37 or 18:07, api/_rashid_tasks.js claudeTasks). «Не надо» closes the task at once.
import { useState } from 'react';
import { rsTasksPatch, type RsTask } from '../rashid';
import { tkAskNo, tkAskOpts, tkAsking, tkDueAnswer, tkReviewAt } from '../teamTasks';

export function AskBlock({ x, reload, mini }: { x: RsTask; reload: () => void; mini?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<string | null>(null);
  const [done, setDone] = useState('');
  const a = x.ask;
  if (!a) return null;
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  if (!tkAsking(x)) {
    if (!a.ans || mini) return null;
    return <span className="tk-ans" onClick={stop}><b>Ты:</b> {a.ans}{done && <em className="tka-done"> · {done}</em>}</span>;
  }
  const answer = async (ans: string) => {
    const t = ans.trim().slice(0, 1000);
    if (!t) return;
    setBusy(true);
    const iso = new Date().toISOString();
    const no = tkAskNo(t);
    // «Готово = проверено» (20.12.2026): Хадиджа's card about a late task changes the task itself, not a question to Claude.
    if (a.kind === 'due') {
      try { const p = tkDueAnswer(x, t); await rsTasksPatch({ [x.id]: p }); setDone(p.st === 'no' ? 'задача снята' : p.to && p.to !== x.to ? 'отдано' : 'срок продлён'); } catch { alert('Не сохранилось.'); }
      setBusy(false); setOwn(null); reload(); return;
    }
    try {
      await rsTasksPatch({ [x.id]: { ask: { ...a, ans: t, ans_at: iso }, ...(no ? { st: 'no', by: 'ты: не надо' } : { code: true }) } });
      setDone(no ? 'задача закрыта' : `${tkReviewAt({ ...x, ask: { ...a, ans: t, ans_at: iso } }).t.replace(/^У Claude · /, 'Claude ')}`);
    } catch { alert('Не сохранилось.'); }
    setBusy(false); setOwn(null); reload();
  };
  return (
    <div className="tka" onClick={stop}>
      <p className="tka-q"><small>❓ Вопрос к тебе · {a.by || 'Claude'}</small>{a.q}</p>
      {a.url && !mini && <a className="tka-gh" href={a.url} target="_blank" rel="noreferrer">Подробнее (макет, описание) ›</a>}
      {own === null ? (
        <div className="kt-acts tk-acts">
          {tkAskOpts(x).map((o, i) => <button key={o} type="button" className={i === 0 ? 'p' : ''} disabled={busy} onClick={() => void answer(o)}>{o}</button>)}
          {!mini && <button type="button" className="link-btn" disabled={busy} onClick={() => setOwn('')}>Ответить своими словами</button>}
        </div>
      ) : (
        <div className="tk-new">
          <textarea rows={2} maxLength={1000} value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Твой ответ Claude, как есть" autoFocus />
          <div className="kt-acts tk-acts">
            <button type="button" className="p" disabled={busy || !own.trim()} onClick={() => void answer(own)}>Отправить</button>
            <button type="button" className="link-btn" onClick={() => setOwn(null)}>Отмена</button>
          </div>
        </div>
      )}
    </div>
  );
}
