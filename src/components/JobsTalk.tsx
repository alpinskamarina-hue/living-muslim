// «Общение»: the common chat of the open circle «Работа по миру» (mockup approved 01.01.2027, screen 3). Every message is read by Мухтасиб first
// (api/_upostAuto.js); links and phones do not pass. Base: supabase/jobs-group.sql.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { avatarUrl } from '../avatar';
import { talkGet, talkSay, talkSeen, type TalkMsg } from '../jobsCircle';
import { openPerson, personOk } from '../person';
import { socHandOver, socSet } from '../social';
import { track } from '../usage';
import { Face } from './UserPosts';
import { Ic } from './LIcon';

const ERR: Record<string, string> = {
  long: _t("Не больше 1 000 знаков."),
  often: _t("Слишком много сообщений подряд. Попробуй через час."),
  link: _t("Ссылки, почту и ники здесь отправить нельзя: так защищаем от обмана. Вакансией можно поделиться кнопкой под ней."),
  phone: _t("Телефон здесь отправить нельзя: так защищаем от обмана. Написать человеку можно в «Личные», нажми на его имя."),
  muted: _t("Сейчас ты не можешь писать сообщения."),
  out: _t("Писать могут участники круга."),
};
const loc = LANG === 'en' ? 'en-GB' : 'ru-RU';
const hm = (at: string) => new Date(at).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
const day = (at: string) => { const d = new Date(at); return d.toDateString() === new Date().toDateString() ? _t("Сегодня") : d.toLocaleDateString(loc, { day: 'numeric', month: 'long' }); };

function Msg({ m, open, onTap, onRe, onDone }: { m: TalkMsg; open: boolean; onTap: () => void; onRe: () => void; onDone: () => void }) {
  const [note, setNote] = useState(''), who = !m.mine && personOk() ? () => openPerson(m.uid) : undefined, bad = _t("Нет связи. Попробуй ещё раз");
  const report = async () => { if (!confirm(_t("Пожаловаться на сообщение? Команда посмотрит."))) return; setNote((await socSet(m.id, 'report')) ? _t("Спасибо, жалоба отправлена.") : bad); };
  const del = async () => { if (!confirm(_t("Удалить сообщение?"))) return; if (await socSet(m.id, 'del')) onDone(); else setNote(bad); };
  return (
    <div className={`jt-m${m.mine ? ' me' : ''}`} data-cm={m.id}>
      {!m.mine && <button type="button" className="jt-f" aria-label={m.by || _t("Участник")} onClick={who}><Face name={m.by} color={m.color} size={34} url={m.avatar || m.pic ? avatarUrl(m.avatar ?? undefined, m.avatar?.c || m.color || '#2f7f7a', m.pic || '') : ''} /></button>}
      <div>
        {!m.mine && <button type="button" className="jt-by" onClick={who}>{m.by || _t("Участник")}</button>}
        <button type="button" className="jt-b" aria-expanded={open} onClick={onTap}>
          {m.re && <span className="jt-re"><b>{m.re.by || _t("Участник")}</b>{m.re.body}</span>}
          <span className="jt-t">{m.body}</span><time>{hm(m.at)}</time>
        </button>
        {m.wait && <small className="soc-wait">{_t("Мухтасиб проверяет. Пока видишь только ты.")}</small>}
        {note && <small className="soc-wait" role="status">{note}</small>}
        {open && <span className="jt-acts">
          {!m.wait && <button type="button" onClick={onRe}>{_t("Ответить")}</button>}
          {!m.mine && !note && <button type="button" onClick={() => void report()}>{_t("Пожаловаться")}</button>}
          {m.can && <button type="button" onClick={() => void del()}>{_t("Удалить")}</button>}
        </span>}
      </div>
    </div>
  );
}

export function JobsTalk() {
  const [l, setL] = useState<TalkMsg[] | null>(null), [more, setMore] = useState(false), [off, setOff] = useState(false), [pick, setPick] = useState(0);
  const [text, setText] = useState(''), [to, setTo] = useState<TalkMsg | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const ta = useRef<HTMLTextAreaElement>(null), stick = useRef(true), first = useRef(true);
  const load = useCallback(async () => {
    const r = await talkGet();
    setOff(r === undefined);
    if (!r) return;
    setL((old) => { // what was scrolled up to stays; of the newest 50 the server decides (deleted, hidden)
      const from = r[0]?.id ?? 0;
      return [...(old ?? []).filter((m) => m.id < from), ...r];
    });
    if (first.current) { first.current = false; setMore(r.length >= 50); }
    const last = Math.max(0, ...r.map((m) => m.id));
    if (last) talkSeen(last);
  }, []);
  useEffect(() => {
    track('jobs', 'circle-talk'); void load();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 12000);
    const s = () => { stick.current = document.documentElement.scrollHeight - innerHeight - scrollY < 160; };
    window.addEventListener('scroll', s, { passive: true });
    return () => { clearInterval(t); window.removeEventListener('scroll', s); };
  }, [load]);
  const last = l?.[l.length - 1]?.id ?? 0;
  useLayoutEffect(() => { if (last && stick.current) window.scrollTo(0, document.documentElement.scrollHeight); }, [last]);
  const older = async () => {
    const r = await talkGet(l?.[0]?.id);
    if (!r) return;
    const h = document.documentElement.scrollHeight;
    stick.current = false; setL((x) => [...r, ...(x ?? [])]); setMore(r.length >= 50);
    requestAnimationFrame(() => window.scrollBy(0, document.documentElement.scrollHeight - h));
  };
  const send = async () => {
    const b = text.trim();
    if (!b || busy) return;
    setBusy(true); setMsg('');
    const r = await talkSay(b, to?.id ?? null);
    if (r.r !== 'ok') { setBusy(false); setMsg(ERR[r.r] ?? _t("Не отправилось. Проверь интернет и попробуй ещё раз.")); return; }
    setText(''); setTo(null); setPick(0); stick.current = true; track('jobs', 'circle-say');
    if (ta.current) ta.current.style.height = '';
    await load(); setBusy(false);
    if (r.status === 'review' && r.id) { await socHandOver(r.id); await load(); }
  };
  return (
    <div className="jt">
      <div className="jt-warn"><b>{_t("Не плати за работу вперёд")}</b>{_t("Просят деньги или фото паспорта? Нажми на сообщение и «Пожаловаться».")}</div>
      {more && <button type="button" className="tb-wh jt-more" onClick={() => void older()}>{_t("Показать раньше")}</button>}
      {!l && <p className="soc-note">{off ? <>{_t("Нет связи.")} <button type="button" className="link-btn" onClick={() => void load()}>{_t("Повторить")}</button></> : _t("Загружаю…")}</p>}
      {l && !l.length && <p className="soc-note">{_t("Пока тихо. Спроси что-нибудь или расскажи, как нашёл работу.")}</p>}
      {l?.map((m, i) => (
        <div key={m.id}>
          {(!i || day(l[i - 1].at) !== day(m.at)) && <div className="jc-day">{day(m.at)}</div>}
          <Msg m={m} open={pick === m.id} onTap={() => setPick(pick === m.id ? 0 : m.id)} onRe={() => { setTo(m); setPick(0); ta.current?.focus(); }} onDone={() => { setL((x) => x?.filter((y) => y.id !== m.id) ?? x); void load(); }} />
        </div>
      ))}
      <div className="jt-in">
        {to && <p className="soc-re"><span>{_tj("Ответ · {0}", to.by)}</span><button type="button" aria-label={_t("Отмена")} onClick={() => setTo(null)}><Ic e="✕" /></button></p>}
        {msg && <p className="uo-msg" role="status">{msg}</p>}
        <div className="soc-in-r">
          <textarea ref={ta} rows={1} maxLength={1000} value={text} placeholder={_t("Написать участникам…")} aria-label={_t("Написать участникам…")}
            onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(130, e.target.scrollHeight + 2)}px`; }} />
          <button type="button" aria-label={_t("Отправить")} disabled={busy || !text.trim()} onClick={() => void send()}><Ic e="send" /></button>
        </div>
      </div>
    </div>
  );
}
