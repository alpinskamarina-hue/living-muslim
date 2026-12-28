// «Кутуби · библиотекарь» (09.12.2026, mockup /mnt/project-files/books-agent approved, the name chosen by Ильгиз).
// Not a Vercel function (the «_»). He finds books and puts them on the shelf «Книги» of the app.
//   • Telegram: the same bot as Сафир's channel (TG_BOT_TOKEN, @Living_muslim_bot). The owner links his chat with one
//     link from the room (t.me/<bot>?start=<code>), then sends or forwards book files to the bot, or adds the bot to his
//     own channel / group with books and turns that chat on. Telegram calls /api/push-tick?tg=kutubi (setWebhook with a
//     secret token derived from PUSH_SECRET). Files up to 20 MB (the Bot API limit). Every book from Telegram waits for
//     the owner's button: «Только мне» / «Для всех» (free or with permission) / «Отклонить».
//   • Open libraries: Project Gutenberg (gutendex.com), Open Library / Internet Archive (public domain only) and
//     Викитека (EPUB through ws-export). By the owner's weekly search tasks or his request. A free book goes to the
//     shelf «Для всех» by his trust rule (by default: by himself with a report).
// Rights: never a pirate channel or a paid book for everyone; when unsure he asks. The files live in Vercel Blob.
// Data: supabase/kutubi.sql. Owner: api/ask.js op 'kutubi'. Cron and the Telegram webhook: api/push-tick.js.
import { createHash, randomBytes } from 'node:crypto';
import { put } from '@vercel/blob';
import { HAIKU, logUsage } from './_route.js';
import { notify } from './_hakim.js';
import { askTool } from './_tool.js';
import { amsterdam } from './_safir.js';

const SB = 'https://pbpllsoiesquknuibyyj.supabase.co';
const KEY = 'sb_publishable_hKSYzKUSU94W_1OXxQxvxQ_bhLfzzdo';
const HOME = 'https://living-muslim.app';
export const HOOK = `${HOME}/api/push-tick?tg=kutubi`;
const MAX_TG = 20 * 1024 * 1024; // the Bot API gives files up to 20 MB
const MAX_LIB = 40 * 1024 * 1024;
const KINDS = { pdf: 'application/pdf', epub: 'application/epub+zip', txt: 'text/plain; charset=utf-8' };
const ROOM = '/app/?go=kutubi';

async function rpc(fn, args, token) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const data = (secret) => rpc('lm_kutubi_data', { p_secret: secret });
const srv = (secret, a) => rpc('lm_kutubi_srv', { p_secret: secret, p_new: a.add || null, p_upd: a.upd || null, p_st: a.st || null, p_tg: a.tg || null, p_cfg: a.cfg || null });
const upd = (secret, id, patch) => srv(secret, { upd: [{ id, patch }] });
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token (only [A-Za-z0-9_-]). */
export const hookSecret = (secret) => createHash('sha256').update(`kutubi:${secret}`).digest('hex').slice(0, 48);

// ---------- Telegram ----------
async function tg(method, body) {
  const t = process.env.TG_BOT_TOKEN;
  if (!t) throw new Error('telegram: no bot token');
  const r = await fetch(`https://api.telegram.org/bot${t}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`telegram: ${j.description || r.status}`);
  return j.result;
}
const say = (chat, text, kb) => tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });
async function tgFile(fileId) {
  const f = await tg('getFile', { file_id: fileId });
  if (!f?.file_path) throw new Error('telegram: no file path');
  const r = await fetch(`https://api.telegram.org/file/bot${process.env.TG_BOT_TOKEN}/${f.file_path}`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`telegram file ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/** «Подключить Telegram»: the webhook (once) and a fresh link that ties the owner's chat to Кутуби. */
export async function tgLink(secret) {
  const me = await tg('getMe', {});
  await tg('setWebhook', { url: HOOK, secret_token: hookSecret(secret), allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member'], drop_pending_updates: false });
  const code = `kb${randomBytes(9).toString('hex')}`;
  await srv(secret, { tg: { code, code_at: new Date().toISOString(), bot: me.username, hook: { ok: true, at: new Date().toISOString() } } });
  return { url: `https://t.me/${me.username}?start=${code}`, bot: me.username };
}
/** «Проверить связь»: what Telegram says about the webhook. */
export async function tgHookInfo(secret) {
  const [me, w] = await Promise.all([tg('getMe', {}), tg('getWebhookInfo', {})]);
  const ok = w.url === HOOK;
  const hook = { ok, url: w.url || '', pending: w.pending_update_count || 0, err: w.last_error_message || '', err_at: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null, at: new Date().toISOString() };
  await srv(secret, { tg: { hook, bot: me.username } });
  return { ...hook, bot: me.username };
}

// ---------- «Для кого» and the theme (09.12.2026, mockup /mnt/project-files/books-shelves) ----------
const AUDS = ['sisters', 'brothers', 'parents', 'spouses', 'kids'];
const TOPICS = ['aqida', 'quran', 'sira', 'heart', 'fiqh', 'money', 'history', 'mind', 'other'];
const AGES = ['', '3-6', '7-10', '11-14'];
const SORT_PROPS = {
  aud: { type: 'array', items: { type: 'string', enum: AUDS }, description: 'For whom, ONLY when the book is clearly meant for them; [] = for everyone (most books). sisters: women\'s rulings or women\'s topics; brothers: men only; parents: raising children; spouses: marriage and intimate life (18+, never shown to children); kids: written for children.' },
  topic: { type: 'string', enum: TOPICS, description: 'aqida: belief, tawhid, the Hereafter, reward; quran: Quran and tafsir; sira: the Prophet ﷺ, the Companions, imams and scholars; heart: the heart, manners, character, self-reckoning, grief; fiqh: rulings (worship, family rulings, women\'s rulings); money: halal money, banking, trade; history: history, peoples, lands, politics; mind: thinking, learning, science; other.' },
  age: { type: 'string', enum: AGES, description: 'Only for a children\'s book: 3-6 | 7-10 | 11-14; else empty.' },
};
const sortOf = (x) => ({
  aud: Array.isArray(x?.aud) ? [...new Set(x.aud.filter((a) => AUDS.includes(a)))] : [],
  topic: TOPICS.includes(x?.topic) ? x.topic : 'other',
  age: AGES.includes(x?.age) ? x.age : '',
});

// ---------- reading a book: what it is and whether it may be shared ----------
const BOOK_TOOL = {
  name: 'save_book',
  description: 'What this book is and whether Living Muslim may give it to everyone.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'The title as it is written on the book (its own language).' },
      author: { type: 'string', description: 'Author (and translator, if known: «… , пер. …»). Empty if unknown.' },
      year: { type: 'integer', description: 'Year of THIS edition or translation if you know it, else 0.' },
      lang: { type: 'string', description: 'ru | en | ar | other' },
      genre: { type: 'string', enum: ['islam', 'self', 'biz', 'tech', 'fiction'] },
      about: { type: 'string', description: 'One or two short lines in Russian: what the book is about and for whom.' },
      lic: { type: 'string', enum: ['free', 'ask', 'paid'], description: 'free: public domain (author AND translator died more than 70 years ago, or published before 1930) or clearly free to share (the publisher gives it away for free distribution, e.g. IslamHouse). paid: a modern book sold by a publisher. ask: anything you are not sure about.' },
      lic_why: { type: 'string', description: 'Why, in Russian, one short sentence for Ильгиз (e.g. «Автор умер в 1277 г., но этот перевод 2015 г., права у издательства»).' },
      ...SORT_PROPS,
    },
    required: ['title', 'author', 'year', 'lang', 'genre', 'about', 'lic', 'lic_why', 'aud', 'topic'],
  },
};
const VOICE = `You are «Кутуби», the librarian of Living Muslim (living-muslim.app), a free app for Russian- and English-speaking Muslims. You find books for the shelf «Книги» of the app and check whether they may be given to everyone.
Rights are serious: the app must never share a pirated or paid book with everyone. A book is free only when it is in the public domain (the author AND the translator died more than 70 years ago, or it was published before 1930) or when its publisher clearly gives it away for free distribution. A modern translation of a classical book belongs to its translator or publisher. When unsure, say «ask»: Ильгиз decides. Never judge a book as free because it was posted in a Telegram channel.
Write for Ильгиз in Russian, short and plain.`;

/** A few words from inside the file: the PDF's own Title/Author, the start of a text file. */
function peek(buf, kind) {
  try {
    if (kind === 'txt') return buf.subarray(0, 4000).toString('utf8');
    if (kind === 'pdf') {
      const s = buf.subarray(0, Math.min(buf.length, 2_000_000)).toString('latin1');
      const t = s.match(/\/Title\s*\(([^)]{2,200})\)/)?.[1] || '';
      const a = s.match(/\/Author\s*\(([^)]{2,200})\)/)?.[1] || '';
      return [t && `PDF title: ${t}`, a && `PDF author: ${a}`].filter(Boolean).join('\n');
    }
    if (kind === 'epub') {
      const s = buf.subarray(0, Math.min(buf.length, 3_000_000)).toString('utf8');
      const t = s.match(/<dc:title[^>]*>([^<]{2,200})</)?.[1] || '';
      const a = s.match(/<dc:creator[^>]*>([^<]{2,200})</)?.[1] || '';
      return [t && `EPUB title: ${t}`, a && `EPUB author: ${a}`].filter(Boolean).join('\n');
    }
  } catch { /* */ }
  return '';
}
async function judge(client, info) {
  const r = await askTool(client, { task: 'kutubi.check', model: HAIKU, max_tokens: 700, system: VOICE, tools: [BOOK_TOOL], messages: [{ role: 'user', content: `A book came to you. Tell what it is and whether it may be given to everyone.\n${info}` }] }, 'save_book');
  logUsage('kutubi-check', HAIKU, r.usage);
  const x = r.content.find((c) => c.type === 'tool_use')?.input || {};
  return {
    title: clip(x.title, 200), author: clip(x.author, 160), year: Number(x.year) > 0 ? Math.round(Number(x.year)) : null,
    lang: ['ru', 'en', 'ar'].includes(x.lang) ? x.lang : 'other', genre: ['islam', 'self', 'biz', 'tech', 'fiction'].includes(x.genre) ? x.genre : 'islam',
    about: clip(x.about, 400), lic: ['free', 'ask', 'paid'].includes(x.lic) ? x.lic : 'ask', lic_why: clip(x.lic_why, 300),
    ...sortOf(x),
  };
}
const kindOf = (name, mime) => {
  const n = String(name || '').toLowerCase();
  if (n.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (n.endsWith('.epub') || mime === 'application/epub+zip') return 'epub';
  if (n.endsWith('.txt') || mime === 'text/plain') return 'txt';
  return null;
};
async function keep(name, buf, kind) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('blob: no token');
  const safe = String(name || `book.${kind}`).replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(-120);
  const b = await put(`kutubi/${safe}`, buf, { access: 'public', contentType: KINDS[kind], addRandomSuffix: true });
  return b.url;
}

const LIC_RU = { free: '✅ свободная', perm: '✅ есть разрешение', ask: '⚠️ права неясны', paid: '⛔ платная книга', pirate: '⛔ пиратская' };
/** The buttons under a book in Telegram (only what is allowed for its rights). */
function buttons(b) {
  const id = b.id;
  const row1 = b.lic === 'free' ? [{ text: 'Для всех', callback_data: `kb|all|${id}` }, { text: 'Только мне', callback_data: `kb|mine|${id}` }] : [{ text: 'Только мне', callback_data: `kb|mine|${id}` }];
  const rows = [row1];
  if (b.lic === 'ask') rows.push([{ text: 'Найти свободный', callback_data: `kb|find|${id}` }, { text: 'Есть разрешение', callback_data: `kb|perm|${id}` }]);
  rows.push([{ text: 'Отклонить', callback_data: `kb|off|${id}` }]);
  return rows;
}
function bookText(b) {
  return `📚 <b>${esc(b.title || 'Без названия')}</b>${b.author ? `\n${esc(b.author)}${b.year ? `, ${b.year}` : ''}` : ''}${b.about ? `\n\n${esc(b.about)}` : ''}\n\n${LIC_RU[b.lic] || ''}${b.lic_why ? `: ${esc(b.lic_why)}` : ''}${b.lic === 'free' ? '' : '\nНа общую полку для всех не ставлю.'}`;
}

/** A file from Telegram (the owner's chat or a chat he turned on) → the shelf, waiting for his button. */
async function intake(secret, client, D, doc, from) {
  const owner = D.tg?.owner?.chat;
  const kind = kindOf(doc.file_name, doc.mime_type);
  const inOwner = String(from.chat) === String(owner);
  if (!kind) { if (inOwner) await say(owner, `«${esc(doc.file_name || 'файл')}»: пока беру только PDF, EPUB и TXT.`); return 'kind'; }
  if (Number(doc.file_size) > MAX_TG) {
    if (inOwner || owner) await say(owner, `«${esc(doc.file_name)}» больше 20 МБ: Telegram не даёт ботам такие файлы. Загрузи её в приложении вручную (Книги → «+ Добавить книгу»).`);
    return 'big';
  }
  const ids = (await srv(secret, { add: [{ src: 'tg', title: clip(doc.file_name, 200), k: `tg:${doc.file_unique_id}`, tg: { chat: from.chat, title: from.title || '', msg: from.msg || null }, file: { name: doc.file_name, kind, size: doc.file_size } }] }))?.ids || [];
  const id = ids[0];
  if (!id) { if (inOwner) await say(owner, `«${esc(doc.file_name)}» уже есть у меня.`); return 'dup'; }
  if (inOwner) await say(owner, `Принял «${esc(doc.file_name)}». Проверяю права…`).catch(() => {});
  let buf;
  try { buf = await tgFile(doc.file_id); } catch (e) { await upd(secret, id, { status: 'off', lic_why: `Не скачался из Telegram: ${clip(e?.message, 120)}` }); if (owner) await say(owner, `Не смог скачать «${esc(doc.file_name)}». Пришли ещё раз.`); return 'dl'; }
  const url = await keep(doc.file_name, buf, kind);
  const info = [`File name: ${doc.file_name}`, from.caption && `Caption in Telegram: ${clip(from.caption, 600)}`, from.title && `Telegram chat: «${from.title}»`, from.fwd && `Forwarded from: ${from.fwd}`, peek(buf, kind)].filter(Boolean).join('\n');
  const j = client ? await judge(client, info).catch((e) => ({ title: doc.file_name, lic: 'ask', lic_why: `Не смог проверить: ${clip(e?.message, 80)}`, budget: e?.budget })) : { title: doc.file_name, lic: 'ask', lic_why: 'Проверка без ИИ: реши сам' };
  const patch = { title: j.title || doc.file_name, author: j.author || '', about: j.about || '', lic: j.lic, lic_why: j.lic_why || '', file: { url, size: buf.length },
    ...(j.year ? { year: j.year } : {}), ...(j.lang ? { lang: j.lang } : {}), ...(j.genre ? { genre: j.genre } : {}),
    ...(j.topic ? { aud: j.aud, topic: j.topic, age: j.age } : {}) };
  await upd(secret, id, patch);
  const b = { id, ...patch };
  if (owner) {
    const m = await say(owner, bookText(b), buttons(b)).catch(() => null);
    if (m?.message_id) await upd(secret, id, { tg: { q: m.message_id } });
  }
  return `book ${id}`;
}

// ---------- open libraries ----------
const UA = { 'User-Agent': 'LivingMuslimLibrarian/1.0 (+https://living-muslim.app)' };
const getJson = async (u, ms = 15000) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${new URL(u).host} ${r.status}`); return r.json(); };

async function fromGutenberg(q) {
  const j = await getJson(`https://gutendex.com/books/?search=${encodeURIComponent(q)}`);
  return (j.results || []).filter((b) => b.copyright === false).slice(0, 8).map((b) => {
    const f = b.formats || {};
    const epub = Object.entries(f).find(([k]) => k.startsWith('application/epub'))?.[1];
    const txt = Object.entries(f).find(([k, v]) => k.startsWith('text/plain') && !String(v).endsWith('.zip'))?.[1];
    return { key: `gut:${b.id}`, from: 'Project Gutenberg', title: b.title, author: (b.authors || []).map((a) => `${a.name}${a.death_year ? ` (ум. ${a.death_year})` : ''}`).join(', '),
      lang: (b.languages || [])[0] || 'en', link: `https://www.gutenberg.org/ebooks/${b.id}`, dl: epub ? { url: epub, kind: 'epub' } : txt ? { url: txt, kind: 'txt' } : null, why: 'Project Gutenberg: public domain' };
  }).filter((x) => x.dl);
}
async function fromOpenLibrary(q, lang) {
  const j = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&ebook_access=public&has_fulltext=true&limit=10&fields=key,title,author_name,first_publish_year,ia,language,ebook_access${lang ? `&language=${lang === 'ru' ? 'rus' : lang === 'en' ? 'eng' : ''}` : ''}`);
  return (j.docs || []).filter((d) => d.ebook_access === 'public' && d.ia?.length).slice(0, 8).map((d) => ({
    key: `ia:${d.ia[0]}`, from: 'Internet Archive', ia: d.ia[0], title: d.title, author: (d.author_name || []).slice(0, 2).join(', '), year: d.first_publish_year,
    lang: (d.language || [])[0] || '', link: `https://archive.org/details/${d.ia[0]}`, why: 'Open Library: public domain («public»)',
  }));
}
async function fromWikisource(q) {
  const j = await getJson(`https://ru.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=8&srnamespace=0&format=json&origin=*`);
  return (j.query?.search || []).filter((s) => !/\//.test(s.title)).slice(0, 6).map((s) => ({
    key: `ws:${s.title}`, from: 'Викитека', title: s.title, author: '', lang: 'ru', snippet: clip(String(s.snippet || '').replace(/<[^>]+>/g, ''), 200),
    link: `https://ru.wikisource.org/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}`,
    dl: { url: `https://ws-export.wmcloud.org/?format=epub&lang=ru&page=${encodeURIComponent(s.title)}`, kind: 'epub' }, why: 'Викитека: свободный текст (общественное достояние)',
  }));
}
/** A file of an Internet Archive item that a reader opens: EPUB, else PDF (never the encrypted/lending ones). */
async function iaFile(id) {
  const j = await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  if (/lending|inlibrary|printdisabled/i.test(JSON.stringify(j.metadata?.collection || ''))) return null;
  const fs = (j.files || []).filter((f) => !/_encrypted|_lcp|\.acsm$/i.test(f.name));
  const pick = fs.find((f) => /\.epub$/i.test(f.name)) || fs.find((f) => /\.pdf$/i.test(f.name) && !/_text\.pdf$/i.test(f.name)) || fs.find((f) => /_djvu\.txt$/i.test(f.name));
  if (!pick) return null;
  const kind = /\.epub$/i.test(pick.name) ? 'epub' : /\.pdf$/i.test(pick.name) ? 'pdf' : 'txt';
  return { url: `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(pick.name)}`, kind, size: Number(pick.size) || 0 };
}
async function download(dl) {
  const r = await fetch(dl.url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`download ${r.status}`);
  const len = Number(r.headers.get('content-length') || 0);
  if (len > MAX_LIB) throw new Error('big');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_LIB) throw new Error('big');
  if (buf.length < 800) throw new Error('empty');
  return buf;
}

const PICK_TOOL = {
  name: 'pick_books',
  description: 'The books you put on the shelf, best first.',
  input_schema: {
    type: 'object',
    properties: {
      books: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'The key of the candidate, exactly as given.' },
            title: { type: 'string', description: 'A clean title (its own language).' },
            author: { type: 'string' },
            genre: { type: 'string', enum: ['islam', 'self', 'biz', 'tech', 'fiction'] },
            about: { type: 'string', description: 'One or two short lines in Russian: what it is about and why it fits.' },
            ...SORT_PROPS,
          },
          required: ['key', 'title', 'author', 'genre', 'about', 'aud', 'topic'],
        },
      },
      say: { type: 'string', description: 'One short sentence in Russian for Ильгиз: what you found or why nothing fitted.' },
    },
    required: ['books', 'say'],
  },
};

/** Search the open libraries for q and put up to n fitting books on the shelf. trust: ask → they wait; report/self → «Для всех». */
export async function findBooks(secret, client, { q, n = 3, src = 'ask', task = '', lang = '' } = {}) {
  const D = await data(secret);
  const cfg = D?.cfg || {};
  const libs = { gut: true, ol: true, ws: true, ...(cfg.libs || {}) };
  const tries = [libs.gut && fromGutenberg(q), libs.ol && fromOpenLibrary(q, lang), libs.ws && fromWikisource(q)].filter(Boolean);
  const got = await Promise.allSettled(tries);
  const errs = got.filter((x) => x.status === 'rejected').map((x) => clip(x.reason?.message, 60));
  const have = new Set((D?.have || []).map((h) => h.t));
  const cands = got.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])).filter((c) => !have.has(String(c.title).toLowerCase())).slice(0, 24);
  if (!cands.length) return { books: [], say: errs.length ? `Библиотеки не ответили: ${errs.join('; ')}` : `По «${q}» ничего свободного не нашёл.` };
  if (!client) return { books: [], say: 'Нет ключа Claude' };
  const list = cands.map((c) => `- key: ${c.key} | ${c.from} | «${clip(c.title, 140)}» | ${clip(c.author, 100) || 'автор не указан'}${c.year ? ` | ${c.year}` : ''}${c.lang ? ` | ${c.lang}` : ''}${c.snippet ? ` | ${c.snippet}` : ''}`).join('\n');
  const never = (cfg.never || []).length ? `\nНикогда не бери (правило Ильгиза): ${cfg.never.join('; ')}` : '';
  const r = await askTool(client, { task: 'kutubi.find', model: HAIKU, max_tokens: 1500, system: VOICE, tools: [PICK_TOOL], messages: [{ role: 'user', content: `Ильгиз asks for books about: «${clip(q, 300)}». Pick at most ${n} from these free (public domain) candidates that really fit the request and are useful to Muslims. Skip duplicates, single chapters, dictionaries, catalogues, and anything against Islamic belief or morals (unless it is a known classic Muslims study critically and Ильгиз asked for it). It is fine to pick fewer or none.${never}\n${list}` }] }, 'pick_books');
  logUsage('kutubi-find', HAIKU, r.usage);
  const out = r.content.find((c) => c.type === 'tool_use')?.input || {};
  const byKey = new Map(cands.map((c) => [c.key, c]));
  const trust = cfg.trust?.lib || 'report';
  const books = [];
  for (const p of (Array.isArray(out.books) ? out.books : []).slice(0, n)) {
    const c = byKey.get(p.key);
    if (!c) continue;
    try {
      const dl = c.dl || (c.ia ? await iaFile(c.ia) : null);
      if (!dl) continue;
      if (dl.size && dl.size > MAX_LIB) continue;
      const buf = await download(dl);
      const name = `${clip(p.title || c.title, 80)}.${dl.kind}`;
      const url = await keep(name, buf, dl.kind);
      const ok = trust !== 'ask';
      const row = { src, title: clip(p.title || c.title, 200), author: clip(p.author || c.author, 160), year: c.year || null, lang: ['ru', 'en', 'ar'].includes(c.lang) ? c.lang : c.lang === 'rus' ? 'ru' : c.lang === 'eng' ? 'en' : 'other',
        genre: p.genre, about: clip(p.about, 400), lic: 'free', lic_why: c.why, shelf: ok ? 'all' : 'none', status: ok ? 'ok' : 'wait', ...sortOf(p),
        file: { url, name, kind: dl.kind, size: buf.length, src: dl.url }, link: c.link, k: c.key, task: clip(task || q, 160) };
      const ids = (await srv(secret, { add: [row] }))?.ids || [];
      if (ids[0]) books.push({ id: ids[0], ...row });
    } catch (e) { errs.push(`${clip(c.title, 40)}: ${clip(e?.message, 40)}`); }
  }
  return { books, say: clip(out.say, 300), errs };
}

// ---------- the webhook ----------
const LIB_SAY = (b) => `• <b>${esc(b.title)}</b>${b.author ? ` — ${esc(b.author)}` : ''}${b.status === 'ok' ? ' ✓ на полке для всех' : ' (ждёт тебя)'}`;
async function onCallback(secret, client, D, cq) {
  const owner = D.tg?.owner?.chat;
  const [tag, act, raw] = String(cq.data || '').split('|');
  if (tag !== 'kb') return 'cb?';
  if (String(cq.from?.id) !== String(owner)) { await tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Это может только владелец.' }).catch(() => {}); return 'cb not owner'; }
  const done = async (text, line) => {
    await tg('answerCallbackQuery', { callback_query_id: cq.id, text }).catch(() => {});
    if (cq.message) await tg('editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: `${cq.message.text || ''}\n\n${line}`.slice(0, 4000), link_preview_options: { is_disabled: true } }).catch(() => {});
  };
  // a chat where the bot was added: read books from it or not
  if (act === 'chon' || act === 'choff') {
    const c = D.tg?.chats?.[raw];
    if (!c) return done('Не нашёл этот чат', '');
    await srv(secret, { tg: { chats: { [raw]: { ...c, on: act === 'chon' } } } });
    return done(act === 'chon' ? 'Читаю книги отсюда' : 'Не читаю', act === 'chon' ? '✓ Читаю новые книги из этого чата. Выключить можно в Штабе → Кутуби → Источники.' : '✕ Книги отсюда не беру.');
  }
  const id = Number(raw);
  const b = await rpc('lm_kutubi_book', { p_secret: secret, p_id: id });
  if (!b) return done('Книги уже нет', '');
  if (act === 'mine') { await upd(secret, id, { status: 'ok', shelf: 'mine' }); return done('Только тебе', '✓ На твоей полке «Книги» (видишь только ты). Открой: living-muslim.app/books'); }
  if (act === 'all' && b.lic === 'free') { await upd(secret, id, { status: 'ok', shelf: 'all' }); return done('Для всех', '✓ На полке для всех: «Книги» → «Библиотека Living Muslim».'); }
  if (act === 'perm' && b.lic !== 'pirate') { await upd(secret, id, { status: 'ok', shelf: 'all', lic: 'perm', lic_why: 'Ильгиз: есть разрешение издателя' }); return done('Для всех', '✓ Ты подтвердил разрешение. На полке для всех.'); }
  if (act === 'off') { await upd(secret, id, { status: 'off', shelf: 'none' }); return done('Отклонил', '✕ Отклонено.'); }
  if (act === 'find') {
    await done('Ищу…', '🔎 Ищу свободный вариант в открытых библиотеках…');
    const r = await findBooks(secret, client, { q: [b.title, b.author].filter(Boolean).join(' '), n: 2, src: 'ask', task: `свободный вариант «${b.title}»` }).catch((e) => ({ books: [], say: clip(e?.message, 120) }));
    await say(owner, r.books.length ? `Нашёл:\n${r.books.map(LIB_SAY).join('\n')}` : `Свободного варианта «${esc(b.title)}» не нашёл. ${esc(r.say || '')}`).catch(() => {});
    return 'find';
  }
  return done('Нельзя', 'Это действие для этой книги недоступно.');
}

/** POST /api/push-tick?tg=kutubi from Telegram. Always answers 200 (Telegram would repeat the update otherwise). */
export async function kutubiHook(req, secret, client, { paused = false, stranger = null } = {}) {
  if (!secret || req.headers['x-telegram-bot-api-secret-token'] !== hookSecret(secret)) return 'auth';
  const u = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const D = await data(secret);
  if (!D) return 'nosql';
  const owner = D.tg?.owner?.chat;
  const cfg = D.cfg || {};
  if (u.callback_query) return onCallback(secret, client, D, u.callback_query);
  // the bot was added to (or removed from) a group or a channel
  if (u.my_chat_member) {
    const m = u.my_chat_member;
    const c = m.chat;
    if (c.type === 'private') return 'private member';
    const inNow = ['member', 'administrator', 'creator'].includes(m.new_chat_member?.status);
    const old = D.tg?.chats?.[String(c.id)];
    await srv(secret, { tg: { chats: { [String(c.id)]: { title: c.title || '', type: c.type, on: inNow ? Boolean(old?.on) : false, gone: !inNow, at: new Date().toISOString() } } } });
    if (inNow && !old?.on && owner) await say(owner, `Меня добавили в «${esc(c.title || 'чат')}». Брать отсюда новые книги?`, [[{ text: 'Да, читать книги', callback_data: `kb|chon|${c.id}` }, { text: 'Нет', callback_data: `kb|choff|${c.id}` }]]).catch(() => {});
    return inNow ? 'added' : 'removed';
  }
  const msg = u.message || u.channel_post;
  if (!msg) return 'skip';
  const chat = msg.chat;
  const text = String(msg.text || '').trim();
  // linking the owner: /start <code> from the link in the room
  if (chat.type === 'private' && /^\/start\b/.test(text)) {
    const code = text.split(/\s+/)[1] || '';
    const fresh = D.tg?.code_at && Date.now() - Date.parse(D.tg.code_at) < 2 * 86400000;
    if (code && code === D.tg?.code && fresh) {
      await srv(secret, { tg: { owner: { chat: chat.id, name: [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' '), at: new Date().toISOString() }, code: '' } });
      await say(chat.id, 'Ассаляму алейкум, Ильгиз! Я Кутуби, библиотекарь Living Muslim 📚\n\nЧто я умею:\n• Пришли или перешли мне книгу (PDF, EPUB, TXT до 20 МБ). Я проверю права и спрошу, куда её поставить.\n• Добавь меня в свой канал или группу с книгами. Я спрошу, брать ли оттуда новые книги.\n• Напиши, какие книги найти, например «книги про сиру». Я поищу в открытых библиотеках.');
      return 'linked';
    }
    if (String(chat.id) === String(owner)) { await say(chat.id, 'Мы уже знакомы 🙂 Пришли книгу или напиши, что найти.'); return 'hi'; }
    if (stranger) return stranger(msg);
    await say(chat.id, 'Ассаляму алейкум! Это бот приложения Living Muslim: living-muslim.app');
    return 'stranger';
  }
  // Not the owner: the bot's other job is reminders (api/_remind_tg.js), it answers also while Кутуби is on a pause.
  if (chat.type === 'private' && String(chat.id) !== String(owner) && stranger) return stranger(msg);
  if (!cfg.hired || cfg.off || paused) { if (String(chat.id) === String(owner) && chat.type === 'private') await say(chat.id, 'Я сейчас на паузе. Включить можно в Штабе → Команда → Кутуби.').catch(() => {}); return 'off'; }
  const from = { chat: chat.id, title: chat.title || '', msg: msg.message_id, caption: msg.caption || '', fwd: msg.forward_origin?.chat?.title || msg.forward_origin?.sender_user?.first_name || msg.forward_from_chat?.title || '' };
  // the owner's own chat with the bot
  if (chat.type === 'private') {
    if (String(chat.id) !== String(owner)) { await say(chat.id, 'Ассаляму алейкум! Это бот приложения Living Muslim: living-muslim.app'); return 'stranger'; }
    if (msg.document) return intake(secret, client, D, msg.document, from);
    if (text && !text.startsWith('/')) {
      await say(owner, `🔎 Ищу в открытых библиотеках: «${esc(clip(text, 120))}»…`).catch(() => {});
      const r = await findBooks(secret, client, { q: clip(text, 200), n: 3, src: 'ask' }).catch((e) => ({ books: [], say: e?.budget ? 'Мой бюджет на сегодня кончился, вернусь завтра или когда разрешишь у Хазина.' : clip(e?.message, 150) }));
      await say(owner, r.books.length ? `${esc(r.say || 'Нашёл:')}\n${r.books.map(LIB_SAY).join('\n')}\n\nВсе книги: Штаб → Кутуби.` : esc(r.say || 'Ничего свободного не нашёл.'));
      return `ask ${r.books.length}`;
    }
    if (msg.photo || msg.video || msg.audio || msg.voice) { await say(owner, 'Пока беру только файлы книг: PDF, EPUB, TXT.'); return 'media'; }
    return 'skip';
  }
  // a group or a channel: only the ones the owner turned on
  const c = D.tg?.chats?.[String(chat.id)];
  if (!c) {
    // the bot was there before Кутуби was hired (no «added» update): ask once
    await srv(secret, { tg: { chats: { [String(chat.id)]: { title: chat.title || '', type: chat.type, on: false, at: new Date().toISOString() } } } });
    if (owner && msg.document) await say(owner, `В «${esc(chat.title || 'чат')}» пришла книга. Брать новые книги из этого чата?`, [[{ text: 'Да, читать книги', callback_data: `kb|chon|${chat.id}` }, { text: 'Нет', callback_data: `kb|choff|${chat.id}` }]]).catch(() => {});
    return 'new chat';
  }
  if (!c.on || !msg.document) return 'skip';
  return intake(secret, client, D, msg.document, from);
}

// ---------- «Разложить по полкам»: clean titles made of file names, «для кого», the theme ----------
const SORT_TOOL = {
  name: 'sort_books',
  description: 'Every book of the list with a clean title and author, a short description, for whom and the theme.',
  input_schema: {
    type: 'object',
    properties: {
      books: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            title: { type: 'string', description: 'A clean title as a reader would write it: no file extension, no underscores, no «(1)», no «2_я_версия», normal capitalisation (not ALL CAPS), keep the real words. The same title if it is already clean.' },
            author: { type: 'string', description: 'A clean author: «Имя Фамилия», «…, пер. …» if the translator is known. Drop notes like «переводчик неизвестен», «PDF загружен …», «автор не указан», «(translator unknown)». Empty if unknown.' },
            about: { type: 'string', description: 'Only when the book has no description: one short line in Russian, what it is about. Leave out otherwise.' },
            ...SORT_PROPS,
          },
          required: ['id', 'title', 'author', 'aud', 'topic'],
        },
      },
    },
    required: ['books'],
  },
};
/** Sorts the books not sorted yet (all = every book the owner has not checked). Returns how many. */
// Small batches: 15 books at once did not fit the answer (out = max_tokens) and nothing was sorted (09.12).
const SORT_BATCH = 6;
/** Sorts up to `max` books (all by default); returns { n: sorted now, left: still unsorted }. */
export async function sortBooks(secret, client, { all = false, max = 200 } = {}) {
  if (!client) throw new Error('noai');
  const full = (await rpc('lm_kutubi_list', { p_secret: secret, p_all: all })) || [];
  const list = full.slice(0, max);
  let n = 0;
  let last = '';
  for (let i = 0; i < list.length; i += SORT_BATCH) {
    const part = list.slice(i, i + SORT_BATCH);
    const lines = part.map((b) => `id ${b.id}: «${b.title}»${b.author ? ` — ${b.author}` : ''}${b.about ? `. ${clip(b.about, 160)}` : ''}${b.name && b.name !== b.title ? ` [file: ${clip(b.name, 80)}]` : ''}`).join('\n');
    const r = await askTool(client, { task: 'kutubi.check', model: HAIKU, max_tokens: 4000, system: VOICE, tools: [SORT_TOOL], messages: [{ role: 'user', content: `Sort these books of the app's library for the shelves «Для кого» and «Тема». Most books are for everyone. A book about women's rulings is for sisters; about intimate life is for spouses (18+). Clean titles that look like file names.\n${lines}` }] }, 'sort_books');
    logUsage('kutubi-sort', HAIKU, r.usage);
    const out = r.content.find((c) => c.type === 'tool_use')?.input?.books || [];
    const ids = new Set(part.map((b) => b.id));
    const upds = out.filter((x) => ids.has(Number(x.id))).map((x) => {
      const old = part.find((b) => b.id === Number(x.id));
      const title = clip(x.title, 200) || old.title;
      return { id: Number(x.id), patch: { title, author: clip(x.author, 160), ...(clip(x.about, 400) ? { about: clip(x.about, 400) } : {}), ...sortOf(x) } };
    });
    if (r.stop_reason === 'max_tokens') console.log('[kutubi] sort: answer cut, got', upds.length, 'of', part.length);
    if (upds.length) await srv(secret, { upd: upds });
    n += upds.length;
    if (upds.length) last = upds[upds.length - 1].patch.title;
  }
  return { n, left: Math.max(0, full.length - n), last };
}

// ---------- the minute cron: the owner's search tasks ----------
export async function kutubiCron(secret, client, { paused = false } = {}) {
  const D = await data(secret).catch(() => null);
  const cfg = D?.cfg || {};
  if (!D || !cfg.hired) return 'off';
  if (cfg.off || paused) return 'paused';
  const a = amsterdam();
  // a book that came without a theme (an older book, an AI error) is sorted within half an hour
  if (a.mm % 30 === 17 && client) {
    const n = (await sortBooks(secret, client, { max: 12 }).catch(() => null))?.n || 0;
    if (n) return `sorted ${n}`;
  }
  if (a.hh !== 9 || a.mm % 10 !== 3) return 'ok';
  const ran = D.st?.ran || {};
  const due = (cfg.tasks || []).filter((t) => t.on !== false && t.t && (t.dow == null || Number(t.dow) === a.dow) && ran[t.id] !== a.day);
  const t = due[0];
  if (!t) return 'ok';
  await srv(secret, { st: { ran: { ...ran, [t.id]: a.day } } });
  const r = await findBooks(secret, client, { q: t.t, n: Math.min(Math.max(Number(t.n) || 3, 1), 5), src: 'lib', task: t.t, lang: t.lang || '' }).catch((e) => ({ books: [], say: clip(e?.message, 150), err: true }));
  await srv(secret, { st: { last: new Date().toISOString(), last_say: r.say || '', last_n: r.books.length, error: r.err ? r.say : null } });
  if (r.books.length) {
    const wait = r.books.filter((b) => b.status === 'wait').length;
    await notify(secret, 'Кутуби', `По теме «${clip(t.t, 60)}» ${wait ? `нашёл ${r.books.length} книг, ждут тебя: ${wait}` : `поставил на полку для всех ${r.books.length} свободных книг`}.`, { url: ROOM, agent: 'kutubi', kind: wait ? 'ask' : 'info' }).catch(() => {});
    if (D.tg?.owner?.chat) await say(D.tg.owner.chat, `📚 Задача «${esc(clip(t.t, 80))}»:\n${r.books.map(LIB_SAY).join('\n')}`).catch(() => {});
  }
  return `task ${t.id}: ${r.books.length}`;
}

// ---------- the owner (api/ask.js op 'kutubi') ----------
export async function kutubiOwner(res, b, token, client, secret) {
  const owner = await rpc('lm_is_admin', {}, token).catch(() => false);
  if (!owner) return res.status(403).json({ error: 'owner' });
  if (!secret) return res.status(400).json({ error: 'nosecret' });
  try {
    if (b.act === 'link') return res.status(200).json(await tgLink(secret));
    if (b.act === 'hook') return res.status(200).json(await tgHookInfo(secret));
    if (b.act === 'find') {
      const q = clip(b.q, 300);
      if (!q) return res.status(400).json({ error: 'q' });
      return res.status(200).json(await findBooks(secret, client, { q, n: Math.min(Math.max(Number(b.n) || 3, 1), 5), src: 'ask' }));
    }
    if (b.act === 'sort') return res.status(200).json(await sortBooks(secret, client, { all: Boolean(b.all), max: Math.min(Math.max(Number(b.max) || SORT_BATCH, 1), 24) }));
    if (b.act === 'task') {
      const D = await data(secret);
      const t = (D?.cfg?.tasks || []).find((x) => x.id === b.id);
      if (!t) return res.status(400).json({ error: 'task' });
      const r = await findBooks(secret, client, { q: t.t, n: Math.min(Math.max(Number(t.n) || 3, 1), 5), src: 'lib', task: t.t, lang: t.lang || '' });
      await srv(secret, { st: { last: new Date().toISOString(), last_say: r.say || '', last_n: r.books.length } });
      return res.status(200).json(r);
    }
    return res.status(400).json({ error: 'act' });
  } catch (e) {
    if (e?.budget || e?.paused) return res.status(423).json({ error: 'budget', text: String(e.message).replace(/^budget: |^paused: /, '') });
    return res.status(500).json({ error: String(e?.message || e).slice(0, 300) });
  }
}
