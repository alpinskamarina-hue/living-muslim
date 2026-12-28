import { useState } from 'react';
import { MU_DEF, MU_DM_DEF, muallimAct, muallimIdeasSeen, muIdeasNew, muNum, muUsd, muWaiting, muYtReady, type MuCfg, type MuJob, type MuState } from '../muallim';

// «Штаб» → Муаллим · учитель (13.12.2026, макет /mnt/project-files/courses-muallim/mockup.png, утверждён).
// Работа: заказать курс, что он делает сейчас, курсы, которые ждут проверки. Проверка: каждый урок видео + сцены,
// «Переделать сцену» словами, «Проверено» для курса о вере, «Опубликовать». Спросить: его чат.

type Card = { key: string; tag: [string, string]; rank: number; node: JSX.Element };

export const errText = (r: { error?: string; text?: string }) =>
  r.text || (r.error === 'nosecret' ? 'На сервере нет PUSH_SECRET.' : r.error === 'owner' ? 'Это может только владелец.' : r.error === 'net' ? 'Нет связи.' : r.error === 'nokey' ? 'На сервере нет ключа Claude.' : `Не получилось: ${r.error}`);
export const titleOf = (j: MuJob) => j.course?.ru?.title || j.topic;
export const minOf = (j: MuJob) => Math.round(Object.entries(j.media?.vid || {}).filter(([k]) => k.startsWith('ru:')).reduce((a, [, v]) => a + (v.d || 0), 0) / 60);

/** «Решить» у Хадиджи: a course that is ready waits for «Опубликовать». */
export function muallimCards(s: MuState | null, reload: () => void): Card[] {
  if (!s?.cfg?.hired) return [];
  const out: Card[] = muWaiting(s).slice(0, 6).map((j) => ({ key: `mu${j.id}`, tag: ['курс', 'q'] as [string, string], rank: 5, node: <ReadyCard j={j} reload={reload} /> }));
  const yt = muYtReady(s);
  if (yt.length) out.push({ key: `muyt${s.st.ytb?.id}`, tag: ['курсы', 'q'], rank: 5, node: <YtCard s={s} n={yt.length} /> });
  if (muIdeasNew(s)) out.push({ key: `muid${s.st.ideas_at}`, tag: ['идеи', 'idea'], rank: 7, node: <IdeasCard s={s} reload={reload} /> });
  return out;
}
const goRoom = (k?: string) => { try { if (k) sessionStorage.setItem('lm.muView', k); } catch { /* */ } location.assign('/app/?go=muallim'); };

/** «Решить»: the 3 best ideas of the week by demand. */
function IdeasCard({ s, reload }: { s: MuState; reload: () => void }) {
  const ideas = (s.st.ideas || []).slice(0, 3);
  return (
    <div className="mu-ready">
      <p><b>Муаллим · идеи недели</b><br />Люди сейчас больше всего ищут:</p>
      {ideas.map((x, k) => <div key={k} className="mu-dr"><span>{x.t} · {x.kind === 'faith' ? 'вера' : '€1'}</span><em>{x.vol ? muNum(x.vol) : '—'}</em></div>)}
      <div className="row-btns">
        <button type="button" className="pri-btn" onClick={() => { try { sessionStorage.setItem('lm.muIdea', '0'); } catch { /* */ } muallimIdeasSeen().finally(() => goRoom('order')); }}>Заказать первый</button>
        <button type="button" className="link-btn" onClick={() => muallimIdeasSeen().finally(() => goRoom('ideas'))}>Открыть все</button>
        <button type="button" className="link-btn" onClick={() => muallimIdeasSeen().then(reload)}>Не сейчас</button>
      </div>
      <p className="tiny">Курсы «Вера» после сборки ты проверяешь сам, как сейчас.</p>
    </div>
  );
}
/** «Решить»: a batch of free YouTube courses waits for «Проверено» and «Опубликовать». */
function YtCard({ s, n }: { s: MuState; n: number }) {
  return (
    <div className="mu-ready">
      <p><b>Муаллим собрал {n} бесплатных курсов из YouTube</b><br /><span className="tiny">{(s.st.ytb?.items || []).filter((x) => x.st === 'ready').slice(0, 3).map((x) => `«${x.title}»`).join(', ')}{n > 3 ? '…' : ''}</span></p>
      <div className="row-btns"><button type="button" className="pri-btn" onClick={() => goRoom('ytb')}>Проверить и опубликовать</button></div>
    </div>
  );
}
/** «Сделали сами»: what was published in the last day. */
export function muallimDone(s: MuState | null): string[] {
  const day = (s?.jobs ?? []).filter((j) => j.status === 'live' && j.published && Date.parse(j.published) > Date.now() - 86400000);
  return day.length ? [`Муаллим: на сайте курсы ${day.map((j) => `«${titleOf(j)}»`).join(', ')}`] : [];
}

function ReadyCard({ j, reload }: { j: MuJob; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const faith = j.kind === 'faith';
  const go = async (a: 'publish' | 'check') => {
    setBusy(a); setMsg('');
    const r = await muallimAct(j.id, a, a === 'check' ? { on: true } : {});
    if (r.error) setMsg(errText(r)); else reload();
    setBusy('');
  };
  return (
    <div className="mu-ready">
      <p><b>«{titleOf(j)}»</b> · {j.course?.ru?.lessons?.length || j.n} видео-уроков · {minOf(j)} мин · {faith ? 'вера, бесплатно' : 'навык, €1'} · {muUsd(j.cost)}</p>
      {faith && !j.checked && <p className="tiny">Курс о вере: сначала посмотри сам или отправь имаму, потом «Проверено».</p>}
      <div className="row-btns">
        <button type="button" className="link-btn" onClick={() => { try { sessionStorage.setItem('lm.muJob', String(j.id)); } catch { /* */ } location.assign('/app/?go=muallim'); }}>Смотреть</button>
        {faith && !j.checked ? <button type="button" className="pri-btn" disabled={!!busy} onClick={() => go('check')}>{busy ? '…' : 'Проверено'}</button>
          : <button type="button" className="pri-btn" disabled={!!busy} onClick={() => go('publish')}>{busy ? '…' : 'Опубликовать'}</button>}
      </div>
      {msg && <p className="tiny hk-warn">{msg}</p>}
    </div>
  );
}

/** The rows of «Правила» (OwnerHQ Rules). */
export function muallimRules(c: MuCfg, set: (p: MuCfg) => Promise<unknown>) {
  const num = (v: string) => Number(v);
  return [
    { label: 'Публикация курса', fixed: 'Всегда спрашивать: курс выходит только после твоего «Опубликовать»' },
    { label: 'Курс о вере', fixed: 'Только по проверенным источникам и после твоего «Проверено»' },
    { label: 'Лимит одного курса', value: String(c.limit_course ?? MU_DEF.limit_course), opts: [['6', '$6'], ['10', '$10'], ['15', '$15'], ['25', '$25']] as [string, string][], set: async (v: string) => { await set({ limit_course: num(v) }); }, note: 'Дальше он останавливается и спрашивает «Разрешить ещё $5».' },
    { label: 'Лимит в неделю', value: String(c.limit_week ?? MU_DEF.limit_week), opts: [['20', '$20'], ['40', '$40'], ['80', '$80']] as [string, string][], set: async (v: string) => { await set({ limit_week: num(v) }); } },
    { label: 'Идеи недели', value: c.ideas === 'day' ? 'twice' : (c.ideas ?? MU_DEF.ideas), opts: [['mon', 'Пн утром'], ['twice', '2 раза в неделю'], ['off', 'Вручную']] as [string, string][], set: async (v: string) => { await set({ ideas: v as MuCfg['ideas'] }); } },
    ...dmRules(c, set),
    { label: 'Видео на YouTube «по ссылке»', value: c.yt === false ? 'no' : 'yes', opts: [['yes', 'Да, если канал подключён у Сафира'], ['no', 'Нет, только в приложении']] as [string, string][], set: async (v: string) => { await set({ yt: v === 'yes' }); } },
  ];
}

/** «Где искать спрос» (api/_muallim_demand.js). */
function dmRules(c: MuCfg, set: (p: MuCfg) => Promise<unknown>) {
  const d = { ...MU_DM_DEF, ...(c.dm || {}) };
  const yn: [string, string][] = [['yes', 'Да'], ['no', 'Нет']];
  const on = (k: 'g' | 'bing' | 'site' | 'sug', label: string, note: string) => ({ label, value: d[k] ? 'yes' : 'no', opts: yn, set: async (v: string) => { await set({ dm: { [k]: v === 'yes' } }); }, note });
  return [
    on('g', 'Спрос в Google', 'Запросы и число в месяц, ≈$0.06 за язык и страну.'),
    on('bing', 'Спрос в Bing', 'Только 10 лучших тем, английский, ≈$0.09.'),
    on('site', 'Что ищут перед нашим сайтом', 'Search Console и Bing Webmaster у Рашида, бесплатно.'),
    on('sug', 'Подсказки поиска', 'Что дописывает Google, почти бесплатно.'),
    { label: 'Языки поиска', value: d.langs.join(','), opts: [['ru,en', 'Русский + English'], ['ru', 'Русский'], ['en', 'English'], ['ru,en,tr', '+ Türkçe']] as [string, string][], set: async (v: string) => { await set({ dm: { langs: v.split(',') } }); } },
    { label: 'Страны', value: d.geo, opts: [['world', 'Мир'], ['us', 'США'], ['ru', 'СНГ'], ['eu', 'Европа']] as [string, string][], set: async (v: string) => { await set({ dm: { geo: v as 'world' } }); }, note: 'У Google нет данных по России: русский считаю по всему миру, плюс Казахстан и другие страны.' },
    { label: 'Лимит поиска в неделю', value: String(d.limit), opts: [['1', '$1'], ['2', '$2'], ['5', '$5']] as [string, string][], set: async (v: string) => { await set({ dm: { limit: Number(v) } }); } },
    { label: 'Темы', fixed: 'Только халяль: без музыки, процентов, знакомств без вали, политики и споров мазхабов' },
  ];
}
