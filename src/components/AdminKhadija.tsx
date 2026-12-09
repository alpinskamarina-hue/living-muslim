import { TeamUse } from './TeamUse';
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { AGENT_RU, URGENT_KINDS, hmAms, khCall, khCfg, khDigestNow, khLoad, khSave, type KhCfg, type KhRuleKey, type KhState } from '../khadija';
import { ownerPushCheck, ownerPushOn } from '../push';

// «Штаб» → Хадиджа (07.12.2026, макет /mnt/project-files/khadija/mockup.png). KhHead opens «Решить» with her words;
// AdminKhadija is her room: the digests, the times and «Срочное сразу».

const TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00', '10:00'];
const TIMES_PM = ['18:00', '19:00', '20:00', '20:30', '21:00', '22:00'];

/**
 * «Пуши команды на этот телефон» (08.12.2026, разбор команды). Since 07.12 no push reached Ильгиз: his phone's
 * subscription was gone and nothing said so. Each visit links this phone again quietly; with no subscription a band
 * with «Включить» shows. On a laptop (no pushes wanted there) «Не здесь» hides it for this browser.
 */
function OwnerPush() {
  const [st, setSt] = useState<'on' | 'off' | 'denied' | 'no' | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [hide, setHide] = useState(() => { try { return localStorage.getItem('lm-kh-push-hide') === '1'; } catch { return false; } });
  useEffect(() => { ownerPushCheck(khCall).then(setSt).catch(() => setSt(null)); }, []);
  if ((st !== 'off' && st !== 'denied') || hide) return null;
  const on = async () => {
    setBusy(true); setMsg('');
    const e = await ownerPushOn(khCall).catch(() => 'Не получилось, попробуй ещё раз.');
    setBusy(false);
    if (e) setMsg(e); else setSt('on');
  };
  return (
    <div className="kh-urg kh-push">
      <b>Пуши команды не приходят на этот телефон</b>
      Срочное и сводки Хадиджи сейчас видны, только когда ты открываешь Штаб.
      {st === 'denied' && ' Уведомления для living-muslim.app запрещены в настройках браузера: разреши их там (значок замка у адреса → Уведомления), потом открой Штаб снова.'}
      <span className="kh-push-btns">
        {st === 'off' && <button type="button" className="pri-btn" disabled={busy} onClick={on}>{busy ? 'Включаю…' : 'Включить пуши здесь'}</button>}
        <button type="button" className="ghost-btn" onClick={() => { try { localStorage.setItem('lm-kh-push-hide', '1'); } catch { /* */ } setHide(true); }}>Не здесь</button>
      </span>
      {msg && <small>{msg}</small>}
    </div>
  );
}

/** The top of «Решить»: Хадиджа's greeting, what came at once and was not opened, what the team brought since her digest. */
export function KhHead({ kh, wait, onOpen, stuck = 0, onBoard }: { kh: KhState | null; wait: number; onOpen: () => void; stuck?: number; onBoard?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!kh) return null;
  const cfg = khCfg(kh.cfg);
  const last = kh.digests[0];
  const fresh = kh.items.filter((x) => !x.digest);
  const urgent = fresh.filter((x) => URGENT_KINDS.has(x.kind) && x.sent);
  const quiet = fresh.filter((x) => !URGENT_KINDS.has(x.kind));
  const h = new Date().toLocaleString('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' });
  const hello = +h < 12 ? 'доброе утро' : +h < 18 ? 'добрый день' : 'добрый вечер';
  const mins = Math.max(1, Math.round(wait * 0.7));
  return (
    <div className="kh-head">
      <button type="button" className="kh-hello" onClick={onOpen}>
        <TeamFace id="khadija" size={40} />
        <span>
          Ильгиз, {hello}. {urgent.length ? <b>Срочного: {urgent.length}.</b> : <b>Срочного нет.</b>}{' '}
          {wait ? `Ждут тебя ${wait}, на всё около ${mins} мин. Самое важное первым.` : 'Ничего не ждёт тебя.'}
          <small>{cfg.on ? `Сводки в ${cfg.am} и ${cfg.pm}${last ? ` · последняя в ${hmAms(last.at)}` : ''}` : 'Хадиджа на паузе: помощники пишут тебе сами'}</small>
        </span>
      </button>
      <OwnerPush />
      {stuck > 0 && onBoard && <button type="button" className="kh-fold kh-stuck" onClick={onBoard}><b>Зависли задачи команды: {stuck}</b> дольше 3 дней без движения · Открыть доску ›</button>}
      {urgent.map((x) => (
        <div key={x.id} className="kh-urg"><b>Срочно · {AGENT_RU[x.agent] || x.agent} · {hmAms(x.at)}</b>{x.body}</div>
      ))}
      {quiet.length > 0 && (
        <button type="button" className="kh-fold" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <b>Новое от команды после сводки · {quiet.length}</b> {open ? '▴' : '›'}
          {open && <span className="kh-list">{quiet.map((x) => <span key={x.id}><i>{AGENT_RU[x.agent] || x.agent}, {hmAms(x.at)}:</i> {x.body}</span>)}</span>}
        </button>
      )}
    </div>
  );
}

const RULES: { k: KhRuleKey; who: string; sec: string; t: string; s?: string }[] = [
  { k: 'break', who: 'hakim', sec: 'Поломка', t: 'Сайт, вход, база, почта или оплата не работают', s: 'после 2 проверок подряд; ночью будит только сайт и вход' },
  { k: 'crowd', who: 'fb', sec: 'Поломка', t: 'Одна жалоба от 3+ людей за 3 часа', s: 'Обращения + Хаким' },
  { k: 'money_bad', who: 'khazin', sec: 'Деньги', t: 'Недоплата: решить, дать Pro или вернуть', s: 'то, что нужно решить сегодня' },
  { k: 'money_big', who: 'khazin', sec: 'Деньги', t: 'Пришла оплата от €100', s: 'меньше в вечернюю сводку' },
  { k: 'spend', who: 'khazin', sec: 'Деньги', t: 'Расход на сервис: красный уровень', s: 'Claude, Vercel, Карты, база почти кончились' },
  { k: 'security', who: 'hakim', sec: 'Безопасность', t: 'Защита от роботов, домен, сертификат, записи почты', s: 'ночью тоже' },
  { k: 'mail_vip', who: 'amin', sec: 'Важные письма', t: 'Банк, налоговая, юрист, суд, инвестор', s: 'остальные письма в сводку; ночью молчит' },
  { k: 'safety', who: 'muhtasib', sec: 'Безопасность людей', t: 'Угроза, ребёнок, сбор денег мошенником', s: 'угроза и ребёнок будят и ночью' },
  { k: 'investor', who: 'amin', sec: 'Инвесторы и основатели', t: 'Заявка инвестора с /investors', s: 'сразу; ночью ждёт утра' },
  { k: 'founder', who: 'khazin', sec: 'Инвесторы и основатели', t: 'Взнос в «Круг основателей»', s: 'сразу' },
  { k: 'tg_copy', who: 'khadija', sec: 'Инвесторы и основатели', t: 'Копия в Telegram', s: 'как раньше, если хочешь' },
  { k: 'answer', who: 'hakim', sec: 'Задачи', t: 'Помощник ответил на твою задачу', s: 'ответ виден у задачи; ночью молчит' },
  { k: 'repeat', who: 'khadija', sec: 'Напоминание', t: 'Не открыл срочное 30 минут: напомнить ещё раз', s: 'один раз' },
];

function Toggle({ on, set, label, sub, face }: { on: boolean; set: (v: boolean) => void; label: string; sub?: string; face?: string }) {
  return (
    <label className="kh-sw">
      {face && <TeamFace id={face} size={24} />}
      <span>{label}{sub && <small>{sub}</small>}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}

/** Хадиджа's room in «Команда»: the digests she sent, the times, «Срочное сразу». */
export function AdminKhadija({ onChange }: { onChange?: () => void }) {
  const [kh, setKh] = useState<KhState | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'dig' | 'set' | 'urg' | 'ask' | 'use'>('dig');
  const load = () => khLoad().then((x) => { setKh(x); setErr(x ? '' : 'Только для владельца.'); }).catch(() => setErr('Не загрузилось. Может, ещё не запущен khadija.sql.'));
  useEffect(() => { void load(); }, []);
  if (err) return <p className="tiny hk-warn">{err}</p>;
  if (!kh) return <p className="tiny">Загружаю…</p>;
  const cfg = khCfg(kh.cfg);
  const save = async (c: KhCfg) => {
    setKh({ ...kh, cfg: c }); setMsg('');
    try { await khSave(c); onChange?.(); } catch { setMsg('Не сохранилось, проверь интернет.'); void load(); }
  };
  const set = (p: Partial<KhCfg>) => save({ ...cfg, ...p });
  const now = async () => {
    setBusy(true); setMsg('');
    const r: { ok: boolean; r?: string; error?: string } = await khDigestNow().catch((e) => ({ ok: false, error: String(e) }));
    if (!r.ok) setMsg(String(r.error).includes('PUSH_SECRET') ? 'На тестовой ссылке нет секретов: сводка собирается только на основном сайте.' : `Ошибка: ${r.error}`);
    else setMsg(r.r === 'have' ? 'Сводка этой половины дня уже была. Следующая придёт в своё время.' : 'Готово: сводка собрана и отправлена.');
    setBusy(false); void load();
  };
  let sec = '';
  return (
    <div className="kh-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'dig'} onClick={() => setView('dig')}>Сводки</button>
        <button type="button" aria-pressed={view === 'set'} onClick={() => setView('set')}>Время</button>
        <button type="button" aria-pressed={view === 'urg'} onClick={() => setView('urg')}>Срочное сразу</button>
        <button type="button" aria-pressed={view === 'use'} onClick={() => setView('use')}>Польза</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
      </div>
      {view === 'use' && <TeamUse />}
      {view === 'ask' && <AgentAsk agent="khadija" />}
      {view === 'dig' && (
        <>
          {!kh.digests.length && <p className="tiny">Первая сводка придёт в {cfg.am}. До неё всё, что приносит команда, копится здесь.</p>}
          {kh.digests.map((d) => (
            <div key={d.id} className="kh-dig">
              <b>{d.slot === 'am' ? 'Утро' : 'Вечер'} · {new Date(d.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, {hmAms(d.at)}</b>
              {d.text.split('\n').map((l, i) => <p key={i}>{l}</p>)}
              <small>{d.pushed ? 'пуш отправлен' : 'без пуша: ждать было нечего'}</small>
            </div>
          ))}
          <button type="button" className="sec-btn" disabled={busy} onClick={now}>{busy ? 'Собираю…' : 'Собрать сводку сейчас'}</button>
          {msg && <p className="tiny">{msg}</p>}
        </>
      )}
      {view === 'set' && (
        <>
          <div className="kh-times">
            <label>Утро<select value={cfg.am} onChange={(e) => set({ am: e.target.value })}>{TIMES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Вечер<select value={cfg.pm} onChange={(e) => set({ pm: e.target.value })}>{TIMES_PM.map((t) => <option key={t}>{t}</option>)}</select></label>
          </div>
          <p className="tiny">Время по Амстердаму.</p>
          <Toggle on={cfg.empty} set={(v) => set({ empty: v })} label="Если ждать нечего, не присылать пуш" sub="сводка всё равно будет здесь" />
          <Toggle on={cfg.tg} set={(v) => set({ tg: v })} label="Копия сводок в Telegram" sub="в тот же чат, куда приходят заявки" />
          <Toggle on={cfg.fri} set={(v) => set({ fri: v })} label="Пятница: одна сводка вместо двух" sub="только вечером" />
          <Toggle on={cfg.on} set={(v) => set({ on: v })} label="Хадиджа собирает пуши команды" sub={cfg.on ? 'выключишь: каждый помощник снова пишет тебе сам' : 'сейчас каждый помощник пишет тебе сам'} />
          {msg && <p className="tiny hk-warn">{msg}</p>}
        </>
      )}
      {view === 'urg' && (
        <>
          <p className="tiny">Это приходит сразу, не дожидаясь сводки. Остальное в сводку.</p>
          {RULES.map((r) => {
            const head = r.sec !== sec ? <div className="hq-sec" key={`h${r.k}`}><span>{r.sec}</span></div> : null;
            sec = r.sec;
            return (
              <div key={r.k}>
                {head}
                <Toggle face={r.who} on={cfg.rules[r.k]} set={(v) => set({ rules: { ...cfg.rules, [r.k]: v } })} label={r.t} sub={r.s} />
              </div>
            );
          })}
          {msg && <p className="tiny hk-warn">{msg}</p>}
        </>
      )}
    </div>
  );
}
