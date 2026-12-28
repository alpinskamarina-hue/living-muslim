// The consent sheet (макет 07.12.2026, screens 3 and 4): both boxes unticked, the button works only after both.
// «Не сейчас» keeps everything on the phone (the action that wanted the server does not happen).
import { useEffect, useState } from 'react';
import { _t, LANG } from '../i18n';
import { syncConsent, acceptUpdate, type CWhy, DOCS_NEWS_EN, DOCS_NEWS_RU, DOCS_VER, dueOnOpen, giveConsent, registerConsentSheet } from '../consent';

const A = ({ h, t }: { h: string; t: string }) => <a href={h} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>{t}</a>;
const verDate = () => new Date(`${DOCS_VER}T12:00:00`).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

/** Mounted once in App: answers needConsent() and shows «Мы обновили условия» / the sheet for existing users on open. */
export function ConsentHost({ hasServer }: { hasServer: boolean }) {
  const [open, setOpen] = useState<{ why: CWhy; done: (ok: boolean) => void } | null>(null);
  useEffect(() => {
    registerConsentSheet((why) => new Promise<boolean>((res) => setOpen({ why, done: res })));
    // The record on the server needs a session: send it on open and right after signing in (deduplicated there).
    const sync = () => { void syncConsent(); };
    sync(); window.addEventListener('lm:auth', sync);
    return () => { registerConsentSheet(null); window.removeEventListener('lm:auth', sync); };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => { const d = dueOnOpen(hasServer); if (d) setOpen((o) => o ?? { why: d, done: () => {} }); }, 3500);
    return () => clearTimeout(t);
  }, [hasServer]);
  if (!open) return null;
  const close = (ok: boolean) => { open.done(ok); setOpen(null); };
  return open.why === 'update' ? <UpdateSheet onClose={close} /> : <ConsentSheet why={open.why} onClose={close} />;
}

function ConsentSheet({ why, onClose }: { why: CWhy; onClose: (ok: boolean) => void }) {
  const [terms, setTerms] = useState(false);
  const [faith, setFaith] = useState(false);
  const where = why === 'circle' ? _t("Круги хранятся на нашем сервере в ЕС.")
    : why === 'nikah' ? _t("Анкета никаха хранится на нашем сервере в ЕС.")
      : why === 'cloud' ? _t("Копия в облаке хранится на нашем сервере в ЕС.")
        : why === 'existing' ? _t("Часть твоих данных (вход, круги, копия) уже хранится на нашем сервере в ЕС. Мы обновили документы и просим подтвердить согласие.")
          : _t("Аккаунт хранится на нашем сервере в ЕС.");
  const ok = () => { giveConsent(); onClose(true); };
  return (
    <>
      <div className="dim cs-dim" onClick={() => onClose(false)} />
      <div className="sheet em-sheet cs-sheet" role="dialog" aria-modal="true" aria-label={_t("Перед тем как сохранить на сервере")}>
        <span className="em-grab" aria-hidden="true" />
        <h3 className="em-h">{why === 'existing' ? _t("Подтверди согласие") : _t("Перед тем как сохранить на сервере")}</h3>
        <p className="em-p">{where} {_t("Отметки намазов и участие в кругах говорят о твоей вере, поэтому закон просит твоё явное согласие.")}</p>
        <label className="cs-chk">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>{_t("Принимаю")} <A h="/terms" t={_t("Условия")} />, <A h="/rules" t={_t("Правила сообщества")} /> {_t("и")} <A h="/privacy" t={_t("Политику конфиденциальности")} /> <em>{_t("обязательно")}</em></span>
        </label>
        <label className="cs-chk">
          <input type="checkbox" checked={faith} onChange={(e) => setFaith(e.target.checked)} />
          <span>{_t("Согласен(на), чтобы Living Muslim хранил данные о моей религиозной практике (намазы, круги, анкеты) для работы приложения")} <em>{_t("обязательно")}</em>
            <small>{_t("Ст. 9 GDPR. Отозвать можно в Профиль → Аккаунт и вход → Мои согласия.")}</small></span>
        </label>
        <button type="button" className="pri-btn big-btn" disabled={!terms || !faith} onClick={ok}>{_t("Согласен, продолжить")}</button>
        <button type="button" className="link-btn em-later" onClick={() => onClose(false)}>{why === 'existing' ? _t("Позже") : _t("Не сейчас, оставить всё на телефоне")}</button>
      </div>
    </>
  );
}

function UpdateSheet({ onClose }: { onClose: (ok: boolean) => void }) {
  const news = LANG === 'en' ? DOCS_NEWS_EN : DOCS_NEWS_RU;
  return (
    <>
      <div className="dim cs-dim" />
      <div className="sheet em-sheet cs-sheet" role="dialog" aria-modal="true" aria-label={_t("Мы обновили условия")}>
        <span className="em-grab" aria-hidden="true" />
        <h3 className="em-h">{_t("Мы обновили условия")}</h3>
        <p className="em-p">{_t("С {0}:", verDate())}</p>
        <ul className="em-why">{news.map((n) => <li key={n}>{n}</li>)}</ul>
        <p className="em-p"><A h="/terms" t={_t("Условия")} /> · <A h="/privacy" t={_t("Конфиденциальность")} /> · <A h="/rules" t={_t("Правила сообщества")} /></p>
        <button type="button" className="pri-btn big-btn" onClick={() => { acceptUpdate(); onClose(true); }}>{_t("Понятно, принимаю")}</button>
        <a className="link-btn em-later" href="/privacy#rights" target="_blank" rel="noopener" onClick={() => onClose(false)}>{_t("Не согласен: как удалить аккаунт")}</a>
      </div>
    </>
  );
}
