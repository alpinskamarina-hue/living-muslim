import { useEffect, useRef, useState } from 'react';
import { Ic } from './LIcon';
import { isCloud } from '../cloud';
import { canPrompt, isIOS, isStandalone, onInstallChange, promptInstall } from '../push';
import { _t, isEn } from '../i18n';
import { LockIc } from './DataGuard';
import { movePack } from '../iosMove';

// «Поставь на главный экран» at the bottom of Today (Nasim, 19.11): only on the standalone site, only while
// the app is not installed. Android/desktop Chrome: the system install window. iPhone: the steps in Safari (public/install.js).

const HIDE = 'lm.installHide';
const HIDE_DAYS = 14;
const hiddenNow = () => { try { const t = Number(localStorage.getItem(HIDE) || 0); return t > 0 && Date.now() - t < HIDE_DAYS * 86400000; } catch { return false; } };
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

export function InstallBanner() {
  const [, bump] = useState(0);
  const [hidden, setHidden] = useState(hiddenNow);
  const [sheet, setSheet] = useState(false);
  useEffect(() => onInstallChange(() => bump((n) => n + 1)), []);
  if (!isCloud || isStandalone()) return null;
  const can = canPrompt();
  const show = !hidden && (can || isIOS() || isPhone());
  const install = async () => {
    if (can) { await promptInstall(); bump((n) => n + 1); return; }
    setSheet(true);
  };
  const hide = () => { try { localStorage.setItem(HIDE, String(Date.now())); } catch { /* */ } setHidden(true); };
  return (
    <>
      {show && (
        <div className="ib">
          <span className="ib-ic"><LockIc s={24} /></span>
          <div className="ib-t">
            <b>{_t("Твои данные только у тебя")}</b>
            <span>{_t("Поставь на главный экран: телефон будет беречь твой прогресс")}</span>
          </div>
          <button type="button" className="ib-go" onClick={install}>{_t("Поставить")}</button>
          <button type="button" className="ib-x" onClick={hide} aria-label={_t("Скрыть")}><Ic e="✕" /></button>
        </div>
      )}
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
    </>
  );
}

/** How to put the app on this phone: public/install.js draws it, the same sheet as on the landing. */
export function InstallSheet({ onClose }: { onClose: () => void }) {
  const end = useRef(onClose);
  end.current = onClose;
  useEffect(() => {
    if (isIOS()) void movePack();
    const inst = window.__lmInst;
    if (!inst) { end.current(); return; }
    inst.open({ en: isEn, close: () => end.current() });
    return () => inst.drop();
  }, []);
  return null;
}
