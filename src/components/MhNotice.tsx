// What a person sees after Мухтасиб or the owner acted (07.12.2026, mockup /mnt/project-files/muhtasib screen 6):
// not silence, a polite explanation with the reason, a hadith, «Правила» and «Не согласен» (EU Digital Services Act).
// Mounted once in App; checks on open, after sign-in, on return to the app (at most every 10 minutes) and on ?mh=1.
import { useEffect, useState } from 'react';
import { _t, LANG } from '../i18n';
import { mhAppeal, mhMine, mhSeen, type MhNotice } from '../muhtasib';

const TITLE: Record<string, string> = {
  hidden: 'Сообщение временно скрыто', warn: 'Предупреждение', mute7: 'Писать пока нельзя', ban: 'Решение по аккаунту', ban_del: 'Решение по аккаунту',
  del: 'Сообщение удалено', nikah_fix: 'Поправь одно, и анкету покажем', nikah_help: 'Подсказка по твоей анкете', nikah_ok: 'Анкета одобрена', teach_ok: 'Ты проверенная учительница', teach_on: 'Ты проверенная учительница', nikah_age: 'Никах открыт с 18 лет', nikah_slow: 'Проверка займёт чуть дольше', nikah_fake: 'Решение по анкете', ask_doc: 'Нужен ещё документ',
  thanks: 'Мы разобрали твою жалобу', nothing: 'Мы разобрали твою жалобу', restore: 'Сообщение снова видно', appeal_ok: 'Решение отменено', appeal_no: 'Ответ на «Не согласен»',
};

export function MhNoticeHost() {
  const [list, setList] = useState<MhNotice[]>([]);
  const [mode, setMode] = useState<'read' | 'appeal' | 'sent'>('read');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let last = 0;
    const check = (force = false) => {
      if (!force && Date.now() - last < 600000) return;
      last = Date.now();
      mhMine().then((r) => { if (r?.notices?.length) setList(r.notices.filter((n) => n.appeal_st !== 'wait')); }).catch(() => {});
    };
    const t = setTimeout(() => check(true), /[?&]mh=1/.test(location.search) ? 800 : 4500);
    const onAuth = () => check(true);
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('lm:auth', onAuth);
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(t); window.removeEventListener('lm:auth', onAuth); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  const n = list[0];
  if (!n) return null;
  const close = () => { void mhSeen(n.id); setList((l) => l.slice(1)); setMode('read'); setText(''); };
  const send = async () => {
    const t = text.trim();
    if (t.length < 3) return;
    setBusy(true);
    const ok = await mhAppeal(n.id, t).catch(() => false);
    setBusy(false);
    if (ok) setMode('sent'); else alert(_t('Не получилось отправить. Попробуй ещё раз.'));
  };
  const body = LANG === 'en' ? n.en || n.ru : n.ru;
  return (
    <>
      <div className="dim cs-dim" onClick={mode === 'appeal' ? undefined : close} />
      <div className="sheet em-sheet mhn-sheet" role="dialog" aria-modal="true" aria-label={_t(TITLE[n.kind] ?? 'Сообщение от команды')}>
        <span className="em-grab" aria-hidden="true" />
        <p className="mhn-from"><span className="mhn-logo">LM</span>Living Muslim · {_t('команда')}</p>
        <h3 className="em-h">{_t(TITLE[n.kind] ?? 'Сообщение от команды')}</h3>
        {mode === 'sent' ? (
          <>
            <p className="em-p">{_t('Спасибо. Твой ответ прочитает человек, а не программа. Ответ придёт сюда в течение 3 дней.')}</p>
            <button type="button" className="pri-btn big-btn" onClick={close}>{_t('Понятно')}</button>
          </>
        ) : mode === 'appeal' ? (
          <>
            <p className="em-p">{_t('Напиши, почему ты не согласен(на), в 1–2 предложениях. Твой ответ прочитает человек, а не программа.')}</p>
            <textarea className="mhn-ta" rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
            <button type="button" className="pri-btn big-btn" disabled={busy || text.trim().length < 3} onClick={send}>{busy ? '…' : _t('Отправить')}</button>
            <button type="button" className="link-btn em-later" onClick={() => setMode('read')}>{_t('Назад')}</button>
          </>
        ) : (
          <>
            <p className="em-p mhn-body">{body}</p>
            {n.kind === 'nikah_fix' || n.kind === 'nikah_ok' ? (
              <a className="pri-btn big-btn mhn-go" href="/nikah/my" onClick={() => { void mhSeen(n.id); }}>{n.kind === 'nikah_fix' ? _t('Исправить анкету') : _t('Смотреть анкеты рядом')}</a>
            ) : n.kind === 'nikah_help' ? (
              <a className="pri-btn big-btn mhn-go" href="/nikah/my" onClick={() => { void mhSeen(n.id); }}>{_t('Открыть Никах')}</a>
            ) : n.kind === 'teach_ok' ? (
              <a className="pri-btn big-btn mhn-go" href="/app/?go=teach" onClick={() => { void mhSeen(n.id); }}>{_t('Создать круг для учениц')}</a>
            ) : <button type="button" className="pri-btn big-btn" onClick={close}>{_t('Понятно')}</button>}
            <div className="mhn-row">
              {(n.kind === 'nikah_fix' || n.kind === 'nikah_ok' || n.kind === 'nikah_help' || n.kind === 'teach_ok') && <button type="button" className="ghost-btn" onClick={close}>{_t('Позже')}</button>}
              {n.can_appeal && <button type="button" className="ghost-btn" onClick={() => setMode('appeal')}>{_t('Не согласен')}</button>}
              <a className="ghost-btn" href="/rules" target="_blank" rel="noopener">{_t('Правила')}</a>
            </div>
          </>
        )}
      </div>
    </>
  );
}
