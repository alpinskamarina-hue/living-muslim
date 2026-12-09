// One look for every long job (09.12.2026): «Точно %» (green bar or ring) when we really count bytes/pages/items,
// «≈» (gold striped bar) when only the usual time is known, and «Этапы» (ticks) when an AI is thinking.
import { useEffect, useRef, useState } from 'react';
import { _t, isEn } from '../i18n';

export const mb = (b: number) => (b <= 0 ? '0' : b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace('.', isEn ? '.' : ',')} ${_t("МБ")}` : `${Math.max(1, Math.round(b / 1024))} ${_t("КБ")}`);

const secs = (s: number) => (s < 60 ? _t("{0} с", Math.max(1, Math.round(s))) : _t("{0} мин {1} с", Math.floor(s / 60), Math.round(s % 60)));

/** Time left from the speed so far; shown only once it is steady (after 1.5 s and 3%). */
export function useEta(frac: number | null): string {
  const t0 = useRef(0);
  if (frac == null || frac <= 0) t0.current = 0;
  else if (!t0.current) t0.current = performance.now();
  if (frac == null || frac <= 0.03 || frac >= 1 || !t0.current) return '';
  const el = (performance.now() - t0.current) / 1000;
  if (el < 1.5) return '';
  return _t("ещё ~{0}", secs((el / frac) * (1 - frac)));
}

/** Seconds since `on` became true (for «идёт 9 с»). */
export function useElapsed(on: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) { setN(0); return; }
    const t = Date.now();
    const id = setInterval(() => setN(Math.round((Date.now() - t) / 1000)), 1000);
    return () => clearInterval(id);
  }, [on]);
  return n;
}
export const elapsedText = (s: number) => _t("идёт {0}", secs(s));

/** Green bar with the percent on the right. `est` = gold striped «≈» bar (time-based guess, never past 90%). */
export function ProgBar({ frac, left, est, cls }: { frac: number; left?: string; est?: boolean; cls?: string }) {
  const f = Math.max(0, Math.min(est ? 0.9 : 1, frac));
  const pct = Math.round(f * 100);
  return (
    <div className={`prg${est ? ' est' : ''}${cls ? ` ${cls}` : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div className="prg-bar"><i style={{ width: `${pct}%` }} /></div>
      <div className="prg-l"><span>{left}</span><b>{est ? '≈ ' : ''}{pct}%</b></div>
    </div>
  );
}

/** Round ring with the percent inside (on photos/videos/covers while they load). */
export function ProgRing({ frac, size = 56, onCancel }: { frac: number; size?: number; onCancel?: () => void }) {
  const pct = Math.round(Math.max(0, Math.min(1, frac)) * 100);
  return (
    <span className="prg-ring" style={{ width: size, height: size, ['--p' as string]: `${pct}%` }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span>{pct}%</span>
      {onCancel && <button type="button" className="prg-x" onClick={onCancel} aria-label={_t("Отменить")}>✕</button>}
    </span>
  );
}

/** Steps with ticks: done ✓, the current one spins, the rest wait. `sub` = small line under a step. */
export function ProgSteps({ steps, now, sub, foot }: { steps: string[]; now: number; sub?: Partial<Record<number, string>>; foot?: React.ReactNode }) {
  return (
    <div className="prg-steps" aria-live="polite">
      {steps.map((s, i) => (
        <div key={i} className={`prg-st ${i < now ? 'ok' : i === now ? 'now' : 'no'}`}>
          <span className="d" aria-hidden="true">{i < now ? '✓' : ''}</span>
          <div>{i === now ? <b>{s}</b> : s}{sub?.[i] && <small>{sub[i]}</small>}</div>
        </div>
      ))}
      {foot && <div className="prg-foot">{foot}</div>}
    </div>
  );
}
