import { useState } from 'react';
import { KzAlertCard } from './KhazinFin';
import { KZ_RULES, PLAN_NAME, coin, khazinAct, khazinOp, khazinSeen, kzDigest, kzPartial, kzRenewAsk, shortEur, type KhazinState, type KzLog, type KzPay, type KzRenew } from '../khazin';

// «Штаб» → Хазин, казначей (06.12.2026, макет /mnt/project-files/khazin/mockup.png утверждён, «вся касса»).
// His room: «Касса» (what came, what is on the way, what went wrong), «Месяц» (in minus out: the spending on services
// moved here from Хаким's «Оплаты»), «Расходы» (that screen itself, components/HakimPay.tsx) and «Выгрузка» (CSV and a
// printable report for the accountant). Cards for «Решить»: KhazinCard (underpayment, «напомнить о продлении», digest).
// He never moves money: «Вернуть» only records that the owner refunds in NOWPayments himself.

export const TZ = 'Europe/Amsterdam';
export const eur = (n: number) => `€${(Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',')}`;
export const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const ago = (iso: string) => {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' });
};
export const who = (p: { nick: string | null; name: string | null }) => (p.nick ? `@${p.nick}` : p.name || 'без ника');
const NP_PAYMENTS = 'https://account.nowpayments.io/payments';
export const ERR: Record<string, string> = {
  noemail: 'У этого человека нет почты в оплате, письмо не отправить. Можно дать Pro или закрыть.',
  mail: 'Письмо не ушло (Brevo). Попробуй ещё раз через минуту.',
  nosecret: 'Письма уходят только с основного сайта living-muslim.app.',
  nokey: 'На тестовой ссылке нет ключа NOWPayments.',
  owner: 'Это может только владелец.',
  net: 'Нет связи. Попробуй ещё раз.',
};

// ===== cards for «Решить» =====

function PartialCard({ p, reload }: { p: KzPay; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [refund, setRefund] = useState(false);
  const short = shortEur(p);
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setMsg(''); try { await f(); reload(); } catch { setMsg('Не сохранилось. Проверь интернет.'); } setBusy(false); };
  const askPay = async () => {
    if (!confirm(`Отправить ${p.email} письмо с hello@: «не хватает, ответь — поможем доплатить или вернём»?`)) return;
    setBusy(true); setMsg('');
    const r = await khazinOp<{ ok?: boolean }>({ act: 'askpay', id: p.id });
    setBusy(false);
    if (r.ok) reload(); else setMsg(ERR[r.error || ''] || 'Не отправилось. Попробуй ещё раз.');
  };
  return (
    <div className="kz-card">
      <div className="kz-t">{who(p)} заплатил {p.actually_paid ?? 0} из {p.pay_amount} {coin(p.pay_currency)}</div>
      <div className="tiny">{PLAN_NAME[p.plan] ?? p.plan} · {eur(p.eur)} · не хватает около <b>{eur(short)}</b> · {ago(p.updated || p.created)}. Часто биржа вычитает свою комиссию из суммы. Pro пока не выдан.</div>
      {refund ? (
        <div className="kz-note">
          <b>Возврат делаешь ты сам, Хазин деньги не двигает.</b> Открой NOWPayments → Payments, найди оплату <code>{p.np_id}</code> и нажми Refund. Потом отметь здесь.
          <div className="kt-acts"><a className="ghost-btn" href={NP_PAYMENTS} target="_blank" rel="noreferrer">Открыть NOWPayments</a><button type="button" className="pri-btn" disabled={busy} onClick={() => run(() => khazinAct(p.id, 'refund'))}>Я вернул</button></div>
        </div>
      ) : (
        <div className="kt-acts kz-acts">
          <button type="button" className="pri-btn" disabled={busy} onClick={() => run(() => khazinAct(p.id, 'pro'))}>Дать Pro</button>
          <button type="button" className="ghost-btn" disabled={busy || !p.email} onClick={askPay} title={p.email ? '' : 'нет почты'}>Попросить доплатить</button>
          <button type="button" className="ghost-btn n" disabled={busy} onClick={() => setRefund(true)}>Вернуть</button>
        </div>
      )}
      {!p.email && <p className="tiny">Почты в этой оплате нет, письмо отправить нельзя.</p>}
      {msg && <p className="tiny kz-err">{msg}</p>}
    </div>
  );
}

function RenewCard({ r, reload }: { r: KzRenew; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const go = async () => {
    setBusy(true); setMsg('');
    const x = await khazinOp<{ ok?: boolean }>({ act: 'remind', id: r.id });
    setBusy(false);
    if (x.ok) reload(); else setMsg(ERR[x.error || ''] || 'Не отправилось.');
  };
  return (
    <div className="kz-card">
      <div className="kz-t">У {who(r)} {PLAN_NAME[r.plan] ?? r.plan} кончается {new Date(r.until).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'long' })}</div>
      <div className="tiny">Ничего не продлится само. Отправить письмо «заканчивается, продлить можно в приложении»? Помощник в приложении тоже напомнит.</div>
      <div className="kt-acts kz-acts"><button type="button" className="pri-btn" disabled={busy} onClick={go}>Напомнить письмом</button></div>
      {msg && <p className="tiny kz-err">{msg}</p>}
    </div>
  );
}

function DigestCard({ l, reload }: { l: KzLog; reload: () => void }) {
  return (
    <div className="kz-card">
      <div className="kz-t">{l.text}</div>
      <div className="tiny">Сводка Хазина · {hm(l.at)}</div>
      <div className="kt-acts kz-acts"><button type="button" className="pri-btn" onClick={() => khazinSeen(l.id).then(reload).catch(() => {})}>Понятно</button></div>
    </div>
  );
}

export interface KzCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Хазин that waits for the owner, for «Решить». */
export function khazinCards(s: KhazinState | null, reload: () => void): KzCard[] {
  if (!s?.hired) return [];
  const out: KzCard[] = kzPartial(s).map((p) => ({ key: `kzp${p.id}`, tag: ['недоплата', 'bug'], rank: 1, node: <PartialCard p={p} reload={reload} /> }));
  for (const r of kzRenewAsk(s)) out.push({ key: `kzr${r.id}`, tag: ['продление', 'look'], rank: 5, node: <RenewCard r={r} reload={reload} /> });
  const d = kzDigest(s);
  if (d) out.push({ key: `kzd${d.id}`, tag: ['касса', 'cash'], rank: 6, node: <DigestCard l={d} reload={reload} /> });
  // limits and warnings about the spending (khazin-all.sql)
  for (const a of s.alerts ?? []) out.push({ key: `kza${a.id}`, tag: a.level === 'r' ? ['лимит', 'bug'] : a.level === 'y' ? ['расходы', 'look'] : ['касса', 'cash'], rank: a.level === 'r' ? 1 : a.level === 'y' ? 4 : 7, node: <KzAlertCard a={a} reload={reload} /> });
  return out;
}
/** What he did by himself in the last day, for «Сделали сами». */
export function khazinDone(s: KhazinState | null): string[] {
  if (!s?.hired) return [];
  const day = Date.now() - 86400000;
  const log = s.log.filter((l) => Date.parse(l.at) > day);
  const out: string[] = [];
  const pro = log.filter((l) => l.kind === 'pro' || l.kind === 'grace').length;
  const rem = log.filter((l) => l.kind === 'remind').length;
  if (pro) out.push(`Хазин: Pro выдан ${pro}`);
  if (rem) out.push(`напомнил о продлении: ${rem}`);
  return out;
}

export { KZ_RULES };
