// Сафир · a reel in scenes (14.12.2026, the mockup /mnt/project-files/safir-scenes): each scene of the storyboard is
// shot alone, so a bad one is shot again alone (≈ $0.9), and cut, hidden, moved or given back for free. The names of
// things («Коран · Сура Аль-Мульк») and the real screens of the app are ours, laid on top after the shooting.
import { useState } from 'react';
import { SF_VIDEO, SF_DEF_VIDEO, safirOp, type SafirState, type SfItem } from '../safir';
import { SCREENS, brandOf, checkOf, keptOf, labelOf, sceneOn, sceneSecs, scenesOf, type SfScene } from '../safirScenes';
import { errText } from './SafirPost';

const usd = (n: number) => `$${n < 1 ? n.toFixed(2) : n.toFixed(1)}`;
const CHIPS = ['ближе', 'медленнее', 'другой угол', 'без людей', 'без надписей на предметах', 'теплее свет'];
const scrUrl = (id: string) => `/safir-screens/${id}.png`;

/** What a reel in scenes costs to shoot (the screens of the app are free). */
export function sceneEst(x: SfItem, model: string) {
  const m = SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO];
  return +(m.s * sceneSecs(x, m)).toFixed(2);
}

/** «Проверка перед „Снимать“»: the logo, the end card, the names of things, the real screens. */
export function SceneCheck({ x, s, model }: { x: SfItem; s: SafirState; model: string }) {
  const list = checkOf(x, s.cfg, SF_VIDEO[model]);
  const miss = list.filter((c) => !c.ok);
  return (
    <div className={`sf-chk${miss.length ? ' warn' : ''}`}>
      <b>{miss.length ? `Проверка перед «Снимать»: стоит добавить ${miss.length}` : '✓ Проверка перед «Снимать»: всё на месте'}</b>
      <ul>{list.map((c, i) => <li key={i} className={c.ok ? 'ok' : 'no'}>{c.ok ? '✓' : '⚠'} {c.t}</li>)}</ul>
      {miss.length > 0 && <p className="tiny">Это не мешает снимать. Подписи и экраны ставятся у сцены ниже, бесплатно.</p>}
    </div>
  );
}

function Row({ x, sc, i, n, shot, model, busy, run }: { x: SfItem; sc: SfScene; i: number; n: number; shot: boolean; model: string; busy: boolean; run: (b: Record<string, unknown>, ok?: string) => Promise<boolean> }) {
  const [open, setOpen] = useState<'' | 'cut' | 'redo' | 'label'>('');
  const [ask, setAsk] = useState('');
  const [prev, setPrev] = useState(false);
  const k = keptOf(sc);
  const [cut, setCut] = useState<[number, number]>([k.a, k.b]);
  const lb = labelOf(sc.label);
  const [lab, setLab] = useState(lb ? `${lb.k ? `${lb.k} · ` : ''}${lb.t}` : '');
  const m = SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO];
  const est = +(m.s * sc.dur).toFixed(2);
  const work = sc.st === 'todo' || sc.st === 'job';
  const thumb = sc.screen ? scrUrl(sc.screen) : sc.img;
  const len = Number(sc.len) || sc.dur;
  return (
    <div className={`sf-sc${sc.off ? ' off' : ''}${work ? ' work' : ''}${sc.st === 'err' ? ' bad' : ''}`}>
      <div className="sf-sc-top">
        <div className="sf-sc-pic">
          {sc.video && !sc.screen ? <video src={sc.video} muted playsInline preload="metadata" poster={sc.img} onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} onClick={(e) => { const v = e.currentTarget; if (v.paused) void v.play().catch(() => {}); else v.pause(); }} />
            : thumb ? <img src={thumb} alt="" loading="lazy" /> : <span>кадр рисуется</span>}
          {sc.screen && <em>экран</em>}
        </div>
        <div className="sf-sc-txt">
          <b>Сцена {i + 1}{sc.t ? ` · ${sc.t}` : ''}</b> <small>{k.len < len ? `${k.len} из ${len} с` : `${len} с`}{sc.off ? ' · скрыта' : ''}{sc.ver && sc.ver > 1 ? ` · версия ${sc.ver}` : ''}</small>
          <p>{sc.d}</p>
          <p className="sf-sc-lab">{lb ? <span className="sf-plash"><i>{lb.k}</i>{lb.t}</span> : <span className="tiny">без подписи</span>}
            <button type="button" className="link-btn" onClick={() => setOpen(open === 'label' ? '' : 'label')}>{lb ? 'изменить' : '+ подпись'}</button></p>
          <label className="sf-sc-scr">📱 Экран приложения
            <select value={sc.screen || ''} disabled={busy || work} onChange={(e) => void run({ do: 'screen', n: i, screen: e.target.value }, e.target.value ? 'Сцена = настоящий экран приложения (бесплатно).' : 'Экран убран.')}>
              <option value="">нет, снимает ИИ</option>
              {SCREENS.map((z) => <option key={z.id} value={z.id}>{z.n}</option>)}
            </select>
          </label>
          {work && <p className="tiny">⏳ {sc.st === 'todo' ? 'в очереди на съёмку' : 'снимается, 2–10 минут'}{sc.prev ? ' · пока играет прежняя' : ''}</p>}
          {sc.st === 'err' && sc.err && <p className="bs-warn">{sc.err}</p>}
        </div>
      </div>
      {shot && !work && (
        <div className="sf-sc-acts">
          {!sc.screen && <button type="button" disabled={busy} aria-expanded={open === 'redo'} onClick={() => setOpen(open === 'redo' ? '' : 'redo')}>↻ Переснять</button>}
          {(sc.video || sc.screen) && <button type="button" disabled={busy} aria-expanded={open === 'cut'} onClick={() => setOpen(open === 'cut' ? '' : 'cut')}>✂ Обрезать</button>}
          {sc.prev && <button type="button" disabled={busy} onClick={() => void run({ do: 'back', n: i }, 'Вернул прежнюю версию сцены. Склею за минуту.')}>⟲ Вернуть старую</button>}
          <button type="button" disabled={busy} onClick={() => void run({ do: sc.off ? 'on' : 'off', n: i }, sc.off ? 'Сцена снова в ролике.' : 'Сцена скрыта, склею без неё.')}>{sc.off ? '👁 Показать' : '🙈 Скрыть'}</button>
          {i > 0 && <button type="button" disabled={busy} aria-label="Выше" onClick={() => void run({ do: 'up', n: i })}>↑</button>}
          {i < n - 1 && <button type="button" disabled={busy} aria-label="Ниже" onClick={() => void run({ do: 'down', n: i })}>↓</button>}
        </div>
      )}
      {open === 'label' && (
        <div className="sf-sc-box">
          <input value={lab} maxLength={70} placeholder="КОРАН · Сура Аль-Мульк" onChange={(e) => setLab(e.target.value)} />
          <p className="tiny">Слово до «·» будет маленьким сверху. Пусто = без подписи. Бесплатно, ролик пересоберётся за минуту.</p>
          <div className="sf-sc-acts"><button type="button" className="p" disabled={busy} onClick={async () => { if (await run({ do: 'label', n: i, label: lab }, 'Подпись сохранена.')) setOpen(''); }}>Сохранить</button></div>
        </div>
      )}
      {open === 'cut' && (
        <div className="sf-sc-box">
          <div className="sf-sc-cut">
            <label>Убрать с начала <input type="number" min={0} max={len - 1} step={0.5} value={cut[0]} onChange={(e) => setCut([Number(e.target.value) || 0, cut[1]])} /> с</label>
            <label>с конца <input type="number" min={0} max={len - 1} step={0.5} value={cut[1]} onChange={(e) => setCut([cut[0], Number(e.target.value) || 0])} /> с</label>
          </div>
          <p className="tiny">Останется {Math.max(0.5, len - cut[0] - cut[1]).toFixed(1)} с. Бесплатно.</p>
          <div className="sf-sc-acts"><button type="button" className="p" disabled={busy} onClick={async () => { if (await run({ do: 'cut', n: i, cut }, 'Обрезал. Склею за минуту.')) setOpen(''); }}>Обрезать</button></div>
        </div>
      )}
      {open === 'redo' && (
        <div className="sf-sc-box">
          <textarea rows={2} value={ask} maxLength={500} placeholder="Что поправить: «рука держит упаковку ближе, без надписей на ней»" onChange={(e) => setAsk(e.target.value)} />
          <div className="kt-chips">{CHIPS.map((c) => <button key={c} type="button" onClick={() => setAsk(ask ? `${ask}, ${c}` : c)}>{c}</button>)}
            {i > 0 && <button type="button" aria-pressed={prev} onClick={() => setPrev(!prev)}>свет как в соседней</button>}</div>
          <p className="tiny">{prev ? 'Первый кадр = последний кадр сцены перед ней: стол и свет те же.' : ask ? 'Сафир перепишет сцену и нарисует новый первый кадр (2 цента), потом снимет.' : 'Без поправки: тот же кадр, новая съёмка.'} Старая версия хранится, её можно вернуть.</p>
          <div className="sf-sc-acts">
            <button type="button" className="p" disabled={busy} onClick={async () => { if (await run({ do: 'redo', n: i, ask, from: prev ? 'prev' : '' }, `Переснимаю сцену ${i + 1} (≈ ${usd(est)}). 2–10 минут, потом склею сам.`)) { setOpen(''); setAsk(''); } }}>↻ Переснять · ≈ {usd(est)}</button>
            {ask.trim() && !prev && <button type="button" disabled={busy} onClick={async () => { if (await run({ do: 'frame', n: i, ask }, 'Новый первый кадр нарисован. Посмотри и нажми «Переснять».')) setAsk(''); }}>Сначала кадр · $0.02</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** «🎬 Сцены» of a reel: before the shooting (on/off, names, screens) and after it (shoot again, cut, hide, move). */
export function SceneBlock({ x, s, model, reload }: { x: SfItem; s: SafirState; model: string; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const m = SF_VIDEO[model] ?? SF_VIDEO[SF_DEF_VIDEO];
  const list = scenesOf(x, m);
  if (list.length < 2) return null;
  const on = sceneOn(x);
  const shot = list.some((z) => z.video);
  const brand = brandOf(s.cfg);
  const run = async (b: Record<string, unknown>, ok = '') => {
    setBusy(true); setSay('');
    const r = await safirOp<{ est?: number }>({ act: 'scene', id: x.id, ...b });
    setBusy(false);
    if (r.error) { setSay(r.error === 'noshot' ? 'Сначала сними ролик целиком («Снимать»), потом можно переснимать по сцене.' : r.error === 'busy' ? 'Эта сцена ещё снимается.' : errText(r)); return false; }
    if (ok) setSay(ok);
    reload();
    return true;
  };
  const toggle = async () => {
    setBusy(true); setSay('');
    const r = await safirOp({ act: 'scenes', id: x.id, on: !on });
    setBusy(false);
    if (r.error) setSay(errText(r)); else reload();
  };
  const total = list.filter((z) => !z.off).reduce((a, z) => a + keptOf(z).len, 0);
  return (
    <details className="sf-scenes" open={x.status === 'script' || shot}>
      <summary><b>🎬 Сцены</b> · {list.length} · {on ? `снимается сценами, ≈ ${usd(sceneEst(x, model))}` : 'одним куском'}{brand.end ? ` · +${2} с концовка` : ''}</summary>
      {['script', 'fail'].includes(x.status) && !shot && (
        <label className="sf-sc-on"><input type="checkbox" checked={on} disabled={busy} onChange={() => void toggle()} />
          <span><b>Снимать сценами</b><small>Каждая сцена снимается от своего первого кадра. Неудачную потом можно переснять одну, а не весь ролик. Цена та же.</small></span></label>
      )}
      {on && <div className="sf-sc-tl">{list.map((z) => <i key={z.n} className={z.off ? 'off' : z.st === 'todo' || z.st === 'job' ? 'work' : z.st === 'err' ? 'bad' : z.screen ? 'scr' : ''} style={{ flex: z.off ? 0.6 : keptOf(z).len }} />)}{brand.end && <i className="end" style={{ flex: 2 }} />}</div>}
      {on && <p className="tiny">{total.toFixed(0)} с{brand.end ? ' + 2 с концовка с логотипом' : ''}. Обрезать, скрыть, поменять порядок, подписи и экраны — бесплатно, склейка за минуту. Платно только «↻ Переснять».</p>}
      {list.map((z, i) => <Row key={`${z.n}-${z.ver || 0}-${z.st || ''}`} x={x} sc={z} i={i} n={list.length} shot={shot && on} model={model} busy={busy} run={run} />)}
      {x.media?.asm === 'todo' && <p className="tiny">⏳ Склеиваю сцены заново, около минуты.</p>}
      {x.media?.asm === 'err' && <p className="bs-warn">Склейка не удалась: {String((x.media as { asm_err?: string }).asm_err || '')}. Измени любую сцену, и я попробую снова.</p>}
      {say && <p className="tiny" role="status">{say}</p>}
    </details>
  );
}
