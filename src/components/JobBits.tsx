// Small parts of «Работа» that its screens share (JobsPage.tsx, JobFirms.tsx).
import { useEffect, useRef, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { failText, type Fail, type JobsMine } from '../jobs';
import { listen, sttAvailable, type Listening } from '../speech';
import { signInUrl } from '../auth';
import { openSignIn } from '../emailAsk';
import { copyText } from '../sentMark';

/** Line icons, 24×24. */
const P: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', two: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM17 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM2 20c0-4 2-6 6-6s6 2 6 6M16 15c4 0 6 2 6 5',
  doc: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', save: 'M6 3h12v18l-6-5-6 5z', mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', ask: 'M4 5h16v11H10l-5 4v-4H4zM9.500 9a2.500 2.500 0 1 1 3 2.400V13', pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', dn: 'M6 9l6 6 6-6', back: 'M15 5l-7 7 7 7', paste: 'M8 4h8v4H8zM6 6H5v15h14V6h-1M9 12h6M9 16h6',
};
export const Li = ({ k, s = 20 }: { k: string; s?: number }) => <svg className="jb-li" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k]} /></svg>;

export function ago(at: number): string {
  const d = Math.floor((Date.now() - at * 1000) / 864e5);
  return d < 1 ? _t("сегодня") : d === 1 ? _t("вчера") : _tj("{0} дн. назад", d);
}
export function Chips({ l, on, tap, label }: { l: [string, string][]; on: (k: string) => boolean; tap: (k: string) => void; label: string }) {
  return <div className="jb-qr" role="group" aria-label={label}>{l.map(([k, n]) => <button key={k} type="button" aria-pressed={on(k)} onClick={() => tap(k)}>{n}</button>)}</div>;
}

/** A field that can be spoken into. */
export function Say2({ v, set, rows = 3, ph, label, lang }: { v: string; set: (s: string) => void; rows?: number; ph: string; label: string; lang?: string }) {
  const [rec, setRec] = useState<Listening | null>(null);
  const [no, setNo] = useState(false);
  const live = useRef<Listening | null>(null), put = useRef(set);
  put.current = set;
  useEffect(() => () => live.current?.abort(), []);
  const talk = () => {
    if (rec) { rec.stop(); return; }
    const base = v ? `${v.trimEnd()} ` : '';
    const x = listen(lang ?? (LANG === 'en' ? 'en-US' : 'ru-RU'), (s) => put.current(base + s), (s, e) => { live.current = null; setRec(null); if (e) setNo(true); else if (s) put.current((base + s).trim()); });
    live.current = x; setRec(x); setNo(false);
  };
  return (
    <div className="jb-say">
      {rows > 1 ? <textarea rows={rows} maxLength={6000} value={v} placeholder={rec ? _t("Слушаю… говори") : ph} aria-label={label} onChange={(e) => set(e.target.value)} />
        : <input type="text" maxLength={200} value={v} placeholder={rec ? _t("Слушаю… говори") : ph} aria-label={label} onChange={(e) => set(e.target.value)} />}
      {sttAvailable() && <button type="button" className={rec ? 'on' : ''} aria-label={rec ? _t("Остановить запись") : _t("Сказать голосом")} onClick={talk}><Li k="mic" /></button>}
      {no && <small>{_t("Нет доступа к микрофону.")}</small>}
    </div>
  );
}

export const Oops = ({ f }: { f: Fail }) => <p className="jb-note" role="alert">{failText(f)}{f === 'signin' && <> <a href={signInUrl} onClick={openSignIn}>{_t("Войти")}</a></>}</p>;
export const LaterPaid = () => <p className="tb-tiny">{_t("Помощник с письмами станет платным. Пока бесплатно, потому что идёт развитие. Поиск работы бесплатен всегда.")}</p>;
export function Copy({ text, cls = 'jb-green', what }: { text: string; cls?: string; /** for a screen reader: what is copied */ what?: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className={cls} aria-label={what && !ok ? `${_t("Скопировать")}: ${what}` : undefined} onClick={() => { void copyText(text).then((y) => { setOk(Boolean(y)); setTimeout(() => setOk(false), 2500); }); }}>{ok ? _t("Скопировано ✓") : _t("Скопировать")}</button>;
}

export function Me({ m, up }: { m: JobsMine; up: (p: Partial<JobsMine>) => void }) {
  return (
    <>
      <div className="tb-lbl">{_t("Расскажи о себе")}</div>
      <Say2 rows={5} v={m.me} set={(me) => up({ me })} ph={_t("Например: 6 лет сантехник, делал отопление в домах, есть права B, говорю по-русски и немного по-английски")} label={_t("Расскажи о себе")} />
      <p className="tb-tiny">{_t("Помощник берёт только то, что здесь написано, и ничего не придумывает. Текст хранится на этом телефоне.")}</p>
    </>
  );
}
