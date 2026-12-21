import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { RvNote } from './AdminKhabar';
import { khabarLoad, khTitle, type KhabarState, type KhItem } from '../khabar';
import { withRashid } from '../trust';

// «После Рашида» (08.12.2026, макет /mnt/project-files/khabar-rashid/mockup.png, экран 4): Рашид's tab «Новости» —
// how many news of Хабар he checked, approved and returned in 7 days, what he returns them for most often, what is
// with him now. The verdicts live in the drafts (khabar_items.meta.rv, api/_khabar_rv.js).

const hm = (s: string) => new Date(s).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });

export function rvStats(s: KhabarState | null) {
  const items = (s?.items ?? []).filter((x) => x.kind === 'news' && x.meta?.rv && Date.parse(x.created) > Date.now() - 7 * 86400000);
  const backs = items.reduce((a, x) => a + (x.meta?.rv?.hist ?? []).filter((h) => h.st === 'back').length, 0);
  const ok = items.filter((x) => x.meta?.rv?.st === 'ok' || (x.status === 'published' && (x.meta?.rv?.hist ?? []).some((h) => h.st === 'ok'))).length;
  const owner = items.filter((x) => x.meta?.rv?.st === 'owner').length;
  // the notes, by their first words
  const notes = new Map<string, number>();
  for (const x of items) for (const n of x.meta?.rv?.notes ?? []) { const k = n.replace(/[.,:;].*$/, '').slice(0, 60); notes.set(k, (notes.get(k) ?? 0) + 1); }
  return { items, checked: items.length, ok, backs, owner, top: [...notes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4) };
}

/** Рашид → «Новости». */
export function RashidNews({ onCount }: { onCount?: (n: number) => void }) {
  const [s, setS] = useState<KhabarState | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState(0);
  const load = () => { khabarLoad(7).then((x) => { setS(x); setErr(false); }).catch(() => setErr(true)); };
  useEffect(() => { load(); }, []);
  const t = s?.cfg?.trust;
  const now: KhItem[] = (s?.items ?? []).filter((x) => withRashid(x, t));
  useEffect(() => { onCount?.(now.length); }, [now.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={load}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  const st = rvStats(s);
  const on = t?.lvl === 'rashid';
  return (
    <div className="krv-room">
      <p className="tiny">{on
        ? 'Каждую новость Хабара я сначала проверяю для поиска и ИИ-ответов. Одобрил — она выходит сама через 10 минут. Вернул — Хабар правит. После 2 возвратов новость идёт Ильгизу.'
        : 'Сейчас новости Хабара не идут ко мне на проверку. Включить: Хабар → Правила → «После проверки Рашида».'}</p>
      <div className="krv-kp">
        <div><b>{st.checked}</b><small>проверил</small></div>
        <div className="ok"><b>{st.ok}</b><small>одобрил</small></div>
        <div className="w"><b>{st.backs}</b><small>вернул</small></div>
        <div className="r"><b>{st.owner}</b><small>к тебе</small></div>
      </div>
      <small className="tiny">за 7 дней</small>
      {st.top.length > 0 && (
        <>
          <div className="hq-sec"><span>Чаще всего возвращаю за</span></div>
          <div className="krv-list">{st.top.map(([k, n]) => <div key={k} className="krv-row"><span>{k}</span><em>{n}</em></div>)}</div>
        </>
      )}
      <div className="hq-sec"><span>Сейчас · {now.length}</span></div>
      {!now.length && <p className="tiny">Ничего не ждёт проверки.</p>}
      <div className="krv-list">
        {now.map((x) => (
          <div key={x.id}>
            <button type="button" className="krv-row link-btn" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(open === x.id ? 0 : x.id)}>
              <TeamFace id="khabar" size={24} />
              <span>{khTitle(x.body)}<small>{withRashid(x, t)} · пришла в {hm(x.created)}</small></span>
            </button>
            {open === x.id && <RvNote x={x} />}
          </div>
        ))}
      </div>
    </div>
  );
}
