import { useEffect, useRef, useState } from 'react';
import { TeamFace } from './TeamFace';
import {
  LN_ACCEPT, LN_KIND, LN_NAME, LN_SUGGEST, LN_TEAM, learnAdd, learnDecide, learnDoc, learnFileText, learnLoad, learnReread, learnRule, lnCounts, lnN, lnVerb,
  type LnAgent, type LnDoc, type LnKind, type LnRule, type LnState, type LnSuggest,
} from '../agentLearn';

// «Обучение» (07.12.2026, макет /mnt/project-files/learn/mockup.png утверждён Ильгизом): the shelf of one assistant
// (Штаб → Команда → помощник → «Обучение») and the team overview with the shared folder «Знания Living Muslim».
// Classes: .aln- only.

const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short' }) : '');
const FILE_ERR: Record<string, string> = { type: 'Такой файл не читаю: нужен PDF, Word (.docx) или TXT.', empty: 'В файле нет текста (может, это скан). Скопируй текст и добавь как «Текст».', big: 'Файл больше 40 МБ. Раздели его на части.' };

function Ft({ kind }: { kind: LnKind }) {
  return <span className={`aln-ft k-${kind}`}>{LN_KIND[kind][0]}</span>;
}

type View = { v: 'shelf' } | { v: 'add'; kind?: LnKind; title?: string; url?: string } | { v: 'doc'; id: number } | { v: 'where' };

/** The shelf of one assistant (or of the shared folder, agent 'all'). */
export function AgentLearn({ agent }: { agent: LnAgent }) {
  const [s, setS] = useState<LnState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<View>({ v: 'shelf' });
  const load = async () => { try { setS(await learnLoad()); setErr(''); } catch { setErr('Не загрузилось. Если это первый раз, нужно запустить learn.sql в Supabase.'); } };
  useEffect(() => { void load(); }, []);
  const docs = (s?.docs ?? []).filter((d) => d.agent === agent);
  const c = lnCounts(s, agent);
  const shared = agent === 'all' ? null : lnCounts(s, 'all');
  const name = LN_NAME[agent];

  if (view.v === 'add') return <Add agent={agent} preset={view} onBack={() => setView({ v: 'shelf' })} onDone={async (id) => { await load(); setView(id ? { v: 'doc', id } : { v: 'shelf' }); }} />;
  if (view.v === 'doc') {
    const d = (s?.docs ?? []).find((x) => x.id === view.id);
    return d ? <Doc d={d} rules={(s?.rules ?? []).filter((r) => r.doc === d.id)} reload={load} onBack={() => setView({ v: 'shelf' })} /> : <p className="tiny">Загружаю…</p>;
  }
  if (view.v === 'where') return <Where agent={agent} s={s} onBack={() => setView({ v: 'shelf' })} onTake={(x) => setView({ v: 'add', kind: x.kind, title: x.title, url: x.url })} />;

  const own = (s?.rules ?? []).filter((r) => r.agent === agent && r.doc == null);
  return (
    <div className="aln">
      {err && <p className="aln-err">{err}</p>}
      <div className="aln-hero">
        <div className="aln-k">{agent === 'all' ? 'Знания Living Muslim · читают все 9' : `Полка: ${name}`}</div>
        <div className="aln-kp">
          <div><b>{c.docs}</b><small>материалов</small></div>
          <div><b>{c.on}</b><small>правил работает</small></div>
          <div><b>{c.used}</b><small>раз подобрал{agent === 'all' ? 'и' : lnVerb(agent, '', 'а')} кусок</small></div>
        </div>
      </div>
      <div className="aln-row2">
        <button type="button" className="aln-add" onClick={() => setView({ v: 'add' })}>＋ Добавить материал</button>
        <button type="button" className="aln-where" onClick={() => setView({ v: 'where' })}>Где взять?</button>
      </div>
      {c.prop > 0 && <p className="aln-wait">✦ Ждут твоего «Принять»: {lnN(c.prop, 'правило', 'правила', 'правил')}. Открой материал с отметкой ✦.</p>}
      {docs.length === 0 ? (
        <p className="tiny">{agent === 'all'
          ? 'Здесь то, что должен знать каждый помощник: о проекте, аудитории, тоне, запретных темах. Нажми «Где взять?», там 5 готовых пунктов.'
          : `Полка пустая. Дай ${name} руководство, ссылку, свою заметку или пример. ${lnVerb(agent, 'Он прочитает', 'Она прочитает')}, перескажет и предложит 3–5 правил.`}</p>
      ) : (
        <div className="aln-box">
          {docs.map((d) => {
            const rs = (s?.rules ?? []).filter((r) => r.doc === d.id);
            const on = rs.filter((r) => r.status === 'on').length, prop = rs.filter((r) => r.status === 'prop').length;
            return (
              <button key={d.id} type="button" className="aln-doc" onClick={() => setView({ v: 'doc', id: d.id })}>
                <Ft kind={d.kind} />
                <span className="aln-t">
                  <b>{d.title || 'Без названия'}{prop > 0 && <i className="aln-new">✦ {prop}</i>}</b>
                  <small>{d.status === 'reading' ? 'читает…' : d.status === 'error' ? 'не дочитал, открой' : [
                    d.pages ? `${d.pages} стр.` : LN_KIND[d.kind][1].toLowerCase(),
                    lnN(on, 'правило', 'правила', 'правил') + (on ? ' работает' : ''),
                    d.used ? `подбирал ${lnN(d.used, 'раз', 'раза', 'раз')}` : '',
                  ].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <OwnRules agent={agent} rules={own} reload={load} />
      {shared && (
        <>
          <div className="aln-sec">Из общей папки команды</div>
          <p className="aln-box aln-small">«Знания Living Muslim»: {shared.docs ? `${lnN(shared.docs, 'материал', 'материала', 'материалов')}, ${lnN(shared.on, 'правило', 'правила', 'правил')}` : 'пока пусто'}. Читают все 9. Открыть её: Команда → «Обучение команды».</p>
        </>
      )}
    </div>
  );
}

/** The owner's own rules for this assistant (written by hand, not from a material). */
function OwnRules({ agent, rules, reload }: { agent: LnAgent; rules: LnRule[]; reload: () => void }) {
  const [t, setT] = useState('');
  const [never, setNever] = useState(false);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!t.trim()) return;
    setBusy(true);
    try { await learnRule(null, agent, t.trim(), never ? 'never' : 'do'); setT(''); setNever(false); reload(); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="aln-sec">Мои правила{rules.length ? ` · ${rules.length}` : ''}</div>
      <div className="aln-box">
        {rules.map((r) => <RuleRow key={r.id} r={r} reload={reload} />)}
        <form className="aln-own" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <input value={t} onChange={(e) => setT(e.target.value)} maxLength={400} placeholder="Своё правило, например: заголовок без капса" />
          <label><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} /> никогда</label>
          <button type="submit" className="aln-b p" disabled={busy || !t.trim()}>Добавить</button>
        </form>
      </div>
    </>
  );
}

/** A working rule: on/off, «Поправить», delete. */
function RuleRow({ r, reload }: { r: LnRule; reload: () => void }) {
  const [edit, setEdit] = useState(false);
  const [t, setT] = useState(r.t);
  const save = async () => { await learnRule(r.id, r.agent, t.trim()); setEdit(false); reload(); };
  return (
    <div className={`aln-rule${r.status === 'off' ? ' off' : ''}`}>
      <span className={`aln-ic${r.kind === 'never' ? ' never' : ''}`}>{r.kind === 'never' ? '⛔' : '✓'}</span>
      {edit ? (
        <form className="aln-edit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <textarea value={t} onChange={(e) => setT(e.target.value)} rows={2} maxLength={400} />
          <span><button type="submit" className="aln-b p">Сохранить</button><button type="button" className="aln-b" onClick={() => { setT(r.t); setEdit(false); }}>Отмена</button></span>
        </form>
      ) : (
        <span className="aln-t"><b>{r.t}</b><small>{r.page ? `стр. ${r.page} · ` : ''}{r.status === 'off' ? 'выключено' : 'работает'}{' · '}
          <button type="button" className="aln-lnk" onClick={() => setEdit(true)}>поправить</button>{' · '}
          <button type="button" className="aln-lnk" onClick={async () => { await learnDecide(r.status === 'off' ? [r.id] : [], [], r.status === 'off' ? [] : [r.id]); reload(); }}>{r.status === 'off' ? 'включить' : 'выключить'}</button>{' · '}
          <button type="button" className="aln-lnk" onClick={async () => { if (confirmDel()) { await learnDecide([], [r.id]); reload(); } }}>удалить</button>
        </small></span>
      )}
    </div>
  );
}
// a two-tap delete instead of a browser dialog
let armed = 0;
function confirmDel() { const now = Date.now(); if (now - armed < 4000) { armed = 0; return true; } armed = now; return false; }

/** One material: what it understood, the proposals with «Принять», the working rules, «Прочитать ещё раз». */
function Doc({ d, rules, reload, onBack }: { d: LnDoc; rules: LnRule[]; reload: () => Promise<void> | void; onBack: () => void }) {
  const props = rules.filter((r) => r.status === 'prop');
  const work = rules.filter((r) => r.status !== 'prop');
  const [pick, setPick] = useState<Set<number>>(() => new Set(props.map((r) => r.id)));
  const [edit, setEdit] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [delArm, setDelArm] = useState(false);
  useEffect(() => { setPick(new Set(props.map((r) => r.id))); }, [props.map((r) => r.id).join(',')]);
  const name = LN_NAME[d.agent];
  const accept = async () => {
    setBusy('acc');
    try {
      for (const [id, t] of Object.entries(edit)) if (t.trim()) await learnRule(Number(id), d.agent, t.trim());
      const on = props.filter((r) => pick.has(r.id)).map((r) => r.id);
      await learnDecide(on, props.filter((r) => !pick.has(r.id)).map((r) => r.id));
      setEdit({}); setSay(on.length ? `✓ Принято: ${lnN(on.length, 'правило', 'правила', 'правил')}. Работают с этой минуты.` : '');
      await reload();
    } finally { setBusy(''); }
  };
  const reread = async () => {
    setBusy('read'); setSay('');
    const r = await learnReread(d.id);
    setBusy('');
    setSay(r.ok ? '' : r.say || 'Не получилось, попробуй ещё раз.');
    await reload();
  };
  return (
    <div className="aln">
      <button type="button" className="aln-back" onClick={onBack}>‹ Полка</button>
      <div className="aln-box">
        <div className="aln-doc static"><Ft kind={d.kind} /><span className="aln-t"><b>{d.title || 'Без названия'}</b>
          <small>{[LN_KIND[d.kind][1], d.pages ? `${d.pages} стр.` : '', d.chars ? `${Math.round(d.chars / 1000)} тыс. знаков` : '', day(d.at), d.cost ? `чтение $${d.cost.toFixed(2)}` : '', d.used ? `подбирал ${lnN(d.used, 'раз', 'раза', 'раз')}` : ''].filter(Boolean).join(' · ')}</small>
          {d.src && /^https?:/.test(d.src) && <a href={d.src} target="_blank" rel="noreferrer" className="aln-src">{d.src.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}</a>}
        </span></div>
        {d.body && (d.kind === 'good' || d.kind === 'bad' || d.kind === 'text') && <p className="aln-quote">{d.body.slice(0, 600)}{d.body.length > 600 ? '…' : ''}</p>}
        {d.why && <p className="aln-why"><b>Почему {d.kind === 'good' ? 'хорошо' : d.kind === 'bad' ? 'плохо' : ''}:</b> {d.why}</p>}
      </div>
      {d.status === 'error' && <p className="aln-err">{d.note || 'Не дочитал.'}</p>}
      {busy === 'read' && <p className="aln-wait">{lnVerb(d.agent, 'Читает', 'Читает')}… большой файл занимает до 1–2 минут.</p>}
      {d.summary.length > 0 && (
        <>
          <div className="aln-sec">Что {lnVerb(d.agent, 'я понял', 'я поняла')}</div>
          <ul className="aln-box aln-sum">{d.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </>
      )}
      {d.note && d.status === 'ready' && <p className="aln-doubt">⚠ {d.note}</p>}
      {props.length > 0 && (
        <>
          <div className="aln-sec">{lnVerb(d.agent, 'Предлагаю', 'Предлагаю')} правила</div>
          <div className="aln-box">
            {props.map((r) => (
              <div key={r.id} className="aln-rule">
                <button type="button" className={`aln-cb${pick.has(r.id) ? ' on' : ''}`} aria-pressed={pick.has(r.id)} onClick={() => setPick((p) => { const n = new Set(p); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })}>{pick.has(r.id) ? '✓' : ''}</button>
                {r.id in edit
                  ? <textarea className="aln-ta" value={edit[r.id]} onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} rows={2} maxLength={400} />
                  : <span className="aln-t"><b>{r.kind === 'never' && !/^никогда/i.test(r.t) ? 'Никогда: ' : ''}{r.t}</b><small>{r.page ? `стр. ${r.page}` : ''}</small></span>}
              </div>
            ))}
          </div>
          <div className="aln-btns">
            <button type="button" className="aln-b p" disabled={!!busy} onClick={accept}>Принять {pick.size || ''}</button>
            <button type="button" className="aln-b" disabled={!!busy} onClick={() => setEdit(Object.fromEntries(props.map((r) => [r.id, edit[r.id] ?? r.t])))}>Поправить</button>
            <button type="button" className="aln-b" disabled={!!busy} onClick={async () => { setBusy('no'); try { await learnDecide([], props.map((r) => r.id)); await reload(); } finally { setBusy(''); } }}>Не то</button>
          </div>
        </>
      )}
      {say && <p className="aln-ok">{say}</p>}
      {work.length > 0 && (
        <>
          <div className="aln-sec">Правила из этого материала</div>
          <div className="aln-box">{work.map((r) => <RuleRow key={r.id} r={r} reload={reload} />)}</div>
        </>
      )}
      <div className="aln-btns">
        <button type="button" className="aln-b" disabled={!!busy} onClick={reread}>Перечитать</button>
        {d.agent === 'all'
          ? null
          : <button type="button" className="aln-b" disabled={!!busy} onClick={async () => { await learnDoc(d.id, 'move', 'all'); await reload(); onBack(); }}>В общую папку</button>}
        <button type="button" className={`aln-b${delArm ? ' red' : ''}`} disabled={!!busy} onClick={async () => { if (!delArm) { setDelArm(true); setTimeout(() => setDelArm(false), 4000); return; } await learnDoc(d.id, 'del'); await reload(); onBack(); }}>{delArm ? 'Точно убрать?' : 'Убрать'}</button>
      </div>
      <p className="tiny">{name} опирается на этот материал в работе: подбирает нужные куски под задачу и пишет тебе, откуда взял («📘 {d.title.slice(0, 30) || 'материал'}{d.pages ? ', стр. …' : ''}»). В текстах для людей ссылок нет.</p>
    </div>
  );
}

/** Adding a material: 5 ways, for whom, «Дать прочитать». */
function Add({ agent, preset, onBack, onDone }: { agent: LnAgent; preset: { kind?: LnKind; title?: string; url?: string }; onBack: () => void; onDone: (id: number | null) => void }) {
  const [kind, setKind] = useState<LnKind>(preset.kind ?? 'file');
  const [to, setTo] = useState<LnAgent>(agent);
  const [title, setTitle] = useState(preset.url ? preset.title ?? '' : '');
  const [url, setUrl] = useState(preset.url ?? '');
  const [text, setText] = useState('');
  const [why, setWhy] = useState('');
  const [file, setFile] = useState<{ name: string; text: string; pages: number; size: number } | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const inp = useRef<HTMLInputElement>(null);
  const name = LN_NAME[agent];
  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setErr(''); setBusy('file');
    try {
      const r = await learnFileText(f);
      setFile({ name: f.name, text: r.text, pages: r.pages, size: f.size });
      if (!title) setTitle(f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' '));
    } catch (e) { setErr(FILE_ERR[(e as Error).message] || 'Не получилось прочитать файл.'); setFile(null); } finally { setBusy(''); }
  };
  const ready = kind === 'file' ? !!file : kind === 'link' ? /^https?:\/\/\S+\.\S+/.test(url.trim()) : kind === 'bad' ? text.trim().length > 3 && why.trim().length > 3 : text.trim().length > 3;
  const go = async () => {
    setErr(''); setBusy('read');
    const r = await learnAdd({
      agent: to, kind, title: title.trim(), src: kind === 'link' ? url.trim() : kind === 'file' ? file?.name : '', why: why.trim(),
      text: kind === 'file' ? file?.text : kind === 'link' ? '' : text, pages: file?.pages,
    });
    setBusy('');
    if (r.ok && r.id) return onDone(r.id);
    if (r.id) return onDone(r.id); // saved, reading failed: the material shows «Прочитать ещё раз»
    setErr(r.say || 'Не получилось. Попробуй ещё раз.');
  };
  const big = file && file.text.length > 300000;
  return (
    <div className="aln">
      <button type="button" className="aln-back" onClick={onBack}>‹ Полка</button>
      <div className="aln-sec">Что загрузить</div>
      {(Object.keys(LN_KIND) as LnKind[]).map((k) => (
        <button key={k} type="button" className={`aln-way${kind === k ? ' sel' : ''}`} onClick={() => { setKind(k); setErr(''); }}>
          <Ft kind={k} /><span className="aln-t"><b>{LN_KIND[k][1]}</b><small>{LN_KIND[k][2]}</small></span>
        </button>
      ))}
      <div className="aln-sec">{LN_KIND[kind][1]}</div>
      <div className="aln-box aln-form">
        {kind === 'file' && (
          <>
            <input ref={inp} type="file" accept={LN_ACCEPT} hidden onChange={(e) => void pickFile(e.target.files?.[0])} />
            <button type="button" className="aln-b" onClick={() => inp.current?.click()} disabled={busy === 'file'}>{busy === 'file' ? 'Читаю файл…' : file ? 'Выбрать другой файл' : '📎 Выбрать файл'}</button>
            {file && <p className="aln-file">📎 {file.name}{file.pages ? ` · ${file.pages} стр.` : ''} · {(file.size / 1048576).toFixed(1).replace('.', ',')} МБ</p>}
            {big && <p className="tiny">Большой файл: {name} {lnVerb(agent, 'прочитает', 'прочитает')} его частями по всей длине, а нужные места найдёт в работе.</p>}
          </>
        )}
        {kind === 'link' && <input type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />}
        {(kind === 'text' || kind === 'good' || kind === 'bad') && (
          <textarea rows={kind === 'text' ? 6 : 5} value={text} onChange={(e) => setText(e.target.value)} maxLength={60000}
            placeholder={kind === 'text' ? 'Например: «Мы говорим спокойно, без давления и без слова „срочно“. Сначала польза, потом просьба…»' : kind === 'good' ? 'Вставь удачную статью, ответ, пост или письмо' : 'Вставь неудачный заголовок, пост или ответ'} />
        )}
        {(kind === 'good' || kind === 'bad') && <textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={1000} placeholder={kind === 'bad' ? 'Почему плохо (твоими словами)' : 'Что тут хорошо (можно пусто)'} />}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={kind === 'link' ? 'Название (необязательно, возьму со страницы)' : 'Название (необязательно)'} />
      </div>
      {agent !== 'all' && (
        <>
          <div className="aln-sec">Кому</div>
          <div className="aln-box">
            <label className="aln-to"><input type="radio" checked={to === agent} onChange={() => setTo(agent)} /> <b>Только {name === 'Катиба' ? 'Катибе' : name === 'Хадиджа' ? 'Хадидже' : `${name}у`}</b></label>
            <label className="aln-to"><input type="radio" checked={to === 'all'} onChange={() => setTo('all')} /> <b>Всей команде</b> <small>в общую папку «Знания Living Muslim»</small></label>
          </div>
        </>
      )}
      {err && <p className="aln-err">{err}</p>}
      {busy === 'read' && <p className="aln-wait">{name} {lnVerb(agent, 'читает', 'читает')}… обычно до минуты, большой файл до 2–3 минут. Не закрывай экран.</p>}
      <div className="aln-btns"><button type="button" className="aln-b p wide" disabled={!ready || !!busy} onClick={go}>Дать прочитать</button></div>
    </div>
  );
}

/** «Где взять?»: what the assistant itself asks to read. */
function Where({ agent, s, onBack, onTake }: { agent: LnAgent; s: LnState | null; onBack: () => void; onTake: (x: LnSuggest) => void }) {
  const have = new Set((s?.docs ?? []).map((d) => d.src));
  const name = LN_NAME[agent];
  return (
    <div className="aln">
      <button type="button" className="aln-back" onClick={onBack}>‹ Полка</button>
      <div className="aln-adv"><b>{agent === 'all' ? 'Что положить в общую папку' : `${name} ${lnVerb(agent, 'советует', 'советует')} загрузить`}</b><br />Официальные и бесплатные. 5 хороших материалов лучше 50 случайных.</div>
      <div className="aln-box">
        {LN_SUGGEST[agent].map((x) => {
          const got = !!x.url && have.has(x.url);
          return (
            <div key={x.title} className="aln-doc static">
              <Ft kind={x.kind} />
              <span className="aln-t"><b>{x.title}</b><small>{x.why}</small>
                <span className="aln-btns">{got ? <em className="aln-got">✓ уже на полке</em> : <button type="button" className={`aln-b${x.url ? ' p' : ''}`} onClick={() => onTake(x)}>{x.url ? 'Взять' : x.kind === 'text' ? 'Написать' : 'Вставить пример'}</button>}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="tiny">Платные книги и курсы: загрузи PDF сам. Чужой платный текст по ссылке брать нельзя.</p>
    </div>
  );
}

/** Штаб → Команда → «Обучение команды»: the shared folder and every assistant's shelf in one screen. */
export function TeamLearn({ openRoom }: { openRoom: (a: LnAgent) => void }) {
  const [s, setS] = useState<LnState | null>(null);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState(false);
  useEffect(() => { learnLoad().then(setS).catch(() => setErr(true)); }, [all]);
  if (all) return (<div className="aln-team"><button type="button" className="aln-back" onClick={() => setAll(false)}>‹ Обучение команды</button><AgentLearn agent="all" /></div>);
  const sh = lnCounts(s, 'all');
  return (
    <div className="aln-team">
      {err && <p className="aln-err">Не загрузилось. Нужно запустить learn.sql в Supabase.</p>}
      <div className="aln-hero">
        <div className="aln-k">Знания Living Muslim · читают все 9</div>
        <p className="aln-hp">{sh.docs ? `${lnN(sh.docs, 'материал', 'материала', 'материалов')} · ${lnN(sh.on, 'правило', 'правила', 'правил')}` : 'О проекте, аудитории, тоне, запретных темах: пока пусто'}{sh.prop ? ` · ✦ ждут «Принять»: ${sh.prop}` : ''}</p>
        <button type="button" className="aln-b light" onClick={() => setAll(true)}>Открыть общую папку</button>
      </div>
      <div className="aln-sec">Полки помощников</div>
      <div className="aln-box">
        {LN_TEAM.map((a) => {
          const c = lnCounts(s, a);
          return (
            <button key={a} type="button" className="aln-tm" onClick={() => openRoom(a)}>
              <TeamFace id={a} size={30} />
              <b>{LN_NAME[a]}</b>
              <span className="aln-n">{c.docs ? `${c.docs} мат. · ${lnN(c.on, 'правило', 'правила', 'правил')}` : 'пусто · советы есть'}{c.prop > 0 && <i className="aln-new">✦ {c.prop}</i>}</span>
            </button>
          );
        })}
      </div>
      <p className="tiny">Каждый помощник берёт в работу свои принятые правила, правила общей папки и подходящие куски своих материалов. Новые правила начинают работать только после твоего «Принять».</p>
    </div>
  );
}
