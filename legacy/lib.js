// Generated from ../lib.js by scripts/build-legacy.mjs for safari12. Do not edit.
import { createClient } from "./vendor/supabase-js.js";
const CFG = window.APP_CONFIG || {};
const ADMIN_EMAIL = (CFG.ADMIN_EMAIL || "rabanoot98@gmail.com").toLowerCase();
const IS_CONFIGURED = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const sb = IS_CONFIGURED ? createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;
const WAREHOUSES = {
  main: { label: "מחסן דת", icon: "📦", sub: "הזמנת ציוד דת", noun: "מוצרים", sheet: "מלאי" },
  zuk: { label: 'ציוד זו"ק', icon: "🪖", sub: "מחסן זוק", noun: "ציוד", sheet: "מחסן זוק" },
  holidays: { label: "מחסן חגים", icon: "🕎", sub: "ציוד לחגים", noun: "ציוד", sheet: "מחסן חגים" }
};
const WH_KEYS = Object.keys(WAREHOUSES);
const WH_LABEL = Object.fromEntries(
  WH_KEYS.map((k) => [k, WAREHOUSES[k].label])
);
const emptyByWarehouse = () => Object.fromEntries(WH_KEYS.map((k) => [k, []]));
async function loadWarehouses(includeInactive = false) {
  if (!sb) return WAREHOUSES;
  let query = sb.from("warehouses").select("id, label, icon, sub, noun, active, sort_order, created_at");
  if (!includeInactive) query = query.eq("active", true);
  const { data, error } = await query.order("sort_order").order("created_at");
  if (error) {
    if (/does not exist|schema cache|could not find/i.test(String(error.message))) return WAREHOUSES;
    throw error;
  }
  if (!(data == null ? void 0 : data.length)) return WAREHOUSES;
  Object.keys(WAREHOUSES).forEach((k) => delete WAREHOUSES[k]);
  data.forEach((w) => {
    WAREHOUSES[w.id] = {
      label: w.label,
      icon: w.icon || "📦",
      sub: w.sub || "הזמנת ציוד",
      noun: w.noun || "מוצרים",
      active: w.active !== false
    };
  });
  WH_KEYS.splice(0, WH_KEYS.length, ...Object.keys(WAREHOUSES));
  Object.keys(WH_LABEL).forEach((k) => delete WH_LABEL[k]);
  WH_KEYS.forEach((k) => {
    WH_LABEL[k] = WAREHOUSES[k].label;
  });
  return WAREHOUSES;
}
const state = {
  user: null,
  profile: null,
  isAdmin: false,
  isGuest: false,
  warehouse: null,
  products: [],
  categories: [],
  activeCategory: "הכל",
  cart: {},
  // { name: {qty, max} }
  submitting: false
};
const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => {
  const e = $(id);
  if (e) e.addEventListener(ev, fn);
};
const quantityValue = (qty) => Number(qty) === 0 ? "" : String(qty != null ? qty : "");
function esc(s) {
  return String(s != null ? s : "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
const SCREENS = [
  "configScreen",
  "loginScreen",
  "onboardScreen",
  "homeScreen",
  "orderScreen",
  "successScreen",
  "myOrdersScreen",
  "adminScreen"
];
const VIEW_KEY = "orders-current-view-v1";
let activeScreen = null;
function readSavedView() {
  var _a;
  try {
    const view = JSON.parse(sessionStorage.getItem(VIEW_KEY));
    return (view == null ? void 0 : view.userId) === ((_a = state.user) == null ? void 0 : _a.id) && SCREENS.includes(view.screen) ? view : null;
  } catch {
    return null;
  }
}
function clearSavedView() {
  try {
    sessionStorage.removeItem(VIEW_KEY);
  } catch {
  }
}
function saveCurrentView() {
  var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
  if (!state.user || !activeScreen || activeScreen === "loginScreen" || activeScreen === "configScreen") return;
  const view = {
    userId: state.user.id,
    screen: activeScreen,
    warehouse: state.warehouse,
    scrollY: window.scrollY,
    adminPane: (_a = document.querySelector(".admin-tab.active")) == null ? void 0 : _a.dataset.pane,
    orderStage: (_b = document.querySelector("#orderStageTabs .active")) == null ? void 0 : _b.dataset.status,
    inventoryWarehouse: ((_c = $("invDetail")) == null ? void 0 : _c.style.display) !== "none" ? (_d = $("invDetail")) == null ? void 0 : _d.dataset.warehouse : null,
    openOrders: [...document.querySelectorAll("#ordersList .order-card.open")].map((card) => card.dataset.order),
    productSearch: ((_e = $("prodSearch")) == null ? void 0 : _e.value) || "",
    category: state.activeCategory,
    inventorySearch: ((_f = $("invSearch")) == null ? void 0 : _f.value) || "",
    inventoryCategory: ((_g = $("invCategoryFilter")) == null ? void 0 : _g.value) || "",
    cart: activeScreen === "orderScreen" ? state.cart : {},
    initials: ((_h = $("ordInitials")) == null ? void 0 : _h.value) || "",
    phone: ((_i = $("ordPhone")) == null ? void 0 : _i.value) || "",
    successText: ((_j = $("successText")) == null ? void 0 : _j.textContent) || ""
  };
  try {
    sessionStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
  }
}
["click", "input", "change"].forEach((type) => document.addEventListener(type, () => setTimeout(saveCurrentView, 0)));
let viewScrollTimer;
window.addEventListener("scroll", () => {
  clearTimeout(viewScrollTimer);
  viewScrollTimer = setTimeout(saveCurrentView, 120);
}, { passive: true });
window.addEventListener("pagehide", saveCurrentView);
function showScreen(id, opts = {}) {
  activeScreen = id;
  SCREENS.forEach((s) => {
    var _a;
    return (_a = $(s)) == null ? void 0 : _a.classList.toggle("active", s === id);
  });
  $("headerTitle").textContent = opts.title || "מערכת הזמנות";
  $("headerSub").textContent = opts.sub || "רבנות אוגדה 98";
  $("backBtn").classList.toggle("visible", !!opts.back);
  if (opts.wh) document.body.dataset.wh = opts.wh;
  else delete document.body.dataset.wh;
  if (!opts.keepCart) $("cartBadge").style.display = "none";
  closeAccountMenu();
  window.scrollTo(0, 0);
  saveCurrentView();
}
function closeAccountMenu() {
  var _a;
  (_a = $("accountMenu")) == null ? void 0 : _a.classList.remove("open");
}
let toastTimer = null;
function toast(msg, isErr = false) {
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast show" + (isErr ? " err" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.className = "toast";
  }, 3200);
}
function showError(id, msg) {
  const e = $(id);
  if (!e) return;
  if (msg) {
    e.textContent = msg;
    e.classList.add("show");
  } else {
    e.textContent = "";
    e.classList.remove("show");
  }
}
const caps = { sortOrder: true };
function isMissingColumn(err, col) {
  const m = String((err == null ? void 0 : err.message) || err || "");
  return m.includes(col) && /does not exist|could not find|schema cache/i.test(m);
}
async function fetchInventory(buildQuery) {
  if (caps.sortOrder) {
    const r = await buildQuery().order("sort_order").order("name");
    if (!r.error) return r.data || [];
    if (!isMissingColumn(r.error, "sort_order")) throw r.error;
    caps.sortOrder = false;
    console.warn("sort_order חסר — הרץ את migration_03_sort.sql. ממיין לפי שם בינתיים.");
  }
  const r2 = await buildQuery().order("name");
  if (r2.error) throw r2.error;
  return r2.data || [];
}
function fmtDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("he-IL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return String(iso);
  }
}
function friendlyError(err) {
  const m = String((err == null ? void 0 : err.message) || err || "");
  if (/Invalid login credentials/i.test(m)) return "אימייל או סיסמה שגויים";
  if (/User already registered/i.test(m)) return "המשתמש כבר קיים — נסה להתחבר";
  if (/Password should be at least/i.test(m)) return "הסיסמה חייבת להכיל לפחות 6 תווים";
  if (/Unable to validate email/i.test(m) || /invalid.*email/i.test(m)) return "כתובת אימייל לא תקינה";
  if (/Anonymous sign-ins are disabled/i.test(m)) return "כניסת אורח מושבתת — יש להפעיל Anonymous sign-ins ב-Supabase";
  if (/rate limit/i.test(m)) return "יותר מדי ניסיונות — נסה שוב בעוד רגע";
  if (/Failed to fetch/i.test(m)) return "אין חיבור לשרת — בדוק את החיבור לרשת";
  return m || "אירעה שגיאה";
}
export {
  $,
  ADMIN_EMAIL,
  IS_CONFIGURED,
  WAREHOUSES,
  WH_KEYS,
  WH_LABEL,
  caps,
  clearSavedView,
  closeAccountMenu,
  emptyByWarehouse,
  esc,
  fetchInventory,
  fmtDate,
  friendlyError,
  isMissingColumn,
  loadWarehouses,
  on,
  quantityValue,
  readSavedView,
  saveCurrentView,
  sb,
  showError,
  showScreen,
  state,
  toast
};
