// A Google map with numbered mosque pins and the person's blue dot (approved mockup 04.12).
// Falls back to whatever `fallback` is (the old radar) when Google can't be loaded.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { gmapsFailed, hasGmaps, loadGmaps } from '../gmaps';
import { _t, _tj } from '../i18n';

export interface MapPt { id: string; lat: number; lng: number; label: string; kind: 'mine' | 'top' | 'rest' }
type LL = { lat: number; lng: number };

const COL = { mine: '#b5832a', top: '#11553a', rest: '#7a8a80' } as const;

export function GMap({ me, center, pts = [], sel, onSel, height, ring, fit = 6, fallback, picker, onMove, className = '' }: {
  me?: LL | null;
  /** Where to look when there is nothing to fit (the picker, or no mosques). */
  center: LL;
  pts?: MapPt[];
  sel?: string | null;
  onSel?: (id: string) => void;
  height: number;
  /** A dashed circle of this many metres around `me`. */
  ring?: number;
  /** How many of the first points the first view must show. */
  fit?: number;
  fallback?: ReactNode;
  /** Place picker: a fixed pin in the middle, `onMove` gets the centre after each move. */
  picker?: boolean;
  onMove?: (c: LL) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const marks = useRef<any[]>([]);
  const meMark = useRef<any>(null);
  const [st, setSt] = useState<'load' | 'ok' | 'fail'>(hasGmaps() ? 'load' : 'fail');
  const onSelRef = useRef(onSel); onSelRef.current = onSel;
  const onMoveRef = useRef(onMove); onMoveRef.current = onMove;

  // Create the map once.
  useEffect(() => {
    if (!hasGmaps()) return;
    let dead = false;
    loadGmaps().then((g) => {
      if (dead || !box.current) return;
      map.current = new g.Map(box.current, {
        center, zoom: picker ? 14 : 14,
        disableDefaultUI: true, zoomControl: true, clickableIcons: false,
        gestureHandling: picker ? 'greedy' : 'cooperative',
        keyboardShortcuts: false,
      });
      if (picker) map.current.addListener('idle', () => { const c = map.current.getCenter(); onMoveRef.current?.({ lat: c.lat(), lng: c.lng() }); });
      if (ring && me) new g.Circle({ map: map.current, center: me, radius: ring, strokeColor: '#11553a', strokeOpacity: 0.35, strokeWeight: 1.5, fillOpacity: 0, clickable: false });
      setSt('ok');
      // Key refused or quota stop: Google shows its grey error box, ours is nicer.
      setTimeout(() => { if (!dead && gmapsFailed()) setSt('fail'); }, 1500);
    }).catch(() => { if (!dead) setSt('fail'); });
    return () => { dead = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pins, the blue dot and the first view.
  const key = pts.map((p) => `${p.id}:${p.kind}:${p.label}`).join('|') + `|${me?.lat},${me?.lng}|${sel}`;
  const fitted = useRef('');
  useEffect(() => {
    const g = (window as any).google?.maps;
    if (st !== 'ok' || !g || !map.current) return;
    marks.current.forEach((m) => m.setMap(null));
    marks.current = pts.slice().reverse().map((p) => {
      const on = p.id === sel;
      const m = new g.Marker({
        map: map.current, position: { lat: p.lat, lng: p.lng },
        zIndex: p.kind === 'mine' ? 999 : on ? 998 : p.kind === 'top' ? 500 - Number(p.label || 0) : 1,
        icon: { path: g.SymbolPath.CIRCLE, scale: p.kind === 'rest' ? 6 : on || p.kind === 'mine' ? 14 : 11, fillColor: COL[p.kind], fillOpacity: 1, strokeColor: on ? '#e0b45c' : '#fff', strokeWeight: on ? 3 : 2 },
        label: p.kind === 'rest' ? undefined : { text: p.label, color: '#fff', fontSize: '12px', fontWeight: '700' },
        title: p.label,
      });
      m.addListener('click', () => onSelRef.current?.(p.id));
      return m;
    });
    if (me) {
      if (!meMark.current) meMark.current = new g.Marker({ map: map.current, clickable: false, zIndex: 1000, icon: { path: g.SymbolPath.CIRCLE, scale: 7, fillColor: '#2f7de1', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
      meMark.current.setPosition(me);
    }
    // Fit once per set of places: me + the first few, so the nearest ones are always in view.
    const fk = `${me?.lat},${me?.lng}|${pts.slice(0, fit).map((p) => p.id).join(',')}`;
    if (!picker && fitted.current !== fk) {
      fitted.current = fk;
      const near = pts.filter((p) => p.kind !== 'rest').slice(0, fit);
      if (near.length) {
        const b = new g.LatLngBounds();
        if (me) b.extend(me);
        near.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
        map.current.fitBounds(b, 36);
        g.event.addListenerOnce(map.current, 'idle', () => { if (map.current.getZoom() > 16) map.current.setZoom(16); });
      } else map.current.setCenter(me ?? center);
    }
  }, [st, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The picker follows a new search result.
  useEffect(() => { if (picker && st === 'ok' && map.current) { map.current.panTo(center); map.current.setZoom(15); } }, [picker, st, center.lat, center.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (st === 'fail') return <>{fallback ?? null}</>;
  return (
    <div className={`gmap ${className}`} style={{ height }}>
      <div ref={box} className="gmap-box" />
      {st === 'load' && <div className="gmap-wait">{_t("Загружаю карту…")}</div>}
      {picker && <div className="gmap-pin" aria-hidden="true" />}
      {(me || picker) && st === 'ok' && (
        <button type="button" className="gmap-me" aria-label={_t("Вернуться ко мне")} onClick={() => { const c = me ?? center; map.current?.panTo(c); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
        </button>
      )}
    </div>
  );
}

/** «Выбрать место на карте» for prayer times: Google search for a city / district / address, or move the map. */
export function PlacePicker({ start, onPick, onCancel }: { start: LL & { name: string }; onPick: (p: LL & { name: string }) => void; onCancel: () => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ text: string; sub: string; pick: () => Promise<{ name: string; lat: number; lng: number }> }[]>([]);
  const [at, setAt] = useState<LL>({ lat: start.lat, lng: start.lng });
  const [look, setLook] = useState<LL>({ lat: start.lat, lng: start.lng });
  const [name, setName] = useState(start.name);
  const [moved, setMoved] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setHits([]); return; }
    let dead = false;
    const h = setTimeout(() => {
      import('../gmaps').then(({ searchPlaces }) => searchPlaces(t, at)).then((r) => { if (!dead) setHits(r); }).catch(() => { if (!dead) setHits([]); });
    }, 350);
    return () => { dead = true; clearTimeout(h); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hasGmaps()) return null;
  return (
    <div className="h-card pk-card">
      <label className="field"><span>{_t("Город, район или адрес")}</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Например, Amsterdam Bos en Lommer")} autoComplete="off" />
      </label>
      {hits.length > 0 && (
        <div className="pk-list">
          {hits.map((h, i) => (
            <button key={i} type="button" onClick={async () => {
              try { const p = await h.pick(); setLook({ lat: p.lat, lng: p.lng }); setAt({ lat: p.lat, lng: p.lng }); setName(p.name); setMoved(false); first.current = true; setHits([]); setQ(''); } catch { /* keep the list */ }
            }}>{h.text}<small>{h.sub}</small></button>
          ))}
        </div>
      )}
      <GMap picker center={look} height={260} onMove={(c) => { setAt(c); if (first.current) { first.current = false; return; } setMoved(true); }}
        fallback={<p className="tiny">{_t("Карта сейчас не загрузилась. Выбери город из списка.")}</p>} />
      <p className="tiny">{moved ? _t("Время посчитается для точки под булавкой.") : _tj("Место: {0}. Подвинь карту, чтобы уточнить точку.", name)}</p>
      <button type="button" className="pri-btn" onClick={() => onPick({ ...at, name: moved ? _tj("{0}, точка на карте", name) : name })}>{_t("Считать время для этого места")}</button>
      <button type="button" className="link-btn left" onClick={onCancel}>{_t("Отмена")}</button>
    </div>
  );
}
