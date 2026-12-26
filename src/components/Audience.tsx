// Whom to tell (26.12.2026, Ильгиз): «Всему миру» first and already chosen, then one's own circles.
// Shared by «Поделиться» (ShareSheet.tsx) and «Новый пост» (PostCompose.tsx).
import { useEffect, useState, type ReactNode } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, isEn } from '../i18n';
import { plural } from '../dates';
import { meRpc } from '../cloud';

const COLORS = ['#3a5c96', '#7a479c', '#2f7f7a', '#b07b22', '#b04f5a', '#1f7a4d'];
export const colorOf = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

/** How many people are in my circles, by code; filled while a sheet is open. */
const counts = new Map<string, number>();
export function useCircleSubs(codes: string[]): (code: string) => string {
  const [, tick] = useState(0);
  const key = codes.join();
  useEffect(() => {
    let on = true;
    codes.filter((c) => !counts.has(c)).slice(0, 20).forEach((c) => void meRpc<{ members?: unknown[] } | null>('lm_state', { p_code: c }).then((s) => { if (s?.members) { counts.set(c, s.members.length); if (on) tick((x) => x + 1); } }, () => {}));
    return () => { on = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (code) => { const n = counts.get(code); return n === 1 ? _t("круг · пока только ты") : n ? _t("круг · {0}", `${n} ${isEn ? _t("человека") : plural(n, "человек", "человека", "человек")}`) : _t("твой круг"); };
}

/** The big first row. */
export function WorldRow({ on, sub, onFlip }: { on: boolean; sub: string; onFlip: () => void }) {
  return (
    <button type="button" className="aud-world" role="checkbox" aria-checked={on} onClick={onFlip}>
      <i><Ic e="globe" /></i><span><b>{_t("Всему миру")}</b><small>{sub}</small></span><em>{on && <Ic e="check" />}</em>
    </button>
  );
}
export function AudRow({ on, name, sub, color, url, onFlip }: { on: boolean; name: string; sub: ReactNode; color: string; url?: string; onFlip: () => void }) {
  return (
    <button type="button" className="soc-to" role="checkbox" aria-checked={on} onClick={onFlip}>
      {url ? <img src={url} alt="" /> : <i style={{ background: color }}>{name.trim().charAt(0).toUpperCase()}</i>}
      <span><b>{name}</b><small>{sub}</small></span>
      <em>{on && <Ic e="check" />}</em>
    </button>
  );
}

/** The button says who will get it: «Рассказать миру и 1 кругу», «Отправить в круг «Братья»». */
export function audLabel(world: boolean, circles: string[], people: string[] = []): string {
  const c = circles.length, n = c + people.length;
  if (world) return !n ? _t("Рассказать миру") : !people.length ? (isEn ? `Tell the world and ${c} ${c === 1 ? 'circle' : 'circles'}` : `Рассказать миру и ${c} ${plural(c, 'кругу', 'кругам', 'кругам')}`) : _tj("Рассказать миру и ещё {0}", n);
  if (!n) return _t("Выбери, кому показать");
  if (n === 1) return c ? _tj("Отправить в круг «{0}»", circles[0]) : _tj("Отправить: {0}", people[0]);
  return !people.length ? (isEn ? `Send to ${c} circles` : `Отправить в ${c} ${plural(c, 'круг', 'круга', 'кругов')}`) : _tj("Отправить · {0}", n);
}
