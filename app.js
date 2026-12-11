// منطق التطبيق الأساسي: الطلبات، التسعير الهجين، التتبع، المحادثة، والمحفظة
const ORDER_TYPES = [
  { id: "free", name: "طلب حر", desc: "شراء من أي متجر", mode: "bidding", icon: "🛍️", commissionRate: 0.18, commissionTarget: "delivery" },
  { id: "errand", name: "مشوار متنوع", desc: "توصيل أو إنجاز غرض", mode: "bidding", icon: "🛵", commissionRate: 0.18, commissionTarget: "delivery" },
  { id: "food", name: "طلب طعام", desc: "تسعير فوري ثابت", mode: "fixed", icon: "🍔", commissionRate: 0.20, commissionTarget: "order" },
  { id: "partner", name: "متجر متعاقد", desc: "تسعير فوري ثابت", mode: "fixed", icon: "🏪", commissionRate: 0.20, commissionTarget: "order" }
];

const STAGES = ["تم تأكيد الطلب", "في المتجر / الاستلام", "في الطريق إليك", "تم التسليم"];

const COURIER_PROFILES = [
  { name: "أحمد محمد", rating: "4.9", vehicle: "دراجة نارية" },
  { name: "خالد عبد الله", rating: "4.8", vehicle: "دراجة نارية" },
  { name: "سلطان العتيبي", rating: "4.9", vehicle: "سيارة" }
];

const DEBT_LIMIT = 500;

let state = {
  role: "customer",
  customerTab: "create",
  selectedType: "free",
  paymentMethod: "cash",
  activeOrder: null,
  history: [],
  bids: [],
  bidTimerSec: 90,
  bidInterval: null,
  chat: [],
  wallet: {
    withdrawable: 480,
    dues: 120,
    ledger: [
      { id: "#HT-994", label: "طلب طعام (دفع إلكتروني)", gross: 140, commission: 28, net: 112, type: "online" },
      { id: "#HT-991", label: "طلب حر (دفع نقدي)", gross: 25, commission: 4.5, net: 20.5, type: "cash" }
    ]
  }
};

window.showToast = function (msg, tone = "teal") {
  const box = document.getElementById("toastContainer");
  const el = document.createElement("div");
  const colors = tone === "rose" ? "bg-rose-700 text-white" : tone === "amber" ? "bg-amber-600 text-white" : "bg-teal-700 text-white";
  el.className = `${colors} px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold transition-opacity duration-300`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, 3000);
};

window.switchRole = function (role) {
  state.role = role;
  document.getElementById("customerView").classList.toggle("hidden", role !== "customer");
  document.getElementById("courierView").classList.toggle("hidden", role !== "courier");
  const custBtn = document.getElementById("roleCustomerBtn");
  const courBtn = document.getElementById("roleCourierBtn");
  custBtn.className = role === "customer"
    ? "px-3 py-1.5 rounded-lg text-xs font-semibold transition tab-active"
    : "px-3 py-1.5 rounded-lg text-xs font-semibold transition text-slate-600 hover:text-slate-900";
  courBtn.className = role === "courier"
    ? "px-3 py-1.5 rounded-lg text-xs font-semibold transition tab-active"
    : "px-3 py-1.5 rounded-lg text-xs font-semibold transition text-slate-600 hover:text-slate-900";
  renderCourierView();
};

function switchCustomerTab(tab) {
  state.customerTab = tab;
  document.getElementById("custCreatePanel").classList.toggle("hidden", tab !== "create");
  document.getElementById("custActivePanel").classList.toggle("hidden", tab !== "active");
  document.getElementById("custHistoryPanel").classList.toggle("hidden", tab !== "history");
  const map = { create: "custTabCreate", active: "custTabActive", history: "custTabHistory" };
  Object.keys(map).forEach((k) => {
    const btn = document.getElementById(map[k]);
    btn.className = k === tab
      ? "px-4 py-2 rounded-xl text-sm font-semibold border border-teal-700 bg-teal-700 text-white flex items-center gap-2"
      : "px-4 py-2 rounded-xl text-sm font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center gap-2";
  });
}

function renderOrderTypes() {
  const grid = document.getElementById("orderTypeGrid");
  grid.innerHTML = ORDER_TYPES.map((t) => {
    const active = state.selectedType === t.id;
    return `
      <button type="button" onclick="selectOrderType('${t.id}')" class="p-3 rounded-xl border text-right transition ${active ? "border-teal-600 bg-teal-50 ring-2 ring-teal-600/20" : "border-slate-200 bg-white hover:bg-slate-50"}">
        <div class="text-xl mb-1">${t.icon}</div>
        <div class="font-bold text-xs text-slate-900">${t.name}</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${t.desc}</div>
      </button>
    `;
  }).join("");
}

function selectOrderType(id) {
  state.selectedType = id;
  renderOrderTypes();
  updatePricePreview();
}

function selectPayment(method) {
  state.paymentMethod = method;
  const cashBtn = document.getElementById("payCashBtn");
  const onlineBtn = document.getElementById("payOnlineBtn");
  cashBtn.className = method === "cash"
    ? "py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition border-teal-600 bg-teal-50 text-teal-800"
    : "py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
  onlineBtn.className = method === "online"
    ? "py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition border-teal-600 bg-teal-50 text-teal-800"
    : "py-2.5 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition border-slate-200 bg-white text-slate-700 hover:bg-slate-50";
  updatePricePreview();
}

function updatePricePreview() {
  const typeObj = ORDER_TYPES.find((t) => t.id === state.selectedType);
  const goods = Math.max(0, Number(document.getElementById("goodsValueInput").value) || 0);
  const dist = Math.max(1, Number(document.getElementById("distanceInput").value) || 1);
  const deliveryFee = Math.round(12 + dist * 2);
  document.getElementById("previewGoods").textContent = `${goods} ر.س`;
  document.getElementById("previewDelivery").textContent = `${deliveryFee} ر.س`;
  document.getElementById("previewTotal").textContent = `${goods + deliveryFee} ر.س`;
  document.getElementById("highValueWarning").classList.toggle("hidden", !(goods >= 500 && state.paymentMethod === "cash"));
  if (typeObj.mode === "bidding") {
    document.getElementById("pricingModeBadge").textContent = "مزايدة سريعة (60–90 ث)";
    document.getElementById("publishBtnText").textContent = "نشر الطلب وبدء استقبال العروض";
  } else {
    document.getElementById("pricingModeBadge").textContent = "تسعير فوري ثابت";
    document.getElementById("publishBtnText").textContent = "تأكيد الطلب وإسناده فوراً";
  }
}

function publishOrder() {
  const details = document.getElementById("orderDetailsInput").value.trim() || "شراء مستلزمات وتوصيل سريع";
  const pickup = document.getElementById("pickupInput").value.trim() || "موقع الاستلام";
  const dropoff = document.getElementById("dropoffInput").value.trim() || "موقع التسليم";
  const goods = Math.max(0, Number(document.getElementById("goodsValueInput").value) || 0);
  const dist = Math.max(1, Number(document.getElementById("distanceInput").value) || 1);
  const typeObj = ORDER_TYPES.find((t) => t.id === state.selectedType);
  const deliveryFee = Math.round(12 + dist * 2);
  if (state.bidInterval) clearInterval(state.bidInterval);

  const orderId = `#HT-${Math.floor(1000 + Math.random() * 9000)}`;
  state.activeOrder = {
    id: orderId,
    type: typeObj,
    details,
    pickup,
    dropoff,
    goods,
    deliveryFee,
    paymentMethod: state.paymentMethod,
    status: typeObj.mode === "bidding" ? "bidding" : "assigned",
    stageIndex: 0,
    courier: null
  };
  state.chat = [{ sender: "system", text: `تم إنشاء الطلب ${orderId} بنجاح.` }];

  if (typeObj.mode === "bidding") {
    state.bids = [
      { id: "b1", courier: COURIER_PROFILES[0], price: deliveryFee, eta: "12 دقيقة" },
      { id: "b2", courier: COURIER_PROFILES[1], price: Math.max(10, deliveryFee - 3), eta: "16 دقيقة" }
    ];
    startBidTimer();
    window.showToast("تم نشر الطلب! جاري استقبال عروض المندوبين.");
  } else {
    state.activeOrder.courier = COURIER_PROFILES[0];
    state.chat.push({ sender: "courier", text: `تم إسناد طلبك لي تلقائياً (${COURIER_PROFILES[0].name}) وأنا متجه للاستلام.` });
    window.showToast("تم إسناد الطلب لأقرب مندوب فوراً!");
  }
  document.getElementById("activeOrderBadge").classList.remove("hidden");
  switchCustomerTab("active");
  renderActiveOrder();
  renderCourierView();
}

function startBidTimer() {
  state.bidTimerSec = 90;
  updateBidTimerUI();
  state.bidInterval = setInterval(() => {
    if (!state.activeOrder || state.activeOrder.status !== "bidding") {
      clearInterval(state.bidInterval);
      return;
    }
    state.bidTimerSec--;
    if (state.bidTimerSec <= 0) {
      clearInterval(state.bidInterval);
      if (state.bids.length > 0) acceptBid(state.bids[0].id);
      return;
    }
    updateBidTimerUI();
  }, 1000);
}

function updateBidTimerUI() {
  const pill = document.getElementById("bidTimerPill");
  if (!pill) return;
  const m = String(Math.floor(state.bidTimerSec / 60)).padStart(2, "0");
  const s = String(state.bidTimerSec % 60).padStart(2, "0");
  pill.textContent = `${m}:${s}`;
}

function simulateIncomingBid() {
  if (!state.activeOrder || state.activeOrder.status !== "bidding") return;
  const profile = COURIER_PROFILES[Math.floor(Math.random() * COURIER_PROFILES.length)];
  const price = Math.max(10, state.activeOrder.deliveryFee + Math.floor(Math.random() * 7) - 3);
  state.bids.unshift({ id: "b" + Date.now(), courier: profile, price, eta: `${8 + Math.floor(Math.random() * 10)} دقيقة` });
  renderActiveOrder();
}

function acceptBid(bidId) {
  const bid = state.bids.find((b) => b.id === bidId);
  if (!bid || !state.activeOrder) return;
  if (state.bidInterval) clearInterval(state.bidInterval);
  state.activeOrder.status = "assigned";
  state.activeOrder.courier = bid.courier;
  state.activeOrder.deliveryFee = bid.price;
  state.activeOrder.stageIndex = 0;
  state.chat.push({ sender: "courier", text: `تم قبول عرضي (${bid.price} ر.س). أنا في طريقي إليك!` });
  window.showToast(`تم اختيار ${bid.courier.name}`);
  renderActiveOrder();
  renderCourierView();
}

function advanceOrderStage() {
  const order = state.activeOrder;
  if (!order || order.status !== "assigned") return;
  if (order.stageIndex < STAGES.length - 1) {
    order.stageIndex++;
    state.chat.push({ sender: "system", text: `تحديث المرحلة: ${STAGES[order.stageIndex]}` });
    if (order.stageIndex === STAGES.length - 1) completeOrder(order);
    renderActiveOrder();
    renderCourierView();
  }
}

function completeOrder(order) {
  order.status = "completed";
  const base = order.type.commissionTarget === "delivery" ? order.deliveryFee : (order.goods + order.deliveryFee);
  const commission = Number((base * order.type.commissionRate).toFixed(2));
  if (order.paymentMethod === "online") {
    const net = Number((order.deliveryFee - Math.min(order.deliveryFee, commission)).toFixed(2));
    state.wallet.withdrawable = Number((state.wallet.withdrawable + net).toFixed(2));
    state.wallet.ledger.unshift({ id: order.id, label: `${order.type.name} (إلكتروني)`, gross: order.deliveryFee, commission, net, type: "online" });
  } else {
    state.wallet.dues = Number((state.wallet.dues + commission).toFixed(2));
    state.wallet.ledger.unshift({ id: order.id, label: `${order.type.name} (نقدي)`, gross: base, commission, net: Number((order.deliveryFee - commission).toFixed(2)), type: "cash" });
  }
  state.history.unshift({ ...order });
  document.getElementById("custHistoryCount").textContent = state.history.length;
  renderHistory();
  window.showToast("تم التسليم وتسوية المحفظة آلياً!");
}

function renderActiveOrder() {
  const order = state.activeOrder;
  document.getElementById("noActiveOrderBox").classList.toggle("hidden", !!order);
  document.getElementById("activeOrderContent").classList.toggle("hidden", !order);
  if (!order) return;

  document.getElementById("activeOrderIdLabel").textContent = order.id;
  document.getElementById("activeOrderTypeBadge").textContent = order.type.name;
  document.getElementById("activeOrderPayBadge").textContent = order.paymentMethod === "cash" ? "نقداً" : "إلكتروني";
  document.getElementById("activeOrderTitle").textContent = order.details;
  document.getElementById("activeOrderRoute").textContent = `من: ${order.pickup} ← إلى: ${order.dropoff}`;

  const isBidding = order.status === "bidding";
  document.getElementById("biddingSection").classList.toggle("hidden", !isBidding);
  document.getElementById("trackingSection").classList.toggle("hidden", isBidding);

  if (isBidding) {
    document.getElementById("activeOrderStatusText").textContent = "جاري استقبال العروض";
    document.getElementById("bidsList").innerHTML = state.bids.map((b) => `
      <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
        <div>
          <div class="font-bold text-sm">${b.courier.name}</div>
          <div class="text-xs text-slate-500">★ ${b.courier.rating} • ${b.eta}</div>
        </div>
        <div class="flex items-center gap-2">
          <span class="font-bold text-teal-800">${b.price} ر.س</span>
          <button type="button" onclick="acceptBid('${b.id}')" class="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold">قبول</button>
        </div>
      </div>
    `).join("");
  } else {
    document.getElementById("activeOrderStatusText").textContent = STAGES[order.stageIndex];
    document.getElementById("assignedCourierName").textContent = order.courier.name;
    document.getElementById("assignedCourierMeta").textContent = `★ ${order.courier.rating} • ${order.courier.vehicle}`;
    document.getElementById("agreedDeliveryFee").textContent = `${order.deliveryFee} ر.س`;
    document.getElementById("trackingProgressBar").style.width = `${((order.stageIndex + 1) / STAGES.length) * 100}%`;
    document.getElementById("trackingStepsRow").innerHTML = STAGES.map((st, idx) =>
      `<div class="${idx <= order.stageIndex ? "text-teal-800 font-bold" : "text-slate-400"}">${idx <= order.stageIndex ? "✓ " : ""}${st}</div>`
    ).join("");
    document.getElementById("simNextStageBtn").classList.toggle("hidden", order.status === "completed");
  }
  renderChat();
}

function renderChat() {
  const box = document.getElementById("chatMessagesBox");
  box.innerHTML = state.chat.map((m) => {
    if (m.sender === "system") return `<div class="text-center text-[11px] text-slate-500 bg-slate-200/60 rounded-full py-1 px-3 mx-auto w-fit">${m.text}</div>`;
    const isCust = m.sender === "customer";
    return `<div class="flex ${isCust ? "justify-start" : "justify-end"}"><div class="max-w-[82%] rounded-2xl px-3 py-2 text-xs ${isCust ? "bg-teal-700 text-white" : "bg-white border border-slate-200 text-slate-800"}">${m.text}</div></div>`;
  }).join("");
  box.scrollTop = box.scrollHeight;
}

function sendQuickChat(text, sender) {
  if (!state.activeOrder) return;
  state.chat.push({ sender, text });
  renderChat();
  if (sender === "customer" && state.activeOrder.courier) {
    setTimeout(() => { state.chat.push({ sender: "courier", text: "تم الاستلام، أبشر!" }); renderChat(); }, 600);
  }
}

function sendChatFromInput(sender) {
  const input = document.getElementById("custChatInput");
  const val = input.value.trim();
  if (!val || !state.activeOrder) return;
  input.value = "";
  sendQuickChat(val, sender);
}

function renderHistory() {
  const list = document.getElementById("custHistoryList");
  list.innerHTML = state.history.length === 0
    ? "لا توجد طلبات مكتملة بعد."
    : state.history.map((h) => `<div class="p-3 rounded-xl border border-slate-200 flex justify-between"><span>${h.id} — ${h.details}</span><span class="font-bold text-emerald-700">${h.deliveryFee} ر.س</span></div>`).join("");
}

function renderCourierView() {
  document.getElementById("walletWithdrawable").textContent = `${state.wallet.withdrawable.toFixed(2)} ر.س`;
  document.getElementById("walletPlatformDues").textContent = `${state.wallet.dues.toFixed(2)} ر.س`;
  document.getElementById("debtLimitRatio").textContent = `${state.wallet.dues.toFixed(0)} / ${DEBT_LIMIT} ر.س`;
  document.getElementById("debtProgressBar").style.width = `${Math.min(100, (state.wallet.dues / DEBT_LIMIT) * 100)}%`;
  const blocked = state.wallet.dues >= DEBT_LIMIT;
  document.getElementById("debtBlockedBanner").classList.toggle("hidden", !blocked);

  const ordersBox = document.getElementById("courierOrdersBox");
  const order = state.activeOrder;
  if (!order) {
    ordersBox.innerHTML = `<div class="p-6 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">لا توجد طلبات متاحة حالياً.</div>`;
  } else if (order.status === "bidding") {
    ordersBox.innerHTML = `
      <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
        <div class="font-bold text-sm">${order.id} • ${order.type.name}</div>
        <p class="text-xs text-slate-600">${order.details}</p>
        <div class="flex gap-2 items-center">
          <input id="courierBidPrice" type="number" value="${order.deliveryFee}" class="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
          <button type="button" onclick="submitCourierBid()" class="flex-1 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold">تقديم عرض</button>
        </div>
      </div>`;
  } else if (order.status === "assigned") {
    ordersBox.innerHTML = `
      <div class="p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-3">
        <div class="font-bold text-sm">${order.id} • ${STAGES[order.stageIndex]}</div>
        <button type="button" onclick="advanceOrderStage()" class="w-full py-2 rounded-xl bg-teal-700 text-white text-xs font-bold">تحديث للمرحلة التالية</button>
      </div>`;
  } else {
    ordersBox.innerHTML = `<div class="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 font-semibold">تم تسليم الطلب ${order.id}.</div>`;
  }

  document.getElementById("walletLedgerList").innerHTML = state.wallet.ledger.map((item) => `
    <div class="p-3 rounded-xl border border-slate-200 flex justify-between text-xs">
      <span>${item.id} — ${item.label} (عمولة: ${item.commission} ر.س)</span>
      <span class="font-bold ${item.type === "online" ? "text-emerald-700" : "text-amber-700"}">${item.type === "online" ? `+${item.net}` : `-${item.commission}`} ر.س</span>
    </div>
  `).join("");
}

function submitCourierBid() {
  const price = Math.max(10, Number(document.getElementById("courierBidPrice").value) || 20);
  state.bids.unshift({ id: "b" + Date.now(), courier: { name: "أنت (المندوب)", rating: "5.0", vehicle: "دراجة نارية" }, price, eta: "10 دقائق" });
  window.showToast(`تم إرسال عرضك (${price} ر.س)`);
  renderActiveOrder();
}

function withdrawBalance() {
  if (state.wallet.withdrawable <= 0) return;
  const amt = state.wallet.withdrawable.toFixed(2);
  state.wallet.withdrawable = 0;
  renderCourierView();
  window.showToast(`تمت محاكاة سحب ${amt} ر.س!`);
}

function settleDues() {
  if (state.wallet.dues <= 0) return;
  const amt = state.wallet.dues.toFixed(2);
  state.wallet.dues = 0;
  renderCourierView();
  window.showToast(`تم سداد ${amt} ر.س!`);
}

// تهيئة التطبيق عند التحميل
window.addEventListener("DOMContentLoaded", () => {
  renderOrderTypes();
  updatePricePreview();
  renderCourierView();
  window.HatlyAuth.restoreSession();
});
