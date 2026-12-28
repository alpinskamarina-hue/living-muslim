// Who works in the «Штаб» now (26.12.2026, supabase/hq-here.sql): the open page says «I am here» every 20 seconds and
// gets back who else is. The super-admin sees the people and their section; a person of the team sees only the super-admin.
import { useEffect, useRef, useState } from 'react';
import { accessToken } from './auth';

export interface Here { st: 'on' | 'idle' | 'off'; seen: string | null; sec?: string }
export interface HereAll { people?: Record<string, Here>; owner?: Here | null }

const URL_ = 'https://pbpllsoiesquknuibyyj.supabase.co/rest/v1/rpc/lm_hq_here';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const EVERY = 20000;
// one word for one tab: it survives a reload, so the page before the reload does not stay «here» as a second device
const dev = (() => {
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  try { const old = sessionStorage.getItem('lm.hqDev'); if (old) return old; sessionStorage.setItem('lm.hqDev', fresh); } catch { /* */ }
  return fresh;
})();
const post = (t: string, body: object, keepalive = false) =>
  fetch(URL_, { method: 'POST', keepalive, headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** null: not known (the base has no hq-here.sql yet, or no network), the page then shows the last visit as before. */
export function useHere(on: boolean, sec: string): HereAll | null {
  const [all, setAll] = useState<HereAll | null>(null);
  const secRef = useRef(sec); secRef.current = sec;
  const beat = useRef<() => void>(() => {});
  useEffect(() => {
    if (!on) return undefined;
    let touched = Date.now(), good = 0, turn = 0, tok = '', dead = false, gone = false;
    const say = async () => {
      if (dead || gone) return;
      const my = ++turn;
      try {
        const t = await accessToken();
        if (!t || dead || gone) return;
        tok = t;
        const r = await post(t, { p_dev: dev, p_sec: secRef.current, p_idle: Math.round((Date.now() - touched) / 1000), p_bye: false });
        if (r.status === 404) { dead = true; setAll(null); return; }
        if (!r.ok) throw new Error(String(r.status));
        const x = (await r.json()) as HereAll | null;
        if (my === turn && !dead) { good = Date.now(); setAll(x); }
      } catch { if (Date.now() - good > 60000) setAll(null); }
    };
    beat.current = () => { void say(); };
    const touch = () => { const slept = Date.now() - touched > 240000; touched = Date.now(); if (slept) void say(); };
    const bye = () => { gone = true; if (tok && !dead) void post(tok, { p_dev: dev, p_bye: true }, true).catch(() => {}); };
    const back = () => { if (document.visibilityState === 'visible') { gone = false; touched = Date.now(); void say(); } };
    const acts = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'];
    acts.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    window.addEventListener('pagehide', bye); window.addEventListener('pageshow', back);
    document.addEventListener('visibilitychange', back);
    void say();
    const t = setInterval(() => { void say(); }, EVERY);
    return () => {
      clearInterval(t); bye(); dead = true; beat.current = () => {}; setAll(null);
      acts.forEach((e) => window.removeEventListener(e, touch));
      window.removeEventListener('pagehide', bye); window.removeEventListener('pageshow', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, [on]);
  useEffect(() => { beat.current(); }, [sec]);
  return all;
}

const SEC: Record<string, string> = { day: 'Мой день', safir: 'Соцсети', nikah: 'Никах', grow: 'Рост Никаха', chat: 'чат с тобой', ideas: 'Идеи', stats: 'Аналитика', log: 'Мой журнал', set: 'Настройки' };
export const secName = (h?: Here | null) => (h?.st === 'on' && h.sec && SEC[h.sec]) || '';

/** «последний раз в 14:20», «последний раз вчера в 14:20», «последний раз 12 дек.». */
export function lastSeen(iso: string | null, now = Date.now()): string {
  if (!iso) return 'ещё не входил(а)';
  const d = new Date(iso), day = (x: number | Date) => new Date(x).toDateString();
  const hm = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (day(d) === day(now)) return `последний раз в ${hm}`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  return day(d) === day(y) ? `последний раз вчера в ${hm}` : `последний раз ${d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}`;
}
export const hereText = (h: Here) => (h.st === 'on' ? `сейчас в Штабе${secName(h) ? ` · ${secName(h)}` : ''}` : h.st === 'idle' ? 'Штаб открыт, не у экрана' : lastSeen(h.seen));
