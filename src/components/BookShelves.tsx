// «Книги»: поиск, «Для кого», полки по темам, карточка книги (09.12.2026, mockup /mnt/project-files/books-shelves
// approved by Ильгиз). The books of «Библиотека Living Muslim» come from Кутуби (supabase/kutubi.sql lm_books_lib) with
// «для кого» (aud) and a theme (topic); the owner also sees his own shelf «От Кутуби · только тебе».
// The search looks at titles, authors, descriptions and themes, and on request inside the text of the books on the phone.
import { useEffect, useRef, useState } from 'react';
import type { BookMeta } from '../types';
import { getFile } from '../idb';
import { loadPdf, searchBook, type Hit } from '../bookFile';
import { KB_AGES, KB_AUD, KB_TOPIC, KB_TOPIC_C, KB_TOPICS, kbMb, type KbAge, type KbAud, type KbTopic, type LibBook } from '../kutubi';
import { _t, _tj, isEn } from '../i18n';
import { ShareRow } from './ShareRow';
import { track } from '../usage';

export type AudChip = 'all' | 'sisters' | 'family' | 'kids';
export const AUD_CHIPS: [AudChip, () => string][] = [['all', () => _t("Все")], ['sisters', () => _t("Сёстрам")], ['family', () => _t("Семье")], ['kids', () => _t("Детям")]];
/** A title as a match key: no file extension, «_» and «-» as spaces, no «(1)». */
export const bookKey = (s?: string) => norm((s || '').replace(/\.(pdf|epub|txt)$/i, '').replace(/[_]+/g, ' ').replace(/\(\d+\)/g, '').replace(/\s+[—–-]\s+/g, ' ').replace(/[.,:;!?]+/g, ' '));
export const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[«»"'‘’`]/g, '').replace(/\s+/g, ' ').trim();
const topicOf = (t?: string): KbTopic | null => (t && (KB_TOPICS as string[]).includes(t) ? (t as KbTopic) : null);
export const topicName = (t?: string) => { const k = topicOf(t); return k ? _t(KB_TOPIC[k]) : ''; };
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

/** A book cover: the theme's colour and the title, like a real spine. */
export function Cover({ title, topic, ok, big, small }: { title: string; topic?: string; ok?: boolean; big?: boolean; small?: boolean }) {
  const t = topicOf(topic);
  return (
    <span className={`bkc${big ? ' big' : small ? ' sm' : ''}`} style={{ background: t ? KB_TOPIC_C[t] : undefined }}>
      <span className="bkc-t">{title.replace(/\.(pdf|epub|txt)$/i, '').slice(0, big ? 60 : 40)}</span>
      {ok && <i className="bkc-ok" aria-label={_t("Книга загружена")}>✓✓</i>}
    </span>
  );
}

export function Tags({ aud, topic }: { aud?: readonly string[]; topic?: string }) {
  const a = aud ?? [];
  return (
    <span className="bks-tags">
      {(a.length ? a : ['']).map((x) => <i key={x || 'all'} className={x === 'spouses' ? 'adult' : ''}>{x ? audName(x) : _t("Всем")}</i>)}
      {topicName(topic) && <i className="t">{topicName(topic)}</i>}
    </span>
  );
}

/** A row of a list (search, «Для кого», a theme). */
export function LibRow({ b, onOpen, note, own }: { b: LibBook; onOpen: () => void; note?: string; own?: boolean }) {
  return (
    <button type="button" className="bks-row" onClick={onOpen}>
      <Cover title={b.title} topic={b.topic} small />
      <span className="bks-rt">
        <b>{b.title}</b>
        <small>{[b.author, b.kind?.toUpperCase()].filter(Boolean).join(' · ')}</small>
        {note && <small className="bks-note">{note}</small>}
        {own && <span className="bk-tag">{_t("🔒 Только тебе")}</span>}
        <Tags aud={b.aud} topic={b.topic} />
      </span>
    </button>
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
        <div className="bks-ch">
          <Cover title={b.title} topic={b.topic} big ok={onShelf} />
          <div>
            <b className="bks-ttl">{b.title}</b>
            {b.author && <small>{b.author}</small>}
            <Tags aud={b.aud} topic={b.topic} />
            <small>{[b.kind?.toUpperCase(), kbMb(b.size), b.year].filter(Boolean).join(' · ')}</small>
          </div>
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
            {like.map((x) => <button type="button" key={x.id} className="bks-it" onClick={() => onOther(x)}><Cover title={x.title} topic={x.topic} /><b>{x.title}</b></button>)}
          </Shelf>
        )}
      </div>
    </>
  );
}

export interface TextHit { book: BookMeta; hit: Hit; n: number }
/** Search inside the text of the books on this phone (one by one, PDFs are slow): the first hits of each book. */
export function TextSearch({ q, books, onOpen }: { q: string; books: BookMeta[]; onOpen: (b: BookMeta, page: number) => void }) {
  const [hits, setHits] = useState<TextHit[] | null>(null);
  const [doing, setDoing] = useState('');
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  useEffect(() => { stop.current = true; setHits(null); setDoing(''); }, [q]);
  const run = async () => {
    stop.current = false;
    const out: TextHit[] = [];
    setHits([]);
    for (const b of books.slice(0, 30)) {
      if (stop.current) return;
      setDoing(b.title);
      try {
        const blob = await getFile(b.id);
        if (!blob) continue;
        let found: Hit[] = [];
        if (b.kind === 'pdf') {
          const pdfjs = await loadPdf();
          const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
          found = await searchBook({ doc }, q, () => {}, () => stop.current, 3);
          void doc.destroy();
        } else found = await searchBook({ text: await blob.text() }, q, () => {}, () => stop.current, 3);
        if (found.length) { out.push({ book: b, hit: found[0], n: found.length }); setHits([...out]); }
      } catch { /* a broken file: skip */ }
    }
    setDoing('');
  };
  if (q.trim().length < 3 || !books.length) return null;
  if (hits == null) return <button type="button" className="link-btn bks-deep" onClick={() => void run()}>{_tj("🔎 Искать «{0}» в тексте моих книг", q.trim())}</button>;
  return (
    <>
      {doing && <p className="q-msg">{_tj("Ищу в «{0}»…", doing)}</p>}
      {hits.map((h) => (
        <button type="button" key={h.book.id} className="bks-row" onClick={() => onOpen(h.book, h.hit.page)}>
          <Cover title={h.book.title} topic={h.book.topic} small ok />
          <span className="bks-rt">
            <b>{h.book.title}</b>
            <small className="bks-note">«…{h.hit.before.slice(-40)}<mark>{h.hit.match}</mark>{h.hit.after.slice(0, 40)}» · {_tj("стр. {0}", h.hit.page)}</small>
          </span>
        </button>
      ))}
      {!doing && !hits.length && <p className="q-msg">{_t("В тексте твоих книг не нашёл.")}</p>}
    </>
  );
}

export { KB_AGES };
