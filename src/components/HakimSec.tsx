// Хаким → «Безопасность» (аудит 09.12.2026, шаг 4). Numbers from supabase/security-watch.sql, Vercel Firewall through
// api/_security.js (api/ask.js op 'sec'). Two buttons: «Режим атаки» for an hour and «Заблокировать адрес».
import { useEffect, useState } from 'react';
import { accessToken } from '../auth';

type Top = { kind: string; who: string; n: number; last: string; name: string; shown: string; ip: string | null };
type Fw = { na?: string; url: string; bot?: string; ai?: string[]; rules?: string[]; blocked?: number; attack?: { until: number | null } | null };
type Inc = { k: string; title: string; level: string; opened: string; closed: string | null };
type Sec = {
  deny_hour: number; deny_day: number; top: Top[]; new_auth_hour: number; new_auth_day: number; ai_near: number; ai_tool_max: number;
  db_mb: number; move_mb: number; incidents: Inc[]; fw: Fw; bots?: { na?: string; usual: number; before: number; who: { t: string; n: number }[] }; limits: { denyHour: number; authHour: number; dbYellow: number };
};

const BOT: Record<string, string> = { off: 'выключена', log: 'только записывает', challenge: 'проверка', deny: 'блок' };
const when = (iso: string) => {
  const d = new Date(iso);
  return `${d.toDateString() === new Date().toDateString() ? '' : `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} `}${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
};

async function call(body: Record<string, unknown>) {
  const t = await accessToken();
  const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ op: 'sec', ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error === 'nosql' ? 'Нужно запустить security-watch.sql в Supabase.' : String(j.error || r.status));
  return j;
}

export function HakimSec() {
  const [s, setS] = useState<Sec | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');

  const load = () => call({ act: 'state' }).then((j) => { setS(j as Sec); setErr(''); }).catch((e) => setErr(String(e.message || e)));
  useEffect(() => { load(); }, []);

  const act = async (k: string, body: Record<string, unknown>, ok: string) => {
    setBusy(k); setErr(''); setDone('');
    try { const j = await call(body); setS((x) => (x ? { ...x, fw: j.fw } : x)); setDone(ok); } catch (e) { setErr(String((e as Error).message || e)); } finally { setBusy(''); }
  };

  if (!s) return <section className="adm-box"><p className="tiny">{err || 'Хаким смотрит, что творится…'}</p></section>;

  const L = s.limits;
  const open = s.incidents.filter((i) => !i.closed);
  const red = open.some((i) => i.level === 'red');
  const fw = s.fw || ({ url: '' } as Fw);
  const attack = fw.attack;

  return (
    <>
      <section className="adm-box hk-box">
        <div className={`hk-ok ${red ? 'bad' : ''}`}><i className={`hk-dot ${red ? 'r' : open.length ? 'y' : ''}`} />
          {red ? 'Похоже на атаку: смотри ниже' : open.length ? 'Есть что посмотреть' : 'Всё спокойно, атак нет'}
        </div>
        <p className="tiny">Проверяю каждые 15 минут. Срочное пришлёт Хадиджа, даже ночью.</p>
        <div className="hk-kpi hks-kpi">
          <div><b className={s.deny_hour > L.denyHour ? 'hks-r' : ''}>{s.deny_hour}</b><small>отказов лимитов за час</small><small className="hk-d">за сутки {s.deny_day}</small></div>
          <div><b className={s.new_auth_hour > L.authHour ? 'hks-r' : ''}>{s.new_auth_hour}</b><small>новых входов за час</small><small className="hk-d">за сутки {s.new_auth_day}</small></div>
          <div><b className={s.db_mb > L.dbYellow ? 'hks-y' : ''}>{s.db_mb} МБ</b><small>база из 8 ГБ</small><i className="hks-bar"><i style={{ width: `${Math.min(100, s.db_mb / 81.92)}%` }} /></i></div>
        </div>
      </section>

      <section className="adm-box">
        <h3>Защита сайта (Vercel)</h3>
        {fw.na ? (
          <p className="tiny">Не вижу Firewall: {fw.na}. <a href={fw.url} target="_blank" rel="noreferrer">Открыть в Vercel</a></p>
        ) : (
          <>
            <p className="hks-line"><span>Защита от ботов</span><b>{BOT[fw.bot || 'off'] || fw.bot}</b></p>
            {fw.ai && <p className="hks-line"><span>Роботы ИИ (ChatGPT, Claude)</span><b className={fw.ai.length ? 'hks-r' : ''}>{fw.ai.length ? `закрыты: ${fw.ai.join(', ')}` : 'проходят'}</b></p>}
            {s.bots && <p className="hks-line"><span>Заходы роботов ИИ за 7 дней</span><b>{s.bots.na ? 'не удалось посчитать' : s.bots.who.map((w) => `${w.t} ${w.n}`).join(' · ')}</b></p>}
            <p className="hks-line"><span>Правила и лимиты</span><b>{(fw.rules || []).length}</b></p>
            {!!fw.blocked && <p className="hks-line"><span>Заблокировано адресов</span><b>{fw.blocked}</b></p>}
            <p className="hks-line"><span>Режим атаки</span><b className={attack ? 'hks-r' : ''}>{attack ? `включён${attack.until ? ` до ${when(new Date(attack.until).toISOString())}` : ''}` : 'выключен'}</b></p>
          </>
        )}
        <div className="hk-btns">
          {attack
            ? <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => act('attack', { act: 'attack', on: false }, 'Режим атаки выключен.')}>{busy === 'attack' ? 'Выключаю…' : 'Выключить режим атаки'}</button>
            : <button type="button" className="pri-btn hk-red" disabled={!!busy} onClick={() => act('attack', { act: 'attack', on: true }, 'Режим атаки включён на час: все посетители проходят невидимую проверку браузера.')}>{busy === 'attack' ? 'Включаю…' : 'Режим атаки на 1 час'}</button>}
          {fw.url && <a className="link-btn" href={fw.url} target="_blank" rel="noreferrer">Firewall в Vercel</a>}
        </div>
        <p className="tiny">Режим атаки: каждый посетитель на час проходит невидимую проверку браузера, известные роботы (Google, ChatGPT) проходят без неё. Включай, только когда Хаким или Хадиджа пишут о всплеске.</p>
      </section>

      <section className="adm-box">
        <h3>Кто упирался в лимиты (сутки)</h3>
        {s.top.length ? s.top.map((x) => (
          <div key={`${x.kind}${x.who}`} className="hks-row">
            <div><b>{x.shown}</b><small>{x.name} · {x.n} · последний раз {when(x.last)}</small></div>
            {x.ip && <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => act(`b${x.who}`, { act: 'block', ip: x.ip, why: `${x.name}: ${x.n}` }, `Адрес ${x.shown} заблокирован. Снять блок можно в Vercel → Firewall → Rules.`)}>{busy === `b${x.who}` ? '…' : 'Заблокировать'}</button>}
          </div>
        )) : <p className="tiny">Никто не упирался в лимиты. Обычный человек до них не доходит.</p>}
        {!!s.ai_near && <p className="tiny">Близко к 30 вопросам помощника сегодня: {s.ai_near} чел. Это нормально для активных людей.</p>}
      </section>

      {!!s.incidents.length && (
        <section className="adm-box">
          <h3>Что было</h3>
          {s.incidents.map((i) => (
            <div key={`${i.k}${i.opened}`} className="hks-row"><div><b><i className={`hk-dot ${i.closed ? '' : i.level === 'red' ? 'r' : 'y'}`} /> {i.title}</b><small>{when(i.opened)}{i.closed ? ` · закрыто ${when(i.closed)}` : ' · сейчас'}</small></div></div>
          ))}
        </section>
      )}
      {(err || done) && <p className={`tiny ${err ? 'hk-warn' : ''}`}>{err || done}</p>}
    </>
  );
}
