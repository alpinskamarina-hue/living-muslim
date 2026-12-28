// Arabic for the link pictures (@vercel/og): satori draws Arabic letters unjoined and cannot read the
// contextual rules of Quran fonts, so the letters are joined here (Unicode presentation forms) and put in
// visual order word by word; satori itself orders the words right to left. Marks go before their letter, so
// they land on it. The font is Amiri cut to Arabic without its own rules (api/_fonts/Amiri-Ar.woff).

// letter → [isolated, final, initial, medial]
const F = {"ٱ":["ﭐ","ﭑ","",""],"ٻ":["ﭒ","ﭓ","ﭔ","ﭕ"],"پ":["ﭖ","ﭗ","ﭘ","ﭙ"],"ڀ":["ﭚ","ﭛ","ﭜ","ﭝ"],"ٺ":["ﭞ","ﭟ","ﭠ","ﭡ"],"ٿ":["ﭢ","ﭣ","ﭤ","ﭥ"],"ٹ":["ﭦ","ﭧ","ﭨ","ﭩ"],"ڤ":["ﭪ","ﭫ","ﭬ","ﭭ"],"ڦ":["ﭮ","ﭯ","ﭰ","ﭱ"],"ڄ":["ﭲ","ﭳ","ﭴ","ﭵ"],"ڃ":["ﭶ","ﭷ","ﭸ","ﭹ"],"چ":["ﭺ","ﭻ","ﭼ","ﭽ"],"ڇ":["ﭾ","ﭿ","ﮀ","ﮁ"],"ڍ":["ﮂ","ﮃ","",""],"ڌ":["ﮄ","ﮅ","",""],"ڎ":["ﮆ","ﮇ","",""],"ڈ":["ﮈ","ﮉ","",""],"ژ":["ﮊ","ﮋ","",""],"ڑ":["ﮌ","ﮍ","",""],"ک":["ﮎ","ﮏ","ﮐ","ﮑ"],"گ":["ﮒ","ﮓ","ﮔ","ﮕ"],"ڳ":["ﮖ","ﮗ","ﮘ","ﮙ"],"ڱ":["ﮚ","ﮛ","ﮜ","ﮝ"],"ں":["ﮞ","ﮟ","",""],"ڻ":["ﮠ","ﮡ","ﮢ","ﮣ"],"ۀ":["ﮤ","ﮥ","",""],"ہ":["ﮦ","ﮧ","ﮨ","ﮩ"],"ھ":["ﮪ","ﮫ","ﮬ","ﮭ"],"ے":["ﮮ","ﮯ","",""],"ۓ":["ﮰ","ﮱ","",""],"ڭ":["ﯓ","ﯔ","ﯕ","ﯖ"],"ۇ":["ﯗ","ﯘ","",""],"ۆ":["ﯙ","ﯚ","",""],"ۈ":["ﯛ","ﯜ","",""],"ٷ":["ﯝ","","",""],"ۋ":["ﯞ","ﯟ","",""],"ۅ":["ﯠ","ﯡ","",""],"ۉ":["ﯢ","ﯣ","",""],"ې":["ﯤ","ﯥ","ﯦ","ﯧ"],"ى":["ﻯ","ﻰ","ﯨ","ﯩ"],"ی":["ﯼ","ﯽ","ﯾ","ﯿ"],"ء":["ﺀ","","",""],"آ":["ﺁ","ﺂ","",""],"أ":["ﺃ","ﺄ","",""],"ؤ":["ﺅ","ﺆ","",""],"إ":["ﺇ","ﺈ","",""],"ئ":["ﺉ","ﺊ","ﺋ","ﺌ"],"ا":["ﺍ","ﺎ","",""],"ب":["ﺏ","ﺐ","ﺑ","ﺒ"],"ة":["ﺓ","ﺔ","",""],"ت":["ﺕ","ﺖ","ﺗ","ﺘ"],"ث":["ﺙ","ﺚ","ﺛ","ﺜ"],"ج":["ﺝ","ﺞ","ﺟ","ﺠ"],"ح":["ﺡ","ﺢ","ﺣ","ﺤ"],"خ":["ﺥ","ﺦ","ﺧ","ﺨ"],"د":["ﺩ","ﺪ","",""],"ذ":["ﺫ","ﺬ","",""],"ر":["ﺭ","ﺮ","",""],"ز":["ﺯ","ﺰ","",""],"س":["ﺱ","ﺲ","ﺳ","ﺴ"],"ش":["ﺵ","ﺶ","ﺷ","ﺸ"],"ص":["ﺹ","ﺺ","ﺻ","ﺼ"],"ض":["ﺽ","ﺾ","ﺿ","ﻀ"],"ط":["ﻁ","ﻂ","ﻃ","ﻄ"],"ظ":["ﻅ","ﻆ","ﻇ","ﻈ"],"ع":["ﻉ","ﻊ","ﻋ","ﻌ"],"غ":["ﻍ","ﻎ","ﻏ","ﻐ"],"ف":["ﻑ","ﻒ","ﻓ","ﻔ"],"ق":["ﻕ","ﻖ","ﻗ","ﻘ"],"ك":["ﻙ","ﻚ","ﻛ","ﻜ"],"ل":["ﻝ","ﻞ","ﻟ","ﻠ"],"م":["ﻡ","ﻢ","ﻣ","ﻤ"],"ن":["ﻥ","ﻦ","ﻧ","ﻨ"],"ه":["ﻩ","ﻪ","ﻫ","ﻬ"],"و":["ﻭ","ﻮ","",""],"ي":["ﻱ","ﻲ","ﻳ","ﻴ"],"لآ":["ﻵ","ﻶ","",""],"لأ":["ﻷ","ﻸ","",""],"لإ":["ﻹ","ﻺ","",""],"لا":["ﻻ","ﻼ","",""]};
const mark = (c) => /\p{M}/u.test(c);
const dual = (c) => Boolean(F[c]?.[2] || F[c]?.[3]);

/** Joined letters, still in logical order. Quran pause signs are dropped; the small «ۡ» sukun becomes «ْ». */
export function shapeAr(text) {
  const t = [...String(text).normalize('NFC').replace(/\u06E1/g, '\u0652').replace(/[\u06D6-\u06ED]/g, '')];
  const next = (i) => { for (let j = i + 1; j < t.length; j++) if (!mark(t[j])) return j; return -1; };
  const out = [];
  let prev = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (mark(c)) { out.push(c); continue; }
    if (!F[c]) { out.push(c); prev = false; continue; }
    const j = next(i);
    const la = c === '\u0644' && j >= 0 ? F[c + t[j]] : null;
    if (la) { out.push((prev ? la[1] : la[0]) || c, ...t.slice(i + 1, j)); i = j; prev = false; continue; }
    const nx = dual(c) && j >= 0 && Boolean(F[t[j]]?.[1]);
    out.push((prev && nx ? F[c][3] : prev ? F[c][1] : nx ? F[c][2] : F[c][0]) || c);
    prev = nx;
  }
  return out.join('');
}

/** One word in visual order: letters reversed, each mark just before its letter. */
function word(w) {
  const cl = [];
  for (const c of w) { if (mark(c) && cl.length) cl[cl.length - 1].push(c); else cl.push([c]); }
  return cl.reverse().map((x) => x.slice(1).join('') + x[0]).join('');
}

/** Lines of at most `max` letters, each ready for satori (words in logical order, letters visual). */
export function arLines(text, max, lines) {
  const ws = shapeAr(text).split(/\s+/).filter(Boolean);
  const len = (s) => [...s].filter((c) => !mark(c)).length;
  const out = [];
  let cur = [];
  for (const w of ws) {
    if (cur.length && len([...cur, w].join(' ')) > max) { out.push(cur); cur = []; }
    cur.push(w);
  }
  if (cur.length) out.push(cur);
  const cut = out.length > lines;
  const res = out.slice(0, lines).map((l) => l.map(word).join(' '));
  if (cut) res[lines - 1] = '\u2026 ' + res[lines - 1];
  return res;
}
