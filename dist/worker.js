// Hatly Now — Phase 1 backend: accounts (phone OTP), orders/bids, server-side wallet.
// Cloudflare Worker + D1. No dependencies.
const INDEX_HTML = "<!doctype html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#c2410c\">\n<title>Hatly Now</title>\n<style>\n:root{--bg:#faf7f4;--card:#fff;--ink:#1f1a17;--mut:#6b625c;--line:#e8e1db;--pri:#c2410c;--pri-ink:#fff;--pri-soft:#fff1e8;--ok:#0f766e;--ok-soft:#e3f5f2;--warn:#a16207;--warn-soft:#fef6dc;--bad:#b91c1c;--bad-soft:#fde8e8;--r:14px}\n@media (prefers-color-scheme:dark){:root{--bg:#161210;--card:#211b18;--ink:#f4ede8;--mut:#a69b93;--line:#38302b;--pri:#fb923c;--pri-ink:#1b0f07;--pri-soft:#3a2314;--ok:#5eead4;--ok-soft:#10302c;--warn:#facc15;--warn-soft:#3a3010;--bad:#fca5a5;--bad-soft:#401a1a}}\n*{box-sizing:border-box}\nhtml,body{margin:0}\nbody{background:var(--bg);color:var(--ink);font-family:\"Segoe UI\",Tahoma,\"Noto Sans Arabic\",system-ui,sans-serif;font-size:15px;line-height:1.55;-webkit-text-size-adjust:100%}\n#app{max-width:520px;margin:0 auto;padding:0 16px 96px}\nbutton,input,select,textarea{font:inherit;color:inherit}\nbutton{cursor:pointer}\nheader{position:sticky;top:0;z-index:5;background:var(--bg);display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);gap:8px}\n.brand{font-size:20px;font-weight:700;letter-spacing:.2px}.brand b{color:var(--pri)}\n.hr{display:flex;align-items:center;gap:6px}\n.seg{display:flex;background:var(--card);border:1px solid var(--line);border-radius:999px;padding:3px}\n.seg button{border:0;background:none;padding:5px 14px;border-radius:999px;font-weight:600;color:var(--mut)}\n.seg button.on{background:var(--pri);color:var(--pri-ink)}\n.ib{position:relative;border:1px solid var(--line);background:var(--card);border-radius:50%;width:38px;height:38px;font-size:16px}\n.ib i{position:absolute;top:-4px;inset-inline-start:-4px;background:var(--bad);color:#fff;font-style:normal;font-size:11px;min-width:18px;height:18px;border-radius:9px;display:grid;place-items:center;padding:0 4px}\nh2{font-size:19px;margin:18px 0 10px}h3{font-size:15px;margin:0 0 8px}\n.card,.sec{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:14px;margin:0 0 12px}\n.card.click{cursor:pointer}\n.row{display:flex;justify-content:space-between;align-items:center;gap:8px}\n.mut{color:var(--mut);font-size:13px}\n.chip{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;background:var(--pri-soft);color:var(--pri);white-space:nowrap}\n.chip.ok{background:var(--ok-soft);color:var(--ok)}.chip.bad{background:var(--bad-soft);color:var(--bad)}.chip.warn{background:var(--warn-soft);color:var(--warn)}\nlabel{display:block;font-weight:600;font-size:13px;margin:12px 0 4px}\ninput[type=text],input[type=number],select,textarea{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);min-height:44px}\ntextarea{resize:vertical;min-height:70px}\n.btn{display:block;width:100%;border:0;background:var(--pri);color:var(--pri-ink);font-weight:700;padding:12px;border-radius:12px;min-height:46px;margin-top:10px}\n.btn.sec2{background:var(--card);color:var(--ink);border:1px solid var(--line)}\n.btn.bad{background:var(--bad-soft);color:var(--bad)}\n.btn.sm{display:inline-block;width:auto;padding:7px 16px;min-height:38px;margin:0}\n.btn[disabled]{opacity:.45;cursor:not-allowed}\n.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.opts{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.opt{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0;font-weight:600;background:var(--card)}\n.opt input{accent-color:var(--pri);width:18px;height:18px}\n.kv{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px dashed var(--line)}.kv:last-child{border:0}\n.note,.warn,.okb,.bad2{border-radius:10px;padding:9px 12px;margin:8px 0;font-size:13.5px}\n.note{background:var(--pri-soft)}.warn{background:var(--warn-soft);color:var(--warn)}.okb{background:var(--ok-soft);color:var(--ok)}.bad2{background:var(--bad-soft);color:var(--bad)}\nnav{position:fixed;bottom:0;inset-inline:0;background:var(--card);border-top:1px solid var(--line);display:flex;justify-content:center;padding-bottom:env(safe-area-inset-bottom);z-index:6}\nnav div{display:flex;max-width:520px;width:100%}\nnav button{flex:1;border:0;background:none;padding:10px 4px;color:var(--mut);font-weight:600;font-size:13px;min-height:54px}\nnav button span{display:block;font-size:19px}\nnav button.on{color:var(--pri)}\n.map{width:100%;height:auto;background:var(--pri-soft);border-radius:12px;display:block}\n.steps{display:flex;gap:4px;margin:12px 0 4px}\n.steps i{flex:1;height:5px;border-radius:3px;background:var(--line)}.steps i.on{background:var(--pri)}\n.stl{display:flex;justify-content:space-between;font-size:11px;color:var(--mut)}\n.bid{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}.bid:last-child{border:0}\n.chat{display:flex;flex-direction:column;gap:6px;max-height:280px;overflow:auto;margin-bottom:8px}\n.m{max-width:80%;padding:7px 11px;border-radius:14px;background:var(--bg);border:1px solid var(--line);align-self:flex-start}\n.m.me{align-self:flex-end;background:var(--pri-soft);border-color:transparent}\n.m.sys{align-self:center;background:none;border:0;color:var(--mut);font-size:12.5px;text-align:center;max-width:100%}\n.m img,.ph img{max-width:100%;border-radius:8px;display:block}\n.ph{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.ph div{border:1px dashed var(--line);border-radius:10px;padding:6px;text-align:center;font-size:12px;color:var(--mut);min-height:60px}\n.big{font-size:26px;font-weight:700}\n.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;background:var(--pri)}\n#toast{position:fixed;bottom:76px;inset-inline:16px;max-width:488px;margin:0 auto;background:var(--ink);color:var(--bg);padding:11px 14px;border-radius:12px;z-index:9;opacity:0;pointer-events:none;transition:opacity .2s;text-align:center;font-size:14px}\n#toast.on{opacity:1}\n.empty{text-align:center;color:var(--mut);padding:30px 10px}\n.link{background:none;border:0;color:var(--pri);font-weight:700;padding:6px 0}\n.chatrow{display:flex;gap:6px}.chatrow input{flex:1}.chatrow .btn{width:auto;margin:0;padding:0 16px}\n\n.login{min-height:100vh;display:flex;flex-direction:column;justify-content:center;padding:24px 0}\n.login .brand{font-size:30px;text-align:center;margin-bottom:6px}.login p{text-align:center;color:var(--mut);margin:0 0 18px}\ninput[dir=ltr]{text-align:left}\n.cd{font-variant-numeric:tabular-nums}\n.mapbox{height:260px;border-radius:12px;overflow:hidden;position:relative;z-index:0;isolation:isolate;background:var(--pri-soft);margin-bottom:8px}.leaflet-container{z-index:0;font-family:inherit}.pin{font-size:24px;line-height:1;text-align:center;filter:drop-shadow(0 1px 2px #0006)}.mapph{display:flex;align-items:center;justify-content:center;height:100%;color:var(--mut)}\n.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--mut);margin-inline-start:6px;vertical-align:middle}.dot.on{background:var(--ok)}\n</style>\n</head>\n<body>\n<noscript>يلزم تفعيل جافاسكريبت لتشغيل التطبيق.</noscript>\n<div id=\"app\"></div>\n<div id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n<script>\n'use strict';\nconst TYPES={free:{n:'طلب حر',bid:true,i:'🛍️',h:'شراء من أي متجر'},errand:{n:'مشوار متنوع',bid:true,i:'🧭',h:'أي مهمة أو مشوار'},food:{n:'طلب طعام',bid:false,i:'🍔',h:'سعر فوري ثابت'},store:{n:'متجر متعاقد',bid:false,i:'🏪',h:'سعر فوري ثابت'}};\nconst STEPS=['الإسناد','تم الإسناد','الشراء','في الطريق','التسليم'];\nconst floorOf=km=>Math.round(10+4*km),guideOf=km=>Math.round(floorOf(km)*1.4/5)*5,fixedOf=km=>Math.round(12+5*km);\nconst fmt=n=>Number(n||0).toLocaleString('ar-EG',{maximumFractionDigits:0})+' ج.م';\nconst esc=s=>String(s==null?'':s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\nconst $=s=>document.querySelector(s);\nconst snow=()=>Date.now()+S.off;\nconst S={me:null,off:0,role:'customer',tab:'new',open:null,detail:null,list:[],avail:[],tasks:[],wallet:null,admin:null,sig:'',busy:false,dirty:false,\n login:{step:'phone',phone:'',code:'',name:'',isNew:false,dbg:''},\n draft:{type:'free',title:'',from:'',to:'',km:5,value:'',pay:'cash',pl:null,dl:null,pm:'pickup'},cl:{},mv:null,leaf:null,shareOn:false,locOn:false,bidDraft:{},rec:{},chat:{},amt:{},cancelAsk:false,vehicle:'',seen:{}};\n\n/* ---------- network ---------- */\nasync function api(path,method,data){\n  const r=await fetch(path,{method:method||'GET',credentials:'same-origin',headers:method&&method!=='GET'?{'content-type':'application/json'}:{},body:method&&method!=='GET'?JSON.stringify(data||{}):undefined});\n  let j={};try{j=await r.json()}catch{}\n  if(j.server_now)S.off=j.server_now-Date.now();\n  if(!r.ok){const e=new Error(j.error);e.status=r.status;e.msg=j.error||'تعذّر الاتصال بالخادم';e.j=j;throw e}\n  return j;\n}\nlet tt;function toast(m){const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),3500)}\nconst isCourier=()=>S.me&&S.me.courier_status==='approved';\n\nasync function refresh(){\n  if(!S.me)return false;\n  let sig='';\n  try{\n    if(S.open){const j=await api('/api/orders/'+S.open);S.detail=j.order;sig=JSON.stringify(j.order);watch([j.order])}\n    else if(S.tab==='list'){const j=await api('/api/orders?scope=mine');S.list=j.orders;sig=JSON.stringify(j.orders);watch(j.orders)}\n    else if(S.tab==='avail'){const j=await api('/api/orders?scope=available');S.avail=j.orders;sig=JSON.stringify(j.orders)}\n    else if(S.tab==='tasks'){const j=await api('/api/orders?scope=tasks');S.tasks=j.orders;sig=JSON.stringify(j.orders);watch(j.orders)}\n    else if(S.tab==='wallet'){S.wallet=await api('/api/wallet');sig=JSON.stringify(S.wallet)}\n    else if(S.tab==='admin'){S.admin=await api('/api/admin/summary');sig=JSON.stringify(S.admin)}\n    else if(S.tab==='me'){S.me=await api('/api/me');sig=JSON.stringify(S.me)}\n  }catch(e){\n    if(e.status===401){S.me=null;S.sig='';return true}\n    if(e.status===404&&S.open){S.open=null;S.detail=null;return true}\n    return false;\n  }\n  const ch=sig!==S.sig;S.sig=sig;return ch;\n}\nfunction watch(orders){\n  for(const o of orders){\n    const k=o.status+':'+(o.bids?o.bids.length:'')+':'+(o.diff?o.diff.status:'');\n    const prev=S.seen[o.id];S.seen[o.id]=k;\n    if(prev===undefined||prev===k)continue;\n    if(prev.split(':')[0]!==o.status)toast(`«${o.title}»: ${stLabel(o)}`);\n    else if(o.bids&&o.me==='customer'&&prev.split(':')[1]!==String(o.bids.length))toast(`عرض جديد على «${o.title}»`);\n    else if(o.diff&&o.diff.status==='pending'&&o.me==='customer')toast(`«${o.title}»: المندوب يطلب موافقتك على فرق السعر`);\n  }\n}\n\n/* ---------- views ---------- */\nconst stLabel=o=>({bidding:o.expired?'اختر عرضاً':'مزايدة مفتوحة',nooffers:'لا عروض',matching:'بانتظار مندوب',assigned:'تم الإسناد',buying:o.type==='free'?'جاري الشراء':'جاري الاستلام',ontheway:'في الطريق',delivered:'تم التسليم',cancelled:'ملغي'}[o.status]);\nconst stCls=o=>o.status==='delivered'?'ok':o.status==='cancelled'||o.status==='nooffers'?'bad':o.status==='bidding'?'warn':'';\nconst stepIdx=o=>({bidding:0,nooffers:0,matching:0,assigned:1,buying:2,ontheway:3,delivered:4,cancelled:0}[o.status]);\n\nfunction viewLogin(){\n  const L=S.login;\n  return `<div class=\"login\"><div class=\"brand\"><b>Hatly</b> Now</div><p>اطلب أي حاجة، ويوصلك مندوب قريب منك</p><div class=\"sec\">\n  ${L.step==='phone'?`<label for=\"ph\">رقم الموبايل</label><input type=\"tel\" id=\"ph\" dir=\"ltr\" inputmode=\"tel\" autocomplete=\"tel\" placeholder=\"01XXXXXXXXX\" data-p=\"login.phone\" value=\"${esc(L.phone)}\">\n  <button class=\"btn\" data-a=\"sendCode\">إرسال كود الدخول</button>`\n  :`<div class=\"mut\">أرسلنا كوداً من 6 أرقام إلى <b dir=\"ltr\">${esc(L.phone)}</b></div>\n  ${L.dbg?`<div class=\"warn\">وضع التجربة: الكود هو <b dir=\"ltr\">${esc(L.dbg)}</b>. عطّل هذا الوضع قبل الإطلاق.</div>`:''}\n  <label for=\"cd\">الكود</label><input type=\"text\" id=\"cd\" dir=\"ltr\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"6\" data-p=\"login.code\" value=\"${esc(L.code)}\">\n  ${L.isNew?`<label for=\"nm\">اسمك</label><input type=\"text\" id=\"nm\" autocomplete=\"name\" data-p=\"login.name\" value=\"${esc(L.name)}\">`:''}\n  <button class=\"btn\" data-a=\"verify\">دخول</button><button class=\"btn sec2\" data-a=\"changePhone\">تغيير الرقم</button>`}\n  </div></div>`;\n}\nfunction header(){\n  return `<header><div class=\"brand\"><b>Hatly</b> Now<span class=\"dot ${S.ws?'on':''}\" id=\"dot\" title=\"${S.ws?'متصل مباشرة':'غير متصل'}\"></span></div><div class=\"hr\">${isCourier()?`<div class=\"seg\" role=\"group\" aria-label=\"الدور\"><button class=\"${S.role==='customer'?'on':''}\" data-a=\"role\" data-v=\"customer\">عميل</button><button class=\"${S.role==='courier'?'on':''}\" data-a=\"role\" data-v=\"courier\">مندوب</button></div>`:''}</div></header>`;\n}\nfunction nav(){\n  const t=S.role==='customer'?[['new','✏️','طلب جديد'],['list','📦','طلباتي'],['me','👤','حسابي']]:[['avail','📋','المتاحة'],['tasks','🛵','مهامي'],['wallet','👛','المحفظة'],['me','👤','حسابي']];\n  if(S.me.is_admin)t.push(['admin','🛡️','إدارة']);\n  return `<nav><div>${t.map(x=>`<button class=\"${S.tab===x[0]&&!S.open?'on':''}\" data-a=\"tab\" data-v=\"${x[0]}\"><span>${x[1]}</span>${x[2]}</button>`).join('')}</div></nav>`;\n}\nfunction guideHTML(){\n  const d=S.draft,km=+d.km||0,T=TYPES[d.type],hv=S.me.config.high_value;let h='';\n  if(km>=1)h+=T.bid?`<div class=\"kv\"><span>السعر الاسترشادي</span><b>${fmt(guideOf(km))}</b></div><div class=\"kv\"><span>الحد الأدنى للمزايدة (حسب المسافة)</span><b>${fmt(floorOf(km))}</b></div>`\n    :`<div class=\"kv\"><span>سعر التوصيل الثابت</span><b>${fmt(fixedOf(km))}</b></div><div class=\"note\">أول مندوب متاح يقبل الطلب بهذا السعر.</div>`;\n  if(+d.value>=hv)h+=`<div class=\"warn\">قيمة الطلب مرتفعة (${fmt(hv)} فأكثر): ${S.me.config.online_enabled?'الدفع الإلكتروني إلزامي.':'تتطلب دفعاً إلكترونياً وهو غير مفعّل بعد.'}</div>`;\n  return h;\n}\nfunction kmHTML(){const d=S.draft;return d.pl&&d.dl?`<div class=\"kv\"><span>المسافة (محسوبة من الخريطة)</span><b>${d.km} كم</b></div>`:`<label for=\"f4\">المسافة التقريبية (كم)</label><input type=\"number\" id=\"f4\" inputmode=\"decimal\" min=\"1\" max=\"30\" data-p=\"draft.km\" data-live=\"guide\" value=\"${esc(d.km)}\">${S.leaf==='fail'?'':'<div class=\"mut\">أو حدّد الاستلام والتسليم على الخريطة لحساب المسافة تلقائياً.</div>'}`}\nfunction viewNew(){\n  const d=S.draft,on=S.me.config.online_enabled;\n  return `<h2>طلب جديد</h2>${S.me.owed>0?`<div class=\"warn\">عليك مستحقات إلغاء سابقة بقيمة ${fmt(S.me.owed)}.</div>`:''}<div class=\"sec\">\n  <label>نوع الطلب</label><div class=\"opts\">${Object.entries(TYPES).map(([k,v])=>`<label class=\"opt\"><input type=\"radio\" name=\"type\" value=\"${k}\" data-p=\"draft.type\" data-render ${d.type===k?'checked':''}><span>${v.i} ${v.n}<br><small class=\"mut\">${v.h}</small></span></label>`).join('')}</div>\n  <label for=\"f1\">${d.type==='free'?'ماذا تريد أن نشتري؟':d.type==='errand'?'وصف المشوار':d.type==='food'?'الطلب والمطعم':'الطلب واسم المتجر'}</label>\n  <textarea id=\"f1\" maxlength=\"300\" data-p=\"draft.title\" placeholder=\"مثال: علبة أدوية من صيدلية قريبة\">${esc(d.title)}</textarea>\n  <label for=\"f2\">موقع الاستلام</label><input type=\"text\" id=\"f2\" maxlength=\"200\" data-p=\"draft.from\" value=\"${esc(d.from)}\" placeholder=\"اسم المتجر أو العنوان\">\n  <label for=\"f3\">موقع التسليم</label><input type=\"text\" id=\"f3\" maxlength=\"200\" data-p=\"draft.to\" value=\"${esc(d.to)}\" placeholder=\"عنوانك\">\n  ${S.leaf==='fail'?'':`<label>حدّد المكان على الخريطة</label><div class=\"opts\"><label class=\"opt\"><input type=\"radio\" name=\"pm\" value=\"pickup\" data-p=\"draft.pm\" ${d.pm==='pickup'?'checked':''}> 📍 الاستلام</label><label class=\"opt\"><input type=\"radio\" name=\"pm\" value=\"drop\" data-p=\"draft.pm\" ${d.pm==='drop'?'checked':''}> 🏁 التسليم</label></div>\n  <div class=\"mapbox\" id=\"pmap\"><div class=\"mapph\">جاري تحميل الخريطة…</div></div><button class=\"btn sec2 sm\" data-a=\"myloc\" type=\"button\">📍 استخدم موقعي الحالي</button>`}\n  <div id=\"kmbox\">${kmHTML()}</div>\n  <div><label for=\"f5\">قيمة المشتريات التقديرية (ج.م)</label><input type=\"number\" id=\"f5\" inputmode=\"numeric\" min=\"0\" data-p=\"draft.value\" data-live=\"guide\" value=\"${esc(d.value)}\"></div>\n  <label>طريقة الدفع</label><div class=\"opts\"><label class=\"opt\"><input type=\"radio\" name=\"pay\" value=\"cash\" data-p=\"draft.pay\" ${d.pay==='cash'?'checked':''}> 💵 نقداً</label><label class=\"opt\" ${on?'':'style=\"opacity:.5\"'}><input type=\"radio\" name=\"pay\" value=\"online\" data-p=\"draft.pay\" ${d.pay==='online'?'checked':''} ${on?'':'disabled'}> 💳 إلكترونياً</label></div>\n  ${on?'':'<div class=\"mut\" style=\"margin-top:6px\">الدفع الإلكتروني غير مفعّل بعد.</div>'}\n  <div id=\"guide\" style=\"margin-top:10px\">${guideHTML()}</div>\n  <button class=\"btn\" data-a=\"create\">${TYPES[d.type].bid?'نشر الطلب وطلب عروض':'تأكيد الطلب'}</button></div>`;\n}\nfunction card(o,extra){\n  return `<div class=\"card click\" data-a=\"open\" data-id=\"${o.id}\"><div class=\"row\"><b>${TYPES[o.type].i} ${esc(o.title)}</b><span class=\"chip ${stCls(o)}\">${stLabel(o)}</span></div>\n  <div class=\"mut\" style=\"margin-top:4px\">${esc(o.pickup)} ← ${o.dropoff==null?'يظهر بعد القبول':esc(o.dropoff)} · ${o.km} كم${o.dist_km!=null?` · يبعد عنك ${o.dist_km} كم`:''}</div>\n  <div class=\"row\" style=\"margin-top:6px\"><span class=\"mut\">${TYPES[o.type].n} · ${o.pay==='cash'?'نقداً':'إلكتروني'}</span><b>${o.price?fmt(o.price):'استرشادي '+fmt(o.guide)}</b></div>${extra||''}</div>`;\n}\nconst list=(a,empty,extra)=>a.length?a.map(o=>card(o,extra&&extra(o))).join(''):`<div class=\"empty\">${empty}</div>`;\nconst viewList=()=>`<h2>طلباتي</h2>${list(S.list,'لا توجد طلبات بعد.<br>أنشئ أول طلب من تبويب «طلب جديد».')}`;\nconst viewAvail=()=>`<h2>الطلبات المتاحة</h2>${S.locOn?'<div class=\"mut\" style=\"margin-bottom:8px\">📍 الطلبات القريبة منك فقط، الأقرب أولاً.</div>':'<button class=\"btn sec2 sm\" data-a=\"shareOn\">📍 فعّل موقعي لعرض الطلبات القريبة</button>'}${list(S.avail,'لا توجد طلبات مفتوحة الآن.<br>سيظهر هنا أي طلب جديد خلال ثوانٍ.',o=>o.status==='bidding'?`<div class=\"mut\" style=\"margin-top:6px\">الحد الأدنى: ${fmt(o.floor)} · ينتهي خلال <b class=\"cd\" data-cd=\"${o.bid_ends}\"></b></div>`:'')}`;\nconst viewTasks=()=>`<h2>مهامي</h2>${list(S.tasks,'لا توجد مهام بعد.<br>قدّم عرضاً من تبويب «المتاحة».')}`;\nfunction recRows(r){\n  return `<div class=\"kv\"><span>قيمة الطلب (المشتريات)</span><span>${fmt(r.item)}</span></div><div class=\"kv\"><span>رسوم التوصيل</span><span>${fmt(r.fee)}</span></div>\n  <div class=\"kv\"><span>عمولة المنصة ${r.onCourier?'(على رسوم التوصيل)':'(على قيمة الطلب، تُحمَّل على المتجر الشريك)'}</span><span>${fmt(r.comm)}</span></div>\n  ${r.reimb?`<div class=\"kv\"><span>استرداد ثمن المشتريات</span><span>${fmt(r.reimb)}</span></div>`:''}\n  <div class=\"kv\"><b>صافي المندوب</b><b>${fmt(r.net+(r.reimb||0))}</b></div><div class=\"mut\">${r.pay==='cash'?(r.onCourier?'دفع نقدي: العمولة تُضاف إلى مستحقات المنصة.':'دفع نقدي'):'دفع إلكتروني: يُضاف الصافي إلى الرصيد القابل للسحب.'}</div>`;\n}\nfunction viewWallet(){\n  const W=S.wallet;if(!W)return '<div class=\"empty\">جاري التحميل…</div>';\n  const pc=Math.min(100,Math.round(W.dues/W.limit*100)),wr=W.withdrawable-W.pending_withdraw,sr=W.dues-W.pending_settle;\n  const amtBox=(k,max,btn)=>`<div class=\"chatrow\" style=\"margin-top:8px\"><input type=\"number\" inputmode=\"numeric\" min=\"1\" max=\"${max}\" aria-label=\"المبلغ\" placeholder=\"المبلغ\" data-p=\"amt.${k}\" value=\"${esc(S.amt[k]||'')}\"><button class=\"btn sm\" data-a=\"${k}Req\" ${max>0?'':'disabled'}>${btn}</button></div>`;\n  return `<h2>المحفظة</h2><div class=\"two\">\n  <div class=\"card\"><div class=\"mut\">رصيد قابل للسحب</div><div class=\"big\" style=\"color:var(--ok)\">${fmt(W.withdrawable)}</div><div class=\"mut\">صافي أرباح الدفع الإلكتروني</div>${amtBox('withdraw',wr,'طلب سحب')}</div>\n  <div class=\"card\"><div class=\"mut\">مستحقات المنصة</div><div class=\"big\" style=\"color:var(--pri)\">${fmt(W.dues)}</div><div class=\"mut\">عمولات الدفع النقدي</div>${amtBox('settle',sr,'إبلاغ بالسداد')}</div></div>\n  <div class=\"card\"><div class=\"row\"><b>حد المديونية النقدية</b><span>${fmt(W.dues)} / ${fmt(W.limit)}</span></div><div class=\"bar\"><i style=\"width:${pc}%\"></i></div>\n  ${W.dues>=W.limit?'<div class=\"bad2\">بلغت حد المديونية: لن تستلم طلبات نقدية جديدة حتى تسدّد مستحقاتك.</div>':'<div class=\"mut\" style=\"margin-top:6px\">عند بلوغ الحد يتوقف استلام الطلبات النقدية حتى السداد.</div>'}\n  <div class=\"mut\" style=\"margin-top:6px\">السحب والسداد يُنفَّذان يدوياً بعد مراجعة الإدارة.</div></div>\n  ${W.requests.length?`<h3>طلباتي المالية</h3>${W.requests.map(r=>`<div class=\"card\"><div class=\"row\"><span>${r.kind==='withdraw'?'سحب':'سداد'} ${fmt(r.amount)}</span><span class=\"chip ${r.status==='done'?'ok':r.status==='rejected'?'bad':'warn'}\">${{pending:'قيد المراجعة',done:'تم',rejected:'مرفوض'}[r.status]}</span></div></div>`).join('')}`:''}\n  <h3>السجل المالي</h3>${W.deliveries.length?W.deliveries.map(r=>`<div class=\"card\"><b>${esc(r.title)}</b>${recRows(r)}</div>`).join(''):'<div class=\"empty\">لا توجد عمليات بعد.</div>'}`;\n}\nfunction viewMe(){\n  const m=S.me,cs=m.courier_status;\n  return `<h2>حسابي</h2><div class=\"sec\"><div class=\"kv\"><span>الاسم</span><b>${esc(m.name)}</b></div><div class=\"kv\"><span>الموبايل</span><b dir=\"ltr\">${esc(m.phone)}</b></div></div>\n  ${m.owed>0?`<div class=\"warn\">عليك مستحقات إلغاء بقيمة ${fmt(m.owed)}.</div>`:''}\n  <div class=\"sec\"><h3>العمل كمندوب</h3>${cs==='approved'?`<div class=\"okb\">أنت مندوب معتمد (${esc(m.vehicle)}). بدّل إلى وضع «مندوب» من الأعلى.</div>`\n  :cs==='pending'?'<div class=\"warn\">طلبك قيد المراجعة. سنتواصل معك على رقمك.</div>'\n  :`${cs==='rejected'?'<div class=\"bad2\">تم رفض طلبك السابق. يمكنك التقديم من جديد.</div>':''}<label for=\"vh\">وسيلة التوصيل</label><select id=\"vh\" data-p=\"vehicle\"><option value=\"\" disabled>اختر وسيلة التوصيل</option><option>موتوسيكل</option><option>دراجة</option><option>سيارة</option><option>مشياً</option></select><button class=\"btn\" data-a=\"register\">قدّم كمندوب</button>`}</div>\n  <button class=\"btn sec2\" data-a=\"logout\">تسجيل الخروج</button>`;\n}\nfunction viewAdmin(){\n  const A=S.admin;if(!A)return '<div class=\"empty\">جاري التحميل…</div>';\n  return `<h2>الإدارة</h2><h3>طلبات المناديب (${A.couriers.length})</h3>${A.couriers.length?A.couriers.map(c=>`<div class=\"card\"><b>${esc(c.name)}</b> · <span dir=\"ltr\">${esc(c.phone)}</span><div class=\"mut\">${esc(c.vehicle)}</div><div class=\"two\" style=\"margin-top:8px\"><button class=\"btn sm\" data-a=\"aCourier\" data-id=\"${c.id}\" data-v=\"approve\">اعتماد</button><button class=\"btn sec2 sm\" data-a=\"aCourier\" data-id=\"${c.id}\" data-v=\"reject\">رفض</button></div></div>`).join(''):'<div class=\"empty\">لا توجد طلبات.</div>'}\n  <h3>طلبات السحب والسداد (${A.requests.length})</h3>${A.requests.length?A.requests.map(r=>`<div class=\"card\"><b>${r.kind==='withdraw'?'سحب':'سداد'} ${fmt(r.amount)}</b> · ${esc(r.name)} · <span dir=\"ltr\">${esc(r.phone)}</span><div class=\"mut\">${r.kind==='withdraw'?'حوّل المبلغ للمندوب ثم اضغط «تم».':'تأكد من استلام المبلغ ثم اضغط «تم».'}</div><div class=\"two\" style=\"margin-top:8px\"><button class=\"btn sm\" data-a=\"aReq\" data-id=\"${r.id}\" data-v=\"done\">تم</button><button class=\"btn sec2 sm\" data-a=\"aReq\" data-id=\"${r.id}\" data-v=\"reject\">رفض</button></div></div>`).join(''):'<div class=\"empty\">لا توجد طلبات.</div>'}`;\n}\nconst stageT=o=>({delivered:1,ontheway:.55,buying:o.purchased?.06:0}[o.status]||0);\nconst PA=[30,100],PC=[150,5],PB=[270,45];\nfunction mapSVG(o){\n  const t=stageT(o),u=1-t,x=u*u*PA[0]+2*u*t*PC[0]+t*t*PB[0],y=u*u*PA[1]+2*u*t*PC[1]+t*t*PB[1];\n  return `<svg class=\"map\" viewBox=\"0 0 300 130\" role=\"img\" aria-label=\"مسار الطلب\"><path d=\"M30 100 Q150 5 270 45\" fill=\"none\" stroke=\"var(--pri)\" stroke-width=\"3\" stroke-dasharray=\"6 6\" opacity=\".6\"/>\n  <circle cx=\"30\" cy=\"100\" r=\"7\" fill=\"var(--ok)\"/><text x=\"30\" y=\"122\" font-size=\"11\" text-anchor=\"middle\" fill=\"currentColor\">الاستلام</text><circle cx=\"270\" cy=\"45\" r=\"7\" fill=\"var(--pri)\"/><text x=\"270\" y=\"67\" font-size=\"11\" text-anchor=\"middle\" fill=\"currentColor\">التسليم</text>\n  <text x=\"${x}\" y=\"${y-8}\" font-size=\"20\" text-anchor=\"middle\" ${o.courier&&o.status!=='cancelled'?'':'style=\"display:none\"'}>🛵</text></svg>`;\n}\nfunction bidForm(o){\n  const d=S.bidDraft[o.id]||{},mine=(o.bids||[]).find(b=>b.mine);\n  return `<div class=\"sec\"><h3>${mine?'تعديل عرضك':'قدّم عرضك'}</h3>${mine?`<div class=\"okb\">عرضك الحالي: ${fmt(mine.price)} · ${mine.eta} دقيقة</div>`:''}\n  <div class=\"two\"><div><label for=\"bp\">سعر التوصيل (أدنى ${fmt(o.floor)})</label><input type=\"number\" id=\"bp\" inputmode=\"numeric\" data-p=\"bidDraft.${o.id}.price\" value=\"${esc(d.price??o.guide)}\"></div>\n  <div><label for=\"be\">وقت الوصول (دقيقة)</label><input type=\"number\" id=\"be\" inputmode=\"numeric\" data-p=\"bidDraft.${o.id}.eta\" value=\"${esc(d.eta??10)}\"></div></div>\n  <button class=\"btn\" data-a=\"bid\" data-id=\"${o.id}\">${mine?'تحديث العرض':'إرسال العرض'}</button>\n  ${o.instant?`<button class=\"btn sec2\" data-a=\"accept\" data-id=\"${o.id}\">قبول فوري بالسعر الاسترشادي (${fmt(o.guide)})</button>`:''}</div>`;\n}\nfunction biddingBox(o){\n  const open=o.status==='bidding'&&!o.expired,cust=o.me==='customer';\n  let h=`<div class=\"sec\"><h3>${o.status==='nooffers'?'لا توجد عروض':'العروض'}</h3><div class=\"kv\"><span>السعر الاسترشادي</span><b>${fmt(o.guide)}</b></div><div class=\"kv\"><span>الحد الأدنى للسعر</span><b>${fmt(o.floor)}</b></div>`;\n  if(open)h+=`<div class=\"note\">تنتهي المهلة خلال <b class=\"cd\" data-cd=\"${o.bid_ends}\"></b></div>`;\n  if(o.status==='bidding'&&o.expired)h+='<div class=\"note\">أُغلقت نافذة العروض. اختر أحد العروض أدناه.</div>';\n  h+=o.bids.length?o.bids.map(b=>`<div class=\"bid\"><div><b>${esc(b.mine?'أنت':b.courier)}</b><div class=\"mut\">${esc(b.vehicle||'')} · ${b.eta} دقيقة</div></div><div class=\"row\" style=\"gap:10px\"><b>${fmt(b.price)}</b>${cust?`<button class=\"btn sm\" data-a=\"choose\" data-id=\"${o.id}\" data-b=\"${b.id}\">اختيار</button>`:''}</div></div>`).join(''):(open?'<div class=\"mut\" style=\"margin-top:8px\">بانتظار عروض المناديب…</div>':'');\n  if(cust){\n    if(open&&!o.instant)h+=`<button class=\"btn sec2\" data-a=\"instant\" data-id=\"${o.id}\">قبول فوري بالسعر الاسترشادي</button>`;\n    if(o.instant&&open)h+='<div class=\"note\">بانتظار أول مندوب يوافق على السعر الاسترشادي…</div>';\n    if(o.status==='nooffers')h+=`<div class=\"two\"><button class=\"btn\" data-a=\"raise\" data-id=\"${o.id}\">رفع السعر 12% وإعادة النشر</button><button class=\"btn sec2\" data-a=\"extend\" data-id=\"${o.id}\">تمديد المهلة 60 ثانية</button></div>`;\n  }\n  return h+'</div>';\n}\nfunction courierBox(o){\n  if(o.me!=='courier'||['delivered','cancelled'].includes(o.status))return '';\n  let h='<div class=\"sec\"><h3>إجراءات المندوب</h3>';\n  if(o.status==='assigned')h+=`<button class=\"btn\" data-a=\"start\" data-id=\"${o.id}\">${o.type==='free'?'بدء الشراء':'بدء الاستلام'}</button>`;\n  if(o.status==='buying'){\n    if(o.type==='free'&&!o.purchased){\n      const r=S.rec[o.id]||{},pend=o.diff&&o.diff.status==='pending';\n      h+=`<div class=\"note\">قبل التوجه للتسليم: ارفع صورة الفاتورة وصورة الغرض.${o.est_value?` السعر المتفق عليه: ${fmt(o.est_value)}.`:' لم يحدد العميل سعراً: سيحتاج لموافقته على السعر.'}</div>\n      ${o.diff&&o.diff.status==='rejected'?'<div class=\"bad2\">رفض العميل فرق السعر. أعد الإدخال بالسعر المتفق عليه.</div>':''}\n      ${pend?`<div class=\"warn\">بانتظار موافقة العميل على ${fmt(o.diff.cost)}…</div>`:`\n      <div class=\"two\"><div><label for=\"r1\">صورة الفاتورة</label><input type=\"file\" id=\"r1\" accept=\"image/*\" capture=\"environment\" data-p=\"rec.${o.id}.receipt\"></div><div><label for=\"r2\">صورة الغرض</label><input type=\"file\" id=\"r2\" accept=\"image/*\" capture=\"environment\" data-p=\"rec.${o.id}.item\"></div></div>\n      <div class=\"ph\"><div>${r.receipt?`<img alt=\"الفاتورة\" src=\"${r.receipt}\">`:'لم تُرفع'}</div><div>${r.item?`<img alt=\"الغرض\" src=\"${r.item}\">`:'لم تُرفع'}</div></div>\n      <label for=\"r3\">السعر الفعلي في المتجر (ج.م)</label><input type=\"number\" id=\"r3\" inputmode=\"numeric\" data-p=\"rec.${o.id}.cost\" value=\"${esc(r.cost??(o.est_value||''))}\">\n      <button class=\"btn\" data-a=\"submitRec\" data-id=\"${o.id}\">رفع الفاتورة والغرض</button>`}`;\n    }else if(o.type==='free')h+=`<div class=\"okb\">تم توثيق الفاتورة والغرض.</div><button class=\"btn\" data-a=\"onway\" data-id=\"${o.id}\">في الطريق للتسليم</button>`;\n    else h+=`<button class=\"btn\" data-a=\"onway\" data-id=\"${o.id}\">تم الاستلام، في الطريق</button>`;\n  }\n  if(o.status==='ontheway')h+=`<button class=\"btn\" data-a=\"deliver\" data-id=\"${o.id}\">تم التسليم</button>`;\n  return h+'</div>';\n}\nfunction viewOrder(o){\n  const i=stepIdx(o),T=TYPES[o.type],cust=o.me==='customer';\n  const other=cust?o.courier:{name:o.customer.name,phone:o.customer.phone};\n  let h=`<div style=\"padding-top:12px\"><button class=\"link\" data-a=\"back\">→ رجوع</button></div>\n  <div class=\"row\"><h2 style=\"margin:6px 0\">${T.i} ${esc(o.title)}</h2><span class=\"chip ${stCls(o)}\">${stLabel(o)}</span></div>\n  <div class=\"sec\">${o.pickup_loc&&S.leaf!=='fail'?'<div class=\"mapbox\" id=\"omap\"><div class=\"mapph\">جاري تحميل الخريطة…</div></div>':mapSVG(o)}<div class=\"steps\">${STEPS.map((s,k)=>`<i class=\"${k<=i&&o.status!=='cancelled'?'on':''}\"></i>`).join('')}</div><div class=\"stl\">${STEPS.map((s,k)=>`<span>${k===2&&o.type!=='free'?'الاستلام':s}</span>`).join('')}</div><div class=\"mut\" style=\"margin-top:6px\">${o.me==='courier'&&['assigned','buying','ontheway'].includes(o.status)?'📍 موقعك يُشارك مع العميل. أبقِ التطبيق مفتوحاً أثناء التوصيل.':''}</div></div>\n  <div class=\"sec\"><div class=\"kv\"><span>الاستلام</span><span>${esc(o.pickup)}</span></div><div class=\"kv\"><span>التسليم</span><span>${o.dropoff==null?'يظهر بعد قبول الطلب':esc(o.dropoff)}</span></div>\n  <div class=\"kv\"><span>المسافة</span><span>${o.km} كم</span></div><div class=\"kv\"><span>الدفع</span><span>${o.pay==='cash'?'💵 نقداً':'💳 إلكتروني'}</span></div>\n  ${o.est_value?`<div class=\"kv\"><span>قيمة المشتريات التقديرية</span><span>${fmt(o.est_value)}</span></div>`:''}\n  ${o.price?`<div class=\"kv\"><span>رسوم التوصيل</span><b>${fmt(o.price)}</b></div>`:''}\n  ${o.courier||!cust?`<div class=\"kv\"><span>${cust?'المندوب':'العميل'}</span><span>${other&&other.name?esc(other.name):''}${other&&other.phone?` · <a href=\"tel:${esc(other.phone)}\" dir=\"ltr\">${esc(other.phone)}</a>`:''}</span></div>`:''}</div>`;\n  if(o.status==='bidding'||o.status==='nooffers'){\n    h+=biddingBox(o);\n    if(o.me==='viewer'&&o.status==='bidding'&&!o.expired)h+=bidForm(o);\n  }\n  if(o.me==='viewer'&&o.status==='matching')h+=`<div class=\"sec\"><h3>طلب بسعر ثابت</h3><div class=\"kv\"><span>سعر التوصيل</span><b>${fmt(o.price)}</b></div><button class=\"btn\" data-a=\"accept\" data-id=\"${o.id}\">قبول الطلب</button></div>`;\n  if(o.diff&&o.diff.status==='pending'&&cust)h+=`<div class=\"sec\" style=\"border-color:var(--warn)\"><h3>طلب موافقة على فرق السعر</h3><div class=\"warn\">السعر الفعلي في المتجر ${fmt(o.diff.cost)}${o.diff.old?` بدلاً من ${fmt(o.diff.old)}`:''}. لن يكمل المندوب إلا بعد ردّك.</div><div class=\"two\"><button class=\"btn\" data-a=\"approve\" data-id=\"${o.id}\">موافقة</button><button class=\"btn sec2\" data-a=\"reject\" data-id=\"${o.id}\">رفض</button></div></div>`;\n  h+=courierBox(o);\n  if(o.has_receipt||o.has_item)h+=`<div class=\"sec\"><h3>توثيق الطلب</h3><div class=\"ph\"><div>${o.has_receipt?`<img alt=\"الفاتورة\" src=\"/api/orders/${o.id}/photo/receipt?v=${o.updated_at}\">`:'🧾'}</div><div>${o.has_item?`<img alt=\"الغرض\" src=\"/api/orders/${o.id}/photo/item?v=${o.updated_at}\">`:'📦'}</div></div>${o.item_cost?`<div class=\"kv\"><span>السعر الفعلي</span><b>${fmt(o.item_cost)}</b></div>`:''}</div>`;\n  if(o.rec)h+=`<div class=\"sec\"><h3>السجل المالي</h3>${recRows(o.rec)}</div>`;\n  if(o.status==='cancelled')h+=`<div class=\"${o.cancelled_comp?'warn':'okb'}\">${o.cancelled_comp?`أُلغي الطلب. تعويض المندوب: ${fmt(o.cancelled_comp)}.`:'أُلغي الطلب مجاناً.'}</div>`;\n  if(o.courier&&o.me!=='viewer'&&o.status!=='cancelled')h+=`<div class=\"sec\"><h3>المحادثة</h3><div class=\"chat\" id=\"chat\">${o.messages.map(m=>m.from==='sys'?`<div class=\"m sys\">${esc(m.text)}</div>`:`<div class=\"m ${m.from===o.me?'me':''}\">${esc(m.text)}</div>`).join('')}</div>\n  <div class=\"chatrow\"><input type=\"text\" maxlength=\"500\" data-p=\"chat.${o.id}\" value=\"${esc(S.chat[o.id]||'')}\" placeholder=\"اكتب رسالة…\" aria-label=\"رسالة\"><button class=\"btn\" data-a=\"send\" data-id=\"${o.id}\">إرسال</button></div></div>`;\n  if(cust&&!['delivered','cancelled'].includes(o.status)){\n    if(S.cancelAsk){const c=o.cancel_quote;\n      h+=`<div class=\"sec\"><h3>تأكيد الإلغاء</h3><div class=\"${c?'warn':'okb'}\">${c?`سيُعوَّض المندوب بمبلغ ${fmt(c)} (${o.purchased?'مشوار + ثمن المشتريات':'مشوار'}).`:'الإلغاء مجاني لأن المندوب لم يبدأ الشراء.'}</div>\n      <div class=\"two\"><button class=\"btn bad\" data-a=\"doCancel\" data-id=\"${o.id}\" data-c=\"${c}\">تأكيد الإلغاء</button><button class=\"btn sec2\" data-a=\"noCancel\">تراجع</button></div></div>`;\n    }else h+=`<button class=\"btn bad\" data-a=\"askCancel\">إلغاء الطلب</button>`;\n  }\n  return h;\n}\nfunction render(){\n  const app=$('#app');\n  if(!S.me){app.innerHTML=viewLogin();return}\n  let m;\n  if(S.open)m=S.detail&&S.detail.id===S.open?viewOrder(S.detail):'<div class=\"empty\">جاري التحميل…</div>';\n  else m={new:viewNew,list:viewList,avail:viewAvail,tasks:viewTasks,wallet:viewWallet,me:viewMe,admin:viewAdmin}[S.tab]();\n  const sy=window.scrollY;\n  app.innerHTML=header()+'<main>'+m+'</main>'+nav();\n  window.scrollTo(0,sy);\n  const v=$('#vh');if(v)v.value=S.vehicle;\n  const c=$('#chat');if(c)c.scrollTop=c.scrollHeight;\n  updateLive();mountMaps();\n}\nconst cdDone={};\nfunction updateLive(){document.querySelectorAll('[data-cd]').forEach(e=>{const s=Math.max(0,Math.ceil((+e.dataset.cd-snow())/1000));e.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(s===0&&!cdDone[e.dataset.cd]){cdDone[e.dataset.cd]=1;setTimeout(poll,1500)}})}\nconst typing=()=>{const a=document.activeElement;return a&&(a.tagName==='TEXTAREA'||a.tagName==='SELECT'||(a.tagName==='INPUT'&&!['file','button','checkbox','radio'].includes(a.type)))};\n\n/* ---------- actions ---------- */\nfunction setPath(p,v){const k=p.split('.');let o=S;for(let i=0;i<k.length-1;i++){if(o[k[i]]==null)o[k[i]]={};o=o[k[i]]}o[k[k.length-1]]=v}\nfunction resizeImg(file){return new Promise((res,rej)=>{const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,900/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.7))};img.onerror=()=>rej();img.src=u})}\nconst post=(p,d)=>api(p,'POST',d);\nconst A={\n  role(d){S.role=d.v;S.tab=d.v==='customer'?'new':'avail';S.open=null;S.detail=null},\n  tab(d){S.tab=d.v;S.open=null;S.detail=null;S.cancelAsk=false;S.sig='';window.scrollTo(0,0)},\n  open(d){S.open=+d.id;S.detail=null;S.cancelAsk=false;S.sig='';window.scrollTo(0,0)},\n  back(){S.open=null;S.detail=null;S.cancelAsk=false;S.sig=''},\n  async sendCode(){const L=S.login;const j=await post('/api/auth/request',{phone:L.phone});L.step='code';L.isNew=j.isNew;L.dbg=j.debugCode||'';L.code=''},\n  changePhone(){S.login.step='phone'},\n  shareOn(){S.shareOn=true;startTrack(true)},\n  async myloc(){const p=await getPos();setPoint(S.draft.pm==='drop'?'dl':'pl',[p.coords.latitude,p.coords.longitude]);if(pmap)pmap.setView([p.coords.latitude,p.coords.longitude],15)},\n  async verify(){const L=S.login;S.me=await post('/api/auth/verify',{phone:L.phone,code:L.code,name:L.name});connectWS();S.login={step:'phone',phone:'',code:'',name:'',isNew:false,dbg:''};S.role='customer';S.tab='new';S.sig=''},\n  async logout(){await post('/api/auth/logout');S.me=null;S.open=null;S.detail=null;S.sig=''},\n  async register(){if(!S.vehicle)throw{msg:'اختر وسيلة التوصيل أولاً'};await post('/api/courier/register',{vehicle:S.vehicle});toast('تم إرسال طلبك للمراجعة');S.me=await api('/api/me')},\n  async create(){const d=S.draft;const j=await post('/api/orders',{type:d.type,title:d.title,pickup:d.from,dropoff:d.to,km:+d.km,est_value:+d.value||0,pay:d.pay,...(d.pl&&d.dl?{pickup_lat:d.pl[0],pickup_lng:d.pl[1],drop_lat:d.dl[0],drop_lng:d.dl[1]}:{})});\n    S.draft={type:d.type,title:'',from:'',to:'',km:5,value:'',pay:'cash',pl:null,dl:null,pm:'pickup'};S.tab='list';S.open=j.id;S.detail=null;S.sig='';window.scrollTo(0,0);toast(TYPES[d.type].bid?'تم نشر طلبك للمناديب. العروض تظهر خلال 90 ثانية.':'تم نشر طلبك. بانتظار أول مندوب متاح.')},\n  async bid(d){const b=S.bidDraft[d.id]||{},o=S.detail;await post(`/api/orders/${d.id}/bid`,{price:b.price??o.guide,eta:b.eta??10});toast('تم إرسال عرضك')},\n  async choose(d){await post(`/api/orders/${d.id}/choose`,{bid_id:+d.b})},\n  async instant(d){await post(`/api/orders/${d.id}/instant`);toast('تم تفعيل القبول الفوري')},\n  async accept(d){await post(`/api/orders/${d.id}/accept`)},\n  async raise(d){await post(`/api/orders/${d.id}/raise`)},\n  async extend(d){await post(`/api/orders/${d.id}/extend`)},\n  async start(d){await post(`/api/orders/${d.id}/start`)},\n  async submitRec(d){const r=S.rec[d.id]||{};if(!r.receipt||!r.item)throw{msg:'ارفع صورة الفاتورة وصورة الغرض أولاً'};const j=await post(`/api/orders/${d.id}/receipt`,{receipt:r.receipt,item:r.item,cost:+r.cost});delete S.rec[d.id];toast(j.needs_approval?'أُرسل طلب موافقة فرق السعر للعميل':'تم توثيق الطلب')},\n  async onway(d){await post(`/api/orders/${d.id}/onway`)},\n  async deliver(d){await post(`/api/orders/${d.id}/deliver`)},\n  async approve(d){await post(`/api/orders/${d.id}/diff`,{approve:true})},\n  async reject(d){await post(`/api/orders/${d.id}/diff`,{approve:false})},\n  async send(d){const t=(S.chat[d.id]||'').trim();if(!t)return;await post(`/api/orders/${d.id}/messages`,{text:t});S.chat[d.id]=''},\n  askCancel(){S.cancelAsk=true},noCancel(){S.cancelAsk=false},\n  async doCancel(d){try{await post(`/api/orders/${d.id}/cancel`,{comp:+d.c})}catch(e){if(e.status===409)S.cancelAsk=true;throw e}S.cancelAsk=false;toast('تم إلغاء الطلب')},\n  async withdrawReq(){await post('/api/wallet/withdraw',{amount:+S.amt.withdraw});S.amt.withdraw='';toast('تم إرسال طلب السحب للمراجعة')},\n  async settleReq(){await post('/api/wallet/settle',{amount:+S.amt.settle});S.amt.settle='';toast('تم إبلاغ الإدارة بالسداد')},\n  async aCourier(d){await post('/api/admin/couriers/'+d.id,{action:d.v})},\n  async aReq(d){await post('/api/admin/requests/'+d.id,{action:d.v})},\n};\nasync function run(a,d){\n  S.busy=true;\n  try{await A[a](d)}catch(e){if(e&&e.status===401){S.me=null}else if(e&&e.msg)toast(e.msg);else toast('تعذّر تنفيذ العملية')}\n  try{await refresh()}catch{}\n  S.busy=false;render();\n  if(S.me)connectWS();else closeWS();\n}\nconst live={guide(){const g=$('#guide');if(g)g.innerHTML=guideHTML()}};\ndocument.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!S.busy&&A[b.dataset.a])run(b.dataset.a,{...b.dataset})});\ndocument.addEventListener('input',e=>{const t=e.target;if(t.dataset.p&&t.type!=='file'){setPath(t.dataset.p,t.value);if(t.dataset.live)live[t.dataset.live]()}});\ndocument.addEventListener('change',async e=>{\n  const t=e.target;\n  if(t.type==='file'&&t.dataset.p){const f=t.files[0];if(f){try{setPath(t.dataset.p,await resizeImg(f));render()}catch{toast('تعذّر قراءة الصورة')}}return}\n  if(t.dataset.p){setPath(t.dataset.p,t.value);if(t.dataset.render)render()}\n});\ndocument.addEventListener('keydown',e=>{if(e.key!=='Enter')return;const p=e.target.dataset.p||'';if(p.startsWith('chat.')&&!S.busy)run('send',{id:p.split('.')[1]});else if(p==='login.phone'&&!S.busy)run('sendCode',{});else if((p==='login.code'||p==='login.name')&&!S.busy)run('verify',{})});\n\n/* ---------- realtime ---------- */\nlet sock=null,retry=0,rtT,ticks=0;\nconst paintDot=()=>{const d=$('#dot');if(d){d.classList.toggle('on',!!S.ws);d.title=S.ws?'متصل مباشرة':'غير متصل'}};\nfunction closeWS(){if(sock){const x=sock;sock=null;S.ws=false;try{x.close()}catch{}}}\nfunction connectWS(){\n  if(!S.me||sock)return;\n  let w;try{w=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws')}catch{return}\n  sock=w;\n  w.onopen=()=>{retry=0;S.ws=true;paintDot();poll()};\n  w.onmessage=e=>{let ev;try{ev=JSON.parse(e.data)}catch{return}onEvent(ev)};\n  w.onclose=()=>{if(sock===w){sock=null;S.ws=false;paintDot();if(S.me){retry=Math.min(retry+1,6);setTimeout(connectWS,Math.min(30000,1000*2**retry))}}};\n  w.onerror=()=>{try{w.close()}catch{}};\n}\nasync function onEvent(ev){\n  if(ev.t==='me'&&S.me){\n    const old=S.me.courier_status;\n    try{S.me=await api('/api/me')}catch{}\n    if(S.me&&S.me.courier_status!==old){closeWS();connectWS();toast(S.me.courier_status==='approved'?'تم اعتمادك كمندوب 🎉':'تم تحديث حالة طلبك')}\n    S.sig='';render();return;\n  }\n  if(ev.t==='loc'){onLoc(ev);return}\n  clearTimeout(rtT);rtT=setTimeout(poll,120);\n}\nasync function poll(){\n  if(document.hidden||S.busy||!S.me)return;\n  const ch=await refresh();\n  trackSync();\n  if(ch){if(typing())S.dirty=true;else render()}\n  else if(S.dirty&&!typing()){S.dirty=false;render()}\n}\n\n/* ---------- maps & location ---------- */\nlet pendT,pmap=null,omap=null,pmk={},ocm=null,watchId=null,lastPost=0,wake=null;\nconst CAIRO=[30.0444,31.2357];\nfunction loadLeaflet(){\n  if(S.leaf==='ok'||S.leaf==='fail'||S.leaf==='loading')return;\n  S.leaf='loading';\n  const done=ok=>{S.leaf=ok&&window.L?'ok':'fail';if(!typing())render()};\n  const add=(css,js,sri)=>new Promise((res,rej)=>{\n    const l=document.createElement('link');l.rel='stylesheet';l.href=css;if(sri){l.integrity=sri[0];l.crossOrigin=''}document.head.appendChild(l);\n    const c=document.createElement('script');c.src=js;if(sri){c.integrity=sri[1];c.crossOrigin=''}c.onload=()=>res();c.onerror=()=>{l.remove();c.remove();rej()};document.head.appendChild(c);\n  });\n  add('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css','https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',['sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=','sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='])\n   .then(()=>done(true),()=>add('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js').then(()=>done(true),()=>done(false)));\n}\nconst pin=(e)=>L.divIcon({className:'',html:`<div class=\"pin\">${e}</div>`,iconSize:[28,28],iconAnchor:[14,26]});\nfunction baseMap(el){\n  const m=L.map(el,{attributionControl:true}).setView(S.mv?S.mv.c:CAIRO,S.mv?S.mv.z:11);\n  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);\n  m.on('moveend',()=>{const c=m.getCenter();S.mv={c:[c.lat,c.lng],z:m.getZoom()}});\n  return m;\n}\nconst kmOf=(a,b)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(b[0]-a[0])/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(r(b[1]-a[1])/2)**2;return Math.max(1,Math.round(12742*Math.asin(Math.sqrt(h))*1.3*10)/10)};\nfunction setPoint(k,ll){\n  const d=S.draft;d[k]=ll;\n  if(d.pl&&d.dl){d.km=kmOf(d.pl,d.dl);if(d.km>30){toast('المسافة أكبر من 30 كم');d[k]=null;d.km=5}}\n  drawPicker();const b=$('#kmbox');if(b)b.innerHTML=kmHTML();live.guide();\n}\nfunction drawPicker(){\n  if(!pmap)return;const d=S.draft;\n  [['pl','📍'],['dl','🏁']].forEach(([k,e])=>{if(pmk[k]){pmap.removeLayer(pmk[k]);pmk[k]=null}if(d[k])pmk[k]=L.marker(d[k],{icon:pin(e)}).addTo(pmap)});\n  if(pmk.ln){pmap.removeLayer(pmk.ln);pmk.ln=null}\n  if(d.pl&&d.dl)pmk.ln=L.polyline([d.pl,d.dl],{color:'#ea580c',dashArray:'6 6'}).addTo(pmap);\n}\nfunction mountMaps(){\n  if(pmap){try{pmap.remove()}catch{}pmap=null;pmk={}}\n  if(omap){try{omap.remove()}catch{}omap=null;ocm=null}\n  const pe=$('#pmap'),oe=$('#omap');\n  if(!pe&&!oe)return;\n  if(S.leaf!=='ok'){loadLeaflet();return}\n  try{\n    if(pe){pe.innerHTML='';pmap=baseMap(pe);pmap.on('click',e=>setPoint(S.draft.pm==='drop'?'dl':'pl',[e.latlng.lat,e.latlng.lng]));drawPicker();\n      const d=S.draft;if(!S.mv&&(d.pl||d.dl))pmap.setView(d.pl||d.dl,14)}\n    if(oe&&S.detail&&S.detail.pickup_loc){\n      const o=S.detail;oe.innerHTML='';omap=baseMap(oe);const pts=[o.pickup_loc];\n      L.marker(o.pickup_loc,{icon:pin('📍')}).addTo(omap);\n      if(o.drop_loc){L.marker(o.drop_loc,{icon:pin('🏁')}).addTo(omap);pts.push(o.drop_loc);L.polyline([o.pickup_loc,o.drop_loc],{color:'#ea580c',dashArray:'6 6',weight:2}).addTo(omap)}\n      const c=S.cl[o.id]||o.courier_loc;\n      if(c){ocm=L.marker([c[0],c[1]],{icon:pin('🛵')}).addTo(omap);pts.push([c[0],c[1]])}\n      omap.fitBounds(pts,{padding:[30,30],maxZoom:16});\n    }\n  }catch(e){S.leaf='fail';render()}\n}\nasync function onLoc(ev){\n  if(S.open!==ev.id)return;\n  try{\n    const j=await api(`/api/orders/${ev.id}/loc`);const c=j.courier_loc;if(!c)return;\n    S.cl[ev.id]=c;\n    if(omap){if(ocm)ocm.setLatLng([c[0],c[1]]);else ocm=L.marker([c[0],c[1]],{icon:pin('🛵')}).addTo(omap)}\n  }catch{}\n}\nconst getPos=()=>new Promise((res,rej)=>{\n  if(!navigator.geolocation)return rej({msg:'جهازك لا يدعم تحديد الموقع'});\n  navigator.geolocation.getCurrentPosition(res,e=>rej({msg:geoMsg(e)}),{enableHighAccuracy:true,timeout:15000,maximumAge:10000});\n});\nconst geoMsg=e=>e&&e.code===1?'تم رفض إذن الموقع. فعّله من إعدادات المتصفح ثم أعد المحاولة':e&&e.code===3?'انتهت مهلة تحديد الموقع':'تعذّر تحديد موقعك';\nfunction startTrack(ask){\n  if(watchId!==null||!navigator.geolocation)return;\n  const send=async p=>{\n    lastPost=Date.now();\n    try{await api('/api/location','POST',{lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy});\n      if(!S.locOn){S.locOn=true;if(S.tab==='avail'&&!S.open){S.sig='';poll()}}}catch(e){}\n  };\n  watchId=navigator.geolocation.watchPosition(p=>{\n    const w=6000-(Date.now()-lastPost);clearTimeout(pendT);\n    if(w<=0)send(p);else pendT=setTimeout(()=>{if(watchId!==null)send(p)},w);   // keep the latest fix, never drop it\n  },e=>{if(e.code===1){stopTrack();S.shareOn=false;toast(geoMsg(e))}else if(ask&&!S.locOn)toast(geoMsg(e))},{enableHighAccuracy:true,maximumAge:5000,timeout:60000});   // timeouts/unavailable are transient: keep watching\n  try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(w=>{wake=w}).catch(()=>{})}catch{}\n}\nfunction stopTrack(){clearTimeout(pendT);if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null}try{wake&&wake.release()}catch{}wake=null}\nconst activeT=o=>o&&o.me==='courier'&&['assigned','buying','ontheway'].includes(o.status);\nfunction trackSync(){\n  const want=isCourier()&&(S.shareOn||activeT(S.detail)||S.tasks.some(activeT));\n  if(want)startTrack(false);else if(watchId!==null){stopTrack();S.locOn=false}\n}\nasync function bgTasks(){\n  if(!isCourier()||document.hidden)return;\n  try{const j=await api('/api/orders?scope=tasks');S.tasks=j.orders}catch{}\n  trackSync();\n}\n\n/* ---------- boot ---------- */\n(async()=>{\n  try{S.me=await api('/api/me')}catch{S.me=null}\n  render();connectWS();\n  setInterval(updateLive,1000);bgTasks();setInterval(bgTasks,30000);\n  setInterval(()=>{if(sock&&sock.readyState===1)try{sock.send('ping')}catch{}},25000);\n  // Safety net: sockets are the fast path; polling only fills gaps (3s offline, ~20s when live).\n  setInterval(()=>{ticks++;if(!S.ws||ticks%7===0)poll()},3000);\n  document.addEventListener('visibilitychange',()=>{if(!document.hidden){connectWS();poll()}});\n})();\n</script>\n</body>\n</html>\n";
const KEY_TXT = "ec948136b31a787ebb6c8a112e3a88bf0239ed0b7d4fa8f5640273c7f7e9f68ce3014933c198df87c4c6cdd26aa347cc6c3f11053c740693b90a9b45cfb5261b";

/* ------------------------------------------------------------------ config */
const BID_MS = 90000, EXT_MS = 60000, RAISE = 0.12, HIGH = 500;
const COMM_FEE = 0.18, COMM_STORE = 0.20;
const OPEN_ORDER_CAP = 10, STALE_MS = 24 * 3600e3;
const TYPES = { free: { bid: true }, errand: { bid: true }, food: { bid: false }, store: { bid: false } };
const floorOf = km => Math.round(10 + 4 * km);
const guideOf = km => Math.round(floorOf(km) * 1.4 / 5) * 5;
const fixedOf = km => Math.round(12 + 5 * km);
const creditLimit = env => Number(env.CREDIT_LIMIT) || 150;
const onlineOn = env => env.PAYMENTS_SIMULATED === '1' || env.PAYMENTS_ENABLED === '1';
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
async function deliverOtp(env, phone, code) {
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
    id: u.id, name: u.name, phone: u.phone, courier_status: u.courier_status, vehicle: u.vehicle,
    is_admin: isAdmin(env, u), owed: b.owed,
    config: { online_enabled: onlineOn(env), high_value: HIGH, credit_limit: creditLimit(env), bid_ms: BID_MS },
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

/* ------------------------------------------------------------------ orders */
const ORDER_SQL = `SELECT o.*,
 (SELECT 1 FROM photos p WHERE p.order_id=o.id AND p.kind='receipt') has_receipt,
 (SELECT 1 FROM photos p WHERE p.order_id=o.id AND p.kind='item') has_item,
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
    customer: { name: o.customer_name, phone: party && o.courier_id ? o.customer_phone : undefined },
    courier: o.courier_id ? { id: o.courier_id, name: o.courier_name, vehicle: o.courier_vehicle, phone: party ? o.courier_phone : undefined } : null,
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
    bids = await all(env, 'SELECT b.id,b.courier_id,b.price,b.eta,u.name courier_name,u.vehicle FROM bids b JOIN users u ON u.id=b.courier_id WHERE b.order_id=? ORDER BY b.price ASC', o.id);
    if (!isCust) bids = bids.filter(x => x.courier_id === user.id);
    bids = bids.map(x => ({ id: x.id, price: x.price, eta: x.eta, courier: x.courier_name, vehicle: x.vehicle, mine: x.courier_id === user.id }));
  }
  let messages = [];
  if (isCust || isCour) {
    messages = (await all(env, 'SELECT m.id,m.sender_id,m.kind,m.body,m.created_at FROM messages m WHERE m.order_id=? ORDER BY m.id DESC LIMIT 100', o.id)).reverse()
      .map(m => ({ id: m.id, from: m.kind === 'sys' ? 'sys' : m.sender_id === o.customer_id ? 'customer' : 'courier', text: m.body, ts: m.created_at }));
  }
  let courier_loc = null;
  if ((isCust || isCour) && ['assigned', 'buying', 'ontheway'].includes(o.status) && o.courier_id) courier_loc = await freshLoc(env, o.courier_id);
  return json({ order: view(o, user, { bids, messages, courier_loc, cancel_quote: isCust && !['delivered', 'cancelled'].includes(o.status) ? compOf(o) : null }, isAdmin(env, user)), server_now: now() });
}

// ---- transitions
async function assignOrder(env, o, courier, price, eta, whereExtra, extraParams = []) {
  const ch = await run(env, `UPDATE orders SET status='assigned',courier_id=?,price=?,eta=?,assigned_at=?,updated_at=?,paid=? WHERE id=? AND ${whereExtra}`,
    courier.id, price, eta, now(), now(), o.pay === 'online' ? 1 : 0, o.id, ...extraParams);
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
  if (await run(env, "UPDATE orders SET status='buying',updated_at=? WHERE id=? AND courier_id=? AND status='assigned'", now(), o.id, user.id) !== 1) throw new HttpError(409, 'حالة الطلب لا تسمح');
  await sysMsgRun(env, o.id, o.type === 'free' ? 'بدأ المندوب الشراء.' : 'بدأ المندوب التنفيذ.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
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
  return json({ ok: true });
}
async function hOnway({ env, user, params }) {
  const o = await courierOrder(env, user, params[0]);
  const ch = o.type === 'free'
    ? await run(env, "UPDATE orders SET status='ontheway',updated_at=? WHERE id=? AND courier_id=? AND status='buying' AND purchased=1", now(), o.id, user.id)
    : await run(env, "UPDATE orders SET status='ontheway',purchased=1,item_cost=est_value,updated_at=? WHERE id=? AND courier_id=? AND status='buying'", now(), o.id, user.id);
  if (ch !== 1) throw new HttpError(409, o.type === 'free' ? 'وثّق الفاتورة والغرض أولاً' : 'حالة الطلب لا تسمح');
  await sysMsgRun(env, o.id, 'المندوب في الطريق إليك.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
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
  } else if (onCourier && comm > 0) stmts.push(ledgerIfOrder(env, user.id, 'commission', 'dues', comm, ref, o.id, 'delivered', o.title));
  await env.DB.batch(stmts);
  await sysMsgRun(env, o.id, 'تم تسليم الطلب. شكراً لاستخدامك Hatly Now.');
  await pub(env, { to: [o.customer_id, user.id] }, { t: 'order', id: o.id });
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
  const stmts = [q(env, "UPDATE orders SET status='cancelled',cancelled_comp=?,updated_at=? WHERE id=? AND customer_id=? AND status=? AND purchased=?", comp, now(), o.id, user.id, o.status, o.purchased)];
  if (comp > 0 && o.courier_id) {
    stmts.push(ledgerIfOrder(env, o.courier_id, 'cancel_comp', 'withdrawable', comp, 'o' + o.id, o.id, 'cancelled', o.title));
    stmts.push(ledgerIfOrder(env, user.id, 'owed', 'owed', comp, 'o' + o.id, o.id, 'cancelled', o.title));
  }
  const r = await env.DB.batch(stmts);
  if (r[0].meta.changes !== 1) throw new HttpError(409, 'تغيّرت حالة الطلب. أعد المحاولة');
  await sysMsgRun(env, o.id, comp ? `أُلغي الطلب. تعويض المندوب: ${fmt(comp)}.` : 'أُلغي الطلب مجاناً.');
  await pub(env, { to: [user.id, o.courier_id], couriers: ['bidding', 'nooffers', 'matching'].includes(o.status) }, { t: 'order', id: o.id });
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
async function hCourierRegister({ req, env, user }) {
  const b = await body(req);
  const vehicle = ['موتوسيكل', 'دراجة', 'سيارة', 'مشياً'].includes(b.vehicle) ? b.vehicle : null;
  if (!vehicle) throw bad('اختر وسيلة التوصيل');
  if (await run(env, "UPDATE users SET courier_status='pending',vehicle=? WHERE id=? AND courier_status IN ('none','rejected')", vehicle, user.id) !== 1) throw new HttpError(409, 'طلبك قيد المراجعة أو معتمد بالفعل');
  await pub(env, { to: await adminIds(env) }, { t: 'admin' });
  return json({ ok: true });
}

/* -------------------------------------------------------------------- admin */
async function hAdminSummary({ env, user }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  return json({
    couriers: await all(env, "SELECT id,name,phone,vehicle,created_at FROM users WHERE courier_status='pending' ORDER BY id"),
    requests: await all(env, "SELECT r.id,r.kind,r.amount,r.created_at,u.name,u.phone FROM requests r JOIN users u ON u.id=r.user_id WHERE r.status='pending' ORDER BY r.id"),
  });
}
async function hAdminCourier({ req, env, user, params }) {
  need(isAdmin(env, user), 'غير مصرّح', 404);
  const b = await body(req);
  const st = b.action === 'approve' ? 'approved' : b.action === 'reject' ? 'rejected' : null;
  if (!st) throw bad('إجراء غير صحيح');
  if (await run(env, "UPDATE users SET courier_status=? WHERE id=? AND courier_status='pending'", st, +params[0]) !== 1) throw new HttpError(409, 'لا يوجد طلب معلّق');
  await pub(env, { to: [+params[0]] }, { t: 'me' });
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
  ['POST', /^\/api\/orders\/(\d+)\/messages$/, hMessage],
  ['GET', /^\/api\/admin\/summary$/, hAdminSummary],
  ['POST', /^\/api\/admin\/couriers\/(\d+)$/, hAdminCourier],
  ['POST', /^\/api\/admin\/requests\/(\d+)$/, hAdminRequest],
];

async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  if (m === 'GET' && (p === '/' || p === '/index.html')) return new Response(INDEX_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...SEC } });
  if (m === 'GET' && p === '/validation-key.txt') return new Response(KEY_TXT, { headers: { 'content-type': 'text/plain; charset=utf-8', ...SEC } });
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
  async fetch(req, env) {
    try { return await route(req, env); }
    catch (e) {
      if (e instanceof HttpError) return json({ error: e.msg, ...(e.extra || {}) }, e.status);
      console.error(e && e.stack || e);
      return json({ error: 'خطأ في الخادم' }, 500);
    }
  },
};
