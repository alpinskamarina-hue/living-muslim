import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AGENT_RU, URGENT_KINDS, hmAms, khCall, khCfg, type KhState } from '../khadija';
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

/** The top of «Решить»: Хадиджа's greeting, what came at once and was not opened, what the team brought since her digest. */
export function KhHead({ kh, wait, onOpen, stuck = 0, onBoard }: { kh: KhState | null; wait: number; onOpen: () => void; stuck?: number; onBoard?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!kh) return null;
  const cfg = khCfg(kh.cfg);
  const last = kh.digests[0];
  const fresh = kh.items.filter((x) => !x.digest);
  const urgent = fresh.filter((x) => URGENT_KINDS.has(x.kind) && x.sent);
  const quiet = fresh.filter((x) => !URGENT_KINDS.has(x.kind));
  const h = new Date().toLocaleString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' });
  const hello = +h < 12 ? 'доброе утро' : +h < 18 ? 'добрый день' : 'добрый вечер';
  const mins = Math.max(1, Math.round(wait * 0.7));
  return (
    <div className="kh-head">
      <button type="button" className="kh-hello" onClick={onOpen}>
        <TeamFace id="khadija" size={40} />
        <span>
          Ильгиз, {hello}. {urgent.length ? <b>Срочного: {urgent.length}.</b> : <b>Срочного нет.</b>}{' '}
          {wait ? `Ждут тебя ${wait}, на всё около ${mins} мин. Самое важное первым.` : 'Ничего не ждёт тебя.'}
          <small>{cfg.on ? `Сводки в ${cfg.am} и ${cfg.pm}${last ? ` · последняя в ${hmAms(last.at)}` : ''}` : 'Хадиджа на паузе: помощники пишут тебе сами'}</small>
        </span>
      </button>
      <OwnerPush />
      {stuck > 0 && onBoard && <button type="button" className="kh-fold kh-stuck" onClick={onBoard}><b>Зависли задачи команды: {stuck}</b> дольше 3 дней без движения · Открыть доску ›</button>}
      {urgent.map((x) => (
        <div key={x.id} className="kh-urg"><b>Срочно · {AGENT_RU[x.agent] || x.agent} · {hmAms(x.at)}</b>{x.body}</div>
      ))}
      {quiet.length > 0 && (
        <button type="button" className="kh-fold" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <b>Новое от команды после сводки · {quiet.length}</b> {open ? '▴' : '›'}
          {open && <span className="kh-list">{quiet.map((x) => <span key={x.id}><i>{AGENT_RU[x.agent] || x.agent}, {hmAms(x.at)}:</i> {x.body}</span>)}</span>}
        </button>
      )}
    </div>
  );
}
