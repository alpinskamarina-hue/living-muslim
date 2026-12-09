// «Сафир · соцсети» v2 (09.12.2026, mockup /mnt/project-files/safir-social approved by Ильгиз): one post with a tab per
// network (Telegram, Instagram, Facebook, YouTube). Every tab has its own look, its own text (edited right in the preview,
// paragraphs moved up and down), its own checks, its own «Переписать под стандарты», its own time and its own switch.
// «Все» shows the whole post across the networks. The week of posts is one line per post (PostRow) with a chip per network.
import { useRef, useState } from 'react';
import { TeamFace } from './TeamFace';
import {
  SF_PLAT, SF_VIDEO, safirAct, safirEdit, safirOp, sfBad, sfChecks, sfEst, sfFbText, sfFitDur, sfHasDraft, sfIgCaption, sfIsIg, sfLink, sfNetsOf,
  sfTgEdited, sfTgHtml, sfYt, SF_DEF_VIDEO, SF_SRC, type SafirState, type SfItem, type SfPlat,
} from '../safir';

export const TZ = 'Europe/Amsterdam';
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
export const hm = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }) : '');
export const dayOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric' }) : '');
export const usd = (n: number) => `$${Number(n || 0).toFixed(2)}`;
/** «2026-12-14T19:00» in Amsterdam for <input type="datetime-local">, and back. */
export const toLocal = (iso: string | null | undefined) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
export const fromLocal = (v: string) => {
  const guess = Date.parse(`${v}:00Z`);
  const back = Date.parse(`${toLocal(new Date(guess).toISOString())}:00Z`);
  return new Date(guess - (back - guess)).toISOString();
};
const ERR: Record<string, string> = {
  budget: 'Не хватает месячного лимита. Подними лимит в «Комнате» или выбери модель дешевле.', state: 'Уже изменилось. Обнови страницу.',
  paused: 'Сафир на паузе. Включи в Штабе → Команда.', nosecret: 'На тестовой ссылке Сафир не работает с базой: проверь на сайте после «выложи».',
  noapp: 'Сначала впиши ключи (ID и маркер).', igid: 'ID профиля Instagram — только цифры (Meta Business → Профили Instagram).', igtoken: 'Meta не приняла ключ. Проверь, что системному пользователю выданы профиль Instagram и приложение.',
  fbtoken: 'Meta не приняла маркер для Facebook.', fbpage: 'Маркер не видит страницу: назначь страницу системному пользователю Safir.',
  nochat: 'Впиши канал, например @livingmuslim.', model: 'Не получилось, попробуй ещё раз через минуту.', owner: 'Только для владельца.', net: 'Нет связи.',
};
export const errText = (r: { error?: string; text?: string; detail?: string }) => r.text || ERR[r.error || ''] || `Не получилось: ${r.detail || r.error}`;
export const kindLabel = (x: SfItem, short = false) => (x.kind === 'reel' ? (short ? '▶' : '▶ Ролик') : sfIsIg(x) ? (short ? 'IG' : 'IG карусель') : (short ? 'Пост' : 'Пост'));
export const kindCls = (x: SfItem) => (x.kind === 'reel' ? 'k-reel' : sfIsIg(x) ? 'k-ig' : 'k-tg');
const ICON: Record<SfPlat, string> = { tg: '✈', ig: '◎', fb: 'f', yt: '▶' };
const NAME: Record<SfPlat, string> = { tg: 'Telegram', ig: 'Instagram', fb: 'Facebook', yt: 'YouTube' };
const connOk = (s: SafirState, p: SfPlat) => (p === 'tg' ? Boolean(s.st?.tg?.ok || s.cfg.tg_chat) : p === 'yt' ? s.conn.yt.ok : p === 'ig' ? s.conn.ig.ok : Boolean(s.conn.fb?.ok));
const account = (s: SafirState, p: SfPlat) => (p === 'tg' ? s.cfg.tg_chat || '' : p === 'ig' ? (s.conn.ig.name ? `@${s.conn.ig.name}` : '') : p === 'fb' ? s.conn.fb?.name || '' : s.conn.yt.name || '');
const nStat = (st?: { likes?: number; comments?: number; shares?: number; views?: number }) => (st ? [st.views ? `${st.views} просм.` : '', `♡ ${st.likes ?? 0}`, st.comments ? `💬 ${st.comments}` : '', st.shares ? `↗ ${st.shares}` : ''].filter(Boolean).join(' · ') : '');

/** The state of one network of an item: off, out, error, warnings, ready. */
export function netState(x: SfItem, p: SfPlat): { cls: string; mark: string } {
  if (!x.plats.includes(p)) return { cls: 'off', mark: 'выкл' };
  if (x.pub?.[p]?.id) return { cls: 'out', mark: '✓' };
  if (x.pub?.err?.[p]) return { cls: 'err', mark: '!' };
  if (!sfHasDraft(x)) return { cls: 'wait', mark: '…' };
  const n = sfBad(x, p);
  return n ? { cls: 'w', mark: `⚠${n}` } : { cls: 'ok', mark: '✓' };
}
export function NetChips({ x }: { x: SfItem }) {
  return <span className="sfp-chips">{sfNetsOf(x).map((p) => { const t = netState(x, p); return <span key={p} className={`sfp-ch ${t.cls}`} title={NAME[p]}><i className={`p-${p}`}>{ICON[p]}</i>{t.mark}</span>; })}</span>;
}

// ===== editing: the text of a network right in its preview =====

/** ↑/↓ moves the paragraph under the cursor, «+ абзац» starts a new one. */
function ParaTools({ text, set, area }: { text: string; set: (t: string) => void; area: React.RefObject<HTMLTextAreaElement> }) {
  const paraAt = () => {
    const pos = area.current?.selectionStart ?? 0;
    const parts = text.split(/\n[ \t]*\n/);
    let at = 0;
    for (let k = 0; k < parts.length; k++) { at += parts[k].length + 2; if (pos < at) return { parts, k }; }
    return { parts, k: parts.length - 1 };
  };
  const move = (d: -1 | 1) => {
    const { parts, k } = paraAt();
    const j = k + d;
    if (j < 0 || j >= parts.length) return;
    [parts[k], parts[j]] = [parts[j], parts[k]];
    set(parts.join('\n\n'));
    const start = parts.slice(0, j).reduce((a, z) => a + z.length + 2, 0);
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(start, start); });
  };
  const add = () => {
    const pos = area.current?.selectionStart ?? text.length;
    set(`${text.slice(0, pos).replace(/\s+$/, '')}\n\n${text.slice(pos).replace(/^\s+/, '')}`);
  };
  return <div className="sfp-tools"><button type="button" onClick={() => move(-1)}>↑ абзац</button><button type="button" onClick={() => move(1)}>↓ абзац</button><button type="button" onClick={add}>+ абзац</button></div>;
}

function Editor({ x, p, onDone }: { x: SfItem; p: SfPlat; onDone: () => void }) {
  const sc = x.script || {};
  const area = useRef<HTMLTextAreaElement>(null);
  const reelCap = x.kind === 'reel' && (p === 'tg' || p === 'ig');
  const start = () => {
    if (p === 'tg') return x.kind === 'reel' ? sc.caption || '' : sc.text || '';
    if (p === 'ig') return sc.caption || sfIgCaption(x).body.replace(/\n*👉 Ссылка в профиле\s*$/, '');
    if (p === 'fb') return sfFbText(x).body;
    return sfYt(x).desc;
  };
  const [text, setText] = useState(start);
  const [title, setTitle] = useState(p === 'yt' ? sfYt(x).title : x.kind === 'reel' ? sc.title || '' : '');
  const [tags, setTags] = useState(() => (p === 'fb' ? sc.net?.fb?.tags || (sc.tags || []).slice(0, 3) : sc.tags || []).map((t) => `#${String(t).replace(/^#/, '')}`).join(' '));
  const [busy, setBusy] = useState(false);
  const tagList = () => tags.split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean);
  const save = async () => {
    setBusy(true);
    let patch: Record<string, unknown>;
    if (p === 'tg') patch = x.kind === 'reel' ? { caption: text.trim(), title: title.trim() } : { text: text.trim() };
    else if (p === 'ig') patch = { caption: text.trim(), tags: tagList().slice(0, 30), ...(x.kind === 'reel' ? { title: title.trim() } : {}) };
    else if (p === 'fb') patch = { net: { ...(sc.net || {}), fb: { text: text.trim(), tags: tagList().slice(0, 3) } } };
    else patch = { net: { ...(sc.net || {}), yt: { title: title.trim(), desc: text.trim() } } };
    const r = await safirEdit(x.id, patch).catch(() => null);
    setBusy(false);
    if (!r) { alert('Не сохранилось. Обнови страницу (или нужен SQL safir-social).'); return; }
    onDone();
  };
  const hint = p === 'tg' ? (x.kind === 'reel' ? 'Подпись под видео (общая с Instagram).' : 'Пустая строка — новый абзац. Первая короткая строка — жирный заголовок. Строку с 👉 оставь: это ссылка, слова можно поменять.')
    : p === 'ig' ? `Первая строка видна до «ещё» (до 125 знаков). Ссылки Сафир заменит на «👉 Ссылка в профиле».${reelCap ? ' Подпись общая с Telegram.' : ''}`
      : p === 'fb' ? 'Первые 1–2 строки видны до «Ещё». Ссылка на приложение работает — оставь её. Хэштегов 1–3.' : 'Заголовок до 60 знаков (Сафир добавит #Shorts), ниже описание.';
  return (
    <div className="sfp-edit">
      <p className="tiny">{hint}</p>
      {(p === 'yt' || (x.kind === 'reel' && p !== 'fb')) && <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="Заголовок" />}
      <textarea ref={area} value={text} rows={Math.min(22, Math.max(7, text.split('\n').length + 2))} maxLength={p === 'tg' ? 4000 : 2200} onChange={(e) => setText(e.target.value)} />
      <ParaTools text={text} set={setText} area={area} />
      {(p === 'ig' || p === 'fb') && <label className="sfp-tags">Хэштеги{p === 'fb' ? ' (1–3)' : ''}<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#ислам #коран" /></label>}
      {p === 'tg' && x.kind === 'tg' && text.trim() && <div className="sf-post sf-tgp"><small>Так будет в Telegram</small><p dangerouslySetInnerHTML={{ __html: sfTgHtml(x, text, sc.parts) }} /></div>}
      <div className="kt-acts"><button type="button" className="p" disabled={busy || !text.trim()} onClick={save}>{busy ? '…' : 'Сохранить'}</button><button type="button" disabled={busy} onClick={onDone}>Отмена</button></div>
    </div>
  );
}

// ===== how it will look, network by network =====

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function Media({ x, ratio }: { x: SfItem; ratio: '4:5' | '9:16' | 'wide' }) {
  const [i, setI] = useState(0);
  const sc = x.script || {};
  if (x.kind === 'reel') {
    if (x.media?.video) return <video className={`sfp-media r${ratio === '9:16' ? '916' : ratio === '4:5' ? '45' : 'w'}`} src={x.media.video} controls playsInline muted preload="metadata" poster={x.media.cover} />;
    const fr = (sc.frames || []).filter((f) => f.img);
    return fr.length ? <div className="sfp-frames">{fr.map((f, k) => <figure key={k}><img src={f.img} alt={f.d} loading="lazy" /><figcaption>{f.t}</figcaption></figure>)}</div> : <div className="sfp-media none">ролик ещё не снят</div>;
  }
  const pics = sc.slides?.length ? sc.slides.map((z) => z.img).filter(Boolean) : x.media?.img ? [x.media.img] : [];
  if (!pics.length) return null;
  const cur = pics[Math.min(i, pics.length - 1)];
  return (
    <div className={`sfp-media r${ratio === '4:5' ? '45' : 'w'}`}>
      <img src={cur} alt="" loading="lazy" />
      {pics.length > 1 && <><button type="button" className="prev" disabled={i === 0} onClick={() => setI(i - 1)}>‹</button><button type="button" className="next" disabled={i >= pics.length - 1} onClick={() => setI(i + 1)}>›</button><span className="n">{i + 1}/{pics.length}</span></>}
    </div>
  );
}
function TgLook({ x }: { x: SfItem }) {
  const sc = x.script || {};
  if (x.kind === 'reel') {
    return <div className="sf-post sf-tgp"><Media x={x} ratio="9:16" /><p dangerouslySetInnerHTML={{ __html: [sc.title ? `<b>${esc(sc.title)}</b>` : '', esc(sc.caption || ''), `👉 <a href="${esc(sfLink(x))}" target="_blank" rel="noopener">Открыть в приложении</a>`, (sc.tags || []).slice(0, 6).map((t) => `#${esc(t)}`).join(' ')].filter(Boolean).join('\n\n') }} /></div>;
  }
  if (!sc.text) return null;
  const html = sc.html && !sfTgEdited(x) ? (/\n\n/.test(sc.html) ? sc.html : sc.html.replace(/\n(?!— )/g, '\n\n')) : sfTgHtml(x, sc.text, sc.parts);
  return <div className="sf-post sf-tgp">{x.media?.img && <img src={x.media.img} alt="" loading="lazy" />}<p dangerouslySetInnerHTML={{ __html: html }} /></div>;
}
function IgLook({ x }: { x: SfItem }) {
  const [more, setMore] = useState(false);
  const c = sfIgCaption(x);
  const cut = c.body.length > 125 ? c.body.slice(0, 125).replace(/\s+\S*$/, '') : c.body;
  return (
    <div className={`sf-igp${x.kind === 'reel' ? ' reel' : ''}`}>
      <div className="sf-igp-hd"><i>LM</i><b>livingmuslimapp</b><span>•••</span></div>
      <Media x={x} ratio={x.kind === 'reel' ? '9:16' : '4:5'} />
      <div className="sf-igp-act"><span>♡</span><span>💬</span><span>➤</span><span className="r">🔖</span></div>
      <p className="sf-igp-cap"><b>livingmuslimapp</b> {more ? <>{c.body}{c.tags && <><br /><br /><span className="tg">{c.tags}</span></>}</> : <>{cut}{c.body.length > cut.length || c.tags ? <>… <button type="button" className="link-btn" onClick={() => setMore(true)}>ещё</button></> : null}</>}</p>
    </div>
  );
}
function FbLook({ x, s }: { x: SfItem; s: SafirState }) {
  const [more, setMore] = useState(false);
  const f = sfFbText(x);
  const full = `${f.body}${f.tags ? `\n\n${f.tags}` : ''}`;
  const cut = full.length > 200 ? full.slice(0, 200).replace(/\s+\S*$/, '') : full;
  const link = (t: string) => esc(t).replace(/(https:\/\/living-muslim\.app\S*)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return (
    <div className="sfp-fb">
      <div className="hd"><i>LM</i><div><b>{s.conn.fb?.name || 'Living Muslim'}</b><small>{hm(x.script?.times?.fb || x.at)} · 🌐</small></div></div>
      <p dangerouslySetInnerHTML={{ __html: more ? link(full) : `${link(cut)}${full.length > cut.length ? '…' : ''}` }} />
      {full.length > cut.length && !more && <button type="button" className="link-btn more" onClick={() => setMore(true)}>Ещё</button>}
      <Media x={x} ratio={x.kind === 'reel' ? '9:16' : '4:5'} />
      <div className="rx"><span>👍 Нравится</span><span>💬 Комментарий</span><span>↗ Поделиться</span></div>
    </div>
  );
}
function YtLook({ x }: { x: SfItem }) {
  const y = sfYt(x);
  return <div className="sfp-yt"><Media x={x} ratio="9:16" /><b>{y.title} #Shorts</b><p>{y.desc}</p></div>;
}

// ===== one network tab =====

function NetTab({ x, p, s, reload }: { x: SfItem; p: SfPlat; s: SafirState; reload: () => void }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(Boolean(x.script?.times?.[p]));
  const on = x.plats.includes(p);
  const ok = connOk(s, p);
  const pub = x.pub?.[p];
  const checks = sfChecks(x, p);
  const bad = checks.filter(([v]) => !v);
  const done = x.status === 'out' || Boolean(pub?.id);
  const editable = !['out', 'shoot', 'skip'].includes(x.status) && sfHasDraft(x);
  const toggle = async () => {
    const n = on ? x.plats.filter((y) => y !== p) : [...x.plats, p];
    if (!n.length) { alert('Хотя бы одна сеть должна остаться.'); return; }
    await safirEdit(x.id, { plats: n }).catch(() => alert('Не сохранилось.'));
    reload();
  };
  const setTime = async (v: string) => {
    const times = { ...(x.script?.times || {}) };
    if (v) times[p] = fromLocal(v); else delete times[p];
    await safirEdit(x.id, { times }).catch(() => alert('Не сохранилось (нужен SQL safir-social).'));
    reload();
  };
  const fit = async () => {
    setBusy('fit'); setSay('');
    const r = await safirOp({ act: 'fit', id: x.id, net: p });
    setBusy('');
    if (r.error) setSay(errText(r)); else { setSay(`Переписал под стандарты ${NAME[p]}.`); reload(); }
  };
  const fromTg = async () => {
    setBusy('copy');
    const patch = p === 'ig' ? { caption: '' } : { net: { ...(x.script?.net || {}), fb: {} } };
    await safirEdit(x.id, patch).catch(() => alert('Не сохранилось.'));
    setBusy(''); reload();
  };
  const ownText = p === 'ig' ? Boolean(x.script?.caption) && x.kind === 'tg' && !sfIsIg(x) : p === 'fb' ? Boolean(x.script?.net?.fb?.text) : false;
  return (
    <div className="sfp-net">
      {done ? (
        <div className="sfp-sw done">{pub?.id ? <>✓ Вышло {hm(pub.at)} в {NAME[p]}{pub.url && <a href={pub.url} target="_blank" rel="noopener">открыть</a>}<small>{nStat(pub.stats)}{p === 'tg' ? 'Telegram не даёт ботам число просмотров' : ''}</small></> : <>Не выходило в {NAME[p]}</>}</div>
      ) : (
        <button type="button" className="sfp-sw" disabled={!ok && !on} onClick={toggle}>
          <span>Выкладывать в {NAME[p]}{account(s, p) ? ` · ${account(s, p)}` : ''}{!ok && <small>не подключён — Комната → Площадки</small>}</span>
          <i className={on ? 'on' : ''} />
        </button>
      )}
      {x.pub?.err?.[p] && <p className="tiny hk-warn">{x.pub.err[p]!.m}{x.pub.err[p]!.n >= 3 ? ' (3 попытки, сдался)' : ''}</p>}
      {on && !done && x.at && (
        <div className="sfp-time">
          {own ? <><span>Своё время</span><input type="datetime-local" defaultValue={toLocal(x.script?.times?.[p] || x.at)} onBlur={(e) => { if (e.target.value) void setTime(e.target.value); }} /><button type="button" className="link-btn" onClick={() => { setOwn(false); void setTime(''); }}>как у поста</button></>
            : <><span>Выйдет {when(x.at)}</span><button type="button" className="link-btn" onClick={() => setOwn(true)}>своё время</button></>}
        </div>
      )}
      {edit ? <Editor x={x} p={p} onDone={() => { setEdit(false); reload(); }} /> : (
        <div className="sfp-look" onDoubleClick={() => editable && setEdit(true)}>
          {p === 'tg' ? <TgLook x={x} /> : p === 'ig' ? <IgLook x={x} /> : p === 'fb' ? <FbLook x={x} s={s} /> : <YtLook x={x} />}
        </div>
      )}
      {!edit && sfHasDraft(x) && (
        <button type="button" className={`sfp-chk${bad.length ? ' bad' : ''}`} onClick={() => setOpen(!open)}>
          <b>{bad.length ? `⚠ ${bad.length} из ${checks.length} не так` : `✓ всё по стандартам ${NAME[p]}`}</b><span>{open ? 'свернуть ▴' : 'подробнее ▾'}</span>
          {(open || bad.length > 0) && <ul>{(open ? checks : bad).map(([v, t]) => <li key={t} className={v ? 'ok' : 'no'}>{v ? '✓' : '⚠'} {t}</li>)}</ul>}
        </button>
      )}
      {!edit && editable && (
        <div className="sfp-tools">
          {(p !== 'yt' || x.kind === 'reel') && <button type="button" className={bad.length ? 'p' : ''} disabled={!!busy} onClick={fit}>{busy === 'fit' ? 'Переписываю…' : `✨ ${bad.length ? 'Переписать под стандарты' : `Переписать для ${NAME[p]}`}`}</button>}
          <button type="button" disabled={!!busy} onClick={() => setEdit(true)}>✎ Править</button>
          {ownText && <button type="button" disabled={!!busy} onClick={fromTg}>⇆ Взять из Telegram</button>}
        </div>
      )}
      {say && <p className="tiny" role="status">{say}</p>}
    </div>
  );
}

// ===== «Все»: the whole post across the networks, and what else can be done with it =====

const FIX_REEL = ['Короче подпись', 'Другой первый кадр', 'Теплее', 'Добавь английский', 'Без людей в кадре'];
const FIX_TG = ['Короче', 'Теплее', 'Другая картинка', 'Без картинки', 'Другой аят'];
const FIX_IG = ['Короче подпись', 'Другие картинки', 'Больше слайдов', 'Теплее'];
export function Fix({ x, onSaved }: { x: SfItem; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const ask = async (t: string, redo = false) => {
    t = t.trim();
    if ((!t && !redo) || busy) return;
    setBusy(true); setSay('');
    const r = await safirOp({ act: redo ? 'redo' : 'fix', id: x.id, ask: t });
    setBusy(false);
    if (r.error) setSay(errText(r)); else { setQ(''); setSay('Готово, переписал.'); onSaved(); }
  };
  return (
    <div className="kt-fix">
      {say && <p className="her"><TeamFace id="safir" size={20} />{say}</p>}
      {busy && <p className="her">Переписываю…</p>}
      <div className="kt-chips">{(x.kind === 'reel' ? FIX_REEL : sfIsIg(x) ? FIX_IG : FIX_TG).map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}
        <button type="button" disabled={busy} onClick={() => ask('', true)}>Написать заново</button></div>
      <form className="hk-input" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder="Что изменить (во всех сетях)…" />
        <button type="submit" className="pri-btn" disabled={busy || !q.trim()}>➤</button>
      </form>
    </div>
  );
}

function AllTab({ x, s, reload, go }: { x: SfItem; s: SafirState; reload: () => void; go: (p: SfPlat) => void }) {
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [fix, setFix] = useState(false);
  const [move, setMove] = useState(false);
  const nets = sfNetsOf(x);
  const editable = !['out', 'shoot', 'skip'].includes(x.status) && sfHasDraft(x);
  const preview = (p: SfPlat) => {
    const t = p === 'tg' ? (x.kind === 'reel' ? x.script?.caption : x.script?.text) : p === 'ig' ? sfIgCaption(x).body : p === 'fb' ? sfFbText(x).body : sfYt(x).title;
    return String(t || '').replace(/\s+/g, ' ').slice(0, 90);
  };
  const run = async (k: string, body: Record<string, unknown>, ok: string) => {
    setBusy(k); setSay('');
    const r = await safirOp(body);
    setBusy('');
    if (r.error) setSay(errText(r)); else { setSay(ok); reload(); }
  };
  return (
    <div className="sfp-all">
      {nets.map((p) => {
        const t = netState(x, p);
        const pub = x.pub?.[p];
        return (
          <button key={p} type="button" className={`sfp-sum ${t.cls}`} onClick={() => go(p)}>
            <i className={`p-${p}`}>{ICON[p]}</i>
            <span><b>{NAME[p]}</b> · {x.plats.includes(p) ? (x.script?.times?.[p] ? <u>{hm(x.script.times[p])} своё время</u> : hm(pub?.at || x.at)) : 'выключен'}<small>{pub?.id ? nStat(pub.stats) || 'вышло' : preview(p) || '—'}</small></span>
            <em>{t.mark}</em>
          </button>
        );
      })}
      {editable && <div className="sfp-tools">
        <button type="button" className="p" disabled={!!busy} onClick={() => run('fit', { act: 'fit', id: x.id, net: 'all' }, 'Переписал под стандарты всех сетей.')}>{busy === 'fit' ? 'Переписываю все сети, до минуты…' : '✨ Переписать всё под стандарты · ≈ $0.02'}</button>
      </div>}
      <div className="sfp-tools">
        {sfHasDraft(x) && <button type="button" disabled={!!busy} onClick={() => run('dup', { act: 'dup', id: x.id }, 'Сделал копию на следующий день: она ждёт «Опубликовать».')}>⧉ Дублировать</button>}
        {editable && <button type="button" disabled={!!busy} onClick={() => setMove(!move)}>📅 Перенести</button>}
        {editable && x.kind === 'tg' && <button type="button" disabled={!!busy} onClick={() => run('pic', { act: 'fix', id: x.id, ask: 'Другая картинка' }, 'Нарисовал другую картинку.')}>{busy === 'pic' ? 'Рисую…' : '🖼 Другая картинка'}</button>}
        {editable && <button type="button" disabled={!!busy} onClick={() => setFix(!fix)}>{fix ? 'Готово' : '✍ Поправить'}</button>}
        {!['out', 'shoot', 'skip'].includes(x.status) && <button type="button" disabled={!!busy} onClick={() => safirAct(x.id, 'skip').then(reload)}>🗑 Убрать</button>}
      </div>
      {move && <label className="sfp-time"><span>Новое время (Амстердам)</span><input type="datetime-local" defaultValue={toLocal(x.at)} onBlur={(e) => { if (e.target.value) void safirEdit(x.id, { at: fromLocal(e.target.value) }).then(() => { setMove(false); reload(); }); }} /></label>}
      {fix && <Fix x={x} onSaved={reload} />}
      {say && <p className="tiny" role="status">{say}</p>}
      <p className="tiny">{SF_SRC[x.src] ?? x.src} · ведёт на {x.link}{x.cost ? ` · потрачено ${usd(x.cost)}` : ''}</p>
    </div>
  );
}

// ===== the post =====

/** The opened post: the video choice of a reel, the tabs of the networks, one panel of actions at the bottom. */
export function PostView({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const nets = sfNetsOf(x);
  const first = nets.find((p) => x.plats.includes(p)) || nets[0];
  const [tab, setTab] = useState<SfPlat | 'all'>(first);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const model = SF_VIDEO[x.model] ? x.model : (s.cfg.model && SF_VIDEO[s.cfg.model] ? s.cfg.model : SF_DEF_VIDEO);
  const dur = sfFitDur(model, x.dur || s.cfg.dur || 8);
  const draft = sfHasDraft(x);
  const act = async (a: 'go' | 'skip' | 'back' | 'plan_ok' | 'now') => {
    setBusy(true); setSay('');
    try {
      if (a === 'now' && x.status === 'sched') await safirAct(x.id, 'back');
      if ((a === 'go' || a === 'now') && (x.status === 'fail' || Object.keys(x.pub?.err || {}).length)) await safirOp({ act: 'unerr', id: x.id, to: x.status === 'fail' ? (x.kind === 'reel' ? 'ready' : 'script') : undefined });
      // «сейчас» = every network now: their own times are dropped
      if (a === 'now' && Object.keys(x.script?.times || {}).length) await safirEdit(x.id, { times: {} }).catch(() => {});
      const r = a === 'now' ? await safirAct(x.id, 'go', new Date().toISOString()) : await safirAct(x.id, a);
      if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.');
      else if (a === 'now') setSay('Отправляю: выйдет в течение минуты.');
    } catch { alert('Нет связи.'); }
    setBusy(false); reload();
  };
  const preview = async () => {
    setBusy(true); setSay('');
    const r = await safirOp({ act: 'preview', id: x.id });
    setBusy(false);
    if (r.error) setSay(errText(r)); else reload();
  };
  const shoot = async () => {
    setBusy(true); setSay('');
    const r = await safirOp<{ est?: number }>({ act: 'shoot', id: x.id });
    setBusy(false);
    setSay(r.error ? errText(r) : `Снимаю. Видео будет через 2–10 минут, пришлю пуш. Списано ≈ ${usd(r.est ?? 0)}.`);
    reload();
  };
  const setModel = async (m: string, d = dur) => { await safirEdit(x.id, { model: m, dur: sfFitDur(m, d), est: sfEst(m, d) }).catch(() => {}); reload(); };
  const canGo = x.status === 'ready' || (x.kind === 'tg' && x.status === 'script');
  return (
    <div className="sfp-post">
      <p className="sf-idea">{x.idea}</p>
      {!draft && <div className="sf-wait-d">
        <p className="tiny">{busy ? (x.kind === 'reel' ? 'Пишу сценарий и рисую кадры, около минуты…' : 'Пишу пост и рисую картинку…') : x.status === 'todo' ? '✍ Сафир пишет текст и рисует (несколько минут).' : 'Черновик ещё пишется: Сафир дописывает план по 2 пункта каждые 5 минут.'}</p>
        {['plan', 'todo'].includes(x.status) && <button type="button" className="ghost-btn" disabled={busy} onClick={preview}>{busy ? '…' : 'Показать сейчас'}</button>}
      </div>}
      {x.kind === 'reel' && x.script?.hook && draft && <p className="sf-hook"><b>Первые 2 секунды:</b> {x.script.hook}</p>}
      {x.kind === 'reel' && ['script', 'ready', 'fail'].includes(x.status) && x.script?.video_prompt && (
        <details className="sf-models" open={x.status === 'script'}>
          <summary><b>{x.status === 'ready' ? 'Снять заново' : 'Чем снимать'}</b> · {SF_VIDEO[model].n} · {dur} с · {usd(sfEst(model, dur))}</summary>
          {Object.entries(SF_VIDEO).map(([k, m]) => (
            <button key={k} type="button" aria-pressed={k === model} onClick={() => setModel(k)}><span>{m.n}<small>{m.note}</small></span><b>{usd(sfEst(k, dur))}</b></button>))}
          {!SF_VIDEO[model].durs && <div className="hq-tri">{[10, 15, 20, 30].map((d) => <button key={d} type="button" aria-pressed={dur === d} onClick={() => setModel(model, d)}>{d} с</button>)}</div>}
          <p className="tiny">Без музыки и без надписей в кадре.</p>
        </details>
      )}
      {x.status === 'shoot' && <p className="tiny sf-wait">🎬 Снимается ({SF_VIDEO[x.model]?.n ?? x.model}, {x.dur} с). Обычно 2–10 минут.</p>}
      {draft && <>
        <div className="sfp-tabs" role="tablist">
          {nets.map((p) => { const t = netState(x, p); return (
            <button key={p} type="button" role="tab" aria-selected={tab === p} className={t.cls === 'off' ? 'off' : ''} onClick={() => setTab(p)}>
              <i className={`p-${p}`}>{ICON[p]}</i>{NAME[p]}<em className={t.cls}>{t.mark === 'выкл' ? '—' : t.mark}</em>
            </button>); })}
          <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}><i className="p-all">⋯</i>Все</button>
        </div>
        {tab === 'all' ? <AllTab x={x} s={s} reload={reload} go={setTab} /> : <NetTab key={`${x.id}-${tab}`} x={x} p={tab} s={s} reload={reload} />}
      </>}
      {x.err && x.status !== 'out' && <p className="bs-warn">{x.err}</p>}
      {say && <p className="tiny" role="status">{say}</p>}
      <div className="sfp-bar">
        {x.status === 'plan' && <><button type="button" className="p" disabled={busy} onClick={() => act('plan_ok')}>Утвердить</button><button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button></>}
        {x.kind === 'reel' && x.status === 'script' && <button type="button" className="p" disabled={busy} onClick={shoot}>Снимать · {usd(sfEst(model, dur))}</button>}
        {x.kind === 'reel' && x.status === 'fail' && x.script?.video_prompt && !x.media?.video && <button type="button" className="p" disabled={busy} onClick={shoot}>Снять ещё раз · {usd(sfEst(model, dur))}</button>}
        {canGo && <><button type="button" className="p" disabled={busy} onClick={() => act('now')}>Опубликовать сейчас</button><button type="button" disabled={busy} onClick={() => act('go')}>По расписанию · {hm(x.at)}</button></>}
        {x.status === 'fail' && (x.kind === 'tg' ? draft : Boolean(x.media?.video)) && <button type="button" className="p" disabled={busy} onClick={() => act('now')}>Опубликовать ещё раз</button>}
        {x.status === 'sched' && <><span className="sfp-st">⏱ Выйдет {when(x.at)}</span>{Date.parse(x.at || '') > Date.now() + 60000 && <button type="button" disabled={busy} onClick={() => act('now')}>Сейчас</button>}<button type="button" disabled={busy} onClick={() => act('back')}>Отменить</button></>}
        {x.status === 'skip' && <><span className="sfp-st">Убрано</span><button type="button" disabled={busy} onClick={() => act('back')}>Вернуть</button></>}
        {x.status === 'out' && <span className="sfp-st">✓ Вышло {when(x.at)}</span>}
      </div>
    </div>
  );
}

/** One line of the week: day and time, what it is, the chips of the networks, the main button. Opens the post. */
export function PostRow({ x, s, reload, open, onToggle }: { x: SfItem; s: SafirState; reload: () => void; open: boolean; onToggle: () => void }) {
  const main = x.status === 'plan' ? 'Утвердить' : x.kind === 'reel' && x.status === 'script' ? 'Снимать' : x.status === 'out' ? 'Вышло' : x.status === 'sched' ? hm(x.at) : 'Открыть';
  return (
    <div className={`sfp-item sf-${x.status}${open ? ' on' : ''}`}>
      <button type="button" className="sfp-row" aria-expanded={open} onClick={onToggle}>
        <span className="tm">{dayOf(x.at).replace(/,? \d+$/, '')}<b>{hm(x.at)}</b></span>
        <span className="t">{x.topic}<small><span className={`sf-k ${kindCls(x)}`}>{kindLabel(x)}</span>{x.kind === 'reel' ? ` ${x.dur} с${x.media?.video ? '' : ` · не снят · ${usd(x.est)}`}` : ''}{x.status === 'out' ? ` · ${nStatAll(x)}` : ''}</small><NetChips x={x} /></span>
        <span className={`go${['Снимать', 'Утвердить'].includes(main) ? ' p' : ''}`}>{open ? '▴' : main}</span>
      </button>
      {open && <PostView x={x} s={s} reload={reload} />}
    </div>
  );
}
const nStatAll = (x: SfItem) => {
  const a = Object.values(x.pub || {}).reduce((t: { l: number; v: number }, z) => { const st = (z as { stats?: { likes?: number; views?: number } })?.stats; return st ? { l: t.l + (st.likes || 0), v: t.v + (st.views || 0) } : t; }, { l: 0, v: 0 });
  return a.l || a.v ? `${a.v ? `${a.v} просм. · ` : ''}♡ ${a.l}` : 'вышло';
};

/** For «Решить» of Штаб: the same line, opened by tapping. */
export function ItemCard({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="kt-dr sfp-card"><PostRow x={x} s={s} reload={reload} open={open} onToggle={() => setOpen(!open)} /></div>;
}

/** Ready and clean posts (every network passes its checks): one press puts them all on schedule. */
export const sfClean = (x: SfItem) => (x.status === 'ready' || (x.status === 'script' && x.kind === 'tg')) && x.plats.every((p) => !sfBad(x, p));
export { SF_PLAT };
