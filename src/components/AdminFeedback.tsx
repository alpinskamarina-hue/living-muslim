import { useState } from 'react';
import { type FbItem, type FbMark, fbReactName, fbSet, fbShot, secName } from '../feedback';
import { fbTaskOf } from '../fbTaskRules.js';
import { rsIdeaTask, type RsTask } from '../rashid';
import { tkLive, tkLiveUrl, tkPrevUrl, tkReady, tkWhen, tkWhere } from '../teamTasks';
import { HakimFace } from './AdminHakim';
import { Ic } from './LIcon';
import { AnswerBox } from './AdminNudges';

// «Для владельца» → «Обращения» (05.12.2026): what people passed to the team through Юсуф / Марьям.
// Hakim's notes come from the database (supabase/feedback.sql → lm_fb_admin): how many other people wrote about a
// problem in the same section within a day, and errors on that phone around that time. «Починили ✓» / «Сделано ✓»
// and «Ответить» go back to the person: their assistant tells them in the chat. «Взять в работу» and «Сделать» too:
// «заявка принята, уже чиним» (27.12.2026, supabase/feedback-work.sql).

const KIND: Record<FbItem['kind'], [string, string]> = { bug: ['баг', 'bug'], question: ['вопрос', 'q'], idea: ['идея', 'idea'], praise: ['спасибо', 'ok'] };
const STATUS: Record<FbItem['status'], string> = { new: 'новое', plan: 'в работе', later: 'позже', done: 'сделано', closed: 'закрыто' };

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
    `Когда исправишь, поставь в описание PR строку <!-- lm-fb ${x.id} -->: после выкладки обращение закроется само, и помощник скажет человеку.`,
  ].filter(Boolean).join('\n');
}

const ANS: Record<string, string> = { new: 'ждёт, когда человек зайдёт', shown: 'помощник сказал', done: 'человек прочитал ✓', later: 'ждёт', expired: 'не дошло за 30 дней' };

/** Where the approved idea is now: the same line as on the task board, with the test link when it is ready. */
function FbTask({ x }: { x: RsTask }) {
  const url = tkLive(x) ? tkLiveUrl(x) : tkReady(x) ? tkPrevUrl(x) : '';
  return (
    <div className="adm-fb-hk"><HakimFace size={20} /><span><b>В работе у Claude.</b> {tkWhere(x).t}
      {url && <> <a href={url} target="_blank" rel="noreferrer">{tkLive(x) ? 'Открыть на сайте' : 'Открыть тестовую ссылку'}</a></>}
      {tkReady(x) && <> Кнопка «Выложить»: Штаб → «Решить».</>}
    </span></div>
  );
}

export function FbCard({ x, onChange, answered, tasks, mark }: { x: FbItem; onChange: () => void; answered?: string; tasks?: RsTask[]; mark?: FbMark }) {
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
  // «Сделать» (24.12.2026): the idea becomes a task for Claude first, then «в работе»; a repeat after a failure is safe.
  const [made, setMade] = useState<RsTask | null>(null);
  const task = x.kind === 'idea' ? fbTaskOf(tasks, x.id) ?? made : null;
  const make = async () => {
    setBusy(true);
    try { setMade(await rsIdeaTask(x)); await fbSet(x.id, 'plan'); onChange(); } catch { alert('Не сохранилось, попробуй ещё раз.'); }
    setBusy(false);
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
      {done && <p className="tiny">{STATUS[x.status]}{x.done_at ? ` ${when(x.done_at)}` : ''}{(x.status === 'done' && x.notify) || x.reply ? (x.delivered ? (mark?.told ? '' : ' · помощник написал человеку ✓') : ' · помощник скажет человеку при следующем открытии') : ''}</p>}
      {!done && x.status !== 'new' && !task && <p className="tiny">Статус: {STATUS[x.status]}{x.kind === 'idea' && x.status === 'plan' && tasks ? '. Задачи для Claude ещё нет: нажми «Сделать»' : ''}</p>}
      {!done && task && <FbTask x={task} />}
      {x.status === 'plan' && x.notify && mark?.work && <p className="tiny">✓ Помощник сказал человеку «взяли в работу» {tkWhen(mark.work)}</p>}
      {x.delivered && mark?.told && (
        <div className="adm-fb-mark">
          {mark.seen ? <><b>✓✓ Прочитано</b> {tkWhen(mark.seen)}</> : <>✓ Помощник написал {tkWhen(mark.told)}, чат ещё не открыт</>}
          {mark.react && <span>{mark.react !== 'miss' && <Ic e={mark.react === 'jazak' ? 'amin' : 'love'} />}<b>{fbReactName(mark.react, x.kind)}</b>{mark.text && `: «${mark.text}»`}</span>}
        </div>
      )}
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
          {(x.kind === 'bug' || x.kind === 'question') && !done && x.status !== 'plan' && <button type="button" disabled={busy} onClick={() => set('plan')}>Взять в работу</button>}
          {x.kind === 'idea' && !done && !task && (x.status !== 'plan' || tasks) && <button type="button" className="p" disabled={busy} onClick={() => void make()}>{busy ? 'Передаю…' : 'Сделать'}</button>}
          {x.kind === 'idea' && !done && !task && x.status !== 'later' && <button type="button" disabled={busy} onClick={() => set('later')}>Позже</button>}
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
