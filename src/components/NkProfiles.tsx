import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { nkDecide } from '../desk';
import { type NkData } from '../nikah';
import { show } from '../nikahOpen';
import { NK_F, nkAnswer, nkErr, nkFilter, nkList, nkName, nkNoSql, nkOpen, nkQuests, nkRemind, nkReturn, nkTag, type NkF, type NkFull, type NkList, type NkP, type NkQuest } from '../nkDesk';
import { stamp } from './Talk';

// «Анкеты» and «Вопросы» of Никах: the same parts for the owner (Штаб → Мухтасиб → Анкеты) and a person of the team
// (Штаб → Никах). What is hidden from whom is decided in supabase/nikah-desk2.sql; every opening goes to the journal.

/** ask: «Спросить Ильгиза» for the team; the owner has none. */
export interface NkAsk { ask?: (no: number) => ReactNode }

export function NkRowBtn({ p, onOpen, sub, tag }: { p: NkP; onOpen: () => void; sub?: string; tag?: ReactNode }) {
  const t = nkTag(p);
  return (
    <button type="button" className="dsk-prow" onClick={onOpen}>
      <i className={`dsk-pav ${p.g}`} aria-hidden="true">{p.g === 'f' ? 'С' : 'Б'}</i>
      <span><b>{nkName(p)}</b><small>{sub ?? p.line}</small></span>
      {tag ?? <i className={`dsk-tag ${t[1]}`}>{t[0]}</i>}
    </button>
  );
}

const ROWS: [string, (d: NkData, g: 'm' | 'f') => string][] = [
  ['Семья', (d, g) => [show('marital', d.marital, g), d.have && `дети: ${show('have', d.have, g)}`].filter(Boolean).join(', ')],
  ['Рост', (d) => (d.height ? `${d.height} см` : '')],
  ['Откуда родом', (d) => d.origin ?? ''],
  ['Языки', (d, g) => show('langs', d.langs, g)],
  ['Намаз', (d, g) => show('prayer', d.prayer, g)], ['Коран', (d, g) => show('quran', d.quran, g)], ['Мазхаб', (d, g) => show('madhab', d.madhab, g)], ['Одежда', (d, g) => show('dress', d.dress, g)],
  ['Образование', (d, g) => show('edu', d.edu, g)], ['Дело', (d, g) => show('work', d.work, g)], ['Характер', (d, g) => show('traits', d.traits, g)], ['Переезд', (d, g) => show('move', d.move, g)],
  ['Дети в будущем', (d, g) => show('kids', d.kids, g)], ['Работа жены', (d, g) => show('wWork', d.wWork, g)], ['Вторая жена', (d, g) => show('wPoly', d.wPoly, g)], ['Чужой ребёнок', (d, g) => show('wChild', d.wChild, g)],
  ['Ищет', (d, g) => [d.wAgeFrom || d.wAgeTo ? `${d.wAgeFrom || '…'}–${d.wAgeTo || '…'} лет` : '', show('wDist', d.wDist, g), show('wValues', d.wValues, g)].filter(Boolean).join(', ')],
];
const WALI: Record<string, [string, string]> = { self: ['g', 'Решает сама, без вали: так выбрала она'], none: ['y', 'Вали ещё не выбран'], ok: ['g', 'Вали подтвердил'], wait: ['y', 'Вали приглашён, ещё не подтвердил'] };
const HELP: Record<string, string> = { fix: 'о правке', wali: 'о вали', nowali: 'о вали', place: 'о городе', answer: 'об ответе', room: 'о тишине в знакомстве' };

/** One open profile. */
export function NkProfile({ no, onBack, onChange, ask }: { no: number; onBack: () => void; onChange?: () => void } & NkAsk) {
  const [p, setP] = useState<NkFull | null>(null);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<'' | 'edit' | 'fix'>('');
  const [t, setT] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { nkOpen(no).then((x) => { if (!x || x.error) { setErr(x?.error === 'gone' ? 'Этой анкеты больше нет: человек её удалил.' : 'Анкета не открылась.'); return; } setP(x); setErr(''); }).catch(() => setErr('Нет связи.')); }, [no]);
  useEffect(() => { setP(null); setMode(''); setMsg(''); load(); }, [load]);
  const back = <button type="button" className="dsk-btn" onClick={onBack}>← К списку</button>;
  if (!p) return <div className="dsk-col">{back}<p className="tiny">{err || 'Открываю…'}</p></div>;
  const run = async (f: () => Promise<{ ok?: boolean; error?: string } | null>, done: string) => {
    setBusy(true);
    const r = await f().catch(() => null);
    setBusy(false);
    if (r?.ok) { setMsg(done); setMode(''); onChange?.(); load(); } else setMsg(nkErr(r));
  };
  const tag = nkTag(p);
  const d = p.data;
  const canFix = !p.lock && p.may.doubt && !p.own && !p.case && !['fix', 'fake', 'off', 'done'].includes(p.st);
  return (
    <div className="dsk-col dsk-prof">
      <div className="dsk-ph">{back}<h2>{nkName(p)}</h2><i className={`dsk-tag ${tag[1]}`}>{tag[0]}</i></div>
      <p className="tiny">П-{p.no} · {p.line}</p>
      {p.lock && <section className="dsk-card gold"><h3>Анкета закрыта</h3><p>Человек ещё не согласился, что анкету читает команда Никаха. Юсуф и Марьям спросят об этом в приложении. До этого видно только, на каком она шаге.</p></section>}
      <div className="dsk-2">
        {d && <section className="dsk-card">
          {p.pic ? <figure className="dsk-ppic"><img src={p.pic} alt="Фото анкеты" /><figcaption>{p.photo === 'open' ? 'Фото видно всем: так выбрал человек' : 'Фото размыто: так выбрал человек'}</figcaption></figure> : <p className="tiny">Без фото.</p>}
          <dl className="dsk-dl">{ROWS.map(([k, f]) => { const v = f(d, p.g); return v ? <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment> : null; })}</dl>
          {p.about && <><h3>О себе</h3><p>«{p.about}»</p></>}
        </section>}
        <div className="dsk-col">
          {!p.lock && <section className="dsk-card">
            <h3>Что говорит Мухтасиб</h3>
            <ul className="dsk-chk">
              {(p.checks ?? []).map((c, i) => <li key={i} className={c.ok === 'yes' ? 'g' : 'y'}>{c.t}</li>)}
              {p.selfie && <li className="g">Фото подтверждено селфи</li>}
              {p.wali && WALI[p.wali] && <li className={WALI[p.wali][0]}>{WALI[p.wali][1]}</li>}
            </ul>
            {p.note && <p>{p.note}</p>}
            {p.st === 'fix' && p.fix && <p><b>Просили поправить:</b> {p.fix}</p>}
            <p className="tiny">Интерес к анкете: {p.likes_in ?? 0}. Сам{p.g === 'f' ? 'а' : ''} нажал{p.g === 'f' ? 'а' : ''}: {p.likes_out ?? 0}. Знакомств: {p.rooms ?? 0}. Правок: {p.fixes ?? 0}.</p>
          </section>}
          {p.k && p.help && <section className="dsk-card gold">
            <h3>{p.k === 'room' ? 'Напомнить обоим' : p.g === 'f' ? 'Помочь ей' : 'Помочь ему'}</h3>
            {mode === 'edit' ? <textarea value={t} rows={5} maxLength={600} autoFocus aria-label="Текст напоминания" onChange={(e) => setT(e.target.value)} /> : <p>{p.help}</p>}
            {!p.may.remind ? <p className="tiny">Напоминания сейчас отправляет Ильгиз.</p> : !p.due ? <p className="tiny">Уже напомнили. Следующее напоминание можно через 3 дня, всего не больше двух.</p> : <span className="dsk-btns">
              <button type="button" className="dsk-btn g" disabled={busy || (mode === 'edit' && !t.trim())} onClick={() => run(() => nkRemind(no, mode === 'edit' ? t.trim() : null), 'Отправлено. Человек увидит это в приложении.')}>Отправить</button>
              {mode === 'edit' ? <button type="button" className="dsk-btn" onClick={() => setMode('')}>Отмена</button> : <button type="button" className="dsk-btn" onClick={() => { setT(p.help ?? ''); setMode('edit'); }}>Изменить</button>}
            </span>}
          </section>}
          {p.own && <p className="tiny">По этой анкете решает Ильгиз.</p>}
          {p.case && !p.own && !p.lock && <section className="dsk-card">
            <h3>Нужно решение</h3>
            {mode === 'fix' ? <><textarea value={t} rows={3} maxLength={400} autoFocus aria-label="Что поправить" placeholder="Что человеку поправить в анкете" onChange={(e) => setT(e.target.value)} />
              <span className="dsk-btns"><button type="button" className="dsk-btn n" disabled={busy || !t.trim()} onClick={() => run(() => nkDecide(p.case!, 'fix', t.trim()), 'Отправлено на правку.')}>Отправить на правку</button><button type="button" className="dsk-btn" onClick={() => setMode('')}>Отмена</button></span></>
              : <span className="dsk-btns"><button type="button" className="dsk-btn g" disabled={busy} onClick={() => run(() => nkDecide(p.case!, 'ok'), 'Одобрено, анкета видна.')}>Одобрить</button><button type="button" className="dsk-btn" onClick={() => { setT(p.fix ?? ''); setMode('fix'); }}>На правку</button></span>}
          </section>}
          {canFix && mode === 'fix' && <section className="dsk-card"><h3>Вернуть на правку</h3>
            <textarea value={t} rows={3} maxLength={400} autoFocus aria-label="Что поправить" placeholder="Что именно поправить. Человек прочитает эти слова." onChange={(e) => setT(e.target.value)} />
            <span className="dsk-btns"><button type="button" className="dsk-btn n" disabled={busy || !t.trim()} onClick={() => run(() => nkReturn(no, t.trim()), 'Анкета на правке, её пока не видят.')}>Отправить на правку</button><button type="button" className="dsk-btn" onClick={() => setMode('')}>Отмена</button></span></section>}
          <span className="dsk-btns">
            {canFix && mode !== 'fix' && <button type="button" className="dsk-btn" onClick={() => { setT(''); setMode('fix'); }}>Вернуть на правку</button>}
            {ask?.(p.no)}
          </span>
          {msg && <p className="tiny" role="status">{msg}</p>}
          {(p.helps?.length ?? 0) > 0 && <p className="tiny">Напоминания: {p.helps!.map((h) => `${stamp(h.at)} ${HELP[h.kind] ?? ''}${h.auto ? ' (сам)' : ''}`).join('; ')}.</p>}
        </div>
      </div>
      <p className="tiny">Имя, телефон, вали и переписка здесь не видны. Каждое открытие анкеты пишется в журнал.</p>
    </div>
  );
}

/** «Анкеты»: the list; a tap opens a profile. start: open this one at once. */
export function NkProfiles({ ask, onChange, start, onStart }: { onChange?: () => void; start?: number | null; onStart?: () => void } & NkAsk) {
  const [d, setD] = useState<NkList | null>(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState<NkF>('all');
  const [no, setNo] = useState<number | null>(start ?? null);
  const load = useCallback(() => { nkList().then((x) => { setD(x); setErr(x ? '' : 'Список закрыт.'); }).catch((e) => setErr(nkNoSql(e) ? 'Список появится, когда запустим supabase/nikah-desk2.sql.' : 'Нет связи.')); }, []);
  useEffect(load, [load]);
  if (no) return <NkProfile no={no} ask={ask} onBack={() => { setNo(null); onStart?.(); load(); }} onChange={onChange} />;
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  const l = nkFilter(d.list, f);
  return (
    <section className="dsk-card">
      <div className="dsk-seg wrap">{(Object.keys(NK_F) as NkF[]).map((k) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{NK_F[k]} {nkFilter(d.list, k).length}</button>)}</div>
      {!l.length && <p className="tiny">Здесь пусто.</p>}
      <div>{l.map((p) => <NkRowBtn key={p.no} p={p} onOpen={() => setNo(p.no)} />)}</div>
      {d.total > d.list.length && <p className="tiny">Показаны последние {d.list.length} из {d.total}.</p>}
    </section>
  );
}

const QK: Record<string, [string, string]> = { app: ['о приложении', 'b'], fiqh: ['фикх', 'y'], owner: ['решает Ильгиз', 'r'], '': ['Мухтасиб читает', ''] };
function QuestCard({ q, onDone }: { q: NkQuest; onDone: () => void }) {
  const [t, setT] = useState(q.draft);
  const [busy, setBusy] = useState(false);
  const go = async (text: string | null) => {
    setBusy(true);
    const r = await nkAnswer(q.id, text).catch(() => null);
    setBusy(false);
    if (!r?.ok) { alert(nkErr(r)); if (r?.error !== 'gone') return; }
    onDone();
  };
  return (
    <section className="dsk-card">
      <h3>{q.g === 'f' ? 'Сестра' : q.g === 'm' ? 'Брат' : 'Человек'} спрашивает<i className={`dsk-tag ${QK[q.kind][1]}`}>{QK[q.kind][0]}</i></h3>
      <p>«{q.t}»</p>
      {q.note && <p className="tiny">Мухтасиб: {q.note}</p>}
      {q.st !== 'wait' ? <p className="dsk-ans">{q.st === 'done' ? q.ans : 'Закрыт без ответа'}</p> : !q.may ? <p className="tiny">{q.kind === 'fiqh' ? 'На вопрос по фикху Мухтасиб не отвечает. Ответ даёт Ильгиз вместе с имамом.' : 'Этот вопрос у Ильгиза.'}</p> : <>
        {q.kind === 'fiqh' && <p className="tiny">Вопрос по фикху: Мухтасиб ответ не пишет. Сначала спроси имама.</p>}
        <textarea value={t} rows={4} maxLength={1500} aria-label="Ответ" placeholder="Ответ. Он придёт человеку в Никах." onChange={(e) => setT(e.target.value)} />
        <span className="dsk-btns"><button type="button" className="dsk-btn g" disabled={busy || t.trim().length < 2} onClick={() => go(t.trim())}>Отправить ответ</button><button type="button" className="dsk-btn" disabled={busy} onClick={() => { if (confirm('Закрыть вопрос без ответа?')) void go(null); }}>Без ответа</button></span></>}
      <p className="tiny">{stamp(q.created)}{q.lang === 'en' ? ' · пишет по-английски, отвечай тоже по-английски' : ''}</p>
    </section>
  );
}
export function NkQuests({ onChange }: { onChange?: () => void }) {
  const [l, setL] = useState<NkQuest[] | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => { nkQuests().then((x) => { setL(x ?? []); setErr(''); }).catch(() => setErr('Нет связи.')); }, []);
  useEffect(load, [load]);
  if (!l) return <p className="tiny">{err || 'Загружаю…'}</p>;
  const wait = l.filter((q) => q.st === 'wait');
  const old = l.filter((q) => q.st !== 'wait');
  const done = () => { load(); onChange?.(); };
  return (
    <div className="dsk-col">
      {!wait.length && <section className="dsk-card"><h3>Вопросов без ответа нет</h3><p className="tiny">Люди задают их в Никахе, на вкладке «Сегодня». Мухтасиб читает вопрос за 5 минут и готовит ответ.</p></section>}
      {wait.map((q) => <QuestCard key={`${q.id}${q.draft.length}`} q={q} onDone={done} />)}
      {old.length > 0 && <details><summary className="tiny">Отвеченные · {old.length}</summary><div className="dsk-col">{old.map((q) => <QuestCard key={q.id} q={q} onDone={done} />)}</div></details>}
    </div>
  );
}
