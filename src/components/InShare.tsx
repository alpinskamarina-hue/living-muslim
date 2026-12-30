// «В Living Muslim» in «Поделиться» of the services (28.12.2026, Ильгиз): my circles and personal chats stand before
// WhatsApp and Telegram. Up to five at once, with my own words; a card with «Открыть» comes into the chat.
// 30.12.2026 (Ильгиз): «Всему миру» stands first, a post in «Мир» with the card of the service (src/tellWorld.ts).
import { useEffect, useState } from 'react';
import { Ic } from './LIcon';
import { _t, _tj } from '../i18n';
import { cloudMe, isCloud, isDm, myCircles } from '../cloud';
import { avatarUrl } from '../avatar';
import { dmReady, dmsCached, loadDms, type Dm } from '../dm';
import { FWD_CHATS } from '../forward';
import { snapGet } from '../snap';
import { toast, useSocReady } from '../social';
import { useUPostsReady } from '../userPosts';
import { tellSvc, worldLink } from '../tellWorld';
import { sendSvc, type SvcCard } from '../svcCard';
import { track } from '../usage';
import { AudRow, audLabel, colorOf, useCircleSubs, WorldRow } from './Audience';

const TOP = 5;
interface Row { code: string; name: string; dm: boolean; color: string; url: string }
/** Under a face there is room for one word: «Бизнес · Мойка» is «Мойка» there. */
const short = (r: Row) => (r.dm ? r.name : r.name.split(' · ').slice(1).join(' · ') || r.name).trim();
/** '' = the row of faces, 'pick' = somebody is chosen, 'all' = the whole list. */
export type InStep = '' | 'pick' | 'all';

/** What the card says, read from the preview above («Так увидит друг»). */
export function cardFrom(box: HTMLElement | null, kick: string, foot: string): SvcCard {
  const t = (q: string) => box?.querySelector(q)?.textContent?.trim() ?? '';
  const o = [...(box?.querySelectorAll('.sv-pc-times > span') ?? [])].map((x) => [...x.children].map((y) => y.textContent).join(' '));
  return { n: kick, h: t('.sv-pc-h') || foot, a: o.length ? undefined : t('.hs-pc-bd > small'), o };
}

export function InShare({ card, foot: under, url, sec, step, onStep, onSent }: { card: () => SvcCard; /** what the service is, when the card tells about my place */ foot: string; url: string; sec: string; step: InStep; onStep: (s: InStep) => void; onSent: () => void }) {
  const me = isCloud ? cloudMe() : null;
  const [dms, setDms] = useState<Dm[]>(dmsCached);
  const [pick, setPick] = useState<string[]>([]);
  const [world, setWorld] = useState(false);
  const soc = useSocReady(), ups = useUPostsReady();
  const [q, setQ] = useState('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!me) return;
    let on = true;
    void dmReady().then((ok) => (ok ? loadDms() : null)).then((l) => { if (on) { if (l) setDms(l); setReady(true); } }, () => { if (on) setReady(true); });
    return () => { on = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dmCodes = new Set(dms.map((d) => d.code));
  const circles = me ? myCircles().filter((c) => !isDm(c.code) && !dmCodes.has(c.code)) : [];
  const subOf = useCircleSubs(step === 'all' ? circles.map((c) => c.code) : []);
  // a visitor of a service's own page: as before, only other apps
  if (!isCloud || (!me && /\b(hp|sira)-on\b/.test(document.body.className))) return null;
  const last = snapGet<Record<string, { last?: { id: number } | null }>>('rows') ?? {};
  const at = (r: Row) => last[r.code]?.last?.id ?? 0;
  const all: Row[] = [
    ...circles.map((c) => ({ code: c.code, name: c.title, dm: false, color: colorOf(c.code), url: '' })),
    ...(me ? dms : []).filter((d) => !d.blocked && !d.hidden).map((d) => ({ code: d.code, name: d.name || _t("Чат"), dm: true, color: d.color || colorOf(d.code), url: avatarUrl(d.avatar, d.color || '#2f7f7a', d.photo) })),
  ];
  const canWorld = soc && ups && Boolean(worldLink(url));
  const chosen = all.filter((r) => pick.includes(r.code));
  // nothing known about the last messages on this phone: a circle, a person, a circle…
  const turn = new Map<string, number>([false, true].flatMap((dm) => all.filter((r) => r.dm === dm).map((r, i) => [r.code, i * 2 + +dm] as [string, number])));
  const near = [...all].sort((a, b) => at(b) - at(a) || turn.get(a.code)! - turn.get(b.code)!).slice(0, all.length > TOP + 1 ? TOP : TOP + 1);
  const top = [...chosen.filter((r) => !near.includes(r)), ...near].slice(0, Math.max(near.length, chosen.length));
  const flip = (code: string) => {
    setMsg('');
    if (!pick.includes(code) && pick.length >= FWD_CHATS) { setMsg(_t("За один раз можно выбрать до 5 чатов.")); return; }
    const l = pick.includes(code) ? pick.filter((x) => x !== code) : [...pick, code];
    setPick(l);
    if (step !== 'all') onStep(l.length || world ? 'pick' : '');
  };
  const flipWorld = () => { setMsg(''); setWorld(!world); onStep(!world || pick.length ? 'pick' : ''); };
  const some = world || chosen.length > 0;
  const send = async () => {
    if (busy || !some) return;
    setBusy(true); setMsg('');
    const c = card(), done: string[] = [], bad: string[] = [], why: string[] = [];
    let told = false;
    if (world) {
      const e = await tellSvc(c, under, url, words, (t) => { if (!toast(t)) setMsg(t); });
      if (e) why.push(e); else { told = true; setWorld(false); track(sec, 'share_world'); }
    }
    for (const r of chosen) { const e = await sendSvc(r.code, c, url, words); if (e) { bad.push(r.code); why.push(`${r.name}: ${e}`); } else done.push(short(r)); }
    if (done.length) track(sec, 'share_in');
    setBusy(false); setPick(bad);
    const said = [done.length ? _t("Отправлено: {0}", done.join(', ')) : '', told ? _t("Мухтасиб проверяет пост, обычно до минуты…") : ''].filter(Boolean).join('. ');
    if (why.length) { setMsg([said && `${said.replace(/…$/, '')}.`, ...why].filter(Boolean).join(' ')); return; }
    setWords(''); setQ(''); onStep('');
    if (toast(said)) onSent(); else setMsg(said);
  };
  const foot = <>
    {some && <input className="soc-words shi-w" value={words} maxLength={500} placeholder={_t("Добавь пару слов…")} aria-label={_t("Добавь пару слов…")} onChange={(e) => setWords(e.target.value)} />}
    {msg && <p className="hs-note" role="status">{msg}</p>}
    {some && <button type="button" className="pri-btn shi-go" disabled={busy} onClick={() => void send()}>{busy ? _t("Отправляю…") : world ? audLabel(true, chosen.filter((r) => !r.dm).map((r) => r.name), chosen.filter((r) => r.dm).map((r) => r.name)) : _tj("Отправить · {0}", chosen.length)}</button>}
  </>;
  if (step === 'all') {
    const s = q.trim().toLowerCase(), found = s ? all.filter((r) => r.name.toLowerCase().includes(s)) : all;
    return (
      <div className="shi-all">
        <div className="shi-hd"><button type="button" aria-label={_t("Назад")} onClick={() => onStep(some ? 'pick' : '')}><Ic e="←" /></button><b>{_t("Кому отправить")}</b></div>
        <input className="soc-words shi-w" type="search" value={q} placeholder={_t("Найти чат или круг")} aria-label={_t("Найти чат или круг")} onChange={(e) => setQ(e.target.value)} />
        {([[_t("Круги"), found.filter((r) => !r.dm)], [_t("Личные чаты"), found.filter((r) => r.dm)]] as [string, Row[]][]).map(([t, rows]) => rows.length > 0 && (
          <div key={t} role="group" aria-label={t}>
            <small className="fd-lbl">{t}</small>
            {rows.map((r) => <AudRow key={r.code} on={pick.includes(r.code)} name={r.name} sub={r.dm ? _t("личный чат") : subOf(r.code)} color={r.color} url={r.url} onFlip={() => flip(r.code)} />)}
          </div>
        ))}
        {!found.length && <p className="fp-note">{_t("Ничего не нашлось.")}</p>}
        <div className="shi-foot">{foot}</div>
      </div>
    );
  }
  return (
    <>
      <small className="fd-lbl">{_t("В Living Muslim")}</small>
      {canWorld && <WorldRow on={world} sub={_t("увидят все мусульмане в приложении")} onFlip={flipWorld} />}
      {all.length > 0 ? (
        <div className="shi-row">
          {top.map((r) => {
            const on = pick.includes(r.code);
            return (
              <button key={r.code} type="button" className="shi-p" role="checkbox" aria-checked={on} aria-label={`${r.name}, ${r.dm ? _t("личный чат") : _t("Круг").toLowerCase()}`} onClick={() => flip(r.code)}>
                <i style={r.url ? undefined : { background: r.color }}>{r.url ? <img src={r.url} alt="" /> : short(r).charAt(0).toUpperCase()}{on && <em><Ic e="check" /></em>}</i>
                <b>{short(r)}</b><small>{r.dm ? _t("личный чат") : _t("Круг").toLowerCase()}</small>
              </button>
            );
          })}
          {all.length > top.length && <button type="button" className="shi-p" onClick={() => { setMsg(''); onStep('all'); }}><i className="shi-more">•••</i><b>{_t("Все {0}", '').trim()}</b><small>{_t("чаты")}</small></button>}
        </div>
      ) : (!me || ready) && (
        <div className="shi-none"><span>{_t("Создай круг для семьи или друзей, и сюда можно будет делиться одним нажатием.")}</span>
          <button type="button" onClick={() => { location.href = '/app/?tab=circle'; }}>{_t("Создать круг")}</button></div>
      )}
      {foot}
    </>
  );
}
