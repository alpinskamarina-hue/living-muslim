// «Твои данные — только у тебя» (макет 04.12, утверждён): the cloud copy for people who signed in, kept in sync
// between their devices (07.12: phone and laptop see the same marks), and the one-time choice at 7 days.
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AppState } from '../types';
import { _t } from '../i18n';
import { isCloud } from '../cloud';
import { activeDays } from '../cweek';
import { askEmail } from '../emailAsk';
import { canPrompt, isStandalone, promptInstall } from '../push';
import { cloudOn, isEmpty, noteChange, safeAskDue, safeAskSeen, signedIn, syncNow } from '../dataSafe';
import { watchCircles } from '../circlesSync';
import { InstallSheet } from './InstallBanner';
import { plural } from '../dates';
import { movePack, needsMove } from '../iosMove';

const SAVE_AFTER = 3000;
/** How often an open app looks for changes from the person's other devices (a small question to the server). */
const LOOK_EVERY = 20_000;

export function DataGuard({ state, today, replace, hold }: { state: AppState; today: string; replace: Dispatch<SetStateAction<AppState>>; hold?: boolean }) {
  const [ask, setAsk] = useState(false);
  const [steps, setSteps] = useState(false);
  const [came, setCame] = useState(0);
  const last = useRef(state);
  last.current = state;

  // Sync between devices (07.12): every change here is noted with its time; merged copies from the cloud are not.
  const prev = useRef(state);
  const merged = useRef<AppState | null>(null);
  useEffect(() => {
    if (state !== prev.current && state !== merged.current) noteChange(prev.current, state);
    prev.current = state;
  }, [state]);
  const sync = useRef<() => void>(() => {});
  sync.current = () => {
    if (!isCloud || !cloudOn()) return;
    void syncNow(() => last.current, (fn) => replace((cur) => { const n = fn(cur); if (n !== cur) merged.current = n; return n; }))
      .then((n) => { if (n > 0) setCame(n); });
  };
  // On open, on sign-in, when the app comes back to the screen, every 20 s while it is open,
  // a few seconds after each change, and when it goes to the background.
  useEffect(() => {
    if (!isCloud) return;
    const go = () => sync.current();
    const vis = () => go();
    go();
    window.addEventListener('lm:auth', go);
    window.addEventListener('lm-sync', go);
    window.addEventListener('focus', go);
    document.addEventListener('visibilitychange', vis);
    const iv = setInterval(() => { if (document.visibilityState === 'visible') go(); }, LOOK_EVERY);
    return () => { window.removeEventListener('lm:auth', go); window.removeEventListener('lm-sync', go); window.removeEventListener('focus', go); document.removeEventListener('visibilitychange', vis); clearInterval(iv); };
  }, []);
  // The list of circles is the same on all devices (28.12.2026).
  useEffect(() => (isCloud ? watchCircles() : undefined), []);
  useEffect(() => {
    if (!isCloud || !cloudOn() || state === merged.current) return;
    const t = setTimeout(() => sync.current(), SAVE_AFTER);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => { if (!came) return; const t = setTimeout(() => setCame(0), 5000); return () => clearTimeout(t); }, [came]);

  // iPhone in Safari: keep the encrypted moving copy fresh, so the home-screen app starts with everything (iosMove.ts).
  useEffect(() => {
    if (!isCloud || !needsMove() || isEmpty(state)) return;
    const t = setTimeout(() => { void movePack(); }, 6000);
    return () => clearTimeout(t);
  }, [state]);
  const [moved, setMoved] = useState(() => { try { const x = sessionStorage.getItem('lm.movedFromSafari'); sessionStorage.removeItem('lm.movedFromSafari'); return Boolean(x); } catch { return false; } });
  useEffect(() => { if (!moved) return; const t = setTimeout(() => setMoved(false), 6000); return () => clearTimeout(t); }, [moved]);

  // The one-time choice: 7 days with marks, not on the home screen yet, and not on a day the app already asked for an email.
  // Not on an open that already greets with «С возвращением»: one sheet at a time, this one waits for another day.
  const held = useRef(false);
  if (hold) held.current = true;
  const days7 = activeDays(state, today, 90).length >= 7;
  useEffect(() => {
    if (!isCloud || !days7 || isStandalone() || !safeAskDue()) return;
    try { const a = JSON.parse(localStorage.getItem('lm.ask') || '{}'); if (a.last && Date.now() - a.last < 864e5) return; } catch { /* */ }
    const t = setTimeout(() => { if (!held.current) setAsk(true); }, 2500);
    return () => clearTimeout(t);
  }, [days7]);

  if (came) return <div className="ds-toast" role="status"><CloudIc /> {_t("Подтянули {0} {1} с другого устройства", came, plural(came, _t("отметку"), _t("отметки"), _t("отметок")))}</div>;
  if (moved) return <div className="ds-toast" role="status"><ShieldIc s={18} /> {_t("Твой прогресс перенесён из Safari. Теперь он хранится в приложении")}</div>;
  if (steps) return <InstallSheet onClose={() => setSteps(false)} />;
  if (!ask) return null;
  const close = (later: boolean) => { safeAskSeen(later); setAsk(false); };
  const home = async () => {
    close(false);
    if (canPrompt()) { await promptInstall(); return; }
    setSteps(true);
  };
  const cloud = signedIn() && cloudOn();
  return (
    <>
      <div className="dim" onClick={() => close(true)} />
      <div className="sheet ds-sheet" role="dialog" aria-label={_t("Твои данные")}>
        <div className="grab" />
        <div className="ds-shield" aria-hidden="true"><ShieldIc /></div>
        <h3 className="ds-h">{(() => { const n = activeDays(state, today, 90).length; return _t("{0} {1} пути. МашаАллах!", n, plural(n, _t("день"), _t("дня"), _t("дней"))); })()}</h3>
        <p className="ds-p">{cloud ? <>{_t("Твои привычки, намазы и заметки хранятся на этом устройстве и в твоём аккаунте. Видишь их только ты.")}</> : <>{_t("Твои привычки, намазы и заметки хранятся ")}<b>{_t("только на этом телефоне")}</b>{_t(". Не на нашем сервере. Никто, кроме тебя, их не видит. Выбери, как их сберечь:")}</>}</p>
        <button type="button" className="ds-ch rec" onClick={home}>
          <span className="ds-ic" aria-hidden="true"><PhoneIc /></span>
          <span><b>{_t("На главный экран")} <em className="ds-tag">{_t("приватно")}</em></b><small>{_t("Без аккаунта и почты. Данные остаются у тебя, а телефон бережёт их надёжнее, чем вкладка браузера.")}</small></span>
        </button>
        <button type="button" className="ds-ch" disabled={cloud} onClick={() => { close(false); void askEmail('backup'); }}>
          <span className="ds-ic" aria-hidden="true"><CloudIc /></span>
          <span><b>{cloud ? _t("✓ Копия в облаке включена") : _t("Копия в облаке")}</b><small>{_t("Войди через Google или почту. Прогресс вернётся на новом телефоне.")}</small></span>
        </button>
        <button type="button" className="link-btn ds-later" onClick={() => close(true)}>{_t("Позже")}</button>
      </div>
    </>
  );
}

export function ShieldIc({ c = '#fbf4e6', s = 28 }: { c?: string; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;
}
export function LockIc({ c = '#11553a', s = 20 }: { c?: string; s?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.2" strokeLinecap="round"><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
}
function PhoneIc() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18h2" /></svg>;
}
function CloudIc() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z" /></svg>;
}
