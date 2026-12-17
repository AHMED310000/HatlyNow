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
const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003',
  HUB: { idFromName: n => n, get: () => ({ fetch: async (a, b) => {
    if (a instanceof Request) { pendingConnect = new URL(a.url); return new Response('connected'); }
    hub.broadcast(JSON.parse(b.body)); return new Response('ok');
  } }) } };
const frame = txt => { const b = Buffer.from(txt); return Buffer.concat([Buffer.from([0x81, b.length]), b]); };
const srv = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8790' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
});
srv.on('upgrade', async (req, socket) => {
  pendingConnect = null;
  const r = await worker.fetch(new Request('http://localhost:8790' + req.url, { headers: req.headers }), env);
  if (!pendingConnect) { socket.end(`HTTP/1.1 ${r.status} X\r\n\r\n`); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const ws = { send: m => socket.write(frame(m)), close: () => socket.end() };
  const tags = ['u:' + pendingConnect.searchParams.get('uid')]; if (pendingConnect.searchParams.get('c') === '1') tags.push('courier');
  state.acceptWebSocket(ws, tags);
  socket.on('data', d => { if ((d[0] & 0x0f) === 0x8) socket.end(); });   // client frames are only pings; answer close
  socket.on('error', () => {});
}).listen(8790);

const STUB = `window.__m=[];window.__mk=[];(function(){const mk=(o)=>{const x=Object.assign({on(e,f){(this.h=this.h||{})[e]=f;return this},addTo(){return this},setView(){return this},fitBounds(){return this},remove(){},removeLayer(){},getCenter(){return{lat:30,lng:31}},getZoom(){return 11},setLatLng(ll){this.ll=ll;this.moves=(this.moves||0)+1;return this}},o);return x};
window.L={map(el){const m=mk({el});window.__m.push(m);return m},tileLayer(){return mk({})},divIcon(o){return o},marker(ll,o){const m=mk({ll,html:o.icon.html});window.__mk.push(m);return m},polyline(){return mk({})}}})();`;
const b = await chromium.launch(); const errs = [];
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 }, permissions: ['geolocation'], geolocation: { latitude: 30.05, longitude: 31.24 } });
  await c.route(/unpkg\.com|cdnjs\.cloudflare\.com/, r => r.request().url().endsWith('.css') ? r.fulfill({ contentType: 'text/css', body: '' }) : r.fulfill({ contentType: 'application/javascript', body: STUB }));
  const p = await c.newPage(); p.on('pageerror', e => errs.push('PE ' + e.message)); await p.goto('http://localhost:8790/'); return { p, c }; };
async function login(p, phone, name) { await p.fill('#ph', phone); await p.click('[data-a=sendCode]'); await p.waitForSelector('#cd'); const code = (await p.innerText('.warn b')).trim(); await p.fill('#cd', code); if (await p.$('#nm')) await p.fill('#nm', name); await p.click('[data-a=verify]'); await p.waitForSelector('nav'); }
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) process.exitCode = 1; };
const { p: cust } = await mk(), { p: cour, c: courCtx } = await mk(); cour.on('console', m => { if (m.text().startsWith('CLEAR')) console.log('page:', m.text()); });
await login(cust, '01011111111', 'عميل'); await login(cour, '01022222222', 'مندوب');
env.DB.raw.exec("UPDATE users SET courier_status='approved',vehicle='موتوسيكل' WHERE phone='+201022222222'");
await cour.reload(); await cour.waitForSelector('nav');
// customer: map fallback (SRI mismatch -> cdnjs) then picker
await cust.waitForFunction(() => window.L && window.__m.length > 0, null, { timeout: 8000 }); ok(true, 'leaflet loaded via fallback, picker mounted');
await cust.evaluate(() => { const h = window.__m[window.__m.length - 1].h; h.click({ latlng: { lat: 30.0444, lng: 31.2357 } }); });
await cust.check('input[name=pm][value=drop]'); await cust.evaluate(() => { const h = window.__m[window.__m.length - 1].h; h.click({ latlng: { lat: 30.0744, lng: 31.2857 } }); });
const kmTxt = await cust.innerText('#kmbox'); ok(/كم/.test(kmTxt) && !(await cust.$('#f4')), 'km computed from map, manual input hidden: ' + kmTxt.replace(/\s+/g, ' '));
await cust.selectOption('input[name=type][value=food]', {}).catch(() => {}); await cust.click('input[name=type][value=food]');
await cust.fill('#f1', 'وجبة غداء'); await cust.fill('#f2', 'مطعم الأمل'); await cust.fill('#f3', 'شارع 9');
// re-render happened on type change: points must survive
await cust.evaluate(() => { const h = window.__m[window.__m.length - 1].h; h.click({ latlng: { lat: 30.0744, lng: 31.2857 } }); });
ok(/كم/.test(await cust.innerText('#kmbox')), 'points kept after re-render');
await cust.click('[data-a=create]'); await cust.waitForSelector('#omap', { timeout: 5000 }); ok(true, 'order created with coords; order map shown');
// courier: enable location, accept
await cour.click('[data-a=role][data-v=courier]'); await cour.click('[data-a=shareOn]');
await cour.waitForSelector('text=الطلبات القريبة منك', { timeout: 8000 }); ok(true, 'location permission granted, nearby filter on');
const card = await cour.innerText('.card'); ok(/يبعد عنك/.test(card) && /يظهر بعد القبول/.test(card), 'card shows distance and hides dropoff');
await cour.click('.card.click'); await cour.waitForSelector('[data-a=accept]'); await cour.click('[data-a=accept]');
await cour.waitForSelector('text=موقعك يُشارك', { timeout: 8000 }); ok(true, 'accepted; courier sees sharing note');
// customer sees courier marker, then it moves
await cust.waitForSelector('#omap', { timeout: 8000 }).catch(() => {});
await cust.waitForFunction(() => window.__mk.some(m => /🛵/.test(m.html)), null, { timeout: 15000 }); ok(true, 'customer sees courier marker');
await cour.evaluate(() => { window.__g = 0; const oc = navigator.geolocation.clearWatch; navigator.geolocation.clearWatch = function (i) { console.log('CLEAR', new Error().stack.split('\n').slice(2,4).join('|')); return oc.call(this, i); }; const o = navigator.geolocation.watchPosition; navigator.geolocation.watchPosition = function (a, ...r) { return o.call(this, p => { window.__g++; a(p); }, ...r); }; });
await courCtx.setGeolocation({ latitude: 30.06, longitude: 31.26 }); await cour.waitForTimeout(1000); console.log('db', JSON.stringify(env.DB.raw.prepare('select lat,lng from locations').all())); console.log('cb count (only for new watches):', await cour.evaluate(() => window.__g));
await cust.waitForFunction(() => { const m = window.__mk.filter(m => /🛵/.test(m.html)); return m.some(x => x.ll && Math.abs(x.ll[0] - 30.06) < 1e-6 || (x.moves && x.ll && x.ll[0] > 30.055)); }, null, { timeout: 20000 }).then(() => ok(true, 'courier marker moved live'), () => ok(false, 'courier marker did not move'));
console.log(JSON.stringify(await cust.evaluate(()=>window.__mk.filter(m=>/🛵/.test(m.html)).map(m=>[m.ll,m.moves]))), JSON.stringify(env.DB.raw.prepare('select * from locations').all()));
ok(!errs.length, 'no page errors ' + errs.join('|'));
await b.close(); srv.close(); process.exit(process.exitCode || 0);
