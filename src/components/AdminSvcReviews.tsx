// Штаб → «Отзывы о сервисах» and the same cards in «Решить» (28.12.2026, src/svcReviews.ts, supabase/svc-reviews.sql).
// Мухтасиб shows ordinary reviews by himself and writes drafts of answers; the owner publishes an answer or decides on a
// doubtful text. Hiding asks for the reason: a bad mark alone is never one.
import { useEffect, useState } from 'react';
import { rvAnswer, rvDoubt, svcReviewAct, svcReviewsAdmin, whenText, type AdminSvcReview } from '../svcReviews';
import { ik } from './Services';
import { SvcIcon } from './SvcIcon';
import { Stars } from './SvcReviews';

const NAME: Record<string, string> = {
  prayer: 'Время намаза', qibla: 'Кибла', mosques: 'Мечети рядом', azkar: 'Азкары', dua: 'Дуа', tibb: 'Медицина Пророка ﷺ', jobs: 'Работа', business: 'Исламский бизнес', quran: 'Коран', tasbih: 'Тасбих', khutba: 'Перевод хутбы',
  ramadan: 'Рамадан', umrah: 'Умра', sadaqa: 'Садака', zakat: 'Закят', safar: 'Сафар', arabic: 'Арабский', english: 'Английский', videos: 'Курсы', books: 'Книги с ИИ',
  mentor: 'Наставник', new: 'Новый путь', tests: 'Тесты', sira: 'Сира', nikah: 'Никах', basket: 'Корзина', halal: 'Халяль-сканер', games: 'Детские игры',
  food: 'Питание', workout: 'Тренировки', quit: 'Хочу оставить', focus: 'Фокус-таймер',
};
const WHY: [string, string][] = [['abuse', 'Брань'], ['ads', 'Реклама'], ['private', 'Чужие данные']];

export function SvcReviewCard({ x, reload }: { x: AdminSvcReview; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [hide, setHide] = useState(false);
  const [t, setT] = useState(x.answer || x.draft);
  const act = async (a: 'show' | 'hide' | 'answer' | 'skip', text = '') => {
    setBusy(true);
    try { if (!(await svcReviewAct(x.id, a, text))) alert('Не получилось. Обнови страницу.'); } catch { alert('Нет связи. Попробуй ещё раз.'); }
    setBusy(false); setEdit(false); setHide(false); reload();
  };
  const doubt = x.status === 'doubt', hid = x.status === 'hid';
  return (
    <div className="rv-ad" data-rv={x.id}>
      <div className="svt-mh"><SvcIcon k={ik(x.svc)} size={34} /><span><b>{NAME[x.svc] ?? x.svc}</b><small>{x.who ? `@${x.who}` : 'без ника'} · {whenText(x.at)}</small></span></div>
      <Stars v={x.stars} />
      {x.body && <p>{x.body}</p>}
      {doubt && <div className="rv-warn"><b>Мухтасиб:</b> {x.note || 'не успел прочитать'}. Пока скрыт{x.reports ? `, жалоб: ${x.reports}` : ''}.</div>}
      {hid && <div className="rv-warn">Скрыт: {(WHY.find(([k]) => k === x.why)?.[1] ?? 'спорный').toLowerCase()}. Автор видит причину.</div>}
      {x.status === 'review' && <div className="rv-warn">Мухтасиб сейчас читает.</div>}
      {x.status === 'ok' && x.body && <div className="rv-okd">✓ {x.note === 'owner' ? 'Ты разрешил показать' : 'Мухтасиб принял'}, отзыв видят все</div>}
      {edit ? <textarea className="rv-ta" aria-label="Ответ" maxLength={600} value={t} onChange={(e) => setT(e.target.value)} />
        : (x.answer || x.draft) && <div className="rv-ans"><b>{x.answer ? 'Ответ Living Muslim' : 'Черновик ответа'}</b>{x.answer || x.draft}</div>}
      {hide && <p className="tiny">За что скрыть? Плохая оценка сама по себе не причина.</p>}
      <div className="kt-acts">
        {hide ? <>{WHY.map(([k, n]) => <button key={k} type="button" disabled={busy} onClick={() => act('hide', k)}>{n}</button>)}<button type="button" onClick={() => setHide(false)}>Отмена</button></>
          : edit ? <><button type="button" className="p" disabled={busy || (!t.trim() && !x.answer)} onClick={() => act('answer', t.trim())}>{t.trim() ? 'Опубликовать' : 'Убрать ответ'}</button><button type="button" onClick={() => setEdit(false)}>Отмена</button></>
          : doubt ? <><button type="button" className="p" disabled={busy} onClick={() => setHide(true)}>Оставить скрытым</button><button type="button" disabled={busy} onClick={() => act('show')}>Показать</button></>
          : hid ? <button type="button" disabled={busy} onClick={() => act('show')}>Показать</button>
          : x.draft && !x.answer ? <><button type="button" className="p" disabled={busy} onClick={() => act('answer', x.draft)}>Опубликовать</button><button type="button" onClick={() => setEdit(true)}>Изменить</button><button type="button" disabled={busy} onClick={() => act('skip')}>Не отвечать</button></>
          : x.body && x.status === 'ok' ? <><button type="button" onClick={() => setEdit(true)}>{x.answer ? 'Изменить ответ' : 'Ответить'}</button><button type="button" onClick={() => setHide(true)}>Скрыть</button></> : null}
      </div>
    </div>
  );
}

export function svcReviewCards(list: AdminSvcReview[] | null, reload: () => void) {
  return [
    ...rvDoubt(list).map((x) => ({ key: `svr${x.id}`, tag: ['спорный отзыв', 'bug'] as [string, string], rank: 4, node: <SvcReviewCard x={x} reload={reload} /> })),
    ...rvAnswer(list).map((x) => ({ key: `svr${x.id}`, tag: ['отзыв', 'q'] as [string, string], rank: 6, node: <SvcReviewCard x={x} reload={reload} /> })),
  ];
}

export function AdminSvcReviews() {
  const [l, setL] = useState<AdminSvcReview[] | null>(null);
  const [err, setErr] = useState(false);
  const [view, setView] = useState<'ans' | 'doubt' | 'all' | null>(null);
  const load = () => { svcReviewsAdmin().then((x) => { setL(x ?? []); setErr(false); }).catch(() => setErr(true)); };
  useEffect(load, []);
  if (err && !l) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={load}>Ещё раз</button></p>;
  if (!l) return <p className="tiny">Загружаю…</p>;
  const ans = rvAnswer(l), doubt = rvDoubt(l);
  const v = view ?? (ans.length ? 'ans' : doubt.length ? 'doubt' : 'all');
  const shown = v === 'ans' ? ans : v === 'doubt' ? doubt : l;
  return (
    <div className="rv-admin">
      <div className="svs-seg" role="tablist">
        {([['ans', `Ответить${ans.length ? ` · ${ans.length}` : ''}`], ['doubt', `Спорные${doubt.length ? ` · ${doubt.length}` : ''}`], ['all', 'Все']] as const).map(([k, n]) => (
          <button key={k} type="button" role="tab" aria-selected={v === k} className={v === k ? 'on' : ''} onClick={() => setView(k)}>{n}</button>
        ))}
      </div>
      {!shown.length && <p className="hq-empty">{v === 'all' ? 'Отзывов пока нет.' : 'Здесь пусто: ничего не ждёт твоего решения.'}</p>}
      {shown.map((x) => <SvcReviewCard key={`${x.id}${x.at}${x.status}${x.answer}${x.draft}`} x={x} reload={load} />)}
      <p className="tiny">Плохую оценку просто так скрыть нельзя: только за брань, рекламу или чужие данные.</p>
    </div>
  );
}
