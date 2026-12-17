import { makeDB } from './d1shim.mjs';
import worker, { Hub } from '../dist/worker.js';
import assert from 'node:assert/strict';

const events = [], connects = [];
const env = {
  KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003',
  HUB: { idFromName: n => n, get: () => ({ fetch: async (a, b) => {
    if (a instanceof Request) { connects.push(a.url); return new Response('connected'); }
    events.push(JSON.parse(b.body)); return new Response('ok');
  } }) },
};
const jar = {};
async function call(who, method, path, data, hdr = {}) {
  const h = { 'content-type': 'application/json', ...hdr }; if (jar[who]) h.cookie = jar[who];
  const r = await worker.fetch(new Request('https://x.test' + path, { method, headers: h, body: data ? JSON.stringify(data) : undefined }), env);
  const sc = r.headers.get('set-cookie'); if (sc && /hn_session=[\w-]+/.test(sc)) jar[who] = sc.split(';')[0];
  return { s: r.status, j: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null };
}
const ok = async (w, m, p, d) => { const x = await call(w, m, p, d); assert.ok(x.s < 300, `${m} ${p} ${x.s} ${JSON.stringify(x.j)}`); return x.j; };
async function login(who, phone, name) { const a = await ok(who, 'POST', '/api/auth/request', { phone }); return ok(who, 'POST', '/api/auth/verify', { phone, code: a.debugCode, name }); }
let n = 0; const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.stack.split('\n').slice(0, 4).join('\n')); process.exitCode = 1; });
const last = () => events[events.length - 1];
const reset = () => { events.length = 0; };

const A = await login('A', '01000000001', 'عميل'); const B = await login('B', '01000000002', 'مندوب'); const C = await login('C', '01000000003', 'إدارة');
await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' });

await t('courier registration pings admins; approval pings the applicant', async () => {
  assert.deepEqual(events.find(e => e.ev.t === 'admin').to, [C.id]); reset();
  await ok('C', 'POST', '/api/admin/couriers/' + B.id, { action: 'approve' });
  assert.deepEqual(last().to, [B.id]); assert.equal(last().ev.t, 'me');
});
let oid;
await t('new order broadcasts to couriers only', async () => {
  reset(); oid = (await ok('A', 'POST', '/api/orders', { type: 'free', title: 'علبة دواء', pickup: 'صيدلية', dropoff: 'بيت', km: 5, est_value: 100 })).id;
  assert.equal(last().couriers, true); assert.deepEqual(last().to, []); assert.equal(last().ev.t, 'orders');
});
await t('bid pings only the customer; choose pings both + couriers', async () => {
  reset(); await ok('B', 'POST', `/api/orders/${oid}/bid`, { price: 40, eta: 8 });
  assert.deepEqual(last().to, [A.id]); assert.equal(last().couriers, false); assert.equal(last().ev.id, oid);
  const bid = (await ok('A', 'GET', '/api/orders/' + oid)).order.bids[0]; reset();
  await ok('A', 'POST', `/api/orders/${oid}/choose`, { bid_id: bid.id });
  assert.deepEqual(last().to.sort(), [A.id, B.id].sort()); assert.equal(last().couriers, true);
});
await t('chat pings the other party only; delivery pings both + wallet', async () => {
  reset(); await ok('A', 'POST', `/api/orders/${oid}/messages`, { text: 'مرحبا' }); assert.deepEqual(last().to, [B.id]);
  await ok('B', 'POST', `/api/orders/${oid}/messages`, { text: 'أهلا' }); assert.deepEqual(last().to, [A.id]);
  await ok('B', 'POST', `/api/orders/${oid}/start`, {});
  const img = 'data:image/jpeg;base64,' + Buffer.from('x').toString('base64');
  await ok('B', 'POST', `/api/orders/${oid}/receipt`, { receipt: img, item: img, cost: 90 });
  await ok('B', 'POST', `/api/orders/${oid}/onway`, {}); reset();
  await ok('B', 'POST', `/api/orders/${oid}/deliver`, {});
  assert.ok(events.some(e => e.ev.t === 'order' && e.to.includes(A.id) && e.to.includes(B.id)));
  assert.ok(events.some(e => e.ev.t === 'wallet' && e.to[0] === B.id));
});
await t('events carry no private data', async () => {
  for (const e of events) assert.deepEqual(Object.keys(e.ev).sort().filter(k => !['t', 'id'].includes(k)), []);
});
await t('websocket endpoint: auth, upgrade header, origin, courier flag', async () => {
  const up = { upgrade: 'websocket' };
  assert.equal((await call('anon', 'GET', '/api/ws', null, up)).s, 401);
  assert.equal((await call('A', 'GET', '/api/ws')).s, 426);
  assert.equal((await call('A', 'GET', '/api/ws', null, { ...up, origin: 'https://evil.test' })).s, 403);
  connects.length = 0;
  assert.equal((await call('A', 'GET', '/api/ws', null, { ...up, origin: 'https://x.test' })).s, 200);
  assert.equal((await call('B', 'GET', '/api/ws', null, up)).s, 200);
  assert.match(connects[0], new RegExp(`uid=${A.id}&c=0`)); assert.match(connects[1], new RegExp(`uid=${B.id}&c=1`));
});
await t('Hub: targets only the right sockets, no duplicates', async () => {
  const mk = () => ({ sent: [], send(m) { this.sent.push(m); } });
  const socks = { 'u:1': [mk()], 'u:2': [mk()], courier: [] }; const both = mk();
  socks['u:2'].push(both); socks.courier.push(both, mk());
  const hub = new Hub({ getWebSockets: tag => socks[tag] || [], acceptWebSocket() {}, setWebSocketAutoResponse() {} });
  assert.equal(hub.broadcast({ to: [2], couriers: true, ev: { t: 'orders' } }), 3);
  assert.equal(both.sent.length, 1); assert.equal(socks['u:1'][0].sent.length, 0);
  const tags = []; const h2 = new Hub({ acceptWebSocket: (w, tg) => tags.push(tg), getWebSockets: () => [], setWebSocketAutoResponse() {} });
  h2.attach({}, 5, true); h2.attach({}, 6, false);
  assert.deepEqual(tags, [['u:5', 'courier'], ['u:6']]);
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
