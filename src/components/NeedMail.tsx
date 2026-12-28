// «Двое вчера не смогли войти» in «Нужно от тебя» (28.12.2026, макет mail-safe, экран 4). «Написать им» opens the text of
// the short letter; it leaves only by «Отправить».
import { useState } from 'react';
import { missedLetter } from '../mailMissed.js';
import { mailMissedOk, mailMissedWrite, missedLine, missedTitle, type Missed } from '../mailCodes';
import type { Need } from './NeedYou';

function LetterBody({ xs, reload }: { xs: Missed[]; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);
  const ru = xs.filter((x) => x.lang !== 'en').length, langs = [...(ru ? [false] : []), ...(ru < xs.length ? [true] : [])];
  const go = async () => {
    setBusy(true); setMsg('');
    const r = await mailMissedWrite(xs.map((x) => x.email));
    setBusy(false);
    if (!r) { setMsg('Не отправилось. Проверь интернет и попробуй ещё раз.'); return; }
    setMsg(r.sent ? `Отправлено писем: ${r.sent}.${r.bad ? ` Не ушло: ${r.bad}, попробуй ещё раз.` : ''}` : r.bad ? 'Письма не ушли. Попробуй ещё раз позже.' : 'Писать уже некому: все вошли или письмо им уже ушло.');
    if (!r.bad) { setDone(true); await mailMissedOk().catch(() => null); setTimeout(reload, 2500); }
  };
  return (
    <div className="need-letter">
      <small>Кому: {xs.map((x) => x.email).join(', ')}</small>
      {langs.map((en) => { const t = missedLetter(en); return (
        <div key={String(en)} className="need-mail"><b>{t.subject}</b><p>{t.hi}</p>{t.p.map((p) => <p key={p}>{p}</p>)}<p><u>{t.btn}</u></p><p>{t.end}</p></div>
      ); })}
      {!done && <button type="button" className="hqx-btn g" disabled={busy} onClick={() => void go()}>{busy ? 'Отправляю…' : 'Отправить'}</button>}
      {msg && <p className="need-msg" role="status">{msg}</p>}
    </div>
  );
}

export function missedNeed(xs: Missed[] | null, reload: () => void): Need | null {
  if (!xs?.length) return null;
  const to = xs.filter((x) => x.st === 'ok');
  const ok = { t: 'Понятно', run: async () => { try { await mailMissedOk(); return ''; } catch { return 'Не сохранилось. Проверь интернет.'; } } };
  return {
    key: 'mailmiss', agent: 'hakim', who: 'Хаким · регистрация', q: missedTitle(xs), rows: xs.slice(0, 6).map((x) => [x.email, missedLine(x)]), p: xs.length > 6 ? `И ещё ${xs.length - 6}, все в Аналитике.` : '',
    no: 'ничего не отправится', min: 1, pts: 14, urgent: false, n: xs.length, open: to.length ? 'Показать письмо' : 'Почему так',
    ...(to.length ? { main: { t: 'Написать им', run: async () => 'Это письмо уйдёт, только если нажмёшь «Отправить».' }, alt: ok } : { main: ok }),
    body: to.length ? <LetterBody xs={to} reload={reload} /> : <p>Им не написать: их почта не принимает письма. Форма уже подсказала им проверить адрес или войти через Google.</p>,
  };
}
