// Under «твоя идея уже в приложении!» in the chat: three buttons, the team sees the answer in «Обращения»
// (24.12.2026, mockup /mnt/project-files/feedback-seen approved). One tap sends; the choice can be changed.
import { useState } from 'react';
import type { AiMsg, FbReact } from '../assistant';
import { fbReact, fbReactName } from '../feedback';
import { _t } from '../i18n';
import { Ic } from './LIcon';

const ICON: Partial<Record<FbReact, string>> = { jazak: 'amin', like: 'love' };

export function FbReacts({ fb, onSave }: { fb: NonNullable<AiMsg['fb']>; onSave: (r: FbReact, text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [text, setText] = useState('');
  const [ask, setAsk] = useState(false);
  const send = async (r: FbReact, t = '') => {
    if (busy) return;
    setBusy(true); setErr(false);
    try { if (!(await fbReact(fb.id, r, t))) throw new Error('no'); onSave(r, t); setAsk(r === 'miss' && !t); } catch { setErr(true); }
    setBusy(false);
  };
  return (
    <div className="ai-fbr">
      <div className="ai-book-acts">
        {(['jazak', 'like', 'miss'] as FbReact[]).map((r) => (
          <button key={r} type="button" aria-pressed={fb.react === r} disabled={busy} onClick={() => void send(r)}>{ICON[r] && <Ic e={ICON[r]} />}{fbReactName(r, fb.kind)}</button>
        ))}
      </div>
      {ask && fb.react === 'miss' && (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void send('miss', text.trim()); }}>
          <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={_t("Что не так? Напиши, и команда поправит")} aria-label={_t("Что не так? Напиши, и команда поправит")} />
          <button type="submit" disabled={busy || !text.trim()}>{_t("Отправить")}</button>
        </form>
      )}
      <small role="status">{err ? _t("Не отправилось. Попробуй ещё раз.") : fb.text ? _t("Передано команде ✓ «{0}»", fb.text) : fb.react ? _t("Команда увидит твою реакцию ✓") : _t("Команда увидит твой ответ")}</small>
    </div>
  );
}
