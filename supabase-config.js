// ضع بيانات مشروعك من Supabase هنا (Settings -> API)
// إذا تركتها كما هي، سيعمل التطبيق في وضع التجربة المحلية تلقائياً
window.HATLY_CONFIG = {
  SUPABASE_URL: "YOUR_SUPABASE_URL",
  SUPABASE_ANON_KEY: "YOUR_SUPABASE_ANON_KEY"
};

window.getSupabaseClient = function () {
  const cfg = window.HATLY_CONFIG || {};
  const isConfigured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR_SUPABASE") &&
    window.supabase &&
    typeof window.supabase.createClient === "function";

  if (!isConfigured) return null;
  if (!window._hatlySupabase) {
    window._hatlySupabase = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  }
  return window._hatlySupabase;
};
