import { useEffect, useState } from 'react';
import { accessToken } from '../auth';

// «Для владельца» → Хазин → Расходы (moved from Хаким) (06.12.2026): how much money each paid service has left, what it spends, the next
// charge and when the money runs out. The picture is made by api/_billing.js once a day (06:30 Amsterdam) and by
// «Обновить»; Claude's balance is recomputed here from the counted answers and the owner's marks, so «Я пополнил»
// shows at once. Data: supabase/billing.sql (lm_admin_billing, lm_admin_billing_mark).

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const t = await accessToken();
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t ?? KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(r.status === 404 ? 'nosql' : String(r.status));
  return (await r.json()) as T;
}

type Level = 'ok' | 'y' | 'r' | 'na';
interface Item { k: string; name: string; kind: 'paid' | 'limit'; level: Level; value: string; sub?: string; note: string; pct?: number; left?: boolean; detail?: any; mark?: Mark }
interface Pic { at: string; items: Item[]; alerts: { k: string; level: string; text: string }[]; worst: Level; line: string; spent: number; forecast: number; src: Record<string, string> }
interface Mark { at: string; kind: 'topup' | 'balance'; usd: number; bal: number; spent_at: number }
export interface PaySettings { days?: number; pct?: number; spike?: number; remind?: number }
interface Raw {
  ai_days: { d: string; usd: number; n: number }[];
  ai_month_src: { src: string; usd: number; n: number }[];
  ai_month_model: { model: string; usd: number; n: number }[];
  ai_spent: number; ai_first: string | null;
  ai_err: { n: number; last: string | null; msg: string | null };
  marks: Record<string, Mark>;
  marks_list: (Mark & { k: string })[];
  settings: { pay?: PaySettings; paypush?: boolean } | null;
  pic: { day: string; data: Pic; at: string } | null;
}

const SRC: Record<string, string> = { app: 'Марьям и Юсуф в приложении', guest: 'Помощник на лендинге', hakim: 'Хаким', katiba: 'Катиба (главный круг)', blog: 'Статьи блога', book: 'Книги с пересказом',
  food: 'Фото еды и чеки', translate: 'Перевод в кругах', khutba: 'Перевод хутбы', circle: 'ИИ в кругах', remember: 'Память помощника', transcribe: 'Итоги голосовых' };
const FREE = 'Бесплатно и без лимитов, следить не нужно: почта Zoho, Telegram-бот, Turnstile, Google Analytics, GitHub.';

const money = (n: number, cur = '$') => `${cur}${(Math.round(n * 100) / 100).toFixed(2).replace('.', ',')}`;
const ddmm = (iso: string | Date) => new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
const dmy = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

/** Claude's money right now (the same formula as aiEstimate in api/_billing.js). */
function aiNow(raw: Raw) {
  const today = new Date().toISOString().slice(0, 10);
  const full = raw.ai_days.filter((x) => x.d < today).slice(-7);
  const avg = full.length ? full.reduce((s, x) => s + Number(x.usd), 0) / full.length : 0;
  const month = raw.ai_month_src.reduce((s, x) => s + Number(x.usd), 0);
  const mark = raw.marks?.ai;
  if (!mark) return { avg, month, left: null as number | null, daysLeft: null as number | null, mark: null as Mark | null };
  const left = Number(mark.bal) - (Number(raw.ai_spent) - Number(mark.spent_at));
  return { avg, month, left, daysLeft: avg > 0 ? left / avg : null, mark };
}

function aiItem(raw: Raw, S: PaySettings, base?: Item): Item {
  const a = aiNow(raw);
  const name = 'ИИ Claude (Anthropic)';
  if (raw.ai_err?.n) return { k: 'ai', name, kind: 'paid', level: 'r', value: '$0', sub: 'отказ', note: 'Claude отказывает: «мало средств на счёте». Пополни на console.anthropic.com.' };
  if (a.left === null) return { k: 'ai', name, kind: 'paid', level: 'na', value: '?', sub: 'нет отметки', note: `Марьям, Юсуф, Хаким, книги, фото еды. В этом месяце потрачено ${money(a.month)}. Отметь, сколько сейчас на счёте.` };
  const lvl: Level = a.left <= 1 || (a.daysLeft !== null && a.daysLeft < 3) ? 'r' : a.daysLeft !== null && a.daysLeft < (S.days ?? 7) ? 'y' : 'ok';
  return { ...(base || {}), k: 'ai', name, kind: 'paid', level: lvl, value: `≈ ${money(Math.max(a.left, 0))}`, sub: 'остаток', left: true,
    pct: Math.round((Math.max(a.left, 0) / Math.max(Number(a.mark!.bal), 0.01)) * 100),
    note: `Марьям, Юсуф, Хаким, книги, фото еды. ${a.daysLeft !== null ? `Хватит примерно на ${Math.max(0, Math.floor(a.daysLeft))} дн.` : 'Расхода пока нет.'}` };
}

const Dot = ({ l }: { l: Level }) => <i className={`hk-dot ${l === 'ok' ? '' : l === 'na' ? 'g' : l}`} />;
const Bar = ({ p, l }: { p?: number; l: Level }) => (p == null ? null : <div className="hkp-bar"><i className={l === 'ok' || l === 'na' ? '' : l} style={{ width: `${Math.min(100, Math.max(2, p))}%` }} /></div>);

function Row({ it, onOpen }: { it: Item; onOpen: () => void }) {
  return (
    <button type="button" className="hp-row" onClick={onOpen}>
      <Dot l={it.level} />
      <span className="hp-n"><b>{it.name}</b><small>{it.note}</small><Bar p={it.pct} l={it.level} /></span>
      <span className="hp-v">{it.value}{it.sub && <small>{it.sub}</small>}</span>
    </button>
  );
}

// ===== marks =====

function MarkForm({ k, kinds, onDone }: { k: 'ai' | 'treg'; kinds: ('topup' | 'balance')[]; onDone: () => void }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const send = async (kind: 'topup' | 'balance') => {
    const n = Number(v.replace(',', '.').replace(/[^\d.]/g, ''));
    if (!n && n !== 0) { setMsg('Впиши сумму в долларах.'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await call<{ ok?: boolean; bal?: number; error?: string }>('lm_admin_billing_mark', { p_k: k, p_kind: kind, p_usd: n });
      if (!r?.ok) setMsg('Не сохранилось.'); else { setV(''); setMsg(`Записал: теперь ${money(Number(r.bal))}.`); onDone(); }
    } catch (e) { setMsg(String((e as Error).message) === 'nosql' ? 'Нужно запустить billing.sql.' : 'Не сохранилось, попробуй ещё раз.'); } finally { setBusy(false); }
  };
  return (
    <div className="hp-mark">
      <label className="hp-inp"><span>$</span><input inputMode="decimal" placeholder="50" value={v} onChange={(e) => setV(e.target.value)} /></label>
      <div className="hk-btns">
        {kinds.includes('topup') && <button type="button" className="pri-btn hk-pri" disabled={busy || !v} onClick={() => send('topup')}>Я пополнил</button>}
        {kinds.includes('balance') && <button type="button" className={kinds.length > 1 ? 'ghost-btn' : 'pri-btn hk-pri'} disabled={busy || !v} onClick={() => send('balance')}>Сейчас там столько</button>}
      </div>
      {msg && <p className="tiny">{msg}</p>}
    </div>
  );
}

// ===== details =====

function Detail({ it, raw, reload, back }: { it: Item; raw: Raw; reload: () => void; back: () => void }) {
  const d = it.detail || {};
  return (
    <>
      <button type="button" className="link-btn hp-back" onClick={back}>‹ Оплаты</button>
      <section className="adm-box">
        <div className="hk-row-h"><h3>{it.name}</h3><Dot l={it.level} /></div>
        {it.k === 'vercel' && (d.usage !== undefined ? (
          <>
            <p className="tiny">Включённые $20 с {ddmm(d.from)} по {ddmm(d.next)}</p>
            <div className="hp-big">{money(d.usage)} <small>из $20</small></div>
            <Bar p={(d.usage / 20) * 100} l={it.level} />
            <p className="hp-note">{d.forecast > 20
              ? <>При таком темпе $20 закончатся около <b>{d.endsOn ? ddmm(d.endsOn) : '?'}</b>. Сайт Vercel не отключит, а спишет разницу с карты {ddmm(d.next)}: примерно <b>{money(d.over)} сверху</b>, всего ~{money(d.charge)}.</>
              : <>Укладываемся во включённые $20: {ddmm(d.next)} спишут только тариф, $20.</>}</p>
            {d.days?.length > 0 && (() => {
              const mx = Math.max(...d.days.map((x: any) => x.usd), 0.01);
              return <div className="hp-cols">{d.days.slice(-14).map((x: any) => <i key={x.d} title={`${ddmm(x.d)}: ${money(x.usd)}`} style={{ height: `${Math.max(3, (x.usd / mx) * 100)}%` }} />)}</div>;
            })()}
            <h3 className="hp-h">Куда ушло</h3>
            {(d.top || []).map((x: any) => <div className="hp-kv" key={x.name}><span>{x.name}</span><b>{money(x.usd)}</b></div>)}
            {(d.top?.[0]?.name || '').startsWith('Сборки') && (
              <div className="hk-sum">Больше всего уходит на сборки: каждая тестовая ссылка и выкладка собирается на быстрой машине. Можно собирать на обычной (Vercel → Settings → Build → выключить Enhanced Builds) или собирать тестовые ссылки только для веток, которые ты смотришь. Скажи Claude, если хочешь это сделать.</div>
            )}
          </>
        ) : (
          <div className="hp-note">
            <p>Хазин пока не видит расход Vercel: нужен токен с доступом к счёту. Сделай один раз:</p>
            <ol>
              <li>vercel.com → аватар → <b>Account Settings → Tokens</b> → Create.</li>
              <li>Имя «Hakim billing», Scope: команда <b>Habibi</b>, срок: без срока или 1 год.</li>
              <li>Скопируй токен → проект living-muslim → <b>Settings → Environment Variables</b> → имя <b>VERCEL_BILLING_TOKEN</b>, значение токен, Production, тип Sensitive.</li>
              <li>Напиши Claude «токен вписал» — он выложит, и Хазин начнёт считать.</li>
            </ol>
            <p className="tiny">Хазин только читает расходы, ничего не меняет.</p>
          </div>
        ))}
        {it.k === 'ai' && (() => {
          const a = aiNow(raw);
          return (
            <>
              {a.left !== null ? (
                <>
                  <p className="tiny">Осталось примерно</p>
                  <div className="hp-big">{money(Math.max(a.left, 0))}</div>
                  <Bar p={it.pct} l={it.level} />
                  <p className="hp-note">{a.mark!.kind === 'topup' ? 'Пополнил' : 'Отметка'} {ddmm(a.mark!.at)} на {money(Number(a.mark!.usd))}. С тех пор потрачено {money(Number(raw.ai_spent) - Number(a.mark!.spent_at))}{a.avg > 0 && <>, в среднем <b>{money(a.avg)} в день</b>. Хватит до <b>{dmy(new Date(Date.now() + Math.max(0, a.daysLeft ?? 0) * 86400000).toISOString())}</b></>}.</p>
                </>
              ) : <p className="hp-note">Отметь, сколько сейчас на счёте в <b>console.anthropic.com → Billing</b>, и Хазин будет вести остаток сам. В этом месяце уже насчитано {money(a.month)}.</p>}
              <h3 className="hp-h">Кто тратит в этом месяце</h3>
              {raw.ai_month_src.length ? raw.ai_month_src.map((x) => <div className="hp-kv" key={x.src}><span>{SRC[x.src] || x.src} <small>· {x.n} отв.</small></span><b>{money(Number(x.usd))}</b></div>)
                : <p className="tiny">Хазин начал считать с этой выкладки, цифры появятся после первых ответов.</p>}
              <h3 className="hp-h">Отметить пополнение</h3>
              <MarkForm k="ai" kinds={['topup', 'balance']} onDone={reload} />
              <p className="tiny">Anthropic не даёт узнать баланс через API, поэтому Хазин сам считает каждый ответ ИИ по ценам Claude. Раз в неделю сверь с console.anthropic.com кнопкой «Сейчас там столько». Если ИИ ответит «мало средств», Хазин напишет сразу, даже ночью.</p>
            </>
          );
        })()}
        {it.k === 'treg' && (
          <>
            <p className="hp-note">{it.note}</p>
            <h3 className="hp-h">Сколько там сейчас</h3>
            <MarkForm k="treg" kinds={['balance']} onDone={reload} />
            <p className="tiny">Treg не даёт Хазину смотреть баланс, поэтому это твоя отметка. Можно спросить Claude «сколько на Treg», он посмотрит и скажет.</p>
          </>
        )}
        {it.k === 'maps' && (
          <>
            <p className="hp-note">{it.note}</p>
            {d.cost !== undefined && <><div className="hp-big">{money(d.cost, '€')} <small>из {money(d.budget, '€')}</small></div><Bar p={it.pct} l={it.level} /></>}
            {it.level === 'na' && <p className="tiny">Бюджет «Living Muslim Maps €10» в Google Cloud надо подключить к Pub/Sub, тогда Хаким увидит расход без новых ключей. Это делает Claude в твоём Google Cloud.</p>}
            <p className="tiny">Бюджет только предупреждает, расходы он не останавливает. Если цифра резко выросла, проверь ключ Карт в Google Cloud.</p>
          </>
        )}
        {!['vercel', 'ai', 'treg', 'maps'].includes(it.k) && <p className="hp-note">{it.note}</p>}
      </section>
    </>
  );
}

// ===== settings =====

function PaySet({ raw, reload }: { raw: Raw; reload: () => void }) {
  const S = { days: 7, pct: 80, spike: 3, remind: 3, ...(raw.settings?.pay || {}) };
  const [push, setPush] = useState(raw.settings?.paypush !== false);
  const save = async (p: Record<string, unknown>) => { await call('lm_admin_hakim_set', { p_settings: p }).catch(() => null); reload(); };
  const Sel = ({ k, opts, fmt }: { k: keyof PaySettings; opts: number[]; fmt: (n: number) => string }) => (
    <select value={S[k]} onChange={(e) => save({ pay: { ...S, [k]: Number(e.target.value) } })}>{opts.map((o) => <option key={o} value={o}>{fmt(o)}</option>)}</select>
  );
  return (
    <section className="adm-box">
      <h3>Когда предупреждать</h3>
      <label className="hk-tog"><span>Пуши об оплатах</span><span className="switch"><input type="checkbox" checked={push} onChange={(e) => { setPush(e.target.checked); save({ paypush: e.target.checked }); }} /><span /></span></label>
      <div className="hk-tog"><span>Деньги кончатся через</span><Sel k="days" opts={[3, 5, 7, 10, 14]} fmt={(n) => `${n} дн.`} /></div>
      <div className="hk-tog"><span>Лимит или бюджет заполнен на</span><Sel k="pct" opts={[60, 70, 80, 90]} fmt={(n) => `${n}%`} /></div>
      <div className="hk-tog"><span>Расход Claude вырос за день в</span><Sel k="spike" opts={[2, 3, 5]} fmt={(n) => `${n} раза`} /></div>
      <div className="hk-tog"><span>Напомнить о списании Vercel за</span><Sel k="remind" opts={[1, 2, 3, 5, 7]} fmt={(n) => `${n} дн.`} /></div>
    </section>
  );
}

// ===== the tab =====

export function HakimPay({ start }: { start?: string }) {
  const [raw, setRaw] = useState<Raw | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string>(start || '');
  const [busy, setBusy] = useState(false);
  const load = () => call<Raw>('lm_admin_billing').then((r) => { setRaw(r); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'Нужно запустить billing.sql в Supabase.' : 'Не получилось загрузить оплаты.'));
  useEffect(() => { load(); }, []);

  const refresh = async () => {
    setBusy(true); setErr('');
    try {
      const t = await accessToken();
      const r = await fetch('/api/push-tick?hakim=billing', { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(String(j.error || r.status).includes('PUSH_SECRET') ? 'На тестовой ссылке нет секретов: свежие цифры собираются только на основном сайте.' : `Ошибка: ${j.error ?? r.status}`);
      await load();
    } catch (e) { setErr(String(e)); } finally { setBusy(false); }
  };

  if (!raw) return <section className="adm-box"><p className="tiny">{err || 'Хазин считает расходы…'}</p></section>;
  const S = raw.settings?.pay || {};
  const pic = raw.pic?.data;
  const base = pic?.items || [];
  const items: Item[] = base.length ? base.map((it) => (it.k === 'ai' ? aiItem(raw, S, it) : it)) : [aiItem(raw, S)];
  const it = items.find((x) => x.k === open);
  if (it) return <Detail it={it} raw={raw} reload={load} back={() => setOpen('')} />;

  const worst: Level = items.some((x) => x.level === 'r') ? 'r' : items.some((x) => x.level === 'y') ? 'y' : 'ok';
  const look = items.filter((x) => x.level === 'r' || x.level === 'y').map((x) => x.name.replace(/ \(.*\)$/, ''));
  const paid = items.filter((x) => x.kind === 'paid');
  const lim = items.filter((x) => x.kind === 'limit');
  return (
    <>
      <section className="adm-box hk-box">
        <div className={`hk-ok ${worst === 'r' ? 'bad' : worst === 'y' ? 'warn' : ''}`}><Dot l={worst} />{worst === 'ok' ? 'Ильгиз, всё оплачено.' : `Ильгиз, стоит посмотреть: ${look.join(', ')}.`}</div>
        {pic && <p className="tiny">В этом месяце примерно <b>{money(pic.spent)}</b>, к концу месяца будет около <b>{money(pic.forecast)}</b>.</p>}
        <div className="hk-btns">
          <button type="button" className="link-btn" onClick={refresh} disabled={busy}>{busy ? 'Собираю…' : '↻ Обновить'}</button>
          <span className="tiny">{raw.pic ? `цифры на ${ddmm(raw.pic.at)} ${new Date(raw.pic.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'первая проверка завтра в 06:30'}</span>
        </div>
        {err && <p className="tiny hk-warn">{err}</p>}
      </section>
      <section className="adm-box">
        <h3>Платные</h3>
        {paid.map((x) => <Row key={x.k} it={x} onOpen={() => setOpen(x.k)} />)}
      </section>
      {lim.length > 0 && (
        <section className="adm-box">
          <h3>Бесплатные, но с лимитом</h3>
          {lim.map((x) => <Row key={x.k} it={x} onOpen={() => setOpen(x.k)} />)}
          <p className="tiny">{FREE}</p>
        </section>
      )}
      <PaySet raw={raw} reload={load} />
    </>
  );
}
