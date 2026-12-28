// «Поправить» → «Сам»: the owner's own editor of a news card of Хабар (06.12, mockup /mnt/project-files/news-editor/).
// Headline (RU/EN, size, the label above it), text with a small markdown (bold, italic, lists, links, space between
// paragraphs), the card's colour and cover (an icon or the owner's own photo, never a media photo), the section,
// «с пользой» (fact, steps, country, city, button) and the sources. A live card on top; «Как увидят» shows the post
// in the circle, on the site and in English. Saved with lm_khabar_edit; only items that are not out yet.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CITIES } from '../cities';
import { shrinkPhoto } from '../posts';
import {
  KH_COUNTRY, KH_TAG, KH_UTOPIC, khabarEdit, khabarOp, khabarPhoto, khText, khTitle,
  type KhItem, type KhSrc, type KhTag, type KhUTopic, type KhUseful,
} from '../khabar';
import { LOOK_COLORS, LOOK_ICONS, LOOK_LABEL, NewsHead, RichText, cleanLook, lookLabel, type LookLabel, type NewsLook } from '../newsLook';

type Tab = 'head' | 'text' | 'look' | 'use' | 'src';
type Lang = 'ru' | 'en';
interface Side { title: string; text: string; mean: string }
const SERVICES: [string, string, string][] = [
  ['/ramadan', 'Рамадан: подготовка', 'Ramadan: get ready'], ['/umrah', 'Умра', 'Umrah'], ['/prayer', 'Время намаза', 'Prayer times'],
  ['/mosques', 'Мечети рядом', 'Mosques nearby'], ['/quran', 'Коран', 'The Quran'], ['/halal', 'Халяль-сканер', 'Halal scanner'],
  ['/courses', 'Курсы', 'Courses'], ['/new', 'Новый путь', 'New path'],
];
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
const EMO = ['🤲', '🕋', '🕌', '🌙', '📖', '✅', '📅', '📍'];

export function KhabarEditor({ x, onSaved, onClose }: { x: KhItem; onSaved: () => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('head');
  const [lang, setLang] = useState<Lang>('ru');
  const [ru, setRu] = useState<Side>({ title: khTitle(x.body), text: khText(x.body), mean: x.mean });
  const [en, setEn] = useState<Side>({ title: khTitle(x.en), text: khText(x.en), mean: x.mean_en });
  const [dua, setDua] = useState(x.dua);
  const [tag, setTag] = useState<KhTag>(x.tag);
  const [look, setLook] = useState<NewsLook>(cleanLook(x.look));
  const [u, setU] = useState<KhUseful | null>(x.u ?? null);
  const [link, setLink] = useState(x.link);
  const [srcs, setSrcs] = useState<KhSrc[]>(x.srcs);
  const [photo, setPhoto] = useState<{ url: string; mime?: string; b64?: string } | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [busy, setBusy] = useState('');
  const [prev, setPrev] = useState<'' | 'circle' | 'site' | 'en'>('');
  const [step, setStep] = useState('');
  const [nu, setNu] = useState({ u: '', n: '' });
  const file = useRef<HTMLInputElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (x.has_photo) khabarPhoto(x.id).then((p) => { if (p) setPhoto({ url: `data:${p.mime};base64,${p.b64}` }); }).catch(() => {}); }, [x.id, x.has_photo]);

  const side = lang === 'ru' ? ru : en;
  const setSide = (p: Partial<Side>) => (lang === 'ru' ? setRu((s) => ({ ...s, ...p })) : setEn((s) => ({ ...s, ...p })));
  const L = (p: NewsLook) => setLook((l) => ({ ...l, ...p }));
  const [tagRu, tagEn, cls] = KH_TAG[tag] ?? KH_TAG.ummah;
  const small = (lg: Lang) => `Living Muslim News · ${lookLabel(look, lg === 'en' ? tagEn : tagRu, lg === 'en')}${u ? (lg === 'en' ? ' · useful' : ' · с пользой') : ''}`;
  const head = (lg: Lang) => <NewsHead look={look} tagCls={cls} small={small(lg)} title={(lg === 'en' ? en : ru).title || '…'} photo={photo?.url ?? null} />;

  // ---------- the text toolbar ----------
  const wrap = (a: string, b = a) => {
    const el = ta.current; if (!el) return;
    const { selectionStart: s0, selectionEnd: s1, value } = el;
    const mid = value.slice(s0, s1) || (a === '[' ? 'текст' : 'текст');
    const next = value.slice(0, s0) + a + mid + b + value.slice(s1);
    setSide({ text: next });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s0 + a.length, s0 + a.length + mid.length); });
  };
  const prefix = (p: (i: number) => string) => {
    const el = ta.current; if (!el) return;
    const { selectionStart: s0, selectionEnd: s1, value } = el;
    const from = value.lastIndexOf('\n', s0 - 1) + 1;
    const toRaw = value.indexOf('\n', s1); const to = toRaw < 0 ? value.length : toRaw;
    const lines = value.slice(from, to).split('\n').map((l, i) => p(i) + l.replace(/^\s*(?:[-•]|\d{1,2}[.)])\s+/, ''));
    setSide({ text: value.slice(0, from) + lines.join('\n') + value.slice(to) });
  };
  const insert = (t: string) => {
    const el = ta.current; const v = side.text; const at = el ? el.selectionStart : v.length;
    setSide({ text: v.slice(0, at) + t + v.slice(at) });
  };

  const translate = async () => {
    const from = lang === 'ru' ? en : ru;
    setBusy('tr');
    const r = await khabarOp<{ title?: string; text?: string; mean?: string }>({ act: 'translate', to: lang, ...from });
    setBusy('');
    if (r.title) setSide({ title: r.title, text: r.text ?? '', mean: r.mean ?? '' });
    else alert('Не получилось перевести. Попробуй ещё раз.');
  };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    const p = await shrinkPhoto(f, true);
    if (!p) { alert('Фото не подошло. Попробуй другое (JPEG или PNG).'); return; }
    setPhoto(p); setPhotoChanged(true); L({ cover: 'photo' });
  };
  const save = async () => {
    if (ru.title.trim().length < 2) { setTab('head'); alert('Нужен заголовок.'); return; }
    setBusy('save');
    const patch: Parameters<typeof khabarEdit>[1] = {
      body: `${ru.title.trim()}\n${ru.text.trim()}`.trim(), en: `${en.title.trim()}\n${en.text.trim()}`.trim(),
      mean: ru.mean.trim(), mean_en: en.mean.trim(), dua, tag, look, u, link, srcs,
    };
    if (photoChanged) patch.photo = photo?.b64 ? { mime: photo.mime!, b64: photo.b64 } : null;
    try { await khabarEdit(x.id, patch); onSaved(); onClose(); } catch { alert('Не сохранилось. Обнови страницу.'); }
    setBusy('');
  };

  const nsrc = srcs.length;
  const official = x.official;
  const cities = useMemo(() => (u?.country ? CITIES.filter((c) => (c as { cc?: string }).cc === u.country) : CITIES), [u?.country]);
  const langTabs = (
    <div className="ke-lang">
      <button type="button" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>RU</button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
      <button type="button" className="link-btn" disabled={!!busy} onClick={translate}>{busy === 'tr' ? 'Перевожу…' : `↻ перевести с ${lang === 'ru' ? 'EN' : 'RU'}`}</button>
    </div>
  );

  if (prev) {
    const lg: Lang = prev === 'en' ? 'en' : 'ru';
    const sd = lg === 'en' ? en : ru;
    const todo = u ? (lg === 'en' && u.todo_en?.length ? u.todo_en : u.todo) : [];
    const body = (
      <>
        {head(lg)}
        <RichText text={sd.text} space={look.space} cls="ps-body" />
        {u?.fact && <div className="kh-use"><b>{(lg === 'en' && u.fact_en) || u.fact}</b>{todo.length > 0 && <><small>{lg === 'en' ? 'What to do' : 'Что делать'}</small><ol>{todo.map((t, i) => <li key={i}>{t}</li>)}</ol></>}</div>}
        {sd.mean && <p className="ps-mean"><b>{lg === 'en' ? 'What it means for you:' : 'Что это значит для тебя:'}</b> {sd.mean}</p>}
        {dua?.ar && <div className="ps-dua"><span lang="ar" dir="rtl">{dua.ar}</span><small>{(lg === 'en' ? dua.en : dua.ru) || ''}</small></div>}
        {link && <span className="ps-link kt"><span>{(lg === 'en' && link.l_en) || link.l}</span><span>›</span></span>}
        {nsrc > 0 && <div className="ps-srcs"><span>{lg === 'en' ? 'Sources:' : 'Источники:'}</span>{srcs.map((s, i) => <a key={i} href={s.u} target="_blank" rel="noopener noreferrer">{s.n} ↗</a>)}</div>}
      </>
    );
    return (
      <div className="ke">
        <div className="ke-tabs">
          {([['circle', 'В круге'], ['site', 'На сайте'], ['en', 'EN']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={prev === k} onClick={() => setPrev(k)}>{t}</button>)}
        </div>
        {prev === 'site'
          ? <div className="ke-site"><div className="ke-url">living-muslim.app/news/…</div><div className="ke-sitein">{body}</div></div>
          : <article className="ps-card ke-post"><div className="ps-by"><b>Хабар ✓</b><small> · новости уммы · сейчас</small></div>{body}</article>}
        <div className="ke-foot"><button type="button" className="ghost-btn" onClick={() => setPrev('')}>Назад</button><button type="button" className="pri-btn" disabled={!!busy} onClick={save}>Сохранить</button></div>
      </div>
    );
  }

  return (
    <div className="ke">
      {head(lang)}
      <div className="ke-tabs">
        {([['head', 'Заголовок'], ['text', 'Текст'], ['look', 'Вид'], ['use', 'Польза'], ['src', 'Источники']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>

      {tab === 'head' && <>
        {langTabs}
        <label className="ke-l">Заголовок {lang.toUpperCase()} <i>{side.title.length} / 90</i></label>
        <textarea className="ke-f big" rows={2} maxLength={90} value={side.title} onChange={(e) => setSide({ title: e.target.value.replace(/\n/g, ' ') })} />
        <label className="ke-l">Размер заголовка</label>
        <div className="hq-tri">{(['s', 'm', 'l'] as const).map((z) => <button key={z} type="button" aria-pressed={(look.size ?? 'm') === z} onClick={() => L({ size: z })}>{z.toUpperCase()}</button>)}</div>
        <label className="ke-l">Подпись над заголовком</label>
        <div className="kh-chips">{(Object.keys(LOOK_LABEL) as LookLabel[]).map((k) => <button key={k} type="button" aria-pressed={(look.label ?? 'tag') === k} onClick={() => L({ label: k })}>{LOOK_LABEL[k][0]}</button>)}</div>
      </>}

      {tab === 'text' && <>
        {langTabs}
        <label className="ke-l">Текст {lang.toUpperCase()} <i>{side.text.length} / 1500</i></label>
        <div className="ke-tb">
          <button type="button" title="Жирный" onClick={() => wrap('**')}><b>Ж</b></button>
          <button type="button" title="Курсив" onClick={() => wrap('*')}><i>К</i></button>
          <button type="button" title="Список" onClick={() => prefix(() => '- ')}>•</button>
          <button type="button" title="Нумерованный список" onClick={() => prefix((i) => `${i + 1}. `)}>1.</button>
          <button type="button" title="Ссылка" onClick={() => wrap('[', '](https://)')}>🔗</button>
          {EMO.map((e) => <button key={e} type="button" onClick={() => insert(e)}>{e}</button>)}
        </div>
        <textarea ref={ta} className="ke-f" rows={7} maxLength={1500} value={side.text} onChange={(e) => setSide({ text: e.target.value })} />
        <p className="tiny">Каждая строка — свой абзац. «- » в начале строки — список, **так** — жирный.</p>
        <label className="ke-l">Расстояние между абзацами</label>
        <div className="hq-tri">{([['tight', 'Плотно'], ['normal', 'Обычно'], ['loose', 'Свободно']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={(look.space ?? 'normal') === k} onClick={() => L({ space: k })}>{t}</button>)}</div>
        <label className="ke-l">Что это значит для тебя</label>
        <textarea className="ke-f" rows={2} maxLength={300} value={side.mean} onChange={(e) => setSide({ mean: e.target.value })} placeholder="Пусто — блока не будет" />
        <div className="kh-tog"><span>Дуа под новостью<small>{dua?.ar ? dua.ar : 'нет'}</small></span><button type="button" className={`uo-sw${dua?.ar ? ' on' : ''}`} aria-pressed={!!dua?.ar} aria-label="Дуа" onClick={() => setDua(dua?.ar ? null : { ar: 'اللَّهُمَّ ارْحَمْهُمْ وَاحْفَظْهُمْ', ru: 'О Аллах, помилуй их и защити их', en: 'O Allah, have mercy on them and protect them' })}><i /></button></div>
        <p className="tiny">Без ссылок на сборы денег: пока нет проверенных фондов.</p>
      </>}

      {tab === 'look' && <>
        <label className="ke-l">Цвет</label>
        <div className="ke-sw">{LOOK_COLORS.map(([k, t]) => <button key={k} type="button" className={`ps-news t-${k === 'tag' ? cls : `x${k}`}`} aria-pressed={(look.color ?? 'tag') === k} onClick={() => L({ color: k })}><small>{t}</small></button>)}</div>
        <label className="ke-l">Обложка</label>
        <div className="ke-cov">
          <button type="button" aria-pressed={look.cover === 'icon'} onClick={() => L({ cover: 'icon', icon: look.icon || '🌙' })}><em>{look.icon || '🌙'}</em>Знак</button>
          <button type="button" aria-pressed={look.cover === 'photo'} onClick={() => (photo ? L({ cover: 'photo' }) : file.current?.click())}><em>📷</em>Своё фото</button>
          <button type="button" aria-pressed={!look.cover || look.cover === 'none'} onClick={() => L({ cover: 'none' })}><em>▭</em>Без</button>
        </div>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        {look.cover === 'photo' && <p className="tiny">{photo ? <>Своё фото стоит. <button type="button" className="link-btn" onClick={() => file.current?.click()}>Заменить</button> · <button type="button" className="link-btn" onClick={() => { setPhoto(null); setPhotoChanged(true); L({ cover: 'none' }); }}>Убрать</button></> : 'Выбери фото.'} Только своё фото, не снимки СМИ.</p>}
        {look.cover === 'icon' && <><label className="ke-l">Знак</label><div className="kh-chips">{LOOK_ICONS.map((i) => <button key={i} type="button" aria-pressed={look.icon === i} onClick={() => L({ icon: i })}>{i}</button>)}</div></>}
        <label className="ke-l">Раздел</label>
        <div className="kh-chips">{(Object.keys(KH_TAG) as KhTag[]).map((k) => <button key={k} type="button" aria-pressed={tag === k} onClick={() => setTag(k)}>{KH_TAG[k][0]}</button>)}</div>
      </>}

      {tab === 'use' && <>
        <div className="kh-tog"><span>Новость «с пользой»<small>факт, «Что делать» и кнопка в сервис</small></span><button type="button" className={`uo-sw${u ? ' on' : ''}`} aria-pressed={!!u} aria-label="С пользой" onClick={() => setU(u ? null : { topic: 'ramadan', country: null, city: null, fact: '', fact_en: '', todo: [], todo_en: [] })}><i /></button></div>
        {u && <>
          <label className="ke-l">Тема</label>
          <div className="kh-chips">{(Object.keys(KH_UTOPIC) as KhUTopic[]).map((t) => <button key={t} type="button" aria-pressed={u.topic === t} onClick={() => setU({ ...u, topic: t })}>{KH_UTOPIC[t][0]}</button>)}</div>
          <div className="ke-row">
            <label>Страна<select value={u.country ?? ''} onChange={(e) => setU({ ...u, country: e.target.value || null, city: null })}><option value="">Весь мир</option>{Object.entries(KH_COUNTRY).map(([c, [n]]) => <option key={c} value={c}>{n}</option>)}</select></label>
            <label>Город<select value={u.city ?? ''} onChange={(e) => setU({ ...u, city: e.target.value || null })}><option value="">Нет</option>{cities.map((c) => <option key={c.slug} value={c.slug}>{c.ru}</option>)}</select></label>
          </div>
          {langTabs}
          <label className="ke-l">Главный факт</label>
          <input className="ke-f" maxLength={140} value={lang === 'ru' ? u.fact : u.fact_en} onChange={(e) => setU(lang === 'ru' ? { ...u, fact: e.target.value } : { ...u, fact_en: e.target.value })} />
          <label className="ke-l">Что делать</label>
          {(lang === 'ru' ? u.todo : u.todo_en).map((t, i, arr) => {
            const set = (next: string[]) => setU(lang === 'ru' ? { ...u, todo: next } : { ...u, todo_en: next });
            return (
              <div key={i} className="ke-step">
                <span>{t}</span>
                <button type="button" aria-label="Выше" disabled={i === 0} onClick={() => { const n = [...arr]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set(n); }}>↑</button>
                <button type="button" aria-label="Убрать" onClick={() => set(arr.filter((_, j) => j !== i))}>✕</button>
              </div>
            );
          })}
          {(lang === 'ru' ? u.todo : u.todo_en).length < 3 && (
            <form className="ke-add" onSubmit={(e) => { e.preventDefault(); const t = step.trim(); if (!t) return; setU(lang === 'ru' ? { ...u, todo: [...u.todo, t] } : { ...u, todo_en: [...u.todo_en, t] }); setStep(''); }}>
              <input maxLength={160} value={step} onChange={(e) => setStep(e.target.value)} placeholder="＋ Добавить шаг" /><button type="submit" className="ghost-btn" disabled={!step.trim()}>Добавить</button>
            </form>
          )}
        </>}
        <label className="ke-l">Кнопка под новостью</label>
        <div className="kh-chips">
          {SERVICES.map(([url, l, le]) => <button key={url} type="button" aria-pressed={link?.u === url} onClick={() => setLink({ l, l_en: le, u: url })}>{l}</button>)}
          <button type="button" aria-pressed={!link} onClick={() => setLink(null)}>Без кнопки</button>
        </div>
        {link && <div className="ke-row"><label>Надпись RU<input value={link.l} maxLength={30} onChange={(e) => setLink({ ...link, l: e.target.value })} /></label><label>EN<input value={link.l_en ?? ''} maxLength={30} onChange={(e) => setLink({ ...link, l_en: e.target.value })} /></label></div>}
      </>}

      {tab === 'src' && <>
        {srcs.map((s, i) => <div key={i} className="ke-step"><span><b>{s.n}</b><small>{host(s.u)}</small></span><button type="button" aria-label="Убрать" onClick={() => setSrcs(srcs.filter((_, j) => j !== i))}>✕</button></div>)}
        <label className="ke-l">Добавить источник</label>
        <form className="ke-src" onSubmit={(e) => { e.preventDefault(); const url = nu.u.trim(); if (!/^https?:\/\/\S+\.\S+/.test(url)) { alert('Нужна ссылка вида https://…'); return; } setSrcs([...srcs, { n: nu.n.trim() || host(url), u: url }].slice(0, 6)); setNu({ u: '', n: '' }); }}>
          <input value={nu.u} onChange={(e) => setNu({ ...nu, u: e.target.value })} placeholder="Ссылка: https://…" inputMode="url" />
          <input value={nu.n} maxLength={40} onChange={(e) => setNu({ ...nu, n: e.target.value })} placeholder="Название (подставится само)" />
          <button type="submit" className="ghost-btn" disabled={!nu.u.trim()}>Добавить</button>
        </form>
        {nsrc >= 2 || official ? <p className="kh-srcs"><span className="ok">✓ {nsrc} {nsrc >= 2 && nsrc < 5 ? 'источника' : 'источников'}{official ? ', есть официальный' : ''}</span></p>
          : <p className="tiny hk-warn">{nsrc ? 'Один источник: на карточке будет «1 источник: проверь по ссылке».' : 'Без источников новость выходить не должна.'}</p>}
      </>}

      <div className="ke-foot">
        <button type="button" className="ghost-btn" onClick={onClose}>Отменить</button>
        <button type="button" className="ghost-btn" onClick={() => setPrev('circle')}>Как увидят</button>
        <button type="button" className="pri-btn" disabled={!!busy} onClick={save}>{busy === 'save' ? 'Сохраняю…' : 'Сохранить'}</button>
      </div>
    </div>
  );
}
