import { useEffect, useMemo, useRef, useState } from 'react';
import { _t, _tj, LOC, LANG } from '../i18n';
import {
  type PayPlan, type CryptoOrder, type Coins, type Payment, NOTE, orderEur, orderTitle, payCoins, payStart, payCheck, payRefresh, demoStatus, stepOf,
  walletLink, coinLabel, netOf, mySubs,
} from '../cryptoPay';
import { authMe } from '../auth';
import { useCryptoOk } from '../region';

// Оплата криптой (макет 06.12.2026): «Как оплатить?» → монета → сумма, QR, адрес → ожидание → «Pro открыт».
// One overlay over the Pro screen. Nothing renews by itself.

type Stage = 'method' | 'coin' | 'pay' | 'wait' | 'done';
const COLORS: Record<string, [string, string]> = {
  usdttrc20: ['#26a17b', '₮'], usdterc20: ['#26a17b', '₮'], usdtbsc: ['#f3ba2f', 'B'], eth: ['#627eea', 'Ξ'], btc: ['#f7931a', '₿'],
};
const fmtD = (d: string | Date) => new Date(d).toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });

type Props = { plan?: PayPlan; order?: CryptoOrder; onClose: () => void; onPaid?: () => void; onDemo?: () => void };

/** The door to every crypto payment, also from an old letter: in Russia it is closed (src/region.ts). */
export function CryptoPay(p: Props) {
  const ok = useCryptoOk();
  if (ok === null) return null;
  return ok ? <PayFlow {...p} /> : (
    <>
      <div className="dim" onClick={p.onClose} />
      <div className="sheet cp-sheet" role="dialog" aria-label={_t("Оплата недоступна")}>
        <div className="grab" />
        <h3 className="cp-st">{_t("Оплата недоступна")}</h3>
        <NoPay />
        <button type="button" className="pri-btn big-btn" onClick={p.onClose}>{_t("Понятно")}</button>
      </div>
    </>
  );
}

/** Instead of the way to pay, for people in Russia. */
export const NoPay = () => <p className="cp-sp">{_t("Из России оплатить в приложении пока нельзя.")}</p>;

function PayFlow({ plan, order: given, onClose, onPaid, onDemo }: Props) {
  // Pro opens on «Как оплатить?»; founders and sadaqa already chose crypto next to the card, so they start at the coin.
  const order = useMemo<CryptoOrder>(() => given ?? { kind: 'pro', plan: plan ?? 'year' }, [given, plan]);
  const kind = order.kind;
  // «Каждый месяц криптой» (crypto-monthly.sql): the first payment of a monthly one, or the next month of one (sub).
  const mo = order.kind === 'pro' || order.kind === 'sadaqa' ? order : null;
  const monthly = Boolean(mo && (mo.monthly || mo.sub));
  const nextOf = Boolean(mo?.sub);
  const lastCoin = mo?.coin ?? '';
  const title = orderTitle(order) + (monthly ? _t(" · каждый месяц") : ''), price = orderEur(order);
  const [stage, setStage] = useState<Stage>(kind === 'pro' && !nextOf ? 'method' : 'coin');
  const [subId, setSubId] = useState('');
  const [nextDue, setNextDue] = useState('');
  const [coins, setCoins] = useState<Coins | null>(null);
  const [coinsErr, setCoinsErr] = useState(false);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [pay, setPay] = useState<Payment | null>(null);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => { if (stage === 'coin' && !coins) payCoins(order).then((c) => (c ? setCoins(c) : setCoinsErr(true))); }, [stage, order, coins]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (!pay) return;
    import('qrcode').then((m) => (m.default ?? m).toDataURL(pay.pay_address, { margin: 1, width: 360, color: { dark: '#2b2219', light: '#ffffff' } })).then(setQr).catch(() => setQr(''));
  }, [pay?.pay_address]); // eslint-disable-line react-hooks/exhaustive-deps

  // Waiting: ask the server every 15 s (demo: the steps pass by themselves).
  const payRef = useRef(pay); payRef.current = pay;
  useEffect(() => {
    if (!pay || (stage !== 'pay' && stage !== 'wait')) return;
    const tick = async () => {
      const p = payRef.current;
      if (!p) return;
      const n = p.demo ? demoStatus(p) : await payCheck(p.id);
      if (!n) return;
      const merged = { ...p, ...n, demo: p.demo, id: p.id };
      setPay(merged);
      const st = stepOf(merged.status);
      if (st === 'done') {
        if (!p.demo) { await payRefresh(); onPaid?.(); } else onDemo?.();
        if (monthly) {
          if (p.demo) setNextDue(new Date(Date.now() + 30 * 86400000).toISOString());
          else mySubs().then((l) => { const x = l?.find((y) => y.id === (subId || p.sub)); if (x?.next_due) setNextDue(x.next_due); });
        }
        setStage('done');
      }
      else if (st !== 'wait' && stage === 'pay') setStage('wait');
    };
    const t = setInterval(tick, pay.demo ? 3000 : 15000);
    return () => clearInterval(t);
  }, [pay?.id, stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (code: string) => {
    if (!authMe()) { setErr(_t("Сначала войди по почте: Профиль → Аккаунт. Так оплата будет привязана к тебе.")); return; }
    setBusy(code); setErr('');
    const r = await payStart(order, code, LANG, authMe()?.email ?? '');
    setBusy('');
    if ('error' in r) {
      setErr(r.error === 'input' && kind === 'founder' ? _t("Проверьте имя и почту.") : r.error === 'prepare' && kind !== 'pro' ? _t("Сервер ещё не готов. Попробуй чуть позже.") : r.error === 'small' ? _t("Для этой монеты сумма слишком маленькая. Выбери USDT Tron или другую монету.") : r.error === 'many' ? _t("Слишком много попыток за час. Попробуй чуть позже.") : r.error === 'auth' ? _t("Сначала войди по почте: Профиль → Аккаунт.") : _t("Не получилось создать оплату. Проверь интернет и попробуй ещё раз."));
      return;
    }
    if (r.sub) setSubId(r.sub);
    setPay(r); setStage('pay');
  };
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1500); } catch { /* */ } };

  const others = useMemo(() => {
    if (!coins) return [];
    const s = q.trim().toLowerCase();
    return coins.other.filter((c) => !s || c.includes(s) || coinLabel(c).toLowerCase().includes(s)).slice(0, 40);
  }, [coins, q]);

  const left = pay?.expires ? Math.max(0, new Date(pay.expires).getTime() - now) : null;
  const mmss = left === null ? '' : `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
  const back = () => { if (stage === 'coin') { if (kind === 'pro') setStage('method'); else onClose(); } else if (stage === 'pay') { setStage('coin'); setPay(null); } else onClose(); };

  if (stage === 'method') return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet cp-sheet" role="dialog" aria-label={_t("Как оплатить?")}>
        <div className="grab" />
        <h3 className="cp-st">{_t("Как оплатить?")}</h3>
        <p className="cp-sp">{title} · €{price}</p>
        <button type="button" className="cp-ch rec" onClick={() => setStage('coin')}>
          <span className="cp-ic">₮</span>
          <span><b>{_t("Криптой")} <em className="cp-tag">{_t("сейчас")}</em></b><small>{_t("USDT, BTC, ETH и ещё 300+ монет. Из Trust Wallet, Binance, любого кошелька.")}</small></span>
        </button>
        <div className="cp-ch off">
          <span className="cp-ic">💳</span>
          <span><b>{_t("Картой")} <em className="cp-tag gold">{_t("скоро")}</em></b><small>Visa, Mastercard, Apple Pay.</small></span>
        </div>
        <button type="button" className="pri-btn big-btn" onClick={() => setStage('coin')}>{_t("Дальше")}</button>
        <p className="cp-note c">{monthly ? _t("Каждый месяц: сейчас первый платёж, дальше раз в месяц пришлём письмо и уведомление со ссылкой. Само ничего не спишется.") : _t("Без автосписаний: платишь за срок вперёд. За 3 дня до конца напомним сами.")}</p>
      </div>
    </>
  );

  const head = stage === 'coin' ? [_t("Оплата криптой"), nextOf ? _t("Следующий месяц") : monthly ? _t("Первый месяц") : _t("Шаг 1 из 2")] : stage === 'pay' ? [_t("Оплата"), _t("Шаг 2 из 2")] : stage === 'wait' ? [_t("Оплата"), pay ? coinLabel(pay.pay_currency) : ''] : [_t("Спасибо!"), ''];
  const st = pay ? stepOf(pay.status) : 'wait';
  const owe = pay && st === 'part' && pay.actually_paid != null ? Math.max(0, Math.round((pay.pay_amount - pay.actually_paid) * 1e6) / 1e6) : 0;

  return (
    <div className="cp-wrap" role="dialog" aria-label={head[0]}>
      <div className="cp-top">
        <button type="button" className="icon-btn" onClick={stage === 'done' ? onClose : back} aria-label={_t("Назад")}>{stage === 'done' || stage === 'wait' ? '✕' : '←'}</button>
        <div><b>{head[0]}</b>{head[1] && <small>{head[1]}</small>}</div>
      </div>
      <div className="cp-body">
        {(coins?.demo || pay?.demo) && <p className="cp-demo">{kind === 'pro' ? _t("Тестовая ссылка: оплата в демо-режиме, деньги не списываются и Pro не выдаётся.") : _t("Тестовая ссылка: оплата в демо-режиме, деньги не списываются и ничего не записывается.")}</p>}

        {stage === 'coin' && <>
          <div className="cp-card row"><span>{title}</span><b>€{price}</b></div>
          <div className="cp-h">{_t("Чем заплатишь")}</div>
          {!coins && !coinsErr && <p className="tiny">{_t("Загружаю курсы…")}</p>}
          {coinsErr && <p className="pro-note">{_t("Не получилось загрузить монеты. Проверь интернет.")}</p>}
          {coins && [...coins.top].sort((a, b) => Number(b.code === lastCoin) - Number(a.code === lastCoin)).map((c, i) => {
            const [bg, l] = COLORS[c.code] ?? ['#6b5b47', c.tk[0]];
            return (
              <button key={c.code} type="button" className={`cp-coin${i === 0 ? ' rec' : ''}`} disabled={Boolean(busy)} onClick={() => start(c.code)}>
                <span className="cp-lg" style={{ background: bg }}>{l}</span>
                <span className="cp-cn"><b>{c.name}</b>{NOTE[c.note] && <small>{NOTE[c.note]}</small>}</span>
                <span className="cp-r">{busy === c.code ? '…' : c.amount ?? '—'}<small>{c.tk}</small></span>
              </button>
            );
          })}
          {coins && (more ? <>
            <input className="cp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Поиск: SOL, TON, LTC, USDC…")} autoFocus />
            <div className="cp-others">{others.map((c) => <button key={c} type="button" disabled={Boolean(busy)} onClick={() => start(c)}>{busy === c ? '…' : coinLabel(c)}</button>)}</div>
          </> : (
            <button type="button" className="cp-coin" onClick={() => setMore(true)}>
              <span className="cp-lg" style={{ background: 'var(--ink-2)' }}>…</span>
              <span className="cp-cn"><b>{_t("Другая монета")}</b><small>{_t("Поиск: SOL, TON, LTC, USDC…")}</small></span>
            </button>
          ))}
          {lastCoin && !coins?.top.some((c) => c.code === lastCoin) && coins?.other.includes(lastCoin) && (
            <button type="button" className="cp-coin rec" disabled={Boolean(busy)} onClick={() => start(lastCoin)}>
              <span className="cp-lg" style={{ background: 'var(--ink-2)' }}>{coinLabel(lastCoin)[0]}</span>
              <span className="cp-cn"><b>{coinLabel(lastCoin)}</b><small>{_t("как в прошлый раз")}</small></span>
            </button>
          )}
          {order.kind === 'svc' && order.cardSoon && (
            <div className="cp-coin cp-soon">
              <span className="cp-lg" style={{ background: 'var(--ink-2)' }}>▭</span>
              <span className="cp-cn"><b>{_t("Картой")} · {_t("скоро")}</b><small>Visa, Mastercard, Apple Pay</small></span>
            </div>
          )}
          {err && <p className="pro-note">{err}</p>}
          {monthly && !nextOf && <p className="cp-note">{_tj("Раз в месяц пришлём письмо на {0} и уведомление на телефон. Монету запомним, в следующий раз она будет выбрана сразу.", authMe()?.email || _t("почту из входа"))}</p>}
          <p className="cp-note">{_t("Сумма в монете считается по курсу сейчас и держится 20 минут.")}</p>
        </>}

        {stage === 'pay' && pay && <>
          <div className="cp-amt"><small>{_t("Отправь ровно")}</small>
            <b onClick={() => copy('amt', String(pay.pay_amount))}>{pay.pay_amount} {coinLabel(pay.pay_currency).split(' ')[0]}</b>
            <small>{netOf(pay.pay_currency) && <>{_t("сеть")} <b className="in">{netOf(pay.pay_currency)}</b> · </>}≈ €{pay.eur}{copied === 'amt' ? ` · ${_t("скопировано")}` : ''}</small></div>
          <div className="cp-qr">{qr ? <img src={qr} alt={_t("QR-код адреса")} width={170} height={170} /> : <span style={{ width: 170, height: 170 }} />}</div>
          <button type="button" className="cp-addr" onClick={() => copy('addr', pay.pay_address)}><span>{pay.pay_address}</span><i>{copied === 'addr' ? _t("Скопировано") : _t("Копировать")}</i></button>
          {pay.extra && <button type="button" className="cp-addr" onClick={() => copy('extra', pay.extra!)}><span>{_t("Memo / Tag")}: {pay.extra}</span><i>{copied === 'extra' ? _t("Скопировано") : _t("Копировать")}</i></button>}
          {netOf(pay.pay_currency) && <div className="cp-warn">{_tj("Только сеть {0}. Если отправить в другой сети, деньги могут потеряться.", netOf(pay.pay_currency))}</div>}
          {walletLink(pay) && <a className="pri-btn big-btn cp-a" href={walletLink(pay)!} target="_blank" rel="noopener">{_t("Открыть в Trust Wallet")}</a>}
          <button type="button" className="ghost-btn" onClick={() => setStage('wait')}>{_t("Я отправил(а)")}</button>
          {mmss && <div className="cp-timer"><span>{_t("Курс держится ещё")}</span><b>{mmss}</b></div>}
        </>}

        {stage === 'wait' && pay && <>
          <p className="cp-big">{st === 'gone' ? _t("Время оплаты вышло") : _t("Ждём перевод")}</p>
          <p className="cp-sp">{st === 'gone' ? _t("Если ты уже отправил(а) деньги, напиши нам: найдём перевод вручную.") : kind === 'founder' ? _t("Можно закрыть приложение. Круг откроется сам, и придёт письмо с сертификатом.") : kind === 'svc' ? _t("Можно закрыть приложение. Сервис откроется сам, и придёт письмо.") : kind === 'sadaqa' ? _t("Можно закрыть приложение. Всё запишется само, и придёт письмо.") : _t("Можно закрыть приложение. Pro включится сам, и придёт письмо.")}</p>
          <div className="cp-tl">
            <div className="c"><i className={st === 'wait' ? 'run' : 'ok'}>{st === 'wait' ? '1' : '✓'}</i><s /></div>
            <div><b>{st === 'wait' ? _t("Ждём перевод") : _t("Перевод увидели")}</b><small>{pay.actually_paid ? `${pay.actually_paid} ${coinLabel(pay.pay_currency).split(' ')[0]}` : _t("обычно 1–2 минуты после отправки")}</small></div>
          </div>
          <div className="cp-tl">
            <div className="c"><i className={st === 'net' ? 'run' : st === 'wait' || st === 'part' ? 'no' : 'ok'}>2</i><s /></div>
            <div><b>{_t("Сеть подтверждает")}</b>{st === 'net' && <span className="cp-bar"><em /></span>}<small>{pay.pay_currency === 'btc' ? _t("до 30 минут") : _t("около 1–3 минут")}</small></div>
          </div>
          <div className="cp-tl">
            <div className="c"><i className="no">3</i></div>
            <div><b>{kind === 'svc' ? _t("Сервис открыт") : kind === 'founder' ? _t("Вы в Круге основателей") : kind === 'sadaqa' ? (order.kind === 'sadaqa' && order.skind === 'gift' ? _t("Подарок уходит тем, кто просит") : _t("Значок «Сторонник»")) : _t("Pro включён")}</b><small>{_t("сразу после подтверждения")}</small></div>
          </div>
          {st === 'part' && <div className="cp-card warn"><b>{_t("Пришло меньше, чем нужно")}</b><p className="cp-note">{_tj(kind === 'pro' ? "Доплати {0} {1} на тот же адрес, и Pro включится." : "Доплати {0} {1} на тот же адрес, и оплата засчитается.", owe, coinLabel(pay.pay_currency).split(' ')[0])}</p>
            <button type="button" className="cp-addr" onClick={() => copy('addr', pay.pay_address)}><span>{pay.pay_address}</span><i>{copied === 'addr' ? _t("Скопировано") : _t("Копировать")}</i></button></div>}
          <div className="cp-card" style={{ marginTop: 'auto' }}><b>{_t("Пришло меньше, чем нужно?")}</b><p className="cp-note">{_t("Покажем, сколько доплатить, тем же адресом. Если пришло больше, разницу засчитаем в следующий срок.")}</p></div>
          <a className="link-btn c" href="mailto:hello@living-muslim.app?subject=Crypto%20payment">{_t("Написать нам")}</a>
        </>}

        {stage === 'done' && pay && <div className="cp-done">
          <span className="cp-ok"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4"><path d="M5 12l5 5L20 7" /></svg></span>
          <p className="cp-big">{order.kind === 'svc' ? order.done ?? _tj("{0} открыт", order.title) : kind === 'founder' ? _t("Добро пожаловать в Круг основателей") : kind === 'sadaqa' ? (order.kind === 'sadaqa' && order.skind === 'gift' ? _t("Подарок отправлен") : _t("Спасибо за поддержку")) : order.kind === 'pro' && order.plan === 'family' ? _t("Family открыт") : _t("Pro открыт")}</p>
          {(kind === 'pro' || kind === 'svc') && (pay.svc_until || pay.until) && <p className="cp-sp">{_t("до")} <b>{fmtD((pay.svc_until || pay.until) as string)}</b></p>}
          {monthly && <div className="cp-card l cp-next">{nextDue ? _tj("Следующий платёж {0}: пришлём письмо и уведомление со ссылкой.", fmtD(nextDue)) : _t("Через месяц пришлём письмо и уведомление со ссылкой.")}<br /><small>{_t("Остановить можно в любой момент: Профиль → Поддержать → «Мои ежемесячные».")}</small></div>}
          <p className="cp-sp i">{kind === 'sadaqa' && order.kind === 'sadaqa' && order.skind === 'gift' ? _t("Pro откроется тем, кто просит. Джазак Аллаху хайран! Пусть Аллах примет.") : _t("БаракаЛлаху фика. Пусть это станет поддержкой в твоём пути.")}</p>
          <div className="cp-card l">{_tj("Оплачено: {0} {1} (≈ €{2})", pay.actually_paid ?? pay.pay_amount, coinLabel(pay.pay_currency).split(' ')[0], pay.eur)}<br />{kind === 'founder' ? _t("Сертификат отправлен на почту") : _t("Чек отправлен на почту")}{pay.no ? <><br />{_t("Номер")}: {pay.no}</> : null}</div>
          <button type="button" className="pri-btn big-btn" onClick={onClose}>{_t("Готово")}</button>
        </div>}
      </div>
    </div>
  );
}
