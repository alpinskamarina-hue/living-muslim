// «Хадиджа на связи»: the line of the live talk (src/live.ts ↔ here ↔ a voice model of Vercel AI Gateway).
// The phone opens a WebSocket, says who it is in the first message, then sends the microphone as bare PCM16 24 kHz and gets
// her voice the same way; words, tool calls and states go as JSON. The voice key and the instructions stay on the server.
// Nothing is stored: neither the sound nor the text. Who may talk, what she is told and the models: api/_live.js.
import http from 'node:http';
import { WebSocketServer } from 'ws';
import { line } from './_live.js';

const server = http.createServer((_req, res) => { res.statusCode = 426; res.setHeader('Cache-Control', 'no-store'); res.end('WebSocket only'); });
const wss = new WebSocketServer({ server, maxPayload: 256 * 1024 });
wss.on('connection', (ws, req) => { line(ws, req).catch((e) => { console.error('[live]', String(e?.message || e).slice(0, 300)); try { ws.close(1011, 'busy'); } catch { /* gone */ } }); });
export default server;
