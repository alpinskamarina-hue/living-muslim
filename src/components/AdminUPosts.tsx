// Штаб → «Решить»: posts of people for everyone and posts with reports (06.12.2026, supabase/user-posts.sql).
// The owner: «Опубликовать» (for all), «Только его кругам», «Убрать». Reported: «Вернуть» / «Удалить».
// The note of the model (api/_upost.js) says in one line what may be doubtful.
import { useEffect, useState } from 'react';
import { upostDecide, upostAdminPhoto, type UPost, type UPostAdmin } from '../userPosts';
import { socDecide, type PostShare, type SocAdmin } from '../social';
import { PostExtras } from './PostFiles';

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
};

function Pic({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { upostAdminPhoto(id).then(setSrc); }, [id]);
  return src ? <img className="upa-img" src={src} alt="" /> : null;
}

export function UPostDecision({ x, reload }: { x: UPostAdmin; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const review = x.status === 'review';
  const act = async (a: 'ok' | 'circles' | 'del' | 'show') => {
    if (a === 'del' && !confirm('Убрать пост совсем? Его не увидит никто, и автор тоже.')) return;
    setBusy(true);
    try { if (!(await upostDecide(x.id, a))) alert('Не получилось. Обнови страницу.'); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); reload();
  };
  const who = x.who === 'sisters' ? ' · увидят только сёстры' : '';
  return (
    <div className="kt-dr upa">
      <div className="kt-hd">
        <span className="upa-by"><i style={{ background: x.color || '#2f7f7a' }}>{(x.by || '?').charAt(0).toUpperCase()}</i><b>{x.by || 'Участник'}</b><small>{x.n > 1 ? `постов: ${x.n}` : 'первый пост'}</small></span>
        <span className="kt-tm">{ago(x.at)}</span>
      </div>
      <p className="upa-what">{review ? `Хочет показать всему миру${who}. Его круги уже видят.` : `Жалоб: ${x.reports}${x.hidden ? ', пост скрыт до твоего решения' : ''}.`}</p>
      <div className="kt-prev">{x.t && <p><b>Статья: {x.t}</b></p>}<p>{x.body}</p>{x.photo && <Pic id={x.id} />}
        <PostExtras p={{ id: x.id, files: x.files, link: x.link, sh: x.sh as PostShare | null } as UPost} onChange={() => {}} />
        {x.poll && <p>Опрос: {x.poll.join(' · ')}</p>}</div>
      {x.ai ? <p className={`upa-ai ${/^ок\b|^чисто|^всё в порядке/i.test(x.ai) ? 'ok' : ''}`}>{x.ai}</p> : <p className="upa-ai wait">ИИ ещё смотрит пост…</p>}
      <div className="kt-acts">
        {review ? <>
          <button type="button" className="p" disabled={busy} onClick={() => act('ok')}>Опубликовать</button>
          <button type="button" disabled={busy} onClick={() => act('circles')}>Только его кругам</button>
          <button type="button" disabled={busy} onClick={() => act('del')}>Убрать</button>
        </> : <>
          <button type="button" className="p" disabled={busy} onClick={() => act('show')}>Вернуть</button>
          <button type="button" disabled={busy} onClick={() => act('del')}>Удалить</button>
        </>}
      </div>
    </div>
  );
}

export function upostCards(list: UPostAdmin[] | null, reload: () => void) {
  return (list ?? []).map((x) => ({
    key: `up${x.id}`, tag: (x.status === 'review' ? ['пост людей', 'post'] : ['жалоба', 'bug']) as [string, string], rank: x.hidden ? 2 : 4,
    node: <UPostDecision x={x} reload={reload} />,
  }));
}

/** A comment Мухтасиб was not sure about, or one with reports (24.12.2026, supabase/post-social.sql). */
function CommentDecision({ x, reload }: { x: SocAdmin; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const review = x.status === 'review';
  const act = async (a: 'ok' | 'del' | 'show') => {
    setBusy(true);
    try { if (!(await socDecide(x.id, a))) alert('Не получилось. Обнови страницу.'); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); reload();
  };
  return (
    <div className="kt-dr upa">
      <div className="kt-hd">
        <span className="upa-by"><i style={{ background: x.color || '#2f7f7a' }}>{(x.by || '?').charAt(0).toUpperCase()}</i><b>{x.by || 'Участник'}</b><small>комментарий</small></span>
        <span className="kt-tm">{ago(x.at)}</span>
      </div>
      <p className="upa-what">{review ? 'Комментарий под постом для всех. Пока его видит только автор.' : `Жалоб: ${x.reports}${x.hidden ? ', комментарий скрыт до твоего решения' : ''}.`}</p>
      <div className="kt-prev"><p>{x.body}</p></div>
      {x.post && <p className="upa-what">К посту: {x.post}</p>}
      {x.ai && <p className="upa-ai">{x.ai}</p>}
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy} onClick={() => act(review ? 'ok' : 'show')}>{review ? 'Показать всем' : 'Вернуть'}</button>
        <button type="button" disabled={busy} onClick={() => act('del')}>Удалить</button>
      </div>
    </div>
  );
}
export function socCards(list: SocAdmin[] | null, reload: () => void) {
  return (list ?? []).map((x) => ({
    key: `sc${x.id}`, tag: (x.status === 'review' ? ['комментарий', 'post'] : ['жалоба', 'bug']) as [string, string], rank: x.hidden ? 2 : 4,
    node: <CommentDecision x={x} reload={reload} />,
  }));
}
