// The three things a form says about the letter with the code (28.12.2026, макет /mnt/project-files/mail-safe/mockup.png):
// a slip in the address, where to look for the letter, why it did not come. The landing says the same (landing/index.html).
import { useEffect, useState } from 'react';
import { _t } from '../i18n';
import type { MailSt } from '../mailHelp';

export function MailTypo({ to, yes, no }: { to: string; yes: () => void; no: () => void }) {
  return (
    <div className="em-typo" role="alert">
      <span>{_t("Похоже на опечатку. Может быть, так?")}</span><b>{to}</b>
      <div><button type="button" className="pri-btn" onClick={yes}>{_t("Да, исправить")}</button><button type="button" className="em-keep" onClick={no}>{_t("Оставить мой")}</button></div>
    </div>
  );
}

export function MailStatus({ st }: { st: MailSt | '' }) {
  return (
    <div className={`em-st${st === 'ok' ? ' ok' : ''}`} role="status">
      <b>{st === 'ok' ? `✓ ${_t("Почта приняла письмо")}` : st === 'slow' ? _t("Почта задерживает письмо, обычно на пару минут") : _t("Письмо отправлено, обычно приходит за минуту")}</b>
      <span><i>1</i>{_t("Ищи письмо от Living Muslim, код прямо в теме")}</span>
      <span><i>2</i>{_t("Нет во «Входящих»? Посмотри папку «Спам»")}</span>
    </div>
  );
}

export function MailLostBox({ st }: { st: MailSt | '' }) {
  return (
    <p className="em-lost" role="alert">
      {st === 'noaddr' ? <><b>{_t("Такого адреса нет.")}</b> {_t("Почта вернула письмо. Проверь, нет ли лишней или пропущенной буквы.")}</>
        : st === 'full' ? <><b>{_t("В твоём ящике нет места.")}</b> {_t("Освободи его или возьми другую почту.")}</>
        : <><b>{_t("Почта не приняла письмо.")}</b> {_t("Возьми другую почту или войди через Google.")}</>}
    </p>
  );
}

/** «Отправить ещё раз» opens a minute after the last letter: sooner the service refuses. */
export function MailResend({ from, busy, go }: { from: number; busy: boolean; go: () => void }) {
  const [now, setNow] = useState(Date.now());
  const left = Math.ceil((from + 60000 - now) / 1000);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setNow(Date.now()), 1000); return () => clearTimeout(t); }, [now, left]);
  return (
    <>
      <button type="button" className="link-btn em-later" disabled={busy || left > 0} onClick={go}>{left > 0 ? _t("Отправить ещё раз через {0}", left >= 60 ? '1:00' : `0:${String(left).padStart(2, '0')}`) : _t("Отправить ещё раз")}</button>
      <p className="em-note">{_t("Если код запрошен дважды, подходит только последний.")}</p>
    </>
  );
}
