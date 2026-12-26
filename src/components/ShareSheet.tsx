// «Поделиться» (24.12.2026, Ильгиз; 26.12: the world first): «Всему миру» is already chosen, then my circles and personal
// chats, and only then other apps. A post written for circles stays in them: the sheet offers only those circles (it.only).
import { useEffect, useMemo, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj } from '../i18n';
import { cloudMe, ensureMe, isDm, myCircles, signupName } from '../cloud';
import { avatarUrl } from '../avatar';
import { dmReady, dmsCached, loadDms, type Dm } from '../dm';
import { sendCard, toast, upostNew, useSocReady, type ShareItem } from '../social';
import { upostHandOver, useUPostsReady } from '../userPosts';
import { myCc } from '../world';
import { useLayer } from '../layer';
import { ShareRow } from './ShareRow';
import { AudRow, audLabel, colorOf, useCircleSubs, WorldRow } from './Audience';

const SHOWN = 5;
interface Row { code: string; name: string; sub: string; color: string; url: string; dm: boolean }

export function ShareSheet({ it, onClose }: { it: ShareItem; onClose: () => void }) {
  useLayer(true, onClose);
  const soc = useSocReady(), ups = useUPostsReady();
  const [dms, setDms] = useState<Dm[]>(dmsCached);
  const [pick, setPick] = useState<string[]>([]);
  const [off, setOff] = useState(false); // the world is taken off
  const [all, setAll] = useState(false);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [pic, setPic] = useState('');
  const only = it.only;
  const canWorld = !only && !it.mine && soc && ups;
  const world = canWorld && !off;
  const circles = useMemo(() => myCircles().filter((c) => !isDm(c.code) && (!only || only.includes(c.code))), [only]);
  const subOf = useCircleSubs(circles.map((c) => c.code));
  useEffect(() => { let on = true; it.pic?.().then((u) => { if (on && u) setPic(u); }, () => {}); return () => { on = false; }; }, [it]);
  useEffect(() => {
    let on = true;
    if (!only) void dmReady().then((ok) => (ok ? loadDms() : null)).then((l) => { if (on && l) setDms(l); });
    return () => { on = false; };
  }, [only]);
  const rows: Row[] = [
    ...circles.map((c) => ({ code: c.code, name: c.title, sub: subOf(c.code), color: colorOf(c.code), url: '', dm: false })),
    ...(only ? [] : dms.filter((d) => !d.blocked && !d.hidden).map((d) => ({ code: d.code, name: d.name || _t("Чат"), sub: _t("личный чат"), color: d.color || colorOf(d.code), url: avatarUrl(d.avatar, d.color || '#2f7f7a', d.photo), dm: true }))),
  ];
  const shown = all || rows.length <= SHOWN + 1 ? rows : rows.slice(0, SHOWN);
  const flip = (c: string) => setPick((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
  const chosen = rows.filter((r) => pick.includes(r.code));
  /** '' = the post is made and Мухтасиб reads it, else why not. */
  const tellWorld = async (): Promise<string> => {
    if (!cloudMe()) await ensureMe(signupName()).catch(() => null);
    const r = await upostNew(words.trim(), [], true, [], { sh: { k: it.k, u: it.u, h: it.h.slice(0, 160), id: it.id }, cc: myCc() || undefined });
    if (r.r !== 'ok') return r.r === 'often' ? _t("На сегодня хватит: миру можно рассказать до 10 раз в день.") : r.r === 'muted' ? _t("Сейчас ты не можешь писать посты.") : r.r === 'link' ? _t("В словах для всего мира ссылки и ники нельзя.") : r.r === 'share' ? _t("Этот пост нельзя переслать дальше.") : _t("Нет связи. Попробуй ещё раз");
    const show = () => window.dispatchEvent(new Event('lm-uposts'));
    show();
    if (r.status === 'review' && r.id) void upostHandOver(r.id).then((v) => { show(); toast(v === 'ok' ? _t("Готово. Твой пост видит весь мир.") : _t("Пост ждёт проверки командой. После неё его увидит весь мир.")); });
    else setTimeout(() => toast(_t("Готово. Твой пост видит весь мир.")), 0);
    return '';
  };
  const send = async () => {
    if (busy || (!world && !chosen.length)) return;
    setBusy(true); setMsg('');
    const bad: string[] = [], why = new Set<string>(), done: string[] = [];
    if (world) { const e = await tellWorld(); if (e) why.add(e); else { done.push(_t("всему миру")); setOff(true); } }
    const miss = why.size > 0;
    for (const r of chosen) { const e = await sendCard(r.code, it, words); if (e) { bad.push(r.code); why.add(e); } else done.push(r.name); }
    setBusy(false);
    if (miss || bad.length) { setPick(bad); setMsg(`${done.length ? `${_t("Отправлено: {0}", done.join(', '))}. ` : ''}${[...why].join(' ')}`); return; }
    history.back();
    toast(world ? _t("Мухтасиб проверяет пост, обычно до минуты…") : _t("Отправлено: {0}", done.join(', ')));
  };
  return (
    <div className="soc-dim" onClick={() => history.back()}>
      <div className="soc-sheet" role="dialog" aria-modal="true" aria-label={_t("Поделиться")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <div className="soc-sh-hd"><h3>{_t("Поделиться")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
        <div className="soc-prev">
          {it.cover ? <i style={{ background: it.cover }} /> : pic ? <img src={pic} alt="" /> : null}
          <span><small>{it.from}</small><b>{it.h || _t("Пост")}</b></span>
        </div>
        {only && <p className="soc-note">{_t("Этот пост написан только для круга, поэтому дальше круга он не уходит.")}</p>}
        {canWorld && <>
          <p className="soc-lbl">{_t("Кому")}</p>
          <WorldRow on={world} sub={_t("увидят все мусульмане в приложении")} onFlip={() => setOff(!off)} />
        </>}
        <p className="soc-lbl">{canWorld ? _t("Или своим кругам") : _t("Внутри Living Muslim")}</p>
        <div className="soc-tos">
          {shown.map((r) => <AudRow key={r.code} on={pick.includes(r.code)} name={r.name} sub={r.sub} color={r.color} url={r.url} onFlip={() => flip(r.code)} />)}
          {shown.length < rows.length && <button type="button" className="soc-more" onClick={() => setAll(true)}>{_tj("Показать ещё {0}", rows.length - shown.length)}</button>}
          {!rows.length && <p className="soc-note">{_t("У тебя пока нет кругов и личных чатов. Создай круг, и сюда можно будет делиться одним нажатием.")}</p>}
        </div>
        {(rows.length > 0 || canWorld) && <>
          <input className="soc-words" value={words} maxLength={500} placeholder={_t("Добавь пару слов…")} aria-label={_t("Добавь пару слов…")} onChange={(e) => setWords(e.target.value)} />
          {msg && <p className="uo-msg" role="status">{msg}</p>}
          <button type="button" className="pri-btn soc-go" disabled={busy || (!world && !chosen.length)} onClick={() => void send()}>{busy ? _t("Отправляю…") : audLabel(world, chosen.filter((r) => !r.dm).map((r) => r.name), chosen.filter((r) => r.dm).map((r) => r.name))}</button>
        </>}
        {!only && it.url && <>
          <p className="soc-lbl">{_t("В другие приложения")}</p>
          <ShareRow text={`${it.h} ${it.url}`} url={it.url} compact />
        </>}
      </div>
    </div>
  );
}
