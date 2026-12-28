// «Ветки» (27.12.2026, mockup /mnt/project-files/safir-threads-find approved by Ильгиз): the rules shared by the page
// (src/components/SafirFind.tsx) and the server (api/_safir_find.js). Plain JS, types in safirFind.d.ts.
import { thLen, TH_MAX } from './safirThreads.js';
import { PRODUCTS, linkOf, productOf } from './safirGroupsRules.js';

/** What he looks for: the words of a person who asks, not of a preacher. Google puts sermons and courses first, so each query holds
    a word that only an asking person writes, in quotes (compared on the live search 28.12.2026). */
export const FD_TOPICS = {
  namaz: { n: 'Намаз', q: { ru: ['"подскажите" приложение намаз', '"помогите" "намаз" начать читать не знаю как', '"хочу начать" намаз "подскажите"', 'девочки как не просыпать фаджр "посоветуйте"'], en: ['"prayer times" app "recommend" which one do you use', '"struggling" fajr "any tips"', '"how do I" learn to pray salah new muslim'] } },
  new: { n: 'Новые мусульмане', q: { ru: ['"недавно приняла ислам" девочки ищу', '"принял ислам" "с чего начать"', '"хочу принять ислам" подскажите'], en: ['"new revert" "any advice"', '"took my shahada" "where do I" start', '"revert" sisters "can someone" help me learn'] } },
  umrah: { n: 'Умра', q: { ru: ['кто едет на умру в январе девочки', '"умру" впервые что взять "подскажите"', '"первая умра" "посоветуйте"'], en: ['"first umrah" tips please what should I', '"going for umrah" "any tips"', '"umrah" packing list "what should I"'] } },
  ramadan: { n: 'Рамадан', q: { ru: ['"подготовиться к Рамадану" как вы', '"первый Рамадан" "подскажите"'], en: ['"prepare for Ramadan" "how do you"', '"first Ramadan" "any advice"'] } },
  halal: { n: 'Халяль', q: { ru: ['"это халяль" состав "подскажите"', '"как проверить" халяль продукты'], en: ['"is this halal" ingredients anyone know', 'halal scanner app "recommend"'] } },
  quran: { n: 'Коран', q: { ru: ['"хочу научиться читать Коран"', '"посоветуйте" приложение Коран', '"подскажите" как выучить суру'], en: ['"learn to read Quran" "where do I" start', 'Quran app "recommend"', '"memorize" surah "any tips"'] } },
  habits: { n: 'Привычки', q: { ru: ['"как быть постоянным" в намазе', 'мусульмане как бросить курить "посоветуйте"'], en: ['muslim "how do you stay consistent"', 'muslim "how do I" stop bad habit "any advice"'] } },
  nikah: { n: 'Никах', off: true, q: { ru: ['где познакомиться для никаха посоветуйте'], en: ['how to find a spouse halal way advice'] } },
};
export const FD_TOPIC_KEYS = Object.keys(FD_TOPICS);
export const FD_LANGS = ['ru', 'en'];
export const FD_WHY = [['off', 'Не по теме'], ['old', 'Старая'], ['dispute', 'Спор'], ['ad', 'Реклама']];
/** The rules with their defaults (cfg.fd). day = answers a day, link = with a link not more than 1 of N. */
export function fdCfg(c) {
  const list = (v, ok, def) => (Array.isArray(v) ? v.filter((x) => ok.includes(x)) : def);
  const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : def);
  return {
    auto: c?.auto !== false, day: num(c?.day, 1, 10, 7), link: num(c?.link, 2, 5, 3),
    topics: list(c?.topics, FD_TOPIC_KEYS, FD_TOPIC_KEYS.filter((k) => !FD_TOPICS[k].off)),
    langs: list(c?.langs, FD_LANGS, FD_LANGS),
    own: (Array.isArray(c?.own) ? c.own : []).map((x) => fdOwn(x)).filter(Boolean).slice(0, 5),
  };
}
/** His own topic goes into a search query: words only. */
export const fdOwn = (t) => String(t || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/(^|\s)-+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Any address of a thread → {k, user, url}, or null. Post by post, without the words of the title. */
export function fdUrl(raw) {
  const m = /^https:\/\/(?:www\.)?threads\.(?:com|net)\/@([A-Za-z0-9._]{1,40})\/(?:post|video)\/([A-Za-z0-9_-]{9,14})(?:[/?#]|$)/.exec(String(raw || ''));
  return m ? { k: m[2], user: m[1].toLowerCase(), url: `https://www.threads.com/@${m[1]}/post/${m[2]}` } : null;
}
/** When it was written: the code of a post holds the time (checked against the real dates 27.12.2026). */
export function fdTime(k) {
  let n = 0n;
  for (const c of String(k).slice(0, 11)) { const i = ABC.indexOf(c); if (i < 0) return 0; n = n * 64n + BigInt(i); }
  return Number((n >> 23n) + 1314220021721n);
}

/** Services an answer may name: only those with their own page (its visits are counted). */
export const FD_SVC = PRODUCTS.filter((p) => p.path && !p.path.startsWith('/app/') && p.id !== 'tests');
/** The mark in the link → visits.utm. With a hyphen, so it is never taken for a post (s12) or for Башир (b…). */
export const fdMark = (code) => `v-${code}`;
export const fdLink = (x) => (productOf(x.svc) ? linkOf(x.svc, x.lang, fdMark(x.code)).replace('https://', '') : '');
/** The whole text that is copied. */
export const fdText = (reply, pitch, link) => [String(reply || '').trim(), ...(link ? [[String(pitch || '').trim(), link].filter(Boolean).join('\n')] : [])].filter(Boolean).join('\n\n');
export const fdLen = thLen;
export const FD_MAX = TH_MAX;
/** May one more answer have the link: not more than 1 of N, the first may. */
export const fdLinkOk = (all, linked, every) => linked + 1 <= Math.ceil((all + 1) / every);
