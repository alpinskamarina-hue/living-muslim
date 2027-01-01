// AdminKhadija: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminKhadija.tsx.
import { hqLoad, hqPeek } from '../hqCache';
import { TeamUse } from './TeamUse';
import { AsstReport } from './AsstReport';
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { hmAms, khCfg, khDigestNow, khLoad, khSave, type KhCfg, type KhRuleKey, type KhState } from '../khadija';

// «Штаб» → Хадиджа (07.12.2026, макет /mnt/project-files/khadija/mockup.png). KhHead opens «Решить» with her words;
// AdminKhadija is her room: the digests, the times and «Срочное сразу».

const TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00', '10:00'];
const TIMES_PM = ['18:00', '19:00', '20:00', '20:30', '21:00', '22:00'];

const RULES: { k: KhRuleKey; who: string; sec: string; t: string; s?: string }[] = [
  { k: 'break', who: 'hakim', sec: 'Поломка', t: 'Сайт, вход, база, почта или оплата не работают', s: 'после 2 проверок подряд; ночью будит только сайт и вход' },
  { k: 'crowd', who: 'fb', sec: 'Поломка', t: 'Одна жалоба от 3+ людей за 3 часа', s: 'Обращения + Хаким' },
  { k: 'money_bad', who: 'khazin', sec: 'Деньги', t: 'Недоплата: решить, дать Pro или вернуть', s: 'то, что нужно решить сегодня' },
  { k: 'money_big', who: 'khazin', sec: 'Деньги', t: 'Пришла оплата от €100', s: 'меньше в вечернюю сводку' },
  { k: 'spend', who: 'khazin', sec: 'Деньги', t: 'Расход на сервис: красный уровень', s: 'Claude, Vercel, Карты, база почти кончились' },
  { k: 'security', who: 'hakim', sec: 'Безопасность', t: 'Защита от роботов, домен, сертификат, записи почты', s: 'ночью тоже' },
  { k: 'mail_vip', who: 'amin', sec: 'Важные письма', t: 'Банк, налоговая, юрист, суд, инвестор', s: 'остальные письма в сводку; ночью молчит' },
  { k: 'safety', who: 'muhtasib', sec: 'Безопасность людей', t: 'Угроза, ребёнок, сбор денег мошенником', s: 'угроза и ребёнок будят и ночью' },
  { k: 'apply', who: 'muhtasib', sec: 'Гиды и учителя', t: 'Новая анкета гида или учительницы', s: 'сразу, с документом; ночью ждёт утра' },
  { k: 'investor', who: 'amin', sec: 'Инвесторы и основатели', t: 'Заявка инвестора с /investors', s: 'сразу; ночью ждёт утра' },
  { k: 'founder', who: 'khazin', sec: 'Инвесторы и основатели', t: 'Взнос в «Круг основателей»', s: 'сразу' },
  { k: 'tg_copy', who: 'khadija', sec: 'Инвесторы и основатели', t: 'Копия в Telegram', s: 'как раньше, если хочешь' },
  { k: 'answer', who: 'hakim', sec: 'Задачи', t: 'Помощник ответил на твою задачу', s: 'ответ виден у задачи; ночью молчит' },
  { k: 'asst', who: 'fb', sec: 'Юсуф и Марьям', t: 'Не отвечают людям или дали опасный ответ', s: '3 ответа подряд не дошли; придуман хадис, дана фетва или названа цена' },
  { k: 'repeat', who: 'khadija', sec: 'Напоминание', t: 'Не открыл срочное 30 минут: напомнить ещё раз', s: 'один раз' },
];

/** Her line about the assistants in the morning digest (api/_asst.js morningLines). */
const AR = 'Юсуф и Марьям:';
/** Хаким's line about the circle (api/_circle_watch.js circleLine). */
const CW = 'Круг:';
/** Хаким's line about the sections and services (api/_app_watch.js appLine). */
const AW = 'Приложение:';
const head = (l: string) => [AR, CW, AW].find((h) => l.startsWith(h));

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
  const [kh, setKh] = useState<KhState | null>(() => hqPeek<KhState>('kh'));
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<'dig' | 'asst' | 'set' | 'urg' | 'ask' | 'use'>(() => (new URLSearchParams(location.search).get('tab') === 'asst' ? 'asst' : 'dig'));
  const load = (force = true) => hqLoad('kh', khLoad, force).then((x) => { setKh(x); setErr(x ? '' : 'Только для владельца.'); }).catch(() => setErr('Не загрузилось. Может, ещё не запущен khadija.sql.'));
  useEffect(() => { void load(false); }, []);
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
        <button type="button" aria-pressed={view === 'asst'} onClick={() => setView('asst')}>Юсуф и Марьям</button>
        <button type="button" aria-pressed={view === 'set'} onClick={() => setView('set')}>Время</button>
        <button type="button" aria-pressed={view === 'urg'} onClick={() => setView('urg')}>Срочное сразу</button>
        <button type="button" aria-pressed={view === 'use'} onClick={() => setView('use')}>Польза</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
      </div>
      {view === 'asst' && <AsstReport />}
      {view === 'use' && <TeamUse />}
      {view === 'ask' && <AgentAsk agent="khadija" />}
      {view === 'dig' && (
        <>
          {!kh.digests.length && <p className="tiny">Первая сводка придёт в {cfg.am}. До неё всё, что приносит команда, копится здесь.</p>}
          {kh.digests.map((d) => (
            <div key={d.id} className="kh-dig">
              <b>{d.slot === 'am' ? 'Утро' : 'Вечер'} · {new Date(d.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, {hmAms(d.at)}</b>
              {d.text.split('\n').map((l, i) => { const h = head(l); return h ? (
                <div key={i}>
                  <p><b>{h}</b>{l.slice(h.length)}</p>
                  {h === CW || h === AW ? <a className="ghost-btn cw-open" href={`/hq?agent=hakim&tab=${h === CW ? 'circle' : 'app'}`}>Открыть отчёт</a> : <button type="button" className="ghost-btn" onClick={() => setView('asst')}>Открыть отчёт</button>}
                </div>
              ) : <p key={i}>{l}</p>; })}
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
          <div className="hq-sec"><span>Вопросы к тебе</span></div>
          <Toggle on={(cfg.one ?? 1) === 1} set={(v) => set({ one: v ? 1 : 0 })} label="Главный вопрос утром" sub="советую: в Штабе сверху 3 самых важных, остальное свёрнуто" />
          <Toggle on={cfg.one === 3} set={(v) => set({ one: v ? 3 : 1 })} label="Вопросы утром, в 13:00 и вечером" sub="если хочешь быстрее разгрести" />
          <Toggle on={cfg.one === 0} set={(v) => set({ one: v ? 0 : 1 })} label="Показывать всё сразу" sub="без «Ещё N, не срочно», сводка со всем, что ждёт" />
          <p className="tiny">Срочное (сайт упал, деньги, безопасность) приходит сразу, как и сейчас.</p>
          <div className="hq-sec"><span>Сводки</span></div>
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
