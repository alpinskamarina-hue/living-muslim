// «Город света» in English (src/gameEn.js, 28.12.2026): phrases, phrases made of parts, the screen and the voice of the phone.
// Run: node tests/unit-game-en.mjs   Every phrase of the game's sources: games-3d/play/check-en.cjs (the sources are not in this repository).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let fails = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const src = readFileSync(new URL('../src/gameEn.js', import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(src, { window });
const tr = window.LM_TR;

for (const [ru, en] of [
  ['Начать строить', 'Start building'], [' из 7', null], ['3 из 7', '3 of 7'], ['Осталось 8', '8 left'], ['Коплю: ковёр у мечети', 'Saving for: carpet at the mosque'],
  ['Купить за 6 монеток', 'Buy for 6 coins'], ['Дать 1 монетку', 'Give 1 coin'], ['Ещё 20 монеток, это 7 заданий', '20 more coins, that is 7 tasks'], ['Ещё 1 монетка, это одно задание', '1 more coin, that is one task'],
  ['Большой · 3', 'Large · 3'], ['Ровно! 5 и 2, вместе 7.', 'Level! 5 and 2 make 7.'], ['Апельсины тяжелее. Какую гирьку добавить?', 'The oranges are heavier. Which weight shall we add?'],
  ['Гостей четверо. Как разрежем?', 'There are four guests. How shall we cut it?'], ['Выйдет три куска, а гостей четверо. Кому-то не хватит.', 'That makes three pieces, but there are four guests. Someone will get none.'], ['Каждому треть. Всем поровну!', 'Everyone gets a third. Equal shares for all!'],
  ['Теперь «алиф». Он как палочка!', 'Now “alif”. It is like a stick!'], ['Это «ба». А нам нужна «нун».', 'This is “ba”. We need “noon”.'], ['Нун: чашечка, а над ней одна точка.', 'Noon: a little bowl with one dot above it.'], ['Шамс. Это значит «солнце»!', 'Shams. It means “sun”!'],
  ['МашаАллах! В Казани кибла на юге.', 'MashaAllah! In Kazan the qibla is in the south.'], ['Слева три, справа два. Сколько теперь?', 'Left: three, right: two. How many now?'], ['Слева всё ещё тяжелее. Возьми мешок побольше.', 'The left side is still heavier. Take a bigger bag.'], ['Теперь справа тяжелее. Возьми мешок поменьше.', 'Now the right side is heavier. Take a smaller bag.'],
  ['Фонари висят по порядку: золотой, синий, зелёный. Какой следующий?', 'The lanterns hang in order: gold, blue, green. Which one is next?'], ['Людей здесь трое, а лепёшек две. Кому-то не хватит.', 'There are three people here, but two flatbreads. Someone will get none.'], ['МашаАллах! Каждому по три финика, всем поровну.', 'MashaAllah! Three dates each, equal shares for all.'],
  ['До Рамадана 42 дня', '42 days until Ramadan'], ['До Рамадана 41 день', '41 days until Ramadan'], ['Первый фонарь', 'First lantern'], ['Двадцать первый фонарь', 'Twenty-first lantern'], ['Тридцатый фонарь', 'Thirtieth lantern'], ['Рамадан мубарак', 'Ramadan Mubarak'],
  ['Новая фраза без перевода', null],
]) ok(tr(ru) === (en ?? ru), `${ru} → ${en ?? '(as it is)'}${tr(ru) === (en ?? ru) ? '' : '  GOT ' + tr(ru)}`);
ok(!src.includes('</script'), 'the file can stand inside a page');

// the voice: the game looks for a Russian voice and gets the English one; the Arabic voice is not touched
const said = [];
class SpeechSynthesis { getVoices() { return [{ lang: 'ru-RU', name: 'Milena' }, { lang: 'en-US', name: 'Fred' }, { lang: 'en-US', name: 'Samantha' }, { lang: 'ar-SA', name: 'Majed' }]; } speak(u) { said.push(u); } }
class HTMLElement {}
const w = { speechSynthesis: new SpeechSynthesis(), SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } } };
const Node = function () {}; Object.defineProperty(Node.prototype, 'textContent', { configurable: true, get() { return this.t; }, set(v) { this.t = v; } });
vm.runInNewContext(src, { window: w, document: { addEventListener() {} }, Node, HTMLElement, SpeechSynthesis, MutationObserver: class { observe() {} } });
const V = w.speechSynthesis.getVoices(), ru = V.find((v) => /^ru/i.test(v.lang)), ar = V.find((v) => /^ar/i.test(v.lang));
const u = new w.SpeechSynthesisUtterance('Бисмиллях!'); u.voice = ru; u.lang = 'ru-RU'; u.rate = 0.95; w.speechSynthesis.speak(u);
const a = new w.SpeechSynthesisUtterance('نون'); a.voice = ar; w.speechSynthesis.speak(a);
ok(said[0].text === 'Bismillah!' && said[0].voice.name === 'Samantha' && said[0].lang === 'en-US' && said[0].rate === 0.95, 'an English voice reads the English phrase');
ok(said[1].text === 'نون' && said[1].voice.name === 'Majed', 'the Arabic voice reads the letters');
w.ASSETS = { img: {} }; w.ASSETS.vo['Готово'] = 1;
ok(!w.ASSETS.vo['Готово'], 'no Russian recording in English');
w.ASSETS.vo['نون'] = 2; w.parent = { lmGameVo: { 'Готово': 3 } };
ok(w.ASSETS.vo['نون'] === 2, 'the Arabic recordings stay');
ok(w.ASSETS.vo['Готово'] === 3 && !w.ASSETS.vo['Нет такой'], 'the English recording is found by the Russian phrase; without one the phone reads');

console.log(fails ? `\n${fails} FAILED` : '\nall good');
process.exit(fails ? 1 : 0);
