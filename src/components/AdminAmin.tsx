import { useEffect, useRef, useState } from 'react';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { fbSet } from '../feedback';
import { AMIN_REDIRECT, aminAct, aminApp, aminLoad, aminOff, aminOp, type AminCat, type AminMail, type AminState } from '../amin';
import { TeamFace } from './TeamFace';
import { channelByName, ownerName } from '../channels';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';

// «Штаб» → Амин (06.12.2026, макет /mnt/project-files/amin-mail утверждён): the company mail admin@ / hello@.
// His room: connecting Zoho once («Разрешить»), what came and where he put it, and the cards of «Решить»
// (AminCard): the letter, his draft, «Отправить» / «Поправить» (voice or text) / «Завтра» / «Не отвечать».
// A reply goes out only from «Отправить» here (api/_amin.js).

const TZ = 'Europe/Amsterdam';
const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
  const hm = d.toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  return day === today ? hm : `${d.toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' })}, ${hm}`;
};
const ago = (iso: string) => {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3600000);
  return h < 1 ? 'только что' : h < 24 ? `${h} ч назад` : `${Math.floor(h / 24)} дн назад`;
};
const CAT: Record<AminCat, [string, string]> = {
  owner: ['тебе', 'inv'], user: ['вопрос', 'q'], service: ['сервис', 'svc'], spam: ['спам', 'spam'], info: ['для сведения', 'info'],
};
export const aminTag = (m: AminMail): [string, string] => (m.susp ? ['подозрительно', 'bug'] : m.cat === 'owner' && m.tag ? [m.tag, 'inv'] : CAT[m.cat]);

function useMic(set: (f: (x: string) => string) => void) {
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
      if (e && !t0) { setErr('Не получилось распознать. Попробуй ещё раз или напиши.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

const ERR: Record<string, string> = {
  plan: 'Zoho не пускает Амина к почте на бесплатном тарифе. Нужен тариф Mail Lite (около €0,90 в месяц за ящик).',
  zoho: 'Zoho не принял письмо. Попробуй ещё раз через минуту.',
  model: 'Не получилось переписать, попробуй ещё раз.',
  state: 'Это письмо уже отправлено или закрыто. Обнови страницу.',
  nosecret: 'Отправка работает только на основном сайте living-muslim.app.',
  net: 'Нет связи. Попробуй ещё раз.',
};

/** One letter in «Решить» (and in his room): what they want, the draft, one tap. */
export function AminCard({ m, reload }: { m: AminMail; reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [fix, setFix] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState(m.draft);
  const [busy, setBusy] = useState<'' | 'send' | 'fix' | 'act'>('');
  const [msg, setMsg] = useState('');
  const mic = useMic(setQ);
  useEffect(() => setDraft(m.draft), [m.draft]);
  const reply = m.cat === 'owner' || m.cat === 'user';
  const send = async () => {
    if (!draft.trim() || busy) return;
    if (!confirm(`Отправить ответ на ${m.from_addr} с hello@living-muslim.app?`)) return;
    setBusy('send'); setMsg('');
    const r = await aminOp<{ ok?: boolean }>({ act: 'send', id: m.id, text: edit ?? draft });
    setBusy('');
    if (r.ok) {
      if (m.fb_id) await fbSet(m.fb_id, 'done', 'Ответили по почте.').catch(() => {});
      reload();
    } else setMsg(ERR[r.error || ''] || 'Не отправилось. Попробуй ещё раз.');
  };
  const redraft = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    setBusy('fix'); setMsg('');
    const r = await aminOp<{ draft?: string }>({ act: 'redraft', id: m.id, ask: text });
    setBusy('');
    if (r.draft) { setDraft(r.draft); setQ(''); setFix(false); } else setMsg(ERR[r.error || ''] || 'Не получилось переписать.');
  };
  const act = async (a: 'skip' | 'later' | 'done') => {
    setBusy('act');
    try { await aminAct(m.id, a); if (a === 'skip' && m.fb_id) await fbSet(m.fb_id, 'closed').catch(() => {}); } catch { alert('Не сохранилось. Проверь интернет.'); }
    setBusy(''); reload();
  };
  const saveEdit = async () => {
    if (edit === null || edit.trim().length < 5) return;
    try { await aminAct(m.id, 'draft', edit.trim()); setDraft(edit.trim()); setEdit(null); } catch { alert('Не сохранилось.'); }
  };
  return (
    <div className="amn-card">
      <div className="amn-t">{m.gist || m.subject}</div>
      <div className="tiny amn-from">{m.from_name || m.from_addr} · {ago(m.at)}{m.cat === 'service' && m.svc ? ` · ${m.svc}` : ''}{m.cat === 'service' && channelByName(m.svc) ? ` → ${ownerName(channelByName(m.svc))}` : ''}{m.lang && m.lang !== 'ru' ? ` · ${m.lang.toUpperCase()}` : ''}</div>
      {m.susp && <p className="amn-susp">⚠ Похоже на обман или фишинг. Не переходи по ссылкам из письма и не отвечай на просьбы о деньгах.</p>}
      <button type="button" className="link-btn amn-open" onClick={() => setOpen((v) => !v)}>{open ? 'Свернуть письмо' : 'Показать письмо'}</button>
      {open && (
        <div className="amn-letter">
          <small>От: {m.from_name ? `${m.from_name} <${m.from_addr}>` : m.from_addr}{'\n'}Тема: {m.subject || '—'}{'\n'}{when(m.at)}</small>
          <p>{m.body || '—'}</p>
        </div>
      )}
      {reply && !m.susp && (edit !== null ? (
        <div className="amn-draft">
          <div className="amn-dh">Черновик · сам</div>
          <textarea rows={8} value={edit} maxLength={6000} onChange={(e) => setEdit(e.target.value)} />
          <div className="kt-row"><button type="button" className="ghost-btn" onClick={() => setEdit(null)}>Отмена</button><button type="button" className="pri-btn" onClick={saveEdit}>Сохранить</button></div>
        </div>
      ) : draft ? (
        <div className="amn-draft">
          <div className="amn-dh">Черновик{m.draft_v > 1 ? ` · версия ${m.draft_v}` : ''}<span>с hello@ на {m.from_addr}</span></div>
          <p>{draft}</p>
          <button type="button" className="link-btn amn-self" onClick={() => setEdit(draft)}>✎ Изменить самому</button>
        </div>
      ) : <p className="tiny">Черновика нет. Нажми «Поправить» и скажи, что ответить.</p>)}
      {fix && (
        <div className="amn-fix">
          <div className="kt-chips">
            {['Короче', 'Теплее', 'Официальнее', 'Предложи созвон', 'По-английски'].map((c) => <button key={c} type="button" disabled={!!busy} onClick={() => redraft(c)}>{c}</button>)}
          </div>
          <form className={`hk-input kt-ask${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void redraft(q); }}>
            <button type="button" className="hk-mic" aria-label={mic.rec ? 'Остановить запись' : 'Сказать голосом'} onClick={() => mic.start(q.trim())}>{mic.rec ? '■' : '🎤'}</button>
            <textarea value={q} rows={1} maxLength={800} readOnly={mic.rec} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори… Нажми ■, когда закончишь' : 'Скажи, как ответить…'} />
            <button type="submit" className="hk-send" disabled={!!busy || !q.trim()} aria-label="Переписать">➤</button>
          </form>
          {mic.err && <p className="tiny">{mic.err}</p>}
          {busy === 'fix' && <p className="tiny">Амин переписывает…</p>}
        </div>
      )}
      {msg && <p className="tiny amn-err">{msg}</p>}
      {reply && !m.susp ? (
        <div className="kt-acts amn-acts">
          <button type="button" className="p" disabled={!!busy || !draft} onClick={send}>{busy === 'send' ? 'Отправляю…' : 'Отправить'}</button>
          <button type="button" disabled={!!busy} onClick={() => setFix((v) => !v)}>{fix ? 'Свернуть' : 'Поправить'}</button>
          <button type="button" disabled={!!busy} onClick={() => act('later')}>Завтра</button>
          <button type="button" className="n" disabled={!!busy} onClick={() => act('skip')}>Не отвечать</button>
        </div>
      ) : (
        <div className="kt-acts amn-acts">
          <button type="button" className="p" disabled={!!busy} onClick={() => act('done')}>Понятно</button>
          {m.susp && <button type="button" className="n" disabled={!!busy} onClick={() => act('skip')}>Не отвечать</button>}
        </div>
      )}
    </div>
  );
}

function Connect({ s, reload }: { s: AminState; reload: () => void }) {
  const [id, setId] = useState('');
  const [sec, setSec] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');
  const save = async () => {
    setBusy(true);
    try { if (await aminApp(id, sec)) { setId(''); setSec(''); reload(); } else setMsg('Проверь Client ID и Client Secret: что-то короткое.'); } catch { setMsg('Не сохранилось. Проверь, что amin.sql запущен.'); }
    setBusy(false);
  };
  const allow = async () => {
    setBusy(true); setMsg('');
    const r = await aminOp<{ url?: string }>({ act: 'start' });
    setBusy(false);
    if (r.url) location.href = r.url;
    else setMsg(r.error === 'nosecret' ? 'Подключать нужно на основном сайте living-muslim.app.' : 'Не получилось открыть Zoho. Попробуй ещё раз.');
  };
  return (
    <div className="amn-connect">
      <div className="amn-hire">
        <TeamFace id="amin" size={86} status="sleep" />
        <h3>Амин</h3>
        <p>«Доверенный». Разбирает почту <b>admin@</b> и <b>hello@living-muslim.app</b>, пишет черновики ответов. Отправляет только после твоего «Отправить».</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Что он сможет</b>читать входящие · раскладывать по папкам · писать черновики · отправлять с hello@ после «Отправить»</div>
      <div className="amn-can"><b className="no">✕ Чего не сможет</b>удалять письма навсегда · менять настройки и пароль ящика · отправлять сам</div>
      {!s.has_app ? (
        <div className="amn-steps">
          <b>Шаг 1 из 2 · ключ для Амина в Zoho (2 минуты, один раз)</b>
          <ol>
            <li>Открой <a href="https://api-console.zoho.eu" target="_blank" rel="noreferrer">api-console.zoho.eu</a> (вход тот же, что в почту).</li>
            <li>«Add Client» → «Server-based Applications».</li>
            <li>Client Name: <code>Living Muslim Амин</code>, Homepage URL: <code>https://living-muslim.app</code>.</li>
            <li>Authorized Redirect URIs: <code>{AMIN_REDIRECT}</code> <button type="button" className="link-btn" onClick={() => { void navigator.clipboard?.writeText(AMIN_REDIRECT); setCopied(true); }}>{copied ? 'скопировано ✓' : 'копировать'}</button></li>
            <li>«Create» и скопируй сюда Client ID и Client Secret.</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Client ID" autoComplete="off" spellCheck={false} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder="Client Secret" type="password" autoComplete="off" spellCheck={false} />
          <button type="button" className="pri-btn" disabled={busy || id.trim().length < 10 || sec.trim().length < 10} onClick={save}>Сохранить</button>
          <p className="tiny">Ключ хранится только на сервере, телефон его больше не видит.</p>
        </div>
      ) : (
        <div className="amn-steps">
          <b>Шаг 2 из 2 · разреши доступ</b>
          <p className="tiny">Откроется окно Zoho. Проверь, что там admin@living-muslim.app, и нажми «Accept» («Разрешить»). Потом вернёшься сюда.</p>
          <button type="button" className="pri-btn amn-allow" disabled={busy} onClick={allow}>Разрешить в Zoho</button>
          <button type="button" className="link-btn" onClick={async () => { if (confirm('Ввести ключ заново?')) { await aminOff().catch(() => {}); reload(); } }}>Ввести другой ключ</button>
        </div>
      )}
      {s.st?.block && <p className="amn-warn">{ERR.plan}</p>}
      {msg && <p className="tiny amn-err">{msg}</p>}
      <p className="tiny">Забрать доступ можно в любой момент: «Уволить» здесь или в Zoho → Connected Apps.</p>
    </div>
  );
}

const BACK: Record<string, string> = {
  ok: 'Амин подключён. Первую почту разберёт в ближайшие 5 минут, или нажми «Проверить сейчас».',
  plan: ERR.plan,
  denied: 'Ты нажал «Отклонить» в Zoho. Амин почту не читает.',
  state: 'Окно Zoho устарело. Нажми «Разрешить в Zoho» ещё раз.',
  token: 'Zoho не выдал доступ. Проверь Redirect URI в api-console.zoho.eu и попробуй ещё раз.',
  norefresh: 'Zoho не выдал постоянный доступ. Попробуй «Разрешить» ещё раз.',
  apierr: 'Доступ есть, но Zoho не ответил. Нажми «Проверить сейчас» через минуту.',
  nosecret: 'Подключать нужно на основном сайте living-muslim.app.',
  error: 'Что-то пошло не так. Попробуй ещё раз.',
};

/** The room: connect, what came, where it went, letters waiting. */
export function AdminAmin({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<AminState | null | 'err'>(null);
  const [back] = useState(() => { try { const v = sessionStorage.getItem('lm.aminRes') || ''; sessionStorage.removeItem('lm.aminRes'); return v; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [show, setShow] = useState<AminCat | null>(null);
  const [view, setView] = useState<'mail' | 'ask'>('mail');
  const load = () => aminLoad(14).then((x) => setS(x ?? 'err')).catch(() => setS('err'));
  const reload = () => { void load(); onChange?.(); };
  useEffect(() => { void load(); }, []);
  if (s === null) return <p className="page-sub">Загружаю…</p>;
  if (s === 'err') return <p className="page-sub">Не загрузилось. Проверь, что amin.sql запущен и ты вошёл почтой владельца.</p>;
  const top = back && <p className={`amn-back${back === 'ok' ? ' ok' : ''}`}>{BACK[back] || BACK.error}</p>;
  if (!s.connected) return <div className="amn-room">{top}<Connect s={s} reload={reload} /></div>;
  const day = Date.now() - 86400000;
  const recent = s.mails.filter((m) => Date.parse(m.at) > day);
  const n = (c: AminCat) => recent.filter((m) => m.cat === c).length;
  const wait = s.mails.filter((m) => m.status === 'wait');
  const later = s.mails.filter((m) => m.status === 'later');
  const AUTO = ['mail', 'repeat', 'amin', 'claude'];
  const auto = s.mails.filter((m) => m.status === 'done' && AUTO.includes(m.closed_by || '')).slice(0, 20);
  const check = async () => {
    setBusy(true); setNote('');
    const r = await aminOp<{ r?: string }>({ act: 'check' });
    setBusy(false);
    setNote(r.r?.startsWith('ok') ? 'Проверил почту.' : r.error === 'nosecret' ? ERR.nosecret : `Не получилось: ${r.r || r.error || 'нет связи'}`);
    reload();
  };
  const sorted: [AminCat, string, string][] = [
    ['spam', s.rules?.spam === 'ask' ? 'Похоже на спам (оставил во входящих)' : 'Спам и рассылки → папка «Амин · убрано»', '🗑'],
    ['service', 'Сервисы → хозяевам каналов', ''],
    ['user', 'Вопросы людей → «Обращения» + ответ тебе', ''],
    ['info', 'Только для сведения', '✓'],
  ];
  return (
    <div className="amn-room">
      {top}
      <RashidInbox to="amin" note="Письма Амин отправляет только после твоего «Отправить»." />
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'mail'} onClick={() => setView('mail')}>Почта</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
      </div>
      {view === 'ask' ? <AgentAsk agent="amin" /> : <>
      <div className="kv amn-kv"><div><b>{recent.length}</b>за сутки</div><div><b>{wait.length}</b>ждут тебя</div><div><b>{later.length}</b>на завтра</div></div>
      <p className="tiny">{s.email || 'admin@living-muslim.app'} · отвечает с {s.from || 'hello@living-muslim.app'}{s.st?.last ? ` · проверил ${when(s.st.last)}` : ''}{s.rules?.on === false ? ' · на паузе' : ''}</p>
      {s.st?.block ? <p className="amn-warn">{ERR.plan}</p> : s.st?.error ? <p className="amn-warn">Последняя проверка не прошла: {s.st.error}</p> : null}
      {wait.length > 0 && <div className="hq-sec"><span>Ждут тебя · {wait.length}</span><i>в «Решить»</i></div>}
      {wait.map((m) => <div key={m.id} className="hq-dec"><div className="hq-dec-h"><span className={`hq-tag ${aminTag(m)[1]}`}>{aminTag(m)[0]}</span></div><AminCard m={m} reload={reload} /></div>)}
      <div className="hq-sec"><span>Разобрал сам · за сутки</span></div>
      {sorted.map(([c, t, ic]) => (
        <button key={c} type="button" className="amn-box" onClick={() => setShow(show === c ? null : c)}>
          {ic ? <span className="amn-ic">{ic}</span> : <TeamFace id={c === 'service' ? 'hakim' : 'fb'} size={24} />}<span>{t}</span><b>{n(c)}</b>
        </button>
      )).flatMap((el, i) => {
        const c = sorted[i][0];
        if (show !== c) return [el];
        const list = s.mails.filter((m) => m.cat === c).slice(0, 20);
        return [el, (
          <div key={`${c}l`} className="amn-list">
            {!list.length && <p className="tiny">За две недели писем нет.</p>}
            {list.map((m) => (
              <div key={m.id} className="amn-li">
                <span><b>{m.from_name || m.from_addr}</b> · {m.gist || m.subject}<small> · {when(m.at)}{m.status === 'sent' ? ' · отвечено ✓' : ''}</small></span>
                {m.status !== 'sent' && m.status !== 'wait' && <button type="button" className="link-btn" onClick={async () => { await aminAct(m.id, 'owner').catch(() => {}); reload(); }}>Это мне</button>}
              </div>
            ))}
          </div>
        )];
      })}
      {later.length > 0 && (
        <details className="kt-old"><summary>На завтра · {later.length}</summary>
          {later.map((m) => <div key={m.id} className="amn-li"><span><b>{m.from_name || m.from_addr}</b> · {m.gist}</span><button type="button" className="link-btn" onClick={async () => { await aminAct(m.id, 'back').catch(() => {}); reload(); }}>Сейчас</button></div>)}
        </details>
      )}
      {auto.length > 0 && (
        <details className="kt-old amn-auto"><summary>Убрал сам · {auto.length} <small>уже сделано</small></summary>
          <p className="tiny">Эти карточки я закрыл сам: работа уже сделана или письмо устарело. Если ошибся, нажми «Вернуть».</p>
          {auto.map((m) => (
            <div key={m.id} className="amn-li"><span><b>{m.svc || m.from_name || m.from_addr}</b> · {m.gist || m.subject}<small> · {m.closed_note || 'уже сделано'}{m.closed_by === 'claude' ? ' (Claude)' : ''}</small></span>
              <button type="button" className="link-btn" onClick={async () => { await aminAct(m.id, 'back').catch(() => {}); reload(); }}>Вернуть</button></div>
          ))}
        </details>
      )}
      <details className="kt-old"><summary>Отправленные и без ответа</summary>
        {s.mails.filter((m) => m.status === 'sent' || m.status === 'skip').slice(0, 20).map((m) => (
          <div key={m.id} className="amn-li"><span><b>{m.from_name || m.from_addr}</b> · {m.gist}<small> · {m.status === 'sent' ? 'отправлено ✓' : 'без ответа'}</small></span>
            {m.status === 'skip' && <button type="button" className="link-btn" onClick={async () => { await aminAct(m.id, 'back').catch(() => {}); reload(); }}>Вернуть</button>}</div>
        ))}
      </details>
      <div className="kt-row amn-tools">
        <button type="button" className="ghost-btn" disabled={busy} onClick={check}>{busy ? 'Проверяю…' : '↻ Проверить почту сейчас'}</button>
        <button type="button" className="link-btn" onClick={async () => { if (confirm('Уволить Амина? Он забудет ключи Zoho и перестанет читать почту. Письма в ящике останутся.')) { await aminOff().catch(() => {}); reload(); } }}>Уволить</button>
      </div>
      {note && <p className="tiny">{note}</p>}
      </>}
    </div>
  );
}
