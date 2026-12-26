// «Сафир · соцсети» v2 (09.12.2026, mockup /mnt/project-files/safir-social approved by Ильгиз): one post with a tab per
// network (Telegram, Instagram, Facebook, Threads, YouTube). Every tab has its own look, its own text (edited right in the preview,
// paragraphs moved up and down), its own checks, its own «Переписать под стандарты», its own time and its own switch.
// «Все» shows the whole post across the networks. The week of posts is one line per post (PostRow) with a chip per network.
import { createContext, useContext, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import { prayerTimes } from '../prayer';
import type { Settings } from '../types';
import { TH_MAX, thLen, thTag } from '../safirThreads.js';
import { TeamFace } from './TeamFace';
import { AiWork, ProgBar, ProgSteps } from './Prog';
import { SceneBlock, SceneCheck, sceneEst } from './SafirScenes';
import { NeedStrip, PicSheet } from './SafirPics';
import { TimePick } from './SafirTime';
import { sceneOn } from '../safirScenes';
import {
  SF_FONTS, SF_PLAT, SF_SOUNDS, SF_SOUND_GROUP, type SfFx, SF_SUB_STYLES, SF_VIDEO, safirAct, sfSound, sfVol, type SfFont, type SfLine, type SfSubs, type SfSubStyle, safirEdit, safirOp, sfBad, sfChecks, sfEst, sfFbText, sfThText, sfConn, sfFitDur, sfHasDraft, sfLate, sfSent, sfIgCaption, sfIsIg, sfLink, sfNetsOf,
  sfTgEdited, sfTgHtml, sfYt, sfFromIdea, sfPics, SF_DEF_VIDEO, SF_SHOOT_TYPICAL, SF_SRC, type SafirState, type SfItem, type SfPlat, sfOwnTg,
} from '../safir';
import { OwnView, byOf } from './SafirOwn';

/** true: a person of the team is in the room of Сафир, not the owner (she does not connect networks). */
export const SfMember = createContext(false);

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
  thsecret: 'Это не секрет Threads. Он из 32 знаков: Meta → Настройки приложения → Основное → «Секрет приложения Threads». Ключ Meta (EAA…) сюда не подходит.',
  fbtoken: 'Meta не приняла маркер для Facebook.', fbpage: 'Маркер не видит страницу: назначь страницу системному пользователю Safir.',
  nochat: 'Впиши канал, например @livingmuslim.', model: 'Не получилось, попробуй ещё раз через минуту.', owner: 'Только для владельца.', net: 'Нет связи.',
};
export const errText = (r: { error?: string; text?: string; detail?: string }) => r.text || ERR[r.error || ''] || `Не получилось: ${r.detail || r.error}`;
export const kindLabel = (x: SfItem, short = false) => (x.script?.only ? 'Сторис' : x.kind === 'reel' ? (short ? '▶' : '▶ Ролик') : sfIsIg(x) ? (short ? 'IG' : 'IG карусель') : (short ? 'Пост' : 'Пост'));
export const kindCls = (x: SfItem) => (x.kind === 'reel' ? 'k-reel' : sfIsIg(x) ? 'k-ig' : 'k-tg');
export const PLAT_ICON: Record<SfPlat, string> = { tg: '✈', ig: '◎', fb: 'f', th: '@', yt: '▶' };
const ICON = PLAT_ICON;
const NAME: Record<SfPlat, string> = { tg: 'Telegram', ig: 'Instagram', fb: 'Facebook', th: 'Threads', yt: 'YouTube' };
const account = (s: SafirState, p: SfPlat) => (p === 'tg' ? s.cfg.tg_chat || '' : p === 'ig' ? (s.conn.ig.name ? `@${s.conn.ig.name}` : '') : p === 'fb' ? s.conn.fb?.name || '' : p === 'th' ? (s.conn.th?.name ? `@${s.conn.th.name}` : '') : s.conn.yt.name || '');
export const nStat = (st?: { likes?: number; comments?: number; shares?: number; views?: number }) => (st ? [st.views ? `${st.views} просм.` : '', `♡\u00a0${st.likes ?? 0}`, st.comments ? `💬 ${st.comments}` : '', st.shares ? `↗ ${st.shares}` : ''].filter(Boolean).join(' · ') : '');

/** The state of one network of an item: off, out, error, warnings, ready. */
export function netState(x: SfItem, p: SfPlat): { cls: string; mark: string } {
  if (!x.plats.includes(p)) return { cls: 'off', mark: 'выкл' };
  if (x.pub?.[p]?.id) return { cls: 'out', mark: '✓' };
  if (x.pub?.err?.[p]) return { cls: 'err', mark: '!' };
  if (!sfHasDraft(x)) return { cls: 'wait', mark: '…' };
  const n = sfBad(x, p);
  return n ? { cls: 'w', mark: `⚠${n}` } : { cls: 'ok', mark: '✓' };
}
/** The stories of an own post: one chip for both networks. */
function StoryChip({ x }: { x: SfItem }) {
  const l = x.script?.story || [];
  if (!l.length) return null;
  const bad = l.some((p) => x.pub?.err?.[`${p}s`] && !x.pub?.[`${p}s`]?.id);
  const out = l.every((p) => x.pub?.[`${p}s`]?.id);
  return <span className={`sfp-ch st ${bad ? 'err' : out ? 'out' : 'ok'}`}>{x.script.only ? `сторис ${l.map((p) => ICON[p]).join(' ')}` : '+ сторис'}{bad ? ' !' : out ? ' ✓' : ''}</span>;
}
export function NetChips({ x }: { x: SfItem }) {
  return <span className="sfp-chips">{!x.script?.only && sfNetsOf(x).map((p) => { const t = netState(x, p); return <span key={p} className={`sfp-ch ${t.cls}`} title={NAME[p]}><i className={`p-${p}`}>{ICON[p]}</i>{t.mark}</span>; })}<StoryChip x={x} /></span>;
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

function Editor({ x, p, onDone, also, extra }: { x: SfItem; p: SfPlat; onDone: () => void; also?: { label: string; run: () => Promise<boolean> }; extra?: React.ReactNode }) {
  const sc = x.script || {};
  const area = useRef<HTMLTextAreaElement>(null);
  const reelCap = x.kind === 'reel' && (p === 'tg' || p === 'ig');
  const start = () => {
    if (p === 'tg') return x.kind === 'reel' ? sc.caption || '' : sc.text || '';
    if (p === 'ig') return sc.caption || sfIgCaption(x).body.replace(/\n*👉 Ссылка в профиле\s*$/, '');
    if (p === 'fb') return sfFbText(x).body;
    if (p === 'th') return sc.net?.th?.text || sfThText(x).text;
    return sfYt(x).desc;
  };
  const [text, setText] = useState(start);
  const [title, setTitle] = useState(p === 'yt' ? sfYt(x).title : x.kind === 'reel' ? sc.title || '' : '');
  const [tags, setTags] = useState(() => (p === 'fb' ? sc.net?.fb?.tags || (sc.tags || []).slice(0, 3) : sc.tags || []).map((t) => `#${String(t).replace(/^#/, '')}`).join(' '));
  const [busy, setBusy] = useState(false);
  const [topic, setTopic] = useState(() => sfThText(x).tag);
  const thN = p === 'th' ? thLen(text.trim()) : 0;
  const tagList = () => tags.split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean);
  const save = async (then = false) => {
    setBusy(true);
    let patch: Record<string, unknown>;
    if (p === 'tg') patch = x.kind === 'reel' ? { caption: text.trim(), title: title.trim() } : { text: text.trim() };
    else if (p === 'ig') patch = { caption: text.trim(), tags: tagList().slice(0, 30), ...(x.kind === 'reel' ? { title: title.trim() } : {}) };
    else if (p === 'fb') patch = { net: { ...(sc.net || {}), fb: { text: text.trim(), tags: tagList().slice(0, 3) } } };
    else if (p === 'th') patch = { net: { ...(sc.net || {}), th: { text: text.trim(), tag: thTag(topic) } } };
    else patch = { net: { ...(sc.net || {}), yt: { title: title.trim(), desc: text.trim() } } };
    const r = await safirEdit(x.id, patch).catch(() => null);
    setBusy(false);
    if (!r) { alert('Не сохранилось. Обнови страницу (или нужен SQL safir-social).'); return; }
    if (then && also && !(await also.run())) return;
    onDone();
  };
  const hint = p === 'tg' ? (x.kind === 'reel' ? 'Подпись под видео (общая с Instagram).' : 'Пустая строка — новый абзац. Первая короткая строка — жирный заголовок. Строку с 👉 оставь: это ссылка, слова можно поменять.')
    : p === 'ig' ? `Первая строка видна до «ещё» (до 125 знаков). Ссылки Сафир заменит на «👉 Ссылка в профиле».${reelCap ? ' Подпись общая с Telegram.' : ''}`
      : p === 'fb' ? 'Первые 1–2 строки видны до «Ещё». Ссылка на приложение работает — оставь её. Хэштегов 1–3.' : p === 'th' ? 'До 500 знаков вместе со ссылкой, эмодзи считается за 4. Пиши просто, как в разговоре. Вместо хэштегов одна тема.' : 'Заголовок до 60 знаков (Сафир добавит #Shorts), ниже описание.';
  return (
    <div className="sfp-edit">
      <p className="tiny">{hint}</p>
      {(p === 'yt' || (x.kind === 'reel' && p !== 'fb' && p !== 'th')) && <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="Заголовок" />}
      <textarea ref={area} value={text} rows={Math.min(22, Math.max(7, text.split('\n').length + 2))} maxLength={p === 'tg' ? 4000 : 2200} onChange={(e) => setText(e.target.value)} />
      <ParaTools text={text} set={setText} area={area} />
      {(p === 'ig' || p === 'fb') && <label className="sfp-tags">Хэштеги{p === 'fb' ? ' (1–3)' : ''}<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#ислам #коран" /></label>}
      {p === 'th' && <p className={`tiny sfp-thn${thN > TH_MAX ? ' hk-warn' : ''}`}>{thN} из {TH_MAX}{thN > TH_MAX ? ': лишнее обрежется' : ''}</p>}
      {p === 'th' && <label className="sfp-tags">Тема<input value={topic} maxLength={50} onChange={(e) => setTopic(e.target.value)} placeholder="Ислам" /></label>}
      {p === 'tg' && x.kind === 'tg' && text.trim() && <div className="sf-post sf-tgp"><small>Так будет в Telegram</small><p dangerouslySetInnerHTML={{ __html: sfTgHtml(x, text, sc.parts) }} /></div>}
      {extra}
      <div className="kt-acts">{also ? <><button type="button" disabled={busy || !text.trim()} onClick={() => save()}>{busy ? '…' : 'Сохранить'}</button><button type="button" className="p" disabled={busy || !text.trim()} onClick={() => save(true)}>{busy ? '…' : also.label}</button></>
        : <><button type="button" className="p" disabled={busy || !text.trim()} onClick={() => save()}>{busy ? '…' : 'Сохранить'}</button><button type="button" disabled={busy} onClick={onDone}>Отмена</button></>}</div>
    </div>
  );
}

// ===== how it will look, network by network =====

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function Media({ x, ratio }: { x: SfItem; ratio: '4:5' | '9:16' | 'wide' }) {
  const [i, setI] = useState(0);
  const sc = x.script || {};
  if (x.kind === 'reel') {
    if (x.media?.gone) return x.media.cover ? <img className={`sfp-media r${ratio === '4:5' ? '45' : '916'}`} src={x.media.cover} alt="" /> : <div className="sfp-media none">видео уже в соцсетях</div>;
    if (x.media?.video) return <video className={`sfp-media r${ratio === '9:16' ? '916' : ratio === '4:5' ? '45' : 'w'}`} src={x.media.video} controls playsInline preload="metadata" poster={x.media.cover} />;
    const fr = (sc.frames || []).filter((f) => f.img);
    return fr.length ? <div className="sfp-frames">{fr.map((f, k) => <figure key={k}><img src={f.img} alt={f.d} loading="lazy" /><figcaption>{f.t}</figcaption></figure>)}</div> : <div className="sfp-media none">ролик ещё не снят</div>;
  }
  const pics = sfPics(x);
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
  if (sc.own) {
    const im = sfPics(x);
    const t = sfOwnTg(x);
    return <div className="sf-post sf-tgp">{x.kind === 'reel' ? <Media x={x} ratio="9:16" /> : im.length > 1 ? <div className="sfpic-tgalbum">{im.slice(0, 4).map((u, k) => <img key={k} src={u} alt="" />)}{im.length > 4 && <span>+{im.length - 4}</span>}</div> : im[0] && <img src={im[0]} alt="" />}{t && <p dangerouslySetInnerHTML={{ __html: t }} />}</div>;
  }
  if (x.kind === 'reel') {
    return <div className="sf-post sf-tgp"><Media x={x} ratio="9:16" /><p dangerouslySetInnerHTML={{ __html: [sc.title ? `<b>${esc(sc.title)}</b>` : '', esc(sc.caption || ''), `👉 <a href="${esc(sfLink(x))}" target="_blank" rel="noopener">Открыть в приложении</a>`, (sc.tags || []).slice(0, 6).map((t) => `#${esc(t)}`).join(' ')].filter(Boolean).join('\n\n') }} /></div>;
  }
  if (!sc.text) return null;
  const html = sc.html && !sfTgEdited(x) ? (/\n\n/.test(sc.html) ? sc.html : sc.html.replace(/\n(?!— )/g, '\n\n')) : sfTgHtml(x, sc.text, sc.parts);
  const pics = sfPics(x);
  return <div className="sf-post sf-tgp">{pics.length > 1 ? <div className="sfpic-tgalbum">{pics.slice(0, 4).map((u, k) => <img key={k} src={u} alt="" loading="lazy" />)}{pics.length > 4 && <span>+{pics.length - 4}</span>}</div> : pics[0] && <img src={pics[0]} alt="" loading="lazy" />}<p dangerouslySetInnerHTML={{ __html: html }} /></div>;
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
function ThLook({ x, s }: { x: SfItem; s: SafirState }) {
  const t = sfThText(x);
  const link = (z: string) => esc(z).replace(/(https:\/\/living-muslim\.app\S*)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  return (
    <div className="sfp-thr">
      <i>LM</i>
      <div>
        <div className="hd"><b>{s.conn.th?.name || 'livingmuslimapp'}</b>{t.tag && <span> › {t.tag}</span>}<small>{hm(x.script?.times?.th || x.at)}</small></div>
        <p dangerouslySetInnerHTML={{ __html: link(t.text) }} />
        <Media x={x} ratio={x.kind === 'reel' ? '9:16' : '4:5'} />
        <div className="rx"><span>♡</span><span>💬</span><span>⟲</span><span>➤</span></div>
      </div>
    </div>
  );
}
function YtLook({ x }: { x: SfItem }) {
  const y = sfYt(x);
  return <div className="sfp-yt"><Media x={x} ratio="9:16" /><b>{y.title} #Shorts</b><p>{y.desc}</p></div>;
}

/** How a post looks in one network. */
export function NetLook({ x, p, s }: { x: SfItem; p: SfPlat; s: SafirState }) {
  return p === 'tg' ? <TgLook x={x} /> : p === 'ig' ? <IgLook x={x} /> : p === 'fb' ? <FbLook x={x} s={s} /> : p === 'th' ? <ThLook x={x} s={s} /> : <YtLook x={x} />;
}

// ===== one network tab =====

/** The text of one network, ready to paste by hand (as it would go out). */
export function sfNetText(x: SfItem, p: SfPlat): string {
  const sc = x.script || {};
  if (p === 'ig') { const c = sfIgCaption(x); return `${c.body}${c.tags ? `\n\n${c.tags}` : ''}`; }
  if (p === 'fb') { const f = sfFbText(x); return `${f.body}${f.tags ? `\n\n${f.tags}` : ''}`; }
  if (p === 'th') return sfThText(x).text;
  if (p === 'yt') { const y = sfYt(x); return `${y.title} #Shorts\n\n${y.desc}`.trim(); }
  if (x.kind === 'reel') return [sc.title || '', sc.caption || '', `👉 ${sfLink(x)}`, (sc.tags || []).slice(0, 6).map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');
  return String(sc.text || '');
}
/** The files of the post: the finished video, else the pictures (carousel slides or the one picture). */
export function sfFiles(x: SfItem): { url: string; name: string }[] {
  if (x.kind === 'reel') return x.media?.video ? [{ url: x.media.video, name: `living-muslim-${x.id}.mp4` }] : [];
  const imgs = sfPics(x);
  return imgs.map((url, k) => ({ url, name: `living-muslim-${x.id}${imgs.length > 1 ? `-${k + 1}` : ''}.${/\.jpe?g(\?|$)/i.test(url) ? 'jpg' : /\.webp(\?|$)/i.test(url) ? 'webp' : 'png'}` }));
}
async function saveFile(url: string, name: string) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    const u = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 30000);
  } catch {
    window.open(url, '_blank', 'noopener'); // the store does not allow it: open it, «Сохранить как…»
  }
}
/** «Скачать»: the files and the text of one network, to post it by hand when a network is down. */
function Download({ x, p }: { x: SfItem; p: SfPlat }) {
  const [say, setSay] = useState('');
  const files = sfFiles(x);
  const text = sfNetText(x, p);
  if (!files.length && !text) return null;
  const dl = async () => { setSay('Скачиваю…'); for (const f of files) await saveFile(f.url, f.name); setSay(files.length > 1 ? `Скачано файлов: ${files.length}.` : 'Скачано.'); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setSay(`Текст для ${NAME[p]} скопирован.`); }
    catch { setSay('Не скопировалось: выдели текст в превью и скопируй вручную.'); }
  };
  return (
    <div className="sfp-dl">
      {files.length > 0 && <button type="button" onClick={dl}>⬇ {x.kind === 'reel' ? 'Скачать ролик' : files.length > 1 ? `Скачать картинки (${files.length})` : 'Скачать картинку'}</button>}
      {text && <button type="button" onClick={copy}>⧉ Скопировать текст для {NAME[p]}</button>}
      {say && <small role="status">{say}</small>}
    </div>
  );
}

function NetTab({ x, p, s, reload, onEdit }: { x: SfItem; p: SfPlat; s: SafirState; reload: () => void; onEdit: (p: SfPlat) => void }) {
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [open, setOpen] = useState(false);
  const member = useContext(SfMember);
  const on = x.plats.includes(p);
  const ok = sfConn(s, p);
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
  const fit = async () => {
    setBusy('fit'); setSay('');
    const r = await safirOp({ act: 'fit', id: x.id, net: p });
    setBusy('');
    if (r.error) setSay(errText(r)); else { setSay(`Переписал под стандарты ${NAME[p]}.`); reload(); }
  };
  const fromTg = async () => {
    setBusy('copy');
    const patch = p === 'ig' ? { caption: '' } : { net: { ...(x.script?.net || {}), [p]: {} } };
    await safirEdit(x.id, patch).catch(() => alert('Не сохранилось.'));
    setBusy(''); reload();
  };
  const ownText = p === 'ig' ? Boolean(x.script?.caption) && x.kind === 'tg' && !sfIsIg(x) : p === 'fb' || p === 'th' ? Boolean(x.script?.net?.[p]?.text) : false;
  return (
    <div className="sfp-net">
      {done ? (
        <div className="sfp-sw done">{pub?.id ? <>✓ Вышло {hm(pub.at)} в {NAME[p]}{pub.url && <a href={pub.url} target="_blank" rel="noopener">открыть</a>}<small>{nStat(pub.stats)}{p === 'tg' ? 'Telegram не даёт ботам число просмотров' : ''}</small></> : <>Не выходило в {NAME[p]}</>}</div>
      ) : (
        <button type="button" className="sfp-sw" disabled={!ok && !on} onClick={toggle}>
          <span>Выкладывать в {NAME[p]}{account(s, p) ? ` · ${account(s, p)}` : ''}{!ok && <small>{member ? 'не подключён, это делает Ильгиз' : 'не подключён — Комната → Площадки'}</small>}</span>
          <i className={on ? 'on' : ''} />
        </button>
      )}
      {x.pub?.err?.[p] && <p className="tiny hk-warn">{x.pub.err[p]!.m}{x.pub.err[p]!.n >= 3 ? ' (3 попытки, сдался)' : ''}</p>}
      {on && !done && x.at && <p className="sfp-time"><span>{sfSent(x) ? `Выйдет ${when(x.script?.times?.[p] || x.at)}` : sfLate(x) ? <b className="hk-warn">⚠ Время {when(x.at)} прошло: {sfLate(x)}</b> : `Выйдет ${when(x.script?.times?.[p] || x.at)}, если нажмёшь «Запланировать»`}{x.script?.times?.[p] ? ' · своё время' : ''}</span></p>}
      <div className="sfp-look" onDoubleClick={() => editable && onEdit(p)}>
        {p === 'tg' ? <TgLook x={x} /> : p === 'ig' ? <IgLook x={x} /> : p === 'fb' ? <FbLook x={x} s={s} /> : p === 'th' ? <ThLook x={x} s={s} /> : <YtLook x={x} />}
      </div>
      {sfHasDraft(x) && (
        <button type="button" className={`sfp-chk${bad.length ? ' bad' : ''}`} onClick={() => setOpen(!open)}>
          <b>{bad.length ? `⚠ ${bad.length} из ${checks.length} не так` : `✓ всё по стандартам ${NAME[p]}`}</b><span>{open ? 'свернуть ▴' : 'подробнее ▾'}</span>
          {(open || bad.length > 0) && <ul>{(open ? checks : bad).map(([v, t]) => <li key={t} className={v ? 'ok' : 'no'}>{v ? '✓' : '⚠'} {t}</li>)}</ul>}
        </button>
      )}
      {editable && (
        <div className="sfp-tools">
          {(p !== 'yt' || x.kind === 'reel') && <button type="button" className={bad.length ? 'p' : ''} disabled={!!busy} onClick={fit}>{busy === 'fit' ? 'Переписываю…' : `✨ ${bad.length ? 'Переписать под стандарты' : `Переписать для ${NAME[p]}`}`}</button>}
          <button type="button" disabled={!!busy} onClick={() => onEdit(p)}>✎ Править</button>
          {ownText && <button type="button" disabled={!!busy} onClick={fromTg}>⇆ Взять из Telegram</button>}
        </div>
      )}
      {sfHasDraft(x) && <Download x={x} p={p} />}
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
  // «Другая тема» (14.12.2026): a new post at the same time, this one goes away; the hint in the field says what about
  const newTopic = async () => {
    if (busy) return;
    if (!confirm(`Сафир придумает новый пост на это же время${q.trim() ? ` (о чём: «${q.trim()}»)` : ''}, а «${x.topic}» уберёт. Дальше?`)) return;
    setBusy(true); setSay('');
    const r = await safirOp<{ ok?: boolean; topic?: string }>({ act: 'newtopic', id: x.id, wish: q.trim() });
    setBusy(false);
    if (r.error) setSay(errText(r)); else { setQ(''); setSay(`Готово: «${r.topic}». Старый пост убрал.`); onSaved(); }
  };
  return (
    <div className="kt-fix">
      {say && <p className="her"><TeamFace id="safir" size={20} />{say}</p>}
      {busy && <AiWork steps={['Получил правку', 'Переписываю']} now={1} typical="обычно до 30 с" />}
      <div className="kt-chips">{(x.kind === 'reel' ? FIX_REEL : sfIsIg(x) ? FIX_IG : FIX_TG).map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}
        <button type="button" disabled={busy} onClick={() => ask('', true)}>Написать заново</button>
        {x.status !== 'shoot' && <button type="button" className="sf-newtopic" disabled={busy} onClick={newTopic} title="Сафир придумает новый пост на это же время, этот уберёт">✦ Другая тема</button>}</div>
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
  const [pics, setPics] = useState(false);
  const nets = sfNetsOf(x);
  const editable = !['out', 'shoot', 'skip'].includes(x.status) && sfHasDraft(x);
  const preview = (p: SfPlat) => {
    const t = p === 'tg' ? (x.kind === 'reel' ? x.script?.caption : x.script?.text) : p === 'ig' ? sfIgCaption(x).body : p === 'fb' ? sfFbText(x).body : p === 'th' ? sfThText(x).text : sfYt(x).title;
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
        {editable && x.kind === 'tg' && <button type="button" disabled={!!busy} onClick={() => run('pic', { act: 'fix', id: x.id, ask: 'Другая картинка' }, 'Нарисовал другую картинку.')}>{busy === 'pic' ? 'Рисую…' : '🖼 Другая картинка (ИИ)'}</button>}
        {editable && x.kind === 'tg' && <button type="button" className="sfpic-btn" disabled={!!busy} onClick={() => setPics(true)}>📷 Своя картинка</button>}
        {editable && <button type="button" disabled={!!busy} onClick={() => setFix(!fix)}>{fix ? 'Готово' : '✍ Поправить'}</button>}
        {!['out', 'shoot', 'skip'].includes(x.status) && <button type="button" disabled={!!busy} onClick={() => safirAct(x.id, 'skip').then(reload)}>🗑 Убрать</button>}
      </div>
      {editable && x.kind === 'tg' && <NeedStrip x={x} onOpen={() => setPics(true)} reload={reload} />}
      {pics && <PicSheet x={x} s={s} onClose={() => setPics(false)} onSaved={reload} />}
      {move && <label className="sfp-time"><span>Новое время (Амстердам)</span><input type="datetime-local" defaultValue={toLocal(x.at)} onBlur={(e) => { if (e.target.value) void safirEdit(x.id, { at: fromLocal(e.target.value) }).then(() => { setMove(false); reload(); }); }} /></label>}
      {fix && <Fix x={x} onSaved={reload} />}
      {say && <p className="tiny" role="status">{say}</p>}
      <p className="tiny">{SF_SRC[x.src] ?? x.src} · ведёт на {x.link}{x.cost ? ` · потрачено ${usd(x.cost)}` : ''}</p>
    </div>
  );
}

// ===== the post =====

/** The opened post: the video choice of a reel, the tabs of the networks, one panel of actions at the bottom. */

// ===== sound and captions of a reel (09.12.2026, mockup /mnt/project-files/safir-sound approved) =====
let fontsOn = false;
/** Lora and Rubik for the preview of the captions (Manrope is already on the page). */
function loadSubFonts() {
  if (fontsOn || typeof document === 'undefined') return;
  fontsOn = true;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Lora:ital,wght@1,600&family=Rubik:wght@700&family=Manrope:wght@800&display=swap';
  document.head.appendChild(l);
}
const sec = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`;
/** ▶ one sound at a time, at the chosen volume. */
export function useSoundPreview() {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState('');
  useEffect(() => () => { ref.current?.pause(); }, []);
  const play = (id: string, vol = 0.6) => {
    ref.current?.pause();
    if (on === id) { setOn(''); return; }
    const z = sfSound(id);
    if (!z) return;
    const a = new Audio(z.url);
    a.volume = Math.min(1, Math.max(0.05, vol));
    a.onended = () => setOn('');
    a.play().catch(() => setOn(''));
    ref.current = a; setOn(id);
  };
  return { on, play };
}
export function mixNote(x: SfItem) {
  const m = x.media?.mix || '';
  if (m === 'todo') return { cls: 'wait', t: 'Накладываю звук и титры, около минуты…' };
  if (m.startsWith('err')) return { cls: 'bad', t: `Не получилось наложить звук и титры, уйдёт ролик без них. ${m.slice(4).trim()}` };
  if (m === 'ok') return { cls: 'ok', t: `Звук и титры наложены${x.media?.mix_at ? ` · ${hm(x.media.mix_at)}` : ''}` };
  return null;
}
/** «Короткие звуки» (14.12.2026): a tap, a page, a whoosh at a second of the reel. */
function FxBlock({ fx, all, dur, can, pv, onSet, own }: { fx: SfFx[]; all: typeof SF_SOUNDS; dur: number; can: boolean; pv: ReturnType<typeof useSoundPreview>; onSet: (l: SfFx[]) => void; own: boolean }) {
  const [id, setId] = useState(all[0]?.id || '');
  const [at, setAt] = useState(0);
  const add = () => { if (id) onSet([...fx, { id, at: Math.max(0, Math.min(dur - 0.3, at)) }].sort((a, b) => a.at - b.at)); };
  return (
    <section className="sf-av-c">
      <h5>✨ Короткие звуки <small>{fx.length ? `${fx.length} в ролике${own ? ' · выбрал ты' : ' · выбрал Сафир'}` : 'нет'}</small></h5>
      {fx.map((f, i) => { const z = sfSound(f.id); return <div key={i} className="sf-fx-r">
        <button type="button" className="pl" aria-label={`Послушать: ${z?.name}`} onClick={() => pv.play(f.id, 0.7)}>{pv.on === f.id ? '■' : '▶'}</button>
        <span>{z?.icon} {z?.name}</span><b>{f.at.toFixed(1)} с</b>
        <button type="button" className="link-btn" disabled={!can} aria-label="Убрать" onClick={() => onSet(fx.filter((_, k) => k !== i))}>×</button>
      </div>; })}
      <div className="sf-fx-add">
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Звук">{[...new Set(all.map((z) => z.group || ''))].map((g) => <optgroup key={g} label={SF_SOUND_GROUP[g] || g}>{all.filter((z) => (z.group || '') === g).map((z) => <option key={z.id} value={z.id}>{z.icon} {z.name}</option>)}</optgroup>)}</select>
        <button type="button" className="pl" aria-label="Послушать" onClick={() => pv.play(id, 0.7)}>{pv.on === id ? '■' : '▶'}</button>
        <label>на <input type="number" min={0} max={dur} step={0.5} value={at} onChange={(e) => setAt(Number(e.target.value) || 0)} /> с</label>
        <button type="button" className="ghost-btn" disabled={!can || fx.length >= 8} onClick={add}>+ Добавить</button>
      </div>
      <p className="tiny">Нажатие, перелистывание, «вжух» на повороте: звучат в нужную секунду поверх фона. До 8 в ролике.</p>
    </section>
  );
}

function AvBlock({ x, reload }: { x: SfItem; reload: () => void }) {
  useEffect(loadSubFonts, []);
  const sc = x.script || {};
  const snd = sc.sound || { id: '' };
  const subs: SfSubs = { on: true, lang: 'ru', style: 'box', font: 'manrope', lines: [], ...(sc.subs || {}) };
  const [vol, setVol] = useState(Math.round(sfVol(snd) * 100));
  const [lines, setLines] = useState<SfLine[]>(subs.lines);
  const [dirty, setDirty] = useState(false);
  const [adhan, setAdhan] = useState(sfSound(snd.id)?.kind === 'adhan');
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const pv = useSoundPreview();
  useEffect(() => { if (!dirty) setLines(subs.lines); }, [JSON.stringify(subs.lines)]); // eslint-disable-line react-hooks/exhaustive-deps
  const can = ['plan', 'todo', 'script', 'ready', 'sched', 'fail'].includes(x.status);
  const shot = Boolean(x.media?.raw || x.media?.video);
  const send = async (what: string, body: Record<string, unknown>) => {
    setBusy(what); setSay('');
    const r = await safirOp(body);
    setBusy('');
    if (r.error) { setSay(errText(r)); return false; }
    if (shot) setSay('Сохранено. Сафир наложит заново за минуту, бесплатно: исходное видео хранится.');
    reload();
    return true;
  };
  const pick = (id: string) => { const z = sfSound(id); const v = z?.kind === 'adhan' ? 60 : 25; setVol(v); send('snd', { act: 'av', id: x.id, sound: { id, vol: v / 100 } }); };
  const setSubs = (p: Partial<SfSubs>) => send('subs', { act: 'av', id: x.id, subs: p });
  const saveLines = async () => { if (await send('lines', { act: 'av', id: x.id, subs: { lines: lines.filter((l) => l.t.trim()) } })) setDirty(false); };
  const rewrite = async (lang?: 'ru' | 'en') => {
    if (lang && lang !== subs.lang && !(await send('lang', { act: 'av', id: x.id, subs: { lang } }))) return;
    if (await send('fit', { act: 'subsfit', id: x.id })) { setDirty(false); }
  };
  const cur = sfSound(snd.id);
  const nature = SF_SOUNDS.filter((z) => z.kind === 'nature');
  const groups = [...new Set(nature.map((z) => z.group || 'nature'))];
  const fx = (sc.fx || []).filter((f) => sfSound(f.id)?.kind === 'fx');
  const fxAll = SF_SOUNDS.filter((z) => z.kind === 'fx');
  const setFx = (list: { id: string; at: number }[]) => send('fx', { act: 'av', id: x.id, fx: list });
  const adhans = SF_SOUNDS.filter((z) => z.kind === 'adhan');
  const note = mixNote(x);
  const show = lines.find((l) => l.t.trim())?.t || (subs.lang === 'en' ? 'Your caption here' : 'Здесь будут титры');
  return (
    <div className="sf-av">
      {note && <p className={`sf-mix ${note.cls}`} role="status">{note.t}</p>}
      <section className="sf-av-c">
        <h5>🔊 Звук <small>{cur ? `${cur.icon} ${cur.name} · ${vol} %` : 'без звука'}{snd.own ? ' · выбрал ты' : snd.id ? ' · выбрал Сафир' : ''}</small></h5>
        {groups.map((g) => <div key={g}><p className="sf-snd-g">{SF_SOUND_GROUP[g] || g}</p><div className="sf-snd">
          {nature.filter((z) => (z.group || 'nature') === g).map((z) => (
            <span key={z.id} className={`sf-chip${snd.id === z.id ? ' on' : ''}`}>
              <button type="button" disabled={!can || Boolean(busy)} aria-pressed={snd.id === z.id} onClick={() => pick(z.id)}>{z.icon} {z.name}</button>
              <button type="button" className="pl" aria-label={`Послушать: ${z.name}`} onClick={() => pv.play(z.id, vol / 100)}>{pv.on === z.id ? '■' : '▶'}</button>
            </span>))}
        </div></div>)}
        <div className="sf-snd"><span className={`sf-chip${!snd.id ? ' on' : ''}`}><button type="button" disabled={!can || Boolean(busy)} aria-pressed={!snd.id} onClick={() => pick('')}>🔇 Без фона</button></span></div>
        <button type="button" className="sf-adhan-t" aria-expanded={adhan} onClick={() => setAdhan(!adhan)}>🕌 Азан {adhan ? '▴' : '▾'} <small>только для мечети и времени намаза, ставишь ты</small></button>
        {adhan && <div className="sf-snd">
          {adhans.map((z) => (
            <span key={z.id} className={`sf-chip a${snd.id === z.id ? ' on' : ''}`}>
              <button type="button" disabled={!can || Boolean(busy)} aria-pressed={snd.id === z.id} onClick={() => pick(z.id)}>{z.name}</button>
              <button type="button" className="pl" aria-label={`Послушать: ${z.name}`} onClick={() => pv.play(z.id, vol / 100)}>{pv.on === z.id ? '■' : '▶'}</button>
            </span>))}
        </div>}
        {snd.id && <label className="sf-vol">Громкость <input type="range" min={5} max={100} step={5} value={vol} disabled={!can} onChange={(e) => setVol(Number(e.target.value))} onPointerUp={() => send('snd', { act: 'av', id: x.id, sound: { id: snd.id, vol: vol / 100 } })} onKeyUp={() => send('snd', { act: 'av', id: x.id, sound: { id: snd.id, vol: vol / 100 } })} /><b>{vol} %</b></label>}
        <p className="tiny">Без музыки. Все звуки свободные (CC0), список и источники в «Комнате» → «Звуки».</p>
      </section>
      <FxBlock fx={fx} all={fxAll} dur={Number(x.dur) || 8} can={can && !busy} pv={pv} onSet={setFx} own={Boolean(sc.fx_own)} />
      <section className="sf-av-c">
        <h5>💬 Титры <small>{subs.on ? `${subs.lang.toUpperCase()} · ${SF_SUB_STYLES[subs.style]} · ${SF_FONTS[subs.font][0]}` : 'выключены'}</small>
          <label className="sf-sw"><input type="checkbox" checked={subs.on} disabled={!can || Boolean(busy)} onChange={(e) => setSubs({ on: e.target.checked })} /> {subs.on ? 'вкл' : 'выкл'}</label></h5>
        {subs.on && <>
          <div className="sf-subrow">
            <span className="lbl">Язык</span>
            {(['ru', 'en'] as const).map((l) => <button key={l} type="button" className="sf-pill" aria-pressed={subs.lang === l} disabled={!can || Boolean(busy)} onClick={() => (l !== subs.lang ? rewrite(l) : undefined)}>{l === 'ru' ? 'Русский' : 'English'}</button>)}
          </div>
          <div className="sf-styles">
            {(Object.keys(SF_SUB_STYLES) as SfSubStyle[]).map((k) => (
              <button key={k} type="button" aria-pressed={subs.style === k} disabled={!can || Boolean(busy)} onClick={() => setSubs({ style: k })}>
                <span className={`sf-subpv st-${k}`} style={{ backgroundImage: x.media?.cover || sc.frames?.[0]?.img ? `url(${x.media?.cover || sc.frames?.[0]?.img})` : undefined }}>
                  <em style={{ fontFamily: SF_FONTS[subs.font][1], fontStyle: subs.font === 'lora' ? 'italic' : 'normal' }}>{show}</em>
                </span>
                {SF_SUB_STYLES[k]}
              </button>))}
          </div>
          <div className="sf-subrow">
            <span className="lbl">Шрифт</span>
            {(Object.keys(SF_FONTS) as SfFont[]).map((f) => <button key={f} type="button" className="sf-pill" aria-pressed={subs.font === f} disabled={!can || Boolean(busy)} style={{ fontFamily: SF_FONTS[f][1], fontStyle: f === 'lora' ? 'italic' : 'normal', fontWeight: 700 }} onClick={() => setSubs({ font: f })}>{SF_FONTS[f][0]}</button>)}
          </div>
          <ol className="sf-lines">
            {lines.map((l, i) => (
              <li key={i}>
                <span className="tm">{sec(l.a)}–{sec(l.b)}</span>
                <input value={l.t} maxLength={84} disabled={!can} aria-label={`Строка ${i + 1}`} onChange={(e) => { setDirty(true); setLines(lines.map((z, k) => (k === i ? { ...z, t: e.target.value } : z))); }} />
                <button type="button" aria-label="Убрать строку" disabled={!can} onClick={() => { setDirty(true); setLines(lines.filter((_, k) => k !== i)); }}>×</button>
              </li>))}
          </ol>
          <div className="sf-subbar">
            {lines.length < 6 && <button type="button" className="ghost-btn" disabled={!can} onClick={() => { setDirty(true); const d = x.dur || 8; setLines([...lines, { a: lines.length ? lines[lines.length - 1].b : 0, b: d, t: '' }]); }}>+ строка</button>}
            {dirty && <button type="button" className="p" disabled={!can || Boolean(busy)} onClick={saveLines}>{busy === 'lines' ? '…' : 'Сохранить титры'}</button>}
            <button type="button" className="ghost-btn" disabled={!can || Boolean(busy)} onClick={() => rewrite()}>{busy === 'fit' || busy === 'lang' ? 'Пишу…' : '✨ Переписать титры'}</button>
          </div>
          <p className="tiny">Время строк Сафир подгонит под длину ролика ({x.dur} с). До 6 строк, до 84 знаков.</p>
        </>}
      </section>
      {say && <p className="tiny" role="status">{say}</p>}
    </div>
  );
}

// ===== «Когда выйдет»: any day and minute, one time or a time per network (09.12.2026, mockup /mnt/project-files/safir-when approved) =====
const AMS = { lat: 52.3676, lng: 4.9041, method: 'MuslimWorldLeague', madhab: 'shafi' } as unknown as Settings;
const ymdAdd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const ymdDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
const wdOf = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' });
const hmOf = (d: Date, plus = 0) => toLocal(new Date(Math.ceil((d.getTime() + plus * 60e3) / 300e3) * 300e3).toISOString()).slice(11, 16);
const shiftLocal = (v: string, min: number) => toLocal(new Date(Date.parse(fromLocal(v)) + min * 60e3).toISOString());
/** The hour (Amsterdam) when the posts that went out got the most views and likes; null while there are too few. */
export function sfBestHour(s: SafirState): number | null {
  const by: Record<number, number> = {};
  let n = 0;
  for (const x of s.items) {
    if (x.status !== 'out' || !x.at) continue;
    const sc = Object.values(x.pub || {}).reduce((t: number, z) => { const st = (z as { stats?: { likes?: number; views?: number } })?.stats; return st ? t + (st.views || 0) + 10 * (st.likes || 0) : t; }, 0);
    if (!sc) continue;
    n++;
    const h = Number(toLocal(x.at).slice(11, 13));
    by[h] = (by[h] || 0) + sc;
  }
  if (n < 3) return null;
  return Number(Object.entries(by).sort((a, b) => b[1] - a[1])[0][0]);
}
function quickTimes(ymd: string, best: number | null) {
  const out: { l: string; t: string; star?: boolean }[] = [];
  try {
    const pt = prayerTimes(AMS, new Date(`${ymd}T12:00:00Z`));
    out.push({ l: 'после Фаджра', t: hmOf(pt.fajr, 20) }, { l: 'после Зухра', t: hmOf(pt.dhuhr, 15) }, { l: 'после Магриба', t: hmOf(pt.maghrib, 15) });
  } catch { /* no prayer times: only the fixed ones */ }
  out.push({ l: 'вечер', t: '19:00' }, { l: 'поздно', t: '21:00' });
  if (best !== null) {
    const hit = out.find((z) => Number(z.t.slice(0, 2)) === best);
    if (hit) hit.star = true; else out.push({ l: 'лучший час', t: `${String(best).padStart(2, '0')}:00`, star: true });
  }
  return out;
}
/** Day of the week (up to 8 weeks ahead, or any date) and the minute. v = «YYYY-MM-DDTHH:MM» in Amsterdam. */
function WhenPicker({ v, set, best }: { v: string; set: (v: string) => void; best: number | null }) {
  const today = toLocal(new Date().toISOString()).slice(0, 10);
  const day = v.slice(0, 10) || today;
  const tm = v.slice(11, 16) || '19:00';
  const [wk, setWk] = useState(() => Math.max(0, Math.floor(ymdDiff(today, day) / 7)));
  const days = Array.from({ length: 7 }, (_, k) => ymdAdd(today, wk * 7 + k));
  const past = Date.parse(fromLocal(`${day}T${tm}`)) < Date.now();
  return (
    <div className="sfw-pick">
      <div className="sfw-days">{days.map((d) => <button key={d} type="button" aria-pressed={d === day} className={d === today ? 'tod' : ''} onClick={() => set(`${d}T${tm}`)}>{wdOf(d)}<b>{Number(d.slice(8))}</b></button>)}</div>
      <div className="sfw-row">
        <button type="button" className="sfw-q" disabled={wk === 0} onClick={() => setWk(wk - 1)}>‹ неделя</button>
        <button type="button" className="sfw-q" disabled={wk >= 7} onClick={() => setWk(wk + 1)}>Ещё ›</button>
        <label className="sfw-q sfw-date">📅 Другая дата<input type="date" min={today} value={day} onChange={(e) => { const d = e.target.value; if (d) { set(`${d}T${tm}`); setWk(Math.max(0, Math.floor(ymdDiff(today, d) / 7))); } }} /></label>
      </div>
      <div className="sfw-row">
        <TimePick value={tm} on label="Время" onChange={(t) => set(`${day}T${t}`)} />
        {quickTimes(day, best).map((z) => <button key={z.l} type="button" className="sfw-q" aria-pressed={tm === z.t} onClick={() => set(`${day}T${z.t}`)}>{z.l} {z.t}{z.star && <small title="больше всего просмотров у прошлых постов"> ★</small>}</button>)}
      </div>
      {past && <p className="tiny hk-warn">Это время уже прошло: выбери позже.</p>}
    </div>
  );
}
type WhenMode = 'go' | 'move' | 'set';
const whenMode = (x: SfItem): WhenMode => (x.status === 'sched' ? 'move' : x.status === 'ready' || (x.kind === 'tg' && x.status === 'script') ? 'go' : 'set');
/** «Когда выйдет»: one time for every network or a time per network; schedules (ready), moves (sched) or only keeps the time (not ready yet). */
function WhenCard({ x, s, reload, now, onDone, bind }: { x: SfItem; s: SafirState; reload: () => void; now?: () => void; onDone?: () => void; bind?: MutableRefObject<(() => Promise<boolean>) | null> }) {
  const nets = x.plats.length ? x.plats : sfNetsOf(x);
  const start = toLocal(x.at && Date.parse(x.at) > Date.now() ? x.at : new Date(Date.now() + 3600e3).toISOString());
  const [base, setBase] = useState(start);
  const [split, setSplit] = useState(() => nets.length > 1 && nets.some((p) => x.script?.times?.[p]));
  const [own, setOwn] = useState<Partial<Record<SfPlat, string>>>(() => Object.fromEntries(nets.map((p) => [p, x.script?.times?.[p] ? toLocal(x.script.times[p]) : start])));
  const [cur, setCur] = useState<SfPlat>(nets[0]);
  const [busy, setBusy] = useState(false);
  const mode = whenMode(x);
  const best = sfBestHour(s);
  const vals = split ? nets.map((p) => own[p] || base) : [base];
  const first = Math.min(...vals.map((v) => Date.parse(fromLocal(v))));
  const many = new Set(vals).size > 1;
  const txt = many ? `${new Set(vals).size} времени` : when(new Date(first).toISOString());
  const run = async () => {
    if (first < Date.now() + 30e3) { alert('Это время уже прошло: выбери позже.'); return false; }
    setBusy(true);
    try {
      const at = new Date(first).toISOString();
      // a network that is off keeps its own time for later
      const keep = Object.fromEntries(Object.entries(x.script?.times || {}).filter(([p]) => !nets.includes(p as SfPlat)));
      const times = split && many ? { ...keep, ...Object.fromEntries(nets.map((p) => [p, fromLocal(own[p] || base)])) } : keep;
      const r = await safirEdit(x.id, { at, times });
      if (!r) throw new Error('edit');
      if (mode === 'go') {
        if (Object.keys(x.pub?.err || {}).length) await safirOp({ act: 'unerr', id: x.id });
        const g = await safirAct(x.id, 'go', at);
        if (g?.r !== 'ok') throw new Error('go');
      }
    } catch { setBusy(false); alert('Не сохранилось. Обнови страницу.'); return false; }
    setBusy(false); reload(); onDone?.();
    return true;
  };
  if (bind) bind.current = run;
  const label = mode === 'go' ? `Запланировать · ${txt}` : mode === 'move' ? `Перенести на ${txt}` : `Сохранить время · ${txt}`;
  return (
    <div className="sfw">
      <div className="sfw-h">🗓 Когда выйдет<em>время Амстердама</em></div>
      {nets.length > 1 && <div className="hq-tri sfw-seg"><button type="button" aria-pressed={!split} onClick={() => setSplit(false)}>Одно время</button><button type="button" aria-pressed={split} onClick={() => { setSplit(true); setOwn(Object.fromEntries(nets.map((p) => [p, own[p] && own[p] !== start ? own[p] : base]))); }}>У каждой сети своё</button></div>}
      {split ? <>
        <div className="sfw-nets">{nets.map((p) => { const v = own[p] || base; return (
          <button key={p} type="button" aria-pressed={cur === p} onClick={() => setCur(p)}><i className={`p-${p}`}>{ICON[p]}</i><span>{NAME[p]}</span><em>{dayOf(fromLocal(v))}</em><b>{v.slice(11, 16)}</b></button>); })}</div>
        <p className="sfw-cur">{NAME[cur]}: день и время</p>
        <WhenPicker key={cur} v={own[cur] || base} set={(v) => setOwn({ ...own, [cur]: v })} best={best} />
        <div className="sfw-row">
          <button type="button" className="sfw-q" onClick={() => setOwn({ ...own, [cur]: shiftLocal(own[cur] || base, -15) })}>−15 мин</button>
          <button type="button" className="sfw-q" onClick={() => setOwn({ ...own, [cur]: shiftLocal(own[cur] || base, 15) })}>+15 мин</button>
          {cur !== nets[0] && <button type="button" className="sfw-q" onClick={() => setOwn({ ...own, [cur]: own[nets[0]] || base })}>как у {NAME[nets[0]]}</button>}
        </div>
      </> : <WhenPicker v={base} set={setBase} best={best} />}
      {!bind && <div className="sfp-bar">
        {now && <button type="button" disabled={busy} onClick={now}>{split && many ? 'Сейчас везде' : 'Сейчас'}</button>}
        <button type="button" className="p" disabled={busy} onClick={() => void run()}>{busy ? '…' : label}</button>
        {onDone && <button type="button" disabled={busy} onClick={onDone}>Закрыть</button>}
      </div>}
    </div>
  );
}
/** «✎ Править»: the whole post over the page — a tab per network, the text, and when it goes out. */
function FullEditor({ x, s, reload, start, onClose }: { x: SfItem; s: SafirState; reload: () => void; start: SfPlat; onClose: () => void }) {
  const nets = sfNetsOf(x);
  const [p, setP] = useState<SfPlat>(nets.includes(start) ? start : nets[0]);
  const bind = useRef<(() => Promise<boolean>) | null>(null);
  const mode = whenMode(x);
  const label = mode === 'go' ? 'Сохранить и запланировать' : mode === 'move' ? 'Сохранить и перенести' : 'Сохранить с этим временем';
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  const thumb = x.media?.cover || x.media?.img || x.script?.slides?.[0]?.img || x.script?.frames?.[0]?.img;
  return createPortal(
    <div className="sfw-dim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sfw-sheet" role="dialog" aria-modal="true" aria-label="Редактор поста">
        <div className="sfw-top"><div><b>Редактор поста</b><small>{x.topic}</small></div><button type="button" aria-label="Закрыть" onClick={onClose}>✕</button></div>
        <div className="sfp-tabs" role="tablist">{nets.map((p2) => <button key={p2} type="button" role="tab" aria-selected={p === p2} className={x.plats.includes(p2) ? '' : 'off'} onClick={() => setP(p2)}><i className={`p-${p2}`}>{ICON[p2]}</i>{NAME[p2]}</button>)}</div>
        {thumb && <div className="sfw-media"><img src={thumb} alt="" /><small>{x.kind === 'reel' ? `Ролик ${x.dur} с. Видео, звук и титры меняются под постом.` : 'Картинки меняют «📷 Своя картинка» и «Другая картинка» под постом.'}</small></div>}
        <Editor key={p} x={x} p={p} onDone={() => { reload(); onClose(); }} also={{ label, run: () => (bind.current ? bind.current() : Promise.resolve(true)) }} extra={<WhenCard x={x} s={s} reload={reload} bind={bind} />} />
      </div>
    </div>,
    document.body,
  );
}

/** An own post («Пишу сам») has its own simple view: no scripts, no models. */
export function PostView(p: { x: SfItem; s: SafirState; reload: () => void }) {
  return p.x.script?.own ? <OwnView {...p} /> : <SafirPostView {...p} />;
}
function SafirPostView({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const nets = sfNetsOf(x);
  const first = nets.find((p) => x.plats.includes(p)) || nets[0];
  const [tab, setTab] = useState<SfPlat | 'all'>(first);
  const [full, setFull] = useState<SfPlat | null>(null);
  const [move, setMove] = useState(false);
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
    setSay(r.error ? errText(r) : `Снимаю${sceneOn(x) ? ' по сценам' : ''}. Видео будет через 2–10 минут, пришлю пуш. Списано ≈ ${usd(r.est ?? 0)}.`);
    reload();
  };
  const setModel = async (m: string, d = dur) => { await safirEdit(x.id, { model: m, dur: sfFitDur(m, d), est: sfEst(m, d) }).catch(() => {}); reload(); };
  const canGo = x.status === 'ready' || (x.kind === 'tg' && x.status === 'script');
  // a reel in scenes costs the filmed seconds of its scenes (the screens of the app are free)
  const est = x.kind === 'reel' && sceneOn(x) ? sceneEst(x, model) : sfEst(model, dur);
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
          <summary><b>{x.status === 'ready' ? 'Снять заново' : 'Чем снимать'}</b> · {SF_VIDEO[model].n} · {dur} с · {usd(est)}</summary>
          {Object.entries(SF_VIDEO).map(([k, m]) => (
            <button key={k} type="button" aria-pressed={k === model} onClick={() => setModel(k)}><span>{m.n}<small>{m.note}</small></span><b>{usd(sfEst(k, dur))}</b></button>))}
          {!SF_VIDEO[model].durs && <div className="hq-tri">{[10, 15, 20, 30].map((d) => <button key={d} type="button" aria-pressed={dur === d} onClick={() => setModel(model, d)}>{d} с</button>)}</div>}
          <p className="tiny">Без музыки и без надписей в кадре: звук, титры, логотип, концовку и подписи предметов Сафир наложит сам после съёмки.</p>
        </details>
      )}
      {x.kind === 'reel' && draft && x.status !== 'out' && x.status !== 'skip' && <SceneBlock x={x} s={s} model={model} reload={reload} />}
      {x.kind === 'reel' && draft && x.status === 'script' && <SceneCheck x={x} s={s} model={model} />}
      {x.kind === 'reel' && draft && x.status !== 'out' && x.status !== 'skip' && <AvBlock x={x} reload={reload} />}
      {x.kind === 'reel' && x.status === 'out' && x.media?.mix && x.media.mix !== 'none' && <p className="tiny">{mixNote(x)?.t}</p>}
      {x.status === 'shoot' && <SfShoot x={x} />}
      {draft && <>
        <div className="sfp-tabs" role="tablist">
          {nets.map((p) => { const t = netState(x, p); return (
            <button key={p} type="button" role="tab" aria-selected={tab === p} className={t.cls === 'off' ? 'off' : ''} onClick={() => setTab(p)}>
              <i className={`p-${p}`}>{ICON[p]}</i>{NAME[p]}<em className={t.cls}>{t.mark === 'выкл' ? '—' : t.mark}</em>
            </button>); })}
          <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}><i className="p-all">⋯</i>Все</button>
        </div>
        {tab === 'all' ? <AllTab x={x} s={s} reload={reload} go={setTab} /> : <NetTab key={`${x.id}-${tab}`} x={x} p={tab} s={s} reload={reload} onEdit={setFull} />}
      </>}
      {x.err && x.status !== 'out' && <p className="bs-warn">{x.err}</p>}
      {say && <p className="tiny" role="status">{say}</p>}
      {canGo && <WhenCard key={`go-${x.id}-${x.at}`} x={x} s={s} reload={reload} now={() => act('now')} />}
      {x.status === 'sched' && move && <WhenCard key={`mv-${x.id}`} x={x} s={s} reload={reload} onDone={() => setMove(false)} />}
      {['plan', 'todo', 'script', 'fail'].includes(x.status) && !canGo && x.at && (move
        ? <WhenCard key={`set-${x.id}`} x={x} s={s} reload={reload} onDone={() => setMove(false)} />
        : <p className="sfp-time sfw-when"><span>🗓 Выйдет {when(x.at)}{x.status === 'plan' ? ' (после «Утвердить»)' : x.kind === 'reel' && x.status !== 'fail' ? ' (когда ролик снят и ты нажмёшь «Запланировать»)' : ''}</span><button type="button" className="link-btn" onClick={() => setMove(true)}>изменить</button></p>)}
      {full && <FullEditor x={x} s={s} reload={reload} start={full} onClose={() => setFull(null)} />}
      <div className="sfp-bar">
        {x.status === 'plan' && <><button type="button" className="p" disabled={busy} onClick={() => act('plan_ok')}>Утвердить</button><button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button></>}
        {x.kind === 'reel' && x.status === 'script' && <button type="button" className="p" disabled={busy} onClick={shoot}>Снимать · {usd(est)}</button>}
        {x.kind === 'reel' && x.status === 'fail' && x.script?.video_prompt && !x.media?.video && <button type="button" className="p" disabled={busy} onClick={shoot}>Снять ещё раз · {usd(est)}</button>}
        {sfLate(x) && <span className="sfp-st hk-warn">⚠ Время {hm(x.at)} прошло, без тебя не выйдет: {sfLate(x)}</span>}
        {x.status === 'fail' && (x.kind === 'tg' ? draft : Boolean(x.media?.video)) && <button type="button" className="p" disabled={busy} onClick={() => act('now')}>Опубликовать ещё раз</button>}
        {x.status === 'sched' && <>
          <span className="sfp-st">⏱ Выйдет {when(x.at)}{Object.keys(x.script?.times || {}).some((p) => x.plats.includes(p as SfPlat)) && <small>{x.plats.map((p) => `${NAME[p]} ${when(x.script?.times?.[p] || x.at)}`).join(' · ')}</small>}</span>
          <button type="button" disabled={busy} aria-expanded={move} onClick={() => setMove(!move)}>🗓 Перенести</button>
          {draft && <button type="button" disabled={busy} onClick={() => setFull(first)}>✎ Править</button>}
          {Date.parse(x.at || '') > Date.now() + 60000 && <button type="button" disabled={busy} onClick={() => act('now')}>Сейчас</button>}
          <button type="button" disabled={busy} onClick={() => act('back')}>Отменить выход</button>
        </>}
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
        <span className="t">{x.topic}<small><span className={`sf-k ${kindCls(x)}`}>{kindLabel(x)}</span>{x.kind === 'reel' ? ` ${x.dur} с${x.media?.video || x.script?.own ? '' : x.status === 'shoot' ? ' · снимается' : ` · не снят · ${usd(x.est)}`}` : ''}{x.status === 'out' ? ` · ${nStatAll(x)}` : ''}<span className={`sf-by${x.script?.own ? ' me' : ''}`}>{byOf(x)}</span>{x.src === 'khabar' && x.link.startsWith('/news/') ? <span className="sf-k sf-news">📰 Новость Хабара</span> : null}{sfFromIdea(s, x.id) ? <span className="sf-k sf-mine">💡 твоя идея</span> : null}{x.script?.wr ? <span className="sf-k sf-mine">✦ от Сценариста</span> : null}</small><NetChips x={x} /></span>
        <span className={`go${['Снимать', 'Утвердить'].includes(main) ? ' p' : ''}`}>{open ? '▴' : main}</span>
      </button>
      {x.status === 'shoot' && !open && <div className="sf-row-bar"><SfShoot x={x} brief /></div>}
      {open && <PostView x={x} s={s} reload={reload} />}
    </div>
  );
}
const nStatAll = (x: SfItem) => {
  const a = Object.values(x.pub || {}).reduce((t: { l: number; v: number }, z) => { const st = (z as { stats?: { likes?: number; views?: number } })?.stats; return st ? { l: t.l + (st.likes || 0), v: t.v + (st.views || 0) } : t; }, { l: 0, v: 0 });
  return a.l || a.v ? `${a.v ? `${a.v} просм. · ` : ''}♡\u00a0${a.l}` : 'вышло';
};

/** For «Решить» of Штаб: the same line, opened by tapping. */
export function ItemCard({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="kt-dr sfp-card"><PostRow x={x} s={s} reload={reload} open={open} onToggle={() => setOpen(!open)} /></div>;
}

/** Ready and clean posts (every network passes its checks): one press puts them all on schedule. */
export const sfClean = (x: SfItem) => (x.status === 'ready' || (x.status === 'script' && x.kind === 'tg')) && x.plats.every((p) => !sfBad(x, p));
export { SF_PLAT };

const mmss = (s: number) => (s < 60 ? `${Math.max(1, Math.round(s))} с` : `${Math.floor(s / 60)} мин ${Math.round(s % 60)} с`);
/** Seconds since an ISO time, ticking every second. */
function useSince(iso?: string | null): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!iso) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [iso]);
  const at = Date.parse(iso || '');
  return at ? Math.max(0, (now - at) / 1000) : 0;
}

/** «Сафир снимает ролик» (09.12.2026, шаг 3 прогресса): steps + the ≈ bar by the usual time, the studio gives no percent. */
export function SfShoot({ x, brief }: { x: SfItem; brief?: boolean }) {
  const job = x.media?.job;
  const sec = useSince(job?.at);
  const frac = job?.at ? Math.min(0.9, Math.max(0.02, sec / SF_SHOOT_TYPICAL)) : 0.02;
  const name = SF_VIDEO[job?.model || x.model]?.n ?? x.model;
  const at = job?.at ? new Date(job.at).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }) : '';
  const bar = <ProgBar est frac={frac} left={job?.at ? `идёт ${mmss(sec)} · обычно 2–10 мин` : 'обычно 2–10 мин'} />;
  if (brief) return bar;
  const late = sec > 15 * 60;
  return (
    <div className="sf-shot-run">
      <ProgSteps
        steps={['Сценарий и кадры', `Отправил в студию${at ? ` в ${at}` : ''}`, 'Снимается', 'Скачиваю видео', 'Накладываю звук и титры', 'Готово, пришлю пуш']}
        now={2}
        sub={{ 1: `${name} · ${x.dur} с · ≈ ${usd(job?.est ?? x.est)}`, 2: job?.prev ? 'Студия не приняла настройку, снимаю ещё раз с обычными' : job?.last ? `Скачать пока не вышло, пробую каждую минуту (${job.last.slice(0, 60)})` : undefined }}
      />
      {bar}
      <p className="tiny">Знак ≈ значит «примерно по времени»: студия не сообщает точный процент.{late ? ' Дольше обычного: если за 45 минут не придёт, деньги вернутся и можно снять ещё раз.' : ''}</p>
    </div>
  );
}
