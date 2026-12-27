// The map for «Место» in chats: Google Maps, or the old OpenStreetMap tiles when Google can't be loaded.
// Google bills every new map object, not a move of an existing one, so maps are kept in a small pool and reused:
// a card takes one only while it is on screen and gives it back when it scrolls away.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { gmapsFailed, hasGmaps, loadGmaps } from '../gmaps';
import { fitZoom, TILE, worldPx, type Pt } from '../location';
import { _t } from '../i18n';

export interface MapPin extends Pt { cls?: string; label?: string; dot?: boolean }
interface Slot { box: HTMLDivElement; map: any; pins: any[] }

const pool: Slot[] = [];

function take(g: any): Slot {
  const old = pool.pop();
  if (old) return old;
  const box = document.createElement('div');
  box.className = 'gmap-box';
  const map = new g.Map(box, { center: { lat: 0, lng: 0 }, zoom: 16, disableDefaultUI: true, clickableIcons: false, keyboardShortcuts: false });
  return { box, map, pins: [] };
}
function give(s: Slot) {
  s.pins.forEach((p) => p.setMap(null));
  s.pins = [];
  s.box.remove();
  pool.push(s);
}

/** The same pins as on the old map, drawn over Google's. */
function overlay(g: any, map: any, p: MapPin) {
  const el = document.createElement(p.dot ? 'i' : 'span');
  el.className = p.dot ? 'lc-me' : `lc-pin ${p.cls ?? ''}`;
  if (!p.dot) {
    el.appendChild(document.createElement('i'));
    if (p.label) { const b = document.createElement('b'); b.textContent = p.label; el.appendChild(b); }
  }
  const o = new g.OverlayView();
  o.onAdd = () => { o.getPanes().markerLayer.appendChild(el); };
  o.draw = () => {
    const q = o.getProjection()?.fromLatLngToDivPixel(new g.LatLng(p.lat, p.lng));
    if (q) { el.style.left = `${q.x}px`; el.style.top = `${q.y}px`; }
  };
  o.onRemove = () => el.remove();
  o.setMap(map);
  return o;
}

/** Centre and zoom that show every pin. */
function view(pins: Pt[], zoom?: number, fit?: { w: number; h: number }) {
  const z = zoom ?? (fit ? fitZoom(pins, fit.w, fit.h) : 16);
  const q = pins.map((p) => worldPx(p, z)), n = TILE * 2 ** z;
  const mid = (a: number[]) => (Math.min(...a) + Math.max(...a)) / 2;
  const x = mid(q.map((p) => p.x)), y = mid(q.map((p) => p.y));
  return { z, c: { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI, lng: (x / n) * 360 - 180 } };
}

export function ChatMap({ pins, h, zoom, fit, move, fallback }: {
  pins: MapPin[]; h: number; zoom?: number; fit?: { w: number; h: number };
  /** The person can drag and zoom. Without it the map is a picture and a tap goes to whatever is around it. */
  move?: boolean;
  fallback: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [fail, setFail] = useState(() => !hasGmaps() || gmapsFailed());

  useEffect(() => {
    const el = host.current;
    if (fail || !el) return;
    let dead = false, seen = false, mine: Slot | null = null;
    const drop = () => { if (mine) { give(mine); mine = null; setSlot(null); } };
    const io = new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (!seen) { drop(); return; }
      loadGmaps().then((g) => {
        if (dead || !seen || mine) return;
        mine = take(g);
        el.appendChild(mine.box);
        setSlot(mine);
      }).catch(() => { if (!dead) setFail(true); });
    }, { rootMargin: '150px' });
    io.observe(el);
    // Key refused or quota stop: Google draws a grey error box, the old map is better.
    const bad = () => setFail(true);
    window.addEventListener('lm-gmaps-fail', bad);
    return () => { dead = true; io.disconnect(); window.removeEventListener('lm-gmaps-fail', bad); drop(); };
  }, [fail]);

  const key = pins.map((p) => `${p.lat},${p.lng},${p.cls},${p.label},${p.dot}`).join('|');
  // On a map the person can move, new points must not pull the view away from where they are looking.
  const look = move ? `${pins.length}` : key;
  useEffect(() => {
    if (!slot || !pins.length) return;
    slot.map.setOptions({ gestureHandling: move ? 'greedy' : 'none', zoomControl: !!move });
    const v = view(pins, zoom, fit);
    slot.map.setZoom(v.z);
    slot.map.setCenter(v.c);
  }, [slot, look, zoom, move]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const g = (window as any).google?.maps;
    if (!slot || !g) return;
    slot.pins.forEach((p) => p.setMap(null));
    slot.pins = pins.map((p) => overlay(g, slot.map, p));
  }, [slot, key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fail) return <>{fallback}</>;
  return (
    <div ref={host} className={`lc-map lc-gm${move ? ' move' : ''}`} style={{ height: h }}>
      {!slot && <div className="gmap-wait">{_t("Загружаю карту…")}</div>}
    </div>
  );
}
