import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: "01000000003", PAYMENTS_SIMULATED: '1', CREDIT_LIMIT: '60' };
const jar = {};
async function call(who, method, path, data, hdr = {}) {
  const h = { 'content-type': 'application/json', ...hdr };
  if (jar[who]) h.cookie = jar[who];
  const r = await worker.fetch(new Request('https://x.test' + path, { method, headers: h, body: data ? JSON.stringify(data) : undefined }), env);
  const sc = r.headers.get('set-cookie'); if (sc && /hn_session=[\w-]+/.test(sc)) jar[who] = sc.split(';')[0];
  let j = null; const ct = r.headers.get('content-type') || ''; if (ct.includes('json')) j = await r.json();
  return { s: r.status, j, r };
}
const ok = async (who, m, p, d) => { const x = await call(who, m, p, d); assert.equal(x.s >= 200 && x.s < 300, true, `${m} ${p} -> ${x.s} ${JSON.stringify(x.j)}`); return x.j; };
const fail = async (who, m, p, d, st) => { const x = await call(who, m, p, d); assert.equal(x.s, st, `${m} ${p} expected ${st} got ${x.s} ${JSON.stringify(x.j)}`); return x.j; };
async function login(who, phone, name) {
  const a = await ok(who, 'POST', '/api/auth/request', { phone });
  return ok(who, 'POST', '/api/auth/verify', { phone, code: a.debugCode, name });
}
let n = 0; const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.message); process.exitCode = 1; });
await login('A', '01000000001', 'عميل'); await login('B', '01000000002', 'مندوب 1'); await login('C', '01000000003', 'إدارة'); await login('D', '01000000004', 'مندوب 2');
await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' }); await ok('D', 'POST', '/api/courier/register', { vehicle: 'سيارة' });
for (const c of (await ok('C', 'GET', '/api/admin/summary')).couriers) await ok('C', 'POST', '/api/admin/couriers/' + c.id, { action: 'approve' });
const P = { pickup_lat: 30.0444, pickup_lng: 31.2357, drop_lat: 30.0744, drop_lng: 31.2857 }; // ~6.4km straight
const base = { type: 'food', title: 'طلب أكل', pickup: 'مطعم أ', dropoff: 'عنوان العميل', pay: 'cash', ...P };
let oid;
await t('coords: server computes km; bad/outside coords rejected', async () => {
  const r = await ok('A', 'POST', '/api/orders', base); oid = r.id;
  const o = (await ok('A', 'GET', '/api/orders/' + oid)).order;
  assert.ok(o.km > 7 && o.km < 9.5, 'km ' + o.km); assert.deepEqual(o.pickup_loc, [P.pickup_lat, P.pickup_lng]); assert.deepEqual(o.drop_loc, [P.drop_lat, P.drop_lng]);
  await fail('A', 'POST', '/api/orders', { ...base, drop_lat: 10 }, 400);
  await fail('A', 'POST', '/api/orders', { ...base, km: 500, pickup_lat: 'x' }, 400);
  const m = await ok('A', 'POST', '/api/orders', { ...base, pickup_lat: undefined, km: 4 }); assert.equal((await ok('A', 'GET', '/api/orders/' + m.id)).order.km, 4);
});
await t('privacy: courier browsing sees pickup but not dropoff', async () => {
  const o = (await ok('B', 'GET', '/api/orders/' + oid)).order;
  assert.equal(o.dropoff, null); assert.equal(o.drop_loc, null); assert.ok(o.pickup_loc);
  const l = (await ok('B', 'GET', '/api/orders?scope=available')).orders.find(x => x.id === oid); assert.equal(l.dropoff, null);
});
await t('location: courier only, validated, throttled', async () => {
  await fail('A', 'POST', '/api/location', { lat: 30, lng: 31 }, 403);
  await fail('B', 'POST', '/api/location', { lat: 99, lng: 31 }, 400);
  await fail('B', 'POST', '/api/location', { lat: 'a', lng: 31 }, 400);
  assert.equal((await ok('B', 'POST', '/api/location', { lat: 30.05, lng: 31.24, acc: 20 })).throttled, false);
  assert.equal((await ok('B', 'POST', '/api/location', { lat: 30.06, lng: 31.25 })).throttled, true);
});
await t('dispatch: needs fresh location + radius; list filtered/sorted by distance', async () => {
  await fail('D', 'POST', `/api/orders/${oid}/accept`, {}, 409);
  env.DB.raw.exec('UPDATE locations SET updated_at=updated_at-10000');
  await ok('D', 'POST', '/api/location', { lat: 31.2, lng: 29.9 }); // Alexandria, far
  await fail('D', 'POST', `/api/orders/${oid}/accept`, {}, 403);
  assert.equal((await ok('D', 'GET', '/api/orders?scope=available')).orders.some(x => x.id === oid), false);
  const l = (await ok('B', 'GET', '/api/orders?scope=available')).orders.find(x => x.id === oid);
  assert.ok(l.dist_km < 3, 'dist ' + l.dist_km);
  env.DB.raw.exec(`UPDATE locations SET updated_at=${Date.now() - 6 * 60e3} WHERE user_id=2`);
  await fail('B', 'POST', `/api/orders/${oid}/accept`, {}, 409); // stale
  env.DB.raw.exec('UPDATE locations SET updated_at=updated_at-10000'); await ok('B', 'POST', '/api/location', { lat: 30.05, lng: 31.24 });
  await ok('B', 'POST', `/api/orders/${oid}/accept`, {});
});
await t('tracking: party sees courier_loc; stranger does not; loc event has no coords', async () => {
  const a = (await ok('A', 'GET', '/api/orders/' + oid)).order; assert.ok(a.courier_loc); assert.equal(a.dropoff, 'عنوان العميل');
  assert.equal((await ok('A', 'GET', `/api/orders/${oid}/loc`)).courier_loc[0], 30.05);
  await fail('D', 'GET', `/api/orders/${oid}/loc`, null, 404);
  const evs = []; env.HUB = { idFromName: () => 1, get: () => ({ fetch: async (_u, o) => { evs.push(JSON.parse(o.body)); return new Response('ok'); } }) };
  env.DB.raw.exec('UPDATE locations SET updated_at=updated_at-10000');
  await ok('B', 'POST', '/api/location', { lat: 30.055, lng: 31.245 });
  const e = evs.find(x => x.ev.t === 'loc'); assert.ok(e); assert.deepEqual(e.ev, { t: 'loc', id: oid }); assert.equal(e.couriers, false); assert.equal(e.to.length, 1);
  delete env.HUB;
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
