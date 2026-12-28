import { useEffect, useState } from 'react';
import { authMe } from '../auth';
import { ensureMe } from '../cloud';
import { LANG, _t, _tj } from '../i18n';
import { nikahVouch } from '../nikahApp';
import { meetGo, meetLeave, meetPage, meetSign, myStory, partnerPage, phoneTz, storyAct, useNikahGrowReady, vouched, type MeetSign, type NkMeetSt, type NkMyStory, type NkPartnerPage, type Vouched } from '../nikahGrow';
import { getK, setK } from '../nikahShare';
import { track } from '../usage';

// The person's side of «Рост Никаха» (26.12.2026, макет /mnt/project-files/karina-hq/rost/mockup.png утверждён):
// /nikah/m/<code> (a sister signs up for a meeting), /nikah/p/<key> (a partner sees how many profiles came),
// the question to a pair about its story, «Ручаюсь» in a circle.

const pre = () => (LANG === 'en' ? '/en' : '');
const when = (iso: string, tz?: string) => new Date(iso).toLocaleString(LANG === 'en' ? 'en-GB' : 'ru-RU', { ...(tz ? { timeZone: tz } : {}), weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const zone = (tz: string) => { try { return new Intl.DateTimeFormat(LANG === 'en' ? 'en-GB' : 'ru-RU', { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName')?.value ?? tz; } catch { return tz; } };

// ── /nikah/m/<code> ──
const WANT = 'lm.nk.meet'; // the sign-up pressed before signing in: code and the question
const ERR = (): Record<Exclude<MeetSign, 'ok'>, string> => ({
  auth: _t("Войди ещё раз, чтобы мы знали, куда прислать ссылку."), over: _t("Запись уже закрыта."), sisters: _t("Эта встреча только для сестёр."), contact: _t("В вопросе есть телефон, ник или ссылка. Убери их, пожалуйста."),
  many: _t("Можно задать три вопроса. Остальные спроси на встрече."), net: _t("Не получилось. Проверь интернет и попробуй ещё раз."),
});

export function MeetPage({ code, gate }: { code: string; gate: () => boolean }) {
  const [m, setM] = useState<NkMeetSt | 'net' | null>(null);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const me = authMe();
  const load = () => meetPage(code).then(setM);
  const mine = Boolean(m && m !== 'net' && m.state === 'ok' && m.mine);
  useEffect(() => { void load(); track('nikah', 'meet_open'); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  // the button «Войти в эфир» appears by itself an hour before
  useEffect(() => { if (!mine) return undefined; const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60000); return () => clearInterval(t); }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps

  const sign = async (text = q) => {
    if (!gate()) { setK(WANT, JSON.stringify({ code, q: text })); return; }
    setBusy(true); setMsg('');
    try { await ensureMe(authMe()?.name || ''); } catch { /* the server will say */ }
    const r = await meetSign(code, text.trim());
    setK(WANT, ''); setBusy(false);
    if (r === 'ok') { setQ(''); if (mine) setMsg(_t("Вопрос отправлен, без имени.")); track('nikah', 'meet_sign'); } else { setQ(text); setMsg(ERR()[r] ?? ERR().net); }
    await load();
  };
  // Back from signing in: go on with what was pressed.
  useEffect(() => {
    if (!me || !m || m === 'net' || m.state !== 'ok') return;
    try { const w = JSON.parse(getK(WANT) || 'null'); if (w?.code === code) void sign(String(w.q || '')); } catch { setK(WANT, ''); }
  }, [me?.email, m && m !== 'net' ? m.state : '']); // eslint-disable-line react-hooks/exhaustive-deps

  if (!m) return <p className="page-sub">{_t("Загружаю…")}</p>;
  if (m === 'net') return <div className="h-card nks-in"><p>{_t("Не получилось открыть ссылку. Проверь интернет и попробуй ещё раз.")}</p></div>;
  if (m.state !== 'ok') return (
    <div className="h-card nks-in">
      <b>{m.state === 'none' ? _t("Встреча не найдена") : m.state === 'off' ? _t("Встреча отменена") : _t("Встреча уже прошла")}</b>
      <p>{m.state !== 'none' ? `«${m.title}». ` : ''}{_t("О новых встречах сестёр мы пишем в соцсетях Living Muslim.")}</p>
      <a className="nko-btn" href={`${pre()}/nikah`}>{_t("Открыть Никах")}</a>
    </div>
  );
  const own = phoneTz(), other = own && when(m.at, own) !== when(m.at, m.tz);
  return (
    <div className="nkm">
      <div className="h-card nks-in nkm-c">
        <em className="nkm-tag">{_t("только сёстры")}</em>
        <h2>{m.title}</h2>
        <p className="nkm-at">{when(m.at, m.tz)}<small>{other ? _tj("по твоему времени: {0}", when(m.at)) : zone(m.tz)} · {_tj("{0} минут", m.dur)}</small></p>
        {m.about && <p className="nkm-about">{m.about}</p>}
        {(m.host || m.guest) && <p>{m.host && _tj("Ведёт {0}", m.host)}{m.host && m.guest ? ', ' : ''}{m.guest && _tj("гость: {0}", m.guest)}</p>}
      </div>
      {mine && <div className="nks-shield" role="status"><b>{_t("Ты записана")}</b><span>{m.open ? _t("Эфир скоро начнётся, заходи.") : _t("Напомним за день и за час, письмом. Ссылка на эфир появится здесь за час до начала.")}</span></div>}
      {mine && m.open && <button type="button" className="nko-btn" onClick={async () => { const u = await meetGo(code); if (u) location.href = u; else setMsg(ERR().net); }}>{_t("Войти в эфир")}</button>}
      <form className="h-card nks-in nkm-c" onSubmit={(e) => { e.preventDefault(); void sign(); }}>
        <label className="nk-f"><span>{_t("Твой вопрос, без имени")}</span><textarea rows={2} maxLength={400} value={q} placeholder={_t("Можно не писать")} onChange={(e) => setQ(e.target.value)} /></label>
        {mine ? <button type="submit" className="nk-btn nkm-q" disabled={busy || q.trim().length < 3}>{_t("Отправить вопрос")}</button> : <button type="submit" className="nko-btn" disabled={busy}>{busy ? '…' : _t("Записаться")}</button>}
        {msg && <p className="nk-line" role="alert">{msg}</p>}
        <p className="tiny">{_t("Ссылку на эфир пришлём за час. Кто записался, другие не видят. Камеру можно не включать.")}</p>
      </form>
      {mine && <div className="nkm-end"><a className="link-btn" href={`${pre()}/nikah/app`}>{_t("Открыть Никах")}</a><button type="button" className="link-btn" onClick={async () => { if (confirm(_t("Отменить запись на встречу?"))) { await meetLeave(code); await load(); } }}>{_t("Не смогу прийти")}</button></div>}
    </div>
  );
}

// ── /nikah/p/<key> ──
export function PartnerPage({ k }: { k: string }) {
  const [p, setP] = useState<NkPartnerPage | null | 'net' | undefined>(undefined);
  const [ok, setOk] = useState(false);
  useEffect(() => { partnerPage(k).then((x) => setP(x ?? null)).catch(() => setP('net')); }, [k]);
  if (p === undefined) return <p className="page-sub">{_t("Загружаю…")}</p>;
  if (!p || p === 'net') return <div className="h-card nks-in"><p>{p ? _t("Не получилось открыть ссылку. Проверь интернет и попробуй ещё раз.") : _t("Ссылка не найдена")}</p></div>;
  const url = `https://living-muslim.app/nikah?p=${p.slug}`;
  const share = async () => { try { if (navigator.share) { await navigator.share({ url }); return; } await navigator.clipboard.writeText(url); setOk(true); } catch { /* closed */ } };
  return (
    <div className="nkm">
      <div className="h-card nks-in nkm-c">
        <h2>{_tj("Ассаляму алейкум, {0}", p.name)}</h2>
        <p>{_t("ДжазакаЛлаху хайран, что помогаешь мусульманам найти семью.")}</p>
        <div className="nkm-nums"><span><b>{p.opens}</b><small>{_t("открыли по твоей ссылке")}</small></span><span><b>{p.made}</b><small>{_t("заполнили анкету")}</small></span></div>
        <p className="nkm-url">{url.replace('https://', '')}</p>
        <button type="button" className="nko-btn" onClick={share}>{ok ? _t("Ссылка скопирована") : _t("Поделиться ссылкой")}</button>
        <p className="tiny">{_t("Кто эти люди, мы не показываем никому. Эту страницу видишь только ты, не пересылай её.")}</p>
      </div>
    </div>
  );
}

// ── the story of a pair ──
export function StoryAsk() {
  const ready = useNikahGrowReady();
  const [s, setS] = useState<NkMyStory | null>(null);
  const [t, setT] = useState('');
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => myStory().then(setS);
  useEffect(() => { if (ready) void load(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const act = async (a: Parameters<typeof storyAct>[0], text = '') => {
    const r = await storyAct(a, text);
    setMsg(r === 'ok' ? '' : r === 'contact' ? _t("В тексте есть телефон, ник или ссылка. Убери их, пожалуйста.") : _t("Не получилось. Проверь интернет и попробуй ещё раз."));
    if (r === 'ok') { setEdit(false); setT(''); track('nikah', `story_${a}`); }
    await load();
  };
  const no = () => { if (confirm(s.st === 'out' ? _t("Убрать вашу историю? С сайта она исчезнет сразу.") : _t("Не рассказывать историю? Больше об этом не спросим."))) void act(s.st === 'out' ? 'off' : 'no'); };
  return (
    <div className="la-card nkm-story">
      <small>{_t("ВАША ИСТОРИЯ")}</small>
      {s.st === 'ask' && s.yes === null && <>
        <b>{_t("Можно рассказать вашу историю без имён?")}</b>
        <p>{_t("Она поможет другим решиться. Без имён, города и фото. Нужно согласие вас обоих, и текст вы прочтёте до публикации.")}</p>
        <label className="nk-f"><span>{_t("Пара слов от тебя, по желанию")}</span><textarea rows={3} maxLength={600} value={t} placeholder={_t("Что помогло? Чему научились?")} onChange={(e) => setT(e.target.value)} /></label>
        <span className="nkm-b"><button type="button" className="la-pri sm" onClick={() => act('yes', t.trim())}>{_t("Да, можно")}</button><button type="button" className="link-btn" onClick={no}>{_t("Нет, не нужно")}</button></span>
      </>}
      {s.st === 'ask' && s.yes && <><b>{_t("Спасибо! Ждём второй ответ")}</b><p>{_t("Если вторая сторона не захочет, историю никто не увидит.")}</p><button type="button" className="link-btn" onClick={no}>{_t("Я передумал(а)")}</button></>}
      {s.st === 'draft' && <><b>{_t("Вы оба согласились, готовим текст")}</b><p>{_t("Пришлём его вам на проверку.")}</p><button type="button" className="link-btn" onClick={no}>{_t("Я передумал(а)")}</button></>}
      {s.st === 'read' && <>
        <b>{s.ok ? _t("Ты согласен(на) с текстом. Ждём вторую сторону") : _t("Прочитай текст. Всё верно?")}</b>
        {edit ? <textarea className="nkm-ta" rows={7} maxLength={1200} value={t} aria-label={_t("Текст истории")} onChange={(e) => setT(e.target.value)} /> : <blockquote>{s.t}</blockquote>}
        {edit && <p className="tiny">{_t("После правки вторая сторона прочтёт текст ещё раз.")}</p>}
        <span className="nkm-b">{edit ? <><button type="button" className="la-pri sm" disabled={t.trim().length < 40} onClick={() => act('edit', t.trim())}>{_t("Сохранить правку")}</button><button type="button" className="link-btn" onClick={() => setEdit(false)}>{_t("Отмена")}</button></>
          : <>{!s.ok && <button type="button" className="la-pri sm" onClick={() => act('ok')}>{_t("Всё верно, можно показать")}</button>}<button type="button" className="link-btn" onClick={() => { setT(s.t); setEdit(true); }}>{_t("Поправить")}</button><button type="button" className="link-btn" onClick={no}>{_t("Отказаться")}</button></>}</span>
      </>}
      {s.st === 'out' && <><b>{_t("Ваша история помогает другим")}</b><blockquote>{s.t}</blockquote><button type="button" className="link-btn" onClick={no}>{_t("Убрать историю")}</button></>}
      {msg && <p className="nk-line" role="alert">{msg}</p>}
    </div>
  );
}

// ── «Ручаюсь» in a circle ──
export function useVouched(): { on: boolean; v: Vouched; set: (uid: string, on: boolean) => Promise<boolean> } {
  const on = useNikahGrowReady();
  const [v, setV] = useState<Vouched>({});
  useEffect(() => { if (on) void vouched().then(setV); }, [on]);
  const set = async (uid: string, yes: boolean) => {
    const n = await nikahVouch(uid, yes);
    if (n < 0) return false;
    setV((x) => ({ ...x, [uid]: { n, me: yes } })); track('nikah', yes ? 'vouch' : 'vouch_off');
    return true;
  };
  return { on, v, set };
}
export function Vouch({ uid, g, x }: { uid: string; g: 'm' | 'f'; x: ReturnType<typeof useVouched> }) {
  const [msg, setMsg] = useState('');
  if (!x.on) return null;
  const it = x.v[uid], me = Boolean(it?.me);
  const tap = async (yes: boolean) => { setMsg(await x.set(uid, yes) ? '' : _t("Не получилось. Проверь интернет и попробуй ещё раз.")); };
  return (
    <div className="nkm-v">
      {(it?.n ?? 0) > 0 && <span className="nko-bdg"><em className="vouch">{_tj("ручается круг · {0}", it.n)}</em></span>}
      {me ? <p>{g === 'f' ? _t("Ты ручаешься за неё.") : _t("Ты ручаешься за него.")} <button type="button" className="link-btn" onClick={() => tap(false)}>{_t("Передумать")}</button></p>
        : <><p>{g === 'f' ? _t("Ты её знаешь? Поручись, и её анкете будут больше доверять.") : _t("Ты его знаешь? Поручись, и его анкете будут больше доверять.")}</p>
          <button type="button" className="nk-btn nkm-q" onClick={() => tap(true)}>{g === 'f' ? _t("Ручаюсь за неё") : _t("Ручаюсь за него")}</button></>}
      <small className="tiny">{msg || _t("Другие увидят только число. Кто поручился, не видно.")}</small>
    </div>
  );
}
