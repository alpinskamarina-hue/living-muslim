// «Свой пароль» (07.12.2026, макет утверждён): Профиль → Аккаунт → «Как ты входишь» + sheet to set or change the password.
// If the last real sign-in was more than a day ago, a code by email comes first, so nobody changes the password from a forgotten phone.
import { useEffect, useRef, useState } from 'react';
import { _t, LANG } from '../i18n';
import { authMe, linkEnd, linkEndSeen, linkGoogle, loginInfo, pwLikeMail, sendCode, setPassword, signOutOthers, unlinkGoogle, verifyCode, type LoginInfo } from '../auth';
import { humanToken, warmHuman } from '../human';
import { GoogleG } from './EmailSheet';
import { inTg } from '../inTg';

const DAY = 864e5;

function strength(pw: string) {
  let n = 0;
  if (pw.length >= 8) n++;
  if (pw.length >= 12) n++;
  if (/\d/.test(pw) && /[a-zа-яё]/i.test(pw)) n++;
  if (/[^a-zа-яё0-9]/i.test(pw) || (/[a-zа-я]/.test(pw) && /[A-ZА-Я]/.test(pw))) n++;
  return n;
}

/** bare: «Аккаунт и вход» in the profile, where the page has its own headings and sign-out rows. */
export function LoginWays({ bare }: { bare?: boolean }) {
  const me = authMe();
  const [info, setInfo] = useState<LoginInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState(() => (linkEnd === 'ok' ? _t("Google привязан. Теперь почта и Google открывают этот аккаунт.") : linkEnd === 'fail' ? _t("Google не привязан. Попробуй ещё раз.") : ''));
  const [link, setLink] = useState<'' | 'ask' | 'busy'>(linkEnd === 'busy' ? 'busy' : '');
  useEffect(() => { linkEndSeen(); }, []);
  const unlink = async () => {
    if (!info?.gId || !confirm(_t("Отвязать {0}? Входить сможешь кодом на {1}.", info.gMail, me?.email ?? ''))) return;
    const ok = await unlinkGoogle(info.gId);
    setMsg(ok ? _t("Google отвязан.") : _t("Не получилось. Попробуй ещё раз чуть позже."));
    if (ok) void loginInfo().then(setInfo);
  };
  useEffect(() => { if (me) void loginInfo().then(setInfo); }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return null;
  const pwDate = info?.pwAt ? new Date(info.pwAt).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' }) : '';
  return (
    <>
      {!bare && <h3 className="pf-sub">{_t("Как ты входишь")}</h3>}
      <div className="lw-card">
        <div className="lw-row"><span className="lw-ic" aria-hidden="true">✉</span><span className="lw-t">{bare ? me.email : _t("Код на почту")}<small>{bare ? _t("Код на почту работает всегда") : _t("Всегда работает")}</small></span><span className="lw-tag y">{_t("Есть")}</span></div>
        <div className="lw-row"><span className="lw-ic" aria-hidden="true"><GoogleG /></span><span className="lw-t">Google<small>{info?.google ? info.gMail || _t("Входишь через Google") : bare && inTg() ? _t("Привязать можно в Safari или Chrome") : bare ? _t("Входи одним нажатием в этот же аккаунт") : _t("Можно войти через Google с этой же почтой")}</small></span>{info?.google
          ? bare && info.gId ? <button type="button" className="ds-mini" onClick={() => void unlink()}>{_t("Отвязать")}</button> : <span className="lw-tag y">{_t("Есть")}</span>
          : bare && info && !inTg() ? <button type="button" className="ds-mini" onClick={() => { setMsg(''); setLink('ask'); }}>{_t("Привязать")}</button> : <span className="lw-tag">—</span>}</div>
        <div className="lw-row"><span className="lw-ic" aria-hidden="true">🔑</span><span className="lw-t">{_t("Пароль")}<small>{info?.pwAt ? _t("Задан {0}", pwDate) : _t("Чтобы входить без письма")}</small></span>{bare ? <button type="button" className="ds-mini" onClick={() => { setMsg(''); setOpen(true); }}>{info?.pwAt ? _t("Сменить") : _t("Задать")}</button>
          : info?.pwAt ? <span className="lw-tag y">{_t("Есть")}</span> : <span className="lw-tag n">{_t("Не задан")}</span>}</div>
      </div>
      {!bare && <>
      <button type="button" className="pri-btn big-btn lw-btn" onClick={() => { setMsg(''); setOpen(true); }}>{info?.pwAt ? _t("Сменить пароль") : _t("Задать пароль")}</button>
      <button type="button" className="link-btn lw-others" onClick={async () => {
        if (!confirm(_t("Выйти на всех других телефонах и компьютерах? Здесь ты останешься в аккаунте."))) return;
        setMsg((await signOutOthers()) ? _t("Готово: на других устройствах выполнен выход.") : _t("Не получилось. Попробуй ещё раз чуть позже."));
      }}>{_t("Выйти на всех других устройствах")}</button>
      </>}
      {msg && <p className="lw-msg" role="status">{msg}</p>}
      {link && <LinkGoogle busy={link === 'busy'} onClose={() => setLink('')} />}
      {open && <PasswordSheet email={me.email} fresh={!!info && Date.now() - info.lastSignIn < DAY} had={!!info?.pwAt}
        onClose={(ok) => { setOpen(false); if (ok) { setMsg(_t("Пароль сохранён. Теперь можно входить почтой и паролем.")); void loginInfo().then(setInfo); } }} />}
    </>
  );
}

/** «Привязать Google»: what will happen, then Google itself; or why it did not work (that Google has an account of its own). */
function LinkGoogle({ busy, onClose }: { busy: boolean; onClose: () => void }) {
  const [wait, setWait] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setWait(true); setErr('');
    const r = await linkGoogle();
    setWait(false);
    setErr(r === 'net' ? _t("Нет связи. Проверь интернет.") : r === 'off' ? _t("Привязка пока не включена. Попробуй позже.") : _t("Не получилось. Попробуй ещё раз чуть позже."));
  };
  const head = busy ? _t("Этот Google уже занят") : _t("Привязать Google");
  return (
    <>
      <div className="dim" onClick={() => !wait && onClose()} />
      <div className="sheet em-sheet" role="dialog" aria-modal="true" aria-label={head}>
        <span className="em-grab" aria-hidden="true" />
        <h3 className="em-h">{head}</h3>
        <p className="em-p">{busy ? _t("С ним уже есть отдельный аккаунт в Living Muslim, поэтому привязать его нельзя. Этот аккаунт не изменился.") : _t("Сейчас откроется Google. Выбери свой аккаунт, почта там может быть другой.")}</p>
        {!busy && <ul className="em-why"><li>{_t("Почта и Google откроют один аккаунт")}</li><li>{_t("Круги, ник и привычки не изменятся")}</li><li>{_t("Отвязать можно здесь же")}</li></ul>}
        {err && <p className="em-err" role="alert">{err}</p>}
        <button type="button" className="g-btn" disabled={wait} onClick={() => void go()}><GoogleG />{busy ? _t("Выбрать другой Google") : _t("Выбрать аккаунт Google")}</button>
        <button type="button" className="link-btn em-later" onClick={onClose}>{busy ? _t("Оставить как есть") : _t("Отмена")}</button>
      </div>
    </>
  );
}

export function PasswordSheet({ email, fresh, had, others: others0 = true, onClose }: { email: string; fresh: boolean; had: boolean; others?: boolean; onClose: (ok: boolean) => void }) {
  const [step, setStep] = useState<'code' | 'pw'>(fresh ? 'pw' : 'code');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [others, setOthers] = useState(others0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);

  const send = async () => {
    setBusy(true); setErr('');
    const r = await sendCode(email, '', LANG, await humanToken(box.current));
    setBusy(false);
    if (r === 'ok' || r === 'wait') { setSent(true); if (r === 'wait') setErr(_t("Письмо уже в пути. Новое можно запросить через минуту.")); return; }
    setErr(r === 'net' ? _t("Нет связи. Проверь интернет.") : _t("Не получилось отправить письмо. Попробуй ещё раз чуть позже."));
  };
  const check = async () => {
    const c = code.replace(/\D/g, '');
    if (c.length < 6) { setErr(_t("Код не подошёл или устарел. Проверь письмо или запроси новый.")); return; }
    setBusy(true); setErr('');
    const s = await verifyCode(email, c);
    setBusy(false);
    if (!s) { setErr(_t("Код не подошёл или устарел. Проверь письмо или запроси новый.")); return; }
    setStep('pw');
  };
  const save = async () => {
    if (pw.length < 8) { setErr(_t("Пароль должен быть не короче 8 символов.")); return; }
    if (pwLikeMail(pw, email)) { setErr(_t("Пароль не должен быть похож на почту.")); return; }
    if (pw !== pw2) { setErr(_t("Пароли не совпадают.")); return; }
    setBusy(true); setErr('');
    const r = await setPassword(pw, others, LANG);
    setBusy(false);
    if (r === 'ok') { onClose(true); return; }
    if (r === 'reauth') { setStep('code'); setSent(false); setErr(_t("Для безопасности подтверди почту кодом.")); return; }
    setErr(r === 'same' ? _t("Это твой прежний пароль. Придумай новый.") : r === 'weak' ? _t("Пароль слишком простой. Добавь цифры или другие буквы.") : r === 'net' ? _t("Нет связи. Проверь интернет.") : _t("Не получилось. Попробуй ещё раз чуть позже."));
  };

  const n = pw ? strength(pw) : 0;
  const okLen = pw.length >= 8, okSame = !!pw && pw === pw2;
  return (
    <>
      <div className="dim" onClick={() => !busy && onClose(false)} />
      <div className="sheet em-sheet" role="dialog" aria-modal="true" aria-label={_t("Свой пароль")}>
        <span className="em-grab" aria-hidden="true" />
        {step === 'code' ? (
          <form onSubmit={(e) => { e.preventDefault(); void (sent ? check() : send()); }}>
            <h3 className="em-h">{_t("Сначала подтверди почту")}</h3>
            <p className="em-p">{sent ? _t("Отправили код на {0}. Он действует 10 минут. Если письма нет, загляни в «Спам».", email) : _t("Ты входил больше суток назад. Пришлём код на {0}, так никто не сменит пароль с забытого телефона.", email)}</p>
            {sent && <input className="em-in em-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder={_t("Код из письма")} aria-label={_t("Код из письма")}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />}
            <div ref={box} className="em-ts" />
            {err && <p className="em-err" role="alert">{err}</p>}
            <button type="submit" className="pri-btn big-btn" disabled={busy} onFocus={() => warmHuman(box.current)}>{busy ? _t("Проверяю…") : sent ? _t("Дальше") : _t("Прислать код")}</button>
            {sent && <button type="button" className="link-btn em-later" disabled={busy} onClick={() => { setCode(''); void send(); }}>{_t("Отправить ещё раз")}</button>}
            <button type="button" className="link-btn em-later" onClick={() => onClose(false)}>{_t("Отмена")}</button>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <h3 className="em-h">{had ? _t("Сменить пароль") : _t("Свой пароль")}</h3>
            <p className="em-p">{_t("Для {0}. Код на почту и Google тоже продолжат работать.", email)}</p>
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            <div className="pw-fld">
              <input className="em-in" type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} placeholder={_t("Новый пароль")} aria-label={_t("Новый пароль")} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
              <button type="button" className="pw-eye" onClick={() => setShow(!show)}>{show ? _t("Скрыть") : _t("Показать")}</button>
            </div>
            <div className="pw-meter" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} className={i < n ? 'y' : ''} />)}</div>
            <input className="em-in" type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={72} placeholder={_t("Ещё раз")} aria-label={_t("Ещё раз")} value={pw2} onChange={(e) => setPw2(e.target.value)} />
            <p className="pw-rules"><span className={okLen ? 'y' : ''}>{okLen ? '✓' : '○'} {_t("не меньше 8 символов")}</span><span className={okSame ? 'y' : ''}>{okSame ? '✓' : '○'} {_t("совпадают")}</span></p>
            <label className="em-chk"><input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} /><span>{others0 ? _t("Выйти на других устройствах (советуем)") : _t("Выйти на других устройствах")}</span></label>
            {err && <p className="em-err" role="alert">{err}</p>}
            <button type="submit" className="pri-btn big-btn" disabled={busy}>{busy ? _t("Сохраняю…") : _t("Сохранить пароль")}</button>
            <button type="button" className="link-btn em-later" onClick={() => onClose(false)}>{_t("Отмена")}</button>
          </form>
        )}
      </div>
    </>
  );
}
