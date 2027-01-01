// «Штаб» → Катиба → «Работа по миру»: today's two digests (api/_jobsCircle.js chose them), «Опубликовать», «Заменить», the numbers of 7 days
// and «Выходить без меня» (mockup approved 01.01.2027; supabase/jobs-circle.sql).
import { useEffect, useState } from 'react';
import type { PostCardPic } from '../posts';
import { CAT } from '../jobsRules';
import { call, dayOf, hm, nf, op } from './AdminKatiba';
import { Digest } from './CircleJobs';

type Kind = 'remote' | 'europe';
interface Dig { id: number; kind: Kind; at: string; status: 'draft' | 'published'; card: PostCardPic; post: number | null }
interface Data { auto: boolean; list: Dig[]; week: { saw: number; opened: number; subs: number; applied: number } }
const LIVE = location.hostname === 'living-muslim.app';

export function HqJobsCircle() {
  const [d, setD] = useState<Data | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [look, setLook] = useState<Dig | null>(null);
  const load = () => call<Data | null>('lm_jobs_digest_list', { p_day: dayOf(new Date()) }).then((x) => { if (x) { setD(x); setErr(''); } else setErr('owner'); }, (e) => setErr(String(e.message)));
  useEffect(() => { void load(); }, []);
  if (err === 'nosql') return <p className="adm-note">Чтобы круг заработал, нужно запустить в Supabase файл <b>supabase/jobs-circle.sql</b>.</p>;
  if (err) return <p className="adm-note">Не загрузилось ({err}). Обнови страницу.</p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const make = async (again?: Kind) => {
    setBusy(again ?? 'make'); setMsg('');
    const r = await op<{ made?: Kind[]; empty?: Kind[] }>({ act: 'jobs', again });
    setBusy('');
    setMsg(r.made?.length ? (again ? 'Готово, выбрала другие.' : 'Готово, посмотри подборки.') : r.empty?.length ? 'Сейчас хороших вакансий с зарплатой не нашла или площадки молчат. Попробуй позже.' : r.error ? 'Не получилось, попробуй ещё раз.' : '');
    void load();
  };
  const pub = async (x: Dig) => {
    if (!LIVE && !confirm('Это тестовая ссылка, но база настоящая: пост сразу увидят все люди на сайте. Опубликовать?')) return;
    setBusy(`pub${x.id}`); setMsg('');
    const r = await call<number | null>('lm_jobs_digest_pub', { p_id: x.id }).catch(() => null);
    setBusy(''); setMsg(r ? (Date.parse(x.at) > Date.now() ? `Готово, выйдет в ${hm(x.at)}.` : 'Опубликовано.') : 'Не получилось, попробуй ещё раз.');
    void load();
  };
  const auto = async () => {
    const v = await call<boolean>('lm_jobs_digest_cfg', { p_auto: !d.auto }).catch(() => null);
    if (v === null) setMsg('Не сохранилось.'); else setD({ ...d, auto: v });
  };
  const wait = d.list.filter((x) => x.status === 'draft').length, W: [number, string][] = [[d.week.saw, 'видели подборки'], [d.week.opened, 'открыли вакансию'], [d.week.subs, 'подписались в Личные'], [d.week.applied, 'откликнулись']];
  return (
    <div className="hjc">
      <div className="kt-sum">{wait ? <><b>{wait === 1 ? 'Одна подборка ждёт' : 'Две подборки готовы'}.</b> Проверь и нажми «Опубликовать».</> : d.list.length ? 'На сегодня всё.' : 'Подборок на сегодня пока нет. Катиба собирает их каждое утро в 7:30.'}</div>
      {d.list.map((x) => {
        const l = x.card.jobs?.rows ?? [];
        return (
          <div key={x.id} className="jcx-ad">
            <b>{hm(x.at)} · {x.card.t}</b>
            <small>{l.map((j) => CAT[j.cat[0]]?.n[0].split(',')[0] ?? j.t).join(', ')}</small>
            <div className="jcx-two">
              <button type="button" className="tb-wh" onClick={() => setLook(x)}>Посмотреть</button>
              {x.status === 'draft' ? <button type="button" className="tb-wh" disabled={Boolean(busy)} onClick={() => void make(x.kind)}>{busy === x.kind ? 'Выбираю…' : 'Заменить'}</button> : null}
              {x.status === 'draft' ? <button type="button" className="jb-green" disabled={Boolean(busy)} onClick={() => void pub(x)}>{busy === `pub${x.id}` ? 'Публикую…' : 'Опубликовать'}</button> : <small>{Date.parse(x.at) > Date.now() ? `Утверждено, выйдет в ${hm(x.at)}` : 'Опубликовано ✓'}</small>}
            </div>
          </div>
        );
      })}
      {d.list.length < 2 && <button type="button" className="ghost-btn kt-make" disabled={Boolean(busy)} onClick={() => void make()}>{busy === 'make' ? 'Выбираю вакансии… до минуты' : 'Собрать подборки сейчас'}</button>}
      {msg && <p className="tiny" role="status">{msg}</p>}
      <h4>За 7 дней</h4>
      <div className="hjc-n">{W.map(([n, t]) => <div key={t}><b>{nf(n)}</b><small>{t}</small></div>)}</div>
      <div className="jcx-sw"><span><b>Выходить без меня</b><small>{d.auto ? 'Подборки выходят сами в 09:00 и 18:30' : 'Включишь, когда подборки понравятся'}</small></span><button type="button" role="switch" className="jb-sw" aria-checked={d.auto} aria-label="Выходить без меня" onClick={() => void auto()}><i /></button></div>
      <p className="tiny">Только с указанной зарплатой, сначала самые высокие. Разные профессии, без повторов за 14 дней. В Европе не больше двух мест из пяти, где нужен диплом или офис. Нет пяти хороших, выйдет меньше.</p>
      {look && <Digest c={look.card} at={look.at} post={look.post ?? 0} back={() => setLook(null)} />}
    </div>
  );
}
