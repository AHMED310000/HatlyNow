# Hatly Now — المشروع المقسّم البسيط

## الملفات
1. `index.html`: هيكل الصفحات (شاشة تسجيل الدخول + التطبيق).
2. `style.css`: التنسيقات الإضافية.
3. `supabase-config.js`: مكان وضع رابط ومفتاح Supabase فقط.
4. `auth.js`: تسجيل الدخول وإنشاء الحساب والخروج (مع وضع تجربة محلي تلقائي قبل ربط Supabase).
5. `app.js`: منطق الطلبات والمزايدة والتتبع والمحادثة والمحفظة.
6. `validation-key.txt`: ملف التحقق لـ Cloudflare.

## خطوات التشغيل والنشر على Cloudflare Pages
1. أنشئ مشروعاً مجانياً على **Supabase**، وانسخ `Project URL` و`anon key` وضعهما في `supabase-config.js`.
2. اسحب هذا المجلد وأفلته في **Cloudflare Pages → Upload assets** وانشره فوراً بدون سطر أوامر أو `worker.js`.
