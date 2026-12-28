import { useEffect, useState } from 'react';
import { accessToken } from '../auth';
import { khCall } from '../khadija';
import { TeamFace } from './TeamFace';
import type { AgentId } from '../hq';

// «Польза за неделю» (08.12.2026, макет /mnt/project-files/team-boost/mockup.png экраны 7–8 утверждён): Хадиджа on
// Monday morning counts what each assistant did last week, what reached people and what it cost (api/_team_use.js,
// saved as rashid_kv 'use:<monday>'). A tap on a row: 4 weeks in a row.

export interface UseRow { id: AgentId; mark: 'use' | 'low' | 'idle'; mark_t: string; line: string; usd: number; n: Record<string, number> }
export interface UseWeek { from: string; to: string; total: number; head: string; rows: UseRow[]; at: string }
const NAME: Record<string, string> = { khabar: 'Хабар', hakim: 'Хаким', rashid: 'Рашид', katiba: 'Катиба', amin: 'Амин', bashir: 'Башир', muhtasib: 'Мухтасиб', khazin: 'Хазин', khadija: 'Хадиджа' };
const N_LABEL: Record<string, string> = { out: 'Сделано / вышло', views: 'Просмотров', opens: 'Открытий', done: 'Ответов / сделано', clicks: 'Пришло людей', people: 'Писем от людей', closed: 'Закрыто поломок', seen: 'Ты открыл', eur: 'Евро' };

export async function useLoad(): Promise<UseWeek[]> {
  const raw = (await khCall('lm_team_use', {}).catch(() => null)) as { v: UseWeek }[] | null;
  return (raw ?? []).map((x) => x.v).filter((x) => x?.rows);
}
async function useNow(): Promise<string> {
  const t = await accessToken();
  const r = await fetch('/api/push-tick?hakim=use', { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
  const j = await r.json().catch(() => ({}));
  return r.ok ? '' : String(j.error ?? r.status);
}
const dm = (s: string) => `${s.slice(8)}.${s.slice(5, 7)}`;
const money = (n: number) => `$${n.toFixed(2)}`;

/** The card. inbox: show only a fresh week (8 days), collapsed. */
export function TeamUse({ inbox = false, openRoom }: { inbox?: boolean; openRoom?: (id: AgentId) => void }) {
  const [weeks, setWeeks] = useState<UseWeek[] | null>(null);
  const [open, setOpen] = useState(!inbox);
  const [one, setOne] = useState<AgentId | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => useLoad().then(setWeeks).catch(() => setWeeks([]));
  useEffect(() => { void load(); }, []);
  if (!weeks) return inbox ? null : <p className="tiny">Загружаю…</p>;
  const w = weeks[0];
  if (inbox && (!w || Date.now() - Date.parse(w.at) > 8 * 86400000)) return null;
  const now = async () => {
    setMsg('Считаю…');
    const e = await useNow();
    setMsg(e ? (/secret/i.test(e) ? 'Считается только на основном сайте.' : `Не получилось: ${e}`) : '');
    void load();
  };
  if (!w) return (
    <div className="tus">
      <p className="tiny">Хадиджа посчитает пользу каждого помощника в понедельник утром.</p>
      <button type="button" className="ghost-btn" onClick={now}>Посчитать прошлую неделю сейчас</button>
      {msg && <p className="tiny">{msg}</p>}
    </div>
  );
  if (one) {
    const hist = weeks.slice(0, 4).reverse().map((x) => ({ w: x, r: x.rows.find((r) => r.id === one) })).filter((x): x is { w: UseWeek; r: UseRow } => Boolean(x.r));
    const keys = Object.keys(hist[hist.length - 1]?.r.n ?? {});
    return (
      <div className="tus">
        <button type="button" className="link-btn" onClick={() => setOne(null)}>‹ Вся команда</button>
        <div className="tus-h"><TeamFace id={one} size={34} /><b>{NAME[one]} · {hist.length} нед.</b></div>
        {keys.map((k) => <div key={k} className="tus-n"><span>{N_LABEL[k] ?? k}</span><b>{hist.map((x) => Math.round(x.r.n[k] ?? 0).toLocaleString('ru-RU')).join(' · ')}</b></div>)}
        <div className="tus-n"><span>Стоил</span><b>{hist.map((x) => money(x.r.usd)).join(' · ')}</b></div>
        <div className="tus-n"><span>Метка</span><b>{hist.map((x) => x.r.mark_t).join(' · ')}</b></div>
        {hist.length >= 2 && hist.slice(-2).every((x) => x.r.mark === 'idle') && <p className="tus-tip">Две недели подряд простаивает. Можно поставить на паузу: Команда → {NAME[one]} → пауза.</p>}
        {openRoom && <button type="button" className="ghost-btn" onClick={() => openRoom(one)}>Открыть комнату</button>}
      </div>
    );
  }
  return (
    <div className="tus">
      <button type="button" className="tus-top" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <b>📊 Польза за неделю {dm(w.from)}–{dm(w.to)}</b><small>{w.head}</small>
      </button>
      {open && <>
        {w.rows.map((r) => (
          <button key={r.id} type="button" className="tus-row" onClick={() => setOne(r.id)}>
            <TeamFace id={r.id} size={28} />
            <span><b>{NAME[r.id]}</b><small>{r.line} · {money(r.usd)}</small></span>
            <i className={`tus-m m-${r.mark}`}>{r.mark_t}</i>
          </button>
        ))}
        <p className="tiny">Цифры только из базы: что вышло, сколько людей увидели и открыли, сколько стоил ИИ. Тап по строке: 4 недели подряд. {!inbox && <button type="button" className="link-btn" onClick={now}>Пересчитать</button>}</p>
        {msg && <p className="tiny">{msg}</p>}
      </>}
    </div>
  );
}
