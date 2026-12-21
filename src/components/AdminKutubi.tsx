import { useState } from 'react';
import { KB_LIC, KB_SRC, kbMb, kbWaiting, kutubiAct, kutubiOp, type KbBook, type KbCfg, type KutubiState } from '../kutubi';

export interface KbCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Books that wait for the owner, for «Решить». */
export function kutubiCards(s: KutubiState | null, reload: () => void): KbCard[] {
  if (!s?.cfg?.hired) return [];
  return kbWaiting(s).slice(0, 12).map((b) => ({ key: `kb${b.id}`, tag: ['книга', 'q'] as [string, string], rank: 5, node: <BookCard b={b} reload={reload} /> }));
}
/** What he did by himself in the last day, for «Сделали сами». */
export function kutubiDone(s: KutubiState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const day = (s.books ?? []).filter((b) => b.status === 'ok' && b.shelf === 'all' && b.src !== 'tg' && Date.parse(b.created) > Date.now() - 86400000);
  return day.length ? [`Кутуби поставил на полку для всех: ${day.map((b) => `«${b.title}»`).join(', ')}`] : [];
}

export const errText = (r: { error?: string; text?: string }) =>
  r.text || (r.error === 'nosecret' ? 'На сервере нет PUSH_SECRET.' : r.error === 'owner' ? 'Это может только владелец.' : r.error === 'net' ? 'Нет связи.' : `Не получилось: ${r.error}`);

function Cover({ b }: { b: Pick<KbBook, 'title' | 'genre'> }) {
  return <span className={`ktb-cover g-${b.genre}`}>{(b.title || '?').slice(0, 22)}</span>;
}

/** One book: what it is, its rights and the buttons its rights allow. */
export function BookCard({ b, reload }: { b: KbBook; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  const act = async (a: 'mine' | 'all' | 'off' | 'back', perm = false) => {
    setBusy(a); setMsg('');
    try {
      const r = await kutubiAct(b.id, a, perm);
      if (r.r === 'lic') setMsg('Для всех только свободная книга или с разрешением издателя.');
      else if (r.r === 'pirate') setMsg('Пиратскую книгу для всех ставить нельзя.');
      else reload();
    } catch { setMsg('Не сохранилось. Проверь интернет.'); }
    setBusy('');
  };
  const find = async () => {
    setBusy('find'); setMsg('');
    const r = await kutubiOp<{ books?: KbBook[]; say?: string }>({ act: 'find', q: [b.title, b.author].filter(Boolean).join(' '), n: 2 });
    setBusy('');
    if (r.error) { setMsg(errText(r)); return; }
    setMsg(r.books?.length ? `Нашёл свободных: ${r.books.length}. Они ниже в списке.` : r.say || 'Свободного варианта не нашёл.');
    reload();
  };
  const [lic, tone] = KB_LIC[b.lic];
  return (
    <div className="ktb-book">
      <Cover b={b} />
      <div className="ktb-b">
        <b className="ktb-t">{b.title || 'Без названия'}</b>
        <small>{[b.author, b.year].filter(Boolean).join(', ') || 'автор не указан'} · {b.src === 'tg' ? `Telegram${b.tg?.title ? `: «${b.tg.title}»` : ''}` : KB_SRC[b.src]}{b.file?.kind ? ` · ${b.file.kind.toUpperCase()} ${kbMb(b.file.size)}` : ''}</small>
        {b.about && <p>{b.about}</p>}
        <span className={`ktb-lic ${tone}`}>{lic}{b.lic_why ? `: ${b.lic_why}` : ''}</span>
        {b.status === 'wait' && (
          <div className="ktb-acts">
            {b.lic === 'free' && <button type="button" className="p" disabled={!!busy} onClick={() => act('all')}>Для всех</button>}
            <button type="button" className={b.lic === 'free' ? '' : 'p'} disabled={!!busy} onClick={() => act('mine')}>Только мне</button>
            {b.lic === 'ask' && <button type="button" disabled={!!busy} onClick={find}>{busy === 'find' ? 'Ищу…' : 'Найти свободный'}</button>}
            {b.lic === 'ask' && !sure && <button type="button" disabled={!!busy} onClick={() => setSure(true)}>Есть разрешение</button>}
            <button type="button" className="n" disabled={!!busy} onClick={() => act('off')}>Отклонить</button>
          </div>
        )}
        {sure && b.status === 'wait' && (
          <div className="bs-warn">Ставлю для всех, только если у нас есть письменное разрешение издателя или автора. <div className="ktb-acts"><button type="button" className="p" onClick={() => act('all', true)}>Да, разрешение есть</button><button type="button" className="n" onClick={() => setSure(false)}>Отмена</button></div></div>
        )}
        {b.status === 'ok' && (
          <div className="ktb-acts">
            <span className="ktb-on">{b.shelf === 'all' ? '✓ на полке для всех' : '✓ только у тебя'}</span>
            {b.file?.url && <a className="link-btn" href={b.file.url} target="_blank" rel="noreferrer">Файл</a>}
            {b.link && <a className="link-btn" href={b.link} target="_blank" rel="noreferrer">Источник</a>}
            <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('back')}>Убрать с полки</button>
          </div>
        )}
        {b.status === 'off' && <div className="ktb-acts"><span className="ktb-off">✕ отклонена</span><button type="button" className="link-btn" disabled={!!busy} onClick={() => act('back')}>Вернуть</button></div>}
        {msg && <p className="tiny" role="status">{msg}</p>}
      </div>
    </div>
  );
}

/** The trust rows of «Правила» (OwnerHQ Rules). */
export function kutubiRules(c: KbCfg, set: (p: KbCfg) => Promise<unknown>) {
  return [
    { label: 'Свободная книга из библиотеки → полка «Для всех»', value: c.trust?.lib ?? 'report', opts: [['ask', 'Спрашивать'], ['report', 'Сам с отчётом'], ['self', 'Сам']] as [string, string][], set: async (v: string) => { await set({ trust: { ...(c.trust || {}), lib: v as 'ask' | 'report' | 'self' } }); }, note: 'Только книги без авторских прав из Викитеки, Internet Archive и Project Gutenberg.' },
    { label: 'Книга из Telegram', fixed: 'Всегда спрашивать: «Только мне», «Для всех» или «Отклонить»' },
    { label: 'Платная книга или права неясны', fixed: 'Только тебе или для всех после твоего «Есть разрешение»' },
    { label: 'Пересказ глав', fixed: 'В «Книгах» как раньше: «С пересказом ИИ» при добавлении на полку' },
  ];
}
