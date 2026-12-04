// «Твои данные — только у тебя» (макет 04.12, утверждён): the cloud copy for people who signed in, the
// «Вернуть мой прогресс» sheet on a new phone, and the one-time choice at 7 days (home screen or cloud).
import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types';
import { _t, LOC } from '../i18n';
import { isCloud } from '../cloud';
import { activeDays } from '../cweek';
import { askEmail } from '../emailAsk';
import { canPrompt, isStandalone, promptInstall } from '../push';
import { cloudGet, cloudOn, cloudPeek, cloudSave, isEmpty, restoreAsked, restoreDone, safeAskDue, safeAskSeen, signedIn, statsOf, type Peek } from '../dataSafe';
import { InstallSheet } from './InstallBanner';
import { plural } from '../dates';
import { movePack, needsMove } from '../iosMove';

const SAVE_AFTER = 8000;

export function DataGuard({ state, today, replace }: { state: AppState; today: string; replace: (s: AppState) => void }) {
  const [peek, setPeek] = useState<Peek | null>(null);
  const [ready, setReady] = useState(() => !signedIn() || restoreAsked());
  const [ask, setAsk] = useState(false);
  const [steps, setSteps] = useState(false);
  const last = useRef(state);
  last.current = state;

  // New phone (or first sign-in here): is there a copy in the cloud worth bringing back?
  useEffect(() => {
    if (!isCloud || ready || !cloudOn()) { if (!ready) setReady(true); return; }
    let live = true;
    void cloudPeek().then((p) => {
      if (!live) return;
      const mine = statsOf(last.current);
      if (p?.stats && (p.stats.marks > mine.marks || (p.stats.habits > 0 && isEmpty(last.current)))) setPeek(p);
      else { restoreDone(); setReady(true); }
    });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Save to the cloud a few seconds after each change, and when the app goes to the background.
  useEffect(() => {
    if (!isCloud || !ready || !cloudOn()) return;
    const t = setTimeout(() => { void cloudSave(last.current); }, SAVE_AFTER);
    return () => clearTimeout(t);
  }, [state, ready]);
  useEffect(() => {
    if (!isCloud) return;
    const f = () => { if (document.visibilityState === 'hidden' && ready && cloudOn()) void cloudSave(last.current); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, [ready]);

  // iPhone in Safari: keep the encrypted moving copy fresh, so the home-screen app starts with everything (iosMove.ts).
  useEffect(() => {
    if (!isCloud || !needsMove() || isEmpty(state)) return;
    const t = setTimeout(() => { void movePack(); }, 6000);
    return () => clearTimeout(t);
  }, [state]);
  const [moved, setMoved] = useState(() => { try { const x = sessionStorage.getItem('lm.movedFromSafari'); sessionStorage.removeItem('lm.movedFromSafari'); return Boolean(x); } catch { return false; } });
  useEffect(() => { if (!moved) return; const t = setTimeout(() => setMoved(false), 6000); return () => clearTimeout(t); }, [moved]);

  // The one-time choice: 7 days with marks, not on the home screen yet, and not on a day the app already asked for an email.
  const days7 = activeDays(state, today, 90).length >= 7;
  useEffect(() => {
    if (!isCloud || !days7 || isStandalone() || !safeAskDue() || peek) return;
    try { const a = JSON.parse(localStorage.getItem('lm.ask') || '{}'); if (a.last && Date.now() - a.last < 864e5) return; } catch { /* */ }
    const t = setTimeout(() => setAsk(true), 2500);
    return () => clearTimeout(t);
  }, [days7, peek]);

  if (peek) {
    const st = peek.stats;
    const when = new Date(peek.updated_at);
    const fresh = isEmpty(state);
    const done = (s: AppState | null) => { restoreDone(); setPeek(null); setReady(true); if (s) replace(s); };
    return (
      <>
        <div className="dim" />
        <div className="sheet ds-sheet" role="dialog" aria-label={_t("Вернуть мой прогресс")}>
          <div className="grab" />
          <div className="ds-shield cloud" aria-hidden="true"><CloudIc /></div>
          <h3 className="ds-h">{_t("С возвращением")}</h3>
          <p className="ds-p">{_t("Нашли твою копию в облаке от {0}", when.toLocaleString(LOC, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}</p>
          <div className="ds-sum">
            {_t("{0} {1} · {2} {3} пути", st.habits, plural(st.habits, _t("привычка"), _t("привычки"), _t("привычек")), st.days, plural(st.days, _t("день"), _t("дня"), _t("дней")))}<br />
            {_t("{0} {1}", st.marks, plural(st.marks, _t("отметка"), _t("отметки"), _t("отметок")))}{st.notes ? ` · ${_t("{0} {1}", st.notes, plural(st.notes, _t("заметка"), _t("заметки"), _t("заметок")))}` : ''}
          </div>
          <button type="button" className="pri-btn big-btn" onClick={async () => { const d = await cloudGet(); done(d && Array.isArray(d.habits) ? d : null); }}>{_t("Вернуть мой прогресс")}</button>
          <button type="button" className="ghost-btn" onClick={() => done(null)}>{fresh ? _t("Начать с чистого листа") : _t("Оставить как на этом телефоне")}</button>
          <p className="ds-note">{_t("Копия видна только тебе. Выключить: Профиль → Настройки → Данные")}</p>
        </div>
      </>
    );
  }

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
        <p className="ds-p">{_t("Твои привычки, намазы и заметки хранятся ")}<b>{_t("только на этом телефоне")}</b>{_t(". Не на нашем сервере. Никто, кроме тебя, их не видит. Выбери, как их сберечь:")}</p>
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
