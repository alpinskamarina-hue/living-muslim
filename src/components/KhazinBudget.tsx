import { useEffect, useMemo, useState } from 'react';
import { BUD_NAME, askMore, budView, type BudRow, type BudState, type BudView } from '../kzbudget';
import { kzAlertDone, kzBud, kzBudSet, type KzAlert } from '../khazin';

// «Доли бюджета у помощников» (09.12.2026, макет /mnt/project-files/khazin/budget-shares/mockup.png, «Утверждаю»).
// Хазин → «Бюджет»: today's share of every assistant (planned work and extra), the common reserve, the month above
// everything, Сафир's video of the week; a share opens its own screen; «Правила» are the owner's. The decisions are made
// on the server (api/_budget.js) by the same src/kzbudget.js. Cards in «Решить»: BudAlertCard («Разрешить ещё $X»).

const TASK_RU: Record<string, string> = {
  'rashid.day': 'Утренняя проверка сайта', 'rashid.article': 'Проверка статьи', 'rashid.week': 'Недельный отчёт', 'rashid.geo': 'ИИ-поиск (GEO)', 'rashid.engine': 'Поисковики', 'rashid.chat': 'Чат «Спросить»',
  'khabar.pick': 'Отбор новостей', 'khabar.write': 'Новость', 'khabar.edit': 'Правка новости', 'khabar.rv': 'Проверка новости',
  'hakim.morning': 'Утренний разбор', 'hakim.chat': 'Чат', 'hakim.blog': 'Статьи блога', 'hakim.learn': 'Обучение', 'hakim.jobs': '«Работа»: новые площадки',
  'safir.plan': 'План недели', 'safir.script': 'Сценарии и посты', 'safir.fix': 'Правки', 'kutubi.check': 'Проверка книг', 'kutubi.find': 'Поиск книг', 'muallim.plan': 'План курса', 'muallim.lesson': 'Уроки курса', 'muallim.tr': 'Перевод курса', 'muallim.fix': 'Правка сцены', 'muallim.ideas': 'Темы недели', 'amin.sort': 'Разбор писем', 'amin.recheck': 'Перепроверка карточек', 'amin.fix': 'Правка письма',
  'bashir.find': 'Поиск обсуждений', 'bashir.fix': 'Правка ответа', 'katiba.post': 'Пост в круг', 'muhtasib.cases': 'Жалобы', 'muhtasib.urgent': 'Срочное', 'muhtasib.look': 'Проверка',
  'learn.read': 'Материал → правила', 'agent.ask': 'Чат «Спросить»',
};
const usd = (v: number | null | undefined, d = 2) => `$${(Math.round(Number(v || 0) * 10 ** d) / 10 ** d).toFixed(d).replace('.', ',')}`;
const today = () => new Date().toISOString().slice(0, 10);

export function useBud() {
  const [S, setS] = useState<BudState | null>(null);
  const [err, setErr] = useState('');
  const reload = () => kzBud().then((x) => { setS(x); setErr(''); }).catch((e) => setErr(/function|404|PGRST/.test(String((e as Error).message)) || String((e as Error).message) === 'nosql' ? 'Нужно запустить kz-budget.sql в Supabase.' : 'Не получилось загрузить бюджет.'));
  useEffect(() => { reload(); }, []);
  return { S, err, reload };
}

function Bar({ r }: { r: BudRow }) {
  const max = Math.max(r.share, r.spent, 0.01);
  const pl = Math.min(r.plan, r.spent);
  return (
    <span className="kzb-bar">
      <i className="pl" style={{ width: `${(pl / max) * 100}%` }} />
      <i className="ex" style={{ width: `${(Math.max(0, r.spent - pl) / max) * 100}%` }} />
      {r.spent > r.share && <s style={{ left: `${(r.share / max) * 100}%` }} />}
    </span>
  );
}

export function FinBudget({ open }: { open: (v: 'rules' | string) => void }) {
  const { S, err, reload } = useBud();
  const v = useMemo(() => (S ? budView(S) : null), [S]);
  if (err) return <p className="pro-note">{err}</p>;
  if (!S || !v) return <p className="tiny">Хазин считает доли…</p>;
  const mp = v.month.pct != null ? Math.min(1, v.month.pct) : null;
  return (
    <div className="amn-room">
      {v.R.on === false && <p className="kz-note">Доли выключены: Хазин только считает и предупреждает. Включить можно в «Правилах».</p>}
      <div className="kzb-mon">
        <div><span>Месяц: потрачено</span><b>{v.month.spent != null ? usd(v.month.spent, 0) : '…'} <small>из {usd(v.month.cap, 0)}</small></b></div>
        <span className="kzb-mbar"><i style={{ width: `${(mp ?? 0) * 100}%` }} /><s style={{ left: '80%' }} /></span>
        <small>{mp != null ? `${Math.round((v.month.pct ?? 0) * 100)} %` : 'считается раз в час'} · на 80 % предупредит · на 100 % {v.R.m100 === 'tell' ? 'только сообщит' : 'стоп, кроме важного'}</small>
      </div>
      <div className="hq-sec"><span>Команда сегодня</span><span className="kzb-sum">{usd(v.team)} из {usd(v.R.team_day)}</span></div>
      <div className="kz-box">
        {v.rows.map((r) => (
          <button key={r.a} type="button" className="kzb-row" onClick={() => open(r.a)}>
            <span className="kzb-nm">{r.name}{r.guard && <small> важное</small>}</span>
            <Bar r={r} />
            <b className={r.spent > r.share ? 'kzf-neg' : ''}>{usd(r.spent)}<small> / {usd(r.share)}</small></b>
          </button>
        ))}
      </div>
      <div className="kzb-res"><span>Общий запас дня<small>сверх долей ушло {usd(v.reserve - v.reserveLeft)}</small></span><b>{usd(Math.max(0, v.reserveLeft))}<small> из {usd(v.reserve)}</small></b></div>
      <div className="kzb-leg"><span className="pl">плановая работа</span><span className="ex">сверх плана и Treg</span></div>
      <div className="kzb-vid">🎬 <b>Видео Сафира · неделя:</b> ушло {usd(v.vid.spent)}, по плану ≈ {usd(v.vid.planned)} из {usd(v.vid.cap)}</div>
      <p className="tiny">ИИ в приложении (вопросы людей) отдельно: {usd(v.app)} из {usd(v.R.app_day)} в день{v.R.app === 'limit' ? ', сверх ограничивается' : ', людям не отказываем'}.</p>
      <p className="tiny">Доли {v.R.auto === false ? 'заданы вручную' : S.st?.shares_at ? `посчитаны ${new Date(S.st.shares_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} по прошлой неделе + 30 %, пересчёт по понедельникам` : 'пока стартовые (учёт трат с 06.12), с понедельника Хазин посчитает их по прошлой неделе'}.</p>
      <div className="kzf-btns"><button type="button" className="pri-btn kz-btn" onClick={() => open('rules')}>Правила бюджета</button><button type="button" className="ghost-btn" onClick={reload}>↻ Обновить</button></div>
    </div>
  );
}

export function BudAgent({ a, back }: { a: string; back: () => void }) {
  const { S, err, reload } = useBud();
  const v = useMemo(() => (S ? budView(S) : null), [S]);
  const [msg, setMsg] = useState('');
  if (err) return <p className="pro-note">{err}</p>;
  if (!S || !v) return <p className="tiny">…</p>;
  const r = v.rows.find((x) => x.a === a);
  if (!r) return null;
  const tasks = Object.entries(S.task || {}).filter(([t]) => t.split('.')[0] === a || (a === 'learn' && t.startsWith('learn.'))).sort((x, y) => y[1] - x[1]);
  const set = async (p: Record<string, unknown>) => { setMsg(''); try { await kzBudSet(p); setMsg('Сохранил.'); reload(); } catch { setMsg('Не сохранилось.'); } };
  const [own, setOwn] = [r.own, (on: boolean) => set({ own: { [a]: on }, ...(on ? { shares: { [a]: r.share } } : {}) })];
  return (
    <div className="amn-room">
      <button type="button" className="link-btn kzf-back" onClick={back}>‹ Бюджет</button>
      <div className="kz-tot"><span>{r.name} · доля на сегодня<small>{r.guard ? 'важная работа: не останавливается, только считается' : own ? 'своя сумма' : 'по прошлой неделе + 30 %'}</small></span><b>{usd(r.share)}</b></div>
      <div className="amn-kv"><div><b>{usd(r.spent)}</b>ушло</div><div><b>{usd(r.hold)}</b>ждёт план</div><div><b>{usd(Math.max(0, r.share - r.spent))}</b>осталось</div></div>
      <div className="hq-sec"><span>Сегодня по задачам</span></div>
      <div className="kz-box">
        {tasks.length ? tasks.map(([t, x]) => <div key={t} className="kz-r"><span>{TASK_RU[t] || t}{/(\.chat|\.fix|\.ask)$|^agent\.ask$/.test(t) && <small> · сверх плана</small>}</span><b>{usd(x)}</b></div>) : <p className="tiny">Сегодня ещё ничего.</p>}
        {r.treg > 0 && <div className="kz-r"><span>Treg (данные)</span><b>{usd(r.treg)}</b></div>}
      </div>
      {!r.guard && (<>
        <div className="hq-sec"><span>Если доля кончится</span></div>
        <div className="kz-box kzf-rule"><div className="kz-t">Брать из общего запаса?</div><div className="kzf-tri">{([['yes', 'Да'], ['plan', 'Только план'], ['no', 'Нет']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={r.take === k} onClick={() => set({ take: { [a]: k } })}>{t}</button>)}</div></div>
      </>)}
      <div className="kz-box kzf-rule"><div className="kz-t">Размер доли</div><div className="kzf-tri"><button type="button" aria-pressed={!own} onClick={() => setOwn(false)}>По прошлой неделе</button><button type="button" aria-pressed={own} onClick={() => setOwn(true)}>Своя сумма</button></div>
        {own && <ShareInput v={S.rules?.bud?.shares?.[a] ?? r.share} save={(x) => set({ shares: { [a]: x } })} />}
      </div>
      <button type="button" className="ghost-btn" onClick={() => set({ extra: { day: today(), [a]: askMore(r.share) } })}>Разрешить сегодня ещё {usd(askMore(r.share))}</button>
      {msg && <p className="tiny">{msg}</p>}
      {a === 'rashid' && <p className="tiny">Свой месячный лимит Рашида остаётся и считается внутри месяца Хазина. Treg тоже идёт в долю.</p>}
      {a === 'safir' && <p className="tiny">Видео Сафира не из этой доли, а из недельного бюджета видео (Правила). Тексты, картинки и подписи — отсюда.</p>}
    </div>
  );
}

function ShareInput({ v, save }: { v: number; save: (x: number) => void }) {
  const [t, setT] = useState(String(v).replace('.', ','));
  return <label className="kz-r kzf-lim"><span>В день</span><span className="kzf-amt">$<input inputMode="decimal" value={t} onChange={(e) => setT(e.target.value)} onBlur={() => { const x = Number(t.replace(',', '.')); if (Number.isFinite(x) && x >= 0) save(Math.round(x * 100) / 100); }} /></span></label>;
}

export function BudRulesView({ back }: { back: () => void }) {
  const { S, err, reload } = useBud();
  const v: BudView | null = useMemo(() => (S ? budView(S) : null), [S]);
  const [msg, setMsg] = useState('');
  const [vid, setVid] = useState('');
  if (err) return <p className="pro-note">{err}</p>;
  if (!S || !v) return <p className="tiny">…</p>;
  const R = v.R;
  const set = async (p: Record<string, unknown>) => { setMsg(''); try { await kzBudSet(p); setMsg('Сохранил.'); reload(); } catch { setMsg('Не сохранилось.'); } };
  const Tri = <T extends string | boolean>({ t, k, opts, sub }: { t: string; k: string; opts: [T, string][]; sub?: string }) => (
    <div className="kz-box kzf-rule"><div className="kz-t">{t}</div><div className="kzf-tri">{opts.map(([val, label]) => <button key={String(val)} type="button" aria-pressed={(R as unknown as Record<string, unknown>)[k] === val} onClick={() => set({ [k]: val })}>{label}</button>)}</div>{sub && <small className="tiny">{sub}</small>}</div>
  );
  return (
    <div className="amn-room">
      <button type="button" className="link-btn kzf-back" onClick={back}>‹ Бюджет</button>
      <div className="hq-sec"><span>Правила бюджета</span></div>
      <div className="amn-kv"><div><b>{usd(R.month, 0)}</b>месяц</div><div><b>{usd(R.team_day)}</b>команда в день</div><div><b>{usd(v.reserve)}</b>запас дня</div></div>
      <p className="tiny">Месяц и день команды меняются в «Касса» → «Лимиты». Запас = день команды минус сумма долей.</p>
      <Tri t="Доли включены" k="on" opts={[[true, 'Да, следить'], [false, 'Только считать']]} sub="«Только считать» — как было раньше: никто не останавливается, Хазин только предупреждает." />
      <Tri t="Доли помощников" k="auto" opts={[[true, 'Сам, по прошлой неделе +30 %'], [false, 'Вручную']]} sub="Пересчёт по понедельникам. Новый помощник: $0,20, пока нет недели." />
      <Tri t="Плановая работа идёт первой" k="plan_first" opts={[[true, 'Да'], [false, 'Нет']]} sub="Чаты и «попросить ещё» не трогают то, что нужно плану на сегодня." />
      <Tri t="Доля и запас кончились" k="out" opts={[['tell', 'Только сообщить'], ['ask', 'Ждать + спросить'], ['wait', 'Ждать молча']]} />
      <Tri t="Месяц 80 %" k="m80" opts={[[true, 'Предупредить'], [false, 'Ничего']]} />
      <Tri t="Месяц 100 %" k="m100" opts={[['stop', 'Стоп, кроме важного'], ['tell', 'Только сообщить']]} sub="Важное: Хаким (ошибки сайта), Мухтасиб (модерация), Хадиджа (Штаб) и ответы людям в приложении." />
      <Tri t="ИИ в приложении при перерасходе" k="app" opts={[['tell', 'Только сообщить'], ['limit', 'Ограничить']]} sub="Людям не отказываем без твоего решения." />
      <div className="kz-box kzf-rule"><div className="kz-t">Видео Сафира в неделю</div>
        <label className="kz-r kzf-lim"><span>Сейчас {usd(R.vid_week)}</span><span className="kzf-amt">$<input inputMode="decimal" value={vid} placeholder={String(R.vid_week)} onChange={(e) => setVid(e.target.value)} onBlur={() => { const x = Number(vid.replace(',', '.')); if (vid && Number.isFinite(x) && x >= 0) set({ vid_week: x }); }} /></span></label>
        <small className="tiny">Бронируется утверждённым планом. $10 ≈ 2 ролика Seedance Flash по 15 с.</small>
      </div>
      {msg && <p className="tiny">{msg}</p>}
      <p className="kz-note kzf-never"><b>Никогда сам:</b> не платит, не пополняет, не выключает сервисы и не останавливает Хакима, Мухтасиба и Хадиджу. Помощников останавливает только по этим правилам, до завтра или до твоего решения.</p>
    </div>
  );
}

/** A card in «Решить» for a stop of the budget (its key says which buttons). null when the key is not the budget's. */
export function BudAlertCard({ a, reload, open }: { a: KzAlert; reload: () => void; open?: () => void }) {
  const [busy, setBusy] = useState(false);
  const k = String(a.key || '').split(':');
  if (k[0] !== 'bud') return null;
  const act = async (p: Record<string, unknown> | null) => {
    setBusy(true);
    try { if (p) await kzBudSet(p); await kzAlertDone(a.id); reload(); } catch { setBusy(false); alert('Не получилось. Проверь интернет.'); }
  };
  const m = new Date().toISOString().slice(0, 7);
  let btns: [string, Record<string, unknown> | null, boolean?][] = [['Понятно', null]];
  if (k[1] === 'month' || k[1] === 'm80') btns = [['Добавить $50 к месяцу', { add: { [k[2] || m]: 50 } }, true], [k[1] === 'month' ? 'Ждать 1-го' : 'Понял', null]];
  else if (k[1] === 'vid') btns = [[`Разрешить ещё $${k[3]} на неделю`, { add: { [`vid:${k[2]}`]: Number(k[3]) || 5 } }, true], ['Ждать следующей недели', null]];
  else if (k[1] === 'app') btns = [['Разрешить ещё $1 сегодня', { extra: { day: today(), app: 1 } }, true], ['Понятно', null]];
  else if (k[1] !== 'vidplan' && BUD_NAME[k[1]]) {
    const x = Number(k[3]) || 0.5;
    btns = [[`Разрешить ещё ${usd(x)}`, { extra: { day: k[2] || today(), [k[1]]: x } }, true], ['Ждать до завтра', null]];
  }
  return (
    <div className="kz-card">
      <div className="kz-t">{a.title}</div>
      <div className="tiny">{a.text}</div>
      <div className="kt-acts kz-acts">
        {btns.map(([t, p, pri]) => <button key={t} type="button" className={pri ? 'pri-btn' : 'ghost-btn'} disabled={busy} onClick={() => act(p)}>{t}</button>)}
        {open && <button type="button" className="link-btn" onClick={open}>Бюджет ›</button>}
      </div>
    </div>
  );
}
