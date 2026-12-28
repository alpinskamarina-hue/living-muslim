import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { authMe, signOut } from '../auth';
import { _t } from '../i18n';

/** Account button on standalone service pages (05.12.2026, Nasim: the yellow letter «М» was unclear).
 *  A plain person icon; tap → menu with the email, «Открыть Living Muslim» and «Выйти». */
export function AccountBtn() {
  const me = authMe();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !menu.current?.contains(t)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  if (!me) return null;
  const out = async () => { await signOut(); location.reload(); };
  return (
    <div className="hp-acc" ref={box}>
      <button type="button" className="hp-me" aria-label={_t("Мой аккаунт")} aria-expanded={open} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) }); setOpen((o) => !o); }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="8.5" r="3.6" /><path d="M4.8 19.5c1.3-3.3 4-5 7.2-5s5.9 1.7 7.2 5" />
        </svg>
      </button>
      {open && createPortal(
        <div className="hp-acc-menu" role="menu" ref={menu} style={{ top: pos.top, right: pos.right }}>
          <small>{_t("Аккаунт")}</small>
          <b>{me.email}</b>
          <a role="menuitem" href="/app/">{_t("Открыть Living Muslim")}</a>
          <button type="button" role="menuitem" onClick={out}>{_t("Выйти")}</button>
        </div>,
        document.body,
      )}
    </div>
  );
}
