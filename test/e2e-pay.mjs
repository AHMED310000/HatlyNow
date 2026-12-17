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
const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', PAYMENTS_SIMULATED: '1', ADMIN_PHONES: '01000000003',
  HUB: { idFromName: n => n, get: () => ({ fetch: async (a, b) => {
    if (a instanceof Request) { pendingConnect = new URL(a.url); return new Response('connected'); }
    hub.broadcast(JSON.parse(b.body)); return new Response('ok');
  } }) } };
const frame = txt => { const b = Buffer.from(txt); return Buffer.concat([Buffer.from([0x81, b.length]), b]); };
const srv = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8792' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
});
srv.on('upgrade', async (req, socket) => {
  pendingConnect = null;
  const r = await worker.fetch(new Request('http://localhost:8792' + req.url, { headers: req.headers }), env);
  if (!pendingConnect) { socket.end(`HTTP/1.1 ${r.status} X\r\n\r\n`); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const ws = { send: m => socket.write(frame(m)), close: () => socket.end() };
  const tags = ['u:' + pendingConnect.searchParams.get('uid')]; if (pendingConnect.searchParams.get('c') === '1') tags.push('courier');
  state.acceptWebSocket(ws, tags);
  socket.on('data', d => { if ((d[0] & 0x0f) === 0x8) socket.end(); });   // client frames are only pings; answer close
  socket.on('error', () => {});
}).listen(8792);
const b = await chromium.launch(); const errs = [];
const ok = (v, m) => { console.log(v ? 'ok  ' : 'FAIL', m); if (!v) process.exitCode = 1; };
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8792/'); return p; };
async function login(p, phone, name) { await p.fill('#ph', phone); await p.click('[data-a=sendCode]'); await p.waitForSelector('#cd'); await p.fill('#cd', (await p.innerText('.warn b')).trim()); if (await p.$('#nm')) await p.fill('#nm', name); await p.click('[data-a=verify]'); await p.waitForSelector('nav'); }
const cust = await mk(), cour = await mk();
await login(cust, '01011111111', 'عميل'); await login(cour, '01022222222', 'مندوب');
env.DB.raw.exec("UPDATE users SET courier_status='approved',vehicle='موتوسيكل' WHERE phone='+201022222222'"); await cour.reload(); await cour.waitForSelector('nav');
// customer creates a fixed-price online food order
await cust.click('input[name=type][value=food]'); await cust.fill('#f1', 'وجبة'); await cust.fill('#f2', 'مطعم'); await cust.fill('#f3', 'شارع'); await cust.fill('#f5', '90');
await cust.check('input[name=pay][value=online]'); await cust.click('[data-a=create]'); await cust.waitForSelector('text=وجبة');
// courier accepts
await cour.click('[data-a=role][data-v=courier]'); await cour.waitForSelector('.card.click'); await cour.click('.card.click'); await cour.click('[data-a=accept]');
await cour.waitForSelector('text=بانتظار دفع العميل'); ok(!(await cour.$('[data-a=start]')), 'courier blocked until the customer pays');
await cust.waitForSelector('[data-a=pay]', { timeout: 8000 }); ok(/ادفع/.test(await cust.innerText('[data-a=pay]')), 'customer sees pay button');
await cust.click('[data-a=pay]'); await cust.waitForSelector('[data-a=simPay]'); ok(true, 'test-mode confirm shown'); await cust.click('[data-a=simPay]');
await cour.waitForSelector('[data-a=start]', { timeout: 8000 }); ok(true, 'courier unblocked right after payment (realtime)');
ok(!(await cust.$('[data-a=pay]')), 'pay box gone for customer');
ok(!errs.length, 'no page errors ' + errs.join('|')); await b.close(); srv.close(); process.exit(process.exitCode || 0);
