// «Отзывается на имя» (27.12.2026): the small part of it that is seen. Once she asks for leave to wait for her name, later there is
// only a green dot by her button while the microphone waits. The listening itself: src/ears.ts.
import { useEffect, useRef, useState } from 'react';
import { type Called, type EarsAt, ears, earsOn, setEars } from '../ears';
import { _t } from '../i18n';
import { meetWho } from '../meet';

export const herName = () => (meetWho() === 'owner' ? _t("Хадиджа") : _t("Марьям"));
export function useEarsOn() {
  const [on, setOn] = useState(earsOn);
  useEffect(() => { const f = () => setOn(earsOn()); addEventListener('lm:ears', f); return () => removeEventListener('lm:ears', f); }, []);
  return on;
}

export function Ears({ onCall, dot }: { onCall: (c: Called) => void; dot: boolean }) {
  const on = useEarsOn(), call = useRef(onCall), tapped = useRef(false);
  call.current = onCall;
  const [at, setAt] = useState<EarsAt>('off');
  const [hid, setHid] = useState(false);
  useEffect(() => (on === '1' ? ears({ hit: (c) => call.current(c), at: setAt }, tapped.current) : undefined), [on]);
  if (on === '') return !dot ? null : (
    <div className="ears-ask" role="dialog" aria-label={_t("Позвать по имени")}>
      <b>{_t("Позови меня: «{0}»", herName())}</b>
      <p>{_t("Я отвечу голосом. Пока приложение открыто, микрофон ждёт моё имя. Короткие кусочки речи проверяет сервер и не хранит.")}</p>
      <div>
        <button type="button" className="go" onClick={() => { tapped.current = true; setEars(true); }}>{_t("Включить")}</button>
        <button type="button" onClick={() => setEars(false)}>{_t("Не нужно")}</button>
      </div>
    </div>
  );
  if (on !== '1' || !dot) return null;
  // It must be seen that she does not hear: a silent helper looks broken.
  if ((at === 'touch' || at === 'no') && !hid) return (
    <div className="ears-ask" role="status">
      <b>{at === 'touch' ? _t("Коснись экрана") : _t("Я тебя не слышу")}</b>
      <p>{at === 'touch' ? _t("После этого я услышу своё имя: «{0}».", herName()) : _t("Нет доступа к микрофону. Разреши его для этого сайта в настройках телефона или браузера.")}</p>
      {at === 'no' && <div><button type="button" className="go" onClick={() => setHid(true)}>{_t("Понятно")}</button><button type="button" onClick={() => setEars(false)}>{_t("Выключить")}</button></div>}
    </div>
  );
  return at === 'on' || at === 'ask' ? <i className={`ears-dot${at === 'ask' ? ' ask' : ''}`} role="img" aria-label={_t("{0} ждёт своё имя", herName())} /> : null;
}

/** Профиль → Помощник. */
export function EarsSwitch() {
  const on = useEarsOn();
  if (!meetWho()) return null;
  return (
    <>
      <h4 className="ai-h">{_t("Голос")}</h4>
      <label className="ai-switch">
        <span><b>{_t("Отзываться на имя «{0}»", herName())}</b><small>{_t("Пока приложение открыто, микрофон ждёт имя. Короткие кусочки речи проверяет сервер и не хранит.")}</small></span>
        <input type="checkbox" checked={on === '1'} onChange={(e) => setEars(e.target.checked)} />
      </label>
    </>
  );
}
