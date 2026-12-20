// «Руки помощникам» (20.12.2026): the steps under a task and the «Применить» card of «Решить» (small, in the main chunk;
// the «Руки» tab itself is components/TeamHands.tsx).
import { useState } from 'react';
import { handsOp, sfAutoAt, type TeamAct, type TaskStep, type HandsCfg } from '../hands';
import { safirAct, type SafirState } from '../safir';
import { TeamFace } from './TeamFace';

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


/** «Выйдет само» for Сафир (шаг 2 «Доверие», 20.12.2026): his Telegram posts that go out by themselves in the next
 *  12 hours, each with «Остановить» (it then waits for the owner's «Опубликовать» as before). */
export function SafirAutoOut({ s, cfg, reload }: { s: SafirState | null; cfg: HandsCfg | null | undefined; reload: () => void }) {
  const [busy, setBusy] = useState(0);
  const now = Date.now();
  const rows = (s?.cfg?.hired ? s.items : [])
    .map((x) => ({ x, at: x.status === 'sched' && x.kind === 'tg' && x.script?.auto ? Date.parse(x.at || '') : sfAutoAt(x, cfg, now) }))
    .filter((r) => r.at && r.at < now + 12 * 3600000 && r.at > now - 10 * 60000)
    .sort((a, b) => a.at - b.at);
  if (!rows.length) return null;
  const stop = async (id: number, sched: boolean) => {
    setBusy(id);
    const tr = cfg?.trust || {};
    await handsOp({ act: 'set', cfg: { trust: { ...tr, stop_ids: [...(tr.stop_ids || []), id].slice(-60) } } });
    if (sched) await safirAct(id, 'back').catch(() => null);
    setBusy(0); reload();
  };
  return (
    <div className="hq-dec">
      <div className="hq-dec-h"><TeamFace id="safir" size={22} /><b>Сафир · выйдет само</b><span className="hq-tag look">{rows.length}</span></div>
      {rows.map(({ x, at }) => (
        <div key={x.id} className="hnd-soon">
          <span className="hnd-tm">{new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' })}</span>
          <span><b>Telegram: «{x.topic}»</b><small>из плана недели · без тебя, если не остановишь</small></span>
          <button type="button" className="hnd-stop" disabled={busy === x.id} onClick={() => void stop(x.id, x.status === 'sched')}>{busy === x.id ? '…' : 'Остановить'}</button>
        </div>
      ))}
    </div>
  );
}
