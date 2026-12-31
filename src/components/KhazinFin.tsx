import { useEffect, useMemo, useState } from 'react';
import { GROUPS, LIM_DEF, balances, dueSoon, monthDays, monthKey, monthMoney, monthsOf, nextCharge, type KzEntry, type KzFin, type KzService } from '../kzcalc';
import { kzAlertDone, kzEntryAdd, kzEntryDel, kzEntryPic, kzFin, kzLimits, kzSvcDel, kzSvcSave, khazinOp, monthName, type KzAlert } from '../khazin';
import { useMic } from './AgentAsk';
import { BudAlertCard } from './KhazinBudget';

// «Хазин ведёт все финансы проекта» (08.12.2026, макет /mnt/project-files/khazin/all-finance/mockup.png, «Утверждаю»).
// Касса (the month in one number), Сервисы (the register), Команда ИИ (who costs what), Месяц (in against out),
// Записать (by hand or by voice), Лимиты. The numbers: supabase/khazin-all.sql lm_kz_fin, counted by src/kzcalc.js.
// Хазин only counts and tells: no payments, no top-ups, no plan changes, no pausing assistants.

const TZ = 'Europe/Amsterdam';
export const usd = (v: number | null | undefined, d = 2) => `$${(Math.round(Number(v || 0) * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',')}`;
const eur = (v: number) => `€${(Math.round(Number(v || 0) * 100) / 100).toFixed(2).replace('.', ',')}`;
const money = (v: number | null, cur: string) => (cur === '€' ? eur(Number(v)) : usd(v));
const dm = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'long' });
const short = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '');

/** The data and the day's rate (dollars to euros), loaded once a room opens. */
export function useFin() {
  const [d, setD] = useState<KzFin | null>(null);
  const [err, setErr] = useState('');
  const [rate, setRate] = useState(0.86);
  const load = () => kzFin().then((x) => { setD(x); setErr(''); }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'Нужно запустить khazin-all.sql в Supabase.' : 'Не получилось загрузить финансы.'));
  useEffect(() => {
    load();
    fetch('https://api.frankfurter.app/latest?from=USD&to=EUR').then((r) => r.json()).then((j) => { if (j?.rates?.EUR) setRate(j.rates.EUR); }).catch(() => {});
  }, []);
  return { d, err, rate, reload: load };
}

// ===== a card for «Решить» =====
export function KzAlertCard({ a, reload }: { a: KzAlert; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  if (String(a.key || '').startsWith('bud:')) return <BudAlertCard a={a} reload={reload} />;
  return (
    <div className="kz-card">
      <div className="kz-t">{a.title}</div>
      <div className="tiny">{a.text}</div>
      <div className="kt-acts kz-acts"><button type="button" className="pri-btn" disabled={busy} onClick={() => { setBusy(true); kzAlertDone(a.id).then(reload).catch(() => setBusy(false)); }}>Понятно</button></div>
    </div>
  );
}

// ===== Касса: the month in one number =====
export function FinKassa({ d, rate, go }: { d: KzFin; rate: number; go: (v: 'svc' | 'team' | 'month' | 'add' | 'lim') => void }) {
  const m = monthKey();
  const x = useMemo(() => monthMoney(d, m, rate), [d, m, rate]);
  const inUsd = x.inEur / rate;
  const due = dueSoon(d, 7);
  const low = balances(d).filter((b) => b.left != null && ((b.left ?? 0) < (d.lim.pre ?? LIM_DEF.pre ?? 5) || (b.days != null && b.days < 7)));
  const groups = Object.keys(GROUPS).map((g) => ({ g, ...(x.byGroup[g] ?? { usd: 0, fc: 0 }) }));
  const since = d.ai_m.length ? d.ai_m.map((a) => a.m).sort()[0] : null;
  return (
    <div className="amn-room">
      <div className="kz-tot"><span>{monthName(m).replace(/ \d{4}.*$/, '')}: ушло на проект<small>прогноз до конца месяца ≈ {usd(x.forecast, 0)}</small></span><b>{usd(x.spent, 0)}</b></div>
      <div className="amn-kv"><div><b>{usd(x.spent, 0)}</b>ушло</div><div><b>{eur(x.inEur)}</b>пришло</div><div><b className={inUsd - x.spent < 0 ? 'kzf-neg' : ''}>{inUsd - x.spent < 0 ? '−' : '+'}{usd(Math.abs(inUsd - x.spent), 0)}</b>итог</div></div>
      <div className="hq-sec"><span>Куда уходят деньги</span><button type="button" className="link-btn" onClick={() => go('month')}>подробно ›</button></div>
      <div className="kz-box">
        {groups.map((g) => (
          <button key={g.g} type="button" className="kz-r kzf-rowbtn" onClick={() => go(g.g === 'team' || g.g === 'app' ? 'team' : 'svc')}>
            <span>{GROUPS[g.g]}</span><b>{usd(g.usd)}{g.fc - g.usd > 0.5 && <small> → {usd(g.fc, 0)}</small>}</b>
          </button>
        ))}
      </div>
      {(due.length > 0 || low.length > 0) && <div className="hq-sec"><span>Скоро спишут и кончится</span></div>}
      {due.map((s) => <div key={s.k + s.at} className="kz-pay"><span className="kz-ic w">{new Date(s.at).getUTCDate()}</span><span className="kz-n"><b>{s.name} · {dm(s.at)}</b><small>с карты</small></span><span className="kz-v">{s.usd != null ? `≈ ${money(s.usd, s.cur)}` : '—'}</span></div>)}
      {low.map((b) => <div key={b.k} className="kz-pay"><span className="kz-ic x">!</span><span className="kz-n"><b>{b.name} · осталось ≈ {usd(Math.max(0, b.left ?? 0))}</b><small>{b.days == null ? 'темп пока не виден' : b.days < 1 ? 'при нынешнем темпе меньше чем на день' : `хватит примерно на ${Math.floor(b.days)} дн.`}</small></span><span className="kz-v">пополнить</span></div>)}
      <div className="kt-row kzf-btns">
        <button type="button" className="pri-btn kz-btn" onClick={() => go('add')}>+ Записать</button>
        <button type="button" className="ghost-btn" onClick={() => go('lim')}>Лимиты</button>
      </div>
      <p className="tiny">Claude считается по каждому ответу{since ? ` с ${monthName(since)}` : ''}, Treg с 08.12.2026. Vercel, Карты и шлюз Хазин видит сам, раз в день в 06:30. Пополнения Anthropic и Treg, разовые траты и подписки вне сайта отмечаешь ты.</p>
    </div>
  );
}

// ===== Сервисы: the register =====
// Their spending Хазин counts himself, their balance (no API) the owner marks.
const HANDBAL = new Set(['anthropic', 'treg']);
const KIND: Record<KzService['kind'], string> = { plan: 'подписка', prepaid: 'предоплата', usage: 'по расходу', fee: 'комиссия', year: 'раз в год', free: 'бесплатно' };
const MAIL: Record<KzService['mail'], [string, string]> = { hello: ['hello@ ✓', 'ok'], gmail: ['личный gmail', 'bad'], other: ['другая почта', 'bad'], none: ['', ''] };

function svcValue(s: KzService, d: KzFin, rate: number): [string, string] {
  const it = d.pic?.items.find((i) => i.k === s.k);
  const b = balances(d).find((x) => x.k === s.k);
  if (s.k === 'vercel' && it?.charge != null) return [usd(it.charge), 'к списанию'];
  if (b && b.left != null) return [usd(Math.max(0, b.left)), 'остаток'];
  if (s.k === 'maps' && it?.cost != null) return [eur(it.cost), `из ${eur(it.budget ?? 10)}`];
  if (s.k === 'nowpay') { const x = monthMoney(d, monthKey(), rate).lines.find((l) => l.k === 'nowpay'); return [usd(x?.usd ?? 0), 'за месяц']; }
  if ((s.k === 'supabase' || s.k === 'brevo') && s.kind === 'free') return [it?.value ?? '$0', s.k === 'supabase' ? 'база' : 'писем за сутки'];
  if (s.kind === 'free') return ['$0', 'Free'];
  if (s.kind === 'usage') return ['?', 'по расходу'];
  if (s.usd != null) return [money(s.usd, s.cur), s.kind === 'year' ? 'в год' : 'в месяц'];
  if (s.k === 'treg' || s.k === 'anthropic') return ['?', 'нет отметки'];
  return ['—', ''];
}

function SvcForm({ s, onDone }: { s: Partial<KzService> | null; onDone: (changed: boolean) => void }) {
  const [f, setF] = useState<Partial<KzService>>(s ?? { kind: 'plan', cur: '$', mail: 'hello', on: true });
  const [msg, setMsg] = useState('');
  const set = (p: Partial<KzService>) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    if (!f.name?.trim()) { setMsg('Впиши название.'); return; }
    const r = await kzSvcSave({ ...f, usd: f.usd === null || f.usd === undefined || (f.usd as unknown) === '' ? '' : f.usd }).catch(() => ({ error: 'net' } as { ok?: boolean; error?: string }));
    if (r?.ok) onDone(true); else setMsg('Не сохранилось. Проверь интернет.');
  };
  return (
    <div className="kz-box kzf-form">
      <h4>{s?.k ? s.name : 'Новый сервис или подписка'}</h4>
      <label>Название<input value={f.name ?? ''} disabled={!!s?.auto} onChange={(e) => set({ name: e.target.value })} placeholder="например, Claude Max" /></label>
      <label>Зачем<input value={f.why ?? ''} onChange={(e) => set({ why: e.target.value })} placeholder="для чего он проекту" /></label>
      <div className="kzf-two">
        <label>Как платим<select value={f.kind} onChange={(e) => set({ kind: e.target.value as KzService['kind'] })}>{Object.entries(KIND).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Почта<select value={f.mail} onChange={(e) => set({ mail: e.target.value as KzService['mail'] })}><option value="hello">hello@</option><option value="gmail">личный gmail</option><option value="other">другая</option><option value="none">без почты</option></select></label>
      </div>
      <div className="kzf-two">
        <label>Сумма<span className="kzf-amt"><select value={f.cur} onChange={(e) => set({ cur: e.target.value as '$' | '€' })}><option>$</option><option>€</option></select><input inputMode="decimal" value={f.usd ?? ''} onChange={(e) => set({ usd: (e.target.value.replace(',', '.') as unknown) as number })} placeholder={f.kind === 'prepaid' ? 'по расходу' : '0'} /></span></label>
        <label>Следующее списание<input type="date" value={f.next_at ?? ''} onChange={(e) => set({ next_at: e.target.value || null })} /></label>
      </div>
      <label>Заметка<input value={f.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></label>
      <label className="kzf-chk"><input type="checkbox" checked={f.on !== false} onChange={(e) => set({ on: e.target.checked })} /> Пользуемся сейчас</label>
      {s?.auto && <p className="tiny">Цифры этого сервиса Хазин видит сам. Здесь меняются только описание, почта и тариф.</p>}
      <div className="kt-acts kz-acts">
        <button type="button" className="pri-btn" onClick={save}>Сохранить</button>
        <button type="button" className="ghost-btn n" onClick={() => onDone(false)}>Отмена</button>
        {s?.k && !s.auto && <button type="button" className="ghost-btn n" onClick={async () => { if (confirm(`Убрать «${s.name}» из списка?`)) { await kzSvcDel(s.k!).catch(() => {}); onDone(true); } }}>Убрать</button>}
      </div>
      {msg && <p className="tiny kz-err">{msg}</p>}
    </div>
  );
}

export function FinServices({ d, rate, reload, openPay }: { d: KzFin; rate: number; reload: () => void; openPay: () => void }) {
  const [edit, setEdit] = useState<Partial<KzService> | null | undefined>(undefined);
  const paid = d.services.filter((s) => s.kind !== 'free');
  const free = d.services.filter((s) => s.kind === 'free');
  const notHello = paid.filter((s) => s.on && (s.mail === 'gmail' || s.mail === 'other'));
  if (edit !== undefined) return <div className="amn-room"><SvcForm s={edit} onDone={(c) => { setEdit(undefined); if (c) reload(); }} /></div>;
  const Row = ({ s }: { s: KzService }) => {
    const [v, sub] = svcValue(s, d, rate);
    const mail = MAIL[s.mail];
    const next = nextCharge(s);
    return (
      <button type="button" className={`kz-pay kzf-svc${s.on ? '' : ' kz-dim'}`} onClick={() => setEdit(s)}>
        <span className="kz-n">
          <b>{s.name} <span className={`kzf-src ${s.kind === 'free' ? 'free' : s.auto && !HANDBAL.has(s.k) ? 'auto' : 'hand'}`}>{s.kind === 'free' ? 'FREE' : HANDBAL.has(s.k) ? 'ОСТАТОК ВРУЧНУЮ' : s.auto ? 'АВТО' : 'ВРУЧНУЮ'}</span></b>
          <small>{s.why}{next && s.kind !== 'free' ? ` · ${dm(next.toISOString())}` : ''}{mail[0] ? <> · <span className={`kzf-mail ${mail[1]}`}>{mail[0]}</span></> : null}{!s.on ? ' · не пользуемся' : ''}</small>
        </span>
        <span className="kz-v">{v}<small>{sub}</small></span>
      </button>
    );
  };
  return (
    <div className="amn-room">
      <div className="amn-kv"><div><b>{d.services.filter((s) => s.on).length}</b>сервисов</div><div><b>{paid.filter((s) => s.on).length}</b>платных</div><div><b className={notHello.length ? 'kzf-neg' : ''}>{notHello.length}</b>не на hello@</div></div>
      <div className="hq-sec"><span>Платные</span></div>
      {paid.map((s) => <Row key={s.k} s={s} />)}
      <div className="hq-sec"><span>Бесплатные, следит за лимитами</span></div>
      {free.map((s) => <Row key={s.k} s={s} />)}
      <button type="button" className="kzf-add" onClick={() => setEdit(null)}>+ Добавить сервис или подписку</button>
      {notHello.length > 0 && <p className="amn-warn">Не на hello@: {notHello.map((s) => s.name).join(', ')}. Счета и письма о списаниях приходят на личную почту, Амин их не видит. Перенос делаем отдельно, по одному сервису.</p>}
      <p className="tiny">Новый сервис попадает сюда сам: сайт не соберётся, пока его нет в этом списке, а чек от незнакомого сервиса на hello@ придёт карточкой в «Решить».</p>
      <button type="button" className="link-btn" onClick={openPay}>Счета подробно и отметки остатка ›</button>
    </div>
  );
}

// ===== Команда ИИ =====
export function FinTeam({ d, rate }: { d: KzFin; rate: number }) {
  const months = monthsOf(d).slice(0, 4);
  const [m, setM] = useState(months[0]);
  const x = useMemo(() => monthMoney(d, m, rate), [d, m, rate]);
  const cur = m === monthKey();
  const teamUsd = x.team.reduce((a, t) => a + t.usd, 0);
  const teamFc = x.team.reduce((a, t) => a + t.fc, 0);
  const appUsd = x.app.reduce((a, t) => a + t.usd, 0);
  const max = Math.max(0.01, ...x.team.map((t) => t.usd));
  const days = cur ? Math.max(1, (Date.now() - Date.parse(`${m}-01T00:00:00Z`)) / 86400000) : monthDays(m);
  return (
    <div className="amn-room">
      {months.length > 1 && <div className="hk-tabs kz-months">{[...months].reverse().map((k) => <button key={k} type="button" aria-pressed={k === m} onClick={() => setM(k)}>{short(k)}</button>)}</div>}
      <div className="kz-tot"><span>ИИ-команда за {monthName(m).replace(/ \d{4}.*$/, '')}<small>≈ {usd(teamUsd / days)} в день{cur ? ` · прогноз ${usd(teamFc, 0)}` : ''}</small></span><b>{usd(teamUsd)}</b></div>
      <div className="kz-box">
        {!x.team.length && <p className="tiny">Расходов команды за этот месяц нет.</p>}
        {x.team.map((t) => (
          <div key={t.k} className="kzf-ag">
            <div className="kzf-agh"><b>{t.name}</b><small>{t.role}</small><span>{usd(t.usd)}</span></div>
            <div className="kz-bar"><i style={{ width: `${Math.max(2, (t.usd / max) * 100)}%` }} /></div>
            <small className="tiny">{[t.ai ? `Claude ${usd(t.ai)}` : '', t.treg ? `Treg ${usd(t.treg)}` : '', t.video ? `видео ${usd(t.video)}` : ''].filter(Boolean).join(' · ')}{cur && d.ai_today[t.k] ? ` · сегодня ${usd(d.ai_today[t.k])}` : ''}{cur && d.ai_avg7[t.k] ? ` · обычно ${usd(d.ai_avg7[t.k])} в день` : ''}</small>
          </div>
        ))}
      </div>
      <div className="hq-sec"><span>ИИ в приложении</span><i>{usd(appUsd)}</i></div>
      <div className="kz-box">
        {!x.app.length && <p className="tiny">Пока ничего.</p>}
        {x.app.map((a) => <div key={a.k} className="kz-r"><span>{a.name}</span><b>{usd(a.usd)}</b></div>)}
      </div>
      <p className="tiny">Цена каждого ответа считается в момент ответа. Модель для задачи меняется в «Команда» → «Модели», поставить помощника на паузу можно там же. Хазин только показывает.</p>
    </div>
  );
}

// ===== Записать: by hand or by voice =====
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1100 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  let q = 0.8, url = c.toDataURL('image/jpeg', q);
  while (url.length > 380000 && q > 0.3) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
  return url;
}
type Rec = { kind: KzEntry['kind']; k: string; usd: string; cur: '$' | '€'; every: KzEntry['every']; at: string; note: string; pic?: string };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

export function FinRecord({ d, reload, back }: { d: KzFin; reload: () => void; back: () => void }) {
  const [r, setR] = useState<Rec>({ kind: 'spend', k: '', usd: '', cur: '$', every: 'once', at: today(), note: '' });
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const mic = useMic(setSay);
  const set = (p: Partial<Rec>) => setR((x) => ({ ...x, ...p }));
  const parse = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true); setMsg('');
    const x = await khazinOp<{ rec?: Omit<Rec, 'usd'> & { usd: number } }>({ act: 'parse', text });
    setBusy(false);
    if (!x.rec) { setMsg('Не понял фразу. Заполни поля сам.'); return; }
    setR({ ...x.rec, usd: x.rec.usd ? String(x.rec.usd) : '' });
    setMsg('Заполнил поля. Проверь и нажми «Записать».');
  };
  const save = async () => {
    const v = Number(r.usd.replace(',', '.'));
    if (!(v > 0)) { setMsg('Впиши сумму.'); return; }
    setBusy(true); setMsg('');
    const x = await kzEntryAdd({ ...r, usd: v }).catch(() => ({ error: 'net' } as { error: string; ok?: boolean; mark?: string | null }));
    setBusy(false);
    if (!x?.ok) { setMsg(x?.error === 'pic' ? 'Картинка слишком большая.' : 'Не сохранилось. Проверь интернет.'); return; }
    setMsg(`Записал: ${r.kind === 'spend' ? 'расход' : r.kind === 'topup' ? 'пополнение' : 'доход'} ${r.cur}${v}${x.mark ? '. Остаток у Хакима тоже обновлён.' : '.'}`);
    setR({ kind: r.kind, k: '', usd: '', cur: '$', every: 'once', at: today(), note: '' }); setSay('');
    reload();
  };
  return (
    <div className="amn-room">
      <button type="button" className="link-btn kzf-back" onClick={back}>‹ Касса</button>
      <div className="hq-sec"><span>Скажи или напиши одной фразой</span></div>
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void parse(say); }}>
        <textarea value={say} rows={1} maxLength={400} onChange={(e) => setSay(e.target.value)} placeholder={mic.rec ? 'Говори…' : '«Пополнил Anthropic на 50 долларов»'} />
        {say.trim() ? <button type="submit" className="pri-btn" disabled={busy}>{busy ? '…' : '➤'}</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(say)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny kz-err">{mic.err}</p>}
      <div className="hq-sec"><span>Запись</span></div>
      <div className="kt-chips kzf-chips">{([['spend', 'Расход'], ['topup', 'Пополнил баланс'], ['income', 'Доход']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={r.kind === k} onClick={() => set({ kind: k })}>{t}</button>)}</div>
      <div className="kz-box kzf-form">
        <label>Сервис<select value={r.k} onChange={(e) => set({ k: e.target.value })}><option value="">другое</option>{d.services.map((s) => <option key={s.k} value={s.k}>{s.name}</option>)}</select></label>
        <div className="kzf-two">
          <label>Сумма<span className="kzf-amt"><select value={r.cur} onChange={(e) => set({ cur: e.target.value as '$' | '€' })}><option>$</option><option>€</option></select><input inputMode="decimal" value={r.usd} onChange={(e) => set({ usd: e.target.value })} placeholder="0" /></span></label>
          <label>Дата<input type="date" value={r.at} onChange={(e) => set({ at: e.target.value })} /></label>
        </div>
        {r.kind !== 'topup' && <label>Как часто<select value={r.every} onChange={(e) => set({ every: e.target.value as Rec['every'] })}><option value="once">один раз</option><option value="month">каждый месяц</option><option value="year">каждый год</option></select></label>}
        <label>Заметка<input value={r.note} onChange={(e) => set({ note: e.target.value })} placeholder={r.k ? '' : 'что это'} /></label>
        <label className="kzf-file">📎 {r.pic ? 'чек прикреплён' : 'Чек или скриншот (по желанию)'}<input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set({ pic: await shrink(f).catch(() => undefined) }); }} /></label>
        <button type="button" className="pri-btn kz-btn" disabled={busy} onClick={save}>Записать</button>
      </div>
      {msg && <p className="tiny">{msg}</p>}
      {r.kind === 'topup' && <p className="tiny">Пополнение не считается расходом: расход это ответы, оплаченные с баланса. Хазин запоминает остаток, чтобы сказать, на сколько дней хватит.</p>}
      <div className="hq-sec"><span>Последние записи</span></div>
      {!d.entries.length && <p className="tiny">Записей пока нет.</p>}
      {d.entries.slice(0, 12).map((e) => (
        <div key={e.id} className="kz-pay">
          <span className={`kz-ic ${e.kind === 'income' ? 'ok' : e.kind === 'topup' ? 'w' : 'n'}`}>{e.kind === 'income' ? '+' : e.kind === 'topup' ? '↑' : '−'}</span>
          <span className="kz-n"><b>{d.services.find((s) => s.k === e.k)?.name || e.k || e.note || 'запись'}</b><small>{dm(e.at)}{e.every !== 'once' ? (e.every === 'month' ? ' · каждый месяц' : ' · каждый год') : ''}{e.note && e.k ? ` · ${e.note}` : ''}{e.pic ? <> · <button type="button" className="link-btn kz-chk" onClick={async () => { const u = await kzEntryPic(e.id).catch(() => null); if (u) { const w = window.open(''); w?.document.write(`<img src="${u}" style="max-width:100%">`); } }}>чек</button></> : null}</small></span>
          <span className="kz-v">{money(e.usd, e.cur)}<small><button type="button" className="link-btn kz-chk" onClick={async () => { if (confirm('Удалить запись?')) { await kzEntryDel(e.id).catch(() => {}); reload(); } }}>удалить</button></small></span>
        </div>
      ))}
    </div>
  );
}

// ===== Лимиты =====
export function FinLimits({ d, reload, back }: { d: KzFin; reload: () => void; back: () => void }) {
  const L = { ...LIM_DEF, ...Object.fromEntries(Object.entries(d.lim).filter(([, v]) => v !== undefined)) } as typeof LIM_DEF;
  const [f, setF] = useState({ month: String(L.month ?? ''), team_day: String(L.team_day ?? ''), app_day: String(L.app_day ?? ''), pre: String(L.pre ?? '') });
  const [msg, setMsg] = useState('');
  const save = async (p: Record<string, unknown>) => { setMsg(''); try { await kzLimits(p); setMsg('Сохранил.'); reload(); } catch { setMsg('Не сохранилось.'); } };
  const num = (v: string) => (v.trim() === '' ? '' : Number(v.replace(',', '.')));
  const Row = ({ k, t }: { k: keyof typeof f; t: string }) => (
    <label className="kz-r kzf-lim"><span>{t}</span><span className="kzf-amt">$<input inputMode="decimal" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} placeholder="нет" /></span></label>
  );
  const Tri = ({ k, t, sub }: { k: 'due' | 'spike' | 'mail'; t: string; sub: string }) => (
    <div className="kz-box kzf-rule"><div className="kz-t">{t}</div><div className="kzf-tri">{(['tell', 'off'] as const).map((v) => <button key={v} type="button" aria-pressed={L[k] === v} onClick={() => save({ [k]: v })}>{v === 'tell' ? 'Сообщать' : 'Не надо'}</button>)}</div><small className="tiny">{sub}</small></div>
  );
  return (
    <div className="amn-room">
      <button type="button" className="link-btn kzf-back" onClick={back}>‹ Касса</button>
      <div className="hq-sec"><span>Лимиты</span></div>
      <div className="kz-box">
        <Row k="month" t="Бюджет проекта в месяц, без подписок" />
        <Row k="team_day" t="ИИ-команда в день" />
        <Row k="app_day" t="ИИ в приложении в день" />
        <Row k="pre" t="Предоплата меньше" />
        <button type="button" className="pri-btn kz-btn kzf-save" onClick={() => save({ month: num(f.month), team_day: num(f.team_day), app_day: num(f.app_day), pre: num(f.pre) })}>Сохранить лимиты</button>
      </div>
      <div className="hq-sec"><span>Предупреждения</span></div>
      <Tri k="due" t="Списание через 3 дня" sub="Пишет в «Решить»." />
      <Tri k="spike" t="Помощник тратит вдвое больше обычного" sub="Пишет в «Решить» и присылает пуш." />
      <Tri k="mail" t="Платный сервис не на hello@" sub="Раз в месяц напоминает, какие сервисы ещё на личной почте." />
      <button type="button" className="link-btn" onClick={async () => { const r = await khazinOp<{ r?: string }>({ act: 'watch' }); setMsg(r.error ? `Не получилось: ${r.error}` : 'Проверил, всё новое в «Решить».'); reload(); }}>↻ Проверить сейчас</button>
      {msg && <p className="tiny">{msg}</p>}
      <p className="kz-note kzf-never"><b>Никогда:</b> платить, пополнять, менять тарифы, выключать сервисы. Помощников останавливает только по твоим правилам в «Бюджет» → «Правила». Проверяет раз в час.</p>
    </div>
  );
}

// ===== Месяц: in against out =====
function csvOut(d: KzFin, m: string, rate: number) {
  const x = monthMoney(d, m, rate);
  const head = ['Месяц', 'Группа', 'Статья', 'Ушло, $', 'К концу месяца, $'];
  const rows = x.lines.map((l) => [m, GROUPS[l.g] ?? l.g, l.name, l.usd.toFixed(2), l.fc.toFixed(2)]);
  for (const t of x.topups) rows.push([m, 'Пополнения (не расход)', `${t.name} ${t.at}`, t.usd.toFixed(2), '']);
  for (const i of x.inLines) rows.push([m, 'Пришло, €', i.name, '', (i.eur).toFixed(2)]);
  const text = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = `living-muslim-rashody-${m}.csv`;
  a.click();
}

export function FinMonth({ d, rate, children }: { d: KzFin; rate: number; children?: React.ReactNode }) {
  const months = monthsOf(d);
  const [m, setM] = useState(months[0]);
  const six = [...months].slice(0, 6).reverse().map((k) => ({ k, x: monthMoney(d, k, rate) }));
  const max = Math.max(1, ...six.map((s) => Math.max(s.x.forecast, s.x.inEur / rate)));
  const x = monthMoney(d, m, rate);
  const cur = m === monthKey();
  const total = x.inEur / rate - (cur ? x.forecast : x.spent);
  const per = d.users > 0 ? (cur ? x.forecast : x.spent) / d.users : 0;
  const aiPer = d.users > 0 ? ((x.byGroup.app?.[cur ? 'fc' : 'usd'] ?? 0)) / d.users : 0;
  return (
    <div className="amn-room">
      <div className="kzf-chart">
        {six.map((s) => (
          <button key={s.k} type="button" aria-pressed={s.k === m} onClick={() => setM(s.k)}>
            <span className="kzf-bars"><i className="out" style={{ height: `${Math.max(2, (s.x.forecast / max) * 100)}%` }} /><i className="in" style={{ height: `${Math.max(2, ((s.x.inEur / rate) / max) * 100)}%` }} /></span>
            {short(s.k)}{s.k === monthKey() ? '*' : ''}
          </button>
        ))}
      </div>
      <p className="tiny"><span className="kzf-dot out" /> ушло <span className="kzf-dot in" /> пришло · * прогноз до конца месяца · нажми месяц</p>
      <div className="kz-box">
        <h4>Пришло · {monthName(m)}</h4>
        {!x.inLines.length && <div className="kz-r"><span>Оплат пока не было</span><b>€0</b></div>}
        {x.inLines.map((i) => <div key={i.name} className="kz-r"><span>{i.name}</span><b>{eur(i.eur)}</b></div>)}
        {!d.services.find((s) => s.k === 'stripe' && s.on) && <div className="kz-r"><span>Садака и «Круг основателей» картой</span><small>ждут Stripe</small></div>}
      </div>
      <div className="kz-box">
        <h4>Ушло · {cur ? 'сейчас → к концу месяца' : monthName(m)}</h4>
        {!x.lines.length && <p className="tiny">Расходов не видно.</p>}
        {x.lines.map((l) => <div key={l.k} className="kz-r"><span>{l.name}</span><b>{usd(l.usd)}{cur && l.fc - l.usd > 0.01 && <small> → {usd(l.fc)}</small>}</b></div>)}
      </div>
      {x.topups.length > 0 && <div className="kz-box"><h4>Пополнения балансов <small className="tiny">не расход</small></h4>{x.topups.map((t, i) => <div key={i} className="kz-r"><span>{t.name} · {dm(t.at)}</span><b>{usd(t.usd)}</b></div>)}</div>}
      <div className={`kz-tot${total < 0 ? ' neg' : ''}`}><span>Итог: {monthName(m).replace(/ \d{4}.*$/, '')}<small>{cur ? 'пришло минус расходы к концу месяца' : 'пришло минус ушло'} · $1 ≈ €{rate.toFixed(2)}</small></span><b>{total < 0 ? '−' : '+'}{usd(Math.abs(total))}</b></div>
      {d.users > 0 && <div className="kz-box tiny">Цена одного пользователя: <b>{usd(per)}</b> в месяц · ИИ в приложении на одного: <b>{usd(aiPer, 3)}</b> · пользователей {d.users}</div>}
      <button type="button" className="kz-dl" onClick={() => csvOut(d, m, rate)}><span className="kz-ic ok">⬇</span>Расходы и доходы за месяц (Excel)<small>CSV</small></button>
      {children}
    </div>
  );
}
