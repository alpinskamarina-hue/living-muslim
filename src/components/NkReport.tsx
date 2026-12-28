import { useCallback, useEffect, useState } from 'react';
import { deskTask } from '../desk';
import { NK_STUCK, nkErr, nkReport, nkUndo, type NkHelpK, type NkReport as Rep, type NkWho } from '../nkDesk';
import { stamp } from './Talk';

// The owner's part of Никах (26.12.2026, screens 5 and 6 of the mockup): «Отчёт» with «Отменить», and who decides what.

const pc = (a: number, b: number) => (a && b ? Math.max(3, Math.round((a / b) * 100)) : 0);

export function NkReport({ onChange }: { onChange?: () => void }) {
  const [days, setDays] = useState(7);
  const [r, setR] = useState<Rep | null>(null);
  const [err, setErr] = useState('');
  const [gave, setGave] = useState('');
  const load = useCallback(() => { nkReport(days).then((x) => { setR(x); setErr(x ? '' : 'Отчёт не открылся.'); }).catch(() => setErr('Нет связи.')); }, [days]);
  useEffect(load, [load]);
  if (!r) return <p className="tiny">{err || 'Считаю…'}</p>;
  const f = r.funnel;
  const stuck = (Object.entries(r.stuck) as [NkHelpK, number][]).filter(([k, n]) => n > 0 && NK_STUCK[k]).sort((a, b) => b[1] - a[1]);
  const top = stuck[0];
  const member = r.desk[0];
  const undo = async (id: number) => {
    if (!confirm('Отменить это решение? Анкета вернётся к тому, что было до него.')) return;
    const x = await nkUndo(id).catch(() => null);
    if (!x?.ok) alert(nkErr(x));
    load(); onChange?.();
  };
  const give = async () => {
    const x = await deskTask(member.email, 'add', { t: `Никах: ${top[1]} ${NK_STUCK[top[0]][0]}. ${NK_STUCK[top[0]][1]}.` });
    setGave(x?.id ? `Задача у ${member.name || 'сотрудника'} в «Мой день».` : 'Не сохранилось, попробуй ещё раз.');
  };
  return (
    <div className="dsk dsk-col">
      <div className="dsk-seg">{[7, 30].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} дней</button>)}</div>
      <div className="dsk-nums">{([['новых анкет', f.made], ['застряли', stuck.reduce((a, [, n]) => a + n, 0)], ['пар сообщил Мухтасиб', r.pairs.told], ['встреч семей идёт', r.meets], ['никахов', r.done]] as [string, number][]).map(([t, n]) => <div key={t}><b>{n}</b><span>{t}</span></div>)}</div>
      <section className="dsk-card">
        <h3>Где люди останавливаются</h3>
        {([['Создали анкету', f.made], ['Прошли проверку', f.passed], ['Показаны', f.shown], ['Есть интерес', f.liked], ['Знакомятся', f.rooms]] as [string, number][]).map(([t, n]) => (
          <div key={t} className="dsk-fun"><span>{t}</span><i><b style={{ width: `${pc(n, f.made)}%` }} /></i><em>{n}</em></div>
        ))}
        <p className="tiny">Считаются анкеты, созданные за {days} дней.</p>
        {stuck.length > 0 && <p className="tiny">Сейчас застряли: {stuck.map(([k, n]) => `${n} ${NK_STUCK[k][0]}`).join(', ')}.</p>}
        {top && member && <><p><b>Мухтасиб:</b> чаще всего люди {NK_STUCK[top[0]][0]} ({top[1]}). {NK_STUCK[top[0]][1]}.</p>
          {gave ? <p className="tiny" role="status">{gave}</p> : <button type="button" className="dsk-btn n" onClick={give}>Отдать: {member.name || member.email}</button>}</>}
      </section>
      <section className="dsk-card">
        <h3>Что сделано</h3>
        <p className="tiny">Напоминания: от команды {r.helps.team}, сам Мухтасиб {r.helps.self}. Вопросов отвечено {r.quests.done}, ждут {r.quests.wait}. Пары: сказал {r.pairs.told}, сёстры ответили интересом {r.pairs.liked}, оба «да» {r.pairs.yes}, отказались {r.pairs.no}.</p>
        <p className="tiny">{r.opened.length ? `Открывали анкет: ${r.opened.map((x) => `${x.name} ${x.n}`).join(', ')}.` : 'Анкеты никто не открывал.'}</p>
      </section>
      <section className="dsk-card">
        <h3>Решения команды</h3>
        {!r.log.length && <p className="tiny">За это время решений не было.</p>}
        {r.log.map((l) => (
          <div key={l.id} className="dsk-row log"><time>{stamp(l.at)}</time><span>{l.who}: {l.what}<br /><small>{l.target}</small></span>
            {l.undone ? <i className="dsk-tag">отменено</i> : l.undo && l.item ? <button type="button" className="dsk-btn r" onClick={() => undo(l.item!)}>Отменить</button> : null}</div>
        ))}
      </section>
    </div>
  );
}

const V = { self: 'Сам', desk: 'С командой', me: 'Ко мне', off: 'Выключить' } as const;
type WK = keyof NkWho;
const RULES: [WK, string, string, (keyof typeof V)[]][] = [
  ['clean', 'Чистая анкета', 'одобрить по твоим правилам', ['self', 'desk', 'me']],
  ['contact', 'Анкета с контактами или нарушением', 'вернуть на правку', ['self', 'desk', 'me']],
  ['doubt', 'Мухтасиб сомневается', 'одобрить или вернуть; сюда же жалобы', ['desk', 'me']],
  ['remind', 'Напоминание застрявшему', 'вали, правка, город, ответ, тишина', ['self', 'desk', 'me']],
  ['quest', 'Вопрос о приложении', '«Сам» отвечает, только если уверен', ['self', 'desk', 'me']],
  ['fiqh', 'Вопрос по фикху', 'Мухтасиб не отвечает, ответ даёт имам', ['desk', 'me']],
  ['pair', 'Подходящая пара', 'сообщает через Юсуфа и Марьям, сначала сестре и её вали', ['self', 'off']],
];
export function NkWhoRules({ who, name, save }: { who: NkWho; name: string; save: (w: NkWho) => void }) {
  return (
    <div className="dsk-col">
      <p className="tiny">{name ? `«С командой» сейчас: ${name}. Если за 24 часа ответа нет, случай приходит к тебе.` : 'Сейчас в команде никого нет с правом «Анкеты Никаха», поэтому «С командой» тоже приходит к тебе.'}</p>
      {RULES.map(([k, t, sub, l]) => (
        <div key={k} className="hq-rule"><b>{t}</b><small>{sub}</small>
          <div className="hq-tri">{l.map((v) => <button key={v} type="button" aria-pressed={who[k] === v} onClick={() => { if (who[k] !== v) save({ ...who, [k]: v }); }}>{V[v]}</button>)}</div></div>
      ))}
      <div className="hq-rule"><b>Всегда только ты</b><small>Фейк, моложе 18, угрозы, деньги, блокировка и удаление человека.</small></div>
    </div>
  );
}
