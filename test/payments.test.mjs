import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: "01000000003", CREDIT_LIMIT: '600', PAYMOB_API_KEY: 'k', PAYMOB_INTEGRATION_ID: '77', PAYMOB_IFRAME_ID: '555', PAYMOB_HMAC: 'hmac-secret' };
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
import nc from 'node:crypto';
let n = 0; const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; });
const calls = [];
globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body); calls.push({ url, b });
  if (url.endsWith('/auth/tokens')) return Response.json({ token: 'AUTH' });
  if (url.endsWith('/ecommerce/orders')) return Response.json({ id: 9001 });
  if (url.endsWith('/payment_keys')) return Response.json({ token: 'PKEY' });
  return new Response('{}', { status: 500 });
};
const FIELDS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'];
const sign = obj => nc.createHmac('sha512', 'hmac-secret').update(FIELDS.map(f => String(f.split('.').reduce((a, k) => a[k], obj))).join('')).digest('hex');
const txn = (ref, cents, over = {}) => ({ type: 'TRANSACTION', obj: { id: 5, amount_cents: cents, created_at: '2026-12-16T10:00:00.1', currency: 'EGP', error_occured: false, has_parent_transaction: false, integration_id: 77, is_3d_secure: true, is_auth: false, is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false, order: { id: 9001, merchant_order_id: ref }, owner: 1, pending: false, source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' }, success: true, ...over } });
const hook = async (payload, hmac) => worker.fetch(new Request('https://x.test/api/pay/paymob/webhook?hmac=' + (hmac ?? sign(payload.obj)), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }), env);
await login('A', '01000000001', 'عميل أول'); await login('B', '01000000002', 'مندوب'); await login('C', '01000000003', 'إدارة'); await login('X', '01000000009', 'غريب');
await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' });
for (const c of (await ok('C', 'GET', '/api/admin/summary')).couriers) await ok('C', 'POST', '/api/admin/couriers/' + c.id, { action: 'approve' });
async function assigned(extra = {}) {
  const o = await ok('A', 'POST', '/api/orders', { type: 'food', title: 'وجبة', pickup: 'مطعم أ', dropoff: 'عنوان', km: 4, est_value: 100, pay: 'online', ...extra });
  await ok('B', 'POST', `/api/orders/${o.id}/accept`, {}); return o.id;
}
const state = async id => (await ok('A', 'GET', '/api/orders/' + id)).order;
let oid, ref;
await t('paymob checkout: server-computed amount, correct gateway calls, iframe url', async () => {
  oid = await assigned(); const o = await state(oid); assert.equal(o.pay_info.due, o.price + 100);
  const r = await ok('A', 'POST', `/api/orders/${oid}/pay`, {}); ref = r.ref;
  assert.equal(r.amount, o.price + 100); assert.match(r.url, /iframes\/555\?payment_token=PKEY$/);
  const pk = calls.find(c => c.url.endsWith('/payment_keys')).b; assert.equal(pk.amount_cents, r.amount * 100); assert.equal(pk.integration_id, 77); assert.equal(pk.currency, 'EGP');
  assert.equal(calls.find(c => c.url.endsWith('/ecommerce/orders')).b.merchant_order_id, ref);
  await fail('X', 'POST', `/api/orders/${oid}/pay`, {}, 404); await fail('B', 'POST', `/api/orders/${oid}/pay`, {}, 404);
});
await t('webhook: bad/missing signature rejected; courier still blocked', async () => {
  const p = txn(ref, (await state(oid)).pay_info.due * 100);
  assert.equal((await hook(p, 'deadbeef')).status, 401); assert.equal((await hook(p, '')).status, 401);
  await fail('B', 'POST', `/api/orders/${oid}/start`, {}, 409);
});
await t('webhook: failed/pending/wrong amount/wrong currency ignored', async () => {
  const due = (await state(oid)).pay_info.due;
  for (const p of [txn(ref, due * 100, { success: false }), txn(ref, due * 100, { pending: true }), txn(ref, due * 100 - 100), txn(ref, due * 100, { currency: 'USD' })]) assert.equal((await hook(p)).status, 200);
  assert.equal((await state(oid)).pay_info.paid, 0);
});
await t('webhook: valid signed success credits order once (replay is harmless); courier unblocked', async () => {
  const due = (await state(oid)).pay_info.due, p = txn(ref, due * 100);
  assert.equal((await hook(p)).status, 200); assert.equal((await hook(p)).status, 200);
  const o = await state(oid); assert.equal(o.pay_info.paid, due); assert.equal(o.pay_info.due, 0);
  await ok('B', 'POST', `/api/orders/${oid}/start`, {});
  await fail('A', 'POST', `/api/orders/${oid}/pay`, {}, 409);
});
await t('cancel after payment: courier compensated from paid money, remainder refunded, nothing owed', async () => {
  const o = await state(oid); const quote = o.cancel_quote;
  await ok('A', 'POST', `/api/orders/${oid}/cancel`, { comp: quote });
  const f = (await ok('C', 'GET', '/api/admin/summary')).refunds.find(x => x.order_id === oid); assert.equal(f.amount, o.pay_info.paid - quote);
  assert.equal((await ok('A', 'GET', '/api/me')).owed, 0);
  assert.equal((await state(oid)).refund.status, 'pending');
  await ok('C', 'POST', '/api/admin/refunds/' + f.id, { action: 'done' }); await fail('C', 'POST', '/api/admin/refunds/' + f.id, { action: 'done' }, 409); await fail('A', 'POST', '/api/admin/refunds/' + f.id, {}, 404);
});
await t('payment arriving after the order was cancelled becomes a refund, not a credit', async () => {
  const id = await assigned(); const r = await ok('A', 'POST', `/api/orders/${id}/pay`, {});
  await ok('A', 'POST', `/api/orders/${id}/cancel`, { comp: 0 });
  assert.equal((await hook(txn(r.ref, r.amount * 100))).status, 200);
  const f = (await ok('C', 'GET', '/api/admin/summary')).refunds.find(x => x.order_id === id); assert.equal(f.amount, r.amount); assert.equal((await state(id)).pay_info.paid, 0);
});
await t('free order: price difference needs a top-up payment before onway', async () => {
  const o = await ok('A', 'POST', '/api/orders', { type: 'free', title: 'شراء', pickup: 'متجر', dropoff: 'عنوان', km: 3, est_value: 50, pay: 'online' });
  await ok('B', 'POST', `/api/orders/${o.id}/bid`, { price: 30, eta: 5 });
  const bid = (await state(o.id)).bids[0]; await ok('A', 'POST', `/api/orders/${o.id}/choose`, { bid_id: bid.id });
  let st = await state(o.id); assert.equal(st.pay_info.due, 80);
  const pay = async () => { const r = await ok('A', 'POST', `/api/orders/${o.id}/pay`, {}); await hook(txn(r.ref, r.amount * 100)); return r.amount; };
  assert.equal(await pay(), 80); await ok('B', 'POST', `/api/orders/${o.id}/start`, {});
  const img = 'data:image/png;base64,' + Buffer.from('p').toString('base64');
  assert.equal((await ok('B', 'POST', `/api/orders/${o.id}/receipt`, { receipt: img, item: img, cost: 70 })).needs_approval, true);
  await ok('A', 'POST', `/api/orders/${o.id}/diff`, { approve: true });
  st = await state(o.id); assert.equal(st.pay_info.due, 20);
  await fail('B', 'POST', `/api/orders/${o.id}/onway`, {}, 409);
  assert.equal(await pay(), 20); await ok('B', 'POST', `/api/orders/${o.id}/onway`, {}); await ok('B', 'POST', `/api/orders/${o.id}/deliver`, {});
  assert.equal((await ok('C', 'GET', '/api/admin/summary')).refunds.some(x => x.order_id === o.id), false);
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
