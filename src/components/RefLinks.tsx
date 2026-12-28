// Профиль → «Твои ссылки» (личная ссылка, mockup approved 05.12.2026): only my numbers, by service, no ranking and
// never who came. The note when someone came and the dot on the avatar come from refNews (src/refLink.ts).
import { useEffect, useState } from 'react';
import { _t, _tj } from '../i18n';
import { plural } from '../dates';
import { myRefCode, refDotOff, refSeenNow, refStats, type RefStats } from '../refLink';
import { track } from '../usage';
import { ShareBtn } from './SvcShare';
import { inviteSpec } from './SvcSpecs';
import { myPosters, type MyPoster } from '../poster';

const NAME: Record<string, () => string> = {
  prayer: () => _t("Время намаза"), qibla: () => _t("Кибла"), mosques: () => _t("Мечети рядом"), sadaqa: () => _t("Закят"), zakat: () => _t("Закят"),
  halal: () => _t("Халяль-сканер"), quran: () => _t("Коран"), azkar: () => _t("Азкары"), khutba: () => _t("Перевод хутбы"),
  videos: () => _t("Курсы"), newpath: () => _t("Новый путь"), food: () => _t("Калории по фото"), umrah: () => _t("Умра"),
  basket: () => _t("Покупки"), books: () => _t("Книги"), ramadan: () => _t("Рамадан"), arabic: () => _t("Арабский"),
  english: () => _t("Английский"), health: () => _t("Тренировка"), assistant: () => _t("Спроси помощника"),
  'test-umrah': () => _t("Тест: умра"), 'test-salah': () => _t("Тест: намаз и Коран"), tests: () => _t("Тест: что труднее"),
};
export const refSecName = (s: string) => NAME[s]?.() ?? s;
/** «1 человек пришёл», «21 человек пришёл», but «2 человека пришли». */
export const one = (n: number) => n % 10 === 1 && n % 100 !== 11;
const people = (n: number) => plural(n, _t("человек"), _t("человека"), _t("человек"));

export function RefLinks({ onShare }: { onShare?: () => void }) {
  const [d, setD] = useState<RefStats | null | 'none'>(null);
  const [days, setDays] = useState(30);
  useEffect(() => {
    refDotOff();
    track('reflinks', 'open');
    if (!myRefCode()) { setD('none'); return; }
    void refStats(days).then((s) => { setD(s ?? 'none'); refSeenNow(); });
  }, [days]);
  if (d === null) return <p className="tiny">{_t("Загружаю…")}</p>;
  const s: RefStats = d === 'none' ? { open: 0, start: 0, circle: 0, by: [], new: 0, newsec: null } : d;
  return (
    <div className="rf-card">
      <div className="seg rf-seg" role="group">
        {[7, 30].map((x) => <button key={x} type="button" aria-pressed={days === x} onClick={() => setDays(x)}>{_tj("{0} дней", x)}</button>)}
      </div>
      <div className="rf-big"><b>{s.open}</b><span>{one(s.open) ? _tj("{0} пришёл по твоим ссылкам", people(s.open)) : _tj("{0} пришли по твоим ссылкам", people(s.open))}</span></div>
      <div className="rf-kp">
        <div><b>{s.open}</b><small>{_t("открыли")}</small></div>
        <div><b>{s.start}</b><small>{_t("начали сами")}</small></div>
        <div><b>{s.circle}</b><small>{_t("в твоих кругах")}</small></div>
      </div>
      <ShareBtn spec={inviteSpec()} label={_t("Пригласить друга")} />
      {s.by.length > 0 ? s.by.map((x) => <div key={x.sec} className="rf-sv"><span>{refSecName(x.sec)}</span><b>{x.n}</b></div>)
        : <p className="tiny">{_t("Пока никто. Поделись любым сервисом: в шторке «Поделиться» стоит галочка «Подписать моим именем».")}</p>}
      <div className="rf-q"><b>{_t("«Кто указал на благо, получит награду, как совершивший его»")}</b><small>{_t("Муслим, 1893")}</small></div>
      <p className="tiny">{_t("Ты видишь только числа. Кто именно открыл, не видит никто. Имя друга появится, только если он возьмёт ник и разрешает находить себя. По 3 часа платного сервиса получите оба, когда друг сохранит аккаунт и начнёт пользоваться.")}</p>
      {onShare && <button type="button" className="ghost-btn" onClick={onShare}>{_t("Поделиться ещё сервисом")}</button>}
      <Posters days={days} />
    </div>
  );
}

/** «Твои плакаты» (QR-плакаты для мечетей): how often the QR of the mosques I made posters for was opened. */
function Posters({ days }: { days: number }) {
  const [list, setList] = useState<MyPoster[]>([]);
  useEffect(() => { void myPosters(days).then(setList); }, [days]);
  if (!list.length) return null;
  return (
    <>
      <b className="rf-ph">{_t("Твои плакаты")}</b>
      {list.map((x) => (
        <div key={x.code} className="h-card rf-post">
          <b>{_tj("Мечеть «{0}»", x.name)}</b>
          <div className="rf-sv"><span>{_t("Открыли QR")}</span><b>{x.open}</b></div>
          <div className="rf-sv"><span>{_t("Добавили в календарь")}</span><b>{x.cal}</b></div>
          <div className="rf-sv"><span>{_t("Сделали своей мечетью")}</span><b>{x.mine}</b></div>
          {x.khutba > 0 && <div className="rf-sv"><span>{_t("Открыли перевод хутбы")}</span><b>{x.khutba}</b></div>}
        </div>
      ))}
    </>
  );
}
