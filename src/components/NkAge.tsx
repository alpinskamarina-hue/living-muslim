// «Штаб» → Никах → «Возраст»: calls for the check 18+, the verdict, and for the owner the switch, the threshold, the hours and
// «Проба на себе». Mockup /mnt/project-files/nikah-age/mockup.png, screens 7–8. Server: supabase/nikah-age.sql.
import { useEffect, useState } from 'react';
import { nkAgeAct, nkAgeList, nkAgeSet, nkErr, type NkAgeCase, type NkAgeData } from '../nkDesk';
import { countryName } from '../nikah';
import { ageTry, someTasks, slotPast, slotText, type AgeTry } from '../nikahAge';
import { AgeCam } from './NikahAge';

const WHY: Record<NkAgeCase['why'], string> = {
  '': '', young: 'По селфи выглядит моложе порога, сам не одобряю.', mismatch: 'Возраст на вид заметно расходится с анкетой.', bad: 'Три раза не получилось хорошего снимка.',
  fake: 'Есть сомнение, что перед камерой живой человек или один и тот же.', choice: 'Без селфи, сразу выбор звонка.',
};
/** What waits for the owner's decision or call. */
export const ageMine = (d: NkAgeData | null) => (d?.list ?? []).filter((x) => (d!.owner ? x.st === 'desk_ok' || x.st === 'desk_no' || (x.st === 'call' && x.mine) : x.st === 'call'));

export function AgeCase({ x, owner, onDone }: { x: NkAgeCase; owner: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const act = async (a: 'ok' | 'yes' | 'no' | 'move') => {
    if (a === 'no' && !confirm(owner ? 'Нет 18: анкета закроется, открытые знакомства тоже. Человек получит вежливое сообщение. Закрыть?' : 'Нет 18: передать Ильгизу?')) return;
    setBusy(true);
    const r = await nkAgeAct(x.no, a).catch(() => null);
    setBusy(false);
    if (!r?.ok) alert(nkErr(r));
    onDone();
  };
  const desk = x.st === 'desk_ok' || x.st === 'desk_no';
  return (
    <section className="dsk-card nkag-case">
      <h3>{x.g === 'f' ? 'Сестра' : 'Брат'}{x.age ? `, ${x.age}` : ''}{x.country ? ` · ${countryName(x.country)}` : ''}<i className="dsk-tag">П-{x.no}</i></h3>
      {WHY[x.why] && <p><b>Мухтасиб:</b> {WHY[x.why]}</p>}
      {desk && <p><b>После звонка:</b> {x.st === 'desk_ok' ? 'документ видела, 18 есть.' : '18 ещё нет.'}</p>}
      {x.st === 'call' && x.slot && <p className="nkag-slot">{x.mine ? 'Звонишь ты' : 'Звонит сестра из команды'}: <b>{slotText(x.slot)}</b> по твоему времени{slotPast(x.slot) ? ', время прошло' : ''}</p>}
      {x.contact && <p>Куда: <b>{x.contact}</b></p>}
      {x.st === 'no' ? <><p className="tiny">Нет 18, анкета закрыта. Если человек не согласен или ему уже исполнилось 18, дай проверку ещё раз.</p><div className="dsk-btns"><button type="button" className="dsk-btn" disabled={busy} onClick={() => act('move')}>Дать проверку ещё раз</button></div></> : x.st === 'second' ? <p className="tiny">Ждём, когда человек выберет время.</p> : (owner || x.st === 'call') && <div className="dsk-btns">
        {owner ? (desk || x.mine) && <button type="button" className="dsk-btn g" disabled={busy} onClick={() => act('ok')}>Есть 18, одобрить</button> : <button type="button" className="dsk-btn g" disabled={busy} onClick={() => act('yes')}>Документ видела, 18 есть</button>}
        {(!owner || desk || x.mine) && <button type="button" className="dsk-btn r" disabled={busy} onClick={() => act('no')}>Нет 18</button>}
        <button type="button" className="dsk-btn" disabled={busy} onClick={() => act('move')}>Не состоялся, перенести</button>
      </div>}
    </section>
  );
}

export function NkAge({ onChange }: { onChange?: () => void }) {
  const [d, setD] = useState<NkAgeData | null>(null);
  const [err, setErr] = useState('');
  const load = () => { nkAgeList().then((x) => { setD(x); setErr(x ? '' : 'Нет доступа.'); }).catch((e) => setErr(/^404/.test(String(e.message)) ? 'Нужен новый SQL: supabase/nikah-age.sql.' : 'Не загрузилось. Обнови страницу.')); };
  useEffect(load, []);
  if (!d) return <p className="tiny">{err || 'Загружаю…'}</p>;
  const mine = ageMine(d); const rest = d.list.filter((x) => !mine.includes(x));
  const done = () => { load(); onChange?.(); };
  return (
    <div className="nkag">
      {d.owner && <AgeRules d={d} onDone={done} />}
      {!d.owner && !d.on && <p className="tiny">Проверка 18+ ещё не включена для людей.</p>}
      <div className="hq-sec"><span>{d.owner ? 'Ждут тебя' : 'Твои звонки'} · {mine.length}</span></div>
      {!mine.length && <p className="tiny">Сейчас никто не ждёт.</p>}
      {mine.map((x) => <AgeCase key={x.no} x={x} owner={d.owner} onDone={done} />)}
      {rest.length > 0 && <><div className="hq-sec"><span>Остальные · {rest.length}</span></div>{rest.map((x) => <AgeCase key={x.no} x={x} owner={d.owner} onDone={done} />)}</>}
      {!d.owner && <p className="tiny">Попроси показать дату рождения в документе, остальное можно закрыть пальцем. Не фотографируй и не записывай. После ответа контакт удаляется.</p>}
    </div>
  );
}

const ANS: Record<string, string> = { ok: 'одобрил бы сам', bad: 'попросил бы снять ещё раз', second: 'отправил бы на звонок' };
function AgeRules({ d, onDone }: { d: NkAgeData; onDone: () => void }) {
  const [times, setTimes] = useState(d.times.join(', '));
  const [cam, setCam] = useState(false);
  const [t, setT] = useState<AgeTry | 'busy' | 'err' | null>(null);
  const set = async (p: Parameters<typeof nkAgeSet>[0]) => { const r = await nkAgeSet(p).catch(() => null); if (!r?.ok) alert(r?.error === 'times' ? 'Напиши время так: 11:00, 19:00' : 'Не сохранилось. Обнови страницу.'); onDone(); };
  const flip = () => {
    if (!d.on && !confirm('Включить проверку для новых анкет? Кто уже с анкетой, того не трогаем: ни проверки, ни сообщений. Новую анкету без отметки 18+ никто не увидит.')) return;
    if (d.on && !confirm('Выключить? Новые анкеты без отметки 18+ тоже станут видны.')) return;
    void set({ p_on: !d.on });
  };
  return (
    <>
      <div className="mh-nk-kv"><div><b>{d.n_ok}</b>по селфи</div><div><b>{d.n_call}</b>по звонку</div><div className={d.n_no ? 'r' : ''}><b>{d.n_no}</b>нет 18</div><div><b>{d.n_wait}</b>без отметки</div></div>
      <div className="hq-rule"><b>{d.on ? 'Проверка включена' : 'Проверка выключена, видишь только ты'}</b>
        <small>Одобряю сам, если лицо живое, оба задания выполнены, на вид старше порога и похоже на возраст из анкеты. Остальное идёт на звонок. Кто был с анкетой до включения, проверку не проходит.</small>
        <button type="button" className={`dsk-btn${d.on ? '' : ' g'}`} onClick={flip}>{d.on ? 'Выключить' : 'Включить для новых'}</button></div>
      <div className="hq-rule"><b>Порог: на вид не младше</b>
        <div className="hq-tri">{([21, 23, 25] as const).map((n) => <button key={n} type="button" aria-pressed={d.th === n} onClick={() => d.th !== n && set({ p_th: n })}>{n === 21 ? '21 год' : n === 23 ? '23 года' : '25 лет'}</button>)}</div>
        <small>Чем выше порог, тем безопаснее, но тем больше звонков.</small></div>
      <div className="hq-rule"><b>Часы звонков, Амстердам</b>
        <div className="nkag-times"><input value={times} onChange={(e) => setTimes(e.target.value)} aria-label="Часы звонков" /><button type="button" className="dsk-btn" onClick={() => set({ p_times: times.split(/[,\s]+/).filter(Boolean) })}>Сохранить</button></div>
        <small>От каждого времени идут 4 окна по 15 минут. Братьям звонишь ты, сёстрам {d.desk ? 'сестра из команды' : 'пока тоже ты: в команде никого с доступом к Никаху нет'}.</small></div>
      <div className="hq-rule"><b>Проба на себе</b>
        <small>Покажет, на сколько лет ИИ видит человека. Мы ничего не сохраняем, у ИИ-сервиса снимки удаляются до 30 дней. Снимай только тех, кто согласен.</small>
        <button type="button" className="dsk-btn" disabled={t === 'busy'} onClick={() => { setT(null); setCam(true); }}>{t === 'busy' ? 'Проверяю…' : 'Сделать пробу'}</button>
        {t === 'err' && <p className="tiny hk-warn">Не получилось. Попробуй ещё раз.</p>}
        {t && typeof t === 'object' && <p className="nkag-try">{t.saw ? <>На вид <b>{t.saw.age}</b>, от {t.saw.age_low} до {t.saw.age_high}. При пороге 25 {ANS[t.res[0]]}.{t.saw.face !== 'good' ? ' Лицо плохо видно.' : ''}{!t.saw.task1 || !t.saw.task2 ? ' Не все задания видны.' : ''}{t.saw.live !== 'yes' ? ' Не уверен, что лицо живое.' : ''}</> : 'ИИ не дал ответа.'}</p>}</div>
      {cam && <AgeCam start={async () => someTasks()} onClose={() => setCam(false)} onShots={async (s, ts) => { setCam(false); setT('busy'); setT((await ageTry(s, ts)) ?? 'err'); }} />}
    </>
  );
}
