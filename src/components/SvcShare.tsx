// One «Поделиться» sheet for every service on its own address (wave 1, mockup approved 04.12.2026), like the
// halal scanner's: what the friend will see, then WhatsApp, Telegram, the link, «Ещё», or the card as a picture.
// The picture is the same one WhatsApp shows under the link (api/_svc.js).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { isCloud } from '../cloud';
import { ensureRefCode, myRefCode, myRefName, refOn, setRefOn, syncRefName, withRef } from '../refLink';
import { track } from '../usage';
import { cardFrom, InShare, type InStep } from './InShare';

export type SvcKey = 'prayer' | 'qibla' | 'mosques' | 'zakat' | 'test' | 'quran' | 'azkar' | 'khutba' | 'courses' | 'course' | 'new' | 'food' | 'umrah' | 'basket' | 'books' | 'ramadan' | 'arabic' | 'english' | 'workout' | 'ask' | 'nikah' | 'halal' | 'services' | 'dua' | 'tibb' | 'jobs' | 'business' | 'namaz' | 'games';
/** What a link may lead to: also «Сира» (its own page) and /s/<id>, a service that lives only in the app. */
export type ShareKey = SvcKey | 'sira' | 's';
export type TestKey = 'umrah' | 'salah' | 'hard';

/** The path of a service: /prayer, /test/umrah, /quran/94/5, /course/<id>… (wave 2 adds the rest). */
export const svcPath = (s: ShareKey, k?: string) => `/${s === 'test' ? `test/${k ?? 'umrah'}` : k ? `${s}/${k}` : s}`;

/** The service's address on the main site (the friend may not have the app). */
export function svcUrl(s: ShareKey, k?: string, q?: Record<string, string>): string {
  const host = /^(www\.)?living-muslim\.(app|vercel\.app)$/.test(location.hostname) ? 'https://living-muslim.app' : location.origin;
  // r=s: opened from a shared link (the owner's «Сервисы» counts friends who came this way).
  const qs = `?${new URLSearchParams({ ...(q ?? {}), r: 's' })}`;
  return `${host}${LANG === 'en' && s !== 'sira' ? '/en' : ''}${svcPath(s, k)}${qs}`;
}

/** The picture of the game's page /games, the same one messengers show under its link. */
export const gamesPic = () => `/games-page/og-${LANG === 'en' ? 'en' : 'ru'}.jpg`;

/** The picture under the link, as a file to send. */
async function picture({ s, k, q, pic }: ShareSpec): Promise<File | null> {
  if (pic) {
    const g = await fetch(pic);
    return g.ok ? new File([await g.blob()], `living-muslim-${s === 's' ? k : s}.jpg`, { type: 'image/jpeg' }) : null;
  }
  const p = new URLSearchParams({ svc: 'img', s, ...(k ? { k } : {}), ...(LANG === 'en' ? { en: '1' } : {}), ...(q ?? {}) });
  const r = await fetch(`/api/hit?${p}`);
  if (!r.ok) return null;
  return new File([await r.blob()], `living-muslim-${s}${k ? `-${k.replace(/[^\w-]/g, '-')}` : ''}.png`, { type: 'image/png' });
}

/** The crescent and star (same mark as the halal scanner's). */
export const Moon = () => (
  <svg className="hs-moon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M15.5 3.2A9 9 0 1 0 20.8 15 7.2 7.2 0 1 1 15.5 3.2z" fill="currentColor" />
    <path d="M18 6.2l.9 1.9 2.1.3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2.1-.3z" fill="currentColor" />
  </svg>
);

export const ShareIc = () => (
  <svg className="hs-sic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
);

export interface ShareSpec {
  s: ShareKey;
  /** The part after the service: a test, «94/5» for an ayah, a course id. */
  k?: string;
  /** Extra address parameters (prayer: the place, so the preview shows its times). */
  q?: Record<string, string>;
  /** Small caps line on the card. */
  kick: string;
  /** The card's body (what the friend will see). */
  body: ReactNode;
  /** Left line of the card's foot. */
  foot: string;
  /** The message text; the link goes after it. */
  text: string;
  /** For the counter: which section. */
  sec: string;
  /** A title over the sheet («Поделиться аятом»). */
  head?: string;
  /** The picture of the page behind the link, instead of the green head of the card. */
  pic?: string;
  /** No «Отправить картинкой» (the page has no picture of its own). */
  noPic?: boolean;
  /** The page behind the link does not show who sent it: only the count is promised. */
  noName?: boolean;
  /** Not for my own circles and chats: those people are in the app already (an invite to the app itself). */
  noIn?: boolean;
  /** A link of its own instead of the service's address (an invite to a circle). */
  url?: string;
  /** Worship (azkar, Quran, umrah, fasting, zakat…): ask about the intention first (Nasim's rule, 05.12.2026). */
  niyyah?: boolean;
}

/** «Проверь намерение»: a soft pause before sharing anything about worship, so it does not turn into showing off. */
export function Niyyah({ onGo, onStop, sec }: { onGo: () => void; onStop: () => void; sec: string }) {
  return (
    <>
      <div className="dim hs-dim" onClick={onStop} />
      <div className="sheet hs-sheet ny-sheet" role="dialog" aria-modal="true" aria-label={_t("Проверь намерение")}>
        <span className="em-grab" aria-hidden="true" />
        <div className="ny-box">
          <span className="ny-ic" aria-hidden="true">🤍</span>
          <b>{_t("Прежде чем отправить, спроси себя: для чего?")}</b>
          <p>{_t("Чтобы напомнить и позвать к благому, или чтобы другие увидели, что я делаю?")}</p>
          <small>{_t("«Деяния оцениваются по намерениям» (аль-Бухари, Муслим)")}</small>
        </div>
        <button type="button" className="pri-btn" onClick={() => { track(sec, 'niyyah_go'); onGo(); }}>{_t("Хочу напомнить и позвать")}</button>
        <button type="button" className="ghost-btn" onClick={() => { track(sec, 'niyyah_stop'); onStop(); }}>{_t("Оставлю между мной и Аллахом")}</button>
        <p className="fp-note">{_t("В приглашении не будет, сколько и что именно ты сделал. Только приглашение.")}</p>
      </div>
    </>
  );
}

/** The button that opens the sheet. */
export function ShareBtn({ spec, label, ghost, cls, aria }: { spec: ShareSpec; label?: string; ghost?: boolean; cls?: string; aria?: string }) {
  const [open, setOpen] = useState<false | 'ny' | true>(false);
  return (
    <>
      <button type="button" className={cls ?? (ghost ? 'ghost-btn sv-sharebtn' : 'pri-btn sv-sharebtn')} aria-label={aria} onClick={(e) => { e.stopPropagation(); track(spec.sec, 'share_open'); setOpen(spec.niyyah ? 'ny' : true); }}>
        <ShareIc />{label ?? _t("Поделиться")}
      </button>
      {open === 'ny' && <Niyyah sec={spec.sec} onGo={() => setOpen(true)} onStop={() => setOpen(false)} />}
      {open === true && <SvcShare spec={spec} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SvcShare({ spec, onClose }: { spec: ShareSpec; onClose: () => void }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [inn, setInn] = useState<InStep>('');
  const box = useRef<HTMLDivElement>(null);
  // Личная ссылка: «Подписать моим именем» (the code goes in the link as ?f=…, the name is shown on the friend's side)
  const [on, setOn] = useState(refOn());
  const [code, setCode] = useState(myRefCode());
  const [nm, setNm] = useState(myRefName());
  const [nmIn, setNmIn] = useState('');
  useEffect(() => { if (on && !code && nm) void ensureRefCode(nm).then((c) => c && setCode(c)); }, [on, nm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (on && code && nm) void syncRefName(nm); }, [on, code, nm]);
  const url = withRef(spec.url ?? svcUrl(spec.s, spec.k, spec.q), on ? code : null);
  const short = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '');
  const text = spec.text;
  const enc = encodeURIComponent;
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean };
  const open = (href: string, how: string) => { track(spec.sec, `share_${how}`); window.open(href, '_blank', 'noopener'); };
  const copy = async () => {
    track(spec.sec, 'share_link');
    try { await navigator.clipboard.writeText(`${text} ${url}`); setMsg(_t("Ссылка и текст скопированы. Вставь их в любой чат.")); }
    catch { setMsg(url); }
  };
  const more = async () => { track(spec.sec, 'share_more'); try { await nav.share!({ title: 'Living Muslim', text, url }); } catch { /* closed */ } };
  const asPicture = async () => {
    track(spec.sec, 'share_image');
    setBusy(true); setMsg('');
    try {
      const f = await picture(spec);
      if (!f) throw new Error('img');
      if ('share' in navigator && nav.canShare?.({ files: [f] })) { try { await nav.share({ files: [f], text: `${text} ${url}` }); } catch { /* closed */ } }
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        setMsg(_t("Картинка сохранена. Отправь её из галереи."));
      }
    } catch { setMsg(_t("Не получилось сделать картинку. Проверь интернет или отправь ссылкой.")); }
    setBusy(false);
  };
  return (
    <>
      <div className="dim hs-dim" onClick={onClose} />
      <div className="sheet hs-sheet" role="dialog" aria-modal="true" aria-label={_t("Поделиться")}>
        <span className="em-grab" aria-hidden="true" />
        <div className="shi-prev" hidden={inn === 'all'}>
        {spec.head && <b className="sv-sh-h">{spec.head}</b>}
        <small className="fd-lbl">{_t("Так увидит друг")}</small>
        <div className="hs-pcard" ref={box}>
          {spec.pic ? <img className="hs-pc-pic" src={spec.pic} alt="" width={1200} height={630} /> : <div className="hs-pc-hd"><span><Moon />{spec.kick}</span><b>Living Muslim</b></div>}
          <div className="hs-pc-bd sv-pc-bd">{spec.body}</div>
          <div className="hs-pc-ft"><span>{spec.foot}</span><span>{short}</span></div>
        </div>
        </div>
        {!spec.noIn && <InShare card={() => cardFrom(box.current, spec.kick, spec.foot)} foot={spec.foot} url={spec.url ?? svcUrl(spec.s, spec.k, spec.q)} sec={spec.sec} step={inn} onStep={setInn} onSent={onClose} />}
        {!inn && <>
        {!spec.noIn && isCloud && <small className="fd-lbl">{_t("В другие приложения")}</small>}
        {isCloud && (
          <div className="rf-row">
            <label className="rf-chk"><input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setRefOn(e.target.checked); track(spec.sec, e.target.checked ? 'ref_on' : 'ref_off'); }} />
              <span><b>{spec.noName ? _t("Посчитать, сколько людей пришло") : _t("Подписать моим именем")}</b><small>{spec.noName ? _t("Ты увидишь только число в «Твои ссылки»") : nm ? _tj("Друг увидит «{0} советует», а ты, сколько людей пришло", nm.split(' ')[0]) : _t("Друг увидит, кто советует, а ты, сколько людей пришло")}</small></span></label>
            {on && !nm && (
              <div className="rf-name"><input value={nmIn} maxLength={40} placeholder={_t("Твоё имя")} onChange={(e) => setNmIn(e.target.value)} />
                <button type="button" className="link-btn" disabled={nmIn.trim().length < 2} onClick={() => setNm(nmIn.trim())}>{_t("Готово")}</button></div>
            )}
          </div>
        )}
        <div className="hs-apps">
          <button type="button" onClick={() => open(`https://wa.me/?text=${enc(`${text} ${url}`)}`, 'wa')}><i className="wa">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" /></svg>
          </i>WhatsApp</button>
          <button type="button" onClick={() => open(`https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`, 'tg')}><i className="tg">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.4 4.3 18.3 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.5 12.9 2 11.5c-1-.3-1-1 .2-1.5l17.9-6.9c.8-.3 1.6.2 1.3 1.2Z" /></svg>
          </i>Telegram</button>
          <button type="button" onClick={copy}><i className="ln">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></svg>
          </i>{_t("Ссылка")}</button>
          {'share' in navigator && <button type="button" onClick={more}><i className="mo">•••</i>{_t("Ещё")}</button>}
        </div>
        {!spec.noPic && <button type="button" className="ghost-btn" disabled={busy} onClick={asPicture}>{busy ? _t("Готовлю картинку…") : _t("Отправить картинкой")}</button>}
        {msg && <p className="hs-note" role="status">{msg}</p>}
        <p className="fp-note">{_t("Друг откроет ссылку без входа и без приложения.")}</p>
        </>}
      </div>
    </>
  );
}
