// «Поделиться» (24.12.2026, Ильгиз): first inside Living Muslim (my circles, personal chats, my own feed), then other apps.
// A post written for circles stays in them: the sheet offers only those circles (it.only).
import { useEffect, useMemo, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj, isEn } from '../i18n';
import { plural } from '../dates';
import { cloudMe, isDm, meRpc, myCircles } from '../cloud';
import { avatarUrl } from '../avatar';
import { dmReady, dmsCached, loadDms, type Dm } from '../dm';
import { sendCard, toast, upostNew, useSocReady, type ShareItem } from '../social';
import { useUPostsReady } from '../userPosts';
import { useLayer } from '../layer';
import { ShareRow } from './ShareRow';

const FEED = '*feed';
const SHOWN = 5;
const COLORS = ['#3a5c96', '#7a479c', '#2f7f7a', '#b07b22', '#b04f5a', '#1f7a4d'];
const colorOf = (s: string) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
interface Row { code: string; name: string; sub: string; color: string; url: string }

/** How many people are in my circles, by code; filled while the sheet is open. */
const counts = new Map<string, number>();

export function ShareSheet({ it, onClose }: { it: ShareItem; onClose: () => void }) {
  useLayer(true, onClose);
  const soc = useSocReady(), ups = useUPostsReady();
  const [dms, setDms] = useState<Dm[]>(dmsCached);
  const [, tick] = useState(0);
  const [pick, setPick] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [pic, setPic] = useState('');
  const only = it.only;
  const circles = useMemo(() => myCircles().filter((c) => !isDm(c.code) && (!only || only.includes(c.code))), [only]);
  useEffect(() => { let on = true; it.pic?.().then((u) => { if (on && u) setPic(u); }, () => {}); return () => { on = false; }; }, [it]);
  useEffect(() => {
    let on = true;
    if (!only) void dmReady().then((ok) => (ok ? loadDms() : null)).then((l) => { if (on && l) setDms(l); });
    void Promise.all(circles.filter((c) => !counts.has(c.code)).slice(0, 20).map((c) => meRpc<{ members?: unknown[] } | null>('lm_state', { p_code: c.code }).then((s) => { if (s?.members) { counts.set(c.code, s.members.length); if (on) tick((x) => x + 1); } }, () => {})));
    return () => { on = false; };
  }, [circles, only]);
  const rows: Row[] = [
    ...circles.map((c) => { const n = counts.get(c.code); return { code: c.code, name: c.title, sub: n === 1 ? _t("круг · пока только ты") : n ? _t("круг · {0}", `${n} ${isEn ? _t("человека") : plural(n, "человек", "человека", "человек")}`) : _t("твой круг"), color: colorOf(c.code), url: '' }; }),
    ...(only ? [] : dms.filter((d) => !d.blocked && !d.hidden).map((d) => ({ code: d.code, name: d.name || _t("Чат"), sub: _t("личный чат"), color: d.color || colorOf(d.code), url: avatarUrl(d.avatar, d.color || '#2f7f7a', d.photo) }))),
  ];
  const shown = all || rows.length <= SHOWN + 1 ? rows : rows.slice(0, SHOWN);
  const feed = !only && soc && ups && Boolean(cloudMe()) && circles.length > 0;
  const flip = (c: string) => setPick((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
  const send = async () => {
    if (busy || !pick.length) return;
    setBusy(true); setMsg('');
    const bad: string[] = [], why = new Set<string>(), done: string[] = [];
    for (const c of pick) {
      let e = '';
      if (c === FEED) {
        const r = await upostNew(words.trim(), circles.map((x) => x.code), false, [], { sh: { k: it.k, u: it.u, h: it.h.slice(0, 160), id: it.id } });
        e = r.r === 'ok' ? '' : r.r === 'often' ? _t("Не больше 3 постов в день. Следующий можно завтра.") : r.r === 'muted' ? _t("Сейчас ты не можешь писать посты.") : _t("Нет связи. Попробуй ещё раз");
        if (!e) window.dispatchEvent(new Event('lm-uposts'));
      } else e = await sendCard(c, it, words);
      if (e) { bad.push(c); why.add(e); } else done.push(c === FEED ? _t("моя лента") : rows.find((r) => r.code === c)?.name ?? '');
    }
    setBusy(false);
    if (bad.length) { setPick(bad); setMsg(`${done.length ? `${_t("Отправлено: {0}", done.join(', '))}. ` : ''}${[...why].join(' ')}`); return; }
    history.back();
    toast(_t("Отправлено: {0}", done.join(', ')));
  };
  const row = (r: Row) => (
    <button key={r.code} type="button" className="soc-to" role="checkbox" aria-checked={pick.includes(r.code)} onClick={() => flip(r.code)}>
      {r.url ? <img src={r.url} alt="" /> : <i style={{ background: r.color }}>{r.name.trim().charAt(0).toUpperCase()}</i>}
      <span><b>{r.name}</b><small>{r.sub}</small></span>
      <em>{pick.includes(r.code) && <Ic e="check" />}</em>
    </button>
  );
  return (
    <div className="soc-dim" onClick={() => history.back()}>
      <div className="soc-sheet" role="dialog" aria-modal="true" aria-label={_t("Поделиться")} onClick={(e) => e.stopPropagation()}>
        <i className="rx8-g" />
        <div className="soc-sh-hd"><h3>{_t("Поделиться")}</h3><button type="button" aria-label={_t("Закрыть")} onClick={() => history.back()}><Ic e="✕" /></button></div>
        <div className="soc-prev">
          {it.cover ? <i style={{ background: it.cover }} /> : pic ? <img src={pic} alt="" /> : null}
          <span><small>{it.from}</small><b>{it.h || _t("Пост")}</b></span>
        </div>
        <p className="soc-lbl">{_t("Внутри Living Muslim")}</p>
        {only && <p className="soc-note">{_t("Этот пост написан только для круга, поэтому дальше круга он не уходит.")}</p>}
        <div className="soc-tos">
          {shown.map(row)}
          {shown.length < rows.length && <button type="button" className="soc-more" onClick={() => setAll(true)}>{_tj("Показать ещё {0}", rows.length - shown.length)}</button>}
          {feed && row({ code: FEED, name: _t("В мою ленту"), sub: _t("постом, увидят мои круги"), color: '#b07b22', url: '' })}
          {!rows.length && <p className="soc-note">{_t("У тебя пока нет кругов и личных чатов. Создай круг, и сюда можно будет делиться одним нажатием.")}</p>}
        </div>
        {(rows.length > 0 || feed) && <>
          <input className="soc-words" value={words} maxLength={500} placeholder={_t("Добавь пару слов…")} aria-label={_t("Добавь пару слов…")} onChange={(e) => setWords(e.target.value)} />
          {msg && <p className="uo-msg" role="status">{msg}</p>}
          <button type="button" className="pri-btn soc-go" disabled={busy || !pick.length} onClick={() => void send()}>{busy ? _t("Отправляю…") : pick.length ? _tj("Отправить · {0}", pick.length) : _t("Выбери, куда отправить")}</button>
        </>}
        {!only && it.url && <>
          <p className="soc-lbl">{_t("В другие приложения")}</p>
          <ShareRow text={`${it.h} ${it.url}`} url={it.url} compact />
        </>}
      </div>
    </div>
  );
}
