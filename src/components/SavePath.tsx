// «Сохрани свой путь»: the account as insurance (29.12.2026, mockup /mnt/project-files/save-path, approved). When the browser is
// cleaned, everything a guest has is gone, the icon on the home screen included (Android keeps both in one place).
// 1. SaveOffer: right after installing, and once more at 3 days in a row (rules: src/emailAsk.ts).
// 2. KnowMeHost: opened from the icon and empty inside: «Мы уже знакомы?» before the meeting of a newcomer (src/meetNew.ts).
// 3. PathNums: what came back, on «С возвращением» (RegStatus.tsx).
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ANCHORS, type AppState, type Settings } from '../types';
import { _t } from '../i18n';
import { addDays, plural } from '../dates';
import { AiFace } from '../aiLook';
import { askEmail, type Why } from '../emailAsk';
import { authMe } from '../auth';
import { activeDays } from '../cweek';
import { track } from '../usage';
import { stepAnswer } from '../steps';
import { GoogleG } from './EmailSheet';

type Num = [number, string];
const prayed = (s: AppState): Num => { const n = Object.values(s.prayers ?? {}).reduce((a, d) => a + ANCHORS.filter((x) => d?.[x]).length, 0); return [n, plural(n, _t("намаз"), _t("намаза"), _t("намазов"))]; };
const habits = (s: AppState): Num => { const n = (s.habits ?? []).filter((h) => h.status !== 'archived').length; return [n, plural(n, _t("привычка"), _t("привычки"), _t("привычек"))]; };
function Nums({ list }: { list: Num[] }) {
  const some = list.filter(([n]) => n > 0);
  return some.length ? <div className="sp-nums">{some.map(([n, t]) => <div key={t}><b>{n}</b>{t}</div>)}</div> : null;
}
/** «164 намаза · 34 дня пути · 5 привычек». */
export function PathNums({ state }: { state: AppState }) {
  const d = new Set([...Object.entries(state.prayers ?? {}), ...Object.entries(state.log ?? {})].filter(([, x]) => Object.keys(x ?? {}).length).map(([k]) => k)).size;
  return <Nums list={[prayed(state), [d, plural(d, _t("день пути"), _t("дня пути"), _t("дней пути"))], habits(state)]} />;
}

export function SaveOffer({ why, state, today, onGoogle, onMail, onLater }: { why: Why; state: AppState; today: string; onGoogle: () => void; onMail: () => void; onLater: () => void }) {
  const again = why === 'streak';
  const days = new Set(activeDays(state, today, 60));
  let row = 0; while (days.has(addDays(today, -row))) row++;
  const act = (a: string) => track('save', `${why}_${a}`);
  useEffect(() => { act('see'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="rmd-head"><AiFace s={state.settings} size={52} /><h3>{again ? _t("{0} {1} подряд, МашаАллах!", row, plural(row, _t("день"), _t("дня"), _t("дней"))) : _t("Сохрани свой путь")}</h3></div>
      {again && <Nums list={[prayed(state), [row, plural(row, _t("день подряд"), _t("дня подряд"), _t("дней подряд"))], habits(state)]} />}
      <p className="em-p">{again ? _t("Всё это пока только на этом телефоне. Сохраним, чтобы отметки, круги и переписки не пропали?")
        : _t("Если почистить браузер или сменить телефон, твои отметки, круги и переписки пропадут. С аккаунтом они вернутся.")}</p>
      <button type="button" className="g-btn" onClick={() => { act('google'); onGoogle(); }}><GoogleG />{_t("Продолжить с Google")}</button>
      <button type="button" className="g-btn sp-mail" onClick={() => { act('mail'); onMail(); }}>{_t("По почте, без пароля")}</button>
      <button type="button" className="link-btn em-later" onClick={() => { act('later'); stepAnswer('acct', again ? 'no' : 'later'); onLater(); }}>{again ? _t("Не нужно") : _t("Позже")}</button>
    </>
  );
}

// Left for an account from this offer (Google comes back as a new page): the end says «Твой путь сохранён».
const MARK = 'lm.savepath';
export const savingPath = () => { try { localStorage.setItem(MARK, String(Date.now())); } catch { /* */ } };
export function pathSaved(clear = false): boolean {
  try { const t = Number(localStorage.getItem(MARK)); if (clear) localStorage.removeItem(MARK); return Boolean(t) && Date.now() - t < 30 * 60_000; } catch { return false; }
}

const KNEW = 'lm.knew';
export const knowDue = () => { try { return !authMe() && !localStorage.getItem(KNEW); } catch { return false; } };
type End = 'in' | 'new';
let opener: ((done: (e: End) => void) => void) | null = null;
export const knowMe = (): Promise<End> => new Promise((done) => { if (opener) opener(done); else done('new'); });

export function KnowMeHost() {
  const [open, setOpen] = useState<{ done: (e: End) => void } | null>(null);
  const [away, setAway] = useState(false); // the sign-in sheet is open
  useEffect(() => { opener = (done) => { track('save', 'know_see'); setOpen({ done }); }; return () => { opener = null; }; }, []);
  if (!open) return null;
  const end = (e: End) => { open.done(e); setOpen(null); };
  const back = async () => {
    track('save', 'know_yes'); setAway(true);
    const r = await askEmail('back');
    if (r?.signedIn || authMe()) end('in'); else setAway(false);
  };
  return createPortal(
    <div className="fr km" role="dialog" aria-modal={away ? undefined : true} aria-labelledby="km-h">
      <div className="fr-in">
        <AiFace s={{ me: 'm' } as Settings} size={84} className="fr-face" />
        <h2 id="km-h">{_t("Ас-саляму алейкум!")}<br />{_t("Мы уже знакомы?")}</h2>
        <p>{_t("Если у тебя есть аккаунт, я верну всё, что было.")}</p>
        <div className="km-box">
          <button type="button" className="pri-btn big-btn" onClick={() => void back()}>{_t("Да, вернуть мой путь")}</button>
          <button type="button" className="g-btn" onClick={() => { track('save', 'know_new'); try { localStorage.setItem(KNEW, '1'); } catch { /* */ } end('new'); }}>{_t("Нет, я здесь впервые")}</button>
        </div>
        <small className="km-why">{_t("Телефон мог стереть данные приложения вместе с историей браузера.")}</small>
      </div>
    </div>, document.body);
}
