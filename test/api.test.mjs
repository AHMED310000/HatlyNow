import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003', PAYMENTS_SIMULATED: '1', CREDIT_LIMIT: '60' };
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

await t('static: html + validation key exact', async () => {
  const h = await call('x', 'GET', '/'); assert.equal(h.s, 200);
  const k = await worker.fetch(new Request('https://x.test/validation-key.txt'), env);
  assert.equal((await k.text()).trim().length, 128); assert.match(k.headers.get('content-type'), /text\/plain/);
});
await t('auth: unauth blocked; bad phone; wrong code; brute force lock', async () => {
  await fail('anon', 'GET', '/api/me', null, 401);
  await fail('anon', 'POST', '/api/auth/request', { phone: '123' }, 400);
  const a = await ok('bf', 'POST', '/api/auth/request', { phone: '01099999999' });
  assert.equal(a.isNew, true);
  for (let i = 0; i < 5; i++) await fail('bf', 'POST', '/api/auth/verify', { phone: '01099999999', code: '000000' === a.debugCode ? '111111' : '000000', name: 'x1' }, 400);
  await fail('bf', 'POST', '/api/auth/verify', { phone: '01099999999', code: a.debugCode, name: 'xx' }, 429);
});
await t('auth: new user needs name; login ok; cookie flags; logout', async () => {
  const a = await ok('A', 'POST', '/api/auth/request', { phone: '+20 100 000 0001' });
  await fail('A', 'POST', '/api/auth/verify', { phone: '01000000001', code: a.debugCode }, 400);
  const a2 = await ok('A', 'POST', '/api/auth/request', { phone: '01000000001' });
  const r = await call('A', 'POST', '/api/auth/verify', { phone: '01000000001', code: a2.debugCode, name: 'عميل' });
  assert.equal(r.s, 200); assert.match(r.r.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const me = await ok('A', 'GET', '/api/me'); assert.equal(me.phone, '+201000000001');
  const old = jar.A; await ok('A', 'POST', '/api/auth/logout', {}); jar.A = old; await fail('A', 'GET', '/api/me', null, 401);
  await login('A', '01000000001', 'عميل');
});
await t('csrf: cross-origin POST refused', async () => {
  const x = await call('A', 'POST', '/api/orders', {}, { origin: 'https://evil.test' }); assert.equal(x.s, 403);
});
await login('B', '01000000002', 'مندوب 1'); await login('C', '01000000003', 'إدارة'); await login('D', '01000000004', 'مندوب 2'); await login('E', '01000000005', 'عميل 2');

await t('courier: pending cannot see available; admin approves; non-admin cannot', async () => {
  await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' }); await ok('D', 'POST', '/api/courier/register', { vehicle: 'سيارة' });
  await fail('B', 'GET', '/api/orders?scope=available', null, 403);
  const s = await ok('C', 'GET', '/api/admin/summary'); assert.equal(s.couriers.length, 2);
  await fail('B', 'GET', '/api/admin/summary', null, 404);
  for (const c of s.couriers) await ok('C', 'POST', '/api/admin/couriers/' + c.id, { action: 'approve' });
  await ok('B', 'GET', '/api/orders?scope=available');
});
let oid;
await t('order: validation + server-side pricing; high value rule', async () => {
  await fail('A', 'POST', '/api/orders', { type: 'free', title: 'ab', pickup: 'x', dropoff: 'y', km: 5 }, 400);
  await fail('A', 'POST', '/api/orders', { type: 'free', title: 'علبة دواء', pickup: 'صيدلية', dropoff: 'بيت', km: 5, est_value: 700, pay: 'cash' }, 400);
  const r = await ok('A', 'POST', '/api/orders', { type: 'free', title: 'علبة دواء', pickup: 'صيدلية', dropoff: 'بيت', km: 5, est_value: 100, pay: 'cash', floor: 1, guide: 1, price: 1 });
  oid = r.id; const o = (await ok('A', 'GET', '/api/orders/' + oid)).order;
  assert.equal(o.floor, 30); assert.equal(o.guide, 40); assert.equal(o.status, 'bidding'); assert.equal(o.price, null);
});
await t('bidding: floor, privacy, own-order, update, selection', async () => {
  await fail('B', 'POST', `/api/orders/${oid}/bid`, { price: 10, eta: 5 }, 400);
  await fail('A', 'POST', `/api/orders/${oid}/bid`, { price: 50, eta: 5 }, 403);
  await ok('B', 'POST', `/api/orders/${oid}/bid`, { price: 45, eta: 8 }); await ok('B', 'POST', `/api/orders/${oid}/bid`, { price: 40, eta: 7 });
  await ok('D', 'POST', `/api/orders/${oid}/bid`, { price: 35, eta: 12 });
  const ob = (await ok('A', 'GET', '/api/orders/' + oid)).order; assert.equal(ob.bids.length, 2);
  const od = (await ok('D', 'GET', '/api/orders/' + oid)).order; assert.equal(od.bids.length, 1); assert.equal(od.bids[0].mine, true);
  await fail('E', 'GET', '/api/orders/' + oid, null, 404);
  await fail('E', 'POST', `/api/orders/${oid}/choose`, { bid_id: ob.bids[0].id }, 404);
  const bBid = ob.bids.find(b => b.price === 40);
  await ok('A', 'POST', `/api/orders/${oid}/choose`, { bid_id: bBid.id });
  await fail('A', 'POST', `/api/orders/${oid}/choose`, { bid_id: ob.bids[0].id }, 409);
  await fail('D', 'POST', `/api/orders/${oid}/bid`, { price: 35, eta: 5 }, 409);
  const o = (await ok('A', 'GET', '/api/orders/' + oid)).order; assert.equal(o.status, 'assigned'); assert.equal(o.price, 40);
});
await t('flow: other courier blocked; receipt, price diff, approve, onway, deliver, wallet', async () => {
  await fail('D', 'POST', `/api/orders/${oid}/start`, {}, 404);
  await fail('B', 'POST', `/api/orders/${oid}/onway`, {}, 409);
  await ok('B', 'POST', `/api/orders/${oid}/start`, {});
  const img = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
  await fail('B', 'POST', `/api/orders/${oid}/receipt`, { receipt: 'nope', item: img, cost: 90 }, 400);
  const r = await ok('B', 'POST', `/api/orders/${oid}/receipt`, { receipt: img, item: img, cost: 130 }); assert.equal(r.needs_approval, true);
  await fail('B', 'POST', `/api/orders/${oid}/onway`, {}, 409);
  await fail('B', 'POST', `/api/orders/${oid}/diff`, { approve: true }, 404);
  await ok('A', 'POST', `/api/orders/${oid}/diff`, { approve: true });
  const p = await call('A', 'GET', `/api/orders/${oid}/photo/receipt`); assert.equal(p.s, 200); assert.equal(p.r.headers.get('content-type'), 'image/jpeg');
  await fail('E', 'GET', `/api/orders/${oid}/photo/receipt`, null, 404);
  await ok('B', 'POST', `/api/orders/${oid}/onway`, {});
  await fail('A', 'POST', `/api/orders/${oid}/deliver`, {}, 403);
  await ok('B', 'POST', `/api/orders/${oid}/deliver`, {});
  await fail('B', 'POST', `/api/orders/${oid}/deliver`, {}, 409);
  const w = await ok('B', 'GET', '/api/wallet');
  assert.equal(w.dues, 7);   // 18% of 40 = 7.2 -> 7, cash order
  assert.equal(w.withdrawable, 0); assert.equal(w.deliveries[0].item, 130); assert.equal(w.deliveries[0].net, 33);
});
await t('chat: only parties; rate-safe', async () => {
  await ok('A', 'POST', `/api/orders/${oid}/messages`, { text: 'شكراً' }); await ok('B', 'POST', `/api/orders/${oid}/messages`, { text: 'عفواً' });
  await fail('E', 'POST', `/api/orders/${oid}/messages`, { text: 'x' }, 404);
  const o = (await ok('A', 'GET', '/api/orders/' + oid)).order; assert.equal(o.messages.filter(m => m.from !== 'sys').length, 2);
});
await t('fixed price: first courier wins; race-safe', async () => {
  const r = await ok('A', 'POST', '/api/orders', { type: 'food', title: 'وجبة كشري', pickup: 'مطعم', dropoff: 'بيت', km: 3, est_value: 80, pay: 'cash' });
  const o = (await ok('B', 'GET', '/api/orders/' + r.id)).order; assert.equal(o.status, 'matching'); assert.equal(o.price, 27);
  const [x, y] = await Promise.all([call('B', 'POST', `/api/orders/${r.id}/accept`, {}), call('D', 'POST', `/api/orders/${r.id}/accept`, {})]);
  assert.deepEqual([x.s, y.s].sort(), [200, 409]);
});
await t('credit limit blocks cash bids once dues >= limit', async () => {
  // push B's dues to >= 60 with errands
  for (let i = 0; i < 4; i++) {
    const r = await ok('A', 'POST', '/api/orders', { type: 'errand', title: 'مشوار طويل ' + i, pickup: 'مكان أ', dropoff: 'مكان ب', km: 25, pay: 'cash' });
    await ok('B', 'POST', `/api/orders/${r.id}/bid`, { price: 110, eta: 20 });
    const bid = (await ok('A', 'GET', '/api/orders/' + r.id)).order.bids[0];
    await ok('A', 'POST', `/api/orders/${r.id}/choose`, { bid_id: bid.id });
    await ok('B', 'POST', `/api/orders/${r.id}/start`, {}); await ok('B', 'POST', `/api/orders/${r.id}/onway`, {}); await ok('B', 'POST', `/api/orders/${r.id}/deliver`, {});
    const w = await ok('B', 'GET', '/api/wallet'); if (w.dues >= 60) break;
  }
  const w = await ok('B', 'GET', '/api/wallet'); assert.ok(w.dues >= 60, 'dues ' + w.dues);
  const r = await ok('A', 'POST', '/api/orders', { type: 'errand', title: 'مشوار جديد', pickup: 'مكان أ', dropoff: 'مكان ب', km: 4, pay: 'cash' });
  await fail('B', 'POST', `/api/orders/${r.id}/bid`, { price: 40, eta: 5 }, 403);
  await ok('D', 'POST', `/api/orders/${r.id}/bid`, { price: 40, eta: 5 });
});
await t('settle request: reserve, admin confirm reduces dues once', async () => {
  const w = await ok('B', 'GET', '/api/wallet');
  await fail('B', 'POST', '/api/wallet/settle', { amount: w.dues + 1 }, 400);
  await ok('B', 'POST', '/api/wallet/settle', { amount: w.dues });
  await fail('B', 'POST', '/api/wallet/settle', { amount: 1 }, 400);
  const s = await ok('C', 'GET', '/api/admin/summary'); const rq = s.requests[0];
  await ok('C', 'POST', '/api/admin/requests/' + rq.id, { action: 'done' });
  await fail('C', 'POST', '/api/admin/requests/' + rq.id, { action: 'done' }, 409);
  assert.equal((await ok('B', 'GET', '/api/wallet')).dues, 0);
});
await t('cancel: free before purchase; compensation after; quote mismatch refused; ledger once', async () => {
  const r1 = await ok('E', 'POST', '/api/orders', { type: 'free', title: 'طلب للإلغاء', pickup: 'مكان أ', dropoff: 'مكان ب', km: 2, est_value: 50, pay: 'cash' });
  await ok('E', 'POST', `/api/orders/${r1.id}/cancel`, { comp: 0 });
  const r = await ok('E', 'POST', '/api/orders', { type: 'free', title: 'طلب بتعويض', pickup: 'مكان أ', dropoff: 'مكان ب', km: 2, est_value: 50, pay: 'cash' });
  await ok('D', 'POST', `/api/orders/${r.id}/bid`, { price: 30, eta: 5 });
  const bid = (await ok('E', 'GET', '/api/orders/' + r.id)).order.bids[0];
  await ok('E', 'POST', `/api/orders/${r.id}/choose`, { bid_id: bid.id });
  await ok('D', 'POST', `/api/orders/${r.id}/start`, {});
  const q = (await ok('E', 'GET', '/api/orders/' + r.id)).order.cancel_quote; assert.equal(q, 30);
  const bad = await fail('E', 'POST', `/api/orders/${r.id}/cancel`, { comp: 0 }, 409); assert.equal(bad.comp, 30);
  await ok('E', 'POST', `/api/orders/${r.id}/cancel`, { comp: 30 });
  await fail('E', 'POST', `/api/orders/${r.id}/cancel`, { comp: 30 }, 409);
  assert.equal((await ok('D', 'GET', '/api/wallet')).withdrawable, 30);
  assert.equal((await ok('E', 'GET', '/api/me')).owed, 30);
});
await t('online order (simulated payments): earnings + reimbursement, withdraw request', async () => {
  const r = await ok('A', 'POST', '/api/orders', { type: 'free', title: 'طلب كبير', pickup: 'مكان أ', dropoff: 'مكان ب', km: 4, est_value: 600, pay: 'online' });
  await ok('D', 'POST', `/api/orders/${r.id}/bid`, { price: 36, eta: 6 });
  const bid = (await ok('A', 'GET', '/api/orders/' + r.id)).order.bids[0]; await ok('A', 'POST', `/api/orders/${r.id}/choose`, { bid_id: bid.id });
  await fail('D', 'POST', `/api/orders/${r.id}/start`, {}, 409);   // must be paid first
  const pay = await ok('A', 'POST', `/api/orders/${r.id}/pay`, {}); assert.equal(pay.amount, 636); await ok('A', 'POST', `/api/pay/sim/${pay.ref}/complete`, {});
  await ok('D', 'POST', `/api/orders/${r.id}/start`, {});
  const img = 'data:image/png;base64,' + Buffer.from('p').toString('base64');
  const rc = await ok('D', 'POST', `/api/orders/${r.id}/receipt`, { receipt: img, item: img, cost: 580 }); assert.equal(rc.needs_approval, false);
  await ok('D', 'POST', `/api/orders/${r.id}/onway`, {}); await ok('D', 'POST', `/api/orders/${r.id}/deliver`, {});
  assert.equal((await ok('C', 'GET', '/api/admin/summary')).refunds.find(x => x.order_id === r.id).amount, 20);   // overpaid 600 est vs 580 actual
  const w = await ok('D', 'GET', '/api/wallet'); assert.equal(w.withdrawable, 30 + (36 - 6) + 580);
  await fail('D', 'POST', '/api/wallet/withdraw', { amount: w.withdrawable + 1 }, 400);
  await ok('D', 'POST', '/api/wallet/withdraw', { amount: 100 });
  const rq = (await ok('C', 'GET', '/api/admin/summary')).requests.find(x => x.kind === 'withdraw');
  await ok('C', 'POST', '/api/admin/requests/' + rq.id, { action: 'done' });
  assert.equal((await ok('D', 'GET', '/api/wallet')).withdrawable, w.withdrawable - 100);
});
await t('online disabled by default config', async () => {
  const e2 = { ...env, PAYMENTS_SIMULATED: undefined };
  const h = { 'content-type': 'application/json', cookie: jar.A };
  const r = await worker.fetch(new Request('https://x.test/api/orders', { method: 'POST', headers: h, body: JSON.stringify({ type: 'free', title: 'طلب كبير', pickup: 'مكان أ', dropoff: 'مكان ب', km: 4, est_value: 600, pay: 'online' }) }), e2);
  assert.equal(r.status, 400);
});
await t('no-offers sweep + raise/extend', async () => {
  const r = await ok('E', 'POST', '/api/orders', { type: 'errand', title: 'مشوار بدون عروض', pickup: 'مكان أ', dropoff: 'مكان ب', km: 3, pay: 'cash' });
  env.DB.raw.exec(`UPDATE orders SET bid_ends=${Date.now() - 1000} WHERE id=${r.id}`);
  let o = (await ok('E', 'GET', '/api/orders/' + r.id)).order; assert.equal(o.status, 'nooffers');
  const g = o.guide; await ok('E', 'POST', `/api/orders/${r.id}/raise`, {});
  o = (await ok('E', 'GET', '/api/orders/' + r.id)).order; assert.equal(o.status, 'bidding'); assert.ok(o.guide > g);
  env.DB.raw.exec(`UPDATE orders SET bid_ends=${Date.now() - 1000} WHERE id=${r.id}`);
  await ok('E', 'POST', `/api/orders/${r.id}/extend`, {});
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
