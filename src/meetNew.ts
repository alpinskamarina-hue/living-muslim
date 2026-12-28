// «Экран встречи» in the app (27.12.2026, mockup approved): the screen itself is public/meet-new.js, the same as on the landing.
// Here: who is new, and what is done for the person after «Что тебе сейчас ближе?»: the city, the first habit or the path.
import { useEffect, useRef } from 'react';
import type { Anchor, AppState, Habit } from './types';
import { authMe, signInWithGoogle } from './auth';
import { ipSpot, placeUnset } from './autoPlace';
import { askEmail } from './emailAsk';
import { onbDone } from './components/Onboard';
import { startPath } from './components/NewPath';
import { uid } from './store';
import { inTg, tgFree, tgOut } from './inTg';
import { track } from './usage';
import { LANG, _t } from './i18n';

type Near = 'pray' | 'quran' | 'habits' | 'path' | 'circle';
type Update = (fn: (s: AppState) => AppState) => void;
interface Opts {
  lang: string; track: (act: string) => void; onMe: (me: 'm' | 'f') => void;
  onNear: (near: Near, me: 'm' | 'f') => Promise<[string, string?][]>; onLogin: () => void; onEnd: (how: 'google' | 'mail' | 'no', near: Near) => void;
}
interface Meet { wait(): boolean; force: boolean; open(o: Opts): boolean; none(): void }
declare global { interface Window { __lmMeet?: Meet } }

const HABIT: Record<Exclude<Near, 'path'>, { action: string; min: string; anchor: Anchor }> = {
  pray: { action: _t("Намаз вовремя"), min: _t("Хотя бы один намаз"), anchor: 'isha' },
  quran: { action: _t("1 страница Корана"), min: _t("1 аят"), anchor: 'fajr' },
  habits: { action: _t("Дуа за родителей"), min: _t("Одно дуа"), anchor: 'isha' },
  circle: { action: _t("Азкары"), min: _t("3 зикра"), anchor: 'maghrib' },
};
/** An address that leads somewhere (an invitation, a push, a shared post) is not interrupted; marks of where the person came from are fine. */
const plain = () => { let ok = true; new URLSearchParams(location.search).forEach((_, k) => { if (!/^(lang|home|meet|src|ref|utm_\w+|gclid|fbclid|yclid|_vercel_share)$/.test(k)) ok = false; }); return ok; };
/** The same answer, however slow the internet is. */
const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

export function useMeetNew(a: { state: AppState; update: Update; today: string; fresh: boolean; toCircle: () => void }) {
  const now = useRef(a);
  now.current = a;
  useEffect(() => {
    let t = 0, left = 8;
    const go = () => {
      const m = window.__lmMeet;
      if (!m) { if (left-- > 0) t = window.setTimeout(go, 500); return; }
      if (!m.wait()) return;
      const demo = m.force && (Boolean(authMe()) || !now.current.fresh); // ?meet=1 on a phone that is already in use: only to look
      if (!demo && (authMe() || !now.current.fresh || !plain())) { m.none(); return; }
      if (document.querySelector('[aria-modal="true"]')) { if (left-- > 0) t = window.setTimeout(go, 1500); else m.none(); return; }
      m.open({
        lang: LANG,
        track: (act) => track('meet', act),
        onMe: (me) => { if (!demo) now.current.update((s) => ({ ...s, settings: { ...s.settings, me } })); },
        onNear: async (near) => {
          const { state, update, today } = now.current;
          const out: [string, string?][] = [];
          let city = state.settings.place;
          if (placeUnset(state)) {
            const g = await within(ipSpot(), 6000);
            city = g?.name ?? '';
            if (g && !demo) update((s) => (s.settings.placeBy ? s : { ...s, settings: { ...s.settings, place: g.name, lat: g.lat, lng: g.lng, placeBy: 'ip' } }));
          }
          if (city) out.push([_t("Время намаза"), city]);
          if (near === 'path') { if (!demo) startPath(update, today); out.push([_t("Новый путь"), _t("первые шаги")]); } else {
            const h = HABIT[near];
            if (!demo) update((s) => ({ ...s, habits: [...s.habits, { id: uid(), ...h, sphere: 'faith', status: 'active', createdAt: today } as Habit] }));
            out.push([_t("Первая привычка"), h.action]);
          }
          // Without a city the card on «Сегодня» stays and asks for it: no prayer times of a town the person does not live in.
          if (!demo && city) onbDone();
          return out;
        },
        onLogin: () => { if (!demo) void askEmail('back'); },
        onEnd: (how, near) => {
          if (demo) return;
          if (near === 'circle') now.current.toCircle();
          if (how === 'google' && inTg()) { if (tgFree()) tgOut(); else void askEmail('onboard'); } // Google refuses inside Telegram
          else if (how === 'google') signInWithGoogle('onboard', false, LANG);
          else if (how === 'mail') void askEmail('onboard');
        },
      });
    };
    let came = false;
    try { came = Boolean(localStorage.getItem('lm.meet.new')); } catch { /* */ }
    t = window.setTimeout(go, came ? 300 : 3000); // from the landing: the talk goes on at once
    return () => clearTimeout(t);
  }, []);
}
