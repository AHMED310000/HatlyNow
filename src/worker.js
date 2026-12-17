// Hatly Now — Phase 1 backend: accounts (phone OTP), orders/bids, server-side wallet.
// Cloudflare Worker + D1. No dependencies.
import INDEX_HTML from './index.html';
import KEY_TXT from './validation-key.txt';
import SW_JS from './sw.js';
import ICONS from './icons.json';

/* ------------------------------------------------------------------ config */
const BID_MS = 90000, EXT_MS = 60000, RAISE = 0.12, HIGH = 500;
const COMM_FEE = 0.18, COMM_STORE = 0.20;
const OPEN_ORDER_CAP = 10, STALE_MS = 24 * 3600e3;
const TYPES = { free: { bid: true }, errand: { bid: true }, food: { bid: false }, store: { bid: false } };
const floorOf = km => Math.round(10 + 4 * km);
const guideOf = km => Math.round(floorOf(km) * 1.4 / 5) * 5;
const fixedOf = km => Math.round(12 + 5 * km);
const creditLimit = env => Number(env.CREDIT_LIMIT) || 150;
const paymobOn = env => !!(env.PAYMOB_API_KEY && env.PAYMOB_INTEGRATION_ID && env.PAYMOB_IFRAME_ID && env.PAYMOB_HMAC);
const provider = env => paymobOn(env) ? 'paymob' : env.PAYMENTS_SIMULATED === '1' ? 'sim' : null;
const onlineOn = env => !!provider(env);
const now = () => Date.now();
const ROAD = 1.3, LOC_FRESH = 5 * 60e3, BID_RADIUS = 15, MATCH_RADIUS = 10, LOC_THROTTLE = 2000;
const inEgypt = (lat, lng) => lat >= 21.5 && lat <= 32 && lng >= 24.5 && lng <= 37;
const num = v => (v === null || v === undefined || v === '') ? NaN : Number(v);
function hav(a, b, c, d) { const R = 6371, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b); const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }

/* ----------------------------------------------------------------- helpers */
class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.msg = msg; this.extra = extra; } }
const bad = m => new HttpError(400, m);
const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY' };
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC, ...h } });
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const b64u = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const safeEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
function otpCode() { const u = new Uint32Array(1); let x; do { crypto.getRandomValues(u); x = u[0]; } while (x >= 4294000000); return String(x % 1000000).padStart(6, '0'); }
function secret(env) { if (!env.APP_SECRET || env.APP_SECRET.length < 16) throw new HttpError(500, 'الخادم غير مُهيّأ (APP_SECRET)'); return env.APP_SECRET; }

const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);
const one = (env, sql, ...a) => q(env, sql, ...a).first();
const all = async (env, sql, ...a) => (await q(env, sql, ...a).all()).results;
const run = async (env, sql, ...a) => (await q(env, sql, ...a).run()).meta.changes;

async function body(req) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) throw new HttpError(415, 'نوع البيانات غير مدعوم');
  const t = await req.text();
  if (t.length > 2_000_000) throw new HttpError(413, 'الحجم كبير');
  try { const o = JSON.parse(t || '{}'); return o && typeof o === 'object' ? o : {}; } catch { throw bad('بيانات غير صالحة'); }
}
function str(v, min, max, label) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim();
  if (s.length < min) throw bad(`${label} مطلوب`);
  if (s.length > max) throw bad(`${label} طويل جداً`);
  return s;
}
const int = (v, min, max, label) => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < min || n > max) throw bad(`${label} غير صحيح`); return n; };

function normPhone(s) {
  s = String(s || '').replace(/[\s\-()]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (/^01[0125]\d{8}$/.test(s)) s = '+2' + s;
  else if (/^201[0125]\d{8}$/.test(s)) s = '+' + s;
  else if (/^00201[0125]\d{8}$/.test(s)) s = '+' + s.slice(2);
  return /^\+201[0125]\d{8}$/.test(s) ? s : null;
}
const isAdmin = (env, u) => (env.ADMIN_PHONES || '').split(',').map(normPhone).filter(Boolean).includes(u.phone);

/* -------------------------------------------------------------------- auth */
const waOn = env => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID && env.WHATSAPP_TEMPLATE);
// WhatsApp Cloud API (Meta). Needs an approved *authentication* template whose body is "{{1}}" (the code); set WHATSAPP_BUTTON=0 for templates without a copy-code button.
async function deliverWhatsApp(env, phone, code) {
  const comps = [{ type: 'body', parameters: [{ type: 'text', text: code }] }];
  if (env.WHATSAPP_BUTTON !== '0') comps.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] });
  const r = await fetch(`https://graph.facebook.com/${env.WHATSAPP_API_VERSION || 'v21.0'}/${encodeURIComponent(env.WHATSAPP_PHONE_ID)}/messages`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.WHATSAPP_TOKEN },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: phone.replace('+', ''), type: 'template', template: { name: env.WHATSAPP_TEMPLATE, language: { code: env.WHATSAPP_LANG || 'ar' }, components: comps } }),
  });
  if (!r.ok) { console.error('whatsapp otp failed', r.status, (await r.text().catch(() => '')).slice(0, 300)); throw new HttpError(502, 'تعذّر إرسال الكود، حاول لاحقاً'); }
}
async function deliverOtp(env, phone, code) {
  if (waOn(env)) return deliverWhatsApp(env, phone, code);
  if (!env.OTP_WEBHOOK_URL) throw new HttpError(503, 'خدمة إرسال الكود غير مفعّلة بعد');
  const r = await fetch(env.OTP_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(env.OTP_WEBHOOK_TOKEN ? { authorization: 'Bearer ' + env.OTP_WEBHOOK_TOKEN } : {}) },
    body: JSON.stringify({ phone, code, message: `كود الدخول إلى Hatly Now: ${code}` }),
  });
  if (!r.ok) throw new HttpError(502, 'تعذّر إرسال الكود، حاول لاحقاً');
}
async function hAuthRequest({ req, env }) {
  const b = await body(req);
  const phone = normPhone(b.phone);
  if (!phone) throw bad('رقم الهاتف غير صحيح');
  const key = secret(env);
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  const since = now() - 3600e3;
  const byPhone = await one(env, 'SELECT COUNT(*) n FROM otps WHERE phone=? AND created_at>?', phone, since);
  const byIp = await one(env, 'SELECT COUNT(*) n FROM otps WHERE ip=? AND created_at>?', ip, since);
  if (byPhone.n >= 5 || byIp.n >= 20) throw new HttpError(429, 'محاولات كثيرة. حاول بعد ساعة');
  const code = otpCode();
  await run(env, 'INSERT INTO otps(phone,code_hash,ip,created_at,expires_at) VALUES(?,?,?,?,?)', phone, await hmac(key, phone + ':' + code), ip, now(), now() + 300e3);
  const dbg = env.OTP_DEBUG === '1';
  if (!dbg) await deliverOtp(env, phone, code);
  const user = await one(env, 'SELECT id FROM users WHERE phone=?', phone);
  return json({ ok: true, isNew: !user, ...(dbg ? { debugCode: code } : {}) });
}
async function hAuthVerify({ req, env }) {
  const b = await body(req);
  const phone = normPhone(b.phone);
  const code = String(b.code || '').trim();
  if (!phone || !/^\d{6}$/.test(code)) throw bad('بيانات غير صحيحة');
  const row = await one(env, 'SELECT * FROM otps WHERE phone=? AND used=0 AND expires_at>? ORDER BY id DESC LIMIT 1', phone, now());
  if (!row) throw bad('انتهت صلاحية الكود. اطلب كوداً جديداً');
  if (await run(env, 'UPDATE otps SET attempts=attempts+1 WHERE id=? AND attempts<5', row.id) !== 1) throw new HttpError(429, 'تجاوزت عدد المحاولات. اطلب كوداً جديداً');
  if (!safeEq(await hmac(secret(env), phone + ':' + code), row.code_hash)) throw bad('الكود غير صحيح');
  if (await run(env, 'UPDATE otps SET used=1 WHERE id=? AND used=0', row.id) !== 1) throw bad('تم استخدام الكود');
  let user = await one(env, 'SELECT * FROM users WHERE phone=?', phone);
  if (!user) {
    const name = str(b.name, 2, 60, 'الاسم');
    await run(env, 'INSERT OR IGNORE INTO users(phone,name,created_at) VALUES(?,?,?)', phone, name, now());
    user = await one(env, 'SELECT * FROM users WHERE phone=?', phone);
  }
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  await run(env, 'INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)', await sha256(token), user.id, now(), now() + 30 * 86400e3);
  await run(env, 'DELETE FROM sessions WHERE expires_at<?', now());
  return json(await meJson(env, user), 200, { 'set-cookie': `hn_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${30 * 86400}` });
}
async function getUser(req, env) {
  const m = /(?:^|;\s*)hn_session=([\w-]{20,80})/.exec(req.headers.get('cookie') || '');
  if (!m) return null;
  return one(env, 'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?', await sha256(m[1]), now());
}
async function hLogout({ req, env }) {
  const m = /(?:^|;\s*)hn_session=([\w-]{20,80})/.exec(req.headers.get('cookie') || '');
  if (m) await run(env, 'DELETE FROM sessions WHERE token_hash=?', await sha256(m[1]));
  return json({ ok: true }, 200, { 'set-cookie': 'hn_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' });
}

/* ------------------------------------------------------------------ wallet */
async function balances(env, uid) {
  const rows = await all(env, 'SELECT bucket, COALESCE(SUM(amount),0) s FROM ledger WHERE user_id=? GROUP BY bucket', uid);
  const b = { withdrawable: 0, dues: 0, owed: 0 };
  for (const r of rows) b[r.bucket] = r.s;
  const pend = await all(env, "SELECT kind, COALESCE(SUM(amount),0) s FROM requests WHERE user_id=? AND status='pending' GROUP BY kind", uid);
  b.pending_withdraw = 0; b.pending_settle = 0;
  for (const r of pend) b['pending_' + r.kind] = r.s;
  return b;
}
async function meJson(env, u) {
  const b = await balances(env, u.id);
  return {
    id: u.id, name: u.name, phone: u.phone, courier_status: u.courier_status, vehicle: u.vehicle, reject_reason: u.courier_status === 'rejected' ? u.reject_reason : null, ratings: Object.fromEntries(await Promise.all(['courier', 'customer'].map(async r => { const x = await one(env, 'SELECT ROUND(AVG(stars),1) avg, COUNT(*) n FROM ratings WHERE ratee_id=? AND role=?', u.id, r); return [r, x.n ? { avg: x.avg, n: x.n } : null]; }))),
    is_admin: isAdmin(env, u), owed: b.owed,
    config: { online_enabled: onlineOn(env), payments_mode: provider(env), high_value: HIGH, credit_limit: creditLimit(env), bid_ms: BID_MS },
    server_now: now(),
  };
}
async function hWallet({ env, user }) {
  need(user.courier_status === 'approved', 'هذه الميزة للمناديب المعتمدين');
  const b = await balances(env, user.id);
  const deliveries = await all(env, "SELECT id,title,pay,rec_item item,rec_fee fee,rec_comm comm,rec_net net,rec_reimb reimb,comm_on,delivered_at FROM orders WHERE courier_id=? AND status='delivered' ORDER BY delivered_at DESC LIMIT 30", user.id);
  const requests = await all(env, 'SELECT id,kind,amount,status,created_at FROM requests WHERE user_id=? ORDER BY id DESC LIMIT 20', user.id);
  return json({
    withdrawable: b.withdrawable, dues: b.dues, limit: creditLimit(env),
    pending_withdraw: b.pending_withdraw, pending_settle: b.pending_settle,
    deliveries: deliveries.map(d => ({ ...d, onCourier: d.comm_on === 'courier' })), requests, server_now: now(),
  });
}
async function hRequest({ req, env, user }, kind) {
  need(user.courier_status === 'approved', 'هذه الميزة للمناديب المعتمدين');
  const b = await body(req);
  const amount = int(b.amount, 1, 1e7, 'المبلغ');
  const bal = await balances(env, user.id);
  const room = kind === 'withdraw' ? bal.withdrawable - bal.pending_withdraw : bal.dues - bal.pending_settle;
  if (amount > room) throw bad(kind === 'withdraw' ? 'المبلغ أكبر من رصيدك القابل للسحب' : 'المبلغ أكبر من المستحقات');
  await run(env, 'INSERT INTO requests(user_id,kind,amount,created_at) VALUES(?,?,?,?)', user.id, kind, amount, now());
  return json({ ok: true });
}
// Realtime nudges: tiny "something changed" events sent over WebSockets (no private data in them).
async function pub(env, targets, ev) {
  if (!env.HUB) return;
  try {
    const to = (targets.to || []).filter(Boolean);
    await env.HUB.get(env.HUB.idFromName('main')).fetch('https://hub/publish', { method: 'POST', body: JSON.stringify({ to, couriers: !!targets.couriers, ev }) });
  } catch (e) { console.error('pub failed', e && e.message); }
}
async function adminIds(env) {
  const phones = (env.ADMIN_PHONES || '').split(',').map(normPhone).filter(Boolean);
  if (!phones.length) return [];
  return (await all(env, `SELECT id FROM users WHERE phone IN (${phones.map(() => '?').join(',')})`, ...phones)).map(r => r.id);
}
const need = (cond, msg, status = 403) => { if (!cond) throw new HttpError(status, msg); };

// Insert a ledger row only if the order is (still) in the expected status; UNIQUE(user,kind,ref) makes it once-only.
const ledgerIfOrder = (env, uid, kind, bucket, amount, ref, oid, status, note) =>
  q(env, 'INSERT OR IGNORE INTO ledger(user_id,kind,bucket,amount,ref,note,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND status=?)',
    uid, kind, bucket, amount, ref, note || null, now(), oid, status);




/* ------------------------------------------------------------------ ratings */
const RATE_WINDOW = 7 * 86400e3;
async function hRate({ req, env, user, params }) {
  const o = await loadOrder(env, params[0]);
  const isCust = o.customer_id === user.id, isCour = o.courier_id === user.id;
  need(isCust || isCour, 'غير مصرّح', 404);
  if (o.status !== 'delivered') throw new HttpError(409, 'يمكن التقييم بعد التسليم فقط');
  if (now() - (o.delivered_at || 0) > RATE_WINDOW) throw new HttpError(409, 'انتهت مهلة التقييم');
  const b = await body(req), stars = Math.round(Number(b.stars));
  if (!(stars >= 1 && stars <= 5)) throw bad('التقييم من 1 إلى 5');
  const comment = b.comment ? String(b.comment).trim().slice(0, 200) : null;
  if (await run(env, 'INSERT OR IGNORE INTO ratings(order_id,rater_id,ratee_id,role,stars,comment,created_at) VALUES(?,?,?,?,?,?,?)',
    o.id, user.id, isCust ? o.courier_id : o.customer_id, isCust ? 'courier' : 'customer', stars, comment, now()) !== 1) throw new HttpError(409, 'قيّمت هذا الطلب من قبل');
  await pub(env, { to: [isCust ? o.courier_id : o.customer_id] }, { t: 'me' });
  return json({ ok: true });
}

/* ---------------------------------------------------------------- payments */
// Providers: 'paymob' (Accept hosted iframe + HMAC-signed webhook) and 'sim' (test mode, confirm button in the app).
async function pj(url, data) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('paymob', url, r.status, JSON.stringify(j).slice(0, 300)); throw new HttpError(502, 'تعذّر الاتصال ببوابة الدفع. حاول لاحقاً'); }
  return j;
}
async function paymobCheckout(env, user, ref, amount) {
  const B = 'https://accept.paymob.com/api', cents = amount * 100;
  const { token } = await pj(B + '/auth/tokens', { api_key: env.PAYMOB_API_KEY });
  const ord = await pj(B + '/ecommerce/orders', { auth_token: token, delivery_needed: false, amount_cents: cents, currency: 'EGP', merchant_order_id: ref, items: [] });
  const na = 'NA', nm = (user.name || 'عميل').split(' ');
  const pk = await pj(B + '/acceptance/payment_keys', { auth_token: token, amount_cents: cents, expiration: 3600, order_id: ord.id, currency: 'EGP', integration_id: Number(env.PAYMOB_INTEGRATION_ID),
    billing_data: { apartment: na, email: 'customer@hatlynow.app', floor: na, first_name: nm[0], street: na, building: na, phone_number: user.phone, shipping_method: na, postal_code: na, city: na, country: 'EG', last_name: nm.slice(1).join(' ') || na, state: na } });
  return `https://accept.paymob.com/api/acceptance/iframes/${encodeURIComponent(env.PAYMOB_IFRAME_ID)}?payment_token=${encodeURIComponent(pk.token)}`;
}
async function hPay({ env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  const prov = provider(env); if (o.pay !== 'online' || !prov) throw bad('هذا الطلب لا يتطلب دفعاً إلكترونياً');
  const due = dueOf(o); if (due <= 0) throw new HttpError(409, 'لا يوجد مبلغ مستحق');
  const recent = await one(env, "SELECT COUNT(*) n FROM payments WHERE user_id=? AND created_at>?", user.id, now() - 60000);
  if (recent.n >= 10) throw new HttpError(429, 'محاولات كثيرة. انتظر قليلاً');
  const ref = `hn${o.id}-${b64u(crypto.getRandomValues(new Uint8Array(9)))}`;
  await run(env, 'INSERT INTO payments(order_id,user_id,provider,ref,amount,created_at) VALUES(?,?,?,?,?,?)', o.id, user.id, prov, ref, due, now());
  if (prov === 'sim') return json({ sim: true, ref, amount: due });
  return json({ url: await paymobCheckout(env, user, ref, due), ref, amount: due });
}
// Once-only: the payments row flips pending->paid exactly once; the order is credited in the same batch (or refunded if it died meanwhile).
async function applyPayment(env, ref, cents) {
  const p = await one(env, 'SELECT * FROM payments WHERE ref=?', ref);
  if (!p || p.status !== 'pending' || (cents != null && p.amount * 100 !== cents)) return false;
  const tok = b64u(crypto.getRandomValues(new Uint8Array(9))), t = now();
  const r = await env.DB.batch([
    q(env, "UPDATE payments SET status='paid',paid_at=?,ext=? WHERE ref=? AND status='pending'", t, tok, ref),
    q(env, "UPDATE orders SET paid_amount=paid_amount+?,updated_at=? WHERE id=? AND status IN ('assigned','buying','ontheway') AND EXISTS(SELECT 1 FROM payments WHERE ref=? AND ext=?)", p.amount, t, p.order_id, ref, tok),
    q(env, "INSERT INTO refunds(order_id,user_id,amount,reason,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM payments WHERE ref=? AND ext=?) AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status IN ('cancelled','delivered')) ON CONFLICT(order_id) DO UPDATE SET amount=amount+excluded.amount", p.order_id, p.user_id, p.amount, 'دفعة وصلت بعد إغلاق الطلب', t, ref, tok, p.order_id),
  ]);
  if (r[0].meta.changes !== 1) return false;
  const o = await loadOrder(env, p.order_id);
  if (r[1].meta.changes === 1) {
    await sysMsgRun(env, o.id, `تم دفع ${fmt(p.amount)} إلكترونياً.`);
    await pub(env, { to: [o.customer_id, o.courier_id] }, { t: 'order', id: o.id });
    push(env, [o.courier_id], { title: 'دفع العميل ✅', body: 'يمكنك متابعة تنفيذ الطلب', tag: 'o' + o.id, url: ordUrl(o.id) });
  } else await pub(env, { to: await adminIds(env) }, { t: 'admin' });
  return true;
}
async function hSimComplete({ env, user, params }) {
  if (provider(env) !== 'sim') throw new HttpError(404, 'غير متاح');
  const p = await one(env, 'SELECT * FROM payments WHERE ref=?', params[0]);
  need(p && p.user_id === user.id && p.provider === 'sim', 'غير مصرّح', 404);
  if (!(await applyPayment(env, p.ref, null))) throw new HttpError(409, 'تم هذا الدفع من قبل أو لم يعد صالحاً');
  return json({ ok: true });
}
const PM_FIELDS = ['amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'obj.id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id', 'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success'];
const dig = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
async function paymobHmac(secretKey, obj) {
  const msg = PM_FIELDS.map(f => { const v = f === 'obj.id' ? obj.id : dig(obj, f); return v === undefined || v === null ? '' : String(v); }).join('');
  const k = await crypto.subtle.importKey('raw', enc.encode(secretKey), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const teq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function hPaymobWebhook({ req, env, url }) {
  if (!paymobOn(env)) throw new HttpError(404, 'غير متاح');
  const b = await body(req), obj = b && b.obj;
  if (!obj || b.type && b.type !== 'TRANSACTION') return json({ ok: true });
  const given = (url.searchParams.get('hmac') || '').toLowerCase();
  if (!given || !teq(given, await paymobHmac(env.PAYMOB_HMAC, obj))) throw new HttpError(401, 'توقيع غير صحيح');
  if (obj.success !== true || obj.pending === true || obj.is_refunded === true || obj.is_voided === true || obj.currency !== 'EGP') return json({ ok: true });
  const ref = obj.order && obj.order.merchant_order_id;
  if (typeof ref === 'string') await applyPayment(env, ref, Number(obj.amount_cents));
  return json({ ok: true });
}
async function hAdminRefund({ req, env, user, params }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  const r = await one(env, 'SELECT * FROM refunds WHERE id=?', +params[0]); if (!r) throw new HttpError(404, 'غير موجود');
  if (await run(env, "UPDATE refunds SET status='done',resolved_at=? WHERE id=? AND status='pending'", now(), r.id) !== 1) throw new HttpError(409, 'تم من قبل');
  push(env, [r.user_id], { title: 'تم رد مبلغ لك', body: `${fmt(r.amount)} — راجع وسيلة الدفع`, tag: 'refund' + r.id, url: ordUrl(r.order_id) });
  return json({ ok: true });
}

/* -------------------------------------------------------------- web push */
// Web Push (RFC 8030/8291/8292), no dependencies. The VAPID key pair is derived from APP_SECRET, so nothing extra to configure.
const PENDING = []; let ORIGIN = 'https://hatlynow.invalid';
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const P256 = { p: 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn, n: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
  gx: 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n, gy: 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n };
const md = (a, m = P256.p) => ((a % m) + m) % m;
function inv(a, m = P256.p) { let [r0, r1, s0, s1] = [md(a, m), m, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return md(s0, m); }
function padd(P, Q) {
  if (!P) return Q; if (!Q) return P;
  const { p } = P256; let l;
  if (P[0] === Q[0]) { if (md(P[1] + Q[1]) === 0n) return null; l = md(3n * P[0] * P[0] - 3n) * inv(2n * P[1]) % p; } else l = md(Q[1] - P[1]) * inv(Q[0] - P[0]) % p;
  const x = md(l * l - P[0] - Q[0]); return [x, md(l * (P[0] - x) - P[1])];
}
function pmul(k, P) { let R = null; while (k > 0n) { if (k & 1n) R = padd(R, P); P = padd(P, P); k >>= 1n; } return R; }
const be32 = n => { const o = new Uint8Array(32); let x = n; for (let i = 31; i >= 0; i--) { o[i] = Number(x & 255n); x >>= 8n; } return o; };
let VAPID = null;
async function vapid(env) {
  const sec = secret(env);
  if (VAPID && VAPID.sec === sec) return VAPID;
  const h = await hmac(sec, 'hatly-vapid-v1');
  const d = BigInt('0x' + h) % (P256.n - 1n) + 1n, Q = pmul(d, [P256.gx, P256.gy]);
  const pub = new Uint8Array(65); pub[0] = 4; pub.set(be32(Q[0]), 1); pub.set(be32(Q[1]), 33);
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(be32(Q[0])), y: b64u(be32(Q[1])), d: b64u(be32(d)) }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return (VAPID = { sec, key, pub: b64u(pub) });
}
async function vapidAuth(env, endpoint) {
  const v = await vapid(env), j = o => b64u(enc.encode(JSON.stringify(o)));
  const unsigned = j({ typ: 'JWT', alg: 'ES256' }) + '.' + j({ aud: new URL(endpoint).origin, exp: Math.floor(now() / 1000) + 12 * 3600, sub: ORIGIN });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64u(new Uint8Array(sig))}, k=${v.pub}`;
}
async function hkdf(ikm, salt, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
async function encryptPush(sub, payload) {
  const ua = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(shared, auth, new Uint8Array([...enc.encode('WebPush: info\0'), ...ua, ...asPub]), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, new Uint8Array([...enc.encode(payload), 2])));
  const hdr = new Uint8Array(21 + 65); hdr.set(salt, 0); new DataView(hdr.buffer).setUint32(16, 4096); hdr[20] = 65; hdr.set(asPub, 21);
  const out = new Uint8Array(hdr.length + ct.length); out.set(hdr); out.set(ct, hdr.length); return out;
}
async function sendOne(env, sub, payload) {
  try {
    const r = await fetch(sub.endpoint, { method: 'POST', headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high', authorization: await vapidAuth(env, sub.endpoint) }, body: await encryptPush(sub, payload) });
    if (r.status === 404 || r.status === 410) await run(env, 'DELETE FROM push_subs WHERE id=?', sub.id);
    else if (!r.ok) console.error('push status', r.status);
  } catch (e) { console.error('push failed', e && e.message); }
}
// Fire-and-forget (runs after the response via waitUntil). Payload is generic text only: no addresses, phones or amounts of other people.
function push(env, ids, n) {
  ids = [...new Set((ids || []).filter(Boolean))]; if (!ids.length) return;
  PENDING.push((async () => {
    try {
      const subs = await all(env, `SELECT * FROM push_subs WHERE user_id IN (${ids.map(() => '?').join(',')})`, ...ids);
      const payload = JSON.stringify({ title: n.title, body: n.body, tag: n.tag, url: n.url || '/' });
      await Promise.all(subs.map(x => sendOne(env, x, payload)));
    } catch (e) { console.error('push error', e && e.message); }
  })());
}
const ordUrl = id => '/?o=' + id;
async function hPushKey({ env }) { return json({ key: (await vapid(env)).pub }); }
async function hPushSub({ req, env, user }) {
  const b = await body(req), ep = String(b.endpoint || ''), k = b.keys || {};
  if (!/^https:\/\/[^\s]{10,900}$/.test(ep) || typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 120 || k.auth.length > 40) throw bad('اشتراك غير صحيح');
  if (unb64u(k.p256dh).length !== 65 || unb64u(k.auth).length !== 16) throw bad('اشتراك غير صحيح');
  await run(env, `INSERT INTO push_subs(user_id,endpoint,p256dh,auth,created_at) VALUES(?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=excluded.created_at`, user.id, ep, k.p256dh, k.auth, now());
  await run(env, 'DELETE FROM push_subs WHERE user_id=? AND id NOT IN (SELECT id FROM push_subs WHERE user_id=? ORDER BY id DESC LIMIT 5)', user.id, user.id);
  return json({ ok: true });
}
async function hPushUnsub({ req, env, user }) {
  const b = await body(req); await run(env, 'DELETE FROM push_subs WHERE user_id=? AND endpoint=?', user.id, String(b.endpoint || '')); return json({ ok: true });
}
async function notifyNearby(env, o, lat, lng, radius) {
  const rows = await all(env, `SELECT l.user_id,l.lat,l.lng FROM locations l JOIN users u ON u.id=l.user_id WHERE u.courier_status='approved' AND l.updated_at>? AND l.user_id<>? LIMIT 200`, now() - LOC_FRESH, o.customer_id);
  const ids = rows.filter(r => hav(r.lat, r.lng, lat, lng) <= radius).map(r => r.user_id).slice(0, 25);
  push(env, ids, { title: 'طلب جديد قريب منك', body: o.type === 'free' || o.type === 'errand' ? 'قدّم عرضك الآن' : 'اقبل الطلب قبل غيرك', tag: 'new-order', url: ordUrl(o.id) });
}

/* ------------------------------------------------------------------ orders */
const ORDER_SQL = `SELECT o.*,
 (SELECT 1 FROM photos p WHERE p.order_id=o.id AND p.kind='receipt') has_receipt,
 (SELECT 1 FROM photos p WHERE p.order_id=o.id AND p.kind='item') has_item,
 (SELECT ROUND(AVG(stars),1) FROM ratings r WHERE r.ratee_id=o.courier_id AND r.role='courier') courier_avg,
 (SELECT COUNT(*) FROM ratings r WHERE r.ratee_id=o.courier_id AND r.role='courier') courier_n,
 (SELECT ROUND(AVG(stars),1) FROM ratings r WHERE r.ratee_id=o.customer_id AND r.role='customer') cust_avg,
 (SELECT COUNT(*) FROM ratings r WHERE r.ratee_id=o.customer_id AND r.role='customer') cust_n,
 c.name customer_name, c.phone customer_phone, k.name courier_name, k.phone courier_phone, k.vehicle courier_vehicle
 FROM orders o JOIN users c ON c.id=o.customer_id LEFT JOIN users k ON k.id=o.courier_id`;

async function sweep(env) {
  const t = now();
  await run(env, "UPDATE orders SET status='nooffers',updated_at=? WHERE status='bidding' AND bid_ends<=? AND NOT EXISTS(SELECT 1 FROM bids b WHERE b.order_id=orders.id)", t, t);
  await run(env, 'DELETE FROM locations WHERE updated_at<?', t - STALE_MS);
  await run(env, "UPDATE orders SET status='cancelled',cancelled_comp=0,updated_at=? WHERE status IN ('bidding','nooffers','matching') AND updated_at<?", t, t - STALE_MS);
}
function compOf(o) {
  if (['bidding', 'nooffers', 'matching', 'assigned'].includes(o.status)) return 0;
  if (o.status === 'buying' && !o.purchased) return o.price || 0;
  return (o.price || 0) + (o.item_cost || 0);
}
// Online orders: the customer pays (delivery fee + item value) to the platform once a courier is assigned.
const requiredOf = o => o.pay !== 'online' || !o.courier_id ? 0 : (o.price || 0) + (o.item_cost != null && o.purchased ? o.item_cost : (o.est_value || 0));
const dueOf = o => ['assigned', 'buying', 'ontheway'].includes(o.status) ? Math.max(0, requiredOf(o) - (o.paid_amount || 0)) : 0;
function view(o, u, extra = {}, isAdm = false) {
  const isCust = o.customer_id === u.id, isCour = o.courier_id === u.id;
  const party = isCust || isCour;
  return {
    id: o.id, type: o.type, title: o.title, pickup: o.pickup, dropoff: party || isAdm ? o.dropoff : null, pickup_loc: o.pickup_lat == null ? null : [o.pickup_lat, o.pickup_lng], drop_loc: o.drop_lat == null || !(party || isAdm) ? null : [o.drop_lat, o.drop_lng], km: o.km, est_value: o.est_value, pay: o.pay,
    status: o.status, expired: o.status === 'bidding' && now() >= o.bid_ends, floor: o.floor, guide: o.guide, price: o.price, eta: o.eta,
    bid_ends: o.bid_ends, instant: !!o.instant, purchased: !!o.purchased, item_cost: o.item_cost,
    diff: o.diff_status ? { old: o.diff_old, cost: o.diff_cost, status: o.diff_status } : null,
    cancelled_comp: o.cancelled_comp, created_at: o.created_at, updated_at: o.updated_at,
    me: isCust ? 'customer' : isCour ? 'courier' : 'viewer',
    customer: { name: o.customer_name, phone: party && o.courier_id ? o.customer_phone : undefined, rating: o.cust_n ? { avg: o.cust_avg, n: o.cust_n } : null },
    courier: o.courier_id ? { id: o.courier_id, name: o.courier_name, vehicle: o.courier_vehicle, phone: party ? o.courier_phone : undefined, rating: o.courier_n ? { avg: o.courier_avg, n: o.courier_n } : null } : null,
    pay_info: o.pay === 'online' && o.courier_id && party ? { paid: o.paid_amount, required: requiredOf(o), due: dueOf(o) } : null,
    has_receipt: !!o.has_receipt, has_item: !!o.has_item,
    rec: o.status === 'delivered' ? { item: o.rec_item, fee: o.rec_fee, comm: o.rec_comm, net: o.rec_net, reimb: o.rec_reimb, onCourier: o.comm_on === 'courier', pay: o.pay } : null,
    ...extra,
  };
}
async function loadOrder(env, id) { const o = await one(env, ORDER_SQL + ' WHERE o.id=?', id); if (!o) throw new HttpError(404, 'الطلب غير موجود'); return o; }
const sysMsg = (env, oid, text) => q(env, "INSERT INTO messages(order_id,sender_id,kind,body,created_at) VALUES(?,NULL,'sys',?,?)", oid, text, now());
const fmt = n => `${Number(n || 0)} ج.م`;
async function dues(env, uid) { return (await one(env, "SELECT COALESCE(SUM(amount),0) s FROM ledger WHERE user_id=? AND bucket='dues'", uid)).s; }
function needCourier(u) { need(u.courier_status === 'approved', 'يلزم أن تكون مندوباً معتمداً'); }
async function assertCreditOK(env, u, o) { if (o.pay === 'cash' && (await dues(env, u.id)) >= creditLimit(env)) throw new HttpError(403, 'بلغت حد المديونية النقدية. سدّد مستحقاتك أولاً'); }

async function freshLoc(env, uid) {
  const r = await one(env, 'SELECT lat,lng,acc,updated_at FROM locations WHERE user_id=? AND updated_at>?', uid, now() - LOC_FRESH);
  return r ? [r.lat, r.lng, r.acc, r.updated_at] : null;
}
async function hLocation({ req, env, user }) {
  needCourier(user);
  const b = await body(req), lat = num(b.lat), lng = num(b.lng), acc = num(b.acc);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inEgypt(lat, lng)) throw bad('إحداثيات غير صحيحة');
  const t = now();
  const ch = await run(env, `INSERT INTO locations(user_id,lat,lng,acc,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,acc=excluded.acc,updated_at=excluded.updated_at WHERE locations.updated_at<=?`,
    user.id, lat, lng, Number.isFinite(acc) ? acc : null, t, t - LOC_THROTTLE);
  if (ch === 1) {
    const rows = await all(env, "SELECT id,customer_id FROM orders WHERE courier_id=? AND status IN ('assigned','buying','ontheway')", user.id);
    for (const o of rows) await pub(env, { to: [o.customer_id] }, { t: 'loc', id: o.id });
  }
  return json({ ok: true, throttled: ch !== 1 });
}
async function hOrderLoc({ env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id || o.courier_id === user.id, 'غير مصرّح', 404);
  const L = ['assigned', 'buying', 'ontheway'].includes(o.status) && o.courier_id ? await freshLoc(env, o.courier_id) : null;
  return json({ courier_loc: L });
}
async function hCreateOrder({ req, env, user }) {
  const b = await body(req);
  const T = TYPES[b.type]; if (!T) throw bad('نوع الطلب غير صحيح');
  const title = str(b.title, 3, 300, 'وصف الطلب'), pickup = str(b.pickup, 2, 200, 'موقع الاستلام'), dropoff = str(b.dropoff, 2, 200, 'موقع التسليم');
  const P = [b.pickup_lat, b.pickup_lng, b.drop_lat, b.drop_lng].map(num);
  const hasLoc = P.every(Number.isFinite);
  if (hasLoc && !(inEgypt(P[0], P[1]) && inEgypt(P[2], P[3]))) throw bad('الموقع خارج النطاق المدعوم');
  const km = hasLoc ? Math.max(1, Math.round(hav(P[0], P[1], P[2], P[3]) * ROAD * 10) / 10) : Math.round(Number(b.km) * 10) / 10;
  if (!(km >= 1 && km <= 30)) throw bad('المسافة من 1 إلى 30 كم');
  const val = int(b.est_value || 0, 0, 50000, 'قيمة المشتريات');
  const pay = b.pay === 'online' ? 'online' : 'cash';
  if (pay === 'online' && !onlineOn(env)) throw bad('الدفع الإلكتروني غير مفعّل بعد');
  if (val >= HIGH) {
    if (!onlineOn(env)) throw bad(`الطلبات ${HIGH} ج.م فأكثر تتطلب دفعاً إلكترونياً وهو غير مفعّل بعد`);
    if (pay !== 'online') throw bad('الدفع الإلكتروني إلزامي للطلبات المرتفعة القيمة');
  }
  const open = await one(env, "SELECT COUNT(*) n FROM orders WHERE customer_id=? AND status NOT IN ('delivered','cancelled')", user.id);
  if (open.n >= OPEN_ORDER_CAP) throw bad('لديك طلبات مفتوحة كثيرة. أنهِ بعضها أولاً');
  const t = now(), bid = T.bid;
  const res = await q(env, `INSERT INTO orders(customer_id,type,title,pickup,dropoff,km,est_value,pay,status,floor,guide,price,bid_ends,created_at,updated_at,pickup_lat,pickup_lng,drop_lat,drop_lng)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, user.id, b.type, title, pickup, dropoff, km, val, pay, bid ? 'bidding' : 'matching',
    floorOf(km), bid ? guideOf(km) : fixedOf(km), bid ? null : fixedOf(km), bid ? t + BID_MS : null, t, t, ...(hasLoc ? P : [null, null, null, null])).run();
  const id = res.meta.last_row_id;
  await sysMsgRun(env, id, 'تم إنشاء الطلب.');
  await pub(env, { couriers: true }, { t: 'orders' });
  if (hasLoc) notifyNearby(env, { id, customer_id: user.id, type: b.type }, P[0], P[1], bid ? BID_RADIUS : MATCH_RADIUS);
  return json({ id }, 201);
}
const sysMsgRun = (env, id, text) => sysMsg(env, id, text).run();

async function hListOrders({ env, user, url }) {
  await sweep(env);
  const scope = url.searchParams.get('scope') || 'mine';
  let rows;
  if (scope === 'mine') rows = await all(env, ORDER_SQL + ' WHERE o.customer_id=? ORDER BY o.updated_at DESC LIMIT 50', user.id);
  else {
    needCourier(user);
    if (scope === 'available') rows = await all(env, ORDER_SQL + " WHERE o.customer_id<>? AND ((o.status='bidding' AND o.bid_ends>?) OR o.status='matching') ORDER BY o.created_at DESC LIMIT 50", user.id, now());
    else if (scope === 'tasks') rows = await all(env, ORDER_SQL + " WHERE o.courier_id=? OR (o.status='bidding' AND EXISTS(SELECT 1 FROM bids b WHERE b.order_id=o.id AND b.courier_id=?)) ORDER BY o.updated_at DESC LIMIT 50", user.id, user.id);
    else throw bad('نطاق غير صحيح');
  }
  let list = rows.map(o => view(o, user));
  if (scope === 'available') {
    const L = await freshLoc(env, user.id);
    list = list.map((v, i) => {
      const r = rows[i];
      if (L && r.pickup_lat != null) v.dist_km = Math.round(hav(L[0], L[1], r.pickup_lat, r.pickup_lng) * 10) / 10;
      return v;
    });
    if (L) list = list.filter(v => v.dist_km == null || v.dist_km <= (v.status === 'matching' ? MATCH_RADIUS : BID_RADIUS)).sort((a, b) => (a.dist_km ?? 1e9) - (b.dist_km ?? 1e9));
  }
  return json({ orders: list, server_now: now(), loc: scope === 'available' ? !!(await freshLoc(env, user.id)) : undefined });
}
async function canSee(env, o, u) {
  if (o.customer_id === u.id || o.courier_id === u.id || isAdmin(env, u)) return true;
  return u.courier_status === 'approved' && (o.status === 'matching' || o.status === 'bidding');
}
async function hGetOrder({ env, user, params }) {
  await sweep(env);
  const o = await loadOrder(env, params[0]);
  need(await canSee(env, o, user), 'غير مصرّح', 404);
  const isCust = o.customer_id === user.id, isCour = o.courier_id === user.id;
  let bids = [];
  if (o.status === 'bidding' || o.status === 'nooffers') {
    bids = await all(env, 'SELECT b.id,b.courier_id,b.price,b.eta,u.name courier_name,u.vehicle,(SELECT ROUND(AVG(stars),1) FROM ratings r WHERE r.ratee_id=b.courier_id AND r.role=\'courier\') avg,(SELECT COUNT(*) FROM ratings r WHERE r.ratee_id=b.courier_id AND r.role=\'courier\') n FROM bids b JOIN users u ON u.id=b.courier_id WHERE b.order_id=? ORDER BY b.price ASC', o.id);
    if (!isCust) bids = bids.filter(x => x.courier_id === user.id);
    bids = bids.map(x => ({ id: x.id, price: x.price, eta: x.eta, courier: x.courier_name, vehicle: x.vehicle, rating: x.n ? { avg: x.avg, n: x.n } : null, mine: x.courier_id === user.id }));
  }
  let messages = [];
  if (isCust || isCour) {
    messages = (await all(env, 'SELECT m.id,m.sender_id,m.kind,m.body,m.created_at FROM messages m WHERE m.order_id=? ORDER BY m.id DESC LIMIT 100', o.id)).reverse()
      .map(m => ({ id: m.id, from: m.kind === 'sys' ? 'sys' : m.sender_id === o.customer_id ? 'customer' : 'courier', text: m.body, ts: m.created_at }));
  }
  const mine = await one(env, 'SELECT stars,comment FROM ratings WHERE order_id=? AND rater_id=?', o.id, user.id);
  const refund = isCust ? await one(env, 'SELECT amount,status FROM refunds WHERE order_id=?', o.id) : null;
  let courier_loc = null;
  if ((isCust || isCour) && ['assigned', 'buying', 'ontheway'].includes(o.status) && o.courier_id) courier_loc = await freshLoc(env, o.courier_id);
  return json({ order: view(o, user, { bids, messages, courier_loc, refund: refund || null, my_rating: mine || null, cancel_quote: isCust && !['delivered', 'cancelled'].includes(o.status) ? compOf(o) : null }, isAdmin(env, user)), server_now: now() });
}

// ---- transitions
async function assignOrder(env, o, courier, price, eta, whereExtra, extraParams = []) {
  const ch = await run(env, `UPDATE orders SET status='assigned',courier_id=?,price=?,eta=?,assigned_at=?,updated_at=?,paid=? WHERE id=? AND ${whereExtra}`,
    courier.id, price, eta, now(), now(), 0, o.id, ...extraParams);
  if (ch !== 1) throw new HttpError(409, 'الطلب لم يعد متاحاً');
  await sysMsgRun(env, o.id, `تم إسناد الطلب إلى ${courier.name} بسعر توصيل ${fmt(price)}. وصوله المتوقع خلال ${eta} دقيقة.`);
}
async function hBid({ req, env, user, params }) {
  needCourier(user);
  const o = await loadOrder(env, params[0]);
  need(o.customer_id !== user.id, 'لا يمكنك المزايدة على طلبك');
  if (o.status !== 'bidding' || now() >= o.bid_ends) throw new HttpError(409, 'انتهت مهلة العروض');
  await assertCreditOK(env, user, o);
  const b = await body(req);
  const price = int(b.price, 1, 100000, 'السعر'), eta = int(b.eta || 10, 1, 180, 'وقت الوصول');
  if (price < o.floor) throw bad(`الحد الأدنى للسعر ${fmt(o.floor)}`);
  if (price > o.guide * 3) throw bad('السعر مرتفع جداً مقارنة بالسعر الاسترشادي');
  const ch = await q(env, `INSERT INTO bids(order_id,courier_id,price,eta,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND status='bidding' AND bid_ends>?)
    ON CONFLICT(order_id,courier_id) DO UPDATE SET price=excluded.price,eta=excluded.eta,created_at=excluded.created_at`, o.id, user.id, price, eta, now(), o.id, now()).run();
  if (ch.meta.changes < 1) throw new HttpError(409, 'انتهت مهلة العروض');
  await pub(env, { to: [o.customer_id] }, { t: 'order', id: o.id });
  push(env, [o.customer_id], { title: 'وصلك عرض جديد', body: `عرض بسعر توصيل ${fmt(price)}`, tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hChoose({ req, env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  const b = await body(req);
  const bid = await one(env, 'SELECT b.*,u.name,u.courier_status FROM bids b JOIN users u ON u.id=b.courier_id WHERE b.id=? AND b.order_id=?', int(b.bid_id, 1, 1e12, 'العرض'), o.id);
  if (!bid || bid.courier_status !== 'approved') throw bad('العرض غير صالح');
  await assertCreditOK(env, { id: bid.courier_id }, o);
  await assignOrder(env, o, { id: bid.courier_id, name: bid.name }, bid.price, bid.eta, "customer_id=? AND status='bidding'", [user.id]);
  await pub(env, { to: [o.customer_id, bid.courier_id], couriers: true }, { t: 'order', id: o.id });
  push(env, [bid.courier_id], { title: 'تم اختيار عرضك 🎉', body: 'افتح الطلب لبدء التنفيذ', tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hInstant({ env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  if (await run(env, "UPDATE orders SET instant=1,updated_at=? WHERE id=? AND customer_id=? AND status='bidding' AND bid_ends>?", now(), o.id, user.id, now()) !== 1) throw new HttpError(409, 'لا يمكن تفعيل القبول الفوري الآن');
  await pub(env, { to: [user.id], couriers: true }, { t: 'order', id: o.id });
  return json({ ok: true });
}
async function hAccept({ env, user, params }) {
  needCourier(user);
  const o = await loadOrder(env, params[0]);
  need(o.customer_id !== user.id, 'لا يمكنك قبول طلبك');
  await assertCreditOK(env, user, o);
  if (o.status === 'matching' && o.pickup_lat != null) {
    const L = await freshLoc(env, user.id);
    if (!L) throw new HttpError(409, 'فعّل مشاركة الموقع أولاً');
    if (hav(L[0], L[1], o.pickup_lat, o.pickup_lng) > MATCH_RADIUS) throw new HttpError(403, 'الطلب بعيد عنك');
  }
  if (o.status === 'matching') await assignOrder(env, o, user, o.price, 10, "status='matching'");
  else if (o.status === 'bidding' && o.instant && now() < o.bid_ends) await assignOrder(env, o, user, o.guide, 10, "status='bidding' AND instant=1 AND bid_ends>?", [now()]);
  else throw new HttpError(409, 'الطلب لم يعد متاحاً');
  await pub(env, { to: [o.customer_id, user.id], couriers: true }, { t: 'order', id: o.id });
  push(env, [o.customer_id], { title: 'تم قبول طلبك', body: `${user.name} سينفّذ طلبك`, tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hRebid({ env, user, params }, mode) {
  await sweep(env);
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  const guide = mode === 'raise' ? Math.round(o.guide * (1 + RAISE) / 5) * 5 : o.guide;
  const ms = mode === 'raise' ? BID_MS : EXT_MS;
  if (await run(env, "UPDATE orders SET status='bidding',guide=?,bid_ends=?,instant=0,updated_at=? WHERE id=? AND customer_id=? AND status='nooffers'", guide, now() + ms, now(), o.id, user.id) !== 1) throw new HttpError(409, 'لا يمكن إعادة النشر الآن');
  await sysMsgRun(env, o.id, mode === 'raise' ? `رُفع السعر الاسترشادي إلى ${fmt(guide)} وأُعيد النشر.` : 'تم تمديد المهلة 60 ثانية.');
  await pub(env, { to: [user.id], couriers: true }, { t: 'order', id: o.id });
  return json({ ok: true });
}
async function courierOrder(env, user, id) {
  needCourier(user);
  const o = await loadOrder(env, id);
  need(o.courier_id === user.id, 'غير مصرّح', 404);
  return o;
}
async function hStart({ env, user, params }) {
  const o = await courierOrder(env, user, params[0]);
  if (o.pay === 'online' && dueOf(o) > 0) throw new HttpError(409, 'بانتظار دفع العميل');
  if (await run(env, "UPDATE orders SET status='buying',updated_at=? WHERE id=? AND courier_id=? AND status='assigned'", now(), o.id, user.id) !== 1) throw new HttpError(409, 'حالة الطلب لا تسمح');
  await sysMsgRun(env, o.id, o.type === 'free' ? 'بدأ المندوب الشراء.' : 'بدأ المندوب التنفيذ.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
  push(env, [o.customer_id], { title: o.type === 'free' ? 'بدأ المندوب الشراء' : 'بدأ تنفيذ طلبك', body: 'تابع الطلب من التطبيق', tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
const isImg = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 800000;
async function hReceipt({ req, env, user, params }) {
  const o = await courierOrder(env, user, params[0]);
  need(o.type === 'free', 'توثيق الفاتورة للطلبات الحرة فقط', 400);
  if (o.status !== 'buying' || o.purchased || o.diff_status === 'pending') throw new HttpError(409, 'حالة الطلب لا تسمح');
  const b = await body(req);
  if (!isImg(b.receipt) || !isImg(b.item)) throw bad('ارفع صورة الفاتورة وصورة الغرض (حتى 600 كيلوبايت لكل صورة)');
  const cost = int(b.cost, 1, 100000, 'السعر الفعلي');
  const t = now();
  const needsApproval = o.est_value === 0 || cost > o.est_value;
  const stmts = [
    q(env, "INSERT OR REPLACE INTO photos(order_id,kind,data,created_at) SELECT ?,'receipt',?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND courier_id=? AND status='buying')", o.id, b.receipt, t, o.id, user.id),
    q(env, "INSERT OR REPLACE INTO photos(order_id,kind,data,created_at) SELECT ?,'item',?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND courier_id=? AND status='buying')", o.id, b.item, t, o.id, user.id),
    needsApproval
      ? q(env, "UPDATE orders SET diff_old=?,diff_cost=?,diff_status='pending',updated_at=? WHERE id=? AND courier_id=? AND status='buying' AND purchased=0", o.est_value, cost, t, o.id, user.id)
      : q(env, "UPDATE orders SET purchased=1,item_cost=?,diff_status=NULL,updated_at=? WHERE id=? AND courier_id=? AND status='buying' AND purchased=0", cost, t, o.id, user.id),
  ];
  await env.DB.batch(stmts);
  await sysMsgRun(env, o.id, needsApproval ? `المندوب يطلب موافقتك: سعر الغرض في المتجر ${fmt(cost)}${o.est_value ? ` بدلاً من ${fmt(o.est_value)}` : ''}.` : 'رفع المندوب صورة الفاتورة وصورة الغرض.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
  if (needsApproval) push(env, [o.customer_id], { title: 'مطلوب موافقتك', body: 'سعر الغرض في المتجر يختلف عن تقديرك', tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true, needs_approval: needsApproval });
}
async function hDiff({ req, env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  const b = await body(req);
  const ok = b.approve === true;
  const ch = ok
    ? await run(env, "UPDATE orders SET diff_status='approved',item_cost=diff_cost,purchased=1,updated_at=? WHERE id=? AND customer_id=? AND status='buying' AND diff_status='pending'", now(), o.id, user.id)
    : await run(env, "UPDATE orders SET diff_status='rejected',updated_at=? WHERE id=? AND customer_id=? AND status='buying' AND diff_status='pending'", now(), o.id, user.id);
  if (ch !== 1) throw new HttpError(409, 'لا يوجد طلب موافقة معلّق');
  await sysMsgRun(env, o.id, ok ? 'وافق العميل على فرق السعر.' : 'رفض العميل فرق السعر. على المندوب إعادة الإدخال بالسعر المتفق عليه.');
  await pub(env, { to: [user.id, o.courier_id] }, { t: 'order', id: o.id });
  push(env, [o.courier_id], { title: ok ? 'وافق العميل على فرق السعر' : 'رفض العميل فرق السعر', body: 'افتح الطلب', tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hOnway({ env, user, params }) {
  const o = await courierOrder(env, user, params[0]);
  if (o.pay === 'online' && dueOf(o.type === 'free' ? o : { ...o, purchased: 1, item_cost: o.est_value }) > 0) throw new HttpError(409, 'بانتظار دفع فرق السعر');
  const ch = o.type === 'free'
    ? await run(env, "UPDATE orders SET status='ontheway',updated_at=? WHERE id=? AND courier_id=? AND status='buying' AND purchased=1", now(), o.id, user.id)
    : await run(env, "UPDATE orders SET status='ontheway',purchased=1,item_cost=est_value,updated_at=? WHERE id=? AND courier_id=? AND status='buying'", now(), o.id, user.id);
  if (ch !== 1) throw new HttpError(409, o.type === 'free' ? 'وثّق الفاتورة والغرض أولاً' : 'حالة الطلب لا تسمح');
  await sysMsgRun(env, o.id, 'المندوب في الطريق إليك.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
  push(env, [o.customer_id], { title: 'المندوب في الطريق إليك 🛵', body: 'تابعه على الخريطة', tag: 'o' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hDeliver({ env, user, params }) {
  const o = await courierOrder(env, user, params[0]);
  if (o.status !== 'ontheway') throw new HttpError(409, 'حالة الطلب لا تسمح');
  const fee = o.price, item = o.item_cost || 0;
  const onCourier = o.type === 'free' || o.type === 'errand';
  const comm = onCourier ? Math.round(fee * COMM_FEE) : Math.round(item * COMM_STORE);
  const net = onCourier ? fee - comm : fee;
  const reimb = o.type === 'free' && o.pay === 'online' ? item : 0;
  const t = now();
  const stmts = [q(env, "UPDATE orders SET status='delivered',rec_item=?,rec_fee=?,rec_comm=?,rec_net=?,rec_reimb=?,comm_on=?,delivered_at=?,updated_at=? WHERE id=? AND courier_id=? AND status='ontheway'",
    item, fee, comm, net, reimb, onCourier ? 'courier' : 'store', t, t, o.id, user.id)];
  const ref = 'o' + o.id;
  if (o.pay === 'online') {
    stmts.push(ledgerIfOrder(env, user.id, 'earning', 'withdrawable', net, ref, o.id, 'delivered', o.title));
    if (reimb > 0) stmts.push(ledgerIfOrder(env, user.id, 'reimb', 'withdrawable', reimb, ref, o.id, 'delivered', o.title));
    const over = (o.paid_amount || 0) - fee - item;
    if (over > 0) stmts.push(q(env, "INSERT OR IGNORE INTO refunds(order_id,user_id,amount,reason,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND status='delivered')", o.id, o.customer_id, over, 'فرق السعر عن المدفوع', t, o.id));
  } else if (onCourier && comm > 0) stmts.push(ledgerIfOrder(env, user.id, 'commission', 'dues', comm, ref, o.id, 'delivered', o.title));
  await env.DB.batch(stmts);
  await sysMsgRun(env, o.id, 'تم تسليم الطلب. شكراً لاستخدامك Hatly Now.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
  push(env, [o.customer_id], { title: 'تم تسليم طلبك ✅', body: 'شكراً لاستخدامك حتلي ناو', tag: 'o' + o.id, url: ordUrl(o.id) });
  await pub(env, { to: [user.id] }, { t: 'wallet' });
  return json({ ok: true });
}
async function hCancel({ req, env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id, 'غير مصرّح', 404);
  if (['delivered', 'cancelled'].includes(o.status)) throw new HttpError(409, 'لا يمكن إلغاء هذا الطلب');
  const b = await body(req);
  const comp = compOf(o);
  if (Number(b.comp) !== comp) throw new HttpError(409, 'تغيّرت قيمة التعويض. راجع المبلغ الجديد', { comp });
  const stmts = [q(env, "UPDATE orders SET status='cancelled',cancelled_comp=?,updated_at=? WHERE id=? AND customer_id=? AND status=? AND purchased=? AND paid_amount=?", comp, now(), o.id, user.id, o.status, o.purchased, o.paid_amount)];
  if (comp > 0 && o.courier_id) {
    stmts.push(ledgerIfOrder(env, o.courier_id, 'cancel_comp', 'withdrawable', comp, 'o' + o.id, o.id, 'cancelled', o.title));
    const owe = o.pay === 'online' ? Math.max(0, comp - o.paid_amount) : comp;   // online: compensation comes out of what was already paid
    if (owe > 0) stmts.push(ledgerIfOrder(env, user.id, 'owed', 'owed', owe, 'o' + o.id, o.id, 'cancelled', o.title));
  }
  const back = o.pay === 'online' ? o.paid_amount - comp : 0;
  if (back > 0) stmts.push(q(env, "INSERT OR IGNORE INTO refunds(order_id,user_id,amount,reason,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM orders WHERE id=? AND status='cancelled')", o.id, o.customer_id, back, 'إلغاء الطلب', now(), o.id));
  const r = await env.DB.batch(stmts);
  if (r[0].meta.changes !== 1) throw new HttpError(409, 'تغيّرت حالة الطلب. أعد المحاولة');
  await sysMsgRun(env, o.id, comp ? `أُلغي الطلب. تعويض المندوب: ${fmt(comp)}.` : 'أُلغي الطلب مجاناً.');
  await pub(env, { to: [user.id, o.courier_id], couriers: ['bidding', 'nooffers', 'matching'].includes(o.status) }, { t: 'order', id: o.id });
  if (o.courier_id && user.id !== o.courier_id) push(env, [o.courier_id], { title: 'أُلغي الطلب', body: comp > 0 ? 'تم تعويضك. راجع المحفظة' : 'العميل ألغى الطلب', tag: 'o' + o.id, url: ordUrl(o.id) });
  if (comp > 0) await pub(env, { to: [o.courier_id] }, { t: 'wallet' });
  return json({ ok: true });
}
async function hMessage({ req, env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id || o.courier_id === user.id, 'غير مصرّح', 404);
  if (!o.courier_id || o.status === 'cancelled') throw new HttpError(409, 'المحادثة غير متاحة');
  const b = await body(req);
  const text = str(b.text, 1, 500, 'الرسالة');
  const recent = await one(env, 'SELECT COUNT(*) n FROM messages WHERE order_id=? AND sender_id=? AND created_at>?', o.id, user.id, now() - 60000);
  if (recent.n >= 20) throw new HttpError(429, 'رسائل كثيرة. انتظر قليلاً');
  await run(env, "INSERT INTO messages(order_id,sender_id,kind,body,created_at) VALUES(?,?,'text',?,?)", o.id, user.id, text, now());
  await pub(env, { to: [o.customer_id === user.id ? o.courier_id : o.customer_id] }, { t: 'order', id: o.id });
  push(env, [o.customer_id === user.id ? o.courier_id : o.customer_id], { title: 'رسالة جديدة', body: 'لديك رسالة في الطلب #' + o.id, tag: 'm' + o.id, url: ordUrl(o.id) });
  return json({ ok: true });
}
async function hPhoto({ env, user, params }) {
  const o = await loadOrder(env, params[0]);
  need(o.customer_id === user.id || o.courier_id === user.id || isAdmin(env, user), 'غير مصرّح', 404);
  const kind = params[1] === 'receipt' ? 'receipt' : params[1] === 'item' ? 'item' : null;
  if (!kind) throw new HttpError(404, 'غير موجود');
  const p = await one(env, 'SELECT data FROM photos WHERE order_id=? AND kind=?', o.id, kind);
  if (!p) throw new HttpError(404, 'غير موجود');
  const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(p.data);
  const bin = atob(m[2]), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Response(u8, { headers: { 'content-type': m[1], 'cache-control': 'private, max-age=3600', ...SEC } });
}

/* ------------------------------------------------------------------ account */
async function hMe({ env, user }) { return json(await meJson(env, user)); }
async function hRename({ req, env, user }) {
  const b = await body(req);
  await run(env, 'UPDATE users SET name=? WHERE id=?', str(b.name, 2, 60, 'الاسم'), user.id);
  return json({ ok: true });
}
const kycOn = env => env.KYC_REQUIRED !== '0';
const KYC_KINDS = ['id_front', 'id_back', 'selfie', 'license'];
// Egyptian national ID: 14 digits = century(2|3) YYMMDD governorate(2) serial(4) check. Returns {birth, age} or null.
function parseNid(v) {
  const s = String(v || '').replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660);
  if (!/^[23]\d{13}$/.test(s)) return null;
  const y = (s[0] === '2' ? 1900 : 2000) + +s.slice(1, 3), mo = +s.slice(3, 5), d = +s.slice(5, 7), gov = +s.slice(7, 9);
  const dt = new Date(Date.UTC(y, mo - 1, d)); if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  if (!((gov >= 1 && gov <= 35) || gov === 88)) return null;
  const n = new Date(now()); let age = n.getUTCFullYear() - y; if (n.getUTCMonth() + 1 < mo || (n.getUTCMonth() + 1 === mo && n.getUTCDate() < d)) age--;
  return { id: s, age };
}
async function hCourierRegister({ req, env, user }) {
  const b = await body(req);
  const vehicle = ['موتوسيكل', 'دراجة', 'سيارة', 'مشياً'].includes(b.vehicle) ? b.vehicle : null;
  if (!vehicle) throw bad('اختر وسيلة التوصيل');
  const kyc = kycOn(env); let nid = null, hash = null, docs = [];
  if (kyc) {
    nid = parseNid(b.national_id); if (!nid) throw bad('الرقم القومي غير صحيح (14 رقماً)');
    if (nid.age < 18) throw bad('يجب أن يكون عمرك 18 سنة أو أكثر');
    for (const k of ['id_front', 'id_back', 'selfie']) if (!isImg(b[k])) throw bad('أرفق صور البطاقة (وجه وظهر) وصورة شخصية واضحة');
    if (['موتوسيكل', 'سيارة'].includes(vehicle) && !isImg(b.license)) throw bad('أرفق صورة رخصة القيادة');
    if (b.license && !isImg(b.license)) throw bad('صورة الرخصة غير صالحة');
    hash = await hmac(secret(env), 'nid:' + nid.id);
    docs = KYC_KINDS.filter(k => b[k]).map(k => [k, b[k]]);
  }
  let ch;
  try {
    ch = await run(env, "UPDATE users SET courier_status='pending',vehicle=?,reject_reason=NULL,national_id_hash=COALESCE(?,national_id_hash),national_id_last4=COALESCE(?,national_id_last4) WHERE id=? AND courier_status IN ('none','rejected')", vehicle, hash, nid ? nid.id.slice(-4) : null, user.id);
  } catch (e) { if (/UNIQUE/i.test(String(e && e.message))) throw new HttpError(409, 'هذا الرقم القومي مسجّل لحساب آخر'); throw e; }
  if (ch !== 1) throw new HttpError(409, 'طلبك قيد المراجعة أو تم اعتمادك بالفعل');
  if (docs.length) await env.DB.batch([q(env, 'DELETE FROM kyc_docs WHERE user_id=?', user.id), ...docs.map(([k, d]) => q(env, 'INSERT INTO kyc_docs(user_id,kind,data,created_at) VALUES(?,?,?,?)', user.id, k, d, now()))]);
  await pub(env, { to: await adminIds(env) }, { t: 'admin' });
  push(env, await adminIds(env), { title: 'طلب مندوب جديد', body: 'بانتظار مراجعتك في الإدارة', tag: 'admin', url: '/' });
  return json({ ok: true });
}
async function hKycDoc({ env, user, params }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  if (!KYC_KINDS.includes(params[1])) throw new HttpError(404, 'غير موجود');
  const d = await one(env, 'SELECT data FROM kyc_docs WHERE user_id=? AND kind=?', +params[0], params[1]);
  if (!d) throw new HttpError(404, 'غير موجود');
  const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(d.data), bin = atob(m[2]), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Response(u8, { headers: { 'content-type': m[1], 'cache-control': 'no-store', ...SEC } });
}

/* -------------------------------------------------------------------- admin */
async function hAdminSummary({ env, user }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  return json({
    couriers: await Promise.all((await all(env, "SELECT id,name,phone,vehicle,national_id_last4,created_at FROM users WHERE courier_status='pending' ORDER BY id")).map(async c => ({ ...c, docs: (await all(env, 'SELECT kind FROM kyc_docs WHERE user_id=?', c.id)).map(d => d.kind) }))),
    kyc_required: kycOn(env),
    refunds: await all(env, "SELECT f.id,f.order_id,f.amount,f.reason,u.name,u.phone FROM refunds f JOIN users u ON u.id=f.user_id WHERE f.status='pending' ORDER BY f.id"),
    requests: await all(env, "SELECT r.id,r.kind,r.amount,r.created_at,u.name,u.phone FROM requests r JOIN users u ON u.id=r.user_id WHERE r.status='pending' ORDER BY r.id"),
  });
}
async function hAdminCourier({ req, env, user, params }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  const b = await body(req);
  const st = b.action === 'approve' ? 'approved' : b.action === 'reject' ? 'rejected' : null;
  if (!st) throw bad('إجراء غير صحيح');
  const uid = +params[0], reason = st === 'rejected' ? String(b.reason || '').trim().slice(0, 120) || null : null;
  if (st === 'approved' && kycOn(env)) {
    const have = (await all(env, 'SELECT kind FROM kyc_docs WHERE user_id=?', uid)).map(d => d.kind);
    if (!['id_front', 'id_back', 'selfie'].every(k => have.includes(k))) throw new HttpError(409, 'لا يمكن الاعتماد بدون صور البطاقة والصورة الشخصية');
  }
  if (await run(env, "UPDATE users SET courier_status=?,reject_reason=? WHERE id=? AND courier_status='pending'", st, reason, uid) !== 1) throw new HttpError(409, 'لا يوجد طلب معلّق');
  if (st === 'rejected') await run(env, 'DELETE FROM kyc_docs WHERE user_id=?', uid);   // data minimisation: rejected applicants' documents are not kept
  await pub(env, { to: [+params[0]] }, { t: 'me' });
  push(env, [+params[0]], { title: st === 'approved' ? 'تم اعتمادك كمندوب 🎉' : 'تم تحديث حالة طلبك', body: st === 'approved' ? 'يمكنك الآن استقبال الطلبات' : 'لم يتم قبول الطلب', tag: 'courier', url: '/' });
  return json({ ok: true });
}
async function hAdminRequest({ req, env, user, params }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  const b = await body(req);
  const r = await one(env, "SELECT * FROM requests WHERE id=? AND status='pending'", +params[0]);
  if (!r) throw new HttpError(409, 'لا يوجد طلب معلّق');
  if (b.action === 'reject') { await run(env, "UPDATE requests SET status='rejected',resolved_at=? WHERE id=? AND status='pending'", now(), r.id); await pub(env, { to: [r.user_id] }, { t: 'wallet' }); return json({ ok: true }); }
  if (b.action !== 'done') throw bad('إجراء غير صحيح');
  const bucket = r.kind === 'withdraw' ? 'withdrawable' : 'dues';
  const res = await env.DB.batch([
    q(env, "UPDATE requests SET status='done',resolved_at=? WHERE id=? AND status='pending'", now(), r.id),
    q(env, "INSERT OR IGNORE INTO ledger(user_id,kind,bucket,amount,ref,note,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM requests WHERE id=? AND status='done')", r.user_id, r.kind, bucket, -r.amount, 'r' + r.id, null, now(), r.id),
  ]);
  if (res[0].meta.changes !== 1) throw new HttpError(409, 'تمت المعالجة بالفعل');
  await pub(env, { to: [r.user_id] }, { t: 'wallet' });
  return json({ ok: true });
}

/* ----------------------------------------------------------------- realtime */
async function hWs({ req, env, user }) {
  if ((req.headers.get('upgrade') || '').toLowerCase() !== 'websocket') throw new HttpError(426, 'يلزم اتصال WebSocket');
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) throw new HttpError(403, 'مرفوض');
  if (!env.HUB) throw new HttpError(503, 'الاتصال اللحظي غير مفعّل');
  const stub = env.HUB.get(env.HUB.idFromName('main'));
  return stub.fetch(new Request(`https://hub/connect?uid=${user.id}&c=${user.courier_status === 'approved' ? 1 : 0}`, req));
}

// One Durable Object keeps the open sockets (hibernation API: idle sockets cost nothing).
export class Hub {
  constructor(state) {
    this.state = state;
    try { state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } catch { /* not supported locally */ }
  }
  attach(server, uid, courier) { this.state.acceptWebSocket(server, courier ? ['u:' + uid, 'courier'] : ['u:' + uid]); }
  broadcast({ to = [], couriers = false, ev }) {
    const msg = JSON.stringify(ev), sent = new Set();
    const send = ws => { if (sent.has(ws)) return; sent.add(ws); try { ws.send(msg); } catch { /* socket gone */ } };
    for (const id of to) for (const ws of this.state.getWebSockets('u:' + id)) send(ws);
    if (couriers) for (const ws of this.state.getWebSockets('courier')) send(ws);
    return sent.size;
  }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === '/connect') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
      const uid = Number(u.searchParams.get('uid'));
      if (!Number.isInteger(uid) || uid < 1) return new Response('bad request', { status: 400 });
      const [client, server] = Object.values(new WebSocketPair());
      this.attach(server, uid, u.searchParams.get('c') === '1');
      return new Response(null, { status: 101, webSocket: client });
    }
    if (u.pathname === '/publish' && req.method === 'POST') { this.broadcast(await req.json()); return new Response('ok'); }
    return new Response('not found', { status: 404 });
  }
  webSocketMessage() { /* clients only listen */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* already closed */ } }
  webSocketError() { /* ignore */ }
}

/* ------------------------------------------------------------------- router */
const ROUTES = [
  ['POST', /^\/api\/auth\/request$/, hAuthRequest, false],
  ['POST', /^\/api\/auth\/verify$/, hAuthVerify, false],
  ['POST', /^\/api\/auth\/logout$/, hLogout, false],
  ['GET', /^\/api\/ws$/, hWs],
  ['GET', /^\/api\/me$/, hMe],
  ['POST', /^\/api\/me$/, hRename],
  ['POST', /^\/api\/courier\/register$/, hCourierRegister],
  ['GET', /^\/api\/wallet$/, hWallet],
  ['POST', /^\/api\/wallet\/withdraw$/, c => hRequest(c, 'withdraw')],
  ['POST', /^\/api\/wallet\/settle$/, c => hRequest(c, 'settle')],
  ['GET', /^\/api\/orders$/, hListOrders],
  ['POST', /^\/api\/orders$/, hCreateOrder],
  ['GET', /^\/api\/orders\/(\d+)$/, hGetOrder],
  ['POST', /^\/api\/location$/, hLocation],
  ['GET', /^\/api\/admin\/kyc\/(\d+)\/(\w+)$/, hKycDoc],
  ['GET', /^\/api\/push\/key$/, hPushKey],
  ['POST', /^\/api\/push\/sub$/, hPushSub],
  ['POST', /^\/api\/push\/unsub$/, hPushUnsub],
  ['GET', /^\/api\/orders\/(\d+)\/loc$/, hOrderLoc],
  ['GET', /^\/api\/orders\/(\d+)\/photo\/(\w+)$/, hPhoto],
  ['POST', /^\/api\/orders\/(\d+)\/bid$/, hBid],
  ['POST', /^\/api\/orders\/(\d+)\/choose$/, hChoose],
  ['POST', /^\/api\/orders\/(\d+)\/instant$/, hInstant],
  ['POST', /^\/api\/orders\/(\d+)\/accept$/, hAccept],
  ['POST', /^\/api\/orders\/(\d+)\/raise$/, c => hRebid(c, 'raise')],
  ['POST', /^\/api\/orders\/(\d+)\/extend$/, c => hRebid(c, 'extend')],
  ['POST', /^\/api\/orders\/(\d+)\/start$/, hStart],
  ['POST', /^\/api\/orders\/(\d+)\/receipt$/, hReceipt],
  ['POST', /^\/api\/orders\/(\d+)\/diff$/, hDiff],
  ['POST', /^\/api\/orders\/(\d+)\/onway$/, hOnway],
  ['POST', /^\/api\/orders\/(\d+)\/deliver$/, hDeliver],
  ['POST', /^\/api\/orders\/(\d+)\/cancel$/, hCancel],
  ['POST', /^\/api\/orders\/(\d+)\/pay$/, hPay],
  ['POST', /^\/api\/orders\/(\d+)\/rate$/, hRate],
  ['POST', /^\/api\/pay\/sim\/([\w-]+)\/complete$/, hSimComplete],
  ['POST', /^\/api\/pay\/paymob\/webhook$/, hPaymobWebhook, false],
  ['POST', /^\/api\/admin\/refunds\/(\d+)$/, hAdminRefund],
  ['POST', /^\/api\/orders\/(\d+)\/messages$/, hMessage],
  ['GET', /^\/api\/admin\/summary$/, hAdminSummary],
  ['POST', /^\/api\/admin\/couriers\/(\d+)$/, hAdminCourier],
  ['POST', /^\/api\/admin\/requests\/(\d+)$/, hAdminRequest],
];

async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  if (m === 'GET' && (p === '/' || p === '/index.html')) return new Response(INDEX_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SEC } });
  if (m === 'GET' && p === '/validation-key.txt') return new Response(KEY_TXT, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SEC } });
  if (m === 'GET' && p === '/sw.js') return new Response(SW_JS, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/', ...SEC } });
  if (m === 'GET' && p === '/manifest.webmanifest') return json({ name: 'حتلي ناو', short_name: 'حتلي ناو', lang: 'ar', dir: 'rtl', start_url: '/', display: 'standalone', background_color: '#c2410c', theme_color: '#c2410c',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }] }, 200, { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' });
  const ic = m === 'GET' && p.match(/^\/icon-(192|512)\.png$/);
  if (ic) return new Response(Uint8Array.from(atob(ICONS[ic[1]]), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400', ...SEC } });
  if (!p.startsWith('/api/')) return new Response('Not found', { status: 404 });
  if (m !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== url.host) throw new HttpError(403, 'مرفوض');
  }
  for (const [method, re, handler, auth] of ROUTES) {
    if (method !== m) continue;
    const mm = re.exec(p);
    if (!mm) continue;
    const ctx = { req, env, url, params: mm.slice(1) };
    if (auth !== false) {
      const user = await getUser(req, env);
      if (!user) throw new HttpError(401, 'سجّل الدخول أولاً');
      ctx.user = user;
    }
    return handler(ctx);
  }
  throw new HttpError(404, 'غير موجود');
}

export default {
  async fetch(req, env, ctx) {
    ORIGIN = new URL(req.url).origin;
    try { const r = await route(req, env); if (PENDING.length) { const w = Promise.allSettled(PENDING.splice(0)); if (ctx && ctx.waitUntil) ctx.waitUntil(w); else await w; } return r; }
    catch (e) {
      if (e instanceof HttpError) return json({ error: e.msg, ...(e.extra || {}) }, e.status);
      console.error(e && e.stack || e);
      return json({ error: 'خطأ في الخادم' }, 500);
    }
  },
};
