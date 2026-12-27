// «Кому переслать»: my circles and personal chats in one list, up to five at once, and my own words after the messages.
// A sister also sees here that she may ask not to pass her photos, voice or words on to brothers (27.12.2026, Ильгиз).
import { useEffect, useState } from 'react';
import { Ic, IcT } from './LIcon';
import { _t, _tj } from '../i18n';
import { isDm, myCircles } from '../cloud';
import { avatarUrl } from '../avatar';
import { dmReady, dmsCached, loadDms, type Dm } from '../dm';
import { plural } from '../dates';
import { snapGet } from '../snap';
import { toast } from '../social';
import { useLayer } from '../layer';
import type { Msg } from '../chat';
import { forward, fwdErr, fwdHideSet, useFwdHide, FWD_CHATS, FWD_MANY, type FwdHide } from '../forward';
import { AudRow, colorOf, useCircleSubs } from './Audience';
import { shortOf } from './CircleChat';

const RECENT = 4;
interface Row { code: string; name: string; dm: boolean; color: string; url: string }

const msgsN = (n: number) => `${n} ${plural(n, _t("сообщение"), _t("сообщения"), _t("сообщений"))}`;

export function ForwardSheet({ msgs, sister, onClose }: { msgs: Msg[]; sister: boolean; onClose: (sent: boolean) => void }) {
  const [sent, setSent] = useState(false);
  useLayer(true, () => onClose(sent));
  useEffect(() => { if (sent) history.back(); }, [sent]);
  const [dms, setDms] = useState<Dm[]>(dmsCached);
  const [pick, setPick] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ticks, setTicks] = useState(false);
  useEffect(() => {
    let on = true;
    void dmReady().then((ok) => (ok ? loadDms() : null)).then((l) => { if (on && l) setDms(l); });
    return () => { on = false; };
  }, []);
  const dmCodes = new Set(dms.map((d) => d.code));
  const circles = myCircles().filter((c) => !isDm(c.code) && !dmCodes.has(c.code));
  const subOf = useCircleSubs(circles.map((c) => c.code));
  const many = msgs.some((m) => (m.fwd ?? 0) >= FWD_MANY);
  const max = many ? 1 : FWD_CHATS;
  const last = snapGet<Record<string, { last?: { id: number } | null }>>('rows') ?? {};
  const at = (r: Row) => last[r.code]?.last?.id ?? 0;
  const all: Row[] = [
    ...circles.map((c) => ({ code: c.code, name: c.title, dm: false, color: colorOf(c.code), url: '' })),
    ...dms.filter((d) => !d.blocked && !d.hidden).map((d) => ({ code: d.code, name: d.name || _t("Чат"), dm: true, color: d.color || colorOf(d.code), url: avatarUrl(d.avatar, d.color || '#2f7f7a', d.photo) })),
  ];
  const s = q.trim().toLowerCase();
  const found = s ? all.filter((r) => r.name.toLowerCase().includes(s)) : all;
  const recent = s || all.length <= RECENT + 1 ? [] : all.filter((r) => at(r) > 0).sort((a, b) => at(b) - at(a)).slice(0, RECENT);
  const rest = found.filter((r) => !recent.includes(r));
  const groups: [string, Row[]][] = [[_t("Недавние"), recent], [_t("Круги"), rest.filter((r) => !r.dm)], [_t("Личные чаты"), rest.filter((r) => r.dm)]];
  const chosen = all.filter((r) => pick.includes(r.code));
  const flip = (code: string) => {
    setMsg('');
    if (pick.includes(code)) { setPick(pick.filter((x) => x !== code)); return; }
    if (max === 1) { setPick([code]); return; }
    if (pick.length >= max) { setMsg(_t("За один раз можно выбрать до 5 чатов.")); return; }
    setPick([...pick, code]);
  };
  const send = async () => {
    if (busy || !chosen.length) return;
    setBusy(true); setMsg('');
    const r = await forward(msgs.map((m) => m.id), chosen.map((c) => c.code), words);
    setBusy(false);
    if (r.error) { setMsg(fwdErr(r.error)); return; }
    const nameOf = (code: string) => all.find((x) => x.code === code)?.name ?? '';
    const done = chosen.filter((c) => r.done.includes(c.code)).map((c) => c.name).join(', ');
    const bad = Object.entries(r.bad);
    if (bad.length) {
      setPick(bad.map(([c]) => c));
      setMsg([done && `${_t("Переслано: {0}", done)}.`, ...bad.map(([c, why]) => `${nameOf(c)}: ${fwdErr(why)}`)].filter(Boolean).join(' '));
      return;
    }
    toast(_t("Переслано: {0}", done));
    setSent(true);
  };
  const first = msgs[0];
  return (
    <div className="soc-dim" onClick={() => history.back()}>
      <div className="soc-sheet fwd-sheet" role="dialog" aria-modal="true" aria-label={_t("Кому переслать")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <div className="soc-sh-hd"><h3>{_t("Кому переслать")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
        <p className="fwd-sub">{msgsN(msgs.length)} · {many ? _t("только в один чат") : _t("до 5 чатов сразу")}</p>
        {many && <p className="fwd-warn"><Ic e="⚠" cls="lead" />{_t("Это пересылали много раз. Проверь, правда ли это, прежде чем отправлять дальше.")}</p>}
        <input className="fwd-find" type="search" value={q} placeholder={_t("Найти чат или круг")} aria-label={_t("Найти чат или круг")} onChange={(e) => setQ(e.target.value)} />
        <div className="fwd-list">
          {groups.map(([t, rows]) => rows.length > 0 && (
            <div key={t} role="group" aria-label={t}>
              <p className="soc-lbl">{t}</p>
              {rows.map((r) => <AudRow key={r.code} on={pick.includes(r.code)} name={r.name} sub={r.dm ? _t("личный чат") : subOf(r.code)} color={r.color} url={r.url} onFlip={() => flip(r.code)} />)}
            </div>
          ))}
          {!found.length && <p className="soc-note">{s ? _t("Ничего не нашлось.") : _t("У тебя пока нет кругов и личных чатов.")}</p>}
        </div>
        <div className="fwd-foot">
          <FwdHint sister={sister} onOpen={() => setTicks(true)} />
          {chosen.length > 0 && <>
            <p className="fwd-to"><b>{chosen.map((c) => c.name).join(', ')}</b><small>{first && <IcT t={shortOf(first, 70)} />}{msgs.length > 1 ? ` ${_tj("и ещё {0}", msgs.length - 1)}` : ''}</small></p>
            <input className="soc-words" value={words} maxLength={1000} placeholder={_t("Добавь пару слов…")} aria-label={_t("Добавь пару слов…")} onChange={(e) => setWords(e.target.value)} />
          </>}
          {msg && <p className="uo-msg" role="status">{msg}</p>}
          <button type="button" className="pri-btn soc-go" disabled={busy || !chosen.length} onClick={() => void send()}>{busy ? _t("Пересылаю…") : chosen.length ? _t("Переслать") : _t("Выбери, кому переслать")}</button>
        </div>
      </div>
      {ticks && <FwdHideSheet onClose={() => setTicks(false)} />}
    </div>
  );
}

const isOn = (h: FwdHide) => h.media || h.voice || h.text;

/** For a sister, wherever she sends or passes something on: a line that leads to the switches. */
export function FwdHint({ sister, onOpen }: { sister: boolean; onOpen: () => void }) {
  const h = useFwdHide(sister);
  if (!h?.sister) return null;
  return (
    <button type="button" className="fwd-hint" onClick={onOpen}>
      <Ic e="🔒" />
      <span>{isOn(h) ? _t("Галочки стоят: отмеченное тобой братьям не перешлют.") : _t("Сестра, в настройках можно поставить галочки, чтобы твои фото, голосовые и сообщения не пересылали братьям.")} <b>{isOn(h) ? _t("Изменить") : _t("Поставить галочки")} ›</b></span>
    </button>
  );
}

/** The switches themselves: in «Личные сообщения» of the profile and in the sheet opened by the hint. */
export function FwdHideBox({ sister }: { sister: boolean }) {
  const h = useFwdHide(sister);
  const [bad, setBad] = useState(false);
  if (!h?.sister) return null;
  const row = (k: 'media' | 'voice' | 'text', label: string) => (
    <label className="dm-tg"><span>{label}</span><input type="checkbox" checked={h[k]} onChange={async (e) => setBad(!(await fwdHideSet({ [k]: e.target.checked })))} /></label>
  );
  return (
    <div className="dm-grp fwd-box">
      <h4>{_t("Не пересылать братьям")}</h4>
      {row('media', _t("Мои фото, видео и файлы"))}
      {row('voice', _t("Мои голосовые"))}
      {row('text', _t("Мои сообщения и место на карте"))}
      <p className="dm-sub">{_t("Отмеченное нельзя переслать в личный чат с братом и в круг, где есть братья. Сёстрам пересылать можно. Снимок экрана и копирование текста приложение остановить не может.")}</p>
      {bad && <p className="dm-sub">{_t("Нет связи. Попробуй ещё раз")}</p>}
    </div>
  );
}

export function FwdHideSheet({ onClose }: { onClose: () => void }) {
  useLayer(true, onClose);
  return (
    <div className="soc-dim" onClick={(e) => { e.stopPropagation(); history.back(); }}>
      <div className="soc-sheet" role="dialog" aria-modal="true" aria-label={_t("Галочки для сестёр")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <div className="soc-sh-hd"><h3>{_t("Галочки для сестёр")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
        <FwdHideBox sister />
        <p className="soc-note">{_t("Они всегда здесь: Профиль → Личные сообщения.")}</p>
        <button type="button" className="pri-btn soc-go" onClick={() => history.back()}>{_t("Готово")}</button>
      </div>
    </div>
  );
}
