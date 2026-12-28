// Шаг 5 «Журнал запусков» и «История задачи» (20.12.2026, макет /mnt/project-files/team-runs/mockup.png, экраны 2, 3, 5).
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { RUN_NAME, logLine, runColor, runHm, runName, runNote, runSec, runSort, runStreak, runsLoad, runAgent, type RunPart, type RunsData } from '../teamRuns';
import { rsTaskLog, rsTasksAdd, rsTasksPatch, type RsLog, type RsTask } from '../rashid';
import { GUARDS, PAUSABLE, pauseLoad, pauseSet } from '../teamPause';
import type { AgentId } from '../hq';
import type { Inc } from './AdminHakim';
import { tkHours } from '../teamTasks';

type View = 'now' | 'day' | 'err';

/** Хаким → «Расписание»: кто работал, сколько и чем кончилось. */
export function HakimRuns() {
  const [d, setD] = useState<RunsData | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [v, setV] = useState<View>('now');
  const load = () => { setErr(''); runsLoad(24).then(setD).catch((e) => { setD(null); setErr(e instanceof Error && e.message === 'nosql' ? 'nosql' : 'net'); }); };
  useEffect(load, []);
  if (d === undefined) return <p className="tiny">Открываю журнал…</p>;
  if (!d) return <p className="tiny">{err === 'nosql' ? 'Журнал запусков включится, когда запустим SQL шага 5 (team-runs.sql).' : 'Не получилось открыть журнал. Попробуй ещё раз.'} <button type="button" className="link-btn" onClick={load}>↻</button></p>;
  const parts = runSort(d.parts);
  if (!parts.length) return <p className="tiny">Записей ещё нет: первая появится через минуту после SQL.</p>;
  const bad = parts.filter((p) => runColor(p) === 'bad');
  const slow = parts.filter((p) => runColor(p) === 'slow');
  const errs = parts.filter((p) => p.err > 0).sort((a, b) => String(b.err_at).localeCompare(String(a.err_at)));
  const last = d.runs[0];
  const avg = d.runs.length ? d.runs.reduce((s, r) => s + r.ms, 0) / d.runs.length : 0;
  return (
    <div className="tmr">
      <div className="tmr-top">
        <span className={`tmr-dot ${bad.length ? 'bad' : slow.length ? 'slow' : 'ok'}`} />
        <span><b>{bad.length ? `Ошибка: ${bad.map((p) => runName(p.name)).join(', ')}` : slow.length ? `Долго: ${slow.map((p) => runName(p.name)).join(', ')}` : 'Все работают'}</b>
          <small>{last ? `Последняя минута ${runHm(last.at)} · вся заняла ${runSec(last.ms)}, обычно ${runSec(avg)}` : ''}</small></span>
      </div>
      <div className="hk-tabs">
        <button type="button" aria-pressed={v === 'now'} onClick={() => setV('now')}>Сейчас</button>
        <button type="button" aria-pressed={v === 'day'} onClick={() => setV('day')}>Сутки</button>
        <button type="button" aria-pressed={v === 'err'} onClick={() => setV('err')}>Ошибки{errs.length > 0 && <em>{errs.length}</em>}</button>
      </div>
      {v === 'now' && <div className="tmr-list">{parts.map((p) => <NowRow key={p.name} p={p} />)}</div>}
      {v === 'day' && (
        <div className="tmr-list">
          <p className="tiny">За {d.hours} ч: сколько раз запускался, сколько ошибок, обычное время. Полоска: последние запуски, слева новые.</p>
          {parts.map((p) => (
            <div key={p.name} className="tmr-row">
              <Face name={p.name} />
              <span className="tmr-t"><b>{runName(p.name)}</b><small>{p.n} запусков · {p.err ? `ошибок ${p.err}` : 'без ошибок'} · обычно {runSec(p.avg)}, дольше всего {runSec(p.max)}</small>
                <i className="tmr-tail">{(p.tail || []).slice(0, 60).map((ok, i) => <u key={i} className={ok ? '' : 'bad'} />)}</i></span>
            </div>
          ))}
        </div>
      )}
      {v === 'err' && (
        <div className="tmr-list">
          {!errs.length && <p className="tiny">За сутки ошибок не было.</p>}
          {errs.map((p) => (
            <div key={p.name} className="tmr-row">
              <Face name={p.name} />
              <span className="tmr-t"><b>{runName(p.name)}</b><small>{p.err_at ? `${runHm(p.err_at)} · ` : ''}{runNote(p.err_note) || 'ошибка'}</small>
                <small>{p.err} из {p.n} за сутки{runStreak(p) ? ` · сейчас ${runStreak(p)} подряд` : p.last?.ok ? ' · сейчас работает ✓' : ''}</small></span>
            </div>
          ))}
        </div>
      )}
      <p className="tiny">3 ошибки подряд у одного помощника → карточка Хакима в «Решить», как при сбое сайта. Прошло само → карточка закроется. Журнал хранится 7 дней.</p>
    </div>
  );
}

function Face({ name }: { name: string }) {
  const a = runAgent(name);
  return a ? <TeamFace id={a} size={30} /> : <span className="tmr-sys">⚙</span>;
}

function NowRow({ p }: { p: RunPart }) {
  const c = runColor(p);
  const n = runStreak(p);
  return (
    <div className={`tmr-row ${c}`}>
      <Face name={p.name} />
      <span className="tmr-t"><b>{runName(p.name)}</b><small>{runHm(p.last.at)} · {c === 'slow' ? `долго: ${runSec(p.last.ms)} (обычно ${runSec(p.avg)})` : runNote(p.last.note) || (c === 'bad' ? 'ошибка' : 'ничего не нужно')}{c === 'bad' && n > 1 ? `, ${n} раза подряд` : ''}</small></span>
      <span className={`tmr-r ${c}`}>{c === 'bad' ? 'ошибка' : c === 'slow' ? runSec(p.last.ms) : `${runSec(p.last.ms)} ✓`}</span>
    </div>
  );
}

/** On Хаким's incident «X не работает 3 раза подряд» (key run:<part>): «Отдать Claude» and «Пауза». */
export function RunIncActs({ i, reload }: { i: Inc; reload: () => void }) {
  const part = i.k.slice(4);
  const agent = (i.info?.agent || runAgent(part)) as AgentId | '';
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  const claude = async () => {
    setBusy('c');
    try {
      const t = `${runName(part)} падает 3 раза подряд в запуске каждую минуту: ${runNote(i.info?.sample) || i.title}. Найди причину и почини.`;
      const [x] = await rsTasksAdd([{ to: 'hakim', t, why: `Журнал запусков (Хаким → «Расписание»), с ${runHm(i.opened)}.` }], 'hakim:runs');
      if (x) await rsTasksPatch({ [x.id]: { st: 'took', code: true, by: 'ты отдал Claude через Хакима' } });
      setDone(`Отдано Claude: возьмёт в ближайшую проверку (каждый час, ${tkHours()}), потом тестовая ссылка.`);
    } catch { setDone('Не получилось, попробуй ещё раз.'); }
    setBusy(''); reload();
  };
  const pause = async () => {
    if (!agent) return;
    setBusy('p');
    try {
      const cur = await pauseLoad().catch(() => null);
      await pauseSet(agent, { mode: 'pause', until: new Date(Date.now() + 86400000).toISOString(), at: new Date().toISOString(), by: 'owner' }, `Пауза ${runName(part)} на сутки: не запускается`, cur);
      setDone(`${RUN_NAME[part]?.[0] || part} на паузе до завтра. Снять можно в комнате.`);
    } catch { setDone('Пауза не сохранилась, попробуй ещё раз.'); }
    setBusy(''); reload();
  };
  const canPause = agent && PAUSABLE.has(agent) && !GUARDS.has(agent);
  return (
    <div className="kt-acts tmr-acts">
      <button type="button" className="p" disabled={!!busy} onClick={() => void claude()}>{busy === 'c' ? 'Отдаю…' : 'Отдать Claude'}</button>
      {canPause && <button type="button" disabled={!!busy} onClick={() => void pause()}>{busy === 'p' ? 'Ставлю…' : `Пауза: ${runName(part)}`}</button>}
      {done && <p className="tiny">{done}</p>}
    </div>
  );
}

/** «История» на карточке задачи: кто, когда и что поменял (lm_team_task_log, 30 дней). */
export function TaskHistory({ x }: { x: RsTask }) {
  const [l, setL] = useState<RsLog[] | null | undefined>(undefined);
  useEffect(() => { void rsTaskLog(x.id).then(setL); }, [x.id]);
  if (l === undefined) return null;
  if (!l || !l.length) return null;
  const rows = [...l].reverse();
  return (
    <>
      <div className="hq-sec"><span>История</span><i>{l.length}</i></div>
      <div className="tk-path tmr-hist">
        {rows.map((r, i) => {
          const s = logLine(r);
          return <p key={i} className={i === rows.length - 1 ? 'now' : ''}><b>{s.who}</b> {s.t}{s.sub && <span> · {s.sub}</span>}<small>{runHm(r.at)} · {new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short' }).format(new Date(r.at))}</small></p>;
        })}
      </div>
    </>
  );
}
