# Hatly Now — المرحلة 1 (الحسابات + قاعدة البيانات + المحفظة على الخادم)

## الموجود
- `dist/worker.js`: ملف واحد جاهز للصق في Cloudflare (فيه الخادم والواجهة ومفتاح التحقق).
- `schema.sql`: جداول قاعدة البيانات (اتنفّذت فعلاً على قاعدة `hatlynow-db`).
- `src/`: الكود المصدري. `test/`: اختبارات (`node test/api.test.mjs`).

## النشر من الموبايل
1. Cloudflare → Workers & Pages → Create → Workers → Hello World. سمّيه `hatlynow` وDeploy.
2. افتحه → Edit code → امسح الكود كله والصق محتوى `dist/worker.js` → Deploy.
3. Settings → Bindings → Add → D1 database: الاسم `DB`، القاعدة `hatlynow-db`.
4. Settings → Variables and Secrets:
   - `APP_SECRET` (نوع Secret): نص عشوائي طويل (32 حرف أو أكثر).
   - `ADMIN_PHONES`: رقمك (01xxxxxxxxx). بيفتح لك تبويب «إدارة».
   - `OTP_DEBUG` = `1`: للتجربة فقط. بيعرض كود الدخول على الشاشة.
5. افتح رابط الـ Worker وسجّل بدخولك.

## قبل الإطلاق الحقيقي (لازم)
- احذف `OTP_DEBUG` واربط مزوّد إرسال الكود عبر `OTP_WEBHOOK_URL` (و`OTP_WEBHOOK_TOKEN`). الخادم بيبعت `{phone, code, message}` بطلب POST.
- الدفع الإلكتروني مقفول افتراضياً. `PAYMENTS_SIMULATED=1` للتجربة فقط: بيحسب أرباح من غير تحصيل فلوس حقيقي.
- السحب والسداد طلبات بتتأكد يدوياً من تبويب «إدارة».

## ملاحظة
- النسخة القديمة (Supabase التجريبية) محفوظة في مجلد `legacy-supabase/` ولا تُنشر.
- النشر على Cloudflare بيبني من جذر المستودع (`wrangler.toml` → `dist/worker.js`). بعد أي تعديل في `src/` شغّل `node build.mjs` وارفع `dist/worker.js`.

## المرحلة 2: التحديث اللحظي
- اتصال WebSocket واحد لكل مستخدم (`/api/ws`) عن طريق Durable Object اسمه `Hub`. الخادم بيبعت "إشارة تغيير" صغيرة (من غير بيانات خاصة) والواجهة بتجيب الجديد فوراً.
- لو الاتصال وقع، الواجهة بترجع تتحدث كل 3 ثواني تلقائياً. النقطة الخضراء جنب اسم التطبيق = متصل مباشرة.
- الاختبارات: `node test/realtime.test.mjs` و `node test/e2e-rt.mjs`.
