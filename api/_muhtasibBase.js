// «Мухтасиб» (07.12.2026): the plain-code checks, shared by the cron (api/_muhtasib.js) and the unit test.
// They decide nothing by themselves: they say what to look at, and Claude reads only what looks doubtful.

const ALLOW = /(^|\.)(living-muslim\.app|quran\.com|sunnah\.com|islamqa\.info|youtube\.com|youtu\.be|wikipedia\.org|google\.com|maps\.app\.goo\.gl)$/i;
const RX_URL = /\b((?:https?:\/\/|www\.)[^\s<>()]+|[a-z0-9-]{2,}\.(?:com|net|org|ru|io|me|xyz|top|app|link|site|online|shop|bet|casino|club|info|biz|cc|tk|su|ua|kz|uz|ly|gl|gd|to|gg|co|tv|pro|live|store|vip|win|click)(?:\/[^\s<>()]*)?)/gi;
const RX_PHONE = /(?:\+|\b00)?\d[\d\s\-().]{7,}\d/;
const RX_HANDLE = /(^|\s)@[a-z0-9_.]{3,}/i;
const RX_EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const RX_MESSENGER = /(whats\s?app|ватс?ап|вацап|telegram|телеграм|телега|t\.me|wa\.me|instagram|инстаграм|инста|insta\b|snapchat|снапчат|tiktok|тикток|viber|вайбер|signal|imo\b|facebook|фейсбук)/i;
const RX_MONEY = /(номер карты|на карту|карта \d|card number|iban|swift|переведи|переведите|перевод на|скинь(те)? (деньги|на)|send money|transfer to|donat|донат|сбор(ы)? (на|для)|собираем (на|деньги)|fundrais|btc|usdt|bitcoin|крипт|binance|paypal|western union|золотая корона|qiwi|сбер|тинькофф|revolut|wise\.com)/i;
const RX_SPAM = /(казино|casino|ставк[иа]|betting|\bbet\b|заработ(ок|ай)|earn \$|пассивный доход|forex|форекс|инвестируй|loan|займ|кредит без|промокод|promo code|скидк[аи] \d+|подпишись на канал|subscribe to my|onlyfans|crypto signals)/i;
const RX_DANGER = /(убью|убить тебя|зарежу|взорву|застрелю|kill you|i will kill|i'll kill|shoot you|бомб[уа] в|покончу с собой|покончить с собой|суицид|не хочу жить|kill myself|suicide)/i;
const RX_CHILD = /(ребён|ребен|дет(и|ей|ям)|девочк|мальчик|child|kid|minor|несовершеннолет|школьниц)/i;
const RX_SEXUAL = /(секс|sex|интим|голая|голые|nude|nudes|порн|porn|эрот|erotic)/i;

/** Links that are not on the short list of known sites. */
export function badLinks(text) {
  const out = [];
  for (const m of String(text || '').matchAll(RX_URL)) {
    const raw = m[1].replace(/[.,!?;:]+$/, '');
    let host = raw.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase();
    if (!host.includes('.')) continue;
    if (ALLOW.test(host)) continue;
    out.push(host);
  }
  return [...new Set(out)];
}

/** Contacts in a text that should go only through the wali (phone, @nick, e-mail, messenger names). */
export function contacts(text) {
  const t = String(text || '');
  const found = [];
  const ph = t.match(RX_PHONE); if (ph && ph[0].replace(/\D/g, '').length >= 8) found.push('телефон');
  if (RX_EMAIL.test(t)) found.push('почта');
  else if (RX_HANDLE.test(t)) found.push('ник');
  const ms = t.match(RX_MESSENGER); if (ms) found.push(ms[1].toLowerCase());
  if (badLinks(t).length) found.push('ссылка');
  return found;
}

/** What plain code sees in a text: the flags decide whether Claude is asked at all (new posts) and what to stress. */
export function flags(text) {
  const t = String(text || '');
  const f = [];
  if (badLinks(t).length) f.push('link');
  if (RX_MONEY.test(t)) f.push('money');
  if (RX_SPAM.test(t)) f.push('spam');
  if (RX_DANGER.test(t)) f.push('danger');
  if (RX_SEXUAL.test(t)) f.push(RX_CHILD.test(t) ? 'child' : 'sexual');
  const ph = t.match(RX_PHONE); if (ph && ph[0].replace(/\D/g, '').length >= 9) f.push('phone');
  return f;
}

// E-codes and words that make a product doubtful or haram (a short list; the owner decides the hard cases).
const HARAM = [
  [/\bE\s?120\b|кармин|carmine|cochineal|кошениль/i, 'E120 (кармин, из насекомых)'],
  [/\bE\s?441\b|желатин|gelatin|gelatine/i, 'желатин (источник не указан)'],
  [/\bE\s?542\b/i, 'E542 (костный фосфат)'],
  [/\bE\s?904\b|шеллак|shellac/i, 'E904 (шеллак)'],
  [/\bE\s?1510\b|этанол|ethanol|спирт\b|alcohol|alkohol|вино\b|wine\b|ром\b|\brum\b|коньяк|ликёр|ликер|liqueur/i, 'спирт или алкоголь'],
  [/свин|pork|lard|сало\b|bacon|бекон|ветчин|ham\b|schwein|varken/i, 'свинина'],
  [/\bE\s?47[12]\b|моно- и диглицериды|mono- and diglycerides/i, 'E471/E472 (может быть животного происхождения)'],
  [/\bE\s?631\b|\bE\s?627\b|\bE\s?635\b/i, 'E627/E631/E635 (может быть из мяса или рыбы)'],
];
/** Doubtful ingredients in a list. */
export function doubtful(ingredients) {
  const t = String(ingredients || '');
  return HARAM.filter(([rx]) => rx.test(t)).map(([, w]) => w);
}

/** A picture for Claude from a data URL or bare base64: { type: 'image', source }. Null when it is not an image. */
export function imageBlock(src) {
  if (!src) return null;
  let s = String(src);
  let mt = '';
  const m = s.match(/^data:(image\/[a-z+]+);base64,(.*)$/i);
  if (m) { mt = m[1].toLowerCase(); s = m[2]; }
  if (!mt) mt = s.startsWith('/9j/') ? 'image/jpeg' : s.startsWith('iVBOR') ? 'image/png' : s.startsWith('UklGR') ? 'image/webp' : s.startsWith('R0lGOD') ? 'image/gif' : '';
  if (mt === 'image/jpg') mt = 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mt) || s.length < 200) return null;
  return { type: 'image', source: { type: 'base64', media_type: mt, data: s } };
}

/** The label words of the room (ru). */
export const LABEL_RU = {
  spam: 'спам', rude: 'грубость', danger: 'угроза', scam: 'мошенничество', child: 'ребёнок', sexual: 'непристойное', false: 'ложная жалоба',
  other: 'другое', contact: 'контакты', fake: 'похоже на фейк', photo: 'фото', docs: 'документы', sign_ok: 'знак', sign_doubt: 'спорно', ok: 'чисто',
};

/** The rules of nikah profiles (10.12.2026, mockup /mnt/project-files/nikah-muhtasib screen 4). The owner edits them in
 *  «Штаб» → Мухтасиб → «Анкеты» (mh_cfg.cfg.nk_rules); this is the start. The same list is in src/muhtasib.ts NK_RULES. */
export const NK_RULES = {
  yes: [
    'Анкета заполнена: возраст 18+, город, намаз, кого ищу',
    'Текст своими словами, вежливо, о вере, семье, характере',
    'Имя без фамилии; нет фото или фото одного настоящего человека в скромной одежде',
    'Готовность ко второму браку, переезду, дети от прошлого брака',
  ],
  no: [
    'Контакты: телефон, почта, ник, WhatsApp, Telegram, Instagram, ссылки',
    'Фамилия, точный адрес, место работы с названием',
    'Деньги: «ищу спонсора», просьбы о помощи, реклама, услуги свах',
    'Намёки на харам, непристойные слова, «временный брак»',
    'Грубость, насмешки над народами и мазхабами',
    'Фото: не человек, несколько людей, картинка из интернета, откровенная одежда',
    'Пустая анкета или набор букв',
  ],
  owner: [
    'Похоже на фейк: фото на другой анкете, пол не совпадает',
    'На фото ребёнок или возраст меньше 18 (срочно, даже ночью)',
    'Третья правка подряд не помогла',
    'Человек нажал «Не согласен»',
    'Спорный вопрос фикха или Мухтасиб не уверен',
  ],
};
/** The rules the owner set, or the start list. */
export function nkRules(cfg) {
  const r = cfg?.nk_rules || {};
  const pick = (k) => (Array.isArray(r[k]) ? r[k].filter((x) => typeof x === 'string' && x.trim()).slice(0, 20) : NK_RULES[k]);
  return { yes: pick('yes'), no: pick('no'), owner: pick('owner') };
}
