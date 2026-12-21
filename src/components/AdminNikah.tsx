import { useEffect, useState } from 'react';
import { accessToken } from '../auth';
import { show } from '../nikahOpen';
import type { NkData } from '../nikah';

// «Для владельца» → «Никах» (05.12.2026, Никах v2): how many profiles are in «Рядом с тобой», interest and «да» for
// 7 days, and the reports on profiles. «Закрыть» closes a report; «Скрыть анкету» takes the profile out of the
// catalogue and hides it. From lm_admin_nikah / lm_admin_nikah_act (supabase/nikah-open.sql).

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
interface Rep { id: string; reason: string; created: string; target: string; name: string; gender: 'm' | 'f' | null; data: NkData | null; about: string | null; open: boolean; count: number }
interface Data { profiles: number; listed: number; sisters: number; likes7: number; yes7: number; reports: Rep[] }

async function call<T>(fn: string, body: object): Promise<T | 'err' | 'nosql'> {
  const t = await accessToken();
  if (!t) return 'err';
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 404) return 'nosql';
  if (!r.ok) return 'err';
  return (await r.json()) as T;
}

export function AdminNikah() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const load = async () => {
    setErr('');
    try {
      const j = await call<Data | null>('lm_admin_nikah', {});
      if (j === 'nosql') setErr('Никах v2 ещё не включён на сервере (nikah-open.sql).');
      else if (j === 'err' || !j) setErr('Нет доступа. Войди по почте владельца.');
      else setD(j);
    } catch { setErr('Нет связи.'); }
  };
  useEffect(() => { void load(); }, []);
  const act = async (id: string, a: 'done' | 'hide') => {
    if (a === 'hide' && !confirm('Скрыть эту анкету из каталога? Человек увидит, что анкета скрыта.')) return;
    await call<boolean>('lm_admin_nikah_act', { p_id: id, p_act: a }).catch(() => null);
    void load();
  };
  if (err) return <p className="page-sub">{err}</p>;
  if (!d) return <p className="page-sub">Загружаю…</p>;
  return (
    <div className="adm-nk">
      <div className="nko-two adm-nk-n">
        <div className="nko-card"><b>{d.profiles}</b><small>анкет всего</small></div>
        <div className="nko-card"><b>{d.listed}</b><small>в «Рядом с тобой» (сестёр {d.sisters})</small></div>
        <div className="nko-card"><b>{d.likes7}</b><small>«Интересна/Интересен» за 7 дней</small></div>
        <div className="nko-card"><b>{d.yes7}</b><small>взаимных «да» за 7 дней</small></div>
      </div>
      <h3 className="ch-h">Жалобы на анкеты</h3>
      {!d.reports.length && <p className="page-sub">Жалоб нет.</p>}
      {d.reports.map((r) => (
        <div key={r.id} className="nko-card">
          <b>{r.gender === 'f' ? 'Сестра' : r.gender === 'm' ? 'Брат' : 'Анкета удалена'}{r.data?.age ? `, ${r.data.age}` : ''} · {r.name}{r.count > 1 ? ` · жалоб: ${r.count}` : ''}</b>
          <small className="tiny">{new Date(r.created).toLocaleString('ru-RU')} · {r.open ? 'в каталоге' : 'не в каталоге'}</small>
          <p>Причина: <b>{r.reason || '—'}</b></p>
          {r.data && <p className="tiny">{[r.data.city, show('prayer', r.data.prayer, r.gender ?? ''), r.data.work].filter(Boolean).join(' · ')}</p>}
          {r.about && <q className="nko-about">{r.about}</q>}
          <div className="nko-two">
            <button type="button" className="nko-gh" onClick={() => act(r.id, 'done')}>Закрыть жалобу</button>
            <button type="button" className="nko-gh red" onClick={() => act(r.id, 'hide')}>Скрыть анкету</button>
          </div>
        </div>
      ))}
    </div>
  );
}
