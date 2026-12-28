// Шаг 7 плана помощников (20.12.2026, макет /mnt/project-files/team-ship): the cards of «Решить» after «Выложить»
// (Хаким checked the site, «Откатить сайт») and the weekly card of Claude's old pull requests. Server: api/_ship.js.
import { useState } from 'react';
import type { ShipWatch, StalePr } from './AdminHakim';
import { rsTaskShip, siteShip } from '../rashid';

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

/** Once a week: Claude's pull requests older than 7 days, «Выложить отмеченные» / «Закрыть, не нужно». */
export function StalePrCard({ xs, reload }: { xs: StalePr[]; reload: () => void }) {
  const [on, setOn] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const flip = (n: number) => setOn((v) => (v.includes(n) ? v.filter((x) => x !== n) : [...v, n]));
  const shipIt = async () => {
    setBusy(true);
    const r = await rsTaskShip(on);
    setBusy(false);
    if (r.error) { setMsg(r.error === 'notoken' ? 'Ключ GitHub не задан, напиши Claude «выложи».' : 'Не получилось выложить, попробуй через минуту.'); return; }
    if (r.failed?.length) setMsg(`Не выложено: ${r.failed.map((f) => `#${f.n} (${f.why})`).join(', ')}.`);
    setOn([]); reload();
  };
  const close = async () => {
    setBusy(true);
    const r = await siteShip('close', on);
    setBusy(false);
    if (r.error) { setMsg('Закрыть не получилось, попробуй через минуту.'); return; }
    setOn([]); reload();
  };
  return (
    <div className="shp-card">
      <p className="shp-t">Claude · ждут больше 7 дней: {xs.length}</p>
      <small className="shp-s">Отметь нужные. Claude уже свёл их с сегодняшним сайтом и пересобрал тестовые ссылки.</small>
      {xs.map((x) => (
        <label key={x.n} className="shp-pr">
          <input type="checkbox" checked={on.includes(x.n)} onChange={() => flip(x.n)} />
          <span><b>{x.t}</b><small>{new Date(x.at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}{x.conf ? ' · конфликт с сайтом, Claude поправит' : x.prev ? <> · <a href={x.prev} target="_blank" rel="noreferrer">тестовая ссылка</a></> : null} · <a href={x.url} target="_blank" rel="noreferrer">PR #{x.n}</a></small></span>
          <em className="shp-age">{ago(x.at)} дн</em>
        </label>
      ))}
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy || !on.length} onClick={() => void shipIt()}>{busy ? 'Минуту…' : on.length ? `Выложить отмеченные ${on.length}` : 'Выложить отмеченные'}</button>
        <button type="button" disabled={busy || !on.length} onClick={() => void close()}>Закрыть, не нужно</button>
      </div>
      {msg && <p className="tk-where bad">{msg}</p>}
    </div>
  );
}
