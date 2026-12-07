import { useEffect, useState } from 'react';
import { secName } from '../feedback';
import { ANSWER_GO, type Camp, type NudgeAdmin, type Step, STEP_NAME, nudgeAdmin, nudgeAnswer, nudgeAudience, nudgeCampGo, nudgeCampStop } from '../steps';

// «Обращения» → «Застряли» и «Кампании» (07.12.2026, макет /mnt/project-files/assistant-nudges утверждён).
// «Обращения» never writes to people: an answer goes to each person's own Юсуф / Марьям (supabase/nudges.sql, lm_nudges),
// who tells it in the chat. When 3+ people get stuck in one section within a week, Хаким's round puts «улучшить экран»
// into Хадиджа's digest (api/_hakim.js, lm_nudge_stuck_due).

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });

/** One answer for one or many messages: the brief and an optional screen to open. */
export function AnswerBox({ ids, onDone, onCancel }: { ids: number[]; onDone: (n: number) => void; onCancel: () => void }) {
  const [brief, setBrief] = useState('');
  const [go, setGo] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { onDone(await nudgeAnswer(ids, brief.trim(), go)); } catch { alert('Не сохранилось. Проверь, что nudges.sql запущен.'); }
    setBusy(false);
  };
  return (
    <div className="adm-fb-rep">
      <textarea rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Что объяснить? Например: ник в Профиле, сразу под фото, строка «@ник». Помощник скажет это своим голосом." />
      <label className="tiny">Кнопка под ответом: <select value={go} onChange={(e) => setGo(e.target.value)}>{ANSWER_GO.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <p className="tiny">Юсуф или Марьям каждого человека скажет: «{ids.length > 1 ? 'Имя' : 'Айша'}, помнишь, ты спрашивал(а): «…»? Я узнал(а) у команды: {brief.trim() || '…'}»</p>
      <div className="adm-fb-acts">
        <button type="button" className="p" disabled={busy || !brief.trim()} onClick={send}>{ids.length > 1 ? `Передать ${ids.length} помощникам` : 'Передать помощнику'}</button>
        <button type="button" onClick={onCancel}>Отмена</button>
      </div>
    </div>
  );
}

export function AdminStuck({ onAll }: { onAll: () => void }) {
  const [d, setD] = useState<NudgeAdmin | null | 'err'>(null);
  const [open, setOpen] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => nudgeAdmin().then((x) => setD(x ?? 'err')).catch(() => setD('err'));
  useEffect(() => { void load(); }, []);
  if (d === null) return <p className="page-sub">Загружаю…</p>;
  if (d === 'err') return <p className="page-sub">Не загрузилось. Нужно один раз запустить nudges.sql в Supabase.</p>;
  return (
    <div className="adm-fb">
      <section className="adm-box">
        <h3>Где застряли · 7 дней</h3>
        <p className="tiny">Вопросы и жалобы из одного раздела от 2 и больше человек. «Ответить всем» = задание Юсуфу или Марьям каждого: они скажут твой ответ своим голосом. Если застряли 3 и больше, Хадиджа кладёт тебе в сводку задачу «улучшить экран».</p>
        {msg && <p className="tiny ai-note">{msg}</p>}
      </section>
      {!d.stuck.length && <p className="page-sub">Сейчас никто не застрял в одном месте. <button type="button" className="link-btn" onClick={onAll}>Все обращения</button></p>}
      {d.stuck.map((g) => (
        <div key={g.sec} className="adm-fb-it">
          <div className="adm-fb-row"><span className="adm-fb-tag q">застряли</span><b>{secName(g.sec) || g.sec}</b><small>· {g.n} чел.</small></div>
          <ul className="adm-nd-list">{g.items.slice(0, 6).map((x) => <li key={x.id}>«{x.title}» <small>{x.nick ? `@${x.nick}` : 'без ника'} · {when(x.at)}</small></li>)}</ul>
          {g.items.length > 6 && <small className="tiny">и ещё {g.items.length - 6}</small>}
          {g.told && <p className="tiny">✓ Хадиджа уже положила тебе задачу «улучшить экран» на этой неделе.</p>}
          {open === g.sec ? <AnswerBox ids={g.items.map((x) => x.id)} onCancel={() => setOpen('')} onDone={(n) => { setOpen(''); setMsg(`Передано помощникам: ${n}. Они скажут при следующем заходе человека.`); void load(); }} />
            : <div className="adm-fb-acts"><button type="button" className="p" onClick={() => setOpen(g.sec)}>Ответить всем {g.items.length}</button></div>}
        </div>
      ))}
    </div>
  );
}

const STEP_LIST: Step[] = ['nick', 'city', 'news', 'install'];
/** What Юсуф says for each campaign step (Марьям says the same to a sister). */
const SAMPLE: Record<Step, string> = {
  nick: 'Брат, у тебя пока нет ника. С ним друзья найдут тебя в круге и смогут позвать на общую цель. Придумаем за минуту?',
  city: 'Время намаза у тебя сейчас примерное: я не знаю твой город точно. Выберем город, чтобы время было точным?',
  news: 'Хочешь раз в неделю короткое письмо: что нового в приложении и одна полезная мысль? Без спама, отписаться можно в один тап.',
  install: 'Поставь Living Muslim на телефон как приложение: откроется в одно касание и не потеряется среди вкладок. Показать, как?',
  acct: '',
};
const ST: Record<Camp['status'], string> = { draft: 'черновик', live: 'идёт', stopped: 'остановлена', done: 'закончилась' };

export function AdminCamps() {
  const [d, setD] = useState<NudgeAdmin | null | 'err'>(null);
  const [step, setStep] = useState<Step>('nick');
  const [days, setDays] = useState(14);
  const [len, setLen] = useState(7);
  const [aud, setAud] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => nudgeAdmin().then((x) => setD(x ?? 'err')).catch(() => setD('err'));
  useEffect(() => { void load(); }, []);
  useEffect(() => { setAud(null); nudgeAudience(step, days).then(setAud).catch(() => setAud(null)); }, [step, days]);
  if (d === null) return <p className="page-sub">Загружаю…</p>;
  if (d === 'err') return <p className="page-sub">Не загрузилось. Нужно один раз запустить nudges.sql в Supabase.</p>;
  const live = d.camps.find((c) => c.status === 'live' && c.step === step);
  const go = async () => {
    if (!confirm(`Запустить кампанию «${STEP_NAME[step]}» на ${len} дн.? Юсуф и Марьям скажут это каждому подходящему человеку по одному разу.`)) return;
    setBusy(true);
    try { await nudgeCampGo(step, days, len, STEP_NAME[step]); await load(); } catch { alert('Не получилось. Попробуй ещё раз.'); }
    setBusy(false);
  };
  const stop = async (id: number) => { setBusy(true); try { await nudgeCampStop(id); await load(); } catch { /* */ } setBusy(false); };
  const rules = Object.entries(d.rules) as [Step, { shown: number; done: number; no: number }][];
  return (
    <div className="adm-fb">
      <section className="adm-box">
        <h3>Новая кампания</h3>
        <p className="tiny">Ты выбираешь шаг и кому. Ничего не уходит без «Утвердить». Человек слышит это один раз, в удобный момент, не во время намаза и не в чате; «Мне не нужно» уважается навсегда.</p>
        <label className="field"><span>Шаг</span><select value={step} onChange={(e) => setStep(e.target.value as Step)}>{STEP_LIST.map((k) => <option key={k} value={k}>{STEP_NAME[k]}</option>)}</select></label>
        <label className="field"><span>Кому</span><select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 14, 30, 90].map((n) => <option key={n} value={n}>заходили за {n} дн., шаг не сделан</option>)}</select></label>
        <label className="field"><span>Сколько идёт</span><select value={len} onChange={(e) => setLen(Number(e.target.value))}>{[3, 7, 14, 30].map((n) => <option key={n} value={n}>{n} дней</option>)}</select></label>
        <p className="tiny"><b>Пример, как скажет Юсуф:</b> {SAMPLE[step]}</p>
        <p className="tiny">Марьям скажет то же сестре, на её языке (RU/EN). Новичков первых 2 дней не трогаем.</p>
        <p className="tiny">Сейчас подходит: <b>{aud ?? '…'}</b> чел. Кто зайдёт в эти дни впервые без этого шага, тоже услышит.</p>
        {live ? <p className="tiny">Такая кампания уже идёт до {day(live.ends)}.</p>
          : <button type="button" className="ghost-btn" disabled={busy} onClick={go}>Утвердить · {aud ?? 0} чел.</button>}
      </section>
      {d.camps.map((c) => (
        <div key={c.id} className="adm-fb-it">
          <div className="adm-fb-row"><span className={`adm-fb-tag ${c.status === 'live' ? 'ok' : 'q'}`}>{ST[c.status]}</span><b>{STEP_NAME[c.step]}</b><small>· {day(c.starts)}–{day(c.ends)}</small></div>
          <div className="adm-nd-kpi">
            <span><b>{c.shown}</b> услышали</span><span><b>{c.done}</b> сделали{c.shown ? ` (${Math.round((c.done / c.shown) * 100)}%)` : ''}</span>
            <span><b>{c.later}</b> «не сейчас»</span><span><b>{c.no}</b> «не нужно»</span>
          </div>
          <small className="tiny">подходило при запуске: {c.target}, получили задание: {c.made}</small>
          {c.status === 'live' && <div className="adm-fb-acts"><button type="button" disabled={busy} onClick={() => stop(c.id)}>Остановить</button></div>}
        </div>
      ))}
      {rules.length > 0 && (
        <section className="adm-box">
          <h3>Сами, без кампаний · 30 дней</h3>
          <p className="tiny">Юсуф и Марьям сами напоминают о шагах: не раньше 3-го дня, не чаще раза в 3 дня.</p>
          {rules.map(([k, r]) => <p key={k} className="tiny">{STEP_NAME[k] ?? k}: напомнили {r.shown}, сделали {r.done}, «не нужно» {r.no}</p>)}
        </section>
      )}
    </div>
  );
}
