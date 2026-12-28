// Weather where the person is, only to know whether it is raining (for the rain sky and the dua line on Today).
// Open-Meteo: free, no key, already used for Makkah weather and city search. Same coordinates as prayer times,
// so nothing new is asked. Checked on open and on return to the app, at most once every 15 minutes.
import { useEffect, useState } from 'react';

/** snow: snowflakes in the header, no dua line (the duas are for rain). */
export type Wet = 'rain' | 'heavy' | 'storm' | 'after' | 'snow';
/** What has a dua: everything except snow. */
export type RainWet = Exclude<Wet, 'snow'>;
export interface Wx { wet: Wet | null; temp: number | null }

const KEY = 'lm.wx';
const TTL = 15 * 60_000;

/** WMO weather code + rain in the last 15 minutes → what is falling now. */
/** Snow by the weather code (71–77 snow, 85–86 snow showers), or wet weather at or below freezing. */
export const isSnow = (code: number, temp: number | null) =>
  (code >= 71 && code <= 77) || code === 85 || code === 86 || (temp != null && temp <= 0 && code !== 66 && code !== 67);

export function wetOf(code: number, pNow: number, pPast: number[], temp: number | null = null): Wet | null {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((pNow > 0 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82)) && isSnow(code, temp)) return 'snow';
  const rainy = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
  // Even light drizzle counts (0.1 mm in an hour is 0.025 mm per 15 minutes).
  if (rainy || pNow > 0) return code === 65 || code === 67 || code === 82 || pNow >= 1 ? 'heavy' : 'rain';
  // Stopped within the last hour: the dua after rain.
  if (pPast.some((p) => p > 0)) return 'after';
  return null;
}

const LAST = 'lm.wx.wet';
const lastWet = () => { try { return Number(localStorage.getItem(LAST) ?? 0); } catch { return 0; } };
const markWet = () => { try { localStorage.setItem(LAST, String(Date.now())); } catch { /* storage blocked */ } };

/** The rain radar first (Netherlands and Belgium, via our own /api/hit), the weather model as the fallback. */
async function load(lat: number, lng: number): Promise<Wx> {
  try {
    const r = await fetch(`/api/hit?wx=1&lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}`);
    if (r.ok) {
      const j = await r.json();
      const temp = j.om?.temp != null ? Math.round(j.om.temp) : null;
      const storm = Number(j.om?.code ?? 0) >= 95;
      if (j.radar) {
        const mm = Number(j.radar.now) || 0;
        let wet: Wet | null = null;
        const code = Number(j.om?.code ?? 0);
        if (mm > 0 && !storm && isSnow(code, j.om?.temp ?? null)) wet = 'snow';
        else if (mm > 0) { wet = storm ? 'storm' : mm >= 4 ? 'heavy' : 'rain'; markWet(); }
        else if (storm) wet = 'storm';
        else if (isSnow(code, null)) wet = 'snow';
        else if (Date.now() - lastWet() < 60 * 60_000) wet = 'after';
        return { wet, temp };
      }
      if (j.om) {
        const m = j.om.m;
        const p: number[] = (m?.precipitation ?? []).map((x: unknown) => Number(x) || 0);
        const t: string[] = m?.time ?? [];
        let i = t.findIndex((x) => x > String(j.om.time));
        i = i < 0 ? p.length : i;
        const pNow = Math.max(p[i - 1] ?? 0, (Number(j.om.p) || 0) / 4);
        const wet = wetOf(Number(j.om.code), pNow, p.slice(Math.max(0, i - 5), i - 1), j.om.temp ?? null);
        if (wet && wet !== 'after' && wet !== 'snow') markWet();
        return { wet, temp };
      }
    }
  } catch { /* offline or old server: ask Open-Meteo directly */ }
  return loadModel(lat, lng);
}

async function loadModel(lat: number, lng: number): Promise<Wx> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=temperature_2m,weather_code&minutely_15=precipitation&past_minutely_15=4&forecast_minutely_15=1&timezone=auto`;
  const r = await fetch(u);
  if (!r.ok) throw new Error('wx ' + r.status);
  const j = await r.json();
  const code = Number(j.current?.weather_code ?? 0);
  const p: number[] = (j.minutely_15?.precipitation ?? []).map((x: unknown) => Number(x) || 0);
  const t: string[] = j.minutely_15?.time ?? [];
  // Slots up to the current time: the last one is "now", the ones before it are the past hour.
  const nowIso = String(j.current?.time ?? '');
  let i = t.findIndex((x) => x > nowIso);
  i = i < 0 ? p.length : i;
  const pNow = p[i - 1] ?? 0;
  const pPast = p.slice(Math.max(0, i - 5), i - 1);
  const tc = j.current?.temperature_2m ?? null;
  return { wet: wetOf(code, pNow, pPast, tc), temp: j.current?.temperature_2m != null ? Math.round(j.current.temperature_2m) : null };
}

/** For testing on any day: /app/?wx=rain|heavy|storm|after|snow (or ?wx=off). */
function forced(): Wet | null | undefined {
  try {
    const v = new URLSearchParams(location.search).get('wx');
    if (v === 'rain' || v === 'heavy' || v === 'storm' || v === 'after' || v === 'snow') return v;
    if (v === 'off') return null;
  } catch { /* no location */ }
  return undefined;
}

export function useWeather(lat: number | undefined, lng: number | undefined, on: boolean): Wx {
  const f = forced();
  const [wx, setWx] = useState<Wx>(() => {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (c && Date.now() - c.at < TTL && c.lat === lat && c.lng === lng) return c.wx as Wx;
    } catch { /* storage blocked */ }
    return { wet: null, temp: null };
  });
  useEffect(() => {
    if (!on || f !== undefined || lat == null || lng == null) return;
    let alive = true;
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const c = JSON.parse(localStorage.getItem(KEY) ?? 'null');
        if (c && Date.now() - c.at < TTL && c.lat === lat && c.lng === lng) { setWx(c.wx); return; }
      } catch { /* storage blocked */ }
      load(lat, lng).then((w) => {
        if (!alive) return;
        setWx(w);
        try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), lat, lng, wx: w })); } catch { /* full */ }
      }).catch(() => {});
    };
    check();
    const id = window.setInterval(check, TTL);
    document.addEventListener('visibilitychange', check);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, [lat, lng, on, f]);
  if (!on) return { wet: null, temp: null };
  if (f !== undefined) return { wet: f, temp: wx.temp ?? 11 };
  return wx;
}

// The dua line is shown once per rain: after «Сделал дуа» or ✕ it rests 3 hours; «Не напоминать сегодня» until midnight.
const QK = 'lm.rainDua';
export const duaQuiet = (): boolean => {
  try { return Date.now() < Number(localStorage.getItem(QK) ?? 0); } catch { return false; }
};
export function duaRest(untilMidnight: boolean) {
  const d = new Date();
  const until = untilMidnight ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() : Date.now() + 3 * 3600_000;
  try { localStorage.setItem(QK, String(until)); } catch { /* storage blocked */ }
}
