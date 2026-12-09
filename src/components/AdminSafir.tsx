// «Штаб» → Сафир · соцсети (08.12.2026, mockup /mnt/project-files/safir approved).
// Hire (places, money limit), «План» of the week («Утвердить план», free), «Ролики»: script and storyboard → «Снимать»
// (paid video through Vercel AI Gateway) → video → «Опубликовать» (Instagram Reels, YouTube Shorts, Telegram at the
// planned time), «Вышло» with links, «Комната»: money, places, rhythm, voice rules. Data: src/safir.ts, server: api/_safir.js.
// Nothing goes out without the owner's «Опубликовать» (only ayah posts of the channel if he chose «Аят сам»).
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import {
  SF_DEF_VIDEO, SF_PLAT, SF_PLATS, SF_SRC, SF_VIDEO, safirAct, safirCfgSet, safirEdit, safirLoad, safirOp, sfEst, sfFitDur, sfHasDraft, sfIgCaption, sfIsIg, sfTgEdited, sfTgHtml, sfWaiting,
  type SafirState, type SfCfg, type SfItem, type SfPlat,
} from '../safir';

const TZ = 'Europe/Amsterdam';
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const dayOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, weekday: 'short', day: 'numeric' }) : '');
const usd = (n: number) => `$${Number(n || 0).toFixed(2)}`;
const nf = (n: number) => Number(n || 0).toLocaleString('ru-RU');
/** «2026-12-14T19:00» in Amsterdam for <input type="datetime-local">, and back. */
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const fromLocal = (v: string) => {
  const guess = Date.parse(`${v}:00Z`);
  const back = Date.parse(`${toLocal(new Date(guess).toISOString())}:00Z`);
  return new Date(guess - (back - guess)).toISOString();
};
const ERR: Record<string, string> = {
  budget: 'Не хватает месячного лимита. Подними лимит в «Комнате» или выбери модель дешевле.', state: 'Уже изменилось. Обнови страницу.',
  paused: 'Сафир на паузе. Включи в Штабе → Команда.', nosecret: 'На тестовой ссылке Сафир не работает с базой: проверь на сайте после «выложи».',
  noapp: 'Сначала впиши ключи приложения (ID и секрет).', igid: 'ID профиля Instagram — только цифры (Meta Business → Профили Instagram).', igtoken: 'Meta не приняла ключ. Проверь, что системному пользователю выданы профиль Instagram и приложение.', nochat: 'Впиши канал, например @livingmuslim.', model: 'Не получилось, попробуй ещё раз через минуту.',
  owner: 'Только для владельца.', net: 'Нет связи.',
};
const errText = (r: { error?: string; text?: string; detail?: string }) => r.text || ERR[r.error || ''] || `Не получилось: ${r.detail || r.error}`;

function Plats({ x }: { x: Pick<SfItem, 'plats'> }) {
  return <span className="sf-pl">{x.plats.map((p) => <i key={p} className={`p-${p}`}>{SF_PLAT[p][1]}</i>)}</span>;
}

// ===== how it will look =====

/** «Так будет в Instagram»: the profile line, the picture cut to 4:5 (a reel 9:16), the caption up to «ещё», and the checks of the standards. */
function IgLook({ x, reload }: { x: SfItem; reload?: () => void }) {
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const [more, setMore] = useState(false);
  const sc = x.script || {};
  const reel = x.kind === 'reel';
  const pics = reel ? [x.media?.cover || sc.frames?.[0]?.img || ''] : (sc.slides?.length ? sc.slides.map((z) => z.img) : [x.media?.img || '']);
  const c = sfIgCaption(x);
  if (!pics[0] && !c.body) return null;
  const cur = pics[Math.min(i, pics.length - 1)];
  const first = c.body.split('\n')[0];
  const cut = c.body.length > 125 ? c.body.slice(0, 125).replace(/\s+\S*$/, '') : c.body;
  const checks: [boolean, string][] = [
    [true, reel ? 'Видео 9:16 (Reels), уходит и в ленту' : `Фото 4:5, 1080×1350, JPEG — Сафир обрежет и сожмёт сам${pics.length > 1 ? ` · ${pics.length} в карусели (до 10)` : ''}`],
    [!!pics[0], pics[0] ? 'Картинка есть' : 'Нет картинки: в Instagram пост без картинки не выйдет'],
    [c.len <= 2200, `Подпись ${c.len} из 2200 знаков`],
    [first.length <= 125, `Первая строка ${first.length} знаков${first.length > 125 ? ': длиннее 125, крючок обрежется до «ещё»' : ' — видна целиком до «ещё»'}`],
    [c.nTags <= 30, `Хэштегов ${c.nTags} из 30`],
    [true, 'Ссылки в тексте Instagram не открывает: вместо них «👉 Ссылка в профиле»'],
    [!/[\u0600-\u06FF]/.test(first), /[\u0600-\u06FF]/.test(first) ? 'Первая строка по-арабски: крючок до «ещё» должен быть по-русски' : 'Только русский'],
    [c.nTags > 0, c.nTags ? 'Хэштеги есть' : 'Нет хэштегов: пост хуже находят'],
  ];
  const bad = checks.slice(2).some(([ok]) => !ok);
  const fit = async () => {
    setBusy(true); setSay('');
    const r = await safirOp({ act: 'igfit', id: x.id });
    setBusy(false);
    if (r.error) setSay(errText(r)); else { setSay('Переписал под стандарты Instagram.'); setMore(false); reload?.(); }
  };
  const canFit = reload && ['plan', 'todo', 'script', 'ready', 'sched'].includes(x.status);
  return (
    <div className="sf-igl">
      <div className="hq-sec"><span>Так будет в Instagram</span></div>
      <div className={`sf-igp${reel ? ' reel' : ''}`}>
        <div className="sf-igp-hd"><i>LM</i><b>livingmuslimapp</b><span>•••</span></div>
        <div className="sf-igp-pic">
          {reel && x.media?.video ? <video src={x.media.video} muted playsInline controls preload="metadata" poster={pics[0]} /> : cur ? <img src={cur} alt="" loading="lazy" /> : <div className="sf-noimg">нет картинки</div>}
          {pics.length > 1 && <><button type="button" className="prev" disabled={i === 0} onClick={() => setI(i - 1)}>‹</button><button type="button" className="next" disabled={i >= pics.length - 1} onClick={() => setI(i + 1)}>›</button><span className="n">{i + 1}/{pics.length}</span></>}
          {reel && <span className="sf-igp-reel">▶ Reels</span>}
        </div>
        <div className="sf-igp-act"><span>♡</span><span>💬</span><span>➤</span><span className="r">🔖</span></div>
        {pics.length > 1 && <div className="sf-ig-dots">{pics.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>}
        <p className="sf-igp-cap"><b>livingmuslimapp</b> {more ? <>{c.body}{c.tags && <><br /><br /><span className="tg">{c.tags}</span></>}</> : <>{cut}{c.body.length > cut.length || c.tags ? <>… <button type="button" className="link-btn" onClick={() => setMore(true)}>ещё</button></> : null}</>}</p>
      </div>
      <ul className="sf-igchk">{checks.map(([ok, t]) => <li key={t} className={ok ? 'ok' : 'no'}>{ok ? '✓' : '⚠'} {t}</li>)}</ul>
      {canFit && <div className="sf-igfit">
        <button type="button" className={bad ? 'pri-btn' : 'ghost-btn'} disabled={busy} onClick={fit}>{busy ? 'Переписываю…' : bad ? 'Переписать под стандарты' : 'Переписать для Instagram'}</button>
        {bad && !busy && <small>Сафир перепишет подпись: крючок до 125 знаков, без ссылок, хэштеги. Telegram не изменится.</small>}
        {say && <small role="status">{say}</small>}
      </div>}
    </div>
  );
}

/** The whole post as it will go out: the storyboard and caption of a reel, the carousel of an Instagram post, the channel post. */
function Look({ x, reload }: { x: SfItem; reload?: () => void }) {
  const sc = x.script || {};
  const caption = (sc.caption || sc.caption_en || sc.tags?.length) ? (
    <div className="sf-cap"><small>Подпись{sc.title ? ` · ${sc.title}` : ''}</small><p>{sc.caption}</p>{sc.caption_en && <p className="en">{sc.caption_en}</p>}{sc.tags?.length ? <p className="tags">{sc.tags.map((t) => `#${t}`).join(' ')}</p> : null}</div>
  ) : null;
  if (x.kind === 'reel') return <>
    {sc.frames?.length ? <>
      {sc.hook && <p className="sf-hook"><b>Первые 2 секунды:</b> {sc.hook}</p>}
      <div className="sf-frames">{sc.frames.map((f, k) => (
        <figure key={k}>{f.img ? <img src={f.img} alt={f.d} loading="lazy" /> : <div className="sf-noimg">кадр не нарисован</div>}<figcaption><b>{f.t}</b> {f.d}</figcaption></figure>
      ))}</div>
    </> : null}
    {x.media?.video && <video className="sf-video" src={x.media.video} controls playsInline preload="metadata" poster={x.media.cover} />}
    {caption}
    {x.plats.includes('ig') && sc.caption && <IgLook x={x} reload={reload} />}
  </>;
  if (sfIsIg(x)) {
    const sl = sc.slides || [];
    if (!sl.length) return null;
    return <IgLook x={x} reload={reload} />;
  }
  if (!sc.text) return null;
  // as in the channel: the HTML the server made (its words are escaped there), or the old plain text by paragraphs
  const html = sc.html && !sfTgEdited(x) ? (/\n\n/.test(sc.html) ? sc.html : sc.html.replace(/\n(?!— )/g, '\n\n')) : sfTgHtml(x, sc.text, sc.parts);
  return <>
    <div className="sf-post sf-tgp">{x.media?.img && <img src={x.media.img} alt="" loading="lazy" />}<p dangerouslySetInnerHTML={{ __html: html }} /></div>
    {x.plats.includes('ig') && <IgLook x={x} reload={reload} />}
  </>;
}

/** «Редактировать текст»: the words right in the post. A channel post is one text (an empty line = a new paragraph);
 * an Instagram post and a reel have the caption and the tags. */
function EditText({ x, onDone }: { x: SfItem; onDone: () => void }) {
  const sc = x.script || {};
  const tg = x.kind === 'tg' && !sfIsIg(x);
  const [text, setText] = useState(tg ? sc.text || '' : sc.caption || '');
  const [tags, setTags] = useState((sc.tags || []).map((t) => `#${String(t).replace(/^#/, '')}`).join(' '));
  const [igc, setIgc] = useState(tg ? sc.caption || '' : '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const patch: Record<string, unknown> = tg ? { text: text.trim(), ...(sc.caption ? { caption: igc.trim() } : {}) } : { caption: text.trim(), tags: tags.split(/[\s,]+/).map((t) => t.replace(/^#/, '')).filter(Boolean).slice(0, 30) };
    const r = await safirEdit(x.id, patch).catch(() => null);
    setBusy(false);
    if (!r) { alert('Не сохранилось. Обнови страницу.'); return; }
    onDone();
  };
  const rows = Math.min(24, Math.max(8, text.split('\n').length + 2));
  return (
    <div className="sf-edit">
      <p className="tiny">{tg ? 'Пустая строка — новый абзац. Первая короткая строка — жирный заголовок. Строку с 👉 оставь: это ссылка, её текст можно поменять.' : 'Первая строка видна до «ещё» (до 125 знаков). Ссылки Instagram не открывает: Сафир заменит их на «👉 Ссылка в профиле».'}</p>
      <textarea value={text} rows={rows} maxLength={tg ? 4000 : 2200} onChange={(e) => setText(e.target.value)} />
      {!tg && <label className="sf-tags">Хэштеги<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#ислам #коран" /></label>}
      {tg && sc.caption && <label className="sf-tags">Подпись в Instagram (своя, после «Переписать под стандарты»)<textarea value={igc} rows={8} maxLength={2200} onChange={(e) => setIgc(e.target.value)} /></label>}
      {tg && text.trim() && <div className="sf-post sf-tgp"><small>Так будет в Telegram</small><p dangerouslySetInnerHTML={{ __html: sfTgHtml(x, text, sc.parts) }} /></div>}
      <div className="kt-acts">
        <button type="button" className="p" disabled={busy || !text.trim()} onClick={save}>{busy ? '…' : 'Сохранить'}</button>
        <button type="button" disabled={busy} onClick={onDone}>Отмена</button>
      </div>
    </div>
  );
}

/** One item of the plan, opened: its draft, «Поправить», «Убрать». */
function PlanItem({ x, reload }: { x: SfItem; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [fix, setFix] = useState(false);
  const [edit, setEdit] = useState(false);
  const [say, setSay] = useState('');
  const draft = sfHasDraft(x);
  const now = async () => {
    setBusy(true); setSay('');
    const r = await safirOp({ act: 'preview', id: x.id });
    setBusy(false);
    if (r.error) setSay(errText(r)); else reload();
  };
  return (
    <div className="sf-open">
      <p className="sf-idea">{x.idea}<small> · {SF_SRC[x.src] ?? x.src} · ведёт на {x.link} · {when(x.at)}</small></p>
      {draft ? <Look x={x} reload={reload} /> : <div className="sf-wait-d">
        <p className="tiny">{busy ? (x.kind === 'reel' ? 'Пишу сценарий и рисую кадры, около минуты…' : 'Пишу пост и рисую картинку…') : 'Черновик ещё пишется: Сафир дописывает план по 2 пункта каждые 5 минут.'}</p>
        <button type="button" className="ghost-btn" disabled={busy} onClick={now}>{busy ? '…' : 'Показать сейчас'}</button>
      </div>}
      {x.err && <p className="bs-warn">{x.err}</p>}
      {say && <p className="tiny" role="status">{say}</p>}
      {fix && <Fix x={x} onSaved={reload} />}
      {edit && <EditText x={x} onDone={() => { setEdit(false); reload(); }} />}
      <div className="kt-acts">
        {draft && !edit && <button type="button" disabled={busy} onClick={() => setEdit(true)}>Редактировать текст</button>}
        {draft && <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>}
        <button type="button" disabled={busy} onClick={() => safirAct(x.id, 'skip').then(reload)}>Убрать</button>
      </div>
    </div>
  );
}

// ===== one item =====

const FIX_REEL = ['Короче подпись', 'Другой первый кадр', 'Теплее', 'Добавь английский', 'Без людей в кадре'];
const FIX_TG = ['Короче', 'Теплее', 'Другая картинка', 'Без картинки', 'Другой аят'];
const FIX_IG = ['Короче подпись', 'Другие картинки', 'Больше слайдов', 'Теплее', 'Добавь английский'];
const kindLabel = (x: SfItem, short = false) => (x.kind === 'reel' ? (short ? '▶' : '▶ Ролик') : sfIsIg(x) ? (short ? 'IG' : 'IG пост') : (short ? 'TG' : 'TG пост'));
const kindCls = (x: SfItem) => (x.kind === 'reel' ? 'k-reel' : sfIsIg(x) ? 'k-ig' : 'k-tg');

function Fix({ x, onSaved }: { x: SfItem; onSaved: () => void }) {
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
      {busy && <p className="her">Переписываю и перерисовываю кадры…</p>}
      <div className="kt-chips">{(x.kind === 'reel' ? FIX_REEL : sfIsIg(x) ? FIX_IG : FIX_TG).map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}
        <button type="button" disabled={busy} onClick={() => ask('', true)}>Написать заново</button></div>
      <form className="hk-input" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={600} onChange={(e) => setQ(e.target.value)} placeholder="Что изменить…" />
        <button type="submit" className="pri-btn" disabled={busy || !q.trim()}>➤</button>
      </form>
    </div>
  );
}

/** Places and time before «Опубликовать». */
function When({ x, conn, onSaved }: { x: SfItem; conn: SafirState['conn']; onSaved: () => void }) {
  const [at, setAt] = useState(toLocal(x.at));
  const can = (p: SfPlat) => (p === 'tg' ? true : p === 'yt' ? conn.yt.ok : conn.ig.ok);
  const toggle = async (p: SfPlat) => {
    const n = x.plats.includes(p) ? x.plats.filter((y) => y !== p) : [...x.plats, p];
    if (!n.length) return;
    await safirEdit(x.id, { plats: n }).catch(() => alert('Не сохранилось.')); onSaved();
  };
  return (
    <div className="sf-when">
      <div className="sf-to">{(x.kind === 'reel' ? SF_PLATS : sfIsIg(x) ? ['ig'] as SfPlat[] : (x.media?.img ? ['tg', 'ig'] as SfPlat[] : ['tg'] as SfPlat[])).map((p) => (
        <button key={p} type="button" aria-pressed={x.plats.includes(p)} onClick={() => toggle(p)} className={can(p) ? '' : 'no'}>
          {SF_PLAT[p][0]}{!can(p) && <small>не подключён</small>}
        </button>))}</div>
      <label className="sf-at">Когда (Амстердам)
        <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} onBlur={() => { if (at && at !== toLocal(x.at)) void safirEdit(x.id, { at: fromLocal(at) }).then(onSaved); }} />
      </label>
    </div>
  );
}

export function ItemCard({ x, s, reload }: { x: SfItem; s: SafirState; reload: () => void }) {
  const [fix, setFix] = useState(false);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const sc = x.script || {};
  const model = SF_VIDEO[x.model] ? x.model : (s.cfg.model && SF_VIDEO[s.cfg.model] ? s.cfg.model : SF_DEF_VIDEO);
  const dur = sfFitDur(model, x.dur || s.cfg.dur || 8);
  const act = async (a: 'go' | 'skip' | 'back' | 'plan_ok' | 'now') => {
    setBusy(true); setSay('');
    try {
      // «Опубликовать сейчас»: a scheduled one is taken back first, then it goes with the time «now» (the minute cron sends it)
      if (a === 'now' && x.status === 'sched') await safirAct(x.id, 'back');
      if ((a === 'go' || a === 'now') && (x.status === 'fail' || Object.keys(x.pub?.err || {}).length)) await safirOp({ act: 'unerr', id: x.id, to: x.status === 'fail' ? (x.kind === 'reel' ? 'ready' : 'script') : undefined });
      const r = a === 'now' ? await safirAct(x.id, 'go', new Date().toISOString()) : await safirAct(x.id, a);
      if (r?.r !== 'ok') alert('Не получилось. Обнови страницу.');
      else if (a === 'now') setSay('Отправляю: выйдет в течение минуты.');
    } catch { alert('Нет связи.'); }
    setBusy(false); reload();
  };
  const shoot = async () => {
    setBusy(true); setSay('');
    const r = await safirOp<{ est?: number }>({ act: 'shoot', id: x.id });
    setBusy(false);
    setSay(r.error ? errText(r) : `Снимаю. Видео будет через 2–10 минут, пришлю пуш. Списано ≈ ${usd(r.est ?? 0)}.`);
    reload();
  };
  const setModel = async (m: string, d = dur) => { await safirEdit(x.id, { model: m, dur: sfFitDur(m, d), est: sfEst(m, d) }).catch(() => {}); reload(); };
  const errs = Object.entries(x.pub?.err || {}) as [SfPlat, { n: number; m: string }][];
  return (
    <div className={`kt-dr sf-dr sf-${x.status}`}>
      <div className="kt-hd">
        <span className={`sf-k ${kindCls(x)}`}>{kindLabel(x)}</span>
        <b className="sf-top">{x.topic}</b>
        <span className="kt-tm">{when(x.at)}</span>
      </div>
      <p className="sf-idea">{x.idea}<small> · {SF_SRC[x.src] ?? x.src} · {x.link}</small></p>
      {x.status === 'todo' && <p className="tiny">✍ Сафир пишет сценарий и рисует кадры (несколько минут).</p>}

      <Look x={x} reload={reload} />

      {x.kind === 'reel' && ['script', 'ready', 'fail'].includes(x.status) && sc.video_prompt && (
        <div className="sf-models">
          <div className="hq-sec"><span>{x.status === 'ready' ? 'Снять заново' : 'Чем снимать'}</span><i>{dur} с</i></div>
          {Object.entries(SF_VIDEO).map(([k, m]) => (
            <button key={k} type="button" aria-pressed={k === model} onClick={() => setModel(k)}>
              <span>{m.n}<small>{m.note}</small></span><b>{usd(sfEst(k, dur))}</b>
            </button>))}
          {!SF_VIDEO[model].durs && <div className="hq-tri">{[10, 15, 20, 30].map((d) => <button key={d} type="button" aria-pressed={dur === d} onClick={() => setModel(model, d)}>{d} с</button>)}</div>}
          <p className="tiny">Без музыки и без надписей в кадре: модель их не делает. Звук и текст поверх видео добавим следующим шагом.</p>
        </div>
      )}
      {x.status === 'shoot' && <p className="tiny sf-wait">🎬 Снимается ({SF_VIDEO[x.model]?.n ?? x.model}, {x.dur} с). Обычно 2–10 минут.</p>}
      {(['ready', 'sched'].includes(x.status) || (x.kind === 'tg' && x.status === 'script')) && <When x={x} conn={s.conn} onSaved={reload} />}
      {x.err && x.status !== 'out' && <p className="bs-warn">{x.err}</p>}
      {say && <p className="tiny" role="status">{say}</p>}
      {fix && <Fix x={x} onSaved={reload} />}
      {edit && <EditText x={x} onDone={() => { setEdit(false); reload(); }} />}

      <div className="kt-acts">
        {x.status === 'plan' && <><button type="button" className="p" disabled={busy} onClick={() => act('plan_ok')}>Утвердить</button><button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button></>}
        {x.kind === 'reel' && x.status === 'script' && <button type="button" className="p" disabled={busy} onClick={shoot}>Снимать · {usd(sfEst(model, dur))}</button>}
        {x.kind === 'reel' && x.status === 'fail' && x.script?.video_prompt && !x.media?.video && <button type="button" className="p" disabled={busy} onClick={shoot}>Снять ещё раз · {usd(sfEst(model, dur))}</button>}
        {(x.status === 'ready' || (x.kind === 'tg' && x.status === 'script')) && <><button type="button" className="p" disabled={busy} onClick={() => act('now')}>Опубликовать сейчас</button><button type="button" disabled={busy} onClick={() => act('go')}>По расписанию · {when(x.at)}</button></>}
        {x.status === 'fail' && (x.kind === 'tg' ? Boolean(x.script?.text || x.script?.slides?.length) : Boolean(x.media?.video)) && <button type="button" className="p" disabled={busy} onClick={() => act('now')}>Опубликовать сейчас</button>}
        {x.kind === 'reel' && x.status === 'ready' && <button type="button" disabled={busy} onClick={shoot}>Снять заново</button>}
        {['script', 'ready', 'fail', 'sched'].includes(x.status) && sfHasDraft(x) && !edit && <button type="button" disabled={busy} onClick={() => setEdit(true)}>Редактировать текст</button>}
        {['script', 'ready', 'fail'].includes(x.status) && <button type="button" disabled={busy} onClick={() => setFix((v) => !v)}>{fix ? 'Готово' : 'Поправить'}</button>}
        {['todo', 'script', 'ready', 'fail'].includes(x.status) && <button type="button" disabled={busy} onClick={() => act('skip')}>Убрать</button>}
      </div>
      {x.status === 'sched' && <div className="kt-done"><span>⏱ Выйдет {when(x.at)} · <Plats x={x} /></span>{Date.parse(x.at || '') > Date.now() + 60000 && <button type="button" className="link-btn" disabled={busy} onClick={() => act('now')}>Сейчас</button>}<button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Отменить</button></div>}
      {x.status === 'out' && <div className="kt-done sf-out"><span>✓ Вышло {when(x.at)}</span>{SF_PLATS.filter((p) => x.pub?.[p]?.url || x.pub?.[p]?.id).map((p) => x.pub[p]?.url ? <a key={p} href={x.pub[p]!.url} target="_blank" rel="noopener">{SF_PLAT[p][0]}</a> : <span key={p}>{SF_PLAT[p][0]} ✓</span>)}</div>}
      {errs.length > 0 && <p className="tiny hk-warn">{errs.map(([p, e]) => `${SF_PLAT[p][0]}: ${e.m}${e.n >= 3 ? ' (3 попытки, сдался)' : ''}`).join(' · ')}</p>}
      {x.status === 'skip' && <div className="kt-done"><span>Убрано</span><button type="button" className="link-btn" disabled={busy} onClick={() => act('back')}>Вернуть</button></div>}
    </div>
  );
}

export interface SfCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Everything of Сафир that waits for the owner, for «Решить». */
export function safirCards(s: SafirState | null, reload: () => void): SfCard[] {
  if (!s) return [];
  const w = sfWaiting(s);
  const out: SfCard[] = [];
  if (w.plan.length) out.push({ key: 'sf-plan', tag: ['план', 'q'], rank: 4, node: <PlanBlock s={s} reload={reload} short /> });
  for (const x of [...w.shoot, ...w.go]) out.push({ key: `sf${x.id}`, tag: [x.kind === 'reel' ? 'ролик' : 'пост', 'q'], rank: 5, node: <ItemCard x={x} s={s} reload={reload} /> });
  for (const x of w.fail) out.push({ key: `sf${x.id}`, tag: ['не вышло', 'u'], rank: 2, node: <ItemCard x={x} s={s} reload={reload} /> });
  return out;
}
/** What he did by himself, for «Сделали сами». */
export function safirDone(s: SafirState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const day = s.items.filter((x) => x.status === 'out' && x.at && Date.parse(x.at) > Date.now() - 86400000);
  return day.length ? [`Сафир опубликовал: ${day.map((x) => x.topic).join(', ')}`] : [];
}

// ===== the plan =====

const fmtDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const weekName = (w?: string | null) => (w ? `${fmtDay(w)} – ${fmtDay(new Date(Date.parse(`${w}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10))}` : '');

function PlanBlock({ s, reload, short = false }: { s: SafirState; reload: () => void; short?: boolean }) {
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [redo, setRedo] = useState(false);
  const [wish, setWish] = useState('');
  const [say, setSay] = useState('');
  const plan = s.items.filter((x) => x.status === 'plan').sort((a, b) => Date.parse(a.at || '') - Date.parse(b.at || ''));
  const est = plan.reduce((a, x) => a + Number(x.est || 0), 0);
  const ready = plan.filter(sfHasDraft).length;
  const week = plan[0]?.week || s.st?.plan_week;
  const ok = async () => { setBusy('ok'); try { await safirAct(null, 'plan_ok'); } catch { alert('Нет связи.'); } setBusy(''); reload(); };
  const again = async (act: 'replan' | 'clear') => {
    setBusy(act); setSay('');
    const r = await safirOp<{ r?: string }>({ act, wish: wish.trim() });
    setBusy('');
    if (r.error) setSay(errText(r)); else { setRedo(false); setWish(''); setOpen(null); setSay(act === 'clear' ? 'Убрал весь план.' : 'Новый план готов. Черновики допишу за полчаса.'); }
    reload();
  };
  if (!plan.length) return say ? <p className="tiny" role="status">{say}</p> : null;
  const n = { reel: plan.filter((x) => x.kind === 'reel').length, ig: plan.filter(sfIsIg).length };
  return (
    <div className="kt-dr sf-plan">
      <div className="kt-hd"><TeamFace id="safir" size={22} /><b>План недели{week ? ` · ${weekName(week)}` : ''}</b><span className="kt-tm">≈ {usd(est)} если снять всё</span></div>
      {s.st?.plan_say && <p className="sf-idea">{s.st.plan_say}</p>}
      <p className="tiny">{n.reel} {n.reel === 1 ? 'ролик' : 'ролика'} (Instagram Reels, YouTube Shorts, Telegram) · {n.ig} в Instagram · {plan.length - n.reel - n.ig} в Telegram. {short ? '' : `Нажми на строку, чтобы открыть пост целиком. Черновики готовы: ${ready} из ${plan.length}.`}</p>
      <div className="sf-days">{plan.map((x) => (
        <div key={x.id} className={`sf-item${open === x.id ? ' on' : ''}`}>
          <button type="button" className="sf-row" disabled={short} aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>
            <span className="d">{dayOf(x.at)}</span>
            <span className={`sf-k ${kindCls(x)}`}>{kindLabel(x, true)}</span>
            <span className="t">{x.topic}{!short && <small>{x.idea}</small>}</span>
            <span className="r"><Plats x={x} /><b>{x.est ? usd(x.est) : '¢'}</b>{!short && <i>{sfHasDraft(x) ? (open === x.id ? '▴' : '▾') : '…'}</i>}</span>
          </button>
          {open === x.id && <PlanItem x={x} reload={reload} />}
        </div>))}</div>
      <p className="tiny">Утвердить = бесплатно: черновики уже написаны (центы). Платишь за видео только кнопкой «Снимать» у ролика.</p>
      {say && <p className="tiny" role="status">{say}</p>}
      {redo && !short && <div className="sf-redo">
        <textarea value={wish} rows={2} maxLength={600} onChange={(e) => setWish(e.target.value)} placeholder="Что не так? Например: меньше новостей, больше про намаз и азкары, один ролик про умру" />
        <div className="kt-acts">
          <button type="button" className="p" disabled={!!busy} onClick={() => again('replan')}>{busy === 'replan' ? 'Составляю, около минуты…' : 'Убрать всё и составить заново'}</button>
          <button type="button" disabled={!!busy} onClick={() => { if (confirm('Убрать весь план недели? Новый придёт в воскресенье или по кнопке «Составить план сейчас».')) void again('clear'); }}>{busy === 'clear' ? '…' : 'Просто убрать всё'}</button>
          <button type="button" className="link-btn" disabled={!!busy} onClick={() => setRedo(false)}>Отмена</button>
        </div>
      </div>}
      <div className="kt-acts">
        <button type="button" className="p" disabled={!!busy} onClick={ok}>{busy === 'ok' ? '…' : 'Утвердить план'}</button>
        {!short && !redo && <button type="button" disabled={!!busy} onClick={() => setRedo(true)}>Не нравится план</button>}
      </div>
    </div>
  );
}

// ===== places =====

function Places({ s, reload, hire = false }: { s: SafirState; reload: () => void; hire?: boolean }) {
  const [open, setOpen] = useState<SfPlat | ''>('');
  const [chat, setChat] = useState(s.cfg.tg_chat || '');
  const [id, setId] = useState('');
  const [sec, setSec] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const tg = s.st?.tg;
  const checkTg = async () => {
    const c = chat.trim().replace(/^https?:\/\/t\.me\//, '').replace(/^@?/, '@');
    if (c.length < 3) return;
    setBusy(true); setMsg('');
    await safirCfgSet({ tg_chat: c }).catch(() => {});
    const r = await safirOp<{ ok?: boolean; title?: string; err?: string }>({ act: 'tg', chat: c });
    setBusy(false);
    setMsg(r.error ? errText(r) : r.ok ? `Готово: «${r.title}», бот может публиковать.` : `Пока нет: ${r.err}`);
    reload();
  };
  const connect = async (p: 'yt' | 'ig') => {
    setBusy(true); setMsg('');
    if (id.trim() || sec.trim()) await safirCfgSet({ apps: { [p]: { id: id.trim() || String(s.cfg.apps?.[p]?.id || ''), secret: sec.trim() } } }).catch(() => {});
    const r = await safirOp<{ url?: string; ok?: boolean; name?: string; m?: string }>({ act: 'auth', p });
    setBusy(false);
    if (r.url) window.location.href = r.url;
    else if (r.ok) { setMsg(`Instagram подключён ✓ @${r.name || ''}`); setId(''); setSec(''); reload(); }
    else setMsg(r.m ? `${errText(r)} (${r.m})` : errText(r));
  };
  const app = (p: 'yt' | 'ig') => s.cfg.apps?.[p];
  const row = (p: SfPlat, sub: string, ok: boolean) => (
    <button type="button" className={`sf-place${ok ? ' ok' : ''}`} onClick={() => { setOpen(open === p ? '' : p); setMsg(''); setId(''); setSec(''); }}>
      <i className={`p-${p}`}>{SF_PLAT[p][1]}</i><span>{SF_PLAT[p][0]}<small>{sub}</small></span><b>{ok ? 'готово ✓' : 'Подключить ›'}</b>
    </button>
  );
  return (
    <div className="kh-src">
      <div className="hq-sec"><span>Площадки</span><i>всё на hello@living-muslim.app</i></div>
      {row('ig', s.conn.ig.ok ? `@${s.conn.ig.name} · Reels` : 'Reels', s.conn.ig.ok)}
      {open === 'ig' && (
        <div className="sf-how">
          <ol>
            <li>Профиль Instagram (профессиональный) добавлен в бизнес-портфолио: <a href="https://business.facebook.com/latest/settings/instagram_account" target="_blank" rel="noopener">Meta Business → Профили Instagram</a>.</li>
            <li>Там же «Системные пользователи» → системный пользователь-админ → «Назначить объекты»: профиль Instagram и приложение.</li>
            <li>«Сгенерировать маркер» → приложение, срок «Никогда», разрешения <code>instagram_basic</code>, <code>instagram_content_publish</code>.</li>
            <li>Впиши сюда ID профиля Instagram (цифры) и вставь маркер, нажми «Подключить». Маркер не истекает.</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('ig')?.id ? `ID: ${app('ig')?.id}` : 'ID профиля Instagram (цифры)'} inputMode="numeric" />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('ig')?.secret ? 'маркер сохранён' : 'Маркер доступа (EAA…)'} type="password" autoComplete="off" />
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('ig')}>Подключить Instagram</button>{s.conn.ig.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'ig' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('yt', s.conn.yt.ok ? `${s.conn.yt.name} · Shorts` : 'вертикальные до 60 с', s.conn.yt.ok)}
      {open === 'yt' && (
        <div className="sf-how">
          <ol>
            <li>Войди в Google как hello@living-muslim.app и создай канал на <a href="https://www.youtube.com/create_channel" target="_blank" rel="noopener">youtube.com/create_channel</a> (название Living Muslim).</li>
            <li>В <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">Google Cloud</a> включи «YouTube Data API v3», затем <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a> → «OAuth client ID» → Web application.</li>
            <li>Адрес возврата (Authorized redirect URI): <code>https://living-muslim.app/safir/yt</code>. На экране согласия добавь hello@ в тестовые пользователи.</li>
            <li>Скопируй Client ID и Client secret сюда и нажми «Подключить».</li>
          </ol>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={app('yt')?.id ? `ID: ${String(app('yt')?.id).slice(0, 18)}…` : 'Client ID'} />
          <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder={app('yt')?.secret ? 'секрет сохранён' : 'Client secret'} type="password" autoComplete="off" />
          <p className="tiny">Пока Google не проверил приложение, YouTube может делать загруженные ролики закрытыми. Тогда открой их вручную в YouTube Studio или пройди проверку.</p>
          <div className="kt-acts"><button type="button" className="p" disabled={busy} onClick={() => connect('yt')}>Подключить YouTube</button>{s.conn.yt.ok && <button type="button" onClick={() => safirCfgSet({ disc: 'yt' }).then(reload)}>Отключить</button>}</div>
        </div>
      )}
      {row('tg', tg?.ok ? `${tg.title} · бот @${tg.bot} админ` : 'наш бот станет админом канала', !!tg?.ok)}
      {open === 'tg' && (
        <div className="sf-how">
          <ol>
            <li>В Telegram создай публичный канал Living Muslim и придумай адрес, например @livingmuslim.</li>
            <li>Канал → Администраторы → Добавить → найди нашего бота Living Muslim → оставь право «Публикация сообщений».</li>
            <li>Впиши адрес канала и нажми «Проверить».</li>
          </ol>
          <form className="bs-add" onSubmit={(e) => { e.preventDefault(); void checkTg(); }}>
            <input value={chat} onChange={(e) => setChat(e.target.value)} placeholder="@канал" maxLength={80} />
            <button type="submit" className="ghost-btn" disabled={busy || !chat.trim()}>{busy ? '…' : 'Проверить'}</button>
          </form>
        </div>
      )}
      {msg && <p className="tiny" role="status">{msg}</p>}
      {hire && <p className="tiny">Можно подключить позже: без площадки Сафир всё равно готовит план, сценарии и ролики.</p>}
    </div>
  );
}

// ===== the room =====

function Room({ s, reload }: { s: SafirState; reload: () => void }) {
  const c = s.cfg;
  const set = async (p: Omit<SfCfg, 'apps'>) => { try { await safirCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const budget = Number(c.budget) || 40;
  const [v, setV] = useState('');
  const voice = c.voice ?? [];
  const top = Object.entries(s.by || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const byId = new Map(s.items.map((x) => [`s${x.id}`, x.topic]));
  return (
    <div className="bs-res">
      <div className="sf-money"><span>Потрачено в этом месяце</span><b>{usd(s.month.usd)} из ${budget}</b><i style={{ width: `${Math.min(100, (s.month.usd / budget) * 100)}%` }} /><small>видео {usd(s.month.video)} · картинки и тексты в остальном. Тексты пишет Claude, они видны у Хазина.</small></div>
      <div className="kh-kv"><div><b>{nf(s.month.reels)}</b>роликов</div><div><b>{nf(s.month.tg)}</b>постов TG</div><div><b>{nf(s.clicks)}</b>переходов</div></div>
      <div className="kh-kv"><div><b>{nf(s.app)}</b>открыли приложение</div><div><b>{nf(s.month.out)}</b>вышло всего</div><div><b>{usd(s.month.out ? s.month.usd / s.month.out : 0)}</b>за выход</div></div>
      {top.length > 0 && <><div className="hq-sec"><span>Что привело людей (30 дней)</span></div>{top.map(([k, n]) => <div key={k} className="kh-off"><span>{byId.get(k) ?? k}</span><b>{n}</b></div>)}</>}
      <Places s={s} reload={reload} />
      <div className="hq-sec"><span>Ритм и деньги</span></div>
      <div className="hq-rule"><b>Лимит в месяц на картинки и видео</b><div className="hq-tri">{[15, 40, 120].map((n) => <button key={n} type="button" aria-pressed={budget === n} onClick={() => set({ budget: n })}>${n}</button>)}</div><small>У лимита Сафир останавливается и спрашивает. $15 эконом, $40 советую, $120 ролик каждый день.</small></div>
      <div className="hq-rule"><b>Роликов в неделю</b><div className="hq-tri">{[1, 2, 3, 5].map((n) => <button key={n} type="button" aria-pressed={(c.reels ?? 2) === n} onClick={() => set({ reels: n })}>{n}</button>)}</div></div>
      <div className="hq-rule"><b>Постов в Instagram в неделю</b><div className="hq-tri">{[0, 2, 3, 5].map((n) => <button key={n} type="button" aria-pressed={(c.igs ?? 2) === n} onClick={() => set({ igs: n })}>{n}</button>)}</div><small>Карусели из 2–5 картинок с подписью. Ролики и так идут в Instagram Reels.</small></div>
      <div className="hq-rule"><b>Постов в Telegram в неделю</b><div className="hq-tri">{[3, 7, 14].map((n) => <button key={n} type="button" aria-pressed={(c.tgs ?? 7) === n} onClick={() => set({ tgs: n })}>{n}</button>)}</div></div>
      <div className="hq-rule"><b>Модель видео по умолчанию</b><div className="sf-models">{Object.entries(SF_VIDEO).map(([k, m]) => <button key={k} type="button" aria-pressed={(c.model || SF_DEF_VIDEO) === k} onClick={() => set({ model: k, dur: sfFitDur(k, c.dur || 8) })}><span>{m.n}<small>{m.note}</small></span><b>{usd(sfEst(k, c.dur || 8))}</b></button>)}</div></div>
      <div className="hq-rule"><b>Аят дня в Telegram</b><div className="hq-tri"><button type="button" aria-pressed={!c.tg_auto} onClick={() => set({ tg_auto: false })}>Спрашивать меня</button><button type="button" aria-pressed={Boolean(c.tg_auto)} onClick={() => set({ tg_auto: true })}>Аят сам</button></div><small>«Аят сам»: пост с аятом выходит в своё время без тебя. Текст аята и перевод берутся из Корана в приложении, ИИ их не пишет. Хадисы и всё остальное только после «Опубликовать».</small></div>
      <div className="hq-rule"><b>План недели</b><div className="hq-tri">{[[0, 'вс 18:00'], [6, 'сб 18:00'], [5, 'пт 15:00']].map(([d, t]) => <button key={d} type="button" aria-pressed={(c.plan_dow ?? 0) === d} onClick={() => set({ plan_dow: d as number, plan_hh: d === 5 ? 15 : 18 })}>{t}</button>)}</div></div>
      <div className="hq-rule"><b>Сафир работает</b><div className="hq-tri"><button type="button" aria-pressed={!c.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(c.off)} onClick={() => set({ off: true })}>Пауза</button></div><small>На паузе не пишет и не планирует; то, что ты уже отправил кнопкой «Опубликовать», всё равно выйдет.</small></div>
      <div className="hq-sec"><span>Как выглядит пост в Telegram</span></div>
      <div className="bs-rule">Жирный заголовок · пустая строка между абзацами · аят: арабский отдельной строкой, перевод цитатой с сурой · 2–4 коротких абзаца по 1–3 предложения · «Что сделать сегодня» выделено · ссылка словами «👉 Открыть …», без голого адреса · 1–2 эмодзи на пост · длинный пост: картинка крупно над текстом одним сообщением</div>
      <div className="hq-sec"><span>Правила кадра</span></div>
      <div className="bs-rule">Лица крупно, детей и женщин крупным планом ИИ не рисует; люди со спины, руки, природа, мечети · пророков и сахабов никогда · без музыки · арабский текст только из нашей базы, ИИ его не пишет</div>
      <div className="hq-sec"><span>Твои правила</span><i>{voice.length}</i></div>
      {voice.map((x) => <div key={x} className="kh-off"><span>{x}</span><button type="button" className="link-btn" onClick={() => set({ voice: voice.filter((y) => y !== x) })}>Убрать</button></div>)}
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const t = v.trim(); if (t && !voice.includes(t)) void set({ voice: [...voice, t].slice(-20) }); setV(''); }}>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Например: в пятницу всегда про сурату Кахф" maxLength={160} />
        <button type="submit" className="ghost-btn" disabled={!v.trim()}>Добавить</button>
      </form>
    </div>
  );
}

function Hire({ s, onDone }: { s: SafirState; onDone: () => void }) {
  const [budget, setBudget] = useState(40);
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire sf-hire">
        <TeamFace id="safir" size={64} />
        <h3>Сафир · соцсети</h3>
        <p>«Посланник». Ролики и посты для Instagram, YouTube Shorts и Telegram. Ничего не выходит без твоего «Опубликовать».</p>
      </div>
      <Places s={s} reload={onDone} hire />
      <div className="hq-rule"><b>Деньги на картинки и видео в месяц (AI Gateway)</b><div className="hq-tri">{[15, 40, 120].map((n) => <button key={n} type="button" aria-pressed={budget === n} onClick={() => setBudget(n)}>${n}</button>)}</div><small>У лимита Сафир остановится и спросит.</small></div>
      <div className="amn-can"><b>✓ Умеет</b>план недели, сценарии, раскадровка, подписи RU/EN, хэштеги · берёт материал у Хабара, блога и сервисов · видео через AI Gateway по твоей кнопке<br /><b className="no">✕ Не делает</b>не публикует без тебя · не отвечает людям (это Башир) · не рисует лица крупно и пророков</div>
      <button type="button" className="pri-btn big-btn sf-btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await safirCfgSet({ hired: true, budget, plats: ['ig', 'yt', 'tg'] }); const r = await safirOp({ act: 'plan' }); if (r.error && r.error !== 'nosecret') alert(errText(r)); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить safir.sql в Supabase.' : 'Не получилось. Проверь интернет.'); }
        setBusy(false);
      }}>{busy ? 'Сафир составляет план…' : 'Нанять Сафира'}</button>
      <p className="tiny">После найма сразу предложит план на следующую неделю. Потом каждое воскресенье в 18:00.</p>
    </div>
  );
}

const CB: Record<string, string> = {
  'yt-ok': 'YouTube подключён ✓', 'ig-ok': 'Instagram подключён ✓', 'yt-nochannel': 'Вход есть, но у аккаунта нет канала YouTube. Создай канал и подключи ещё раз.',
  'yt-norefresh': 'Google не дал постоянный доступ. Отключи приложение в myaccount.google.com/permissions и подключи ещё раз.',
};
const cbText = (r: string) => CB[r] ?? (r.endsWith('-denied') ? 'Ты отменил разрешение.' : r.endsWith('-state') ? 'Ссылка устарела, нажми «Подключить» ещё раз.' : `Не получилось подключить (${r}).`);

export function AdminSafir({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<SafirState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'plan' | 'reels' | 'out' | 'ask' | 'room'>('plan');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(() => { try { const r = sessionStorage.getItem('lm.safirRes'); sessionStorage.removeItem('lm.safirRes'); return r ? cbText(r) : ''; } catch { return ''; } });
  const reload = () => { safirLoad(14).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // a video in work: look again every 30 s
    if (!s?.items.some((x) => x.status === 'shoot' || x.status === 'todo')) return undefined;
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Сафиру нужна своя таблица: запусти supabase/safir.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire s={s} onDone={reload} />;
  const op = async (act: 'plan' | 'run') => {
    setBusy(true); setMsg('');
    const r = await safirOp<{ r?: string }>({ act });
    setBusy(false);
    setMsg(r.error ? errText(r) : act === 'plan' ? (/planned \d/.test(String(r.r)) ? 'План готов, смотри ниже.' : 'План на следующую неделю уже есть.') : 'Готово.');
    reload();
  };
  const byAt = (a: SfItem, b: SfItem) => Date.parse(a.at || a.created) - Date.parse(b.at || b.created);
  const work = s.items.filter((x) => ['todo', 'script', 'shoot', 'ready', 'sched', 'fail'].includes(x.status)).sort(byAt);
  const reels = work.filter((x) => x.kind === 'reel');
  const posts = work.filter((x) => x.kind === 'tg');
  const out = s.items.filter((x) => x.status === 'out').sort((a, b) => -byAt(a, b));
  const w = sfWaiting(s);
  return (
    <div className="kh-room sf-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>План{w.plan.length ? ` · ${w.plan.length}` : ''}</button>
        <button type="button" aria-pressed={view === 'reels'} onClick={() => setView('reels')}>Ролики{w.shoot.length + w.go.length ? ` · ${w.shoot.length + w.go.length}` : ''}</button>
        <button type="button" aria-pressed={view === 'out'} onClick={() => setView('out')}>Вышло</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'room'} onClick={() => setView('room')}>Комната</button>
      </div>
      {msg && <p className="tiny" role="status">{msg}</p>}
      {!s.conn.ig.ok && !s.conn.yt.ok && !s.st?.tg?.ok && view !== 'room' && <p className="bs-warn">Площадки ещё не подключены: ролики будут готовиться, но выйти им некуда. <button type="button" className="link-btn" onClick={() => setView('room')}>Подключить</button></p>}
      {view === 'plan' && <>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.plan_at ? `План на неделю с ${s.st.plan_week} составлен ${when(s.st.plan_at)}.` : 'Плана ещё нет.'} Новый план каждое {['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'][s.cfg.plan_dow ?? 0]}.</p>
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={() => op('plan')}>{busy ? 'Составляю…' : '↻ Составить план сейчас'}</button></div>
        <PlanBlock s={s} reload={reload} />
        {!w.plan.length && <p className="hq-empty">Нового плана нет. Утверждённое во вкладке «Ролики».</p>}
        {posts.length > 0 && <><div className="hq-sec"><span>Посты в работе · {posts.length}</span></div>{posts.map((x) => <ItemCard key={x.id} x={x} s={s} reload={reload} />)}</>}
      </>}
      {view === 'reels' && <>
        <div className="kh-run"><button type="button" className="ghost-btn" disabled={busy} onClick={() => op('run')}>{busy ? 'Работаю…' : '↻ Написать сценарии сейчас'}</button></div>
        {!reels.length && <p className="hq-empty">Роликов в работе нет. Утверди план.</p>}
        {reels.map((x) => <ItemCard key={x.id} x={x} s={s} reload={reload} />)}
      </>}
      {view === 'out' && <>
        <p className="tiny">Ссылки в подписях с меткой ?src=s… : переходы видны в «Комнате».</p>
        {!out.length && <p className="hq-empty">Пока ничего не вышло.</p>}
        {out.map((x) => <ItemCard key={x.id} x={x} s={s} reload={reload} />)}
      </>}
      {view === 'ask' && <AgentAsk agent="safir" />}
      {view === 'room' && <Room s={s} reload={reload} />}
    </div>
  );
}
