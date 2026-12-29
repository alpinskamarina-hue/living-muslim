// «Экран встречи» in the app (27.12.2026, mockup approved): the screen itself is public/meet-new.js, the same as on the landing.
// Here: who is new, and what is done for the person after «Что тебе сейчас ближе?»: the city, the first habit or the path.
import { useEffect, useRef } from 'react';
import type { Anchor, AppState, Habit } from './types';
import { authMe, signInWithGoogle } from './auth';
import { ipSpot, placeUnset } from './autoPlace';
import { accountLater, askEmail } from './emailAsk';
import { isStandalone } from './push';
import { knowDue, knowMe } from './components/SavePath';
import { onbDone } from './components/Onboard';
import { startPath } from './components/NewPath';
import { uid } from './store';
import { CLAIMED, cleanNick, cloudMe, nickFree } from './cloud';
import { consentOk, needConsent } from './consent';
import { freeNicks, myNameNow, nickMissing, nickOk, takeNick } from './nickPick';
import { stepAnswer, stepShown } from './steps';
import { inTg, tgFree, tgOut } from './inTg';
import { track } from './usage';
import { LANG, _t } from './i18n';

type Near = 'pray' | 'quran' | 'habits' | 'path' | 'circle';
type Update = (fn: (s: AppState) => AppState) => void;
type How = 'google' | 'mail' | 'no';
/** The nick, the last step (28.12.2026): what the screen asks of the app. */
interface NickOpts {
  need: () => Promise<boolean>; ideas: (me: 'm' | 'f') => Promise<string[]>; ok: (n: string) => boolean; free: (n: string) => Promise<string>;
  consent: () => Promise<boolean>; noConsent: string; take: (n: string) => Promise<string>; share: (n: string) => Promise<boolean>; seen: () => void; later: () => void;
}
interface Opts {
  demo: boolean; nick: NickOpts; lang: string; track: (act: string) => void; onMe: (me: 'm' | 'f') => void;
  onNear: (near: Near, me: 'm' | 'f') => Promise<[string, string?][]>; onLogin: () => void; onEnd: (how: How, near: Near) => void;
}
interface Meet { wait(): boolean; force: boolean; open(o: Opts): boolean; nick(o: Partial<Opts>, me: 'm' | 'f', what: { near: Near; how: How; ideas: string[] }): boolean; none(): void }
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

// Who went away to sign in chooses the nick when the account is there: Google comes back as a new page, an email may load the app again.
const MARK = 'lm.meet.nick';
const mark = (): { near: Near; at: number } | null => { try { const x = JSON.parse(localStorage.getItem(MARK) || 'null'); return x && Date.now() - x.at < 30 * 60_000 ? x : null; } catch { return null; } };
const setMark = (near: Near | null) => { try { if (near) localStorage.setItem(MARK, JSON.stringify({ near, at: Date.now() })); else localStorage.removeItem(MARK); } catch { /* private mode */ } };
/** The nick step is about to come: other greetings wait for it (components/Rewards.tsx). */
export const meetNickAhead = () => Boolean(authMe() && mark());

function nickOpts(state: () => AppState, demo: boolean): NickOpts {
  return {
    need: () => (demo ? Promise.resolve(true) : nickMissing().catch(() => false)),
    // Without a name there is nothing to make a nick of.
    ideas: async (me) => { const s = state(); return myNameNow(s) ? freeNicks({ ...s, settings: { ...s.settings, me } }).catch(() => []) : []; },
    ok: nickOk,
    free: (n) => nickFree(n).then((r) => (r === 'ok' || r === 'taken' || r === 'bad' ? r : ''), () => ''),
    consent: async () => demo || Boolean(cloudMe()) || consentOk() || needConsent('circle'),
    noConsent: _t("Ник хранится на сервере, поэтому без согласия его не взять. Можно вернуться к этому позже."),
    take: (n) => (demo ? Promise.resolve('ok') : takeNick(n, state(), 'onb')),
    share: async (n) => {
      const url = 'https://living-muslim.app', text = _t("Я в Living Muslim, мой ник @{0}. Найди меня в Круге и позови к себе:", cleanNick(n));
      if (navigator.share) { try { await navigator.share({ title: 'Living Muslim', text, url }); return false; } catch (e) { if ((e as Error)?.name === 'AbortError') return false; } }
      try { await navigator.clipboard.writeText(`${text} ${url}`); return true; } catch { return false; }
    },
    seen: () => { if (demo) return; track('nick', 'ask_onb'); void stepShown('nick', null); },
    later: () => { if (!demo) stepAnswer('nick', 'later'); }, // Юсуф and Марьям do not bring it up again for a while
  };
}

export function useMeetNew(a: { state: AppState; update: Update; today: string; fresh: boolean; toCircle: () => void }) {
  const now = useRef(a);
  now.current = a;
  /** The nick step alone; `how` = 'no' when there is no account after all. False: another sheet is open, try again. */
  const askNick = async (near: Near, how: How): Promise<boolean> => {
    const m = window.__lmMeet, state = () => now.current.state, me = state().settings.me;
    if (!m?.nick || (me !== 'm' && me !== 'f')) return true;
    const nick = nickOpts(state, false);
    if (!(await nick.need())) return true;
    const ideas = how === 'no' ? [] : (await within(nick.ideas(me), 5000)) ?? [];
    if (document.querySelector('[aria-modal="true"]')) return false;
    return m.nick({ demo: false, nick, lang: LANG, track: (act) => track('meet', act), onEnd: () => { if (near === 'circle') now.current.toCircle(); } }, me, { near, how, ideas });
  };
  // Back with an account: after «Ты зарегистрирован», once the server has joined this phone to the account.
  useEffect(() => {
    let t = 0, left = 0;
    const look = async () => {
      const x = mark(), me = authMe();
      if (!x || !me) return;
      const joined = (() => { try { return localStorage.getItem(CLAIMED) === me.id; } catch { return false; } })();
      if (document.querySelector('[aria-modal="true"]')) { t = window.setTimeout(look, 700); return; }
      if (!joined) { if (left-- > 0) t = window.setTimeout(look, 700); else setMark(null); return; }
      if (await askNick(x.near, 'google')) setMark(null); else t = window.setTimeout(look, 700);
    };
    const start = () => { clearTimeout(t); left = 25; t = window.setTimeout(look, 1200); };
    start();
    window.addEventListener('lm:auth', start);
    return () => { clearTimeout(t); window.removeEventListener('lm:auth', start); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let t = 0, left = 8, came = false;
    try { came = Boolean(localStorage.getItem('lm.meet.new')); } catch { /* */ }
    const go = async () => {
      const m = window.__lmMeet;
      if (!m) { if (left-- > 0) t = window.setTimeout(go, 500); return; }
      if (!m.wait()) return;
      const demo = m.force && (Boolean(authMe()) || !now.current.fresh); // ?meet=1 on a phone that is already in use: only to look
      if (!demo && (authMe() || !now.current.fresh || !plain())) { m.none(); return; }
      if (document.querySelector('[aria-modal="true"]')) { if (left-- > 0) t = window.setTimeout(go, 1500); else m.none(); return; }
      // Opened from the icon and empty inside: the browser may have been cleaned, so first «Мы уже знакомы?».
      if (!demo && !came && isStandalone() && knowDue() && (await knowMe()) === 'in') { m.none(); return; }
      m.open({
        demo, nick: nickOpts(() => now.current.state, demo),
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
          if (how === 'no') { accountLater(); return; }
          setMark(near);
          // «Позже» at the door of the account: the nick can be taken without it
          const mail = () => { void askEmail('onboard').then((r) => { if (!r?.signedIn && !authMe()) { setMark(null); void askNick(near, 'no'); } }); };
          if (how === 'google' && inTg()) { if (tgFree()) tgOut(); else mail(); } // Google refuses inside Telegram
          else if (how === 'google') signInWithGoogle('onboard', false, LANG);
          else mail();
        },
      });
    };
    t = window.setTimeout(go, came || (isStandalone() && knowDue()) ? 300 : 3000); // from the landing: the talk goes on at once
    return () => clearTimeout(t);
  }, []);
}
