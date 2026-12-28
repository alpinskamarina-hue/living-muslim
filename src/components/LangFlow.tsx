// The step strip of «Занятие на сегодня» (05.12.2026): done steps ticked, the current one framed, a bar on top.
import { Ic } from './LIcon';

export type FlowStep = { id: string; t: string };

export function LessonSteps({ steps, at }: { steps: FlowStep[]; at: string }) {
  const i = Math.max(0, steps.findIndex((s) => s.id === at));
  return (
    <div className="lflow" aria-label="steps">
      <div className="bar"><i style={{ width: `${((i + 0.5) / steps.length) * 100}%` }} /></div>
      <ol>
        {steps.map((s, k) => (
          <li key={s.id} data-st={k < i ? 'done' : k === i ? 'now' : undefined}>
            <span className="n">{k < i ? <Ic e="✓" /> : k + 1}</span>{s.t}
          </li>
        ))}
      </ol>
    </div>
  );
}
