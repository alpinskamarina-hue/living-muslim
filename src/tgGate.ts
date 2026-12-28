// A button of the bot opens the app inside Telegram, where its data is not: that browser has a storage of its own. Then
// one plain page says so and opens the real browser (or the installed app on Android) instead of a new empty app.
import { isEn } from './i18n';

/** Only for a phone, a link of the bot (via=tg), and an app with no data here. */
export const tgGateNeeded = () => {
  try { return new URLSearchParams(location.search).get('via') === 'tg' && /android|iphone|ipad|ipod/i.test(navigator.userAgent) && !localStorage.getItem('qadam.v1'); } catch { return false; }
};
export function tgGate(): Promise<void> {
  const t = (ru: string, en: string) => (isEn ? en : ru);
  const u = new URL(location.href); u.searchParams.delete('via');
  const rest = `${u.host}${u.pathname}${u.search}`;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const href = ios ? `x-safari-https://${rest}` : `intent://${rest}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  return new Promise((go) => {
    const d = document.createElement('div');
    d.id = 'tg-gate'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#f7f1e3;color:#2b2a22;display:grid;place-items:center;padding:24px;font:16px/1.5 system-ui,sans-serif';
    const box = document.createElement('div'); box.style.cssText = 'max-width:360px;text-align:center';
    const h = document.createElement('h1'); h.style.cssText = 'font-size:26px;line-height:1.2;margin:0 0 12px'; h.textContent = t('Твой путь в приложении', 'Your path is in the app');
    const p = document.createElement('p'); p.style.cssText = 'margin:0 0 20px'; p.textContent = t('Сейчас открыт браузер Telegram, твоих отметок в нём нет. Открой Living Muslim с иконки на экране или нажми кнопку.', 'This is Telegram\'s own browser, your marks are not here. Open Living Muslim from its icon or press the button.');
    const a = document.createElement('a'); a.href = href; a.textContent = ios ? t('Открыть в Safari', 'Open in Safari') : t('Открыть приложение', 'Open the app');
    a.style.cssText = 'display:block;padding:15px;border-radius:16px;background:#1f5c46;color:#fff;font-weight:700;text-decoration:none';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t('Продолжить здесь', 'Go on here');
    b.style.cssText = 'margin-top:10px;min-height:44px;border:0;background:none;color:inherit;font:inherit;text-decoration:underline';
    b.onclick = () => { d.remove(); go(); };
    box.append(h, p, a, b); d.append(box); document.body.append(d);
  });
}
