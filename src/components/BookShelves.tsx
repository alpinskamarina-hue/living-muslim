// «Книги»: поиск, «Для кого», полки по темам, карточка книги (09.12.2026, mockup /mnt/project-files/books-shelves
// approved by Ильгиз). The books of «Библиотека Living Muslim» come from Кутуби (supabase/kutubi.sql lm_books_lib) with
// «для кого» (aud) and a theme (topic); the owner also sees his own shelf «От Кутуби · только тебе».
// 27.12.2026 (mockup /mnt/project-files/books-shelf-v2 approved): «Кому» and «О чём» are one filter under one search, they work
// together, and the books are a grid. The same day (mockup books-shelf-v3 approved): «books first» — covers are in BookCover.tsx,
// «Кому» and «О чём» open in FilterSheet. The search looks at titles, authors, descriptions and themes, and inside the text of the books on the phone.
import { useEffect, useRef, useState } from 'react';
import type { BookMeta } from '../types';
import { getFile } from '../idb';
import { loadPdf, searchBook, type Hit } from '../bookFile';
import { KB_AGES, KB_AUD, KB_TOPIC, KB_TOPICS, kbMb, type KbAge, type KbAud, type KbTopic, type LibBook } from '../kutubi';
import { _t, _tj, isEn } from '../i18n';
import { Cover } from './BookCover';
import { ShareRow } from './ShareRow';
import { plural } from '../dates';
import { track } from '../usage';

export type AudChip = 'all' | 'sisters' | 'family' | 'kids';
export const AUD_CHIPS: [AudChip, () => string][] = [['all', () => _t("Всем")], ['sisters', () => _t("Сёстрам")], ['family', () => _t("Семье")], ['kids', () => _t("Детям")]];
/** A title as a match key: no file extension, «_» and «-» as spaces, no «(1)». */
export const bookKey = (s?: string) => norm((s || '').replace(/\.(pdf|epub|txt)$/i, '').replace(/[_]+/g, ' ').replace(/\(\d+\)/g, '').replace(/\s+[—–-]\s+/g, ' ').replace(/[.,:;!?]+/g, ' '));
export const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[«»"'‘’`]/g, '').replace(/\s+/g, ' ').trim();
const topicOf = (t?: string): KbTopic | null => (t && (KB_TOPICS as string[]).includes(t) ? (t as KbTopic) : null);
export const topicName = (t?: string) => { const k = topicOf(t); return k ? _t(KB_TOPIC[k]) : ''; };
/** The short name of a theme for the filter. */
export const topicChip = (t: KbTopic) => (t === 'sira' ? _t("Сира") : _t(KB_TOPIC[t]));
const audName = (a: string) => (a in KB_AUD ? _t(KB_AUD[a as KbAud]) : a);

/** Does a book belong to the chip «Для кого»? «Супругам 18+» is never with children. */
export function audOk(aud: readonly string[] | undefined, chip: AudChip): boolean {
  const a = aud ?? [];
  if (chip === 'all') return true;
  if (chip === 'sisters') return a.includes('sisters');
  if (chip === 'family') return a.includes('parents') || a.includes('spouses');
  return a.includes('kids') && !a.includes('spouses');
}
export const ageOk = (b: { age?: string }, age: KbAge | '') => !age || !b.age || b.age === age;
/** Words a book is found by. */
export const libHay = (b: { title: string; author?: string; about?: string; topic?: string; aud?: readonly string[] }) =>
  norm([b.title, b.author, b.about, topicName(b.topic), ...(b.aud ?? []).map(audName)].filter(Boolean).join(' '));

export function Tags({ aud, topic }: { aud?: readonly string[]; topic?: string }) {
  const a = aud ?? [];
  return (
    <span className="bks-tags">
      {(a.length ? a : ['']).map((x) => <i key={x || 'all'} className={x === 'spouses' ? 'adult' : ''}>{x ? audName(x) : _t("Всем")}</i>)}
      {topicName(topic) && <i className="t">{topicName(topic)}</i>}
    </span>
  );
}

/** A found book: a tap opens it (its card), the button on the right adds it to my shelf. */
export function LibRow({ b, onOpen, onAdd, own, busy }: { b: LibBook; onOpen: () => void; onAdd: () => void; own?: boolean; busy?: boolean }) {
  return (
    <div className="bks-row">
      <button type="button" className="bks-rm" onClick={onOpen}>
        <Cover title={b.title} topic={b.topic} small />
        <span className="bks-rt">
          <b>{b.title}</b>
          <small>{[b.author, topicName(b.topic)].filter(Boolean).join(' · ') || b.kind?.toUpperCase()}</small>
          {own && <small>{_t("🔒 только тебе")}</small>}
        </span>
      </button>
      <button type="button" className="bks-plus" disabled={busy} onClick={onAdd} aria-label={_tj("Добавить «{0}» на полку", b.title)}>+</button>
    </div>
  );
}

/** A shelf of covers that scrolls sideways. */
export function Shelf({ title, n, onAll, children }: { title: string; n?: number; onAll?: () => void; children: React.ReactNode }) {
  return (
    <div className="bks-shelf">
      <div className="bks-sh"><b>{title}</b>{n != null && <em>{n}</em>}{onAll && <button type="button" className="link-btn" onClick={onAll}>{_t("Все ›")}</button>}</div>
      <div className="bks-line">{children}</div>
    </div>
  );
}

/** The card of a library book: what it is, for whom, «На полку», similar books. */
/** The link to a book of the shelf «Для всех»: opens its card (with a preview of the book in messengers). */
// A library book's link keeps its own preview (title, author), so it opens /books/app, not the landing at /books.
export const bookLink = (id: number) => `https://living-muslim.app${isEn ? '/en' : ''}/books/app?b=${id}`;

export function LibCard({ b, all, onShelf, busy, pct, onPick, onRead, onOther, onClose }: {
  b: LibBook & { own?: boolean }; all: LibBook[]; onShelf: boolean; busy: boolean; pct: number | null;
  onPick: () => void; onRead: () => void; onOther: (b: LibBook) => void; onClose: () => void;
}) {
  const like = all.filter((x) => x.id !== b.id && x.topic && x.topic === b.topic).slice(0, 8);
  const [share, setShare] = useState(false);
  useEffect(() => setShare(false), [b.id]);
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet bks-card" role="dialog" aria-label={b.title}>
        <div className="grab" />
        <Cover title={b.title} author={b.author} topic={b.topic} big ok={onShelf} />
        <div className="bks-ch">
          <b className="bks-ttl">{b.title}</b>
          <small>{[b.author, topicName(b.topic), b.year].filter(Boolean).join(' · ')}</small>
          {(b.aud?.length ?? 0) > 0 && <Tags aud={b.aud} />}
          <small>{[b.kind?.toUpperCase(), kbMb(b.size)].filter(Boolean).join(' · ')}</small>
        </div>
        {b.about && <p className="bks-about">{b.about}</p>}
        {onShelf
          ? <button type="button" className="pri-btn" onClick={onRead}>{_t("📖 Читать")}</button>
          : <button type="button" className="pri-btn" disabled={busy} onClick={onPick}>{pct != null ? (pct < 100 ? _tj("⏳ Скачиваю… {0}%", pct) : _t("✓ Скачано")) : _t("+ На полку")}</button>}
        {!b.own && (share
          ? <div className="bks-share"><ShareRow text={_tj("📖 «{0}»{1}. Читать бесплатно в Living Muslim:", b.title, b.author ? ` — ${b.author}` : '')} url={bookLink(b.id)} /></div>
          : <button type="button" className="ghost-btn bks-sh-btn" onClick={() => { setShare(true); track('books', 'lib_share'); }}>{_t("📤 Поделиться книгой")}</button>)}
        {like.length > 0 && (
          <Shelf title={_t("Похожие")}>
            {like.map((x) => <button type="button" key={x.id} className="bks-it" aria-label={x.title} onClick={() => onOther(x)}><Cover title={x.title} author={x.author} topic={x.topic} /></button>)}
          </Shelf>
        )}
      </div>
    </>
  );
}

/** «Что показать»: for whom and about what, together, with the number of books. The shelf behind follows every tap. */
export function FilterSheet({ chip, age, theme, themes, total, n, onChip, onAge, onTheme, onReset, onClose }: {
  chip: AudChip; age: KbAge | ''; theme: KbTopic | ''; themes: [KbTopic, number][]; total: number; n: number;
  onChip: (c: AudChip) => void; onAge: (a: KbAge | '') => void; onTheme: (t: KbTopic | '') => void; onReset: () => void; onClose: () => void;
}) {
  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className="sheet bks-fs" role="dialog" aria-label={_t("Что показать")}>
        <div className="grab" />
        <div className="bks-fh"><b>{_t("Что показать")}</b><button type="button" className="link-btn" onClick={onReset}>{_t("Сбросить")}</button></div>
        <div className="bks-flt" role="group" aria-label={isEn ? 'For' : _t("Кому")}>
          <span className="bks-fl">{isEn ? 'For' : _t("Кому")}</span>
          <div className="bks-chips">{AUD_CHIPS.map(([k, name]) => <button type="button" key={k} aria-pressed={chip === k} onClick={() => onChip(k)}>{name()}</button>)}</div>
          {chip === 'kids' && <div className="bks-chips sm">{KB_AGES.map((a) => <button type="button" key={a} aria-pressed={age === a} onClick={() => onAge(age === a ? '' : a)}>{_tj("{0} лет", a.replace('-', '–'))}</button>)}</div>}
        </div>
        {themes.length > 0 && (
          <div className="bks-flt" role="group" aria-label={isEn ? 'About' : _t("О чём")}>
            <span className="bks-fl">{isEn ? 'About' : _t("О чём")}</span>
            <div className="bks-chips">
              <button type="button" aria-pressed={!theme} onClick={() => onTheme('')}>{_t("Всё")} <i>{total}</i></button>
              {themes.map(([t, c]) => <button type="button" key={t} aria-pressed={theme === t} onClick={() => onTheme(theme === t ? '' : t)}>{topicChip(t)} <i>{c}</i></button>)}
            </div>
          </div>
        )}
        <button type="button" className="pri-btn" onClick={onClose}>{n ? _tj("Показать {0} {1}", n, plural(n, _t("книгу"), _t("книги"), _t("книг"))) : _t("Здесь пока нет книг.")}</button>
      </div>
    </>
  );
}

export interface TextHit { book: BookMeta; hit: Hit }
/** Search inside the text of the books on this phone, by itself after a pause in typing (one by one, PDFs are slow). */
export function TextSearch({ q, books, onOpen }: { q: string; books: BookMeta[]; onOpen: (b: BookMeta, page: number) => void }) {
  const [hits, setHits] = useState<TextHit[]>([]);
  const [st, setSt] = useState<'' | 'run' | 'done'>('');
  const list = useRef(books);
  list.current = books;
  const word = q.trim();
  useEffect(() => {
    setHits([]); setSt('');
    if (word.length < 3 || !list.current.length) return;
    let off = false; // this search is over: another word, or the screen is closed
    const run = async () => {
      setSt('run');
      const out: TextHit[] = [];
      for (const b of list.current.slice(0, 30)) {
        if (off) return;
        try {
          const blob = await getFile(b.id);
          if (!blob || off) continue;
          let found: Hit[] = [];
          if (b.kind === 'pdf') {
            const pdfjs = await loadPdf();
            const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
            try { found = await searchBook({ doc }, word, () => {}, () => off, 1); } finally { void doc.destroy(); }
          } else found = await searchBook({ text: await blob.text() }, word, () => {}, () => off, 1);
          if (off) return;
          if (found.length) { out.push({ book: b, hit: found[0] }); setHits([...out]); }
        } catch { /* a broken file: skip */ }
      }
      if (!off) setSt('done');
    };
    const t = setTimeout(() => void run(), 900);
    return () => { off = true; clearTimeout(t); };
  }, [word]);
  if (word.length < 3 || !books.length) return null;
  return (
    <>
      {hits.length > 0 && <p className="bks-cnt"><b>{_t("В тексте моих книг")}</b><em>{hits.length}</em></p>}
      {hits.map((h) => (
        <button type="button" key={h.book.id} className="bks-row" onClick={() => onOpen(h.book, h.hit.page)}>
          <Cover title={h.book.title} topic={h.book.topic} small ok />
          <span className="bks-rt">
            <b>{h.book.title}</b>
            <small className="bks-note">«…{h.hit.before.slice(-40)}<mark>{h.hit.match}</mark>{h.hit.after.slice(0, 40)}» · {_tj("стр. {0}", h.hit.page)}</small>
          </span>
        </button>
      ))}
      {st === 'run' && <p className="q-msg" aria-live="polite">{_t("Ищу в тексте твоих книг…")}</p>}
      {st === 'done' && !hits.length && <p className="q-msg">{_t("В тексте твоих книг не нашёл.")}</p>}
    </>
  );
}

export { KB_AGES };
