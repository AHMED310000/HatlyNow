// وحدة المصادقة والحسابات (تسجيل الدخول، إنشاء حساب، اختيار الدور، الخروج)
window.HatlyAuth = {
  mode: "login", // "login" | "signup"
  selectedRole: "customer", // "customer" | "courier"
  currentUser: null,

  setMode(mode) {
    this.mode = mode;
    const isSignup = mode === "signup";
    document.getElementById("signupFields").classList.toggle("hidden", !isSignup);
    document.getElementById("authSubmitBtn").textContent = isSignup ? "إنشاء حساب جديد" : "تسجيل الدخول";

    const loginTab = document.getElementById("authTabLogin");
    const signupTab = document.getElementById("authTabSignup");
    loginTab.className = !isSignup
      ? "flex-1 py-2 rounded-lg text-sm font-bold bg-teal-700 text-white"
      : "flex-1 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-slate-900";
    signupTab.className = isSignup
      ? "flex-1 py-2 rounded-lg text-sm font-bold bg-teal-700 text-white"
      : "flex-1 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:text-slate-900";
  },

  selectRole(role) {
    this.selectedRole = role;
    const custBtn = document.getElementById("signupRoleCustomer");
    const courBtn = document.getElementById("signupRoleCourier");
    custBtn.className = role === "customer"
      ? "py-2 px-3 rounded-xl border border-teal-600 bg-teal-50 text-teal-800 text-xs font-bold"
      : "py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold";
    courBtn.className = role === "courier"
      ? "py-2 px-3 rounded-xl border border-teal-600 bg-teal-50 text-teal-800 text-xs font-bold"
      : "py-2 px-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold";
  },

  async submit(event) {
    if (event) event.preventDefault();
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;
    const fullName = document.getElementById("authName").value.trim() || "مستخدم هاتلي ناو";
    const phone = document.getElementById("authPhone").value.trim();

    if (!email || password.length < 6) {
      window.showToast("أدخل بريداً صحيحاً وكلمة مرور من 6 أحرف على الأقل.", "rose");
      return;
    }

    const sb = window.getSupabaseClient();
    if (sb) {
      try {
        if (this.mode === "signup") {
          const { data, error } = await sb.auth.signUp({
            email,
            password,
            options: { data: { full_name: fullName, phone, role: this.selectedRole } }
          });
          if (error) throw error;
          const user = data.user;
          this.onAuthenticated({
            id: user ? user.id : "sb-new",
            email,
            name: fullName,
            role: this.selectedRole,
            provider: "Supabase"
          });
          window.showToast("تم إنشاء الحساب بنجاح!");
        } else {
          const { data, error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
          const meta = data.user.user_metadata || {};
          this.onAuthenticated({
            id: data.user.id,
            email: data.user.email,
            name: meta.full_name || email.split("@")[0],
            role: meta.role || "customer",
            provider: "Supabase"
          });
          window.showToast("تم تسجيل الدخول بنجاح!");
        }
      } catch (err) {
        window.showToast(err.message || "تعذر إتمام العملية", "rose");
      }
      return;
    }

    // وضع التجربة المحلية (يعمل تلقائياً قبل إضافة مفاتيح Supabase)
    try {
      const users = JSON.parse(localStorage.getItem("hatly_demo_users") || "{}");
      if (this.mode === "signup") {
        users[email] = { email, password, name: fullName, phone, role: this.selectedRole };
        localStorage.setItem("hatly_demo_users", JSON.stringify(users));
        this.onAuthenticated({ id: "demo-" + Date.now(), email, name: fullName, role: this.selectedRole, provider: "محاكاة محلية" });
        window.showToast("تم إنشاء الحساب في وضع التجربة المحلية!");
      } else {
        const saved = users[email] || { email, name: email.split("@")[0], role: "customer" };
        if (users[email] && users[email].password !== password) {
          window.showToast("كلمة المرور غير صحيحة.", "rose");
          return;
        }
        this.onAuthenticated({ id: "demo-user", email, name: saved.name, role: saved.role, provider: "محاكاة محلية" });
        window.showToast("أهلاً بك في هاتلي ناو!");
      }
    } catch (e) {
      this.onAuthenticated({ id: "demo-mem", email, name: fullName, role: this.selectedRole, provider: "محاكاة" });
    }
  },

  async signInWithGoogle() {
    const sb = window.getSupabaseClient();
    if (!sb) {
      window.showToast("لتفعيل دخول Google الحقيقي، أضف مفاتيح Supabase في supabase-config.js", "amber");
      return;
    }
    const { error } = await sb.auth.signInWithOAuth({ provider: "google" });
    if (error) window.showToast(error.message, "rose");
  },

  quickDemoLogin(role) {
    this.onAuthenticated({
      id: "quick-" + role,
      email: role === "courier" ? "courier@hatlynow.app" : "user@hatlynow.app",
      name: role === "courier" ? "أحمد (مندوب)" : "سالم (عميل)",
      role,
      provider: "دخول سريع"
    });
    window.showToast(role === "courier" ? "دخلت بحساب مندوب للتجربة" : "دخلت بحساب عميل للتجربة");
  },

  onAuthenticated(user) {
    this.currentUser = user;
    try { localStorage.setItem("hatly_session", JSON.stringify(user)); } catch (e) {}
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appShell").classList.remove("hidden");
    document.getElementById("headerUserName").textContent = user.name;
    document.getElementById("headerAuthProvider").textContent = user.provider;
    window.switchRole(user.role);
  },

  async logout() {
    const sb = window.getSupabaseClient();
    if (sb) { try { await sb.auth.signOut(); } catch (e) {} }
    this.currentUser = null;
    try { localStorage.removeItem("hatly_session"); } catch (e) {}
    document.getElementById("appShell").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
    window.showToast("تم تسجيل الخروج.");
  },

  async restoreSession() {
    const sb = window.getSupabaseClient();
    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data && data.session && data.session.user) {
          const u = data.session.user;
          const meta = u.user_metadata || {};
          this.onAuthenticated({
            id: u.id,
            email: u.email,
            name: meta.full_name || u.email.split("@")[0],
            role: meta.role || "customer",
            provider: "Supabase"
          });
          return;
        }
      } catch (e) {}
    }
    try {
      const saved = JSON.parse(localStorage.getItem("hatly_session") || "null");
      if (saved && saved.email) this.onAuthenticated(saved);
    } catch (e) {}
  }
};
