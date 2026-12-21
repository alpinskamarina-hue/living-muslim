// «Плакат для этой мечети» (QR-плакаты, mockup approved 05.12.2026): from a mosque's card on /mosques. Choose the
// poster and the language, then print (or save as PDF) the page the server draws, or send it to the imam.
import { useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { posterCode, posterPrintUrl, type PosterKind } from '../poster';
import { track } from '../usage';

type Lang = 'ru' | 'en' | 'both';
const KINDS: [PosterKind, string, () => string, () => string][] = [
  ['prayer', '🕰', () => _t("Время намаза"), () => _t("Главный, на весь год")],
  ['ramadan', '🌙', () => _t("Рамадан"), () => _t("Сухур и ифтар")],
  ['khutba', '🎙', () => _t("Пятница: перевод хутбы"), () => _t("Маленькая табличка A6")],
];

export function PosterMaker({ m, onClose }: { m: { id: string; name: string; addr?: string; lat: number; lng: number }; onClose: () => void }) {
  const [kind, setKind] = useState<PosterKind>('prayer');
  const [lang, setLang] = useState<Lang>(LANG === 'en' ? 'en' : 'ru');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const langs = (): ('ru' | 'en')[] => (lang === 'both' ? ['ru', 'en'] : [lang]);
  const go = async (how: 'print' | 'wa') => {
    setErr(false);
    // a window opened right on the tap is not blocked; the address comes once the code is there
    const w = how === 'print' ? window.open('about:blank', '_blank') : null;
    setBusy(true);
    const code = await posterCode(m, kind);
    setBusy(false);
    if (!code) { w?.close(); setErr(true); return; }
    track('mosques', how === 'print' ? `poster_${kind}` : `poster_wa`);
    const urls = langs().map((l) => posterPrintUrl(code, kind, l));
    if (how === 'print') {
      if (w) w.location.href = urls[0]; else location.href = urls[0];
      for (const u of urls.slice(1)) window.open(u, '_blank');
      return;
    }
    const text = _tj("Ассаляму алейкум! Сделал(а) плакат для мечети «{0}»: QR ведёт на время намаза этой мечети, бесплатно и без рекламы. Можно повесить? {1}", m.name, urls.join(' '));
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };
  return (
    <div className="pm-card">
      <button type="button" className="mq-x" onClick={onClose} aria-label={_t("Закрыть")}>×</button>
      <b className="pm-h">{_t("Плакат для мечети")}</b>
      <p className="tiny left">{_t("Распечатай и повесь с разрешения имама. QR ведёт на время намаза именно этой мечети.")}</p>
      <div className="pm-l">{_t("Какой плакат")}</div>
      {KINDS.map(([k, ic, h, sub]) => (
        <button key={k} type="button" className={`pm-opt${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
          <i aria-hidden="true">{ic}</i><span><b>{h()}</b><small>{sub()}</small></span>
        </button>
      ))}
      <div className="pm-l">{_t("Язык")}</div>
      <div className="seg" role="group" aria-label={_t("Язык")}>
        {(['ru', 'en', 'both'] as const).map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{l === 'ru' ? _t("Русский") : l === 'en' ? 'English' : _t("Оба")}</button>)}
      </div>
      <button type="button" className="pri-btn" disabled={busy} onClick={() => void go('print')}>{busy ? _t("Готовлю…") : _t("Распечатать или скачать PDF")}</button>
      <button type="button" className="ghost-btn" disabled={busy} onClick={() => void go('wa')}>{_t("Отправить в WhatsApp имаму")}</button>
      {err && <p className="q-msg left">{_t("Не получилось, проверь интернет и попробуй ещё раз.")}</p>}
      <p className="tiny left">{_t("Перед тем как повесить, спроси разрешения у имама или управляющего мечети. На плакате нет цен и рекламы.")}</p>
    </div>
  );
}
