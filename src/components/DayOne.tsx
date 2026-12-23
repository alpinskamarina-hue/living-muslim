// «Решение дня» on top of «Решить» (20.12.2026, шаг 4, макет /mnt/project-files/team-one утверждён Ильгизом).
// One group of cards (the most points, src/dayOne.ts), with its own buttons; «Не сегодня» puts it off until tomorrow,
// «Ещё одно решение» takes the next one; the rest waits folded in «Подождёт».
import { useState, type ReactNode } from 'react';
import { ONE_WHY, oneSnooze, oneSnoozeN, type OneCardLike, type OneGroup } from '../dayOne';
import { TeamFace } from './TeamFace';

const NOM: Record<string, string> = { khazin: 'Хазин', fb: 'Обращения', amin: 'Амин', muhtasib: 'Мухтасиб', safir: 'Сафир', hakim: 'Хаким', bashir: 'Башир', khabar: 'Хабар', katiba: 'Марьям Катиба', muallim: 'Муаллим', rashid: 'Рашид', kutubi: 'Кутуби', khadija: 'Хадиджа' };
const WORD: Record<string, [string, string, string]> = { fb: ['обращение', 'обращения', 'обращений'] };
const plural = (n: number, [a, b, c]: [string, string, string]) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };

export function DayOne<C extends OneCardLike>({ g, pos, total, render, onSkip, onNext }: { g: OneGroup<C> | undefined; pos: number; total: number; render: (c: C) => ReactNode; onSkip: () => void; onNext?: () => void }) {
  const [all, setAll] = useState(false);
  if (!g) return <div className="one-box done"><div className="one-h"><TeamFace id="khadija" size={22} /><b>Решение дня</b><span className="one-n">нет</span></div><p className="one-ctx">Сегодня решать нечего: отложенное вернётся завтра. Команда работает сама.</p></div>;
  const n = g.cards.length;
  const shown = all ? g.cards : g.cards.slice(0, 3);
  const put = oneSnoozeN(g.agent);
  return (
    <div className="one-box">
      <div className="one-h"><TeamFace id="khadija" size={22} /><b>Решение дня</b><span className="one-n">{pos <= total ? `${pos} из ${total}` : 'сверх плана'}</span></div>
      <h4 className="one-q"><TeamFace id={g.agent} size={20} />{NOM[g.agent] || g.agent}: {n} {plural(n, WORD[g.agent] ?? ['решение', 'решения', 'решений'])}</h4>
      <p className="one-ctx">Почему сейчас: {ONE_WHY[g.agent] || 'ждёт тебя'}{g.urgent ? ', есть срочное' : ''}{n > 1 ? `, ${n} в одной пачке` : ''}. Остальное подождёт или идёт само.</p>
      {put >= 3 && <p className="one-warn">Ты откладывал это {put} раза. Может, не нужно? Тогда нажми «Не надо» в карточке, и Хадиджа больше не принесёт.</p>}
      <div className="one-cards">{shown.map((c) => <div key={c.key}>{render(c)}</div>)}</div>
      {n > 3 && !all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать всю пачку: ещё {n - 3}</button>}
      <div className="kt-acts one-acts">
        <button type="button" onClick={() => { oneSnooze(g.agent); setAll(false); onSkip(); }}>Не сегодня</button>
        {onNext && <button type="button" onClick={() => { setAll(false); onNext(); }}>Ещё одно решение</button>}
      </div>
    </div>
  );
}
