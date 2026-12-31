// Башир · «Площадки» (31.12.2026, mockup /mnt/project-files/bashir-places approved): catalogues and communities. One place =
// three steps: read the rules, post it (the owner himself), write down the day and the link (src/bashirPlaces.ts).
import { useState } from 'react';
import { type BashirState } from '../bashir';
import { BP_TEXT, BP_TEXT_RU, bpList, bpSave, bpShort, bpToday, bpUrl, type BpKind, type BpMark, type BpPlace } from '../bashirPlaces';

const dm = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`), same = d.getFullYear() === new Date().getFullYear();
  return Number.isNaN(+d) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(same ? {} : { year: 'numeric' }) }).replace(/ г\.$/, '');
};
const HUE = ['#c4452f', '#0b6ea8', '#3b5fc4', '#1f6b4a', '#7a4b9a', '#8a5a1a'];
const Sign = ({ p, i }: { p: BpPlace; i: number }) => <span className="bs-pl bp-l" style={{ background: HUE[i % HUE.length] }} aria-hidden="true">{p.n.slice(0, 1).toUpperCase()}</span>;

function Tag({ p }: { p: BpPlace }) {
  if (p.st === 'live') return <span className="kh-tag bs-k ok">✓ Опубликовано {dm(p.at)}</span>;
  if (p.st === 'sent') return <span className="kh-tag bs-k q">Отправлено {dm(p.at)}, ждём проверки</span>;
  return p.read ? <span className="kh-tag bs-k ok">Правила прочитаны, можно публиковать</span> : <span className="kh-tag bp-no">Правила не прочитаны</span>;
}

function When({ p, st, save, close }: { p: BpPlace; st: 'live' | 'sent'; save: (m: BpMark) => Promise<boolean>; close: () => void }) {
  const [at, setAt] = useState(p.st === st && p.at ? p.at : bpToday());
  const [url, setUrl] = useState(p.url ?? '');
  const [where, setWhere] = useState(p.where ?? '');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const u = bpUrl(url);
    if (!at || at > bpToday()) { setBad('Поставь день, сегодня или раньше.'); return; }
    if (url.trim() && !u) { setBad('Это не похоже на ссылку. Скопируй адрес страницы целиком.'); return; }
    setBad(''); setBusy(true);
    if (await save({ st, at, url: u, where: where.trim().slice(0, 80) })) close(); else setBusy(false);
  };
  return (
    <div className="bs-card">
      <b>{st === 'live' ? 'Где и когда опубликовал' : 'Когда отправил'}</b>
      <label className="bp-f">Дата<input className="bs-in" type="date" value={at} max={bpToday()} onChange={(e) => setAt(e.target.value)} /></label>
      <label className="bp-f">Ссылка на нашу страницу или пост{st === 'sent' ? ', если уже есть' : ''}<input className="bs-in" inputMode="url" autoCapitalize="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></label>
      <label className="bp-f">Раздел или канал, если есть<input className="bs-in" value={where} maxLength={80} onChange={(e) => setWhere(e.target.value)} placeholder="Например: канал «Мои проекты»" /></label>
      {bad && <p className="bs-warn" role="alert">{bad}</p>}
      <button type="button" className="pri-btn big-btn bs-btn" disabled={busy} onClick={go}>{busy ? 'Сохраняю…' : 'Сохранить'}</button>
      <button type="button" className="link-btn" onClick={close}>Отмена</button>
    </div>
  );
}

function Place({ p, i, back, reload }: { p: BpPlace; i: number; back: () => void; reload: () => void }) {
  const [form, setForm] = useState<'live' | 'sent' | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (m: BpMark | null) => {
    setBusy(true);
    try { await bpSave(p.k, m); reload(); return true; } catch { alert('Не сохранилось. Проверь интернет и попробуй ещё раз.'); return false; } finally { setBusy(false); }
  };
  // the address opens by the link itself: a window opened after «copy» is blocked on iPhone
  const copy = () => { navigator.clipboard?.writeText(BP_TEXT).then(() => setCopied(true)).catch(() => prompt('Скопируй текст:', BP_TEXT)); };
  const rules = bpUrl(p.rules), go = bpUrl(p.go), url = bpUrl(p.url ?? ''), open = Boolean(p.read) || Boolean(p.st);
  return (
    <div className="bp">
      <button type="button" className="link-btn bp-back" onClick={back}>‹ Все площадки</button>
      <div className="bp-h"><Sign p={p} i={i} /><div><b>{p.n}</b>{p.sub && <small>{p.sub}</small>}</div></div>
      {p.st && !form && (
        <div className="bs-card">
          <Tag p={p} />
          {p.where && <p>{p.where}</p>}
          {url ? <p><a href={url} target="_blank" rel="noopener noreferrer">{bpShort(url)}</a></p> : <p>Ссылки пока нет.</p>}
          <div className="bs-row">
            {p.st === 'sent' && <button type="button" className="ghost-btn" disabled={busy} onClick={() => setForm('live')}>Уже опубликовали</button>}
            <button type="button" className="ghost-btn" disabled={busy} onClick={() => setForm(p.st!)}>Исправить дату и ссылку</button>
          </div>
        </div>
      )}
      {form ? <When p={p} st={form} save={save} close={() => setForm(null)} /> : <>
        <div className="bs-card bp-st"><i>1</i><div>
          <b>Прочитай правила</b>
          <p>{rules ? 'Обычно они на английском. Открой страницу и включи перевод в браузере.' : 'Ссылки на правила нет. Найди их на самой площадке.'}</p>
          {p.tip && <p className="bs-why">{p.tip}</p>}
          {rules && <a className="ghost-btn" href={rules} target="_blank" rel="noopener noreferrer">Открыть правила</a>}
          <label className={`bp-ck${p.read ? ' on' : ''}`}><input type="checkbox" checked={Boolean(p.read)} disabled={busy} onChange={(e) => void save({ read: e.target.checked ? bpToday() : '' })} />Правила прочитал{p.read ? ` · ${dm(p.read)}` : ''}</label>
        </div></div>
        {!p.st && <>
          <div className={`bs-card bp-st${open ? '' : ' off'}`}><i>2</i><div>
            <b>Опубликуй</b>
            {open ? <>
              <p>Готовый текст, ты его уже утвердил:</p>
              <div className="bs-rep"><p>{BP_TEXT}</p></div>
              <p className="bs-ru"><b>По-русски:</b> {BP_TEXT_RU}</p>
              {p.kind === 'com' && <p>В сообществе сразу скажи, что ты основатель приложения.</p>}
              {go ? <a className="pri-btn big-btn bs-btn" href={go} target="_blank" rel="noopener noreferrer" onClick={copy}>{copied ? '✓ Скопировано, открыть ещё раз' : `Скопировать и открыть ${p.n}`}</a>
                : <button type="button" className="pri-btn big-btn bs-btn" onClick={copy}>{copied ? '✓ Скопировано' : 'Скопировать текст'}</button>}
            </> : <p>Откроется, когда отметишь «Правила прочитал».</p>}
          </div></div>
          <div className={`bs-card bp-st${open ? '' : ' off'}`}><i>3</i><div>
            <b>Отметь, что получилось</b>
            {open && <>
              <button type="button" className="ghost-btn" disabled={busy} onClick={() => setForm('live')}>Я опубликовал</button>
              <button type="button" className="ghost-btn" disabled={busy} onClick={() => setForm('sent')}>Отправил, ждём проверки</button>
            </>}
          </div></div>
        </>}
        {p.own && <button type="button" className="link-btn" disabled={busy} onClick={async () => { if (confirm(`Убрать «${p.n}» из списка?`) && (await save(null))) back(); }}>Убрать из списка</button>}
      </>}
    </div>
  );
}

function Add({ close, reload }: { close: () => void; reload: () => void }) {
  const [n, setN] = useState('');
  const [rules, setRules] = useState('');
  const [kind, setKind] = useState<BpKind>('com');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const u = bpUrl(rules);
    if (rules.trim() && !u) { setBad('Это не похоже на ссылку. Скопируй адрес страницы целиком.'); return; }
    setBad(''); setBusy(true);
    try { await bpSave(`x${Date.now().toString(36)}`, { n: n.trim().slice(0, 60), kind, rules: u }); reload(); close(); } catch { setBad('Не сохранилось. Проверь интернет.'); setBusy(false); }
  };
  return (
    <div className="bs-card">
      <b>Новая площадка</b>
      <div className="kh-chips"><button type="button" aria-pressed={kind === 'com'} onClick={() => setKind('com')}>Сообщество</button><button type="button" aria-pressed={kind === 'cat'} onClick={() => setKind('cat')}>Каталог</button></div>
      <label className="bp-f">Название<input className="bs-in" value={n} maxLength={60} onChange={(e) => setN(e.target.value)} /></label>
      <label className="bp-f">Ссылка на правила<input className="bs-in" inputMode="url" autoCapitalize="off" value={rules} onChange={(e) => setRules(e.target.value)} placeholder="https://…" /></label>
      {bad && <p className="bs-warn" role="alert">{bad}</p>}
      <button type="button" className="pri-btn big-btn bs-btn" disabled={busy || !n.trim()} onClick={go}>{busy ? 'Сохраняю…' : 'Добавить'}</button>
      <button type="button" className="link-btn" onClick={close}>Отмена</button>
    </div>
  );
}

export function BashirPlaces({ s, reload }: { s: BashirState; reload: () => void }) {
  const [k, setK] = useState('');
  const [add, setAdd] = useState(false);
  const list = bpList(s), at = list.findIndex((x) => x.k === k);
  if (at >= 0) return <Place key={k} p={list[at]} i={at} back={() => setK('')} reload={reload} />;
  const rows = (kind: BpKind) => list.map((p, i) => p.kind === kind && (
    <button key={p.k} type="button" className="bp-row" onClick={() => setK(p.k)}><Sign p={p} i={i} /><span><b>{p.n}</b>{(p.url || p.sub) && <small>{p.st === 'live' && p.url ? bpShort(p.url) : p.sub}</small>}<Tag p={p} /></span></button>
  ));
  return (
    <div className="bp">
      <div className="bs-card"><b>Стоим на {list.filter((x) => x.st === 'live').length} из {list.length}</b><p>Башир ничего не публикует сам. Публикуешь ты.</p></div>
      <div className="hq-sec"><span>Каталоги</span></div>
      {rows('cat')}
      <div className="hq-sec"><span>Сообщества</span></div>
      {rows('com')}
      {add ? <Add close={() => setAdd(false)} reload={reload} /> : <button type="button" className="ghost-btn bp-add" onClick={() => setAdd(true)}>+ Добавить площадку</button>}
    </div>
  );
}
