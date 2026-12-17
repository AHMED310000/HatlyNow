import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { DB: makeDB(), APP_SECRET: 'test-secret-test-secret', ADMIN_PHONES: "01000000003", CREDIT_LIMIT: '600', OTP_DEBUG: '1' };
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
let n = 0;
const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; });
const img = 'data:image/jpeg;base64,' + Buffer.from('fakejpeg').toString('base64');
const good = { vehicle: 'سيارة', national_id: '29001010100013', id_front: img, id_back: img, selfie: img, license: img };
await login('A', '01000000001', 'مندوب أ'); await login('B', '01000000002', 'مندوب ب'); await login('C', '01000000003', 'إدارة'); await login('M', '01000000004', 'عميل');
const reg = (who, d) => call(who, 'POST', '/api/courier/register', d);
await t('validation: bad id, minor, missing photos/license rejected', async () => {
  for (const d of [{ ...good, national_id: '123' }, { ...good, national_id: '29013320100013' }, { ...good, national_id: '41001010100013' }, { ...good, national_id: '31001010100013' } /* 2010 -> minor */,
    { ...good, id_front: undefined }, { ...good, selfie: 'data:text/html;base64,AAAA' }, { ...good, license: undefined }]) assert.equal((await reg('A', d)).s, 400, JSON.stringify(d).slice(0, 80));
  assert.equal((await reg('A', { ...good, vehicle: 'دراجة', license: undefined })).s, 200);    // bike: licence not required
  await ok('C', 'GET', '/api/admin/summary');
});
await t('admin sees pending applicant: last4 + docs; only admin can open documents', async () => {
  const c = (await ok('C', 'GET', '/api/admin/summary')).couriers.find(x => x.name === 'مندوب أ');
  assert.equal(c.national_id_last4, '0013'); assert.deepEqual(c.docs.sort(), ['id_back', 'id_front', 'selfie']); assert.equal(JSON.stringify(c).includes('29001010100013'), false);
  const doc = await worker.fetch(new Request(`https://x.test/api/admin/kyc/${c.id}/selfie`, { headers: { cookie: jar.C } }), env); assert.equal(doc.status, 200); assert.equal(doc.headers.get('cache-control'), 'no-store'); assert.equal(doc.headers.get('content-type'), 'image/jpeg');
  await fail('A', 'GET', `/api/admin/kyc/${c.id}/selfie`, null, 404); await fail('M', 'GET', `/api/admin/kyc/${c.id}/id_front`, null, 404);
  globalThis.__a = c.id;
});
await t('full national id is never stored in plain text; same id on another account refused', async () => {
  const dump = JSON.stringify(env.DB.raw.prepare('select * from users').all()); assert.equal(dump.includes('29001010100013'), false);
  assert.equal((await reg('B', { ...good, vehicle: 'دراجة' })).s, 409);
});
await t('approval requires documents; rejection stores reason, deletes documents, allows re-apply', async () => {
  env.DB.raw.exec("DELETE FROM kyc_docs WHERE user_id=" + __a + " AND kind='selfie'");
  await fail('C', 'POST', '/api/admin/couriers/' + __a, { action: 'approve' }, 409);
  await ok('C', 'POST', '/api/admin/couriers/' + __a, { action: 'reject', reason: 'صورة البطاقة غير واضحة' });
  assert.equal(env.DB.raw.prepare('select count(*) n from kyc_docs where user_id=?').get(__a).n, 0);
  const me = await ok('A', 'GET', '/api/me'); assert.equal(me.courier_status, 'rejected'); assert.equal(me.reject_reason, 'صورة البطاقة غير واضحة');
  assert.equal((await reg('A', { ...good, vehicle: 'دراجة' })).s, 200);   // same user, same id: fine
  await ok('C', 'POST', '/api/admin/couriers/' + __a, { action: 'approve' });
  const m2 = await ok('A', 'GET', '/api/me'); assert.equal(m2.courier_status, 'approved'); assert.equal(m2.reject_reason, null);
  assert.equal((await reg('A', good)).s, 409);
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
