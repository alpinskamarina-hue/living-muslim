// YouTube metadata without an API key: playlist items, single video info, and (for curation) playlist search.
import { HEADERS, initialData, walk, text, playlist, video, search } from './_ytdata.js';

// The live stream from the Haram right now. The broadcaster's handle first, then a search among live videos.
const LIVE = {
  // ids: the official stream seen last (10.12.2026); channels: the official broadcasters, whose /live page gives today's stream.
  makkah: { ids: ['IsJTAdC3-Jw'], channels: ['UCos52azQNBgW63_9uDJoPDA'], handles: ['@SaudiQuranTv', '@saudiqurantv'], q: 'makkah live قناة القرآن الكريم بث مباشر', must: /mak|مك|قرآن|quran|haram|حرم/i },
  madinah: { ids: [], channels: ['UCROKYPep-UuODNwyipe6JMw'], handles: ['@SaudiSunnahTv', '@saudisunnahtv'], q: 'madinah live قناة السنة النبوية بث مباشر', must: /mad|med|مدين|سنة|sunnah|nabawi|نبوي/i },
};
async function live(place) {
  const c = LIVE[place] || LIVE.makkah;
  // The stream Nasim chose first; if it ended, the same channel's current live.
  // A stream page without «isLiveNow:true» is over, private or removed (10.12.2026: both saved streams had
  // become «Private video», and the old check kept showing them). Only a stream YouTube calls live now is kept.
  const liveNow = (html) => /"isLiveNow":true/.test(html);
  const canonical = (html) => html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/)?.[1];
  for (const v of c.ids || []) {
    try {
      const html = await (await fetch(`https://www.youtube.com/watch?v=${v}`, { headers: HEADERS })).text();
      if (liveNow(html)) return { id: v, via: 'chosen' };
    } catch { /* YouTube unreachable: try the channel pages below */ }
  }
  // The broadcaster's own channel: its /live page redirects to whatever it streams right now.
  for (const ch of c.channels || []) {
    try {
      const html = await (await fetch(`https://www.youtube.com/channel/${ch}/live`, { headers: HEADERS })).text();
      const id = canonical(html);
      if (id && liveNow(html)) return { id, via: 'channel' };
    } catch { /* try the next one */ }
  }
  for (const h of c.handles) {
    try {
      const r = await fetch(`https://www.youtube.com/${h}/live`, { headers: HEADERS });
      const html = await r.text();
      const id = canonical(html);
      if (id && liveNow(html)) return { id, via: h };
    } catch { /* try the next one */ }
  }
  const d = await initialData(`https://www.youtube.com/results?search_query=${encodeURIComponent(c.q)}&sp=EgJAAQ%253D%253D`);
  let found = null;
  walk(d, (o) => {
    const v = o.videoRenderer;
    if (found || !v?.videoId) return;
    const t = text(v.title) + ' ' + text(v.ownerText);
    if (c.must.test(t)) found = { id: v.videoId, title: text(v.title), channel: text(v.ownerText), via: 'search' };
  });
  if (!found) throw new Error('no live');
  return found;
}

export default async function handler(req, res) {
  const { list, v, q, k, live: place } = req.query;
  try {
    if (place) { res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600'); return res.json(await live(String(place))); }
    if (list) { res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=86400'); return res.json(await playlist(String(list))); }
    if (v) { res.setHeader('Cache-Control', 's-maxage=86400'); return res.json(await video(String(v))); }
    if (q && k && k === process.env.YT_SEARCH_KEY) return res.json(await search(String(q)));
    res.status(400).json({ error: 'list, v or q required' });
  } catch (e) {
    res.status(502).json({ error: String(e.message || e) });
  }
}
