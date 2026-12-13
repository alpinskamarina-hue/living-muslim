// Никах (13.12.2026): «Подтвердить фото селфи». The person takes a selfie right now; the model looks at it next to the
// photo of the profile and says whether it is the same person. Only the verdict is kept (nikah_profiles.selfie_ok, the
// badge «фото ✓» on the card); the selfie itself is not stored. Server: supabase/nikah-app.sql (lm_nikah_selfie_pic/set).
import { HAIKU, logUsage } from './_route.js';

const MAX_B64 = 2_000_000;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

/** b: { me: {uid, token}, image: base64, type: 'image/jpeg' } → { ok: boolean, verdict: 'yes'|'no'|'unsure'|'nopic' } */
export async function nkSelfie(res, b, client, secret, rpc) {
  const me = b.me || {};
  const uid = str(me.uid, 40), token = str(me.token, 120);
  if (!/^[0-9a-f-]{36}$/.test(uid) || !token) return res.status(400).json({ error: 'me' });
  const img = str(b.image, MAX_B64 + 10);
  const type = ['image/jpeg', 'image/png', 'image/webp'].includes(b.type) ? b.type : 'image/jpeg';
  if (!img || img.length > MAX_B64 || !/^[A-Za-z0-9+/=]+$/.test(img.slice(0, 200))) return res.status(400).json({ error: 'image' });
  const pic = await rpc('lm_nikah_selfie_pic', { p_uid: uid, p_token: token }).catch(() => null);
  const m = typeof pic?.body === 'string' ? pic.body.match(/^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m) return res.status(200).json({ ok: false, verdict: 'nopic' });
  let verdict = 'unsure';
  try {
    const r = await client.messages.create({
      model: HAIKU, max_tokens: 5,
      system: 'You compare two photos for an identity check in a Muslim marriage service. The first is the profile photo, the second a selfie taken just now. Answer with one word only: yes (clearly the same person), no (clearly different people, or one is not a real photo of a person), unsure.',
      messages: [{ role: 'user', content: [
        { type: 'text', text: 'Profile photo:' }, { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
        { type: 'text', text: 'Selfie now:' }, { type: 'image', source: { type: 'base64', media_type: type, data: img } },
        { type: 'text', text: 'Same person? One word: yes, no or unsure.' },
      ] }],
    });
    logUsage('nkselfie', HAIKU, r.usage);
    const t = (r.content?.[0]?.text || '').trim().toLowerCase();
    verdict = /^yes/.test(t) ? 'yes' : /^no/.test(t) ? 'no' : 'unsure';
  } catch (e) {
    return res.status(502).json({ error: 'ai', text: String(e?.message || e).slice(0, 120) });
  }
  const ok = verdict === 'yes';
  await rpc('lm_nikah_selfie_set', { p_uid: uid, p_token: token, p_secret: secret, p_ok: ok }).catch(() => null);
  return res.status(200).json({ ok, verdict });
}
