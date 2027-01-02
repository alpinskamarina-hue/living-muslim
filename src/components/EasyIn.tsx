// «Входить без письма?»: after coming back by a code (rules: src/easyIn.ts). Google, a password, or not now.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { _t } from '../i18n';
import { authMe, linkEasy, linkEnd, linkEndSeen, linkGoogle } from '../auth';
import { easyDue, easyShown, keepData } from '../easyIn';
import { inTg } from '../inTg';
import { useMe } from '../regStatus';
import { track } from '../usage';
import { GoogleG } from './EmailSheet';
import { PasswordSheet } from './PasswordSheet';

type Step = '' | 'ask' | 'pw' | 'pwOk' | 'gOk';

export function EasyInHost({ ready, she }: { ready: boolean; she: boolean }) {
  const me = useMe();
  const [step, setStep] = useState<Step>(() => (linkEnd === 'ok' && linkEasy ? 'gOk' : ''));
  const [n, setN] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (step === 'gOk') linkEndSeen(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setN(null);
    if (!me) return;
    void keepData();
    let live = true;
    void easyDue().then((x) => { if (live) setN(x); });
    return () => { live = false; };
  }, [me?.id]);
  // After «С возвращением» and every other window: the screen has been free for two seconds.
  useEffect(() => {
    if (n === null || !ready) return;
    let free = 0;
    const t = setInterval(() => {
      free = document.hidden || document.querySelector('[aria-modal="true"]') ? 0 : free + 1;
      if (free < 2) return;
      clearInterval(t); setN(null);
      if (!authMe()) return;
      easyShown(n); track('save', 'easy_see'); setStep('ask');
    }, 1000);
    return () => clearInterval(t);
  }, [n, ready]);

  if (!me || !step) return null;
  const close = () => setStep('');
  if (step === 'pw') return createPortal(<PasswordSheet email={me.email} fresh had={false} others={false} onClose={(ok) => { if (ok) track('save', 'easy_pw_ok'); setStep(ok ? 'pwOk' : 'ask'); }} />, document.body);
  const google = async () => {
    setBusy(true); setErr(''); track('save', 'easy_google');
    const r = await linkGoogle(true);
    setBusy(false);
    setErr(r === 'net' ? _t("Нет связи. Проверь интернет.") : _t("Не получилось. Попробуй ещё раз чуть позже."));
  };
  const head = step === 'ask' ? _t("Входить без письма?") : step === 'pwOk' ? _t("Пароль сохранён") : _t("Google привязан");
  return createPortal(
    <>
      <div className="dim" />
      <div className={`sheet em-sheet ez${step === 'ask' ? '' : ' ez-ok'}`} role="dialog" aria-modal="true" aria-label={head}>
        <span className="em-grab" aria-hidden="true" />
        {step === 'ask' ? <>
          <h3 className="em-h">{head}</h3>
          <p className="em-p">{she ? _t("Ты снова вошла по коду. Выбери способ побыстрее, и в следующий раз письмо не понадобится.") : _t("Ты снова вошёл по коду. Выбери способ побыстрее, и в следующий раз письмо не понадобится.")}</p>
          {!inTg() && <button type="button" className="g-btn" disabled={busy} onClick={() => void google()}><GoogleG />{_t("Привязать Google")}</button>}
          <button type="button" className="g-btn ez-pw" disabled={busy} onClick={() => { track('save', 'easy_pw'); setStep('pw'); }}>{_t("Задать пароль")}</button>
          {err && <p className="em-err" role="alert">{err}</p>}
          <button type="button" className="link-btn em-later" disabled={busy} onClick={() => { track('save', 'easy_no'); close(); }}>{_t("Не сейчас")}</button>
          <p className="em-note">{_t("Код на почту тоже останется. Изменить можно здесь: Профиль → Аккаунт и вход.")}</p>
        </> : <>
          <div className="rg-big" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 12.5 10 17.5 19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
          <h3 className="em-h">{head}</h3>
          <p className="em-p" role="status">{step === 'pwOk' ? _t("В следующий раз нажми «Войти» и выбери «Пароль». Письмо ждать не нужно.") : _t("В следующий раз нажми «Войти» и выбери Google. Письмо ждать не нужно.")}</p>
          <button type="button" className="pri-btn big-btn" onClick={close} autoFocus>{_t("Хорошо")}</button>
        </>}
      </div>
    </>, document.body);
}
