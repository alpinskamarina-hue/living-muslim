// AdminKhabar: the room itself, downloaded only when it is opened (14.12.2026, faster «Штаб»).
// The cards for «Решить» and the shared parts stay in ./AdminKhabar.tsx.
import { hqLoad, hqPeek } from '../hqCache';
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { RashidInbox } from './RashidInbox';
import { KH_COUNTRIES_ON, KH_COUNTRY, KH_GROUP, KH_OFF, KH_SOURCES, KH_UTOPIC, khHeld, khSrcOn, khWaiting, khabarCfgSet, khabarLoad, khabarOp, khabarRemember, type KhCfg, type KhFeed, type KhRule, type KhUTopic, type KhUseCfg, type KhabarState } from '../khabar';
import { TZ, ago, nf, NewsCard } from './AdminKhabar';

// ===== the room =====

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire kh-hire">
        <TeamFace id="khabar" size={86} status="sleep" />
        <h3>Хабар</h3>
        <p>«Весть». Каждые 4 часа читает новостные ленты, отбирает то, что важно умме, и пишет коротко на RU и EN со ссылкой на источник. В главный круг новость уходит <b>только после твоего «Опубликовать»</b>.</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Что он делает</b>читает 12 лент (Al Jazeera, Anadolu, Arab News, 5Pillars, Islamnews, Ансар…) · объединяет одну новость из разных источников · пишет своими словами на двух языках · «что это значит для тебя» · дуа за людей в беде · вечером сводка «Умма за день»</div>
      <div className="amn-can"><b className="no">✕ Чего не делает</b>не публикует сам · не пишет мнений и политики · не берёт споры между течениями и фетвы · не копирует чужой текст и фото</div>
      <button type="button" className="pri-btn big-btn kh-btn" disabled={busy} onClick={async () => { setBusy(true); try { await khabarCfgSet({ hired: true }); await khabarOp({ act: 'run' }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить khabar.sql в Supabase.' : 'Не получилось. Проверь интернет.'); } setBusy(false); }}>{busy ? 'Хабар читает ленты…' : 'Нанять Хабара'}</button>
      <p className="tiny">После найма он сразу прочитает ленты, первые новости появятся здесь и в «Решить» через минуту.</p>
    </div>
  );
}

function Sources({ s, reload }: { s: KhabarState; reload: () => void }) {
  const [feeds, setFeeds] = useState<KhFeed[] | null>(null);
  const [busy, setBusy] = useState(false);
  const cfg = s.cfg || {};
  const toggle = async (k: string, on: boolean) => { try { await khabarCfgSet({ src: { ...(cfg.src || {}), [k]: on } }); reload(); } catch { alert('Не сохранилось.'); } };
  const check = async () => { setBusy(true); const r = await khabarOp<{ feeds?: KhFeed[] }>({ act: 'check' }); setBusy(false); if (r.feeds) setFeeds(r.feeds); else alert('Не получилось проверить. Попробуй ещё раз.'); };
  const groups = ['en', 'ru', 'off', 'more'];
  return (
    <div className="kh-src">
      {groups.map((g) => (
        <div key={g}>
          <div className="hq-sec"><span>{KH_GROUP[g]}</span></div>
          {KH_SOURCES.filter((x) => x.g === g).map((x) => {
            const on = khSrcOn(cfg, x.k, x.g);
            const f = feeds?.find((y) => y.k === x.k);
            const err = s.st?.errors?.[x.k];
            return (
              <div key={x.k} className="kh-tog">
                <span>{x.n}<small>{f ? (f.items ? `✓ отвечает, новостей: ${f.items}` : `✕ ${f.error || 'не отвечает'}`) : on && err ? `в прошлый раз: ${err}` : ''}</small></span>
                <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={x.n} onClick={() => toggle(x.k, !on)}><i /></button>
              </div>
            );
          })}
        </div>
      ))}
      <button type="button" className="ghost-btn" disabled={busy} onClick={check}>{busy ? 'Проверяю ленты…' : 'Проверить источники'}</button>
    </div>
  );
}

function Useful({ cfg, reload }: { cfg: KhCfg; reload: () => void }) {
  const u = cfg.useful || {};
  const set = async (p: KhUseCfg) => { try { await khabarCfgSet({ useful: { ...u, ...p } }); reload(); } catch { alert('Не сохранилось.'); } };
  const per = u.per ?? 2;
  const tOn = (t: KhUTopic) => (u.on && t in u.on ? u.on[t] !== false : !KH_UTOPIC[t][3]);
  const cs = u.countries?.length ? u.countries : KH_COUNTRIES_ON;
  const flip = (c: string) => { const next = cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]; if (next.length) set({ countries: next }); };
  return (
    <div className="kh-src">
      <p className="tiny">Кроме новостей уммы Хабар ищет практичные: то, с чем читатель может что-то сделать. У таких новостей есть блок «Что делать» и кнопка в нужный сервис. Даты только от официального источника или из двух СМИ.</p>
      <div className="hq-sec"><span>Темы</span></div>
      {(Object.keys(KH_UTOPIC) as KhUTopic[]).map((t) => {
        const on = tOn(t);
        return (
          <div key={t} className="kh-tog">
            <span>{KH_UTOPIC[t][0]}<small>{KH_UTOPIC[t][2]}</small></span>
            <button type="button" className={`uo-sw${on ? ' on' : ''}`} aria-pressed={on} aria-label={KH_UTOPIC[t][0]} onClick={() => set({ on: { ...(u.on || {}), [t]: !on } })}><i /></button>
          </div>
        );
      })}
      <div className="hq-sec"><span>Страны читателей</span><i>в первую очередь</i></div>
      <div className="kh-chips">
        {Object.entries(KH_COUNTRY).map(([c, [ru]]) => <button key={c} type="button" aria-pressed={cs.includes(c)} onClick={() => flip(c)}>{ru}</button>)}
      </div>
      <div className="hq-rule"><b>Сколько полезных в день, не больше</b><div className="hq-tri">{[0, 1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={per === n} onClick={() => set({ per: n })}>{n ? n : 'Не надо'}</button>)}</div><small>Сверх обычных новостей. Каждая тоже ждёт твоего «Опубликовать».</small></div>
    </div>
  );
}

function Skills({ s, reload }: { s: KhabarState; reload: () => void }) {
  const rules = s.cfg.rules ?? [];
  const [nu, setNu] = useState('');
  const [edit, setEdit] = useState<{ id: string; t: string } | null>(null);
  const save = async (next: KhRule[]) => { try { await khabarCfgSet({ rules: next }); reload(); } catch { alert('Не сохранилось.'); } };
  const add = async () => { const t = nu.trim(); if (!t) return; try { await khabarRemember(t, 'добавлено вручную'); setNu(''); reload(); } catch { alert('Не сохранилось.'); } };
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' }) : '');
  return (
    <div className="kh-skills">
      <div className="hq-sec"><span>Чему я научился от тебя · {rules.length}</span></div>
      {!rules.length && <p className="hq-empty">Пока ничего. Скажи Хабару в «Поправить», например: «всегда ставь флаг страны в начале заголовка», и он предложит запомнить.</p>}
      {rules.map((r) => (
        <div key={r.id} className={`kh-rule${r.on === false ? ' off' : ''}`}>
          {edit?.id === r.id ? (
            <form className="kh-rulef" onSubmit={(e) => { e.preventDefault(); const t = edit.t.trim(); if (t) void save(rules.map((x) => (x.id === r.id ? { ...x, t: t.slice(0, 240) } : x))); setEdit(null); }}>
              <textarea value={edit.t} rows={2} maxLength={240} onChange={(e) => setEdit({ id: r.id, t: e.target.value })} />
              <div><button type="submit" className="pri-btn">Сохранить</button><button type="button" className="link-btn" onClick={() => { if (confirm('Удалить это правило? Хабар перестанет так делать.')) void save(rules.filter((x) => x.id !== r.id)); setEdit(null); }}>Удалить</button></div>
            </form>
          ) : (
            <button type="button" className="kh-rulet" onClick={() => setEdit({ id: r.id, t: r.t })}>
              <b>{r.t}</b>
              <small>{[r.at ? `с ${day(r.at)}` : '', r.from ? (r.from === 'добавлено вручную' || r.from === 'от Рашида' ? r.from : `из правки «${r.from.slice(0, 30)}${r.from.length > 30 ? '…' : ''}»`) : '', `сработало ${s.st?.rule_n?.[r.id] ?? 0}`].filter(Boolean).join(' · ')}</small>
            </button>
          )}
          <button type="button" className={`uo-sw${r.on !== false ? ' on' : ''}`} aria-pressed={r.on !== false} aria-label="Включено" onClick={() => save(rules.map((x) => (x.id === r.id ? { ...x, on: x.on === false } : x)))}><i /></button>
        </div>
      ))}
      <form className="kh-ruleadd" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <input value={nu} maxLength={240} onChange={(e) => setNu(e.target.value)} placeholder="Новое правило: «пиши…», «не бери…»" />
        <button type="submit" className="pri-btn" disabled={!nu.trim() || rules.length >= 30}>Добавить</button>
      </form>
      <p className="tiny">Правила идут во все новые новости и в правки. Нажми на правило, чтобы изменить слова или удалить. До 30 правил.</p>
    </div>
  );
}

function Settings({ cfg, reload }: { cfg: KhCfg; reload: () => void }) {
  const set = async (p: KhCfg) => { try { await khabarCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const every = cfg.every ?? 4;
  const perDay = [2, 3, 4].includes(Number(cfg.per_day)) ? Number(cfg.per_day) : 3;
  return (
    <div className="hq-rules">
      <div className="hq-rule"><b>Длина пересказа</b><div className="hq-tri">{([['s', 'Коротко'], ['m', 'Обычно'], ['l', 'Подробно']] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={(cfg.len ?? 'm') === k} onClick={() => set({ len: k })}>{t}</button>)}</div><small>Коротко: 1 абзац. Обычно: 2–3 абзаца. Подробно: до 4 абзацев и цифры списком.</small></div>
      <div className="hq-rule"><b>Открывать статью целиком</b><div className="hq-tri"><button type="button" aria-pressed={cfg.full !== false} onClick={() => set({ full: true })}>Да</button><button type="button" aria-pressed={cfg.full === false} onClick={() => set({ full: false })}>Только анонс</button></div><small>Для новостей, которые он берёт к тебе: пересказ из самой статьи, а не из анонса ленты.</small></div>
      <div className="hq-rule"><b>Официальные источники — всегда целиком</b><div className="hq-tri"><button type="button" aria-pressed={cfg.full_off !== false} onClick={() => set({ full_off: true })}>Да</button><button type="button" aria-pressed={cfg.full_off === false} onClick={() => set({ full_off: false })}>Нет</button></div><small>SPA, Минхадж, муфтияты. Чтение статей добавляет примерно $3–5 в месяц к ИИ Хабара.</small></div>
      <div className="hq-rule"><b>Как часто читать ленты</b><div className="hq-tri">{[2, 4, 6, 12].map((h) => <button key={h} type="button" aria-pressed={every === h} onClick={() => set({ every: h })}>{h} ч</button>)}</div><small>Ночью (23:00–06:00 по Амстердаму) не читает.</small></div>
      <div className="hq-rule"><b>Новостей в день</b><div className="hq-tri">{[2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={perDay === n} onClick={() => set({ per_day: n })}>{n}</button>)}</div><small>Одна новость = русская и английская версии. Берёт только то, что касается мусульман напрямую, и к каждой пишет свой взгляд: что это значит для тебя. Сами выходят по одной, с 08:00 до 21:00, примерно через {perDay === 2 ? '5' : perDay === 4 ? '2,5' : '3,5'} ч: утром, днём и вечером.</small></div>
      <div className="hq-rule"><b>«Главное за неделю» в пятницу 19:30</b><div className="hq-tri"><button type="button" aria-pressed={cfg.digest !== false && cfg.week !== false} onClick={() => set({ digest: true, week: true })}>Собирать</button><button type="button" aria-pressed={cfg.digest === false || cfg.week === false} onClick={() => set({ week: false })}>Не надо</button></div><small>В пятницу в 18:30 собирает до 7 главных новостей недели и «Джума мубарак». Без твоего «Утвердить» не уходит.</small></div>
      <div className="hq-rule"><b>«Умма за день» каждый вечер</b><div className="hq-tri"><button type="button" aria-pressed={cfg.digest_daily === true} onClick={() => set({ digest: true, digest_daily: true })}>Собирать</button><button type="button" aria-pressed={cfg.digest_daily !== true} onClick={() => set({ digest_daily: false })}>Только неделя</button></div><small>При 2–3 новостях в день ежедневная сводка почти повторяет ленту, поэтому по умолчанию её нет.</small></div>
      <div className="hq-rule"><b>Пуши тебе о новых новостях</b><div className="hq-tri"><button type="button" aria-pressed={cfg.push !== false} onClick={() => set({ push: true })}>Да (08:00–22:00)</button><button type="button" aria-pressed={cfg.push === false} onClick={() => set({ push: false })}>Только в «Решить»</button></div><small>Людям пуш приходит только на сводку («Главное за неделю»), не чаще раза в день.</small></div>
      <div className="hq-rule"><b>Хабар работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div></div>
    </div>
  );
}

export function AdminKhabar({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<KhabarState | null>(() => hqPeek<KhabarState>('khabar'));
  const [err, setErr] = useState('');
  const [view, setView] = useState<'news' | 'ask' | 'skill' | 'src' | 'use' | 'cfg'>('news');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [all, setAll] = useState(false);
  const reload = (force = true) => { hqLoad('khabar', () => khabarLoad(7), force).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Хабару нужна своя таблица: запусти supabase/khabar.sql в Supabase.</p>;
  if (err && !s) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={() => reload()}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const run = async (act: 'run' | 'digest') => {
    setBusy(act); setMsg('');
    const r = await khabarOp<{ r?: string }>({ act });
    setBusy('');
    const t = String(r.r || '');
    setMsg(r.error ? 'Не получилось. Попробуй через минуту.'
      : act === 'digest' ? (t === 'few' ? 'Пока мало вышедших новостей для сводки.' : t === 'have' ? 'Сводка на сегодня уже есть, она выше.' : 'Сводка готова, она выше.')
        : /saved 0|nothing/.test(t) ? 'Прочитал ленты: нового для уммы пока нет.' : `Готово: ${t.replace('read', 'прочитал').replace('saved', 'принёс')}.`);
    reload();
  };
  const wait = khWaiting(s);
  const held = khHeld(s);
  const done = s.items.filter((x) => x.status === 'published' || x.status === 'skipped').slice(0, all ? 60 : 6);
  const off = Object.entries(s.day?.off || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="kh-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'news'} onClick={() => setView('news')}>Новости</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
        <button type="button" aria-pressed={view === 'skill'} onClick={() => setView('skill')}>Навыки · {(s.cfg.rules ?? []).length}</button>
        <button type="button" aria-pressed={view === 'src'} onClick={() => setView('src')}>Источники</button>
        <button type="button" aria-pressed={view === 'use'} onClick={() => setView('use')}>Полезные темы</button>
        <button type="button" aria-pressed={view === 'cfg'} onClick={() => setView('cfg')}>Настройки</button>
      </div>
      {view === 'skill' && <><RashidInbox to="khabar" accept onAccept={reload} note="«Принять» добавит задачу в правила ниже, Хабар будет так делать в каждой новости." /><Skills s={s} reload={reload} /></>}
      {view === 'ask' && <AgentAsk agent="khabar" onRule={reload} />}
      {view === 'src' && <Sources s={s} reload={reload} />}
      {view === 'use' && <Useful cfg={s.cfg} reload={reload} />}
      {view === 'cfg' && <Settings cfg={s.cfg} reload={reload} />}
      {view === 'news' && <>
        <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{s.st?.last ? `Читал ленты ${ago(s.st.last)}.` : 'Ещё не читал ленты.'}{s.st?.error ? ` Ошибка: ${s.st.error}` : ''}</p>
        <div className="kh-kv">
          <div><b>{nf(s.day?.read ?? 0)}</b>прочитал за сутки</div><div><b>{nf(s.day?.brought ?? 0)}</b>принёс тебе</div><div><b>{nf(s.day?.published ?? 0)}</b>в круге</div>
        </div>
        <div className="kh-kv">
          <div><b>{nf(s.week?.views ?? 0)}</b>прочитали за неделю</div><div><b>{nf(s.week?.dua ?? 0)}</b>сделали дуа</div><div><b>{nf(s.week?.opens ?? 0)}</b>нажали кнопку</div>
        </div>
        <div className="kh-run">
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('run')}>{busy === 'run' ? 'Читаю ленты…' : '↻ Искать сейчас'}</button>
          <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('digest')}>{busy === 'digest' ? 'Собираю…' : 'Собрать сводку'}</button>
        </div>
        {msg && <p className="tiny" role="status">{msg}</p>}
        <div className="hq-sec"><span>Ждут тебя · {wait.length}</span></div>
        {!wait.length && <p className="hq-empty">Новых новостей на проверку нет.</p>}
        {wait.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
        {held.length > 0 && <>
          <div className="hq-sec"><span>Отложил сам · {held.length}</span><i>спорные темы</i></div>
          {held.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
        </>}
        {off.length > 0 && <>
          <div className="hq-sec"><span>Отсеял сам за сутки · {off.reduce((a, [, n]) => a + n, 0)}</span></div>
          {off.map(([k, n]) => <div key={k} className="kh-off"><span>{KH_OFF[k] ?? k}</span><b>{n}</b></div>)}
        </>}
        {done.length > 0 && <>
          <div className="hq-sec"><span>Вышли и убранные</span></div>
          {done.map((x) => <NewsCard key={x.id} x={x} reload={reload} />)}
          {!all && <button type="button" className="link-btn" onClick={() => setAll(true)}>Показать за неделю</button>}
        </>}
      </>}
    </div>
  );
}
