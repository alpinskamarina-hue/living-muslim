import { useEffect, useState } from 'react';
import { AGENT_RU, URGENT_KINDS, hmAms, khCall, type KhState } from '../khadija';
import { ownerPushCheck, ownerPushOn } from '../push';

/**
 * «Пуши команды на этот телефон» (08.12.2026, разбор команды). Since 07.12 no push reached Ильгиз: his phone's
 * subscription was gone and nothing said so. Each visit links this phone again quietly; with no subscription a band
 * with «Включить» shows. On a laptop (no pushes wanted there) «Не здесь» hides it for this browser.
 */
function OwnerPush() {
  const [st, setSt] = useState<'on' | 'off' | 'denied' | 'no' | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [hide, setHide] = useState(() => { try { return localStorage.getItem('lm-kh-push-hide') === '1'; } catch { return false; } });
  useEffect(() => { ownerPushCheck(khCall).then(setSt).catch(() => setSt(null)); }, []);
  if ((st !== 'off' && st !== 'denied') || hide) return null;
  const on = async () => {
    setBusy(true); setMsg('');
    const e = await ownerPushOn(khCall).catch(() => 'Не получилось, попробуй ещё раз.');
    setBusy(false);
    if (e) setMsg(e); else setSt('on');
  };
  return (
    <div className="kh-urg kh-push">
      <b>Пуши команды не приходят на этот телефон</b>
      Срочное и сводки Хадиджи сейчас видны, только когда ты открываешь Штаб.
      {st === 'denied' && ' Уведомления для living-muslim.app запрещены в настройках браузера: разреши их там (значок замка у адреса → Уведомления), потом открой Штаб снова.'}
      <span className="kh-push-btns">
        {st === 'off' && <button type="button" className="pri-btn" disabled={busy} onClick={on}>{busy ? 'Включаю…' : 'Включить пуши здесь'}</button>}
        <button type="button" className="ghost-btn" onClick={() => { try { localStorage.setItem('lm-kh-push-hide', '1'); } catch { /* */ } setHide(true); }}>Не здесь</button>
      </span>
      {msg && <small>{msg}</small>}
    </div>
  );
}

/** The top of «Решить»: what came at once and was not opened, and «Включить пуши здесь». The greeting is in NeedYou.tsx;
 *  what the team brought after her digest is in her room (26.12.2026, макет hq-clear: only what needs him). */
export function KhHead({ kh }: { kh: KhState | null }) {
  if (!kh) return null;
  const urgent = kh.items.filter((x) => !x.digest && URGENT_KINDS.has(x.kind) && x.sent);
  return (
    <div className="kh-head">
      <OwnerPush />
      {urgent.map((x) => (
        <div key={x.id} className="kh-urg"><b>Срочно · {AGENT_RU[x.agent] || x.agent} · {hmAms(x.at)}</b>{x.body}</div>
      ))}
    </div>
  );
}
