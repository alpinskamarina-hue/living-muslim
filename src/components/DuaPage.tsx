// «Дуа на каждый случай» (SEO step 2.1, mockup approved 06.12.2026, /mnt/project-files/seo-guides/):
// /dua lists about 90 duas by section with a search, /dua/<slug> shows one: Arabic, transliteration, meaning, source.
// Texts live in src/duas.js; the server writes the same into the page for search (api/_svc.js duaText).
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { DUAS, DUA, DUA_CATS, DUA_PATH, duaShort } from '../duas';
import { hasVoice, hush, speak, ttsAvailable } from '../speech';
import { track } from '../usage';
import { ShareBtn } from './SvcShare';
import { IcT } from './LIcon';

const pre = () => (LANG === 'en' ? '/en' : '');
const en = () => LANG === 'en';
const L = (x: [string, string]) => (en() ? x[1] : x[0]);
const catName = (k: string) => { const c = DUA_CATS.find((x) => x[0] === k); return c ? (en() ? c[3] : c[2]) : k; };

export const isDua = (k?: string) => !k || !!DUA[k];
export const duaLead = (k?: string) => (k && DUA[k] ? _t("Текст на арабском, транскрипция, перевод и источник.") : _t("Около 90 дуа по разделам: арабский, транскрипция, перевод и источник."));

/** Inside the app the same links open in place; on the site they are ordinary pages. */
type Pick = (slug: string) => void;
const go = (slug: string, onPick?: Pick) => (onPick ? (e: MouseEvent) => { e.preventDefault(); onPick(slug); } : undefined);

/** «Дуа» inside the app («Сервисы» → «Намаз и Коран», 24.12.2026): the /dua page without leaving the app. */
export function DuaApp({ back, onExit, onAzkar }: { back: string; onExit: () => void; onAzkar: () => void }) {
  const [slug, setSlug] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  /** Where the list was, to come back to the same place. */
  const y = useRef(0);
  const open = (s: string) => { if (!slug) y.current = window.scrollY; setCat(DUA[s].cat); setSlug(s); };
  useEffect(() => { window.scrollTo(0, slug ? 0 : y.current); }, [slug]);
  return (
    <div className="page du-app">
      <button type="button" className="link-btn pro-back" onClick={() => (slug ? setSlug(null) : onExit())}><IcT t={slug ? _t("← Все дуа") : back} /></button>
      {slug ? <DuaBody key={slug} slug={slug} onPick={open} /> : <DuaHomeBody onPick={open} startCat={cat} onAzkar={onAzkar} />}
    </div>
  );
}

export function DuaHomeBody({ onPick, startCat, onAzkar }: { onPick?: Pick; startCat?: string | null; onAzkar?: () => void } = {}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(() => (onPick ? startCat ?? null : typeof location !== 'undefined' && location.hash.slice(1)) || null);
  useEffect(() => { track('dua', 'home'); }, []);
  const f = q.trim().toLowerCase();
  // «тревога» must find «при тревоге»: the last vowel of a longer Russian word is left out. The section's name counts too («дорога»).
  const stem = f.length > 4 ? f.replace(/[аяоеиыуюьй]$/, '') : f;
  const found = f.length < 2 ? [] : DUAS.filter((d) => [d.t[0], d.t[1], d.tr[0], d.tr[1], d.m[0], d.m[1], catName(d.cat)].some((s) => s.toLowerCase().includes(stem))).slice(0, 30);
  return (
    <>
      <h1 className="rmc-h1">{_t("Дуа на каждый случай")}</h1>
      <input className="ct-find" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={_t("Найти: «перед едой», «дорога», «тревога»…")} aria-label={_t("Найти дуа")} />
      {f.length >= 2 && (found.length
        ? <div className="h-card du-list">{found.map((d) => <a key={d.slug} href={`${pre()}${DUA_PATH}/${d.slug}`} onClick={go(d.slug, onPick)}><b>{duaShort(d, en())}</b><small>{catName(d.cat)}</small></a>)}</div>
        : <p className="tiny">{_t("Ничего не нашлось. Попробуй другое слово.")}</p>)}
      {!f && DUA_CATS.map(([k, ic, ru, enN]) => {
        const list = DUAS.filter((d) => d.cat === k);
        const on = open === k;
        return (
          <div key={k} id={k} className="h-card du-cat">
            <button type="button" className="du-cat-h" aria-expanded={on} onClick={() => { setOpen(on ? null : k); if (!on) track('dua', `cat_${k}`); }}>
              <i aria-hidden="true">{ic}</i>
              <span><b>{en() ? enN : ru}</b><small>{list.slice(0, 3).map((d) => duaShort(d, en()).toLowerCase()).join(', ')}</small></span>
              <em aria-hidden="true">{on ? '⌃' : '›'}</em>
            </button>
            {/* The links stay in the page when closed, for readers without scripts and for search. */}
            <div className="du-list" hidden={!on}>{list.map((d) => <a key={d.slug} href={`${pre()}${DUA_PATH}/${d.slug}`} onClick={go(d.slug, onPick)}><b>{duaShort(d, en())}</b></a>)}</div>
          </div>
        );
      })}
      <a className="ghost-btn sv-link" href={`${pre()}/azkar`} onClick={onAzkar ? (e) => { e.preventDefault(); onAzkar(); } : undefined}>{_t("Утренние и вечерние азкары ›")}</a>
      <p className="tiny">{_t("Тексты из «Крепости мусульманина» и Корана, с номерами хадисов. Перевод передаёт смысл.")}</p>
    </>
  );
}

export function DuaBody({ slug, onPick }: { slug: string; onPick?: Pick }) {
  const d = DUA[slug];
  const [voice, setVoice] = useState<boolean | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { track('dua', 'one'); }, [slug]);
  useEffect(() => {
    if (!ttsAvailable()) { setVoice(false); return undefined; }
    const check = () => setVoice(hasVoice('ar'));
    check();
    try { speechSynthesis.addEventListener('voiceschanged', check); } catch { /* */ }
    return () => { try { speechSynthesis.removeEventListener('voiceschanged', check); } catch { /* */ } hush(); };
  }, []);
  const play = () => {
    if (playing) { hush(); setPlaying(false); return; }
    track('dua', 'listen'); setPlaying(true);
    void speak(d.ar.replace(/\([^)]*\)/g, ''), true, 'ar-SA').finally(() => setPlaying(false));
  };
  const more = DUAS.filter((x) => x.cat === d.cat && x.slug !== d.slug);
  const title = L(d.t);
  return (
    <>
      {!onPick && <nav className="rmc-crumb" aria-label={_t("Навигация")}><a href={`${pre()}${DUA_PATH}`}>{_t("Дуа")}</a> › <a href={`${pre()}${DUA_PATH}#${d.cat}`}>{catName(d.cat)}</a> › <b>{duaShort(d, en())}</b></nav>}
      <h1 className="rmc-h1">{title}</h1>
      <div className="h-card du-card">
        <p className={`ar-txt du-ar${d.ar.length > 180 ? ' sm' : ''}`} lang="ar" dir="rtl">{d.ar}</p>
        <p className="du-tr">{L(d.tr)}</p>
        <p className="du-m">{L(d.m)}</p>
        <p className="du-src">{_tj("Источник: {0}", L(d.src))}</p>
      </div>
      {d.note && <p className="h-card du-note">{L(d.note)}</p>}
      {voice && <button type="button" className="ghost-btn du-play" onClick={play}>{playing ? _t("■ Остановить") : _t("▶ Послушать произношение")}</button>}
      <ShareBtn ghost spec={{ s: 'dua', k: d.slug, kick: _t("Дуа"), body: <p className="ar-txt sm" dir="rtl">{d.ar}</p>, foot: duaShort(d, en()), text: `${title}: ${L(d.tr)}`, sec: 'dua', noPic: true }} />
      {more.length > 0 && <>
        <h2 className="ct-h">{_tj("Ещё: {0}", catName(d.cat).toLowerCase())}</h2>
        <div className="ct-chips">{more.map((x) => <a key={x.slug} href={`${pre()}${DUA_PATH}/${x.slug}`} onClick={go(x.slug, onPick)}>{duaShort(x, en())}</a>)}</div>
      </>}
      {!onPick && <a className="link-btn ct-all" href={`${pre()}${DUA_PATH}`}>{_t("Все дуа")}</a>}
    </>
  );
}
