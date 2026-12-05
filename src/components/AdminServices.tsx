import { useEffect, useState } from 'react';
import { accessToken } from '../auth';

// «Для владельца» → «Сервисы» (04.12.2026): which standalone pages (living-muslim.app/prayer, /halal, /quran …) bring
// people. Per service for 7 or 30 days: visits, «Поделиться» sent, people who came by a friend's link (?r=s) and how
// many of them signed in afterwards. From lm_admin_services (supabase/svc-stats.sql); anonymous, no names or emails.

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';

interface Row { k: string; views: number; people: number; shares: number; friends: number; signed: number; signins: number; cal?: number; icon?: number }
interface Data { from: string; days: number; rows: Row[]; series: { d: string; v: number; f: number }[] }

/** The section name the pages count under → what the owner reads. */
const NAME: Record<string, string> = {
  prayer: 'Время намаза', qibla: 'Кибла', sadaqa: 'Закят', halal: 'Халяль-сканер', quran: 'Коран', azkar: 'Азкары',
  khutba: 'Перевод хутбы', videos: 'Курсы', newpath: 'Новый путь', food: 'Калории по фото', umrah: 'Умра',
  basket: 'Покупки', books: 'Книги', ramadan: 'Рамадан', arabic: 'Арабский по дням', health: 'Тренировка дня',
  assistant: 'Спроси помощника', 'test-umrah': 'Тест: умра', 'test-salah': 'Тест: намаз и Коран', tests: 'Тест: что труднее',
};
const fmt = (n: number) => n.toLocaleString('ru-RU');

export function AdminServices() {
  const [days, setDays] = useState(7);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async (n: number) => {
    setBusy(true); setErr('');
    try {
      const t = await accessToken();
      if (!t) { setErr('Нет доступа. Войди по почте владельца.'); return; }
      const r = await fetch(`${SB}/rest/v1/rpc/lm_admin_services`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_days: n }) });
      if (r.status === 404) { setErr('Счётчик ещё не включён на сервере (svc-stats.sql).'); return; }
      if (!r.ok) { setErr(`Не получилось загрузить (${r.status}).`); return; }
      const j = (await r.json()) as Data | null;
      if (j) setD(j); else setErr('Нет доступа. Войди по почте владельца.');
    } catch { setErr('Нет связи.'); } finally { setBusy(false); }
  };
  useEffect(() => { void load(days); }, [days]);

  const rows = d?.rows ?? [];
  const sum = (f: keyof Row) => rows.reduce((a, x) => a + (Number(x[f]) || 0), 0);
  const peak = Math.max(1, ...(d?.series ?? []).map((x) => x.v));
  return (
    <div className="adm as asv">
      <div className="seg adm-seg">
        {[[7, '7 дней'], [30, '30 дней']].map(([n, l]) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n as number)}>{l}</button>)}
      </div>
      {err && <div className="warn">{err}</div>}
      {!d && !err && <p className="tiny">Загружаю…</p>}
      {d && (
        <div className={busy ? 'adm-busy' : ''}>
          <div className="adm-kpi asv-kpi">
            <div><b>{fmt(sum('views'))}</b><small>заходов</small></div>
            <div><b>{fmt(sum('shares'))}</b><small>«Поделиться»</small></div>
            <div><b>{fmt(sum('friends'))}</b><small>от друзей</small></div>
            <div><b>{fmt(sum('signed'))}</b><small>из них вошли</small></div>
          </div>
          {(d.series?.length ?? 0) > 1 && (
            <div className="asv-bars" aria-label="Заходы по дням">
              {d.series.map((x) => <span key={x.d} title={`${x.d}: ${x.v} заходов, ${x.f} от друзей`}><i style={{ height: `${Math.max(x.v ? 6 : 0, (x.v / peak) * 100)}%` }} /></span>)}
            </div>
          )}
          {rows.length ? (
            <div className="asv-tw">
              <table className="asv-t">
                <thead><tr><th>Сервис</th><th>Заходы</th><th>Люди</th><th>Подел.</th><th>От друзей</th><th>Вошли</th><th>Календ.</th><th>Иконка</th></tr></thead>
                <tbody>
                  {rows.map((x) => (
                    <tr key={x.k}>
                      <td>{NAME[x.k] ?? x.k}</td><td>{fmt(x.views)}</td><td>{fmt(x.people)}</td><td>{fmt(x.shares)}</td><td>{fmt(x.friends)}</td>
                      <td>{x.signed ? <b>{fmt(x.signed)}</b> : '0'}</td><td>{fmt(x.cal ?? 0)}</td><td>{fmt(x.icon ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="tiny">Пока пусто: цифры появятся, когда люди откроют страницы сервисов.</p>}
          <button type="button" className="link-btn" onClick={() => void load(days)} disabled={busy}>{busy ? 'Обновляю…' : '↻ Обновить'}</button>
          <p className="tiny">
            «Заходы» — открытия страницы сервиса. «Подел.» — сколько раз отправили ссылку или картинку. «От друзей» — открыли ссылку,
            которой кто-то поделился (с 04.12, по одному разу на телефон). «Вошли» — из них потом вошли в аккаунт. Счёт анонимный,
            роботы отсеиваются. «Календ.» — добавили напоминание в свой календарь, «Иконка» — поставили иконку сервиса или открыли с неё (с 05.12). Закят считается вместе с разделом «Садака» приложения.
          </p>
        </div>
      )}
    </div>
  );
}
