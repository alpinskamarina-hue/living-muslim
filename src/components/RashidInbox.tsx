// Tasks from Рашид in the room of the one they are for (07.12.2026, mockup /mnt/project-files/rashid/tasks approved):
// Хаким (comes to Claude in the morning digest too), Хабар («Навыки») and Башир («Голос») with «Принять».
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { RS_DAT, RS_GEN, RS_ST, RS_TO, RS_WHERE, rashidLoad, rsFrom, rsTasksAdd, rsTasksFor, rsTasksPatch, type RashidState, type RsTask, type RsTo } from '../rashid';
import { rashidAccept } from '../rashidAccept';

const ago = (iso?: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'вчера' : `${d} дн назад`;
};

const faceOf = (from?: string): 'rashid' | 'hakim' | null => (from?.startsWith('chat:') ? null : from?.startsWith('hakim') ? 'hakim' : 'rashid');

/** A task an assistant prepared in «Спросить» at the owner's word: it goes only after «Поставить». */
export function TaskOffer({ task, from }: { task: { to: string; t: string }; from: string }) {
  const [st, setSt] = useState<'' | 'sent' | 'no' | 'dup'>('');
  const to = task.to as RsTo;
  if (!RS_TO[to]) return null;
  if (st === 'no') return <p className="her bs-mem">Задачу не ставлю.</p>;
  if (st) return <p className="her bs-mem">{st === 'dup' ? `Такая задача у ${RS_GEN[to]} уже есть.` : `✓ Ушло ${RS_DAT[to]}. Видно ${RS_WHERE[to]}.`}</p>;
  return (
    <div className="rsd-mem rsd-offer">
      <span>Задача для {RS_GEN[to]}: «{task.t}»</span>
      <span className="kt-acts">
        <button type="button" className="ghost-btn" onClick={async () => { try { const n = await rsTasksAdd([{ to, t: task.t, why: 'ты попросил в чате' }], from); setSt(n ? 'sent' : 'dup'); } catch { alert('Не сохранилось. Проверь, что Рашид нанят: задачи живут у него.'); } }}>Поставить</button>
        <button type="button" className="link-btn" onClick={() => setSt('no')}>Не надо</button>
      </span>
    </div>
  );
}

/** Tasks from Рашид inside the room of the one they are for (Хаким, Хабар, Башир). accept = «Принять» (Хабар, Башир). */
export function RashidInbox({ to, accept, note, onAccept }: { to: RsTo; accept?: boolean; note?: string; onAccept?: () => void }) {
  const [s, setS] = useState<RashidState | null>(null);
  const load = () => rashidLoad(1).then(setS).catch(() => setS(null));
  useEffect(() => { void load(); }, []);
  const list = rsTasksFor(s, to);
  if (!list.length) return null;
  const set = async (id: string, p: Partial<RsTask>) => { try { await rsTasksPatch({ [id]: p }); } catch { alert('Не сохранилось.'); } void load(); };
  return (
    <div className="rsd-inbox">
      <div className="hq-sec"><span>Задачи для {RS_GEN[to] ?? to}</span><i>{list.length}</i></div>
      {list.map((x) => (
        <div key={x.id} className={`rsd-task rsd-ts-${x.st}`}>
          <p>{faceOf(x.from) && <TeamFace id={faceOf(x.from)!} size={20} />} <span className={`rsd-st rsd-s-${x.st}`}>{RS_ST[x.st]}</span> <small>от: {rsFrom(x.from)} · {ago(x.sent || x.at)}</small></p>
          <p className="rsd-tt">{x.t}</p>
          {x.why && <small>Зачем: {x.why}</small>}
          {x.by && <small className="rsd-where">{x.by}</small>}
          <div className="kt-acts">
            {accept ? <>
              <button type="button" className="p" onClick={async () => { try { await rashidAccept(to, x.t); onAccept?.(); await set(x.id, { st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); } catch { alert('Не сохранилось.'); } }}>Принять</button>
              <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты отклонил' })}>Отклонить</button>
            </> : <>
              {x.st === 'ok' && <button type="button" onClick={() => set(x.id, { st: 'took', by: 'взял в работу' })}>Взял</button>}
              <button type="button" className="p" onClick={() => set(x.id, { st: 'done', by: 'отметил ты' })}>Сделано ✓</button>
            </>}
          </div>
        </div>
      ))}
      {note && <p className="tiny">{note}</p>}
    </div>
  );
}

