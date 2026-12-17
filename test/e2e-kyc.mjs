// Browser end-to-end for maps/location with a STUBBED Leaflet (no network here). Verifies client wiring only, not real tiles.
// (was: realtime) The Durable Object is replaced by a tiny in-process WebSocket hub
// (same tags/broadcast rules as the real Hub class), so this checks client + Worker wiring.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { makeDB } from './d1shim.mjs';
import worker, { Hub } from '../dist/worker.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const socks = []; let pendingConnect = null;
const state = { acceptWebSocket(ws, tags) { socks.push({ ws, tags }); }, getWebSockets: tag => socks.filter(s => s.tags.includes(tag)).map(s => s.ws), setWebSocketAutoResponse() {} };
const hub = new Hub(state);
const env = { DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003',
  HUB: { idFromName: n => n, get: () => ({ fetch: async (a, b) => {
    if (a instanceof Request) { pendingConnect = new URL(a.url); return new Response('connected'); }
    hub.broadcast(JSON.parse(b.body)); return new Response('ok');
  } }) } };
const frame = txt => { const b = Buffer.from(txt); return Buffer.concat([Buffer.from([0x81, b.length]), b]); };
const srv = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8793' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
});
srv.on('upgrade', async (req, socket) => {
  pendingConnect = null;
  const r = await worker.fetch(new Request('http://localhost:8793' + req.url, { headers: req.headers }), env);
  if (!pendingConnect) { socket.end(`HTTP/1.1 ${r.status} X\r\n\r\n`); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const ws = { send: m => socket.write(frame(m)), close: () => socket.end() };
  const tags = ['u:' + pendingConnect.searchParams.get('uid')]; if (pendingConnect.searchParams.get('c') === '1') tags.push('courier');
  state.acceptWebSocket(ws, tags);
  socket.on('data', d => { if ((d[0] & 0x0f) === 0x8) socket.end(); });   // client frames are only pings; answer close
  socket.on('error', () => {});
}).listen(8793);
import { writeFileSync } from 'node:fs';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'); writeFileSync('/tmp/claude-0/-home-claude/7c7a3f95-8532-54ba-a419-345a1962ca69/scratchpad/px.png', PNG);
const IMG = '/tmp/claude-0/-home-claude/7c7a3f95-8532-54ba-a419-345a1962ca69/scratchpad/px.png';
const b = await chromium.launch(); const errs = [];
const ok = (v, m) => { console.log(v ? 'ok  ' : 'FAIL', m); if (!v) process.exitCode = 1; };
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8793/'); return p; };
async function login(p, phone, name) { await p.fill('#ph', phone); await p.click('[data-a=sendCode]'); await p.waitForSelector('#cd'); await p.fill('#cd', (await p.innerText('.warn b')).trim()); if (await p.$('#nm')) await p.fill('#nm', name); await p.click('[data-a=verify]'); await p.waitForSelector('nav'); }
const ap = await mk(), ad = await mk();
await login(ap, '01011111111', 'متقدم'); await login(ad, '01000000003', 'إدارة');
await ap.click('[data-a=tab][data-v=me]'); await ap.selectOption('#vh', 'موتوسيكل'); ok(await ap.isVisible('#k_license'), 'license upload appears for motorcycle');
await ap.click('[data-a=register]'); ok(/الرقم القومي/.test(await ap.innerText('.toast, #toast, body')), 'blocked client-side without national id');
await ap.fill('#nid', '29001010100013');
for (const k of ['id_front', 'id_back', 'selfie', 'license']) { await ap.setInputFiles('#k_' + k, IMG); await ap.waitForSelector(`label[for=k_${k}] b`); }
ok(await ap.inputValue('#nid') === '29001010100013', 'id kept across re-renders');
await ap.click('[data-a=register]'); await ap.waitForSelector('text=قيد المراجعة'); ok(true, 'applicant submitted, sees pending');
await ad.click('[data-a=tab][data-v=admin]'); await ad.waitForSelector('text=متقدم'); await ad.waitForSelector('img[alt=selfie]');
ok((await ad.$$('.card img')).length === 4, '4 documents shown to admin');
ok(await ad.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), 'documents load (admin session)');
ok(/0013/.test(await ad.innerText('main')) && !/29001010100013/.test(await ad.innerText('main')), 'admin sees only last 4 digits');
await ad.fill('input[data-p^="rej."]', 'الصورة غير واضحة'); await ad.click('[data-a=aCourier][data-v=reject]');
await ap.reload(); await ap.waitForSelector('nav'); await ap.click('[data-a=tab][data-v=me]'); await ap.waitForSelector('text=الصورة غير واضحة'); ok(true, 'applicant sees rejection reason');
ok(!errs.length, 'no page errors ' + errs.join('|')); await b.close(); srv.close(); process.exit(process.exitCode || 0);
