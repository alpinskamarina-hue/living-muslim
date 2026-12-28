// Шаг 7 плана помощников (20.12.2026, макет /mnt/project-files/team-ship): the cards of «Решить» after «Выложить»
// (Хаким checked the site, «Откатить сайт») and the weekly card of Claude's old pull requests («Старые заготовки»). Server: api/_ship.js.
import { useState } from 'react';
import type { ShipWatch, StalePr } from './AdminHakim';
import { rsTaskShip, siteShip } from '../rashid';
import { tkWhen } from '../teamTasks';

const ago = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86400000));
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');

/** A ship that broke something: «Откатить сайт» / «Оставить, пусть чинит». */
export function ShipBadCard({ w, reload }: { w: ShipWatch; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const act = async (a: 'rollback' | 'keep') => {
    setBusy(true);
    const r = await siteShip(a);
    setBusy(false);
    if (r.error) { setMsg(a === 'rollback' ? 'Откатить не получилось. Напиши Claude «откати сайт».' : 'Не сохранилось, попробуй ещё раз.'); return; }
    reload();
  };
  return (
    <div className="shp-card">
      <p className="shp-t">После выкладки в {hm(w.at)} что-то не так</p>
      <ul className="shp-l">{(w.lines || []).map((l) => <li key={l}>{l}</li>)}</ul>
      <small className="shp-s">До выкладки этого не было. Откат вернёт сайт, каким он был до {hm(w.at)}. Задачи останутся у Claude, он поправит на ближайшем разборе.</small>
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy} onClick={() => void act('rollback')}>{busy ? 'Минуту…' : 'Откатить сайт'}</button>
        <button type="button" disabled={busy} onClick={() => void act('keep')}>Оставить, пусть чинит</button>
      </div>
      {msg && <p className="tk-where bad">{msg}</p>}
    </div>
  );
}

/** A quiet line under «Сделали сами»: the last ship was checked. */
export function shipDone(w?: ShipWatch): string[] {
  if (!w || !w.chk || Date.now() - Date.parse(w.chk) > 86400000) return [];
  if (w.st === 'ok') return [`Хаким проверил сайт после выкладки в ${hm(w.at)}: всё открывается`];
  if (w.st === 'rolled') return [`сайт откачен в ${hm(w.rolled)}`];
  return [];
}

/** Can be shipped now: it fits today's site. The rest needs Claude first. */
export const staleOk = (x: StalePr) => !x.conf && !(x.prep && !x.ready);
/** With Claude now: nothing for the owner to do. */
export const stalePrepping = (x: StalePr) => !!x.prep && !x.ready;
const at = (iso?: string) => tkWhen(iso).replace(/^(сегодня|вчера) /, '$1 в ');
const days = (iso: string) => { const n = ago(iso), a = n % 10, b = n % 100; return `${n} ${a === 1 && b !== 11 ? 'день' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'дня' : 'дней'}`; };

/** Once a week: Claude's pull requests older than 7 days (28.12.2026, макет stale-pr-button): a tick only on what can be
 * shipped; what no longer fits the site goes to Claude by «Подготовить» and comes back by itself (api/_ship.js). */
export function StalePrCard({ xs, reload }: { xs: StalePr[]; reload: () => void }) {
  const [on, setOn] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<[string, 'bad' | 'me'] | null>(null);
  const can = xs.filter(staleOk), doing = xs.filter(stalePrepping), need = xs.filter((x) => !staleOk(x) && !stalePrepping(x));
  const sel = on.filter((n) => can.some((x) => x.n === n));
  const name = (n: number) => `«${xs.find((x) => x.n === n)?.t ?? `#${n}`}»`;
  const flip = (n: number) => setOn((v) => (v.includes(n) ? v.filter((x) => x !== n) : [...v, n]));
  const shipIt = async () => {
    setBusy(true); setMsg(null);
    const r = await rsTaskShip(sel);
    setBusy(false);
    if (r.error) { setMsg([r.error === 'notoken' ? 'Ключ GitHub не задан, напиши Claude «выложи».' : 'Не получилось выложить, попробуй через минуту.', 'bad']); return; }
    if (r.failed?.length) setMsg([r.failed.map((f) => `${name(f.n)}: ${f.why}.`).join(' '), r.failed.every((f) => f.prep) ? 'me' : 'bad']);
    setOn([]); reload();
  };
  const act = async (a: 'prep' | 'close', prs: number[]) => {
    setBusy(true); setMsg(null);
    const r = await siteShip(a, prs);
    setBusy(false);
    if (r.error || (a === 'close' && (r.closed?.length ?? 0) < prs.length)) { setMsg([a === 'prep' ? 'Передать Claude не получилось, попробуй через минуту.' : 'Закрыть не получилось, попробуй через минуту.', 'bad']); if (r.error) return; }
    setOn([]); reload();
  };
  return (
    <div className="shp-card">
      {can.length > 0 && <p className="shp-sec">Можно выкладывать</p>}
      {can.map((x) => (
        <label key={x.n} className="shp-pr">
          <input type="checkbox" checked={sel.includes(x.n)} onChange={() => flip(x.n)} />
          <span><b>{x.t}</b><small>{x.prev && <><a href={x.prev} target="_blank" rel="noreferrer">Посмотреть</a> · </>}{days(x.at)}</small>{x.ready && <em className="tk-where ok">✓ Claude соединил с сайтом {at(x.ready)}</em>}</span>
        </label>
      ))}
      {need.length > 0 && <p className="shp-sec">Сначала нужен Claude</p>}
      {need.map((x) => (
        <div key={x.n} className="shp-pr">
          <span><b>{x.t}</b><small>Сайт с тех пор изменился, надо соединить · {days(x.at)}</small>
            <span className="shp-go"><button type="button" className="p" disabled={busy} onClick={() => void act('prep', [x.n])}>Подготовить</button><button type="button" disabled={busy} onClick={() => void act('close', [x.n])}>Не нужно</button></span></span>
        </div>
      ))}
      {doing.length > 0 && <p className="shp-sec">Claude готовит</p>}
      {doing.map((x) => (
        <div key={x.n} className="shp-pr">
          <span><b>{x.t}</b><small>Передано {at(x.prep)}</small><em className="tk-where me">⏱ Claude соединяет с сайтом. Берёт задачи раз в час, с 9 до 21</em></span>
        </div>
      ))}
      {can.length > 0 && (
        <div className="kt-acts">
          <button type="button" className="p" disabled={busy || !sel.length} onClick={() => void shipIt()}>{busy ? 'Минуту…' : sel.length ? `Выложить отмеченные ${sel.length}` : 'Выложить отмеченные'}</button>
          <button type="button" disabled={busy || !sel.length} onClick={() => void act('close', sel)}>Закрыть, не нужно</button>
        </div>
      )}
      {msg && <p className={`tk-where ${msg[1]}`}>{msg[0]}</p>}
    </div>
  );
}
