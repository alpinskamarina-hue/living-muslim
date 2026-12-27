// «Выйти из круга», «Передать круг и выйти», «Удалить круг», and what everyone sees afterwards
// (27.12.2026, mockup /mnt/project-files/circle-leave/mockup.png). Server part: supabase/circle-leave.sql.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { callGuard, enterCircle, forgetCircle, kindId } from '../cloud';
import { deleteIt, goneSeen, hasLeave, leaveIt, restoreIt, useGone, type Mine } from '../circleLeave';
import { plural } from '../dates';
import { _t, _tj, LOC } from '../i18n';
import { Ic } from './LIcon';

const day = (iso: string) => new Date(iso).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });

function Ask({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet cleave-ask" role="dialog" aria-modal="true" aria-label={title}><h3>{title}</h3>{children}</div>
    </>, document.body);
}
const Points = ({ list }: { list: string[] }) => <ol className="cleave-pts">{list.map((x) => <li key={x}>{x}</li>)}</ol>;

export interface LeaveMember { id: string; name: string; color?: string; avatarUrl?: string }

/** The last section of «Данные круга». `old`: what to show while the server does not have circle-leave.sql. */
export function LeaveCircle({ code, title, isOwner, others, old }: { code: string; title: string; isOwner: boolean; others: LeaveMember[]; old?: ReactNode }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [ask, setAsk] = useState<'' | 'leave' | 'next' | 'delete'>('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { let a = true; void hasLeave().then((h) => { if (a) setOn(h); }); return () => { a = false; }; }, []);
  if (on === null) return null;
  if (!on) return <>{old}</>;
  const open = (k: typeof ask) => { setErr(''); setNext(''); setAsk(k); };
  const close = () => { if (!busy) setAsk(''); };
  const run = async (f: () => Promise<string>) => {
    if (!callGuard.ask()) return;
    setBusy(true); setErr('');
    const r = await f();
    if (r === 'ok') {
      forgetCircle(code);
      try { sessionStorage.setItem('lm.tab', 'circle'); } catch { /* */ }
      location.reload();
      return;
    }
    setBusy(false);
    setErr(r === 'next' ? _t("Этого человека уже нет в круге. Выбери другого.") : r === 'not_owner' ? _t("Удалить круг может только хозяин.") : _t("Не получилось. Проверь интернет и попробуй ещё раз."));
  };
  const n = others.length + 1;
  return (
    <div className="cleave">
      {!isOwner && <button type="button" className="cleave-row bad" onClick={() => open('leave')}><Ic e="exit" /><span><b>{_t("Выйти из круга")}</b><small>{_t("остальные останутся")}</small></span></button>}
      {isOwner && others.length > 0 && <button type="button" className="cleave-row" onClick={() => open('next')}><Ic e="key" /><span><b>{_t("Передать круг и выйти")}</b><small>{_t("выберешь, кто станет хозяином")}</small></span></button>}
      {isOwner && <button type="button" className="cleave-row bad" onClick={() => open('delete')}><Ic e="trash" /><span><b>{_t("Удалить круг")}</b><small>{others.length ? _t("для всех участников") : _t("в нём только ты")}</small></span></button>}

      {ask === 'leave' && (
        <Ask title={_t("Выйти из круга «{0}»?", title)} onClose={close}>
          <Points list={[_t("Круг и чат исчезнут у тебя из списка."), _t("Твой итог дня больше не виден участникам. Твои сообщения в чате останутся."), _t("Вернуться можно по новому приглашению.")]} />
          {err && <p className="warn" role="alert">{err}</p>}
          <button type="button" className="pri-btn cleave-bad" disabled={busy} onClick={() => void run(() => leaveIt(code))}>{busy ? _t("Выхожу…") : _t("Выйти из круга")}</button>
          <button type="button" className="link-btn" disabled={busy} onClick={close}>{_t("Остаться")}</button>
        </Ask>
      )}
      {ask === 'next' && (
        <Ask title={_t("Кто станет хозяином?")} onClose={close}>
          <div className="cleave-list" role="radiogroup" aria-label={_t("Кто станет хозяином?")}>
            {others.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={next === m.id} onClick={() => setNext(m.id)}>
                {m.avatarUrl ? <img src={m.avatarUrl} alt="" /> : <i style={{ background: m.color || '#1f7a4d' }}>{(m.name || '?').slice(0, 1).toUpperCase()}</i>}
                <b>{m.name}</b><em aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="tiny">{_t("Новый хозяин сможет звать и убирать людей и удалить круг. Твой итог дня исчезнет из круга, а сообщения в чате останутся.")}</p>
          {err && <p className="warn" role="alert">{err}</p>}
          <button type="button" className="pri-btn" disabled={busy || !next} onClick={() => void run(() => leaveIt(code, next))}>{busy ? _t("Передаю…") : _t("Передать и выйти")}</button>
          <button type="button" className="link-btn" disabled={busy} onClick={close}>{_t("Отмена")}</button>
        </Ask>
      )}
      {ask === 'delete' && (
        <Ask title={_t("Удалить круг «{0}»?", title)} onClose={close}>
          <Points list={[
            others.length ? _t("Круг исчезнет у всех. Сейчас в нём {0} {1}.", n, plural(n, _t("участник"), _t("участника"), _t("участников"))) : _t("Круг исчезнет из твоего списка."),
            _t("Вместе с ним пропадут чат, фото, голосовые и общие дела."), _t("7 дней его можно вернуть, потом он стирается навсегда.")]} />
          {err && <p className="warn" role="alert">{err}</p>}
          <button type="button" className="pri-btn cleave-bad" disabled={busy} onClick={() => void run(() => deleteIt(code))}>{busy ? _t("Удаляю…") : others.length ? _t("Удалить у всех") : _t("Удалить круг")}</button>
          <button type="button" className="link-btn" disabled={busy} onClick={close}>{_t("Не удалять")}</button>
        </Ask>
      )}
    </div>
  );
}

const HID = 'lm.goneHid';
const hidden = (): string[] => { try { return JSON.parse(localStorage.getItem(HID) || '[]') as string[]; } catch { return []; } };

/** On top of the list of circles: «Вернуть круг» for the one who deleted it, «Тимур удалил круг» for the members. */
export function GoneCards() {
  const { mine, gone } = useGone();
  const [hid, setHid] = useState(hidden);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  if (!mine.length && !gone.length) return null;
  const hide = (c: string) => { const l = [...hid, c].slice(-50); setHid(l); try { localStorage.setItem(HID, JSON.stringify(l)); } catch { /* */ } };
  const back = async (m: Mine) => {
    setBusy(m.code); setErr('');
    const r = await restoreIt(m.code);
    if (r) { try { localStorage.setItem(HID, JSON.stringify(hid.filter((x) => x !== m.code))); } catch { /* */ } enterCircle({ code: r.code, title: r.title || _t("Круг"), kind: kindId(r.kind) }); return; }
    setBusy('');
    setErr(r === null ? _t("Этот круг уже нельзя вернуть.") : _t("Не получилось. Проверь интернет и попробуй ещё раз."));
  };
  return (
    <div className="cgone">
      {gone.map((x) => (
        <div key={x.code} className="cgone-c" role="status">
          <b>{x.g === 'f' ? _t("{0} удалила круг «{1}»", x.by || _t("Хозяйка"), x.title || _t("Круг")) : _t("{0} удалил круг «{1}»", x.by || _t("Хозяин"), x.title || _t("Круг"))}</b>
          <p>{_t("Чат и общие дела этого круга больше не открываются.")}</p>
          <button type="button" className="ghost-btn" onClick={() => void goneSeen(x.code)}>{_t("Понятно")}</button>
        </div>
      ))}
      {mine.map((m) => (hid.includes(m.code) ? (
        <p key={m.code} className="cgone-s">{_tj("Удалён «{0}»", m.title || _t("Круг"))} · <button type="button" className="link-btn" disabled={busy === m.code} onClick={() => void back(m)}>{_t("вернуть до {0}", day(m.until))}</button></p>
      ) : (
        <div key={m.code} className="cgone-c my" role="status">
          <button type="button" className="cgone-x" aria-label={_t("Скрыть")} onClick={() => hide(m.code)}>×</button>
          <b>{_t("Круг «{0}» удалён", m.title || _t("Круг"))}</b>
          <p>{_t("Вернуть со всеми сообщениями можно до {0}.", day(m.until))}</p>
          <button type="button" className="pri-btn" disabled={busy === m.code} onClick={() => void back(m)}>{busy === m.code ? _t("Возвращаю…") : _t("Вернуть круг")}</button>
        </div>
      )))}
      {err && <p className="warn" role="alert">{err}</p>}
    </div>
  );
}
