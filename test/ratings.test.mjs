import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { DB: makeDB(), APP_SECRET: 'test-secret-test-secret', KYC_REQUIRED: '0', ADMIN_PHONES: "01000000003", CREDIT_LIMIT: '600', OTP_DEBUG: '1' };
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
let n = 0; const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; });
await login('A', '01000000001', 'عميل'); await login('B', '01000000002', 'مندوب'); await login('C', '01000000003', 'إدارة'); await login('X', '01000000009', 'غريب');
await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' });
for (const c of (await ok('C', 'GET', '/api/admin/summary')).couriers) await ok('C', 'POST', '/api/admin/couriers/' + c.id, { action: 'approve' });
const img = 'data:image/png;base64,' + Buffer.from('p').toString('base64');
async function delivered() {
  const o = await ok('A', 'POST', '/api/orders', { type: 'food', title: 'وجبة', pickup: 'مطعم أ', dropoff: 'عنوان', km: 3, est_value: 60, pay: 'cash' });
  await ok('B', 'POST', `/api/orders/${o.id}/accept`, {}); await ok('B', 'POST', `/api/orders/${o.id}/start`, {}); await ok('B', 'POST', `/api/orders/${o.id}/onway`, {}); await ok('B', 'POST', `/api/orders/${o.id}/deliver`, {}); return o.id;
}
let id1;
await t('cannot rate before delivery; strangers cannot rate; stars validated', async () => {
  const o = await ok('A', 'POST', '/api/orders', { type: 'food', title: 'وجبة', pickup: 'مطعم أ', dropoff: 'عنوان', km: 3, est_value: 60, pay: 'cash' });
  await ok('B', 'POST', `/api/orders/${o.id}/accept`, {}); await fail('A', 'POST', `/api/orders/${o.id}/rate`, { stars: 5 }, 409);
  await ok('B', 'POST', `/api/orders/${o.id}/start`, {}); await ok('B', 'POST', `/api/orders/${o.id}/onway`, {}); await ok('B', 'POST', `/api/orders/${o.id}/deliver`, {}); id1 = o.id;
  await fail('X', 'POST', `/api/orders/${id1}/rate`, { stars: 5 }, 404);
  for (const s of [0, 6, 'x', null]) await fail('A', 'POST', `/api/orders/${id1}/rate`, { stars: s }, 400);
});
await t('customer rates courier, courier rates customer, once each', async () => {
  await ok('A', 'POST', `/api/orders/${id1}/rate`, { stars: 5, comment: 'ممتاز' }); await fail('A', 'POST', `/api/orders/${id1}/rate`, { stars: 1 }, 409);
  await ok('B', 'POST', `/api/orders/${id1}/rate`, { stars: 4 });
  assert.equal((await ok('A', 'GET', '/api/orders/' + id1)).order.my_rating.stars, 5);
  assert.deepEqual((await ok('B', 'GET', '/api/me')).ratings.courier, { avg: 5, n: 1 }); assert.deepEqual((await ok('A', 'GET', '/api/me')).ratings.customer, { avg: 4, n: 1 });
});
await t('averages shown on courier/customer in new orders and on bids; comments never exposed', async () => {
  const id2 = await delivered(); await ok('A', 'POST', `/api/orders/${id2}/rate`, { stars: 2 });
  assert.deepEqual((await ok('B', 'GET', '/api/me')).ratings.courier, { avg: 3.5, n: 2 });
  const o = await ok('A', 'POST', '/api/orders', { type: 'errand', title: 'مشوار', pickup: 'مكان أ', dropoff: 'مكان ب', km: 3, pay: 'cash' });
  await ok('B', 'POST', `/api/orders/${o.id}/bid`, { price: 40, eta: 5 });
  const v = (await ok('A', 'GET', '/api/orders/' + o.id)).order; assert.deepEqual(v.bids[0].rating, { avg: 3.5, n: 2 });
  const cv = (await ok('B', 'GET', '/api/orders/' + o.id)).order; assert.deepEqual(cv.customer.rating, { avg: 4, n: 1 });
  assert.equal(JSON.stringify(await ok('B', 'GET', '/api/me')).includes('ممتاز'), false);
});
await t('rating window closes after 7 days', async () => {
  const id3 = await delivered(); env.DB.raw.exec(`UPDATE orders SET delivered_at=${Date.now() - 8 * 86400e3} WHERE id=${id3}`); await fail('A', 'POST', `/api/orders/${id3}/rate`, { stars: 5 }, 409);
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
