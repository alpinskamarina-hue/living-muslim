// A stand-in for Cloudflare Realtime SFU in tests: the same HTTP API over real WebRTC, inside one Chromium page that passes the
// tracks on. Enough for tests/e2e-lessons.cjs; the real service is checked with real keys.
const http = require('http');
module.exports = async function sfu(browser, port) {
  const page = await (await browser.newContext()).newPage();
  page.on('pageerror', (e) => console.error('SFU', e.message));
  await page.goto('about:blank');
  await page.evaluate(() => {
    const S = new Map(); let n = 0; window.S = S; const ctx = new AudioContext();
    // Chromium passes a received picture on as it is, but a received voice only through an AudioContext
    const pass = (t) => { if (t.kind !== 'audio') return t; const st = new MediaStream([t]), a = new Audio(); a.srcObject = st; a.muted = true; void a.play(); const d = ctx.createMediaStreamDestination(); ctx.createMediaStreamSource(st).connect(d); return d.stream.getAudioTracks()[0]; };
    const ice = (pc) => pc.iceGatheringState === 'complete' ? null : new Promise((r) => { const t = setTimeout(r, 2000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
    window.sfu = async (path, body) => {
      const [, , sid, a, b] = path.split('/'); // /sessions/<id>/tracks/new
      if (sid === 'new') { const id = `sess${++n}`, pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle' }); S.set(id, { pc, out: new Map(), mids: new Map() }); pc.ontrack = (e) => S.get(id).mids.set(e.transceiver.mid, e.track); return { sessionId: id }; }
      const s = S.get(sid); if (!s) return { errorCode: 'session_error', status: 410 };
      const { pc } = s;
      if (a === 'renegotiate') { await pc.setRemoteDescription(body.sessionDescription); return {}; }
      if (b === 'close') { for (const t of body.tracks) { const x = pc.getTransceivers().find((y) => y.mid === t.mid); if (x?.sender.track) void x.sender.replaceTrack(null); } return { tracks: body.tracks, requiresImmediateRenegotiation: false }; }
      if (body.tracks[0].location === 'local') {
        await pc.setRemoteDescription(body.sessionDescription); await pc.setLocalDescription(await pc.createAnswer()); await ice(pc);
        for (const t of body.tracks) s.out.set(t.trackName, pass(pc.getTransceivers().find((y) => y.mid === t.mid).receiver.track));
        return { sessionDescription: { type: 'answer', sdp: pc.localDescription.sdp }, tracks: body.tracks, requiresImmediateRenegotiation: false };
      }
      const made = body.tracks.map((t) => { const tr = S.get(t.sessionId)?.out.get(t.trackName); return tr ? { t, x: pc.addTransceiver(tr, { direction: 'sendonly' }) } : { t }; });
      if (!made.some((m) => m.x)) return { tracks: made.map((m) => ({ ...m.t, errorCode: 'not_found' })), requiresImmediateRenegotiation: false };
      await pc.setLocalDescription(await pc.createOffer()); await ice(pc);
      return { sessionDescription: { type: 'offer', sdp: pc.localDescription.sdp }, requiresImmediateRenegotiation: true, tracks: made.map((m) => (m.x ? { ...m.t, mid: m.x.mid } : { ...m.t, errorCode: 'not_found' })) };
    };
  });
  const srv = http.createServer((q, r) => {
    let b = ''; q.on('data', (c) => { b += c; }); q.on('end', async () => {
      const path = q.url.replace(/^\/[^/]+/, '');
      const j = await page.evaluate(([p, x]) => window.sfu(p, x), [path, b ? JSON.parse(b) : null]).catch((e) => ({ errorCode: e.message }));
      if (j.errorCode) console.error('SFU', path, j.errorCode);
      r.writeHead(j.status || (j.errorCode ? 400 : 200), { 'content-type': 'application/json' }); r.end(JSON.stringify(j));
    });
  }).listen(port);
  return { page, close: () => srv.close(), kill: () => page.evaluate(() => { for (const s of window.S.values()) s.pc.close(); window.S.clear(); }) };
};
