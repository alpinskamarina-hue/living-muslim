// «Идёт сейчас» в шапке Штаба (09.12.2026, шаг 3 прогресса, макет /mnt/project-files/progress-bars утверждён):
// every background job in one place. Сафир снимает ролик (≈ by the usual time), Кутуби раскладывает книги (X из N),
// Claude пишет код по задаче (Взял → Пишет код → Тестовая → На сайте). A job that ends leaves the list; a push comes.
import { useState, type ReactNode } from 'react';
import { TeamFace } from './TeamFace';
import { ProgBar } from './Prog';
import { SfShoot } from './SafirPost';
import { useRuns } from '../hqRun';
import { tkAll, tkLater, tkReviewAt } from '../teamTasks';
import type { SafirState } from '../safir';
import type { RashidState, RsTask } from '../rashid';

export interface Run { key: string; agent: string; t: string; sub?: string; node?: ReactNode; open: [string, string?] }

const STEPS = ['Взял', 'Пишет код', 'Тестовая', 'На сайте'];
/** A task given to Claude: running while it writes the code or the site is being rebuilt. */
export function claudeStep(x: RsTask): number | null {
  if (tkLater(x) || (x.st !== 'ok' && x.st !== 'took')) return null;
  if (x.pr?.st === 'build') return 1;
  if (x.pr?.st === 'merged') return 3;
  if (!x.pr && x.code && tkReviewAt(x).now) return 1;
  return null;
}
function TaskStrip({ now }: { now: number }) {
  return <div className="hqr-strip">{STEPS.map((s, i) => <span key={s} className={i < now ? 'ok' : i === now ? 'now' : ''}>{i < now ? '✓ ' : i === now ? '● ' : '○ '}{s}</span>)}</div>;
}

/** Server jobs from the loaded data (polled every 30 s while there are any). */
export function serverRuns(safir: SafirState | null, rashid: RashidState | null): Run[] {
  const out: Run[] = [];
  for (const x of safir?.items ?? []) {
    if (x.status === 'shoot') out.push({ key: `sf${x.id}`, agent: 'safir', t: `Сафир снимает ролик «${x.topic}»`, node: <SfShoot x={x} brief />, open: ['safir'] });
    else if (x.status === 'todo') out.push({ key: `sft${x.id}`, agent: 'safir', t: `Сафир пишет «${x.topic}»`, sub: 'текст и картинка, обычно несколько минут', open: ['safir'] });
    else if (x.media?.mix === 'todo') out.push({ key: `sfm${x.id}`, agent: 'safir', t: `Сафир накладывает звук и титры`, sub: `«${x.topic}», обычно до минуты`, open: ['safir'] });
  }
  for (const x of tkAll(rashid)) {
    const n = claudeStep(x);
    if (n == null) continue;
    out.push({ key: `tk${x.id}`, agent: x.to, t: `Задача «${x.t}»`, sub: n === 3 ? 'Выкладываю на сайт, пара минут' : 'Claude пишет код, потом пришлёт тестовую ссылку', node: <TaskStrip now={n} />, open: [x.to, 'tasks'] });
  }
  return out;
}

export function HqRuns({ server, openRoom }: { server: Run[]; openRoom: (id: string, v?: string) => void }) {
  const local = useRuns();
  const [open, setOpen] = useState(false);
  const runs: Run[] = [
    ...local.map((r) => ({ key: r.id, agent: r.agent, t: r.t, sub: r.sub, open: [r.agent] as [string], node: r.of ? <ProgBar frac={(r.n ?? 0) / r.of} left={`${r.n ?? 0} из ${r.of} книг`} /> : undefined })),
    ...server,
  ];
  if (!runs.length) return null;
  return (
    <>
      <button type="button" className="hqr-pill" onClick={() => setOpen(true)}>
        <i className="hqr-dot" aria-hidden="true" /><b>Идёт {runs.length}</b><span>{runs[0].t}</span><em aria-hidden="true">›</em>
      </button>
      {open && (
        <div className="tpz-wrap" role="dialog" aria-modal="true" aria-label="Идёт сейчас">
          <button type="button" className="tpz-shade" aria-label="Закрыть" onClick={() => setOpen(false)} />
          <div className="tpz-sheet hqr-sheet">
            <i className="tpz-grab" />
            <div className="hqr-h"><b>Идёт сейчас</b><small>можно уйти с экрана, дела идут сами</small></div>
            {runs.map((r) => (
              <div key={r.key} className="hqr-row">
                <button type="button" className="hqr-top" onClick={() => { setOpen(false); openRoom(r.open[0], r.open[1]); }}>
                  <TeamFace id={r.agent} size={34} />
                  <span><b>{r.t}</b>{r.sub && <small>{r.sub}</small>}</span>
                  <em aria-hidden="true">›</em>
                </button>
                {r.node}
              </div>
            ))}
            <p className="tiny">Когда дело закончится, строка уйдёт, а придёт пуш.</p>
          </div>
        </div>
      )}
    </>
  );
}
