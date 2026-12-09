// Generated from ../app.js by scripts/build-legacy.mjs for safari12. Do not edit.
import {
  sb,
  IS_CONFIGURED,
  ADMIN_EMAIL,
  WH_LABEL,
  WAREHOUSES,
  WH_KEYS,
  state,
  loadWarehouses,
  $,
  on,
  esc,
  showScreen,
  closeAccountMenu,
  toast,
  showError,
  fmtDate,
  friendlyError,
  quantityValue,
  readSavedView,
  clearSavedView,
  saveCurrentView
} from "./lib.js?v=20261115-reservations-view";
import { openAdmin, initAdmin, invokeFn } from "./admin.js?v=20261123-dashboard";
function goHome() {
  state.warehouse = null;
  showScreen("homeScreen");
}
function renderWarehouseCards() {
  $("warehouseGrid").innerHTML = WH_KEYS.filter((wh) => WAREHOUSES[wh].active !== false).map((wh) => {
    const c = WAREHOUSES[wh];
    return '<div class="warehouse-card '.concat(wh, '" data-wh="').concat(wh, '">\n      <div class="wh-icon">').concat(c.icon, '</div>\n      <div class="wh-title">').concat(esc(c.label), '</div>\n      <div class="wh-sub">').concat(esc(c.sub), "</div>\n    </div>");
  }).join("");
}
async function afterAuthScreen() {
  var _a, _b, _c, _d, _e;
  if (!state.isGuest && (!((_a = state.profile) == null ? void 0 : _a.initials) || !((_b = state.profile) == null ? void 0 : _b.phone))) {
    $("obInitials").value = ((_c = state.profile) == null ? void 0 : _c.initials) || "";
    $("obPhone").value = ((_d = state.profile) == null ? void 0 : _d.phone) || "";
    $("onboardTitle").textContent = "כמה פרטים אחרונים";
    $("onboardSub").textContent = "נשמור אותם כדי שלא תצטרך למלא בכל הזמנה";
    showScreen("onboardScreen");
    return;
  }
  const view = readSavedView();
  if (view) {
    if (view.screen === "adminScreen" && state.isAdmin) await openAdmin(view);
    else if (view.screen === "orderScreen" && ((_e = WAREHOUSES[view.warehouse]) == null ? void 0 : _e.active) !== false && WAREHOUSES[view.warehouse]) {
      await openWarehouse(view.warehouse);
      for (const [name, item] of Object.entries(view.cart || {})) setQty(name, item.qty);
      if (Object.entries(view.cart || {}).some(([name, item]) => {
        var _a2;
        return (((_a2 = state.cart[name]) == null ? void 0 : _a2.qty) || 0) !== Number(item.qty);
      })) {
        toast("כמויות הסל עודכנו לפי המלאי הפנוי כעת");
      }
      $("prodSearch").value = view.productSearch || "";
      if (state.categories.includes(view.category)) state.activeCategory = view.category;
      $("ordInitials").value = view.initials || "";
      $("ordPhone").value = view.phone || "";
      renderCategories();
      renderProducts();
    } else if (view.screen === "myOrdersScreen" && !state.isGuest) await openMyOrders();
    else if (view.screen === "onboardScreen" && !state.isGuest) openProfileEdit();
    else if (view.screen === "successScreen") {
      $("successText").textContent = view.successText || "ההזמנה נשלחה בהצלחה";
      showScreen("successScreen");
    } else goHome();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.scrollTo(0, Math.max(0, Number(view.scrollY) || 0));
    saveCurrentView();
  } else goHome();
}
async function loadProfile() {
  var _a;
  const { data, error } = await sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle();
  if (error) console.warn("profile load", error);
  state.profile = data || null;
  state.isGuest = !!((_a = data == null ? void 0 : data.is_guest) != null ? _a : state.user.is_anonymous);
  state.isAdmin = (data == null ? void 0 : data.role) === "admin";
  return data;
}
function paintAccountUI() {
  var _a, _b;
  const signedIn = !!state.user;
  $("accountWrap").style.display = signedIn ? "block" : "none";
  if (!signedIn) return;
  const label = state.isGuest ? "אורח" : ((_a = state.profile) == null ? void 0 : _a.initials) || ((_b = state.profile) == null ? void 0 : _b.full_name) || state.user.email || "";
  $("accountName").textContent = label;
  $("adminBtn").style.display = state.isAdmin ? "block" : "none";
  $("myOrdersBtn").style.display = state.isGuest ? "none" : "block";
  $("profileBtn").style.display = state.isGuest ? "none" : "block";
}
let signedInUserId = null;
let signInTask = null;
function onSignedIn() {
  var _a, _b;
  if (signedInUserId === ((_a = state.user) == null ? void 0 : _a.id) && signInTask) return signInTask;
  signedInUserId = (_b = state.user) == null ? void 0 : _b.id;
  signInTask = (async () => {
    await loadProfile();
    await loadWarehouses();
    renderWarehouseCards();
    paintAccountUI();
    await afterAuthScreen();
  })();
  return signInTask;
}
function toLogin() {
  signedInUserId = null;
  signInTask = null;
  state.user = null;
  state.profile = null;
  state.isAdmin = false;
  state.isGuest = false;
  state.cart = {};
  paintAccountUI();
  showScreen("loginScreen");
}
let authMode = "signin";
function setAuthMode(mode) {
  authMode = mode;
  $("authSubmitBtn").textContent = mode === "signin" ? "התחבר" : "הרשמה";
  $("authToggleBtn").textContent = mode === "signin" ? "אין לי משתמש — הרשמה" : "יש לי כבר משתמש — התחברות";
  $("authPassword").setAttribute("autocomplete", mode === "signin" ? "current-password" : "new-password");
  showError("authError", "");
}
async function handleEmailAuth() {
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  showError("authError", "");
  if (!email || !password) {
    showError("authError", "יש למלא אימייל וסיסמה");
    return;
  }
  if (authMode === "signup" && password.length < 6) {
    showError("authError", "הסיסמה חייבת להכיל לפחות 6 תווים");
    return;
  }
  const btn = $("authSubmitBtn");
  btn.disabled = true;
  btn.textContent = authMode === "signin" ? "מתחבר..." : "נרשם...";
  try {
    const fn = authMode === "signin" ? "signInWithPassword" : "signUp";
    const { data, error } = await sb.auth[fn]({ email, password });
    if (error) throw error;
    if (!data.session) {
      const { error: e2 } = await sb.auth.signInWithPassword({ email, password });
      if (e2) throw e2;
    }
    $("authPassword").value = "";
    toast(authMode === "signup" ? "נרשמת בהצלחה 🎉" : "התחברת בהצלחה");
  } catch (err) {
    showError("authError", friendlyError(err));
  } finally {
    btn.disabled = false;
    setAuthMode(authMode);
  }
}
async function handleGoogle() {
  try {
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + window.location.pathname }
    });
    if (error) throw error;
  } catch (err) {
    showError("authError", friendlyError(err));
  }
}
async function handleGuest() {
  const btn = $("guestBtn");
  btn.disabled = true;
  btn.textContent = "נכנס...";
  try {
    const { error } = await sb.auth.signInAnonymously();
    if (error) throw error;
  } catch (err) {
    showError("authError", friendlyError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = "המשך כאורח";
  }
}
async function handleLogout() {
  closeAccountMenu();
  clearSavedView();
  await sb.auth.signOut();
  clearSavedView();
  toLogin();
}
async function saveOnboarding() {
  const initials = $("obInitials").value.trim();
  const phone = $("obPhone").value.trim();
  showError("obError", "");
  if (!initials || !phone) {
    showError("obError", "יש למלא שם בראשי תיבות ומספר טלפון");
    return;
  }
  const btn = $("obSaveBtn");
  btn.disabled = true;
  btn.textContent = "שומר...";
  try {
    const { error } = await sb.from("profiles").update({ initials, phone }).eq("id", state.user.id);
    if (error) throw error;
    await loadProfile();
    paintAccountUI();
    toast("הפרטים נשמרו ✓");
    goHome();
  } catch (err) {
    showError("obError", friendlyError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = "שמור והמשך";
  }
}
function openProfileEdit() {
  var _a, _b;
  closeAccountMenu();
  $("obInitials").value = ((_a = state.profile) == null ? void 0 : _a.initials) || "";
  $("obPhone").value = ((_b = state.profile) == null ? void 0 : _b.phone) || "";
  $("onboardTitle").textContent = "הפרטים שלי";
  $("onboardSub").textContent = "הפרטים שישמשו בהזמנות הבאות שלך";
  showError("obError", "");
  showScreen("onboardScreen", { back: true });
}
async function openWarehouse(wh) {
  var _a, _b;
  state.warehouse = wh;
  state.cart = {};
  state.activeCategory = "הכל";
  const cfg = WAREHOUSES[wh] || WAREHOUSES.main;
  showScreen("orderScreen", { title: cfg.label, back: true, wh, keepCart: true });
  $("prodSectionTitle").textContent = "בחר ".concat(cfg.noun);
  $("prodSearch").value = "";
  $("prodSearch").placeholder = "חיפוש ".concat(cfg.noun === "ציוד" ? "ציוד" : "מוצר", "...");
  const known = !state.isGuest && ((_a = state.profile) == null ? void 0 : _a.initials) && ((_b = state.profile) == null ? void 0 : _b.phone);
  $("customerKnown").style.display = known ? "block" : "none";
  $("customerFields").style.display = known ? "none" : "block";
  if (known) {
    $("customerLine").innerHTML = "".concat(esc(state.profile.initials), " <span>·</span> ").concat(esc(state.profile.phone));
  } else {
    $("ordInitials").value = "";
    $("ordPhone").value = "";
  }
  $("prodLoading").style.display = "block";
  $("prodSection").style.display = "none";
  updateCartBadge();
  try {
    const { data, error } = await sb.rpc("get_available_inventory", { p_warehouse: wh });
    if (error) throw error;
    state.products = (data || []).filter((p) => p.exposed && Number(p.available_qty) > 0).map((p) => ({ ...p, physical_qty: p.qty, qty: Number(p.available_qty) }));
    state.categories = ["הכל", ...new Set(state.products.map((p) => p.category).filter(Boolean))];
    renderCategories();
    renderProducts();
    $("prodLoading").style.display = "none";
    $("prodSection").style.display = "block";
  } catch (err) {
    $("prodLoading").innerHTML = '<div class="empty-state">שגיאה בטעינת המוצרים:<br>'.concat(esc(friendlyError(err)), "</div>");
  }
}
function renderCategories() {
  $("prodCategories").innerHTML = state.categories.map(
    (c, i) => '<button class="cat-btn '.concat(c === state.activeCategory ? "active" : "", '" data-cat="').concat(i, '">').concat(esc(c), "</button>")
  ).join("");
}
function renderProducts() {
  const search = $("prodSearch").value.trim().toLowerCase();
  const list = state.products.filter((p) => {
    const okCat = state.activeCategory === "הכל" || p.category === state.activeCategory;
    const okSearch = !search || p.name.toLowerCase().includes(search);
    return okCat && okSearch;
  });
  const el = $("prodList");
  if (!list.length) {
    el.innerHTML = '<div class="empty-state">לא נמצאו פריטים</div>';
    return;
  }
  el.innerHTML = list.map((p) => {
    var _a;
    const qty = ((_a = state.cart[p.name]) == null ? void 0 : _a.qty) || 0;
    const max = Math.min(p.qty, p.max_order_qty || p.qty);
    return '<div class="product-card '.concat(qty > 0 ? "in-cart" : "", '" data-name="').concat(esc(p.name), '">\n      <div>\n        <div class="product-name">').concat(esc(p.name), "</div>\n        ").concat(p.category ? '<div class="product-cat">'.concat(esc(p.category), "</div>") : "", "\n        ").concat(p.max_order_qty ? '<div class="product-limit">עד '.concat(Number(p.max_order_qty), " יחידות בהזמנה</div>") : "", '\n      </div>\n      <div class="qty-control">\n        <button class="qty-btn minus" data-act="dec" ').concat(qty === 0 ? "disabled" : "", '>−</button>\n        <input type="number" class="qty-display" value="').concat(quantityValue(qty), '" placeholder="0" min="0" data-act="set">\n        <button class="qty-btn plus" data-act="inc" ').concat(qty >= max ? "disabled" : "", ">+</button>\n      </div>\n    </div>");
  }).join("");
}
function setQty(name, qty) {
  const prod = state.products.find((p) => p.name === name);
  if (!prod) return;
  const max = Math.min(prod.qty, prod.max_order_qty || prod.qty);
  qty = Math.max(0, Math.min(max, parseInt(qty, 10) || 0));
  if (qty === 0) delete state.cart[name];
  else state.cart[name] = { qty, max };
  updateCartBadge();
  renderProducts();
}
function updateCartBadge() {
  const count = Object.keys(state.cart).length;
  const badge = $("cartBadge");
  $("cartCount").textContent = count + " פריטים";
  badge.style.display = count > 0 ? "block" : "none";
  badge.className = "cart-badge";
}
function openCart() {
  renderCart();
  $("cartOverlay").classList.add("open");
  $("submitBtn").className = "submit-btn";
  $("submitBtn").disabled = state.submitting;
}
function closeCart() {
  $("cartOverlay").classList.remove("open");
}
function renderCart() {
  const items = Object.entries(state.cart);
  const box = $("cartItems");
  if (!items.length) {
    box.innerHTML = '<div class="cart-empty">הסל ריק</div>';
    return;
  }
  box.innerHTML = items.map(([name, v]) => '\n    <div class="cart-item" data-name="'.concat(esc(name), '">\n      <div class="cart-item-info"><div class="cart-item-name">').concat(esc(name), '</div></div>\n      <div class="cart-item-controls">\n        <button class="cart-qty-btn" data-act="dec" ').concat(v.qty <= 1 ? "disabled" : "", '>−</button>\n        <span class="cart-qty-num">').concat(v.qty, '</span>\n        <button class="cart-qty-btn plus" data-act="inc" ').concat(v.qty >= v.max ? "disabled" : "", '>+</button>\n        <button class="cart-trash-btn" data-act="del" title="הסר">🗑️</button>\n      </div>\n    </div>')).join("");
}
function getOrderIdentity() {
  var _a, _b;
  if (!state.isGuest && ((_a = state.profile) == null ? void 0 : _a.initials) && ((_b = state.profile) == null ? void 0 : _b.phone)) {
    return { initials: state.profile.initials, phone: state.profile.phone };
  }
  return { initials: $("ordInitials").value.trim(), phone: $("ordPhone").value.trim() };
}
function validateOrder() {
  const { initials, phone } = getOrderIdentity();
  if (!initials || !phone) return "אנא מלא שם בראשי תיבות ומספר טלפון";
  if (!Object.keys(state.cart).length) return "אנא בחר לפחות פריט אחד";
  return null;
}
function requestSubmit() {
  const err = validateOrder();
  if (err) {
    showError("cartError", err);
    return;
  }
  showError("cartError", "");
  openCertModal();
}
let certFile = null;
function openCertModal() {
  certFile = null;
  $("certFile").value = "";
  $("certDrop").classList.remove("has-file");
  $("certDropLabel").textContent = "העלה תעודת ספק";
  $("certDropHint").textContent = "קובץ PDF · עד 10MB";
  $("certSendWithFile").disabled = true;
  showError("certError", "");
  $("certModal").classList.add("open");
}
function closeCertModal() {
  $("certModal").classList.remove("open");
}
function onCertFilePicked(file) {
  showError("certError", "");
  if (!file) return;
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!isPdf) {
    showError("certError", "ניתן להעלות קובץ PDF בלבד");
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showError("certError", "הקובץ גדול מ-10MB");
    return;
  }
  certFile = file;
  $("certDrop").classList.add("has-file");
  $("certDropLabel").textContent = "✓ " + file.name;
  $("certDropHint").textContent = (file.size / 1024 / 1024).toFixed(2) + " MB — לחץ להחלפה";
  $("certSendWithFile").disabled = false;
}
async function submitOrder(certMode) {
  if (state.submitting) return;
  const err = validateOrder();
  if (err) {
    showError("certError", err);
    return;
  }
  const { initials, phone } = getOrderIdentity();
  const btnA = $("certSendWithFile"), btnB = $("certSendLater");
  state.submitting = true;
  btnA.disabled = true;
  btnB.disabled = true;
  btnB.textContent = "שולח...";
  try {
    const { data: order, error: oErr } = await sb.rpc("submit_order", {
      p_initials: initials,
      p_phone: phone,
      p_email: state.isGuest ? null : state.user.email || null,
      p_warehouse: state.warehouse,
      p_cert_mode: certMode,
      p_is_guest: state.isGuest,
      p_items: Object.entries(state.cart).map(([name, item]) => ({ name, qty: item.qty }))
    });
    if (oErr) throw oErr;
    if (certMode === "uploaded" && certFile) {
      const safe = certFile.name.replace(/[^\w.\-]+/g, "_");
      const path = "".concat(order.id, "/").concat(Date.now(), "_").concat(safe);
      const { error: upErr } = await sb.storage.from("supplier-certs").upload(path, certFile, { contentType: "application/pdf", upsert: false });
      if (upErr) {
        toast("ההזמנה נשלחה, אך העלאת התעודה נכשלה", true);
      } else {
        await sb.from("orders").update({ cert_path: path }).eq("id", order.id);
      }
    }
    invokeFn("send-new-order", { order_id: order.id }).catch((err2) => console.error("send-new-order:", err2.message || err2));
    state.cart = {};
    updateCartBadge();
    closeCertModal();
    closeCart();
    $("successText").innerHTML = certMode === "uploaded" ? "תודה, ההזמנה ותעודת הספק התקבלו.<br>נעדכן אותך במייל כשההזמנה תהיה מוכנה לאיסוף." : "תודה, ההזמנה שלך התקבלה.<br>יש להגיש תעודת ספק בעת האיסוף.";
    showScreen("successScreen");
  } catch (e) {
    showError("certError", friendlyError(e));
  } finally {
    state.submitting = false;
    btnA.disabled = !certFile;
    btnB.disabled = false;
    btnB.textContent = "אגיש תעודת ספק באיסוף";
  }
}
const MY_STATUS = {
  pending: { cls: "pending", label: "⏳ ממתינה" },
  ready: { cls: "approved", label: "✅ מוכנה לאיסוף" },
  collected: { cls: "collected", label: "📦 נאספה" }
};
async function openMyOrders() {
  closeAccountMenu();
  showScreen("myOrdersScreen", { title: "ההזמנות שלי", back: true });
  await loadMyOrders();
}
async function loadMyOrders() {
  const el = $("myOrdersList");
  el.innerHTML = '<div class="loading"><div class="spinner"></div><div>טוען...</div></div>';
  try {
    const { data, error } = await sb.from("orders").select("id, warehouse, status, cert_mode, created_at, order_items(name, qty)").eq("user_id", state.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    if (!(data == null ? void 0 : data.length)) {
      el.innerHTML = '<div class="admin-empty">אין לך הזמנות עדיין 📭</div>';
      return;
    }
    el.innerHTML = data.map((o) => {
      const st = MY_STATUS[o.status] || MY_STATUS.pending;
      const items = (o.order_items || []).map(
        (i) => '<div class="order-item-row"><span class="order-item-name">'.concat(esc(i.name), '</span><span class="oi-qty">×').concat(i.qty, "</span></div>")
      ).join("");
      const note = o.status === "ready" ? '<div class="cert-row">📞 ליצירת קשר ותיאום איסוף — פנה לקצין הדת</div>' : "";
      const cert = o.cert_mode === "uploaded" ? '<div class="cert-row">📎 תעודת ספק צורפה</div>' : '<div class="cert-row none">📋 תעודת ספק תוגש באיסוף</div>';
      return '<div class="order-card '.concat(o.status === "ready" ? "approved" : "", '">\n        <div class="order-head">\n          <div class="order-meta">\n            <div class="order-customer">📦 ').concat(esc(WH_LABEL[o.warehouse] || o.warehouse), '</div>\n            <div class="order-sub">').concat(esc(fmtDate(o.created_at)), '</div>\n          </div>\n          <span class="order-status ').concat(st.cls, '">').concat(st.label, '</span>\n        </div>\n        <div class="order-items">').concat(items, "</div>\n        ").concat(cert).concat(note, "\n      </div>");
    }).join("");
  } catch (err) {
    el.innerHTML = '<div class="admin-empty">שגיאה: '.concat(esc(friendlyError(err)), "</div>");
  }
}
function wire() {
  document.addEventListener("input", (e) => {
    if (e.target.matches('input[type="number"]') && e.target.value !== "" && Number(e.target.value) === 0) {
      e.target.value = "";
    }
  }, true);
  on("googleBtn", "click", handleGoogle);
  on("guestBtn", "click", handleGuest);
  on("authSubmitBtn", "click", handleEmailAuth);
  on("authToggleBtn", "click", () => setAuthMode(authMode === "signin" ? "signup" : "signin"));
  on("authPassword", "keydown", (e) => {
    if (e.key === "Enter") handleEmailAuth();
  });
  on("authEmail", "keydown", (e) => {
    if (e.key === "Enter") $("authPassword").focus();
  });
  on("obSaveBtn", "click", saveOnboarding);
  on("profileBtn", "click", openProfileEdit);
  on("accountMenuBtn", "click", (e) => {
    e.stopPropagation();
    $("accountMenu").classList.toggle("open");
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#accountWrap")) closeAccountMenu();
  });
  on("logoutBtn", "click", handleLogout);
  on("myOrdersBtn", "click", openMyOrders);
  on("refreshMyOrders", "click", loadMyOrders);
  on("adminBtn", "click", () => {
    closeAccountMenu();
    openAdmin();
  });
  on("backBtn", "click", goHome);
  on("newOrderBtn", "click", goHome);
  on("warehouseGrid", "click", (e) => {
    const card = e.target.closest(".warehouse-card");
    if (card) openWarehouse(card.dataset.wh);
  });
  window.addEventListener("warehouses-changed", renderWarehouseCards);
  on("prodSearch", "input", renderProducts);
  on("prodCategories", "click", (e) => {
    const btn = e.target.closest(".cat-btn");
    if (!btn) return;
    state.activeCategory = state.categories[+btn.dataset.cat];
    renderCategories();
    renderProducts();
  });
  on("prodList", "click", (e) => {
    var _a;
    const btn = e.target.closest("[data-act]");
    if (!btn || btn.tagName === "INPUT") return;
    const name = btn.closest(".product-card").dataset.name;
    const cur = ((_a = state.cart[name]) == null ? void 0 : _a.qty) || 0;
    setQty(name, btn.dataset.act === "inc" ? cur + 1 : cur - 1);
  });
  on("prodList", "change", (e) => {
    if (e.target.dataset.act !== "set") return;
    setQty(e.target.closest(".product-card").dataset.name, e.target.value);
  });
  on("cartBadge", "click", openCart);
  on("cartCloseBtn", "click", closeCart);
  on("cartOverlay", "click", (e) => {
    if (e.target === $("cartOverlay")) closeCart();
  });
  on("cartItems", "click", (e) => {
    var _a;
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const name = btn.closest(".cart-item").dataset.name;
    const cur = ((_a = state.cart[name]) == null ? void 0 : _a.qty) || 0;
    if (btn.dataset.act === "del") setQty(name, 0);
    else setQty(name, btn.dataset.act === "inc" ? cur + 1 : cur - 1);
    renderCart();
  });
  on("submitBtn", "click", requestSubmit);
  on("certDrop", "click", () => $("certFile").click());
  on("certFile", "change", (e) => onCertFilePicked(e.target.files[0]));
  on("certSendWithFile", "click", () => submitOrder("uploaded"));
  on("certSendLater", "click", () => submitOrder("at_pickup"));
  on("certCancel", "click", closeCertModal);
  on("certModal", "click", (e) => {
    if (e.target === $("certModal")) closeCertModal();
  });
}
(async function init() {
  if (!IS_CONFIGURED) {
    showScreen("configScreen");
    return;
  }
  await loadWarehouses();
  renderWarehouseCards();
  wire();
  initAdmin();
  setAuthMode("signin");
  sb.auth.onAuthStateChange((event, session2) => {
    var _a;
    if (event === "SIGNED_OUT") {
      toLogin();
      return;
    }
    if (session2 == null ? void 0 : session2.user) {
      const changed = ((_a = state.user) == null ? void 0 : _a.id) !== session2.user.id;
      state.user = session2.user;
      if (changed) onSignedIn();
    }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (session == null ? void 0 : session.user) {
    state.user = session.user;
    await onSignedIn();
  } else toLogin();
})();
export {
  goHome,
  loadProfile,
  openWarehouse,
  paintAccountUI
};
