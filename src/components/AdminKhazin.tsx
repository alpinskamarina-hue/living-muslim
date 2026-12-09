import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { HakimPay } from './HakimPay';
import { BudAgent, BudRulesView, FinBudget } from './KhazinBudget';
import { FinKassa, FinLimits, FinMonth, FinRecord, FinServices, FinTeam, KzAlertCard, useFin } from './KhazinFin';
import {
  KZ_RULES, PAY_ST, PLAN_NAME, byMonth, coin, exportCsv, exportPdf, isPaid, khazinAct, khazinHire, khazinLoad, khazinOp, khazinSeen,
  kzDigest, kzInFlight, kzPartial, kzRenewAsk, monthName, shortEur, khazinSubs, type KhazinState, type KzLog, type KzPay, type KzRenew, type KzSub,
} from '../khazin';

// «Штаб» → Хазин, казначей (06.12.2026, макет /mnt/project-files/khazin/mockup.png утверждён, «вся касса»).
// His room: «Касса» (what came, what is on the way, what went wrong), «Месяц» (in minus out: the spending on services
// moved here from Хаким's «Оплаты»), «Расходы» (that screen itself, components/HakimPay.tsx) and «Выгрузка» (CSV and a
// printable report for the accountant). Cards for «Решить»: KhazinCard (underpayment, «напомнить о продлении», digest).
// He never moves money: «Вернуть» only records that the owner refunds in NOWPayments himself.

const TZ = 'Europe/Amsterdam';
const eur = (n: number) => `€${(Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',')}`;
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const ago = (iso: string) => {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' });
};
const who = (p: { nick: string | null; name: string | null }) => (p.nick ? `@${p.nick}` : p.name || 'без ника');
const NP_PAYMENTS = 'https://account.nowpayments.io/payments';
const ERR: Record<string, string> = {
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

// ===== the room =====

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire kz-hire">
        <TeamFace id="khazin" size={86} status="sleep" />
        <h3>Хазин</h3>
        <p>Казначей. Следит за <b>каждой оплатой</b>: крипта сейчас, садака и «Круг основателей», когда подключим Stripe. Деньги сам <b>не двигает</b>, только сообщает и предлагает.</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Что он сможет</b>видеть все оплаты и их статус · проверять зависшие в NOWPayments · ловить недоплаты · напоминать людям о продлении за 3 дня · сводка · расходы на сервисы · выгрузка для бухгалтера</div>
      <div className="amn-can"><b className="no">✕ Чего не сможет</b>переводить и возвращать деньги · менять кошелёк выплат, ключи и цены · видеть seed-фразу Trust Wallet · давать скидки</div>
      <button type="button" className="pri-btn big-btn kz-btn" disabled={busy} onClick={async () => { setBusy(true); try { await khazinHire(true); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить khazin.sql в Supabase.' : 'Не получилось. Проверь интернет.'); } setBusy(false); }}>Нанять Хазина</button>
      <p className="tiny">Новых ключей не нужно: NOWPayments уже присылает оплаты на сайт. «Уволить» в любой момент, оплаты продолжат работать, просто без присмотра.</p>
    </div>
  );
}

function PayRow({ p, onCheck }: { p: KzPay; onCheck?: (p: KzPay) => void }) {
  const st = p.kz_act === 'pro' && p.status === 'partially_paid' ? ['Pro выдан', 'ok'] as const : p.kz_act === 'refund' ? ['вернул', 'n'] as const : p.kz_act === 'askpay' ? ['попросили доплатить', 'w'] as const : PAY_ST[p.status] ?? [p.status, 'n'] as const;
  const ic = st[1] === 'ok' ? '✓' : st[1] === 'w' ? '⏳' : st[1] === 'x' ? '!' : '–';
  return (
    <div className="kz-pay">
      <span className={`kz-ic ${st[1]}`}>{ic}</span>
      <span className="kz-n">
        <b>{PLAN_NAME[p.plan] ?? p.plan} · {who(p)}</b>
        <small>{p.actually_paid ?? p.pay_amount ?? '—'} {coin(p.pay_currency)}{p.country ? ` · ${p.country}` : ''} · {ago(p.paid || p.updated || p.created)}</small>
        {onCheck && (st[1] === 'w' || p.status === 'partially_paid') && p.np_id && <button type="button" className="link-btn kz-chk" onClick={() => onCheck(p)}>проверить в NOWPayments</button>}
      </span>
      <span className="kz-v">{eur(p.eur)}<small>{isPaid(p) && p.until ? `Pro до ${new Date(p.until).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}` : st[0]}</small></span>
    </div>
  );
}

function Kassa({ s, reload }: { s: KhazinState; reload: () => void }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const week = s.pays.filter((p) => isPaid(p) && Date.parse(p.paid || p.created) > Date.now() - 7 * 86400000);
  const weekEur = week.reduce((x, p) => x + Number(p.eur), 0);
  const weekOut = week.reduce((x, p) => x + Number(p.outcome_amount || 0), 0);
  const wait = kzInFlight(s).length;
  const mine = kzPartial(s).length + kzRenewAsk(s).length;
  const list = s.pays.slice(0, all ? 200 : 8);
  const check = async () => {
    setBusy(true); setMsg('');
    const r = await khazinOp<{ r?: unknown }>({ act: 'check' });
    setBusy(false);
    setMsg(r.error ? ERR[r.error] || `Ошибка: ${r.error}` : 'Проверил.');
    reload();
  };
  const one = async (p: KzPay) => {
    const r = await khazinOp<{ status?: string }>({ act: 'np', id: p.id });
    setMsg(r.error ? ERR[r.error] || `Ошибка: ${r.error}` : `NOWPayments: «${r.status}».`);
    reload();
  };
  const own = s.log.filter((l) => l.kind !== 'digest' && l.kind !== 'error').slice(0, 6);
  return (
    <div className="amn-room">
      <div className="amn-kv"><div><b>{eur(weekEur)}</b>за неделю</div><div><b>{wait}</b>в пути</div><div><b>{mine}</b>ждёт тебя</div></div>
      <div className="hq-sec"><span>Куда приходят деньги</span></div>
      <div className="kz-src">
        <b>₮ Крипта · NOWPayments <span className="hq-tag ok">работает</span></b>
        <small>Выплаты: USDT TRC20 → Trust Wallet · комиссия ≈ 0,5%{weekOut ? ` · выплачено за неделю ${weekOut.toFixed(2)} USDT` : ''}</small>
      </div>
      <div className="kz-pay kz-dim"><span className="kz-ic n">♡</span><span className="kz-n"><b>Садака и «Круг основателей»</b><small>платежи через Stripe, он ещё не подключён</small></span><span className="kz-v">ждут Stripe</span></div>
      <Monthly />
      <div className="hq-sec"><span>Последние оплаты</span>{s.pays.length > 8 && <button type="button" className="link-btn" onClick={() => setAll((v) => !v)}>{all ? 'свернуть' : `все (${s.pays.length})`}</button>}</div>
      {!s.pays.length && <p className="tiny">Оплат пока не было. Как только кто-то заплатит, она появится здесь, а Хазин проследит до конца.</p>}
      {list.map((p) => <PayRow key={p.id} p={p} onCheck={one} />)}
      {own.length > 0 && (<>
        <div className="hq-sec"><span>Сделал сам</span></div>
        <div className="amn-list">{own.map((l) => <div key={l.id} className="amn-li"><span>{l.text}</span><small>{ago(l.at)}</small></div>)}</div>
      </>)}
      <div className="kt-row amn-tools">
        <button type="button" className="link-btn" disabled={busy} onClick={check}>{busy ? 'Проверяю…' : '↻ Проверить сейчас'}</button>
        <span className="tiny">{s.st.last ? `проверял в ${hm(s.st.last)}` : 'проверяет каждые 15 минут'}</span>
      </div>
      {s.st.error && <p className="tiny kz-err">Последняя ошибка: {s.st.error}</p>}
      {msg && <p className="tiny">{msg}</p>}
    </div>
  );
}

// «Ежемесячные криптой» (макет экран 5): people paying every month by the letter's link; late ones marked «Ждём».
const SUBN: Record<string, string> = { month: 'Pro', gift: 'Подари Pro', support: 'Поддержка' };
function Monthly() {
  const [l, setL] = useState<KzSub[] | null>(null);
  useEffect(() => { khazinSubs().then(setL); }, []);
  const act = (l ?? []).filter((x) => x.status === 'active');
  if (!l || !l.length) return null;
  const sum = act.reduce((a, x) => a + Number(x.eur), 0);
  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) : '—');
  return (<>
    <div className="hq-sec"><span>Ежемесячные криптой · {act.length} · {eur(sum)} в месяц</span></div>
    {l.map((x) => {
      const late = x.status === 'active' && x.next_due && Date.parse(x.next_due) < Date.now();
      return (
        <div key={x.id} className={`kz-pay${x.status === 'stopped' ? ' kz-dim' : ''}`}>
          <span className={`kz-ic ${x.status === 'stopped' ? 'n' : late ? 'w' : 'ok'}`}>{x.status === 'stopped' ? '■' : late ? '!' : '✓'}</span>
          <span className="kz-n"><b>{who(x)} · {SUBN[x.plan] || x.plan} {eur(x.eur)}</b>
            <small>{x.status === 'stopped' ? `остановил(а) ${d(x.stopped)} · месяцев ${x.months}` : `${x.last_paid ? `оплатил(а) ${d(x.last_paid)}` : 'первый платёж ещё не пришёл'} · след. ${d(x.next_due)}${late ? ` · напомнили ${x.reminded} раз` : ''}`}</small></span>
          <span className="kz-v">{x.status === 'stopped' ? 'стоп' : late ? 'Ждём' : `${x.months} мес`}</span>
        </div>
      );
    })}
  </>);
}

function Export({ s }: { s: KhazinState }) {
  const months = byMonth(s.pays);
  const [k, setK] = useState(months[0]?.key ?? new Date().toISOString().slice(0, 7));
  const m = months.find((x) => x.key === k);
  return (
    <div className="amn-room">
      {months.length > 1 && <div className="hk-tabs kz-months">{months.slice(0, 6).reverse().map((x) => <button key={x.key} type="button" aria-pressed={x.key === k} onClick={() => setK(x.key)}>{monthName(x.key).replace(/ \d{4}.*$/, '')}</button>)}</div>}
      <div className="amn-kv"><div><b>{m?.n ?? 0}</b>оплат</div><div><b>{eur(m?.eur ?? 0)}</b>получено</div><div><b>{m?.countries ?? 0}</b>стран</div></div>
      <div className="hq-sec"><span>Что в файле</span></div>
      <div className="kz-cols">дата · чек · № NOWPayments · тариф · цена € · монета · сумма в монете · получено · выплачено USDT · страна покупателя · статус · почта</div>
      <p className="amn-warn"><b>Страна покупателя</b> нужна для НДС в ЕС: у цифровых услуг налог считается по стране покупателя. Как считать, скажет бухгалтер. Хазин только собирает цифры. Страну он знает для оплат после 06.12.</p>
      {!m && <p className="tiny">За этот месяц оплат нет, выгружать нечего.</p>}
      {m && (<>
        <button type="button" className="kz-dl" onClick={() => exportCsv(m.list, m.key)}><span className="kz-ic ok">⬇</span>Скачать CSV (Excel)<small>kassa-{m.key}.csv</small></button>
        <button type="button" className="kz-dl" onClick={() => { if (!exportPdf(m)) alert('Браузер не дал открыть окно. Разреши всплывающие окна.'); }}><span className="kz-ic ok">⬇</span>Отчёт для PDF<small>откроется, «Сохранить как PDF»</small></button>
      </>)}
      <p className="tiny">Отправить бухгалтеру: скачай файл и пришли Амину адрес бухгалтера, он подготовит письмо, а уйдёт оно после твоего «Отправить».</p>
    </div>
  );
}

type View = 'kassa' | 'bud' | 'brules' | `ba:${string}` | 'svc' | 'team' | 'month' | 'ask' | 'add' | 'lim' | 'pay';
export function AdminKhazin({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<KhazinState | null>(null);
  const [err, setErr] = useState('');
  const fin = useFin();
  const [view, setView] = useState<View>(() => { try { const v = sessionStorage.getItem('lm.kzView'); sessionStorage.removeItem('lm.kzView'); return v === 'spend' ? 'pay' : (['bud', 'svc', 'team', 'month', 'add', 'lim'] as const).find((x) => x === v) ?? 'kassa'; } catch { return 'kassa'; } });
  const load = () => khazinLoad().then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'Нужно запустить khazin.sql в Supabase.' : 'Не получилось загрузить кассу.'));
  useEffect(() => { load(); }, []);
  const reload = () => { load(); fin.reload(); onChange?.(); };
  if (err) return <p className="pro-note">{err}</p>;
  if (!s) return <p className="tiny">Хазин открывает кассу…</p>;
  if (!s.hired) return <Hire onDone={reload} />;
  const tab = view === 'add' || view === 'lim' ? 'kassa' : view === 'pay' ? 'svc' : view === 'brules' || view.startsWith('ba:') ? 'bud' : view;
  const wait = <p className="tiny">{fin.err || 'Хазин считает…'}</p>;
  return (
    <div className="kz">
      <RashidInbox to="khazin" note="Хазин сам деньги не двигает: задачи про оплаты и выгрузки ты отмечаешь «Сделано», когда готово." />
      <div className="hk-tabs">
        {([['kassa', 'Касса'], ['bud', 'Бюджет'], ['svc', 'Сервисы'], ['team', 'Команда ИИ'], ['month', 'Месяц'], ['ask', 'Спросить']] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={tab === v} onClick={() => setView(v)}>{t}</button>)}
      </div>
      {view === 'kassa' && (<>
        {khazinCards(s, reload).map((c) => <div key={c.key} className="hq-dec">{c.node}</div>)}
        {fin.d ? <FinKassa d={fin.d} rate={fin.rate} go={setView} /> : wait}
        <div className="hq-sec"><span>Оплаты людей</span></div>
        <Kassa s={s} reload={reload} />
      </>)}
      {view === 'bud' && <FinBudget open={(x) => setView(x === 'rules' ? 'brules' : `ba:${x}`)} />}
      {view === 'brules' && <BudRulesView back={() => setView('bud')} />}
      {view.startsWith('ba:') && <BudAgent a={view.slice(3)} back={() => setView('bud')} />}
      {view === 'add' && (fin.d ? <FinRecord d={fin.d} reload={reload} back={() => setView('kassa')} /> : wait)}
      {view === 'lim' && (fin.d ? <FinLimits d={fin.d} reload={reload} back={() => setView('kassa')} /> : wait)}
      {view === 'svc' && (fin.d ? <FinServices d={fin.d} rate={fin.rate} reload={fin.reload} openPay={() => setView('pay')} /> : wait)}
      {view === 'pay' && (<><button type="button" className="link-btn kzf-back" onClick={() => setView('svc')}>‹ Сервисы</button><HakimPay /></>)}
      {view === 'team' && (fin.d ? <FinTeam d={fin.d} rate={fin.rate} /> : wait)}
      {view === 'month' && (fin.d ? <FinMonth d={fin.d} rate={fin.rate}><div className="hq-sec"><span>Оплаты людей для бухгалтера</span></div><Export s={s} /></FinMonth> : wait)}
      {view === 'ask' && <AgentAsk agent="khazin" />}
      <button type="button" className="link-btn kz-fire" onClick={async () => { if (!confirm('Уволить Хазина? Оплаты продолжат работать, но без присмотра: зависшие никто не проверит, недоплаты и лимиты не придут в «Решить».')) return; await khazinHire(false).catch(() => {}); reload(); }}>Уволить Хазина</button>
    </div>
  );
}

export { KZ_RULES };
