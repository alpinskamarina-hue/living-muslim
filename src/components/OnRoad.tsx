// A call on the road (30.12.2026): «Окошко» on Android, the advice «В дороге» on an iPhone, and «Тебя снова слышно» after another app.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { pipOpen, roadKind, usePip } from '../callPip';
import { _t } from '../i18n';
import { Btn } from './Calls';
import { Ic } from './LIcon';

function RoadSheet({ onClose }: { onClose: () => void }) {
  const h = _t("Звонок и Карты на iPhone");
  return createPortal(
    <div className="vmeet-join">
      <div className="dim" onClick={onClose} />
      <div className="sheet vroom-ask" role="dialog" aria-modal="true" aria-label={h}>
        <h3>{h}</h3>
        <p>{_t("Когда открыто другое приложение, iPhone выключает микрофон. Поэтому оставь звонок на экране, а дорогу слушай голосом.")}</p>
        <ol className="vroad-how">
          <li>{_t("Открой Карты и начни маршрут")}</li>
          <li>{_t("Сразу вернись в Living Muslim")}</li>
          <li>{_t("Говори, а Карты подскажут повороты голосом")}</li>
        </ol>
        <p>{_t("Сделай это до того, как поедешь.")}</p>
        <button type="button" className="pri-btn" onClick={onClose}>{_t("Понятно")}</button>
      </div>
    </div>, document.body);
}

/** The button among the others, or a small one in the header (`top`) where there is no room for a sixth. */
export function RoadBtn({ top }: { top?: boolean }) {
  const [ask, setAsk] = useState(false);
  const pip = usePip(), kind = roadKind();
  if (!kind) return null;
  const label = kind === 'pip' ? _t("Окошко") : _t("В дороге"), icon = kind === 'pip' ? 'pip' : 'car', on = pip === 'open';
  const go = () => { if (kind === 'pip') void pipOpen(); else setAsk(true); };
  return (
    <>
      {top ? <button type="button" className="vroad-top" aria-pressed={kind === 'pip' ? on : undefined} onClick={go}><Ic e={icon} />{label}</button>
        : <Btn cls={on ? 'wht' : ''} on={kind === 'pip' ? on : undefined} label={label} onClick={go}><Ic e={icon} /></Btn>}
      {ask && <RoadSheet onClose={() => setAsk(false)} />}
    </>
  );
}

/** What to say about it on the call screen; `quiet`: for how many seconds the phone kept the microphone off. */
export function RoadNote({ quiet }: { quiet: number }) {
  const pip = usePip();
  if (quiet > 0) return <div className="vcall-why" role="status"><b>{_t("Тебя снова слышно")}</b>{quiet < 60 ? _t("Пока было открыто другое приложение, телефон выключал микрофон. Тебя не слышали {0} сек.", quiet) : _t("Пока было открыто другое приложение, телефон выключал микрофон. Тебя не слышали {0} мин.", Math.round(quiet / 60))}</div>;
  if (pip === 'open') return <div className="vcall-why" role="status"><b>{_t("Окошко открыто")}</b>{_t("Теперь открой Карты: звонок останется поверх них.")}</div>;
  if (pip === 'no') return <div className="vcall-why" role="status"><b>{_t("Окошко не открылось")}</b>{_t("Проверь настройки телефона: Приложения → браузер → «Картинка в картинке». Звонок продолжается и без окошка.")}</div>;
  return null;
}
