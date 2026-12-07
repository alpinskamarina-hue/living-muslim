import { useEffect, useState } from 'react';
import { type FbAdmin, type FbItem, fbAdmin, fbSet, fbShot, secName } from '../feedback';
import { HakimFace } from './AdminHakim';
import { AdminCamps, AdminStuck, AnswerBox } from './AdminNudges';
import { nudgeAdmin } from '../steps';
import { AgentAsk } from './AgentAsk';

// «Для владельца» → «Обращения» (05.12.2026): what people passed to the team through Юсуф / Марьям.
// Hakim's notes come from the database (supabase/feedback.sql → lm_fb_admin): how many other people wrote about a
// problem in the same section within a day, and errors on that phone around that time. «Починили ✓» / «Сделано ✓»
// and «Ответить» go back to the person: their assistant tells them in the chat.

const KIND: Record<FbItem['kind'], [string, string]> = { bug: ['баг', 'bug'], question: ['вопрос', 'q'], idea: ['идея', 'idea'], praise: ['спасибо', 'ok'] };
const STATUS: Record<FbItem['status'], string> = { new: 'новое', plan: 'в плане', later: 'позже', done: 'сделано', closed: 'закрыто' };
const MOOD: [string, string][] = [['good', '😊 Всё нравится'], ['small', '🙂 Есть мелочи'], ['bug', '😕 Не работает'], ['idea', '💡 Есть идея']];
type Filter = 'all' | 'bug' | 'question' | 'idea' | 'done';

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Hakim's line under a message: is it one person or many, and what the error log says. */
function hakimNote(x: FbItem): string {
  const parts: string[] = [];
  if (x.kind === 'bug') {
    if (x.same > 0) parts.push(`та же проблема в разделе ещё у ${x.same} чел. за сутки`);
    if (x.err_near?.n) parts.push(`на этом телефоне ${x.err_near.n} ошиб. рядом по времени: ${x.err_near.msg ?? ''}`);
    else if (x.errs) parts.push(`последняя ошибка на экране: ${x.errs.split('\n').pop()}`);
    else parts.push('в логах ошибок рядом нет: похоже, что-то в логике или непонятно людям');
  }
  if (x.kind === 'idea' && x.same > 0) parts.push(`похожее просили ещё ${x.same}`);
  return parts.join('. ');
}

function report(x: FbItem): string {
  return [
    'Отчёт Хакима для Claude:',
    `Что: ${x.title}`,
    `Раздел: ${secName(x.sec) || x.sec || 'не указан'}`,
    `Когда: ${when(x.at)} (обращение №${x.id})`,
    `Слова человека: ${x.body || '—'}`,
    `Телефон: ${x.device || '—'}`,
    x.errs ? `Ошибки на экране:\n${x.errs}` : '',
    x.err_near?.n ? `Ошибки в lm_errors рядом: ${x.err_near.n}, последняя: ${x.err_near.msg}` : '',
    x.same ? `Похожие жалобы за сутки: ещё ${x.same} чел.` : '',
    x.shot ? 'Есть скриншот (в «Обращениях»).' : '',
  ].filter(Boolean).join('\n');
}

/** The room of «Обращения»: «Застряли» (07.12.2026), all messages, «Кампании» of the assistants. */
export function AdminFeedback() {
  const [v, setV] = useState<'stuck' | 'all' | 'camps' | 'ask'>(() => { try { return (sessionStorage.getItem('lm.fbView') as 'stuck' | 'all' | 'camps' | 'ask') || 'stuck'; } catch { return 'stuck'; } });
  const pick = (x: typeof v) => { setV(x); try { sessionStorage.setItem('lm.fbView', x); } catch { /* */ } };
  return (
    <>
      <div className="seg adm-fb-f adm-nd-tabs">
        {([['stuck', 'Застряли'], ['all', 'Все обращения'], ['ask', 'Спросить'], ['camps', 'Кампании']] as [typeof v, string][]).map(([k, t]) => (
          <button key={k} type="button" aria-pressed={v === k} onClick={() => pick(k)}>{t}</button>
        ))}
      </div>
      {v === 'ask' ? <AgentAsk agent="fb" /> : v === 'stuck' ? <AdminStuck onAll={() => pick('all')} /> : v === 'camps' ? <AdminCamps /> : <AdminFbAll />}
    </>
  );
}

function AdminFbAll() {
  const [d, setD] = useState<FbAdmin | null | 'err'>(null);
  const [f, setF] = useState<Filter>('all');
  const [days, setDays] = useState(30);
  const [ans, setAns] = useState<Record<string, string>>({});
  const load = () => { void nudgeAdmin().then((x) => setAns(x?.answers ?? {})).catch(() => {}); return fbAdmin(days).then((x) => setD(x ?? 'err')).catch(() => setD('err')); };
  useEffect(() => { void load(); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps
  if (d === null) return <p className="page-sub">Загружаю…</p>;
  if (d === 'err') return <p className="page-sub">Не загрузилось. Проверь, что feedback.sql запущен и ты вошёл почтой владельца.</p>;
  const list = d.items.filter((x) => (f === 'all' ? x.status !== 'closed' : f === 'done' ? x.status === 'done' || x.status === 'closed' : x.kind === f && x.status !== 'done' && x.status !== 'closed'));
  const moods = MOOD.map(([k, t]) => [t, d.moods[k] || 0] as const);
  const asked = moods.reduce((s, [, n]) => s + n, 0);
  return (
    <div className="adm-fb">
      <section className="adm-box">
        <h3>Обращения · {d.counts.new} новых</h3>
        <p className="tiny">Люди пишут своему помощнику, а он передаёт сюда. Идеи не будят пушем: Хаким собирает их в утреннюю сводку. Пуш придёт, только если одна и та же проблема у 3 и больше человек за 3 часа.</p>
        <div className="adm-fb-moods">
          <small>Ответы на «Всё ли получается?» за {days} дн. ({asked}):</small>
          {moods.map(([t, n]) => <span key={t}>{t} <b>{n}</b></span>)}
        </div>
        <div className="seg adm-fb-f">
          {([['all', 'Все'], ['bug', `🐞 Баги ${d.counts.bug}`], ['question', `❓ Вопросы ${d.counts.question}`], ['idea', `💡 Идеи ${d.counts.idea}`], ['done', 'Готово']] as [Filter, string][]).map(([k, t]) => (
            <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>
          ))}
        </div>
        <label className="tiny adm-fb-days">За <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90, 180].map((n) => <option key={n} value={n}>{n} дней</option>)}</select></label>
      </section>
      {!list.length && <p className="page-sub">{f === 'all' ? 'Пока никто ничего не передал. Как только кто-то напишет помощнику, это появится здесь.' : 'Здесь пусто.'}</p>}
      {list.map((x) => <FbCard key={x.id} x={x} onChange={load} answered={ans[String(x.id)]} />)}
    </div>
  );
}

const ANS: Record<string, string> = { new: 'ждёт, когда человек зайдёт', shown: 'помощник сказал', done: 'человек прочитал ✓', later: 'ждёт', expired: 'не дошло за 30 дней' };

export function FbCard({ x, onChange, answered }: { x: FbItem; onChange: () => void; answered?: string }) {
  const [via, setVia] = useState(false);
  const [shot, setShot] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [k, cls] = KIND[x.kind];
  const note = hakimNote(x);
  const set = async (st: FbItem['status'] | null, r?: string) => {
    setBusy(true);
    try { await fbSet(x.id, st, r); onChange(); } catch { alert('Не сохранилось, попробуй ещё раз.'); }
    setBusy(false); setReply(null);
  };
  const done = x.status === 'done' || x.status === 'closed';
  return (
    <div className={`adm-fb-it${done ? ' done' : ''}`}>
      <div className="adm-fb-row">
        <span className={`adm-fb-tag ${cls}`}>{k}</span>
        <b>{x.anon || !x.nick ? 'без ника' : `@${x.nick}`}</b>
        <small>· {secName(x.sec) || x.sec || 'раздел?'} · {when(x.at)}{x.lang === 'en' ? ' · EN' : ''}</small>
      </div>
      <p className="adm-fb-title">{x.title}</p>
      {x.body && x.body !== x.title && <p className="adm-fb-body">{x.body}</p>}
      <small className="tiny">{[x.device, x.shot ? '🖼 скриншот' : '', x.notify ? 'ждёт ответа' : '', x.trig && x.trig !== 'self' ? 'после вопроса помощника' : ''].filter(Boolean).join(' · ')}</small>
      {note && <div className="adm-fb-hk"><HakimFace size={20} /><span><b>Хаким:</b> {note}</span></div>}
      {x.shot && (shot ? <img className="adm-fb-shot" src={shot} alt="Скриншот" /> : <button type="button" className="link-btn" onClick={() => fbShot(x.id).then((s) => setShot(s || '')).catch(() => setShot(''))}>Показать скриншот</button>)}
      {x.reply && <p className="tiny adm-fb-reply">Твой ответ: {x.reply}</p>}
      {done && <p className="tiny">{STATUS[x.status]}{x.done_at ? ` ${when(x.done_at)}` : ''}{(x.status === 'done' && x.notify) || x.reply ? (x.delivered ? ' · человеку сообщено ✓' : ' · помощник скажет человеку при следующем открытии') : ''}</p>}
      {!done && x.status !== 'new' && <p className="tiny">Статус: {STATUS[x.status]}</p>}
      {answered && <p className="tiny adm-fb-reply">Ответ через помощника: {ANS[answered] ?? answered}</p>}
      {via ? <AnswerBox ids={[x.id]} onCancel={() => setVia(false)} onDone={() => { setVia(false); onChange(); }} /> : reply !== null ? (
        <div className="adm-fb-rep">
          <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Что передать человеку? Помощник скажет это в чате от команды." />
          <div className="adm-fb-acts">
            <button type="button" className="p" disabled={busy || !reply.trim()} onClick={() => set(null, reply)}>Отправить</button>
            <button type="button" onClick={() => setReply(null)}>Отмена</button>
          </div>
        </div>
      ) : (
        <div className="adm-fb-acts">
          {x.kind === 'bug' && !done && <button type="button" className="p" onClick={() => { void navigator.clipboard?.writeText(report(x)).then(() => setCopied(true)); }}>{copied ? 'Скопировано ✓' : 'Отчёт для Claude'}</button>}
          {x.kind === 'idea' && !done && x.status !== 'plan' && <button type="button" disabled={busy} onClick={() => set('plan')}>В план</button>}
          {x.kind === 'idea' && !done && x.status !== 'later' && <button type="button" disabled={busy} onClick={() => set('later')}>Позже</button>}
          {x.kind !== 'praise' && !done && !answered && <button type="button" disabled={busy} onClick={() => setVia(true)}>Через помощника</button>}
          {x.kind !== 'praise' && <button type="button" disabled={busy} onClick={() => setReply(x.reply || '')}>Ответить</button>}
          {!done && (x.kind === 'bug' || x.kind === 'idea') && <button type="button" disabled={busy} onClick={() => set('done')}>{x.kind === 'bug' ? 'Починили ✓' : 'Сделано ✓'}</button>}
          {!done && <button type="button" disabled={busy} onClick={() => set('closed')}>Закрыть</button>}
          {done && <button type="button" disabled={busy} onClick={() => set('new')}>Вернуть</button>}
        </div>
      )}
    </div>
  );
}
