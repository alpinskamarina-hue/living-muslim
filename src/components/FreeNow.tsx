// 26.12.2026 (Ильгиз): no prices anywhere while everything is free. Instead of a price every paid service shows this plaque:
// free now, paid functions come later. With payments on (svcStore PAY_ON / ?store=pay) it is gone and the prices are back.
import { _t } from '../i18n';
import { FREE_NOW, PAID_LATER, payMode } from '../svcStore';

/** One line for the first screen of a mini-app; `full` with the whole sentence, `title` instead of «Сейчас бесплатно». */
export function FreeNow({ full, title }: { full?: boolean; title?: string }) {
  if (payMode()) return null;
  return (
    <div className={`la-ban soft free-now${full ? ' full' : ''}`}>
      <b>{title ?? FREE_NOW()}</b>
      <span>{full ? PAID_LATER() : _t("Платные функции появятся позже")}</span>
    </div>
  );
}
