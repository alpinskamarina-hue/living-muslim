import { useEffect, useState } from 'react';
import { _t, _tj } from '../i18n';
import { track } from '../usage';
import { countryName } from '../nikah';
import { ago, nikahAiName, nikahAsk, nikahHelpAct, type NkCard2, type NkHelp } from '../nikahApp';
import { PhotoArch, whoName } from './NikahOpen';

// Юсуф and Марьям inside Никах (Ильгиз 26.12.2026: «Мухтасиб сам присылает уведомления через этих помощниц»): a fitting
// profile goes to the sister and her wali first, the brother learns only after her «Интересен». And a question to the
// team with the answer here. Base: supabase/nikah-desk2.sql; without it `help` is null and nothing is drawn.

const WHY = (): Record<string, string> => ({
  age: _t("возраст подходит"), dist: _t("расстояние подходит"), prayer: _t("одинаково относитесь к намазу"), madhab: _t("мазхаб"), kids: _t("дети"), work: _t("работа жены"), poly: _t("ожидания от брака"),
  child: _t("дети от прошлого брака"), move: _t("переезд"), values: _t("характер и ценности"),
});

export function PairCard({ help, g, onCard, onRooms, reload }: { help: NkHelp | null; g: 'm' | 'f'; onCard: (c: NkCard2) => void; onRooms: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const p = help?.pair;
  if (!p) return null;
  const why = p.m.hits.map((h) => WHY()[h]).filter(Boolean).slice(0, 5).join(', ');
  const look = async () => {
    setBusy(true);
    const ok = await nikahHelpAct('open', p.id);
    setBusy(false);
    if (!ok) { alert(_t("Эта анкета уже недоступна.")); reload(); return; }
    track('nikah', 'pair_open'); onCard(p.card);
  };
  const no = async () => { setBusy(true); await nikahHelpAct('no', p.id); setBusy(false); track('nikah', 'pair_no'); reload(); };
  return (
    <div className="la-card nk-pair">
      <small>{_tj("{0}: ЕСТЬ ПОДХОДЯЩАЯ АНКЕТА", nikahAiName(g).toUpperCase())}</small>
      <div className="nko-pc nk-pc flat"><PhotoArch c={p.card} /><span className="t"><b>{whoName(p.card.gender, p.card.data)}</b><small>{[p.card.data.city, countryName(p.card.data.country)].filter(Boolean).join(', ')}</small></span><span className="nko-match">{_tj("{0} из {1}", p.m.n, p.m.of)}<br />{_t("совпало")}</span></div>
      {why && <p>{_tj("Совпало: {0}.", why)}</p>}
      {g === 'f' ? <>
        <p className="tiny">{_t("Он ещё не знает об этом. Узнает, только если ты нажмёшь «Интересен».")}</p>
        <div className="nko-two"><button type="button" className="la-pri sm" disabled={busy} onClick={look}>{_t("Посмотреть анкету")}</button><button type="button" className="nko-gh" disabled={busy} onClick={no}>{_t("Не подходит")}</button></div>
      </> : <>
        <p className="tiny">{_t("Она посмотрела твою анкету и нажала «Интересен». Ответь ей, даже если это «с уважением, нет».")}</p>
        <button type="button" className="la-pri sm" onClick={onRooms}>{_t("Посмотреть и ответить")}</button>
      </>}
    </div>
  );
}

/** The wali sees the same for his ward. */
export function WardPairs({ help }: { help: NkHelp | null }) {
  if (!help?.wards.length) return null;
  return <>{help.wards.map((w, i) => (
    <div key={i} className="la-card nk-pair"><small>{_t("ПОДХОДЯЩАЯ АНКЕТА")}</small>
      <p><b>{w.name}</b>: {_tj("брат{0}, {1}. Совпало {2} из {3}.", w.age ? `, ${w.age}` : '', [w.city, countryName(w.country ?? '')].filter(Boolean).join(', '), w.m.n, w.m.of)}</p>
      <p className="tiny">{_t("Она уже получила эту анкету. Посмотрите её вместе. Брат узнает, только если она нажмёт «Интересен».")}</p></div>
  ))}</>;
}

/** Her or his own yes to a person of the team; asked once, later in «Мой никах». */
export function TeamConsent({ help, reload }: { help: NkHelp | null; reload: () => void }) {
  const [hid, setHid] = useState(() => { try { return localStorage.getItem('lm.nkTeam') === 'no'; } catch { return false; } });
  if (!help || help.team || hid) return null;
  return (
    <div className="la-card nk-ask">
      <small>{_t("ПОМОЩЬ КОМАНДЫ НИКАХА")}</small>
      <p>{_t("Если анкета застрянет, сотрудник команды Никаха поможет. Для этого ему нужно её прочитать, в том числе из-за пределов ЕС. Имя, контакты, вали и переписку он не видит. Согласие по желанию, отменить можно в «Мой никах».")}</p>
      <div className="nko-two">
        <button type="button" className="la-pri sm" onClick={async () => { await nikahHelpAct('team'); reload(); }}>{_t("Согласен(на)")}</button>
        <button type="button" className="nko-gh" onClick={() => { try { localStorage.setItem('lm.nkTeam', 'no'); } catch { /* */ } setHid(true); }}>{_t("Не нужно")}</button>
      </div>
    </div>
  );
}

const ASK_ERR = (): Record<string, string> => ({ empty: _t("Напиши вопрос чуть подробнее."), limit: _t("Можно 3 вопроса в день. Спроси завтра."), auth: _t("Войди в аккаунт и попробуй ещё раз.") });

export function AskTeam({ help, reload }: { help: NkHelp | null; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fresh = Boolean(help?.quests.some((q) => q.st === 'done' && !q.seen));
  useEffect(() => { if (fresh) void nikahHelpAct('read'); }, [fresh]);
  if (!help) return null;
  const send = async () => {
    setBusy(true);
    const r = await nikahAsk(t.trim());
    setBusy(false);
    if (r !== 'ok') { setMsg(ASK_ERR()[r] ?? _t("Не отправилось. Проверь интернет.")); return; }
    track('nikah', 'ask'); setT(''); setOpen(false); setMsg(_t("Вопрос получен. Ответ придёт сюда, обычно в течение дня.")); reload();
  };
  return (
    <div className="la-card nk-qs">
      <b>{_t("Вопросы о Никахе")}</b>
      {help.quests.filter((q) => q.st !== 'skip').slice(0, 3).map((q) => (
        <div key={q.id} className={`nk-qa${q.st === 'done' && !q.seen ? ' new' : ''}`}><p>{q.t}</p>{q.st === 'done' ? <p className="a">{q.ans}</p> : <small>{_tj("ждёт ответа · {0}", ago(q.created))}</small>}</div>
      ))}
      {open ? <>
        <textarea rows={3} maxLength={600} value={t} autoFocus placeholder={_t("О чём спросить? Без телефонов и имён.")} aria-label={_t("Твой вопрос")} onChange={(e) => setT(e.target.value)} />
        <p className="tiny">{_t("Вопрос прочитает Мухтасиб, наш ИИ-помощник, и сотрудник команды. На вопросы по фикху отвечаем вместе с имамом.")}</p>
        <div className="nko-two"><button type="button" className="la-pri sm" disabled={busy || t.trim().length < 5} onClick={send}>{_t("Отправить")}</button><button type="button" className="nko-gh" onClick={() => setOpen(false)}>{_t("Отмена")}</button></div>
      </> : <button type="button" className="nko-gh" onClick={() => { setOpen(true); setMsg(''); }}>{_t("Задать вопрос")}</button>}
      {msg && <p className="tiny" role="status">{msg}</p>}
    </div>
  );
}
