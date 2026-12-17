import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
import assert from 'node:assert/strict';

const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', ADMIN_PHONES: "01000000003", CREDIT_LIMIT: '600', WHATSAPP_TOKEN: 'tok', WHATSAPP_PHONE_ID: '1234', WHATSAPP_TEMPLATE: 'hatly_otp' };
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
const sent = []; let status = 200;
globalThis.fetch = async (url, init) => { sent.push({ url, init, b: JSON.parse(init.body) }); return new Response(status === 200 ? '{"messages":[{"id":"x"}]}' : '{"error":{"message":"bad"}}', { status }); };
await t('whatsapp: template payload with code, number without +, bearer token; code NOT returned to the client', async () => {
  const a = await ok('A', 'POST', '/api/auth/request', { phone: '01143379900' });
  assert.equal(a.debugCode, undefined);
  const m = sent[0]; assert.equal(m.url, 'https://graph.facebook.com/v21.0/1234/messages'); assert.equal(m.init.headers.authorization, 'Bearer tok');
  assert.equal(m.b.to, '201143379900'); assert.equal(m.b.type, 'template'); assert.equal(m.b.template.name, 'hatly_otp'); assert.equal(m.b.template.language.code, 'ar');
  const code = m.b.template.components[0].parameters[0].text; assert.match(code, /^\d{6}$/); assert.equal(m.b.template.components[1].parameters[0].text, code);
  const v = await ok('A', 'POST', '/api/auth/verify', { phone: '01143379900', code, name: 'أحمد' }); assert.equal(v.name, 'أحمد');
});
await t('whatsapp: provider failure -> 502 and no code leaks', async () => {
  status = 400; const x = await call('B', 'POST', '/api/auth/request', { phone: '01143379901' }); assert.equal(x.s, 502); assert.equal(JSON.stringify(x.j).includes('debugCode'), false); status = 200;
});
await t('button can be disabled for templates without copy-code button', async () => {
  env.WHATSAPP_BUTTON = '0'; sent.length = 0; await ok('C', 'POST', '/api/auth/request', { phone: '01143379902' }); assert.equal(sent[0].b.template.components.length, 1); delete env.WHATSAPP_BUTTON;
});
await t('no provider configured and debug off -> 503, never a debug code', async () => {
  for (const k of ['WHATSAPP_TOKEN']) delete env[k]; const x = await call('D', 'POST', '/api/auth/request', { phone: '01143379903' }); assert.equal(x.s, 503); assert.equal(x.j.debugCode, undefined);
});
console.log(process.exitCode ? 'SOME TESTS FAILED' : 'ALL PASSED');
