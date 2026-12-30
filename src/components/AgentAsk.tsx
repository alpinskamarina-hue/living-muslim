// «Спросить» in the room of one assistant (07.12.2026, Ильгиз: «чтобы у всех помощников была отдельная вкладка
// "Спросить"»). The assistant answers by itself from its own data (api/_agent_ask.js, op 'agent'); an assistant with
// rules (Хабар, Башир, Мухтасиб) offers «Запомнить» for a lasting instruction. The talk stays while the tab is open.
import { useEffect, useRef, useState } from 'react';
import { accessToken } from '../auth';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { TeamFace } from './TeamFace';
import { TaskOffer } from './RashidInbox';
import { khabarRemember } from '../khabar';
import { bashirCfgSet, bashirLoad } from '../bashir';
import { mhCfgSet, mhLoad } from '../muhtasib';
import { AiWork } from './Prog';

export type AskAgent = 'khadija' | 'katiba' | 'amin' | 'khazin' | 'khabar' | 'bashir' | 'safir' | 'kutubi' | 'muallim' | 'muhtasib' | 'fb' | 'mentor';

const CHIPS: Record<AskAgent, string[]> = {
  khadija: ['Что мне важно сегодня?', 'Что было срочного за неделю?', 'Кто из команды ждёт моего решения?'],
  katiba: ['Какие посты зашли лучше всего?', 'Что у тебя в черновиках?', 'Какие статьи блога ждут меня?'],
  amin: ['Что важного пришло на почту?', 'Кому нужно ответить?', 'Были письма от инвесторов или партнёров?'],
  khazin: ['Сколько ушло за месяц и на что?', 'Самый дорогой помощник', 'Что спишут в ближайшие дни?', 'Где кончатся деньги?'],
  khabar: ['Что главное в умме за неделю?', 'Почему ты пропустил новости?', 'Какие источники работают хуже?'],
  bashir: ['Где мы получили больше всего переходов?', 'Какие находки ждут меня?', 'Где ещё стоит искать людей?'],
  safir: ['Что вышло за неделю и что зашло?', 'Сколько потрачено на видео?', 'Что ждёт моего решения?'],
  fb: ['О чём чаще всего пишут?', 'Кто застрял и на чём?', 'Какие ошибки находят люди?'],
  kutubi: ['Какие книги ждут меня?', 'Что нового на полках?', 'Найди книгу по сире'],
  mentor: ['Сколько человек занимались вчера?', 'Какие сервисы выбирают чаще?', 'Где ты отвечал слабо?'],
  muallim: ['Какие курсы ждут меня?', 'Сколько стоил последний курс?', 'Что делаешь сейчас?'],
  muhtasib: ['Что сейчас в очереди?', 'Какие жалобы были за неделю?', 'Кто чаще всего нарушает?'],
};
const NAME: Record<AskAgent, [string, boolean]> = {
  khadija: ['Хадиджу', true], katiba: ['Марьям', true], amin: ['Амина', false], khazin: ['Хазина', false],
  khabar: ['Хабара', false], bashir: ['Башира', false], safir: ['Сафира', false], kutubi: ['Кутуби', false], muallim: ['Муаллима', false], mentor: ['Наставника', false], muhtasib: ['Мухтасиба', false], fb: ['«Обращения»', false],
};

async function remember(agent: AskAgent, t: string) {
  if (agent === 'khabar') { await khabarRemember(t, 'из чата'); return 'в «Навыки»'; }
  if (agent === 'bashir') {
    const s = await bashirLoad(1);
    const voice = s?.cfg?.voice ?? [];
    if (!voice.includes(t)) await bashirCfgSet({ voice: [...voice, t].slice(-20) });
    return 'в «Голос»';
  }
  if (agent === 'muhtasib') {
    const s = await mhLoad(1);
    const rules = s?.cfg?.rules ?? [];
    if (!rules.some((r) => r.t === t)) await mhCfgSet({ rules: [...rules, { id: `r${Date.now().toString(36)}`, t, on: true, at: new Date().toISOString(), from: 'из чата' }].slice(-30) });
    return 'в «Навыки»';
  }
  return '';
}

export function useMic(set: (f: (x: string) => string) => void) {
  const mic = useRef<Listening | null>(null);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => () => mic.current?.abort(), []);
  const start = (before: string) => {
    if (rec) { mic.current?.stop(); return; }
    setErr(''); hush();
    if (!sttAvailable()) { setErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона.'); return; }
    const l = listen('ru-RU', (t) => set(() => (before ? `${before} ${t}` : t)), (t0, e) => {
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

type Line = { me: boolean; t: string; rule?: string; saved?: string; task?: { to: string; t: string } };
const store = (a: AskAgent) => `lm.ask.${a}`;

/** ctx: the post of the «Новый пост» window (Сафир, 17.12.2026) goes with every question; its own history (box) and chips. */
export function AgentAsk({ agent, onRule, ctx, box, chips, hint }: { agent: AskAgent; onRule?: () => void; ctx?: string; box?: string; chips?: string[]; hint?: string }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<Line[]>(() => { try { return JSON.parse(sessionStorage.getItem(store(agent) + (box ? `.${box}` : '')) || '[]') as Line[]; } catch { return []; } });
  useEffect(() => { try { sessionStorage.setItem(store(agent) + (box ? `.${box}` : ''), JSON.stringify(lines.slice(-20))); } catch { /* */ } }, [agent, box, lines]);
  const mic = useMic(setQ);
  const [who, she] = NAME[agent];
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const hist = lines.map((l) => ({ me: l.me, t: l.t }));
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    let r: { say?: string; rule?: string | null; task?: { to: string; t: string } | null; error?: string } = {};
    try {
      const tok = await accessToken();
      const res = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` }, body: JSON.stringify({ op: 'agent', agent, q: text, hist, ...(ctx ? { ctx: ctx.slice(0, 6000) } : {}) }) });
      r = await res.json().catch(() => ({ error: 'net' }));
    } catch { r = { error: 'net' }; }
    setBusy(false);
    setLines((l) => [...l, { me: false, t: r.say || (r.error === 'owner' ? 'Это только для владельца.' : 'Не получилось ответить. Попробуй ещё раз.'), rule: r.rule || undefined, task: r.task || undefined }]);
  };
  const keep = async (i: number, t: string) => {
    try { const where = await remember(agent, t); setLines((l) => l.map((x, j) => (j === i ? { ...x, saved: where } : x))); onRule?.(); } catch { alert('Не сохранилось.'); }
  };
  return (
    <div className="kt-fix rsd-chat agt-ask">
      <p className="tiny">{hint ? hint : agent === 'fb' ? 'Спроси, что пишут люди: ответ по обращениям за 30 дней.' : `Спроси ${who} о ${she ? 'её' : 'его'} работе: ${she ? 'она' : 'он'} ответит по своим данным.`}{agent === 'khabar' || agent === 'bashir' || agent === 'muhtasib' ? ' Если скажешь «всегда…» или «никогда…», предложит запомнить как правило.' : ''}</p>
      {lines.map((l, i) => (
        <div key={i} className="rsd-line">
          <p className={l.me ? 'me' : 'her'}>{!l.me && <TeamFace id={agent} size={20} />}{l.t}</p>
          {l.rule && (l.saved != null ? <p className="her bs-mem">✓ Запомнил{she ? 'а' : ''}: «{l.rule}». Правило {l.saved}.</p>
            : <div className="rsd-mem"><span>Запомнить как правило? «{l.rule}»</span><button type="button" className="ghost-btn" onClick={() => keep(i, l.rule!)}>Запомнить</button></div>)}
          {l.task && <TaskOffer task={l.task} from={`chat:${agent}`} />}
        </div>
      ))}
      {busy && <AiWork steps={['Получил вопрос', 'Смотрю свои данные и пишу ответ']} now={1} typical="обычно до 30 с" />}
      {!lines.length && <div className="kt-chips">{(chips || CHIPS[agent]).map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>}
      {lines.length > 0 && <button type="button" className="link-btn" onClick={() => setLines([])}>Начать заново</button>}
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={1500} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : `Спроси ${who}…`} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}
