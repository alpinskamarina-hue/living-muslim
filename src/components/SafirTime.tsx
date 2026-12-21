// Any time for a Сафир post (21.12.2026, Ильгиз: «сейчас всего 5 промежутков, сделай, чтобы можно было выбрать любое время»).
// Two plain dropdowns, hours 00–23 and minutes every 5, so the choice is obvious on a laptop and a phone alike
// (the native time field looked like one more fixed chip and its picker differs per browser).
const H = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const M = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

export function TimePick({ value, onChange, label = 'Любое время', on }: { value: string; onChange: (t: string) => void; label?: string; on?: boolean }) {
  const [h0, m0] = (value || '19:00').split(':');
  const h = H.includes(h0) ? h0 : '19';
  const mins = M.includes(m0) ? M : [...M, m0].sort();
  return (
    <span className={`sft-pick${on ? ' on' : ''}`} role="group" aria-label={label}>
      <small>{label}</small>
      <select value={h} aria-label="Часы" onChange={(e) => onChange(`${e.target.value}:${m0 || '00'}`)}>{H.map((x) => <option key={x} value={x}>{x}</option>)}</select>
      <b>:</b>
      <select value={m0 || '00'} aria-label="Минуты" onChange={(e) => onChange(`${h}:${e.target.value}`)}>{mins.map((x) => <option key={x} value={x}>{x}</option>)}</select>
    </span>
  );
}
