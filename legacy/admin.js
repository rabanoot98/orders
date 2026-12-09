// Generated from ../admin.js by scripts/build-legacy.mjs for safari12. Do not edit.
import {
  sb,
  ADMIN_EMAIL,
  WH_LABEL,
  WAREHOUSES,
  WH_KEYS,
  emptyByWarehouse,
  state,
  loadWarehouses,
  $,
  on,
  esc,
  showScreen,
  toast,
  showError,
  fmtDate,
  friendlyError,
  caps,
  isMissingColumn,
  quantityValue,
  saveCurrentView
} from "./lib.js?v=20261115-reservations-view";
let inventory = emptyByWarehouse();
let invEditMode = false;
let invWarehouse = "main";
const ADMIN_PANES = ["dashboard", "orders", "inventory", "users", "notify"];
async function openAdmin(view = {}) {
  showScreen("adminScreen", { title: "ניהול", sub: "לוח בקרה", back: true });
  if (["pending", "ready", "collected"].includes(view.orderStage)) orderStage = view.orderStage;
  const pane = ADMIN_PANES.includes(view.adminPane) ? view.adminPane : "dashboard";
  await setTab(pane);
  if (pane === "inventory" && WH_KEYS.includes(view.inventoryWarehouse)) {
    openInvWarehouse(view.inventoryWarehouse);
    $("invSearch").value = view.inventorySearch || "";
    if ([...$("invCategoryFilter").options].some((option) => option.value === view.inventoryCategory)) {
      $("invCategoryFilter").value = view.inventoryCategory;
    }
    renderInventory();
  }
  if (pane === "orders") {
    const openIds = new Set(view.openOrders || []);
    document.querySelectorAll("#ordersList [data-order]").forEach((card) => {
      if (!openIds.has(card.dataset.order)) return;
      card.classList.add("open");
      card.querySelector(".order-details").hidden = false;
      card.querySelector('[data-act="toggle-order"]').setAttribute("aria-expanded", "true");
    });
  }
  saveCurrentView();
}
async function setTab(pane) {
  document.querySelectorAll(".admin-tab").forEach((t) => t.classList.toggle("active", t.dataset.pane === pane));
  ADMIN_PANES.forEach((p) => $(p + "Pane").classList.toggle("active", p === pane));
  if (pane === "dashboard") await loadDashboard();
  if (pane === "orders") await loadOrders();
  if (pane === "inventory") {
    showInvPicker();
    await loadInventory();
  }
  if (pane === "users") await loadUsers();
  if (pane === "notify") await loadNotify();
  saveCurrentView();
}
const ORDER_SELECT = "id, initials, phone, email, warehouse, status, cert_mode, cert_path, admin_note, created_at, approved_at, order_items(id, name, qty, warehouse, fulfilled)";
let allOrders = [];
let orderStage = "pending";
let orderStock = null;
const stockKey = (warehouse, name) => JSON.stringify([warehouse, name]);
let dashboardData = null;
const dashboardNumber = new Intl.NumberFormat("he-IL");
async function readDashboardRows(table, columns) {
  const rows = [];
  let lastId;
  while (true) {
    let query = sb.from(table).select(columns).order("id").limit(500);
    if (lastId !== void 0) query = query.gt("id", lastId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data.length) return rows;
    rows.push(...data);
    lastId = data.at(-1).id;
  }
}
async function loadDashboard() {
  const refresh = $("refreshDashboard");
  if (refresh.disabled) return;
  refresh.disabled = true;
  dashboardData = null;
  $("dashboardFilters").hidden = true;
  $("dashboardContent").replaceChildren();
  $("dashboardStatus").textContent = "טוען נתוני הזמנות וניפוק…";
  try {
    const [orders, inventoryItems, orderItems] = await Promise.all([
      readDashboardRows("orders", "id, warehouse, status"),
      readDashboardRows("inventory", "id, warehouse, name"),
      readDashboardRows("order_items", "id, order_id, warehouse, name, qty")
    ]);
    dashboardData = { orders, inventoryItems, orderItems };
    const warehouseSelect = $("dashboardWarehouse");
    const selected = warehouseSelect.value;
    const warehouses = /* @__PURE__ */ new Set([
      ...WH_KEYS,
      ...inventoryItems.map((item) => item.warehouse),
      ...orders.map((order) => order.warehouse),
      ...orderItems.map((item) => item.warehouse).filter(Boolean)
    ]);
    warehouseSelect.replaceChildren(
      new Option("כל המחסנים", ""),
      ...Array.from(warehouses, (wh) => new Option(WH_LABEL[wh] || wh, wh))
    );
    if (warehouses.has(selected)) warehouseSelect.value = selected;
    $("dashboardStatus").textContent = "";
    $("dashboardFilters").hidden = false;
    renderDashboard();
  } catch (err) {
    $("dashboardStatus").textContent = "טעינת הדשבורד נכשלה. " + friendlyError(err);
  } finally {
    refresh.disabled = false;
  }
}
function renderDashboard() {
  var _a;
  if (!dashboardData) return;
  const { orders, inventoryItems, orderItems } = dashboardData;
  const warehouse = $("dashboardWarehouse").value;
  const search = $("dashboardSearch").value.trim().toLowerCase();
  const products = /* @__PURE__ */ new Map();
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const matchingOrders = new Set(orders.filter((order) => !warehouse || order.warehouse === warehouse));
  const registerProduct = (name, wh, qty) => {
    const key = stockKey(wh, name);
    const product = products.get(key) || { name, warehouse: wh, qty: 0 };
    product.qty += qty;
    products.set(key, product);
  };
  for (const item of inventoryItems) {
    if (!warehouse || item.warehouse === warehouse) registerProduct(item.name, item.warehouse, 0);
  }
  for (const item of orderItems) {
    const order = orderById.get(item.order_id);
    if (!order) continue;
    const wh = (_a = item.warehouse) != null ? _a : order.warehouse;
    if (warehouse && wh !== warehouse) continue;
    matchingOrders.add(order);
    if (order.status === "collected" && Number(item.qty) > 0) {
      registerProduct(item.name, wh, Number(item.qty));
    }
  }
  const counts = { pending: 0, ready: 0, collected: 0 };
  for (const order of matchingOrders) counts[order.status]++;
  const total = [...products.values()].reduce((sum, product) => sum + product.qty, 0);
  const rows = [...products.values()].filter((product) => product.name.toLowerCase().includes(search)).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, "he"));
  const leading = rows.filter((product) => product.qty > 0).slice(0, 8);
  const number = (value) => dashboardNumber.format(value);
  const warehouseLabel = (wh) => esc(WH_LABEL[wh] || wh);
  const metrics = [
    ["יחידות שנופקו", total],
    ["הזמנות שנאספו", counts.collected],
    ["ממתינות לאישור", counts.pending],
    ["ממתינות לאיסוף", counts.ready]
  ];
  $("dashboardContent").innerHTML = '\n    <div class="dashboard-metrics">\n      '.concat(metrics.map(([label, value]) => '<div class="dashboard-metric"><span>'.concat(label, "</span><strong>").concat(number(value), "</strong></div>")).join(""), '\n    </div>\n    <section class="dashboard-panel" aria-labelledby="dashboardChartTitle">\n      <h4 id="dashboardChartTitle">המוצרים המובילים בניפוק</h4>\n      <p>יחידות בהזמנות שסומנו כנאספו · עד 8 מוצרים</p>\n      ').concat(leading.length ? '<ul class="dashboard-chart">\n        '.concat(leading.map((product) => '<li>\n          <div class="dashboard-column" style="--bar-height:'.concat(100 * product.qty / leading[0].qty, '%">\n            <strong>').concat(number(product.qty), '</strong><span aria-hidden="true"></span>\n          </div>\n          <div class="dashboard-bar-label">').concat(esc(product.name)).concat(warehouse ? "" : "<small>".concat(warehouseLabel(product.warehouse), "</small>"), "</div>\n        </li>")).join(""), "\n      </ul>") : '<p class="dashboard-empty">אין ניפוקים להצגה</p>', '\n    </section>\n    <section class="dashboard-panel" aria-labelledby="dashboardTableTitle">\n      <h4 id="dashboardTableTitle">כמויות שנופקו לפי מוצר</h4>\n      ').concat(rows.length ? '<table class="dashboard-table" aria-labelledby="dashboardTableTitle">\n        <thead><tr><th scope="col">מוצר</th><th scope="col">מחסן</th><th scope="col">יחידות</th></tr></thead>\n        <tbody>'.concat(rows.map((product) => '<tr><th scope="row">'.concat(esc(product.name), "</th>\n          <td>").concat(warehouseLabel(product.warehouse), "</td><td>").concat(number(product.qty), "</td></tr>")).join(""), "</tbody>\n      </table>") : '<p class="dashboard-empty">לא נמצאו מוצרים</p>', "\n    </section>");
}
async function fetchOrderStock() {
  const { data, error } = await sb.rpc("get_available_inventory");
  if (error) throw error;
  return new Map((data || []).map((item) => [stockKey(item.warehouse, item.name), Number(item.qty) - Number(item.reserved_qty)]));
}
function remainingStock(order, item, cardEl) {
  var _a;
  const key = stockKey((_a = item.warehouse) != null ? _a : order.warehouse, item.name);
  if (!(orderStock == null ? void 0 : orderStock.has(key))) return null;
  const matching = (order.order_items || []).filter((other) => {
    var _a2;
    return stockKey((_a2 = other.warehouse) != null ? _a2 : order.warehouse, other.name) === key;
  });
  const savedQty = matching.reduce((sum, other) => sum + Number(other.qty), 0);
  const draftQty = matching.reduce((sum, other) => {
    const input = cardEl == null ? void 0 : cardEl.querySelector('[data-item="'.concat(other.id, '"] .oi-qty-input'));
    return sum + (input ? Math.max(0, parseInt(input.value, 10) || 0) : Number(other.qty));
  }, 0);
  return orderStock.get(key) + savedQty - draftQty;
}
function stockLabel(order, item, cardEl) {
  const remaining = remainingStock(order, item, cardEl);
  return remaining === null ? "יתרה: —" : "יתרה: ".concat(remaining);
}
function updateOrderBalances() {
  document.querySelectorAll("#ordersList [data-order]").forEach((card) => {
    const order = allOrders.find((o) => o.id === card.dataset.order);
    if (!order) return;
    (order.order_items || []).forEach((item) => {
      const label = card.querySelector('[data-item="'.concat(item.id, '"] .oi-stock'));
      if (label) label.textContent = stockLabel(order, item, card);
    });
  });
}
async function fetchOrders(statuses) {
  const { data, error } = await sb.from("orders").select(ORDER_SELECT).in("status", statuses).order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
async function loadOrders() {
  const el = $("ordersList");
  el.innerHTML = '<div class="loading"><div class="spinner"></div><div>טוען הזמנות...</div></div>';
  try {
    [allOrders, orderStock] = await Promise.all([
      fetchOrders(["pending", "ready", "collected"]),
      fetchOrderStock().catch((err) => {
        toast("לא ניתן לטעון יתרות מלאי: " + friendlyError(err), true);
        return null;
      })
    ]);
    renderOrderStage();
  } catch (err) {
    el.innerHTML = '<div class="admin-empty">שגיאה: '.concat(esc(friendlyError(err)), "</div>");
  }
}
function renderOrderStage() {
  const counts = {
    pending: allOrders.filter((o) => o.status === "pending").length,
    ready: allOrders.filter((o) => o.status === "ready").length,
    collected: allOrders.filter((o) => o.status === "collected").length
  };
  $("pendingCount").textContent = counts.pending;
  $("readyCount").textContent = counts.ready;
  $("collectedCount").textContent = counts.collected;
  document.querySelectorAll("#orderStageTabs [data-status]").forEach((btn) => btn.classList.toggle("active", btn.dataset.status === orderStage));
  const orders = allOrders.filter((o) => o.status === orderStage);
  const empty = orderStage === "pending" ? "אין הזמנות ממתינות 📭" : orderStage === "ready" ? "אין הזמנות שממתינות לאיסוף" : "הארכיון ריק";
  $("ordersList").innerHTML = orders.length ? orders.map(orderCard).join("") : '<div class="admin-empty">'.concat(empty, "</div>");
}
function orderCard(o) {
  const isReady = o.status === "ready";
  const isCollected = o.status === "collected";
  const isPending = o.status === "pending";
  const editable = !isCollected;
  const stCls = isCollected ? "collected" : isReady ? "approved" : "pending";
  const stLabel = isCollected ? "נאספה" : isReady ? "מוכנה לאיסוף" : "ממתינה לאישור";
  const items = (o.order_items || []).map((it) => '\n    <div class="order-item-row '.concat(it.fulfilled ? "item-checked" : "", '" data-item="').concat(it.id, '" data-original-qty="').concat(it.qty, '" title="לחיצה כפולה לסימון הפריט">\n      <span class="order-item-name">').concat(esc(it.name)).concat(editable ? ' <small class="oi-stock">'.concat(stockLabel(o, it), "</small>") : "", "</span>\n      ").concat(editable ? '\n        <button class="oi-qty-btn" data-act="dec">−</button>\n        <input type="number" class="oi-qty-input" value="'.concat(quantityValue(it.qty), '" placeholder="0" min="0"\n               data-act="qty" data-prev="').concat(it.qty, '" inputmode="numeric" aria-label="כמות">\n        <button class="oi-qty-btn" data-act="inc">+</button>\n        <small class="oi-original" hidden>הוזמן: ').concat(it.qty, "</small>") : '<span class="oi-qty">×'.concat(it.qty, "</span>"), "\n    </div>")).join("");
  const cert = o.cert_path ? '<div class="cert-row">📎 תעודת ספק צורפה\n         <button class="cert-dl" data-act="cert" style="margin-right:auto">⬇ הורד</button></div>' : '<div class="cert-row none">📋 תעודת ספק תוגש באיסוף</div>';
  const actions = isPending ? '<div class="order-actions">\n         <button class="btn-add-item" data-act="add-item">＋ הוסף פריט</button>\n         <button class="btn-approve" data-act="approve">מוכנה לאיסוף</button>\n         <button class="btn-delete" data-act="del">🗑️</button>\n       </div>' : '<div class="order-actions">\n         '.concat(isReady ? '<button class="btn-add-item" data-act="add-item">＋ הוסף פריט</button>' : "", "\n         ").concat(isReady ? '<button class="btn-approve" data-act="collected" style="background:#546e7a">סמן כנאספה</button>' : "", '\n         <button class="btn-delete" data-act="del" title="').concat(isReady ? "בטל הזמנה והחזר מלאי" : "מחק הזמנה", '">🗑️</button>\n       </div>');
  return '<div class="order-card '.concat(isReady || isCollected ? "approved" : "", '" data-order="').concat(o.id, '">\n    <div class="order-summary">\n    <div class="order-head" data-act="toggle-order" role="button" tabindex="0" aria-expanded="false">\n      <div class="order-meta">\n        <div class="order-customer">').concat(esc(o.initials || "—"), '</div>\n        <div class="order-sub">').concat(esc(o.phone || "")).concat(o.email ? " · " + esc(o.email) : "", '</div>\n        <div class="order-sub">').concat(esc(fmtDate(o.created_at)), '</div>\n        <div class="order-wh">📦 ').concat(esc(WH_LABEL[o.warehouse] || o.warehouse), '</div>\n      </div>\n      <span class="order-status ').concat(stCls, '">').concat(stLabel, '</span>\n      <span class="order-chevron" aria-hidden="true">⌄</span>\n    </div>\n    ').concat(isReady ? '<button type="button" class="btn-return-pending" data-act="return-pending">החזרה לממתינות</button>' : "", '\n    </div>\n    <div class="order-details" hidden>\n      <div class="order-items">').concat(items, "</div>\n      ").concat(cert, '\n      <div class="order-note-box">\n      <label for="note-').concat(o.id, '">הערת מנהל</label>\n      <div class="order-note-line">\n        <textarea id="note-').concat(o.id, '" data-act="note" maxlength="1000" rows="2"\n                  placeholder="הוסף הערה להזמנה...">').concat(esc(o.admin_note || ""), '</textarea>\n        <button data-act="save-note">שמור</button>\n      </div>\n      </div>\n      ').concat(actions, "\n    </div>\n  </div>");
}
async function approveOrder(orderId, cardEl) {
  const rows = [...cardEl.querySelectorAll(".order-item-row")];
  const allChecked = rows.length > 0 && rows.every((row) => row.classList.contains("item-checked"));
  if (!allChecked && !confirm("לא סימנת את כל הפריטים האם הכנסת את כולם?")) return;
  if (allChecked && !confirm("לסמן את ההזמנה כמוכנה לאיסוף, להוריד מהמלאי ולשלוח מייל למזמין?")) return;
  const btn = cardEl.querySelector('[data-act="approve"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = "מאשר...";
  }
  try {
    const { data, error } = await sb.rpc("approve_order", { p_order_id: orderId });
    if (error) throw error;
    const missing = ((data == null ? void 0 : data.results) || []).filter((r) => r.notFound).map((r) => r.name);
    toast(missing.length ? "אושר. פריטים שלא נמצאו במלאי: ".concat(missing.join(", ")) : "ההזמנה אושרה והמלאי עודכן ✓");
    sendReadyEmail(orderId);
    loadOrders();
  } catch (err) {
    toast(friendlyError(err), true);
    if (btn) {
      btn.disabled = false;
      btn.textContent = "מוכנה לאיסוף";
    }
  }
}
async function invokeFn(name, body) {
  var _a, _b, _c;
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    let detail = error.message || String(error);
    let payload = null;
    if (/not found/i.test(detail) || ((_a = error.context) == null ? void 0 : _a.status) === 404) {
      detail = 'הפונקציה "'.concat(name, '" לא פורסמה ב-Supabase');
    } else {
      try {
        payload = await ((_c = (_b = error.context) == null ? void 0 : _b.json) == null ? void 0 : _c.call(_b));
        if (payload == null ? void 0 : payload.error) detail = payload.error;
      } catch {
      }
    }
    const e = new Error(detail);
    e.payload = payload;
    throw e;
  }
  return data;
}
async function sendReadyEmail(orderId) {
  try {
    const data = await invokeFn("send-order-ready", { order_id: orderId });
    if (data == null ? void 0 : data.skipped) toast("ההזמנה אושרה — ללא מייל: " + data.skipped, true);
    else if (data == null ? void 0 : data.ok) toast("נשלח מייל למזמין ✉️");
  } catch (err) {
    console.error("send-order-ready:", err);
    toast("המייל נכשל: " + (err.message || err), true);
  }
}
async function deleteOrder(orderId) {
  const order = allOrders.find((o) => o.id === orderId);
  const returnsStock = (order == null ? void 0 : order.status) === "ready";
  const warning = returnsStock ? "האם לבטל את ההזמנה? כל הפריטים יוחזרו למלאי." : "האם למחוק את ההזמנה לצמיתות?";
  if (!confirm(warning)) return;
  try {
    const { error } = await sb.rpc("cancel_order", { p_order_id: orderId });
    if (error) throw error;
    toast(returnsStock ? "ההזמנה בוטלה והמלאי הוחזר ✓" : "ההזמנה נמחקה");
    loadOrders();
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function markCollected(orderId) {
  try {
    const { error } = await sb.from("orders").update({ status: "collected" }).eq("id", orderId);
    if (error) throw error;
    toast("סומן כנאספה ✓");
    loadOrders();
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function returnOrderToPending(orderId, button) {
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = "מחזיר לממתינות...";
  try {
    const { error } = await sb.rpc("return_order_to_pending", { p_order_id: orderId });
    if (error) throw error;
    orderStage = "pending";
    toast("ההזמנה הוחזרה לממתינות לאישור והמלאי הוחזר ✓");
    await loadOrders();
  } catch (err) {
    toast(friendlyError(err), true);
    button.disabled = false;
    button.textContent = "החזרה לממתינות";
  }
}
let addItemOrderId = null;
async function openAddItemModal(orderId) {
  const order = allOrders.find((o) => o.id === orderId);
  if (!order) return;
  addItemOrderId = orderId;
  await loadWarehouses(true);
  $("addItemWarehouse").innerHTML = WH_KEYS.map((wh) => '<option value="'.concat(esc(wh), '" ').concat(wh === order.warehouse ? "selected" : "", ">").concat(esc(WH_LABEL[wh] || wh), "</option>")).join("");
  $("addItemSearch").value = "";
  $("addItemModal").classList.add("open");
  await loadAddItemChoices();
}
function closeAddItemModal() {
  $("addItemModal").classList.remove("open");
  addItemOrderId = null;
}
async function loadAddItemChoices() {
  const list = $("addItemList");
  list.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  const warehouse = $("addItemWarehouse").value;
  try {
    const { data, error } = await sb.rpc("get_available_inventory", { p_warehouse: warehouse });
    if (error) throw error;
    list.dataset.items = JSON.stringify((data || []).map((item) => ({ ...item, qty: Number(item.available_qty) })));
    renderAddItemChoices();
  } catch (err) {
    list.innerHTML = '<div class="admin-empty">'.concat(esc(friendlyError(err)), "</div>");
  }
}
function renderAddItemChoices() {
  const list = $("addItemList");
  const items = JSON.parse(list.dataset.items || "[]");
  const query = $("addItemSearch").value.trim().toLowerCase();
  const filtered = items.filter((item) => !query || item.name.toLowerCase().includes(query) || (item.category || "").toLowerCase().includes(query));
  list.innerHTML = filtered.length ? filtered.map((item) => '\n    <div class="add-item-row" data-name="'.concat(esc(item.name), '">\n      <div><strong>').concat(esc(item.name), "</strong><small>").concat(esc(item.category || "כללי"), " · במלאי ").concat(item.qty, '</small></div>\n      <input type="number" min="1" max="').concat(item.qty, '" value="1" placeholder="0" aria-label="כמות ').concat(esc(item.name), '">\n      <button data-act="confirm-add-item" ').concat(item.qty <= 0 ? "disabled" : "", ">הוסף</button>\n    </div>")).join("") : '<div class="admin-empty">לא נמצאו פריטים</div>';
}
async function addItemToOrder(row) {
  const button = row.querySelector("button");
  const qty = Math.max(1, parseInt(row.querySelector("input").value, 10) || 1);
  button.disabled = true;
  try {
    const { error } = await sb.rpc("add_order_item_admin", {
      p_order_id: addItemOrderId,
      p_warehouse: $("addItemWarehouse").value,
      p_name: row.dataset.name,
      p_qty: qty
    });
    if (error) throw error;
    toast("הפריט נוסף להזמנה ✓");
    closeAddItemModal();
    loadOrders();
  } catch (err) {
    toast(friendlyError(err), true);
    button.disabled = false;
  }
}
async function saveOrderNote(orderId, cardEl) {
  const input = cardEl.querySelector('[data-act="note"]');
  const btn = cardEl.querySelector('[data-act="save-note"]');
  const admin_note = input.value.trim() || null;
  btn.disabled = true;
  btn.textContent = "שומר...";
  try {
    const { error } = await sb.from("orders").update({ admin_note }).eq("id", orderId);
    if (error) throw error;
    toast("ההערה נשמרה ✓");
  } catch (err) {
    toast(friendlyError(err), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "שמור";
  }
}
async function setItemQty(itemId, qty, rowEl) {
  var _a, _b, _c;
  const input = rowEl.querySelector(".oi-qty-input");
  if (input == null ? void 0 : input.disabled) return;
  const prev = Number((_b = (_a = input == null ? void 0 : input.dataset.prev) != null ? _a : input == null ? void 0 : input.value) != null ? _b : 0);
  qty = Math.max(0, parseInt(qty, 10) || 0);
  if (input) input.value = quantityValue(qty);
  updateOrderBalances();
  if (qty === prev) return;
  if (input) input.disabled = true;
  rowEl.querySelectorAll(".oi-qty-btn").forEach((btn) => {
    btn.disabled = true;
  });
  try {
    const { error } = await sb.rpc("set_order_item_qty_admin", { p_item_id: itemId, p_qty: qty });
    if (error) throw error;
    const order = allOrders.find((o) => o.id === rowEl.closest("[data-order]").dataset.order);
    const item = order == null ? void 0 : order.order_items.find((it) => it.id === itemId);
    if (item) {
      const key = stockKey((_c = item.warehouse) != null ? _c : order.warehouse, item.name);
      if (orderStock == null ? void 0 : orderStock.has(key)) {
        orderStock.set(key, orderStock.get(key) - (qty - prev));
      }
      item.qty = qty;
    }
    if (input) {
      input.value = quantityValue(qty);
      input.dataset.prev = qty;
    }
    const original = Number(rowEl.dataset.originalQty || 0);
    const label = rowEl.querySelector(".oi-original");
    if (label) label.hidden = qty === original;
  } catch (err) {
    if (input) input.value = quantityValue(prev);
    toast(friendlyError(err), true);
  } finally {
    if (input) input.disabled = false;
    rowEl.querySelectorAll(".oi-qty-btn").forEach((btn) => {
      btn.disabled = false;
    });
    updateOrderBalances();
  }
}
function currentItemQty(rowEl) {
  const input = rowEl.querySelector(".oi-qty-input");
  return parseInt(input == null ? void 0 : input.value, 10) || 0;
}
async function changeItemQty(itemId, delta, rowEl) {
  await setItemQty(itemId, currentItemQty(rowEl) + delta, rowEl);
}
async function typeItemQty(itemId, rowEl, input) {
  const raw = input.value.trim();
  const qty = raw === "" ? 0 : parseInt(raw, 10);
  if (isNaN(qty) || qty < 0) {
    input.value = quantityValue(input.dataset.prev);
    updateOrderBalances();
    return;
  }
  await setItemQty(itemId, qty, rowEl);
}
async function toggleItemFulfilled(rowEl) {
  const itemId = +rowEl.dataset.item;
  const fulfilled = !rowEl.classList.contains("item-checked");
  rowEl.classList.toggle("item-checked", fulfilled);
  try {
    const { error } = await sb.from("order_items").update({ fulfilled }).eq("id", itemId);
    if (error) throw error;
  } catch (err) {
    rowEl.classList.toggle("item-checked", !fulfilled);
    toast(friendlyError(err), true);
  }
}
async function downloadCert(orderId) {
  try {
    const { data: o, error } = await sb.from("orders").select("cert_path").eq("id", orderId).single();
    if (error) throw error;
    if (!(o == null ? void 0 : o.cert_path)) {
      toast("אין תעודה להזמנה זו", true);
      return;
    }
    const { data, error: sErr } = await sb.storage.from("supplier-certs").createSignedUrl(o.cert_path, 120, { download: true });
    if (sErr) throw sErr;
    window.open(data.signedUrl, "_blank");
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function loadInventory() {
  const el = $("inventoryList");
  el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    await loadWarehouses(true);
    const { data, error } = await sb.rpc("get_available_inventory");
    if (error) throw error;
    inventory = emptyByWarehouse();
    (data || []).forEach((p) => {
      var _a;
      return (_a = inventory[p.warehouse]) == null ? void 0 : _a.push(p);
    });
    renderPicker();
    if ($("invDetail").style.display !== "none") {
      renderInvCategoryFilter();
      renderInventory();
    }
  } catch (err) {
    el.innerHTML = '<div class="admin-empty">שגיאה: '.concat(esc(friendlyError(err)), "</div>");
    toast(friendlyError(err), true);
  }
}
async function createWarehouse() {
  const btn = $("newWhSubmit");
  const label = $("newWhLabel").value.trim();
  const icon = $("newWhIcon").value.trim() || "📦";
  const sub = $("newWhSub").value.trim() || "הזמנת ציוד";
  if (!label) {
    toast("יש להזין שם למחסן", true);
    return;
  }
  btn.disabled = true;
  btn.textContent = "מוסיף...";
  try {
    const id = "custom-".concat(Date.now().toString(36));
    const { error } = await sb.from("warehouses").insert({
      id,
      label,
      icon,
      sub,
      noun: "מוצרים",
      sort_order: Math.floor(Date.now() / 1e3)
    });
    if (error) throw error;
    await loadWarehouses(true);
    inventory = emptyByWarehouse();
    $("newWhLabel").value = "";
    $("newWhIcon").value = "";
    $("newWhSub").value = "";
    $("newWhPanel").style.display = "none";
    renderPicker();
    window.dispatchEvent(new CustomEvent("warehouses-changed"));
    toast('המחסן "'.concat(label, '" נוסף ✓'));
  } catch (err) {
    toast(friendlyError(err), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "הוסף מחסן";
  }
}
function renderPicker() {
  $("invPickerGrid").innerHTML = WH_KEYS.map((wh) => {
    const c = WAREHOUSES[wh];
    const arr = inventory[wh] || [];
    const low = arr.filter((p) => (p.qty || 0) <= 3).length;
    const hidden = arr.filter((p) => !p.exposed).length;
    const bits = [];
    if (low) bits.push('<span class="low">'.concat(low, " במלאי נמוך</span>"));
    if (hidden) bits.push("".concat(hidden, " מוסתרים"));
    return '<div class="inv-pick-card '.concat(wh, " ").concat(c.active === false ? "warehouse-hidden" : "", '" data-wh="').concat(wh, '">\n      <button class="inv-wh-visibility" data-act="toggle-wh" type="button"\n              aria-pressed="').concat(c.active !== false, '" title="').concat(c.active === false ? "הצג למשתמשים" : "הסתר מהמשתמשים", '">\n        ').concat(c.active === false ? "🙈 מוסתר" : "👁 מוצג", '\n      </button>\n      <div class="inv-pick-icon">').concat(c.icon, '</div>\n      <div class="inv-pick-title">').concat(esc(c.label), '</div>\n      <div class="inv-pick-count">').concat(arr.length, ' פריטים</div>\n      <div class="inv-pick-meta">').concat(bits.join(" · "), '</div>\n      <div class="inv-pick-arrow">‹</div>\n    </div>');
  }).join("");
}
async function toggleWarehouse(wh) {
  const cfg = WAREHOUSES[wh];
  if (!cfg) return;
  const nextActive = cfg.active === false;
  if (!nextActive) {
    const activeCount = WH_KEYS.filter((k) => WAREHOUSES[k].active !== false).length;
    if (activeCount <= 1) {
      toast("לא ניתן להסתיר את המחסן הפעיל האחרון", true);
      return;
    }
  }
  try {
    const { error } = await sb.from("warehouses").update({ active: nextActive }).eq("id", wh);
    if (error) throw error;
    cfg.active = nextActive;
    renderPicker();
    window.dispatchEvent(new CustomEvent("warehouses-changed"));
    toast(nextActive ? "המחסן מוצג למשתמשים ✓" : "המחסן הוסתר מהמשתמשים");
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
function showInvPicker() {
  $("invPicker").style.display = "block";
  $("invDetail").style.display = "none";
  $("receivePanel").style.display = "none";
  renderPicker();
}
function openInvWarehouse(wh) {
  invWarehouse = wh;
  $("invDetail").dataset.warehouse = wh;
  $("invPicker").style.display = "none";
  $("invDetail").style.display = "block";
  renderInvHeader();
  $("rcWhLabel").textContent = WH_LABEL[wh];
  $("invSearch").value = "";
  renderInvCategoryFilter(true);
  $("receivePanel").style.display = "none";
  renderInventory();
  window.scrollTo(0, 0);
}
function currentWarehouseCategories() {
  return [...new Set((inventory[invWarehouse] || []).map((p) => (p.category || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
}
function renderInvCategoryFilter(reset = false) {
  const select = $("invCategoryFilter");
  const previous = reset ? "" : select.value;
  const categories = currentWarehouseCategories();
  select.innerHTML = '<option value="">כל הקטגוריות</option>' + categories.map((category) => '<option value="'.concat(esc(category), '">').concat(esc(category), "</option>")).join("");
  select.value = categories.includes(previous) ? previous : "";
}
function renderInvHeader() {
  const title = $("invDetailTitle");
  if (!invEditMode) {
    title.textContent = WH_LABEL[invWarehouse] || invWarehouse;
    return;
  }
  title.innerHTML = '<input type="text" class="warehouse-name-input" id="invWhNameInput"\n    value="'.concat(esc(WH_LABEL[invWarehouse] || invWarehouse), '" maxlength="60"\n    data-prev="').concat(esc(WH_LABEL[invWarehouse] || invWarehouse), '" aria-label="שם המחסן">');
}
async function renameWarehouse(input) {
  const oldLabel = WH_LABEL[invWarehouse] || invWarehouse;
  const label = input.value.trim();
  if (!label) {
    input.value = oldLabel;
    toast("שם המחסן לא יכול להיות ריק", true);
    return;
  }
  if (label === oldLabel) return;
  input.disabled = true;
  try {
    const { error } = await sb.from("warehouses").update({ label }).eq("id", invWarehouse);
    if (error) throw error;
    WAREHOUSES[invWarehouse].label = label;
    WH_LABEL[invWarehouse] = label;
    $("rcWhLabel").textContent = label;
    input.value = label;
    input.dataset.prev = label;
    renderPicker();
    window.dispatchEvent(new CustomEvent("warehouses-changed"));
    toast("שם המחסן עודכן ✓");
  } catch (err) {
    input.value = oldLabel;
    toast(friendlyError(err), true);
  } finally {
    input.disabled = false;
  }
}
function renderInventory() {
  var _a, _b;
  const search = (((_a = $("invSearch")) == null ? void 0 : _a.value) || "").trim().toLowerCase();
  const category = ((_b = $("invCategoryFilter")) == null ? void 0 : _b.value) || "";
  const all = inventory[invWarehouse] || [];
  const arr = all.filter((p) => {
    const matchesSearch = !search || p.name.toLowerCase().includes(search) || (p.category || "").toLowerCase().includes(search);
    return matchesSearch && (!category || p.category === category);
  });
  if (!all.length) {
    $("inventoryList").innerHTML = '<div class="admin-empty">אין פריטים במחסן זה</div>';
    return;
  }
  if (!arr.length) {
    $("inventoryList").innerHTML = '<div class="admin-empty">לא נמצאו פריטים תואמים 🔍</div>';
    return;
  }
  const rows = arr.map((p, idx) => {
    const low = (p.qty || 0) <= 3;
    if (invEditMode) {
      const sortable = !search && !category && caps.sortOrder;
      const moves = !sortable ? "" : '\n        <button class="inv-drag" title="גרור לשינוי מיקום" aria-label="גרור לשינוי מיקום">⣿</button>\n        <button class="inv-top" data-act="top" title="העבר לראש הרשימה"\n                aria-label="העבר לראש הרשימה" '.concat(idx === 0 ? "disabled" : "", ">⤒</button>");
      return '<div class="inv-row edit" data-inv="'.concat(p.id, '">\n        <div class="inv-edit-main">\n          ').concat(moves, '\n          <input type="text" class="inv-name-input" value="').concat(esc(p.name), '"\n                 data-act="name" maxlength="120" aria-label="שם המוצר">\n        </div>\n        <div class="inv-edit-side">\n          <input type="number" class="inv-qty-input" min="0" value="').concat(quantityValue(p.qty), '" placeholder="0" data-act="qty">\n          <label class="inv-limit">מקס׳ להזמנה\n            <input type="number" class="inv-limit-input" min="1" value="').concat(p.max_order_qty || "", '"\n                   placeholder="0" data-act="max" aria-label="מקסימום להזמנה (ריק = ללא הגבלה)">\n          </label>\n          <label class="inv-exp"><input type="checkbox" ').concat(p.exposed ? "checked" : "", ' data-act="exp"> חשוף</label>\n        </div>\n      </div>');
    }
    return '<div class="inv-row clickable" data-inv="'.concat(p.id, '" role="button" tabindex="0" aria-label="עריכת ').concat(esc(p.name), '">\n      <span class="inv-name">').concat(esc(p.name)).concat(p.exposed ? "" : '<span class="inv-hidden-tag">מוסתר</span>', '\n        <small class="inv-availability">תפוס להזמנות: ').concat(Number(p.reserved_qty || 0), " · זמין: ").concat(Math.max(0, Number(p.qty) - Number(p.reserved_qty || 0)), '</small>\n      </span>\n      <span class="inv-stock ').concat(low ? "low" : "", '">').concat(p.qty, "</span>\n    </div>");
  }).join("");
  const shown = search || category ? "".concat(arr.length, " מתוך ").concat(all.length) : "".concat(all.length);
  const hidden = all.filter((p) => !p.exposed).length;
  const summary = "".concat(shown, " פריטים").concat(hidden ? " · ".concat(hidden, " מוסתרים") : "");
  $("inventoryList").innerHTML = '<div class="section-title" style="margin-top:4px">'.concat(esc(WH_LABEL[invWarehouse]), " — ").concat(summary, "</div>").concat(rows);
}
function inventoryItemById(id) {
  return WH_KEYS.flatMap((k) => inventory[k] || []).find((p) => p.id === id);
}
function openInventoryModal(id) {
  const item = inventoryItemById(id);
  if (!item) return;
  $("invModalId").value = item.id;
  $("invModalName").value = item.name || "";
  $("invCategoryOptions").innerHTML = currentWarehouseCategories().map((category) => '<option value="'.concat(esc(category), '"></option>')).join("");
  $("invModalCategory").value = item.category || "";
  $("invModalQty").value = quantityValue(item.qty);
  $("invModalMax").value = item.max_order_qty || "";
  $("invModalExposed").checked = !!item.exposed;
  showError("invModalError", "");
  $("invItemModal").classList.add("open");
  $("invModalName").focus();
}
function closeInventoryModal() {
  $("invItemModal").classList.remove("open");
}
async function saveInventoryModal() {
  const id = +$("invModalId").value;
  const item = inventoryItemById(id);
  if (!item) return closeInventoryModal();
  const name = $("invModalName").value.trim();
  const category = $("invModalCategory").value.trim() || "כללי";
  const qty = Math.max(0, parseInt($("invModalQty").value, 10) || 0);
  const rawMax = $("invModalMax").value.trim();
  const max_order_qty = rawMax ? Math.max(1, parseInt(rawMax, 10) || 1) : null;
  const exposed = $("invModalExposed").checked;
  if (!name) {
    showError("invModalError", "שם המוצר לא יכול להיות ריק");
    return;
  }
  const btn = $("invModalSave");
  btn.disabled = true;
  btn.textContent = "שומר...";
  try {
    if (name !== item.name) {
      const { data, error: error2 } = await sb.rpc("rename_inventory_item", { p_id: id, p_name: name });
      if (error2) throw error2;
      item.name = data.name;
    }
    const patch = { category, qty, max_order_qty, exposed };
    const { error } = await sb.from("inventory").update(patch).eq("id", id);
    if (error) throw error;
    Object.assign(item, patch);
    renderInvCategoryFilter();
    closeInventoryModal();
    renderInventory();
    renderPicker();
    toast("פרטי המוצר עודכנו ✓");
  } catch (err) {
    showError("invModalError", friendlyError(err));
  } finally {
    btn.disabled = false;
    btn.textContent = "שמור שינויים";
  }
}
async function persistOrder(ids, prevOrder) {
  try {
    const { error } = await sb.rpc("reorder_inventory", {
      p_warehouse: invWarehouse,
      p_ids: ids
    });
    if (error) {
      if (/could not find|does not exist|schema cache/i.test(String(error.message))) {
        throw new Error("כדי לסדר מחדש יש להריץ את migration_06 ב-Supabase");
      }
      throw error;
    }
    return true;
  } catch (err) {
    if (prevOrder) {
      inventory[invWarehouse] = prevOrder;
      renderInventory();
    }
    toast(friendlyError(err), true);
    return false;
  }
}
function applyLocalOrder(ids) {
  const byId = new Map((inventory[invWarehouse] || []).map((p) => [p.id, p]));
  inventory[invWarehouse] = ids.map((id) => byId.get(id)).filter(Boolean);
}
async function moveToTop(id) {
  const prev = [...inventory[invWarehouse] || []];
  const ids = [id, ...prev.filter((p) => p.id !== id).map((p) => p.id)];
  applyLocalOrder(ids);
  renderInventory();
  $("inventoryList").scrollIntoView({ behavior: "smooth", block: "start" });
  if (await persistOrder(ids, prev)) toast("הועבר לראש הרשימה ✓");
}
let drag = null;
let autoScrollTimer = null;
function stopAutoScroll() {
  if (autoScrollTimer) {
    cancelAnimationFrame(autoScrollTimer);
    autoScrollTimer = null;
  }
}
function runAutoScroll() {
  if (!drag) return stopAutoScroll();
  const margin = 90, max = 14;
  const y = drag.lastY;
  let dy = 0;
  if (y < margin) dy = -max * (1 - y / margin);
  else if (y > innerHeight - margin) dy = max * (1 - (innerHeight - y) / margin);
  if (dy) window.scrollBy(0, dy);
  autoScrollTimer = requestAnimationFrame(runAutoScroll);
}
function onDragStart(e) {
  const handle = e.target.closest(".inv-drag");
  if (!handle || e.button > 0) return;
  const row = handle.closest(".inv-row");
  if (!row) return;
  e.preventDefault();
  drag = {
    row,
    list: $("inventoryList"),
    grabY: e.clientY,
    lastY: e.clientY,
    moved: false,
    prev: [...inventory[invWarehouse] || []]
  };
  row.classList.add("dragging");
  document.body.classList.add("dragging-active");
  handle.setPointerCapture(e.pointerId);
  autoScrollTimer = requestAnimationFrame(runAutoScroll);
}
function onDragMove(e) {
  if (!drag) return;
  drag.lastY = e.clientY;
  drag.row.style.transform = "translateY(".concat(e.clientY - drag.grabY, "px)");
  const others = [...drag.list.querySelectorAll(".inv-row[data-inv]")].filter((r) => r !== drag.row);
  let ref = null;
  for (const r of others) {
    const b = r.getBoundingClientRect();
    if (e.clientY < b.top + b.height / 2) {
      ref = r;
      break;
    }
  }
  if (ref === drag.row.nextElementSibling) return;
  drag.list.insertBefore(drag.row, ref);
  drag.grabY = e.clientY;
  drag.row.style.transform = "";
  drag.moved = true;
}
async function onDragEnd() {
  if (!drag) return;
  const { row, list, moved, prev } = drag;
  row.style.transform = "";
  row.classList.remove("dragging");
  document.body.classList.remove("dragging-active");
  stopAutoScroll();
  drag = null;
  if (!moved) return;
  const ids = [...list.querySelectorAll(".inv-row[data-inv]")].map((r) => +r.dataset.inv);
  applyLocalOrder(ids);
  if (await persistOrder(ids, prev)) toast("הסדר נשמר ✓");
}
async function renameInvItem(id, newName, inputEl) {
  var _a;
  const item = WH_KEYS.flatMap((k) => inventory[k] || []).find((p) => p.id === id);
  const oldName = (_a = item == null ? void 0 : item.name) != null ? _a : "";
  const trimmed = (newName || "").trim();
  if (!trimmed) {
    inputEl.value = oldName;
    toast("שם המוצר לא יכול להיות ריק", true);
    return;
  }
  if (trimmed === oldName) {
    inputEl.value = oldName;
    return;
  }
  inputEl.disabled = true;
  try {
    const { data, error } = await sb.rpc("rename_inventory_item", { p_id: id, p_name: trimmed });
    if (error) {
      if (/could not find|does not exist|schema cache/i.test(String(error.message))) {
        throw new Error("כדי לשנות שמות יש להריץ את migration_05 ב-Supabase");
      }
      throw error;
    }
    if (item) item.name = data.name;
    inputEl.value = data.name;
    const n = data.pending_items_updated || 0;
    toast(n ? "השם עודכן — וגם ב-".concat(n, " פריטים בהזמנות ממתינות ✓") : "השם עודכן ✓");
  } catch (err) {
    inputEl.value = oldName;
    toast(friendlyError(err), true);
  } finally {
    inputEl.disabled = false;
  }
}
async function updateInvField(id, patch) {
  try {
    const { error } = await sb.from("inventory").update(patch).eq("id", id);
    if (error) throw error;
    const all = WH_KEYS.flatMap((k) => inventory[k] || []);
    Object.assign(all.find((p) => p.id === id) || {}, patch);
    toast("עודכן ✓");
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function receiveGoods() {
  const btn = $("rcSubmit");
  const p_warehouse = invWarehouse;
  const p_name = $("rcName").value.trim();
  const p_qty = parseInt($("rcQty").value, 10) || 0;
  const p_category = $("rcCategory").value.trim();
  const p_exposed = $("rcExposed").checked;
  if (!p_name) {
    toast("אנא הזן שם מוצר", true);
    return;
  }
  if (p_qty <= 0) {
    toast("אנא הזן כמות חיובית", true);
    return;
  }
  btn.disabled = true;
  btn.textContent = "קולט...";
  try {
    const { data, error } = await sb.rpc("receive_goods", { p_warehouse, p_name, p_qty, p_category, p_exposed });
    if (error) throw error;
    toast(data.created ? "נוצר מוצר חדש: ".concat(data.name) : 'נוסף למלאי — סה"כ '.concat(data.newStock));
    $("rcName").value = "";
    $("rcQty").value = "1";
    $("rcCategory").value = "";
    loadInventory();
  } catch (err) {
    toast(friendlyError(err), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "קלוט סחורה";
  }
}
let xlsxLib = null;
async function loadXLSX() {
  if (xlsxLib) return xlsxLib;
  xlsxLib = await import("https://esm.sh/xlsx@0.18.5?target=es2017");
  return xlsxLib;
}
async function exportInventory() {
  const btn = $("exportBtn");
  btn.disabled = true;
  btn.textContent = "מייצא...";
  try {
    const XLSX = await loadXLSX();
    const { data, error } = await sb.from("inventory").select("warehouse, name, qty, category, exposed").order("warehouse").order("name");
    if (error) throw error;
    const wb = XLSX.utils.book_new();
    WH_KEYS.forEach((wh) => {
      const sheetName = WAREHOUSES[wh].sheet;
      const rows = (data || []).filter((p) => p.warehouse === wh).map((p) => ({
        "פריט": p.name,
        "כמות": p.qty,
        "קטגוריה": p.category || "",
        "פעיל": p.exposed ? "כן" : "לא"
      }));
      const ws = XLSX.utils.json_to_sheet(rows, { header: ["פריט", "כמות", "קטגוריה", "פעיל"] });
      ws["!cols"] = [{ wch: 42 }, { wch: 9 }, { wch: 26 }, { wch: 8 }];
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });
    const d = /* @__PURE__ */ new Date();
    const stamp = "".concat(d.getFullYear(), "-").concat(String(d.getMonth() + 1).padStart(2, "0"), "-").concat(String(d.getDate()).padStart(2, "0"));
    XLSX.writeFile(wb, "מלאי ".concat(stamp, ".xlsx"));
    toast("הקובץ הורד ✓");
  } catch (err) {
    toast("שגיאה בייצוא: " + friendlyError(err), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "⬇ אקסל";
  }
}
async function loadUsers() {
  const el = $("usersList");
  el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    const { data, error } = await sb.from("profiles").select("id, email, full_name, initials, phone, role, is_guest, blocked_at, created_at").eq("is_guest", false).order("created_at", { ascending: false });
    if (error) throw error;
    if (!(data == null ? void 0 : data.length)) {
      el.innerHTML = '<div class="admin-empty">אין משתמשים רשומים</div>';
      return;
    }
    el.innerHTML = data.map((u) => {
      const isMain = (u.email || "").toLowerCase() === ADMIN_EMAIL;
      const details = [u.initials, u.phone].filter(Boolean).join(" · ");
      const blocked = Boolean(u.blocked_at);
      return '<div class="user-row '.concat(blocked ? "user-blocked" : "", '" data-user="').concat(u.id, '">\n        <div class="user-info">\n          <div class="user-email">').concat(esc(u.email || u.full_name || "—"), '</div>\n          <div class="user-sub">').concat(esc(details || "לא מילא פרטים"), "</div>\n        </div>\n        ").concat(isMain ? '<span class="order-status approved">מנהל ראשי</span>' : '<select class="role-select" data-act="user-action" data-current="'.concat(blocked ? "blocked" : u.role, '">\n               <option value="user" ').concat(!blocked && u.role !== "admin" ? "selected" : "", '>משתמש</option>\n               <option value="admin" ').concat(!blocked && u.role === "admin" ? "selected" : "", '>מנהל</option>\n               <option value="blocked" ').concat(blocked ? "selected" : "", '>חסום</option>\n               <option value="delete">מחק משתמש</option>\n             </select>'), "\n      </div>");
    }).join("");
  } catch (err) {
    el.innerHTML = '<div class="admin-empty">שגיאה: '.concat(esc(friendlyError(err)), "</div>");
  }
}
async function setRole(userId, role, selectEl) {
  try {
    const { error } = await sb.from("profiles").update({ role }).eq("id", userId);
    if (error) throw error;
    if (selectEl) selectEl.dataset.current = role;
    toast(role === "admin" ? "המשתמש הוגדר כמנהל ✓" : "ההרשאה שונתה למשתמש רגיל ✓");
  } catch (err) {
    toast(friendlyError(err), true);
    if (selectEl) selectEl.value = role === "admin" ? "user" : "admin";
  }
}
async function manageUser(userId, action, rowEl) {
  var _a;
  const label = ((_a = rowEl.querySelector(".user-email")) == null ? void 0 : _a.textContent) || "המשתמש";
  const isDelete = action === "delete";
  const isBlocked = rowEl.classList.contains("user-blocked");
  const prompt = isDelete ? "האם אתה בטוח שברצונך למחוק את המשתמש ".concat(label, "? לא ניתן לבטל פעולה זו.") : "".concat(isBlocked ? "לבטל את חסימת" : "לחסום את", " ").concat(label, "?");
  if (!confirm(prompt)) return;
  try {
    await invokeFn("manage-user", { user_id: userId, action: isDelete ? "delete" : isBlocked ? "unblock" : "block" });
    toast(isDelete ? "המשתמש נמחק" : isBlocked ? "החסימה בוטלה" : "המשתמש נחסם");
    loadUsers();
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function loadNotify() {
  const el = $("notifyList");
  el.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    const { data, error } = await sb.from("notify_emails").select("id, email, label, active").order("created_at");
    if (error) throw error;
    if (!(data == null ? void 0 : data.length)) {
      el.innerHTML = '<div class="admin-empty">לא הוגדרו כתובות — לא יישלחו התראות 🔕</div>';
      return;
    }
    el.innerHTML = '<div class="section-title" style="margin-top:6px">כתובות מוגדרות ('.concat(data.length, ")</div>") + data.map((n) => '\n        <div class="user-row" data-notify="'.concat(n.id, '">\n          <div class="user-info">\n            <div class="user-email">').concat(esc(n.email), '</div>\n            <div class="user-sub">').concat(esc(n.label || "")).concat(n.active ? "" : " · מושבת", '</div>\n          </div>\n          <label class="inv-exp"><input type="checkbox" ').concat(n.active ? "checked" : "", ' data-act="toggle"> פעיל</label>\n          <button class="cart-trash-btn" data-act="rm" title="מחק">🗑️</button>\n        </div>')).join("");
  } catch (err) {
    el.innerHTML = '<div class="admin-empty">שגיאה: '.concat(esc(friendlyError(err)), "</div>");
  }
}
async function addNotify() {
  const btn = $("nfAdd");
  const email = $("nfEmail").value.trim();
  const label = $("nfLabel").value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toast("כתובת מייל לא תקינה", true);
    return;
  }
  btn.disabled = true;
  btn.textContent = "מוסיף...";
  try {
    const { error } = await sb.from("notify_emails").insert({ email: email.toLowerCase(), label: label || null });
    if (error) throw error;
    $("nfEmail").value = "";
    $("nfLabel").value = "";
    toast("הכתובת נוספה ✓");
    loadNotify();
  } catch (err) {
    const m = String((err == null ? void 0 : err.message) || "");
    toast(/duplicate|unique/i.test(m) ? "הכתובת כבר קיימת ברשימה" : friendlyError(err), true);
  } finally {
    btn.disabled = false;
    btn.textContent = "הוסף כתובת";
  }
}
async function toggleNotify(id, active) {
  try {
    const { error } = await sb.from("notify_emails").update({ active }).eq("id", id);
    if (error) throw error;
    toast(active ? "הופעל ✓" : "הושבת");
    loadNotify();
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
async function testEmail() {
  const btn = $("nfTest");
  const box = $("nfTestResult");
  btn.disabled = true;
  btn.textContent = "בודק...";
  box.innerHTML = '<div class="loading"><div class="spinner"></div><div>שולח מייל בדיקה...</div></div>';
  const line = (label, val, good) => '<div class="inv-row"><span class="inv-name">'.concat(label, "</span>") + '<span style="font-weight:700;color:'.concat(good === null ? "var(--text)" : good ? "var(--success)" : "var(--accent)", '">') + "".concat(esc(val), "</span></div>");
  try {
    const data = await invokeFn("send-test-email", {});
    const d = data.diag || {};
    box.innerHTML = '<div class="order-card approved">\n      <div class="order-customer" style="color:var(--success)">✅ המייל נשלח בהצלחה</div>\n      <div class="order-sub" style="margin-bottom:8px">נשלח אל '.concat(esc(data.sent_to), " — בדוק בתיבה (וגם בספאם)</div>\n      ").concat(line("שולח", d.gmail_user, true), "\n    </div>");
    toast("מייל בדיקה נשלח ✉️");
  } catch (err) {
    let d = {}, hint = "", stage = "";
    try {
      const raw = err.payload || {};
      d = raw.diag || {};
      hint = raw.hint || "";
      stage = raw.stage || "";
    } catch {
    }
    box.innerHTML = '<div class="order-card" style="border-color:var(--accent)">\n      <div class="order-customer" style="color:var(--accent)">❌ שליחת המייל נכשלה</div>\n      <div class="order-sub" style="margin:6px 0 10px">'.concat(esc(err.message || ""), "</div>\n      ").concat(hint ? '<div class="cert-row" style="background:#fff3cd;color:#7a5b00">💡 '.concat(esc(hint), "</div>") : "", "\n      ").concat(stage ? line("נכשל בשלב", stage, false) : "", "\n      ").concat(d.gmail_user !== void 0 ? line("GMAIL_USER", d.gmail_user, d.gmail_user_valid) : "", "\n      ").concat(d.password_set !== void 0 ? line("סיסמה הוגדרה", d.password_set ? "כן" : "לא", !!d.password_set) : "", "\n      ").concat(d.password_length_after_cleanup !== void 0 ? line("אורך סיסמה", d.password_length_after_cleanup + " תווים (נדרש 16)", d.password_length_ok) : "", "\n      ").concat(d.password_had_spaces ? line("רווחים בסיסמה", "נמצאו — הוסרו אוטומטית", null) : "", "\n      ").concat(d.gmail_user_had_whitespace ? line("רווחים ב-GMAIL_USER", "נמצאו — הוסרו אוטומטית", null) : "", "\n    </div>");
    toast("בדיקת המייל נכשלה", true);
  } finally {
    btn.disabled = false;
    btn.textContent = "✉️ בדוק מייל";
  }
}
async function removeNotify(id, email) {
  if (!confirm("למחוק את ".concat(email, " מרשימת ההתראות?"))) return;
  try {
    const { error } = await sb.from("notify_emails").delete().eq("id", id);
    if (error) throw error;
    toast("הכתובת נמחקה");
    loadNotify();
  } catch (err) {
    toast(friendlyError(err), true);
  }
}
function initAdmin() {
  document.querySelectorAll(".admin-tab").forEach((t) => t.addEventListener("click", () => setTab(t.dataset.pane)));
  on("refreshDashboard", "click", loadDashboard);
  on("dashboardWarehouse", "change", renderDashboard);
  on("dashboardSearch", "input", renderDashboard);
  on("refreshOrders", "click", loadOrders);
  on("orderStageTabs", "click", (e) => {
    const btn = e.target.closest("[data-status]");
    if (!btn) return;
    orderStage = btn.dataset.status;
    renderOrderStage();
  });
  on("refreshInv", "click", loadInventory);
  on("refreshUsers", "click", loadUsers);
  on("exportBtn", "click", exportInventory);
  on("rcSubmit", "click", receiveGoods);
  on("newWhSubmit", "click", createWarehouse);
  on("newWhToggle", "click", () => {
    const p = $("newWhPanel");
    const open = p.style.display === "none";
    p.style.display = open ? "block" : "none";
    if (open) $("newWhLabel").focus();
  });
  on("receiveToggle", "click", () => {
    const p = $("receivePanel");
    const open = p.style.display === "none";
    p.style.display = open ? "block" : "none";
    if (open) $("rcName").focus();
  });
  on("invPickerGrid", "click", (e) => {
    const toggle = e.target.closest('[data-act="toggle-wh"]');
    if (toggle) return toggleWarehouse(toggle.closest(".inv-pick-card").dataset.wh);
    const card = e.target.closest(".inv-pick-card");
    if (card) openInvWarehouse(card.dataset.wh);
  });
  on("invBackBtn", "click", showInvPicker);
  on("invSearch", "input", renderInventory);
  on("invCategoryFilter", "change", renderInventory);
  on("editInvBtn", "click", () => {
    invEditMode = !invEditMode;
    const b = $("editInvBtn");
    b.classList.toggle("on", invEditMode);
    b.textContent = invEditMode ? "✓ סיום" : "✎ עריכה";
    renderInvHeader();
    renderInventory();
  });
  on("invDetailTitle", "change", (e) => {
    if (e.target.id === "invWhNameInput") renameWarehouse(e.target);
  });
  on("invDetailTitle", "keydown", (e) => {
    if (e.target.id !== "invWhNameInput") return;
    if (e.key === "Enter") {
      e.preventDefault();
      e.target.blur();
    }
    if (e.key === "Escape") {
      e.target.value = e.target.dataset.prev;
      e.target.blur();
    }
  });
  on("inventoryList", "click", (e) => {
    const btn = e.target.closest('[data-act="top"]');
    if (btn) {
      if (!btn.disabled) moveToTop(+btn.closest("[data-inv]").dataset.inv);
      return;
    }
    const row = e.target.closest(".inv-row[data-inv]");
    if (row && !invEditMode) openInventoryModal(+row.dataset.inv);
  });
  on("inventoryList", "keydown", (e) => {
    if (!invEditMode && (e.key === "Enter" || e.key === " ")) {
      const row = e.target.closest(".inv-row[data-inv]");
      if (row) {
        e.preventDefault();
        openInventoryModal(+row.dataset.inv);
      }
    }
  });
  on("invModalSave", "click", saveInventoryModal);
  on("invModalCancel", "click", closeInventoryModal);
  on("invModalClose", "click", closeInventoryModal);
  on("invItemModal", "click", (e) => {
    if (e.target === $("invItemModal")) closeInventoryModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("invItemModal").classList.contains("open")) closeInventoryModal();
  });
  on("inventoryList", "pointerdown", onDragStart);
  on("inventoryList", "pointermove", onDragMove);
  on("inventoryList", "pointerup", onDragEnd);
  on("inventoryList", "pointercancel", onDragEnd);
  on("inventoryList", "change", (e) => {
    const row = e.target.closest("[data-inv]");
    if (!row) return;
    const id = +row.dataset.inv;
    if (e.target.dataset.act === "qty") {
      const qty = Math.max(0, parseInt(e.target.value, 10) || 0);
      e.target.value = quantityValue(qty);
      updateInvField(id, { qty });
    } else if (e.target.dataset.act === "max") {
      const raw = e.target.value.trim();
      const max_order_qty = raw ? Math.max(1, parseInt(raw, 10) || 1) : null;
      e.target.value = max_order_qty || "";
      updateInvField(id, { max_order_qty });
    } else if (e.target.dataset.act === "exp") {
      updateInvField(id, { exposed: e.target.checked });
    } else if (e.target.dataset.act === "name") {
      renameInvItem(id, e.target.value, e.target);
    }
  });
  on("inventoryList", "keydown", (e) => {
    if (e.target.dataset.act !== "name") return;
    if (e.key === "Enter") {
      e.preventDefault();
      e.target.blur();
    }
    if (e.key === "Escape") {
      const id = +e.target.closest("[data-inv]").dataset.inv;
      const item = WH_KEYS.flatMap((k) => inventory[k] || []).find((p) => p.id === id);
      if (item) e.target.value = item.name;
      e.target.blur();
    }
  });
  on("usersList", "change", (e) => {
    if (e.target.dataset.act !== "user-action") return;
    const select = e.target;
    const row = select.closest("[data-user]");
    const value = select.value;
    if (value === "delete") {
      select.value = select.dataset.current;
      return manageUser(row.dataset.user, "delete", row);
    }
    if (value === "blocked") {
      select.value = select.dataset.current;
      return manageUser(row.dataset.user, "toggle-block", row);
    }
    if (select.dataset.current === "blocked") {
      select.value = select.dataset.current;
      return manageUser(row.dataset.user, "toggle-block", row);
    }
    setRole(row.dataset.user, value, select);
  });
  on("refreshNotify", "click", loadNotify);
  on("nfTest", "click", testEmail);
  on("nfAdd", "click", addNotify);
  on("nfEmail", "keydown", (e) => {
    if (e.key === "Enter") addNotify();
  });
  on("nfLabel", "keydown", (e) => {
    if (e.key === "Enter") addNotify();
  });
  on("notifyList", "change", (e) => {
    if (e.target.dataset.act !== "toggle") return;
    toggleNotify(+e.target.closest("[data-notify]").dataset.notify, e.target.checked);
  });
  on("notifyList", "click", (e) => {
    const btn = e.target.closest('[data-act="rm"]');
    if (!btn) return;
    const row = btn.closest("[data-notify]");
    removeNotify(+row.dataset.notify, row.querySelector(".user-email").textContent);
  });
  ["ordersList"].forEach((listId) => {
    on(listId, "click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const card = btn.closest("[data-order]");
      if (!card) return;
      const orderId = card.dataset.order;
      const act = btn.dataset.act;
      if (act === "toggle-order") {
        const details = card.querySelector(".order-details");
        const open = details.hidden;
        details.hidden = !open;
        card.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", String(open));
        return;
      }
      if (act === "approve") return approveOrder(orderId, card);
      if (act === "del") return deleteOrder(orderId);
      if (act === "collected") return markCollected(orderId);
      if (act === "return-pending") return returnOrderToPending(orderId, btn);
      if (act === "cert") return downloadCert(orderId);
      if (act === "save-note") return saveOrderNote(orderId, card);
      if (act === "add-item") return openAddItemModal(orderId);
      const row = btn.closest("[data-item]");
      if (!row) return;
      const itemId = +row.dataset.item;
      if (act === "inc") return changeItemQty(itemId, 1, row);
      if (act === "dec") return changeItemQty(itemId, -1, row);
    });
    on(listId, "dblclick", (e) => {
      if (e.target.closest("button, input, textarea, select")) return;
      const row = e.target.closest(".order-item-row");
      if (row) toggleItemFulfilled(row);
    });
    on(listId, "input", (e) => {
      if (e.target.dataset.act === "qty") updateOrderBalances();
    });
    on(listId, "change", (e) => {
      if (e.target.dataset.act !== "qty") return;
      const row = e.target.closest("[data-item]");
      if (!row) return;
      typeItemQty(+row.dataset.item, row, e.target);
    });
    on(listId, "keydown", (e) => {
      if (e.target.dataset.act === "toggle-order" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        e.target.click();
        return;
      }
      if (e.target.dataset.act !== "qty") return;
      if (e.key === "Enter") {
        e.preventDefault();
        e.target.blur();
      }
      if (e.key === "Escape") {
        e.target.value = quantityValue(e.target.dataset.prev);
        updateOrderBalances();
        e.target.blur();
      }
    });
    on(listId, "focusin", (e) => {
      if (e.target.dataset.act === "qty") e.target.select();
    });
  });
  on("addItemWarehouse", "change", loadAddItemChoices);
  on("addItemSearch", "input", renderAddItemChoices);
  on("addItemClose", "click", closeAddItemModal);
  on("addItemModal", "click", (e) => {
    if (e.target === $("addItemModal")) closeAddItemModal();
  });
  on("addItemList", "click", (e) => {
    const btn = e.target.closest('[data-act="confirm-add-item"]');
    if (btn) addItemToOrder(btn.closest(".add-item-row"));
  });
}
export {
  initAdmin,
  invokeFn,
  openAdmin
};
