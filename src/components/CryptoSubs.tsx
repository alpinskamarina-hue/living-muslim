import { useEffect, useState } from 'react';
import { _t, _tj, LOC } from '../i18n';
import { type CryptoSub, SUB_NAME, mySubs, subGet, subOrder, subStop, coinLabel } from '../cryptoPay';
import { cloudMe } from '../cloud';
import { CryptoPay } from './CryptoPay';
import { useCryptoOk } from '../region';

// «Мои ежемесячные» (06.12.2026, макет /mnt/project-files/crypto-pay/monthly/mockup.png, экран 4): monthly crypto
// payments of mine — what is paid, when the next one is, «Оплатить сейчас», «Остановить». Nothing is charged by itself.

const fmt = (d: string) => new Date(d).toLocaleDateString(LOC, { day: 'numeric', month: 'long' });

export function CryptoSubs({ only, bump = 0 }: { only?: 'pro' | 'sadaqa'; bump?: number }) {
  const [list, setList] = useState<CryptoSub[] | null>(null);
  const [paying, setPaying] = useState<CryptoSub | null>(null);
  const [busy, setBusy] = useState('');
  const cryptoOk = useCryptoOk();
  const load = () => { if (cloudMe()) mySubs().then(setList); };
  useEffect(load, [bump]);
  const rows = (list ?? []).filter((s) => !only || s.kind === only);
  if (!rows.length) return null;
  const stop = async (s: CryptoSub) => {
    if (!confirm(_tj("Остановить «{0}», €{1} в месяц? Писем об этом больше не будет.", SUB_NAME[s.plan], s.eur))) return;
    setBusy(s.id); await subStop(s.id); setBusy(''); load();
  };
  return (
    <div className="h-card csub">
      <b>{_t("Мои ежемесячные")}</b>
      {rows.map((s) => {
        const late = s.status === 'active' && s.next_due && Date.parse(s.next_due) < Date.now();
        return (
          <div key={s.id} className={`csub-row${s.status === 'stopped' ? ' off' : ''}`}>
            <div className="csub-h"><span>{SUB_NAME[s.plan]}</span><b>€{s.eur}</b></div>
            <small>{_t("Криптой")}{s.coin ? ` · ${coinLabel(s.coin)}` : ''} · {_tj("оплачено месяцев: {0}", s.months)}</small>
            {s.status === 'stopped' ? <small>{_t("Остановлено")}{s.stopped ? ` · ${fmt(s.stopped)}` : ''}</small> : (<>
              {s.last_paid && <small className="csub-ok">✓ {_tj("Последний платёж {0}", fmt(s.last_paid))}</small>}
              {s.next_due && <small className={late ? 'csub-late' : ''}>{late ? _tj("Ждём оплату с {0}", fmt(s.next_due)) : _tj("Следующий: {0}. Пришлём письмо и уведомление", fmt(s.next_due))}</small>}
              <div className="csub-btns">
                {cryptoOk && <button type="button" className={late ? 'pri-btn' : 'ghost-btn'} onClick={() => setPaying(s)}>{_t("Оплатить сейчас")}</button>}
                <button type="button" className="link-btn" disabled={busy === s.id} onClick={() => stop(s)}>{_t("Остановить")}</button>
              </div>
            </>)}
          </div>
        );
      })}
      {paying && <CryptoPay order={subOrder(paying)} onClose={() => { setPaying(null); load(); }} onPaid={load} />}
    </div>
  );
}

/** The link from the monthly letter or push (/app/?go=cpay&s=<id>): opens the payment of that month at once. */
export function CryptoSubLink({ id, onClose }: { id: string; onClose: () => void }) {
  const [s, setS] = useState<CryptoSub | null | undefined>(undefined);
  useEffect(() => { if (cloudMe()) subGet(id).then(setS); else setS(null); }, [id]);
  if (s === undefined) return null;
  if (!s || s.status === 'stopped') return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet cp-sheet" role="dialog">
        <div className="grab" />
        <h3 className="cp-st">{s ? _t("Эта ежемесячная оплата остановлена") : _t("Не нашли эту оплату")}</h3>
        <p className="cp-sp">{s ? _t("Если хочешь снова, выбери «Каждый месяц» в «Поддержать» или в Pro.") : _t("Открой ссылку на телефоне, где ты вошёл(ла) в приложение, или войди по той же почте.")}</p>
        <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Понятно")}</button>
      </div>
    </>
  );
  return <CryptoPay order={subOrder(s)} onClose={onClose} />;
}
