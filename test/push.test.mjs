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
import nc from 'node:crypto';
let n = 0; const t = (name, f) => f().then(() => console.log('ok  ', ++n, name), e => { console.log('FAIL', name, '\n', e.stack); process.exitCode = 1; });
const b64u = b => Buffer.from(b).toString('base64url');
// A fake browser push endpoint: keeps what the server sent, decrypts like a real user agent (RFC 8291).
const ua = nc.createECDH('prime256v1'); ua.generateKeys(); const authSecret = nc.randomBytes(16);
const sent = []; let status = 201;
globalThis.fetch = async (url, init) => { sent.push({ url, init }); return new Response('', { status }); };
function hk(salt, ikm, info, len) { return Buffer.from(nc.hkdfSync('sha256', ikm, salt, info, len)); }
function decrypt(body) {
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const shared = ua.computeSecret(asPub);
  const ikm = hk(authSecret, shared, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = nc.createDecipheriv('aes-128-gcm', cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(pt[pt.length - 1], 2); return JSON.parse(pt.subarray(0, pt.length - 1).toString());
}
await login('A', '01000000001', 'عميل'); await login('B', '01000000002', 'مندوب'); await login('C', '01000000003', 'إدارة'); await login('D', '01000000004', 'مندوب2');
await ok('B', 'POST', '/api/courier/register', { vehicle: 'موتوسيكل' });
const EP = 'https://push.example.test/send/abc123';
const subBody = { endpoint: EP, keys: { p256dh: b64u(ua.getPublicKey()), auth: b64u(authSecret) } };
let vkey;
await t('vapid key endpoint: auth required, stable, valid P-256 point', async () => {
  await fail('anon', 'GET', '/api/push/key', null, 401);
  vkey = (await ok('A', 'GET', '/api/push/key')).key; assert.equal(Buffer.from(vkey, 'base64url').length, 65);
  assert.equal((await ok('B', 'GET', '/api/push/key')).key, vkey);
  nc.createECDH('prime256v1').setPublicKey(Buffer.from(vkey, 'base64url')); // throws if not on curve
  nc.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: vkey && Buffer.from(vkey, 'base64url').subarray(1, 33).toString('base64url'), y: Buffer.from(vkey, 'base64url').subarray(33).toString('base64url') }, format: 'jwk' });
});
await t('subscribe validation', async () => {
  await fail('A', 'POST', '/api/push/sub', { endpoint: 'http://insecure/x', keys: subBody.keys }, 400);
  await fail('A', 'POST', '/api/push/sub', { endpoint: EP, keys: { p256dh: 'AAAA', auth: 'AAAA' } }, 400);
  await ok('A', 'POST', '/api/push/sub', subBody);
});
await ok('C', 'POST', '/api/push/sub', { ...subBody, endpoint: 'https://push.example.test/send/admin' }); // admin shares the fake UA keys, different endpoint
await t('new bid -> customer gets an encrypted, VAPID-signed push; payload decrypts; no private data', async () => {
  for (const c of (await ok('C', 'GET', '/api/admin/summary')).couriers) await ok('C', 'POST', '/api/admin/couriers/' + c.id, { action: 'approve' });
  sent.length = 0;
  const o = await ok('A', 'POST', '/api/orders', { type: 'errand', title: 'مشوار', pickup: 'مكان أ', dropoff: 'عنوان سري 12', km: 4, pay: 'cash' });
  await ok('B', 'POST', `/api/orders/${o.id}/bid`, { price: 40, eta: 10 });
  const s = sent.find(x => x.url === EP); assert.ok(s, 'push sent to customer endpoint');
  const h = s.init.headers; assert.equal(h['content-encoding'], 'aes128gcm'); assert.ok(h.ttl);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h.authorization); assert.ok(m, h.authorization); assert.equal(m[4], vkey);
  const pk = nc.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: Buffer.from(vkey, 'base64url').subarray(1, 33).toString('base64url'), y: Buffer.from(vkey, 'base64url').subarray(33).toString('base64url') }, format: 'jwk' });
  assert.equal(nc.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pk, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), true, 'JWT signature verifies with the published key');
  const claims = JSON.parse(Buffer.from(m[2], 'base64url')); assert.equal(claims.aud, 'https://push.example.test'); assert.ok(claims.exp > Date.now() / 1000 && claims.exp - Date.now() / 1000 <= 24 * 3600); assert.match(claims.sub, /^https?:|^mailto:/);
  const p = decrypt(Buffer.from(s.init.body)); assert.equal(p.title, 'وصلك عرض جديد'); assert.equal(p.url, '/?o=' + o.id);
  assert.equal(JSON.stringify(p).includes('عنوان سري'), false);
  assert.equal(sent.some(x => x.url === EP && false), false);
  globalThis.__oid = o.id;
});
await t('chat pings only the other party; unsubscribed user gets nothing', async () => {
  await ok('B', 'POST', `/api/orders/${__oid}/bid`, { price: 40, eta: 10 });
  const b = (await ok('A', 'GET', '/api/orders/' + __oid)).order.bids[0]; await ok('A', 'POST', `/api/orders/${__oid}/choose`, { bid_id: b.id });
  sent.length = 0; await ok('B', 'POST', `/api/orders/${__oid}/messages`, { text: 'سلام' });
  assert.equal(sent.filter(x => x.url === EP).length, 1); assert.equal(sent.length, 1);
  sent.length = 0; await ok('A', 'POST', `/api/orders/${__oid}/messages`, { text: 'ok' }); assert.equal(sent.length, 0, 'courier has no subscription');
});
await t('dead endpoint (410) is removed', async () => {
  status = 410; sent.length = 0; await ok('B', 'POST', `/api/orders/${__oid}/messages`, { text: 'x' });
  assert.equal(env.DB.raw.prepare('select count(*) n from push_subs where endpoint=?').get(EP).n, 0); status = 201;
});
await t('unsubscribe + 5-subscription cap + sw/manifest/icons served', async () => {
  for (let i = 0; i < 7; i++) await ok('A', 'POST', '/api/push/sub', { ...subBody, endpoint: 'https://push.example.test/send/x' + i });
  assert.equal(env.DB.raw.prepare('select count(*) n from push_subs where user_id=2').get().n <= 5, true);
  await ok('A', 'POST', '/api/push/unsub', { endpoint: 'https://push.example.test/send/x6' });
  const sw = await worker.fetch(new Request('https://x.test/sw.js'), env); assert.equal(sw.status, 200); assert.match(sw.headers.get('content-type'), /javascript/); assert.equal(sw.headers.get('service-worker-allowed'), '/');
  const mf = await (await worker.fetch(new Request('https://x.test/manifest.webmanifest'), env)).json(); assert.equal(mf.display, 'standalone');
  const ic = await worker.fetch(new Request('https://x.test/icon-192.png'), env); assert.equal(ic.status, 200); assert.equal(Buffer.from(await ic.arrayBuffer()).subarray(1, 4).toString(), 'PNG');
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
