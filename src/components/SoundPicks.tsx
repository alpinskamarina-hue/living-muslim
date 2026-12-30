// Профиль → Настройки → Уведомления → «Звуки» (30.12.2026, Ильгиз: «пускай все будут, пускай люди в настройках выберут»).
import { useEffect, useState } from 'react';
import { setSoundPick, setSoundsOn, SOUNDS, soundPick, soundsOn, trySound, tryStop, type SndKind } from '../sounds';
import { _t } from '../i18n';

export function SoundPicks() {
  const [on, setOn] = useState(soundsOn);
  const [open, setOpen] = useState<SndKind | ''>('');
  const [v, setV] = useState<Record<SndKind, string>>(() => ({ ring: soundPick('ring'), msg: soundPick('msg'), room: soundPick('room') }));
  useEffect(() => tryStop, []);
  const all = SOUNDS();
  const T: Record<SndKind, string> = { ring: _t("Звонок"), msg: _t("Новое сообщение"), room: _t("Вход и выход в разговоре") };
  const pick = (k: SndKind, id: string) => { setSoundPick(k, id); setV({ ...v, [k]: id }); trySound(k); };
  return (
    <>
      <div className="rmd-box">
        <label className="rmd-row">
          <span><b>{_t("Звуки в приложении")}</b><small>{_t("новое сообщение, вход и выход в разговоре круга")}</small></span>
          <span className="switch"><input type="checkbox" role="switch" checked={on} onChange={(e) => { setSoundsOn(e.target.checked); setOn(e.target.checked); }} /><span /></span>
        </label>
        {(['ring', 'msg', 'room'] as const).filter((k) => on || k === 'ring').map((k) => (
          <div key={k} className="snd-kind">
            <button type="button" className="rmd-row" aria-expanded={open === k} onClick={() => { tryStop(); setOpen(open === k ? '' : k); }}>
              <span><b>{T[k]}</b><small>{all[k].find((x) => x.id === v[k])?.name}</small></span><i className="snd-arr" aria-hidden="true">{open === k ? '▾' : '›'}</i>
            </button>
            {open === k && (
              <div role="radiogroup" aria-label={T[k]}>
                {all[k].map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={v[k] === x.id} className={`snd-one${v[k] === x.id ? ' on' : ''}`} onClick={() => pick(k, x.id)}>
                    <i className="snd-dot" aria-hidden="true" /><span><b>{x.name}</b><small>{x.sub}</small></span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="snd-note">{_t("Нажми на звук, чтобы послушать. Они звучат, когда приложение открыто. Когда закрыто, телефон подаёт свой обычный сигнал.")}</p>
    </>
  );
}
