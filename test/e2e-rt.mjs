// Browser end-to-end for realtime. The Durable Object is replaced by a tiny in-process WebSocket hub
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
const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003',
  HUB: { idFromName: n => n, get: () => ({ fetch: async (a, b) => {
    if (a instanceof Request) { pendingConnect = new URL(a.url); return new Response('connected'); }
    hub.broadcast(JSON.parse(b.body)); return new Response('ok');
  } }) } };
const frame = txt => { const b = Buffer.from(txt); return Buffer.concat([Buffer.from([0x81, b.length]), b]); };
const srv = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8789' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
});
srv.on('upgrade', async (req, socket) => {
  pendingConnect = null;
  const r = await worker.fetch(new Request('http://localhost:8789' + req.url, { headers: req.headers }), env);
  if (!pendingConnect) { socket.end(`HTTP/1.1 ${r.status} X\r\n\r\n`); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const ws = { send: m => socket.write(frame(m)), close: () => socket.end() };
  const tags = ['u:' + pendingConnect.searchParams.get('uid')]; if (pendingConnect.searchParams.get('c') === '1') tags.push('courier');
  state.acceptWebSocket(ws, tags);
  socket.on('data', d => { if ((d[0] & 0x0f) === 0x8) socket.end(); });   // client frames are only pings; answer close
  socket.on('error', () => {});
}).listen(8789);

const b = await chromium.launch(); const errs = [];
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push('PE ' + e.message)); await p.goto('http://localhost:8789/'); return p; };
const cust = await mk(), cour = await mk();
async function login(p, phone, name) { await p.fill('#ph', phone); await p.click('[data-a=sendCode]'); await p.waitForSelector('#cd'); const code = (await p.innerText('.warn b')).trim(); await p.fill('#cd', code); if (await p.$('#nm')) await p.fill('#nm', name); await p.click('[data-a=verify]'); await p.waitForSelector('nav'); }
await login(cust, '01011111111', 'عميل'); await login(cour, '01022222222', 'مندوب');
await cour.click('[data-a=tab][data-v=me]'); await cour.selectOption('#vh', 'موتوسيكل'); await cour.click('[data-a=register]'); await cour.waitForSelector('text=قيد المراجعة');
await cust.waitForSelector('.dot.on', { timeout: 5000 }); console.log('customer socket live: ok');
const t0 = Date.now();
const t = (name, ms) => console.log(`${name}: ${ms}ms ${ms < 2500 ? 'ok' : 'SLOW'}`);
// admin approval pushes courier status instantly
env.DB.raw.exec("UPDATE users SET courier_status='approved' WHERE phone='+201022222222'");
await env.HUB.get().fetch('https://hub/publish', { method: 'POST', body: JSON.stringify({ to: [2], ev: { t: 'me' } }) });
let s = Date.now(); await cour.waitForSelector('[data-a=role][data-v=courier]', { timeout: 5000 }); t('courier role appears after approval event', Date.now() - s);
await cour.click('[data-a=role][data-v=courier]'); await cour.waitForSelector('.dot.on', { timeout: 5000 });
// courier is on "available": new order must appear without any tap or poll
await cust.fill('#f1', 'علبة دواء'); await cust.fill('#f2', 'صيدلية النور'); await cust.fill('#f3', 'شارع البحر'); await cust.fill('#f5', '100');
s = Date.now(); await cust.click('[data-a=create]');
await cour.waitForSelector('.card.click', { timeout: 6000 }); t('new order reaches courier', Date.now() - s);
await cour.click('.card.click'); await cour.waitForSelector('#bp'); await cour.fill('#bp', '38');
s = Date.now(); await cour.click('[data-a=bid]');
await cust.waitForSelector('[data-a=choose]', { timeout: 6000 }); t('bid reaches customer', Date.now() - s);
s = Date.now(); await cust.click('[data-a=choose]');
await cour.waitForSelector('[data-a=start]', { timeout: 6000 }); t('selection reaches courier', Date.now() - s);
await cour.fill('input[data-p^="chat."]', 'وصلت'); s = Date.now(); await cour.click('[data-a=send]');
await cust.waitForSelector('text=وصلت', { timeout: 6000 }); t('chat message reaches customer', Date.now() - s);
console.log('ERRORS:', errs.length ? errs : 'none', '| total', Date.now() - t0, 'ms');
await b.close(); srv.close(); process.exit(0);
