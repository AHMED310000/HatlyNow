import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { makeDB } from './d1shim.mjs';
import worker from '../dist/worker.js';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const env = { KYC_REQUIRED: '0', DB: makeDB(), APP_SECRET: 'test-secret-test-secret', OTP_DEBUG: '1', ADMIN_PHONES: '01000000003', CREDIT_LIMIT: '150' };
const srv = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8788' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8788);
const b = await chromium.launch();
const errs = [];
const mk = async () => { const c = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CE ' + m.text()); }); await p.goto('http://localhost:8788/'); return p; };
const cust = await mk(), cour = await mk();
async function login(p, phone, name) {
  await p.fill('#ph', phone); await p.click('[data-a=sendCode]');
  await p.waitForSelector('#cd'); const code = (await p.innerText('.warn b')).trim();
  await p.fill('#cd', code); if (await p.$('#nm')) await p.fill('#nm', name); await p.click('[data-a=verify]');
  await p.waitForSelector('nav');
}
await login(cust, '01011111111', 'أحمد العميل');
await login(cour, '01022222222', 'سامي المندوب');
await cour.click('[data-a=tab][data-v=me]'); await cour.selectOption('#vh', 'موتوسيكل'); await cour.click('[data-a=register]');
await cour.waitForSelector('text=قيد المراجعة');
env.DB.raw.exec("UPDATE users SET courier_status='approved' WHERE phone='+201022222222'");
await cour.reload(); await cour.waitForSelector('nav');
await cour.click('[data-a=role][data-v=courier]');
// customer creates a free order
await cust.fill('#f1', 'علبة دواء من الصيدلية'); await cust.fill('#f2', 'صيدلية النور'); await cust.fill('#f3', 'شارع البحر'); await cust.fill('#f5', '100');
await cust.click('[data-a=create]'); await cust.waitForSelector('text=العروض');
// courier sees it and bids
await cour.click('[data-a=tab][data-v=avail]'); await cour.waitForSelector('.card.click', { timeout: 8000 });
await cour.click('.card.click'); await cour.waitForSelector('#bp'); await cour.fill('#bp', '38'); await cour.click('[data-a=bid]');
await cour.waitForSelector('text=عرضك الحالي');
// customer sees bid in near real time (polling) and chooses it
await cust.waitForSelector('[data-a=choose]', { timeout: 8000 }); await cust.click('[data-a=choose]');
await cust.waitForSelector('text=تم الإسناد');
await cour.waitForSelector('[data-a=start]', { timeout: 8000 }); await cour.click('[data-a=start]');
// receipt with a real tiny jpeg
const fs = await import('node:fs'); fs.writeFileSync('/tmp/r.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
await cour.waitForSelector('#r1'); await cour.setInputFiles('#r1', '/tmp/r.png'); await cour.waitForFunction(() => document.querySelectorAll('.ph img').length === 1);
await cour.setInputFiles('#r2', '/tmp/r.png'); await cour.waitForFunction(() => document.querySelectorAll('.ph img').length === 2);
await cour.fill('#r3', '90'); await cour.click('[data-a=submitRec]');
await cour.waitForSelector('[data-a=onway]'); await cour.click('[data-a=onway]');
await cour.waitForSelector('[data-a=deliver]'); await cour.click('[data-a=deliver]');
await cour.waitForSelector('text=السجل المالي');
// chat
await cour.fill('input[data-p^="chat."]', 'وصلت'); await cour.click('[data-a=send]');
await cust.waitForSelector('text=وصلت', { timeout: 8000 });
await cour.click('[data-a=tab][data-v=wallet]'); await cour.waitForSelector('text=مستحقات المنصة');
const wallet = await cour.innerText('main');
await cust.screenshot({ path: '/tmp/claude-0/-home-claude/7c7a3f95-8532-54ba-a419-345a1962ca69/scratchpad/e2e_cust.png' });
await cour.screenshot({ path: '/tmp/claude-0/-home-claude/7c7a3f95-8532-54ba-a419-345a1962ca69/scratchpad/e2e_wallet.png' });
console.log('wallet has dues 7:', /٧ ج\.م/.test(wallet));
console.log('ERRORS:', errs);
await b.close(); srv.close();
