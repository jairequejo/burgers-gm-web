import {
  db,
  result,
  rpc,
  productFromRow,
  loadShift,
  readCachedPublicConfig,
  publicConfig,
  updatePublicConfig,
  confirmTableRequest,
  rejectTableRequest,
  attendTableCall
} from "./database.js";
import { openProductEditor } from "./products.js";
import { exportSales } from "./sales-export.js";
import { categories as menuCategories } from "./catalog.js";
import { enqueueOfflineOp, flushOfflineQueue, getOfflineQueue, isNetworkFailure } from "./offline-queue.js";
import { syncAccessibilityWidget } from "./accessibility.js";
import { detectShiftEvents, createNotificationManager } from "./notifications.js";
import { buildTableMenuUrl, renderQrSvg, renderTableQrCardDataUrl } from "./qr-generator.js";
import { getCategoryMeta } from "./category-icons.js";

const SHIFT_CACHE_KEY = "burgers-gm-shift-cache-v1";
const OFFLINE_RPCS = new Set(["avanzar_pedido", "reportar_incidencia", "cobrar_pedido"]);
const OFFLINE_STATUS_MAP = {
  pendiente: "Pendiente",
  preparando: "En preparación",
  listo: "Listo",
  en_camino: "En camino",
  completado: "Completado",
  entregado: "Entregado",
  cancelado: "Cancelado"
};
let syncingQueue = false;
let hasShiftBaseline = false;
let prevSnapshot = null;
let shiftChannel = null;
let realtimeDebounceTimer = null;
let kitchenFilter = "Activos";
let activeOrdersFilter = "Todos";
function localDateISO(daysOffset = 0) {
  const today = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Lima",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const date = new Date(today + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+daysOffset);
  return date.toISOString().slice(0,10);
}
const roleCodes = {admin:"admin",mesero:"waiter",cocina:"cook",delivery:"delivery"};
let profile;
let busy = false;
function saveShiftCache(userId, snapshot) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SHIFT_CACHE_KEY, JSON.stringify({ userId, savedAt: Date.now(), snapshot }));
  } catch {}
}
function readShiftCache(userId) {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(SHIFT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.userId === userId ? parsed.snapshot : null;
  } catch {
    return null;
  }
}
function applyOfflineOpLocally(op) {
  if (!op || !op.rpcName) return;
  const args = op.args || {};
  if (op.rpcName === "registrar_pedido") {
    if (model.orders.some((o) => o.id === args.p_id)) {
      const existing = model.orders.find((o) => o.id === args.p_id);
      if (existing) existing.pendingSync = true;
      return;
    }
    const items = (args.p_items || []).map((line) => {
      const product = model.products.find((p) => p.id === line.producto);
      return {
        productId: line.producto,
        name: product?.name || line.producto,
        quantity: line.cantidad,
        note: line.observacion || "",
        price: product?.price ?? 0
      };
    });
    const createdAt = op.createdAt ? Date.parse(op.createdAt) : Date.now();
    const time = new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(createdAt));
    const channel = args.p_canal === "delivery" ? "Delivery" : args.p_canal === "recojo" ? "Para llevar" : (args.p_contacto?.mesa || "En tienda");
    model.orders.unshift({
      id: args.p_id,
      channel,
      status: "Pendiente",
      paid: false,
      createdAt,
      time,
      customer: args.p_contacto?.cliente || "Cliente mostrador",
      address: args.p_contacto?.direccion || "",
      items,
      product: items.map((i) => `${i.quantity}× ${i.name}`).join(", "),
      total: items.reduce((sum, i) => sum + i.quantity * (i.price ?? 0), 0),
      assignedDelivery: "",
      assignedId: null,
      pendingSync: true
    });
    return;
  }
  const order = model.orders.find((o) => o.id === args.p_pedido);
  if (op.rpcName === "avanzar_pedido" && order) {
    order.status = OFFLINE_STATUS_MAP[args.p_destino] || order.status;
    order.pendingSync = true;
  } else if (op.rpcName === "cobrar_pedido" && order) {
    order.paid = true;
    order.status = order.channel === "Delivery" ? "Entregado" : "Completado";
    order.pendingSync = true;
  } else if (op.rpcName === "reportar_incidencia") {
    const notice = {
      orderId: args.p_pedido,
      detail: args.p_detalle,
      createdAt: op.createdAt ? Date.parse(op.createdAt) : Date.now()
    };
    const targetList = model.currentRole === "cook" ? model.stockIncidents : model.deliveryIncidents;
    if (!targetList.some((n) => n.orderId === notice.orderId && n.detail === notice.detail)) {
      targetList.unshift(notice);
    }
    if (order) order.pendingSync = true;
  }
}
function applyQueuedOpsLocally() {
  const userId = profile?.usuario;
  for (const op of getOfflineQueue(undefined, userId)) {
    applyOfflineOpLocally(op);
  }
}
function updateSyncStatus() {
  const bar = document.getElementById("syncStatusBar");
  const text = document.getElementById("syncStatusText");
  const btn = document.getElementById("syncNowButton");
  if (!bar || !text || !btn) return;
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const pendingCount = profile?.usuario ? getOfflineQueue(undefined, profile.usuario).length : 0;
  if (!offline && pendingCount === 0) {
    bar.classList.add("d-none");
    return;
  }
  bar.classList.remove("d-none");
  if (offline && pendingCount > 0) {
    text.textContent = `Sin conexión · ${pendingCount} pendiente(s)`;
    text.className = "badge text-bg-danger";
  } else if (offline) {
    text.textContent = "Sin conexión";
    text.className = "badge text-bg-danger";
  } else {
    text.textContent = `${pendingCount} pendiente(s) de Wi-Fi`;
    text.className = "badge text-bg-warning";
  }
  btn.classList.toggle("d-none", pendingCount === 0);
  btn.disabled = offline || syncingQueue;
}
async function syncOfflineQueue({ silent = false } = {}) {
  const userId = profile?.usuario;
  if (!model.sessionActive || !userId || syncingQueue) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    updateSyncStatus();
    return;
  }
  if (getOfflineQueue(undefined, userId).length === 0) {
    updateSyncStatus();
    return;
  }
  syncingQueue = true;
  updateSyncStatus();
  try {
    const outcome = await flushOfflineQueue((op) => rpc(op.rpcName, op.args), { userId });
    if (outcome.synced > 0) {
      await refresh({ notifyOffline: false });
      if (!shouldPauseDomRender()) renderPage();
      showToast(`${outcome.synced} operación(es) sincronizada(s) con Supabase`, "success");
    }
    if (outcome.failed.length > 0 && !silent) {
      showToast(outcome.failed[0].error?.message || "No se pudieron sincronizar algunas operaciones.", "warning");
    }
    if (outcome.stoppedByNetwork && !silent) {
      showToast("No se pudo conectar con Supabase. Se reintentará al volver el Wi-Fi.", "warning");
    }
  } finally {
    syncingQueue = false;
    updateSyncStatus();
  }
}
function cloneShiftItem(item) {
  return item && typeof item === "object" ? { ...item } : item;
}
function captureShiftBaseline() {
  const visibleOrders = model.currentRole === "delivery" ? getVisibleOrders() : model.orders;
  return {
    checkedAt: Date.now(),
    orders: (visibleOrders || []).map((order) => ({
      ...order,
      items: Array.isArray(order.items) ? order.items.map(cloneShiftItem) : []
    })),
    stockIncidents: (model.stockIncidents || []).map(cloneShiftItem),
    deliveryIncidents: (model.deliveryIncidents || []).map(cloneShiftItem),
    inventory: (model.inventory || []).map(cloneShiftItem),
    tableRequests: (model.tableRequests || []).map(cloneShiftItem),
    tableCalls: (model.tableCalls || []).map(cloneShiftItem)
  };
}
function syncPersistentAlarm() {
  if (!model.sessionActive || !model.currentRole) {
    notifications.setPersistentAlarmActive(false);
    return;
  }
  if (model.currentRole === "waiter" || model.currentRole === "admin") {
    const pendingReqs = (model.tableRequests || []).filter((r) => r.estado === "esperando_mesero");
    const pendingCalls = (model.tableCalls || []).filter((c) => c.estado === "pendiente");
    const tokens = [
      ...pendingReqs.map((r) => `req:${r.id}`),
      ...pendingCalls.map((c) => `call:${c.id}`)
    ].sort();
    if (tokens.length > 0) {
      const kind = pendingCalls.length && !pendingReqs.length ? "urgent_table_call" : "urgent_table_order";
      notifications.setPersistentAlarmActive(true, kind, tokens.join("|"));
    } else {
      notifications.setPersistentAlarmActive(false);
    }
    return;
  }
  if (model.currentRole === "cook") {
    const pendingOrders = getVisibleOrders().filter((o) => o.status === "Pendiente");
    const tokens = pendingOrders.map((o) => `ord:${o.id}`).sort();
    if (tokens.length > 0) {
      notifications.setPersistentAlarmActive(true, "urgent_kitchen_order", tokens.join("|"));
    } else {
      notifications.setPersistentAlarmActive(false);
    }
    return;
  }
  notifications.setPersistentAlarmActive(false);
}
function processShiftNotifications() {
  if (!model.sessionActive || !model.currentRole) return;
  const currentBaseline = captureShiftBaseline();
  if (!hasShiftBaseline || !prevSnapshot) {
    prevSnapshot = currentBaseline;
    hasShiftBaseline = true;
    syncPersistentAlarm();
    return;
  }
  const events = detectShiftEvents(prevSnapshot, currentBaseline, model.currentRole, currentBaseline.checkedAt, kitchenWaitLimitMinutes);
  prevSnapshot = currentBaseline;
  if (events.length) {
    const added = notifications.push(events);
    for (const ev of added.slice(0, 2)) {
      const toastType = ev.kind === "ready" ? "success" : ev.kind === "warning" || String(ev.kind).startsWith("urgent_") ? "warning" : "info";
      showToast(`${ev.title}: ${ev.message}`, toastType);
    }
  }
  syncPersistentAlarm();
}
async function refresh({ notifyOffline = true } = {}) {
  const current = profile;
  const today = localDateISO();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    const cached = readShiftCache(current.usuario);
    if (cached) {
      if (current !== profile) return;
      Object.assign(model, cached);
      applyQueuedOpsLocally();
      updateSyncStatus();
      processShiftNotifications();
      if (notifyOffline) showToast("Modo sin conexión: mostrando datos guardados del turno.", "warning");
      return;
    }
    throw new Error("Sin conexión y sin datos guardados del turno.");
  }
  try {
    const [snapshot, todaySales, freshPublicCfg] = await Promise.all([
      loadShift(current, model.salesFilter),
      current.rol === "admin" ? rpc("ventas_intervalo", { desde: today, hasta: today }) : [],
      publicConfig().catch(() => null)
    ]);
    snapshot.todaySales = todaySales;
    if (current !== profile) return;
    if (freshPublicCfg) {
      model.publicConfig = freshPublicCfg;
      syncAccessibilityWidget(Boolean(freshPublicCfg.showAccessibility));
    } else if (snapshot.tableCount != null) {
      model.publicConfig = { ...(model.publicConfig || {}), tableCount: snapshot.tableCount };
    }
    saveShiftCache(current.usuario, snapshot);
    Object.assign(model, snapshot);
    if (!Array.isArray(model.tableRequests)) model.tableRequests = [];
    if (!Array.isArray(model.tableCalls)) model.tableCalls = [];
    applyQueuedOpsLocally();
    updateSyncStatus();
    processShiftNotifications();
  } catch (error) {
    if (isNetworkFailure(error)) {
      const cached = readShiftCache(current.usuario);
      if (cached) {
        if (current !== profile) return;
        Object.assign(model, cached);
        applyQueuedOpsLocally();
        updateSyncStatus();
        processShiftNotifications();
        if (notifyOffline) showToast("Modo sin conexión: mostrando datos guardados del turno.", "warning");
        return;
      }
    }
    throw error;
  }
}
function showInlineError(element, message) {
  if (!element) return;
  element.textContent = message;
  element.classList.remove("d-none");
}
function clearInlineError(element) {
  if (!element) return;
  element.textContent = "";
  element.classList.add("d-none");
}
function isValidCustomerName(value) {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  const letters = (name.match(/\p{L}/gu) || []).length;
  return letters >= 2 && /^[\p{L}\s.'-]+$/u.test(name);
}
function getTableCount() {
  const count = Number(model.publicConfig?.tableCount);
  return Number.isFinite(count) && count >= 1 && count <= 50 ? Math.trunc(count) : 10;
}
function normalizeOrderChannel(channel) {
  if (!channel || channel === "En tienda") return "Salón - Mesa 01";
  const mesaMatch = String(channel).trim().match(/^(?:Sal[oó]n\s*-\s*)?Mesa\s+0*(\d+)$/i);
  if (mesaMatch) {
    const num = Number(mesaMatch[1]);
    if (num >= 1 && num <= getTableCount()) return `Salón - Mesa ${String(num).padStart(2, "0")}`;
  }
  return String(channel).trim();
}
async function operation(task, onError) {
  if (busy) {
    showToast("Espera un momento, hay una operación en curso.", "warning");
    return;
  }
  busy = true;
  document.body.style.cursor = "progress";
  try { await task(); }
  catch (error) {
    if (onError) onError(error);
    else showToast(error.message,"warning");
  }
  finally {
    busy = false;
    document.body.style.cursor = "";
  }
}
function queueOfflineCommit(name, args, done) {
  const userId = profile?.usuario;
  const id = name === "reportar_incidencia"
    ? `${args.p_pedido}:${Date.now()}:${crypto.randomUUID()}`
    : `${args.p_pedido}:${args.p_destino || args.p_medio || name}`;
  const op = { id, rpcName: name, args, summary: name, userId };
  enqueueOfflineOp(op, undefined, userId);
  applyOfflineOpLocally(op);
  done?.();
  renderPage();
  updateSyncStatus();
  showToast("Sin Wi-Fi: cambio guardado localmente (pendiente de sincronizar).", "warning");
}
async function commit(name,args,done,onError) {
  await operation(async () => {
    if (OFFLINE_RPCS.has(name) && typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOfflineCommit(name, args, done);
      return;
    }
    try {
      await rpc(name,args);
      done?.();
      await refresh();
      renderPage();
      showToast("Cambios guardados.");
    } catch (error) {
      if (OFFLINE_RPCS.has(name) && isNetworkFailure(error)) {
        queueOfflineCommit(name, args, done);
        return;
      }
      throw error;
    }
  }, onError);
}
const model = {
  currentRole: null,
  currentPage: "dashboard",
  sessionActive: false,
  currentIncidentOrderId: null,
  orderSearch: "",
  orderStatusFilter: "",
  activeOrdersSearch: "",
  inventorySearch: "",
  stockIncidents: [],
  deliveryIncidents: [],
  purchaseOrders: [],
  receipts: [],
  tableRequests: [],
  tableCalls: [],
  salesFilter: { startDate: localDateISO(-6), endDate: localDateISO() },
  comanda: {
    items: [],
    category: "Todas",
    search: "",
    channel: "Salón - Mesa 01",
    customer: "",
    address: "",
    editingOrderId: null,
    confirmingRequestId: null
  },
  roles: {
    admin: { label: "Administrador", pages: ["dashboard", "orders", "tables", "products", "inventory", "sales", "users", "reports"], canCreateOrders: true },
    waiter: { label: "Mesero", pages: ["dashboard", "orders"], canCreateOrders: true },
    cook: { label: "Cocinero", pages: ["dashboard", "orders"], navigationLabels: { orders: "Monitor de cocina" } },
    delivery: { label: "Delivery", pages: ["dashboard", "orders"], orderChannel: "Delivery", navigationLabels: { orders: "Mis entregas" } }
  },
  navigation: [
    { id: "dashboard", label: "Panel principal", icon: "bi-grid-1x2" },
    { id: "orders", label: "Pedidos", icon: "bi-receipt", count: 3 },
    { id: "tables", label: "Mesas y QR", icon: "bi-qr-code" },
    { id: "products", label: "Productos", icon: "bi-egg-fried" },
    { id: "inventory", label: "Inventario", icon: "bi-box-seam" },
    { id: "sales", label: "Ventas", icon: "bi-cash-coin" },
    { id: "users", label: "Usuarios", icon: "bi-people" },
    { id: "reports", label: "Reportes", icon: "bi-bar-chart-line" }
  ],
  products: [], orders: [], inventory: [], sales: [], users: [],
  publicConfig: readCachedPublicConfig()
};



const pageDetails = {
  orders: { title: "Gestión de pedidos", subtitle: "Registra y da seguimiento a los pedidos de tu sucursal." },
  tables: { title: "Mesas y QR", subtitle: "Configura la cantidad de mesas del salón e imprime los códigos QR." },
  products: { title: "Productos", subtitle: "Administra el menú y los productos disponibles." },
  inventory: { title: "Inventario", subtitle: "Controla tus insumos y revisa alertas de stock." },
  sales: { title: "Ventas", subtitle: "Consulta las ventas y comprobantes emitidos." },
  users: { title: "Usuarios", subtitle: "Gestiona los accesos del equipo de BURGER'S G&M." },
  reports: { title: "Reportes", subtitle: "Revisa el rendimiento de tu negocio." }
};

const money = (amount) => amount == null ? "Por confirmar" : `S/ ${Number(amount).toFixed(2)}`;
const icon = (name, extra = "") => `<i class="bi ${name}${extra ? ` ${extra}` : ""}" aria-hidden="true"></i>`;
const safe = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const role = () => model.roles[model.currentRole];

const stations = {
  admin: { area: "Administración", title: "Resumen del turno", action: "Nuevo pedido", glyph: "bi-plus-lg" },
  waiter: { area: "Salón", title: "Servicio de salón", action: "Tomar pedido", glyph: "bi-receipt" },
  cook: { area: "Cocina", title: "Turno de cocina", action: "Abrir monitor", glyph: "bi-fire" },
  delivery: { area: "Reparto", title: "Turno de reparto", action: "Ver mis entregas", glyph: "bi-geo-alt" }
};
const railGroups = [
  ["Turno", ["dashboard", "orders"]],
  ["Gestión del local", ["tables", "products", "inventory", "users"]],
  ["Resultados", ["sales", "reports"]]
];

const railToggle = document.getElementById("railToggle");
function setRailCompact(compact) {
  document.getElementById("appShell").classList.toggle("compact-rail", compact);
  railToggle.setAttribute("aria-expanded", String(!compact));
  railToggle.title = compact ? "Ampliar menú lateral" : "Contraer menú lateral";
  railToggle.setAttribute("aria-label", railToggle.title);
}
let compactPreference = false;
try { compactPreference = localStorage.getItem("gm.compactRail") === "true"; } catch {}
setRailCompact(compactPreference);
railToggle.addEventListener("click", () => {
  const compact = railToggle.getAttribute("aria-expanded") === "true";
  setRailCompact(compact);
  try { localStorage.setItem("gm.compactRail", String(compact)); } catch {}
});

function renderNavigation() {
  const area = stations[model.currentRole].area;
  const labels = { dashboard: "Inicio", products: "Carta", users: "Equipo", ...role().navigationLabels };
  const allowed = model.navigation.filter(item => role().pages.includes(item.id));
  const activeOrders = getVisibleOrders().filter(order => queueGroups.Todos.includes(order.status) &&
    (model.currentRole !== "cook" || order.status !== "En camino")).length;
  const groups = railGroups.map(([group, ids]) => {
    const items = ids.map(id => allowed.find(item => item.id === id)).filter(Boolean);
    if (!items.length) return "";
    return `<div class="rail-group"><h2>${group}</h2>${items.map(item => {
      const label = labels[item.id] || item.label;
      const current = model.currentPage === item.id;
      return `<a class="rail-link" href="#" data-page="${item.id}" title="${label}" aria-label="${label}" ${current ? 'aria-current="page"' : ""}>
        ${icon(item.icon)}<span>${label}</span>${item.id === "orders" ? `<small>${activeOrders}</small>` : ""}</a>`;
    }).join("")}</div>`;
  }).join("");
  for (const id of ["desktopNavigation", "mobileNavigation"]) document.getElementById(id).innerHTML = groups;
  document.getElementById("workspaceArea").textContent = area;
  document.getElementById("workspacePage").textContent = labels[model.currentPage] || allowed.find(item => item.id === model.currentPage).label;
  document.getElementById("activeUser").textContent = role().user;
  document.querySelector(".avatar").textContent = role().initials;
  document.getElementById("activeRole").textContent = role().label;
}

function stationHeader() {
  const station = stations[model.currentRole];
  const date = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return `<header class="station-head station-${model.currentRole}"><div class="station-copy">
    <p>${icon("bi-calendar3")} ${safe(date.charAt(0).toUpperCase() + date.slice(1))}</p><h1>${station.title}</h1>
    <button type="button" class="station-action" data-page="orders">${icon(station.glyph)} ${station.action}</button>
    </div><div class="station-photo" aria-hidden="true"></div></header>`;
}

function pageHeader(title, subtitle, action = "") {
  return `<div class="page-heading d-flex flex-wrap justify-content-between align-items-start gap-3">
    <div><h1>${title}</h1><p>${subtitle}</p></div>${action}
  </div>`;
}

function statCard(label, value, iconName, color, note) {
  return `<div class="col-6 col-xl-3"><div class="card border-0 shadow-sm stat-card h-100"><div class="card-body">
    <div class="d-flex justify-content-between align-items-start gap-2"><span class="stat-label">${label}</span><span class="stat-icon flex-shrink-0 ${color}">${icon(iconName)}</span></div>
    <div class="stat-value">${value}</div><span class="trend-up">${note}</span>
  </div></div></div>`;
}

function statusPill(status, pendingSync = false) {
  const classes = { "Pendiente": "status-pending", "En preparación": "status-progress", "Listo": "status-ready", "En camino": "status-progress", "Entregado": "status-completed", "Completado": "status-completed", "Cancelado": "status-cancelled" };
  const syncBadge = pendingSync ? ` <span class="badge bg-warning text-dark ms-1 pending-sync-badge">Pendiente de Wi-Fi</span>` : "";
  return `<span class="status-pill ${classes[status] || "status-completed"}">${safe(status)}</span>${syncBadge}`;
}

function orderRows(orders) {
  if (!orders.length) return `<tr><td colspan="6"><div class="empty-state">${icon("bi-inbox")}No hay pedidos que coincidan con los filtros.</div></td></tr>`;
  return orders.map((order, idx) => `<tr>
    <td class="fw-semibold">${safe(formatOrderCode(order.id, idx))}</td><td>${safe(order.customer)}<div class="text-secondary small">${safe(order.channel)}</div></td>
    <td>${safe(order.product)}</td><td>${safe(order.time)}</td><td>${statusPill(order.status, order.pendingSync)}</td>
    <td class="text-end fw-semibold">${money(order.total)}</td>
  </tr>`).join("");
}

function getVisibleOrders() {
  if (model.currentRole === "delivery") {
    return model.orders.filter(
      (order) =>
        order.channel === "Delivery" &&
        (!order.assignedId || order.assignedId === profile.usuario) &&
        ["Listo", "En camino", "Entregado"].includes(order.status)
    );
  }
  return model.orders.filter((order) => !role().orderChannel || order.channel === role().orderChannel);
}
const queueGroups = {
  Todos: ["Pendiente", "En preparación", "Listo", "En camino"],
  Cocina: ["Pendiente", "En preparación"],
  Despacho: ["Listo", "En camino"]
};
const paymentMethods = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
let queueFilter = "Todos";

function formatOrderCode(id, idx = 0) {
  const clean = String(id || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length >= 5) {
    return `PED-${clean.slice(-5)}`;
  }
  return `PED-${String(idx + 1).padStart(4, "0")}`;
}

function formatCustomerName(customer) {
  const name = String(customer || "").trim();
  if (!name || name.toLowerCase() === "cliente mostrador") {
    return "Cliente";
  }
  return name;
}

function queueContent() {
  const orders = model.orders.filter(order => queueGroups[queueFilter].includes(order.status));
  return orders.map((order, idx) => `<details class="queue-order" data-order-id="${safe(order.id)}">
    <summary><span><b>${safe(formatOrderCode(order.id, idx))}</b><small>${safe(order.channel)} · ${safe(formatCustomerName(order.customer))}</small></span>
    ${statusPill(order.status, order.pendingSync)}${icon("bi-chevron-down")}</summary>
    <div class="queue-detail"><p>${safe(order.product)}</p><p>${money(order.total)} · ${safe(order.time)}</p>
    ${order.assignedDelivery ? `<p>Repartidor: ${safe(order.assignedDelivery)}</p>` : ""}
    ${order.items?.filter(i => i.note).map(i => `<p>${safe(i.name)} · ${safe(i.note)}</p>`).join("") || ""}
    ${order.channel==="Delivery" && order.status!=="En camino" ? `<label class="form-label">Asignar repartidor
      <select class="form-select" data-dispatch="${safe(order.id)}"><option value="">Selecciona al repartidor</option>
        ${model.users.filter(u=>u.activo && u.rol==="delivery").map(u=>`<option value="${safe(u.usuario)}" ${u.usuario===order.assignedId?"selected":""}>${safe(u.nombre)}</option>`).join("")}</select></label>` : ""}
    ${collectionButton(order)}</div></details>`).join("") || '<p class="queue-empty">No quedan pedidos en esta etapa.</p>';
}

function collectionButton(order) {
  if (!["admin", "waiter"].includes(model.currentRole) || order.channel === "Delivery" || order.status !== "Listo" || order.paid) return "";
  return `<button type="button" class="btn btn-primary btn-sm" data-collect="${safe(order.id)}">Registrar cobro</button>`;
}

function updateAccessibilityToggleLabel(enabled) {
  const statusEl = document.getElementById("accessibilityWidgetStatus");
  if (statusEl) {
    statusEl.textContent = enabled ? "Activado" : "Desactivado (predeterminado)";
  }
}

function dashboardView() {
  if (model.currentRole !== "admin") return staffDashboardView();
  const sales = model.todaySales || [];
  const critical = model.inventory.filter(i => i.stock <= i.minimum);
  const incidents = [...model.stockIncidents.map(i => ({...i, area: "Cocina"})),
    ...model.deliveryIncidents.map(i => ({...i, area: "Delivery"}))].sort((a,b) => b.createdAt - a.createdAt);
  const a11yEnabled = Boolean(model.publicConfig?.showAccessibility);
  const figures = [
    ["Caja de hoy", money(sales.reduce((total,sale) => total + sale.total, 0)), "sales", "bi-wallet2"],
    ["Pedidos activos", model.orders.filter(o => queueGroups.Todos.includes(o.status)).length, "orders", "bi-receipt"],
    ["Insumos por reponer", critical.length, "inventory", "bi-box-seam"]
  ];
  const byChannel = new Map();
  for (const sale of sales) byChannel.set(sale.channel, (byChannel.get(sale.channel) || 0) + sale.total);
  const totalSales = sales.reduce((sum, sale) => sum + sale.total, 0);
  return `${stationHeader()}
    <div class="shift-figures">${figures.map(([label,value,page,glyph]) => `<button data-page="${page}" class="figure-tile">
      <i class="figure-mark bi ${glyph}" aria-hidden="true"></i><span>${label}</span><strong>${value}</strong>${icon("bi-arrow-up-right", "figure-arrow")}</button>`).join("")}</div>
    <div class="shift-work"><section class="work-panel"><h2>Seguimiento de pedidos</h2>
      <div class="queue-filters" role="group" aria-label="Filtrar pedidos por etapa">${Object.keys(queueGroups).map(k =>
        `<button data-queue="${k}" aria-pressed="${queueFilter === k}">${k}</button>`).join("")}</div>
      <div id="shiftQueue">${queueContent()}</div></section>
      <div class="shift-side"><section class="work-panel"><h2>Caja por canal</h2>
        ${Array.from(byChannel, ([channel, value]) => `<div class="channel-row"><span>${safe(channel)}</span><b>${money(value)}</b>
        <meter min="0" max="${totalSales || 1}" value="${value}" aria-label="${safe(channel)}"></meter></div>`).join("") || "<p>Aún no se registraron ventas hoy.</p>"}</section>
        <section class="work-panel"><h2>Reposición de insumos</h2>
        ${critical.map(i => `<div class="stock-line"><b>${safe(i.name)}</b><span>${i.stock} / mín. ${i.minimum} ${safe(i.unit)}</span></div>`).join("") || "<p>Todos los insumos están sobre el mínimo.</p>"}
        <button class="text-action" data-page="inventory">Ir a abastecimiento ${icon("bi-arrow-right")}</button></section>
        <section class="work-panel"><h2>Incidencias del equipo</h2>
        ${incidents.map((i, idx) => `<div class="shift-incident"><b>${safe(i.area)} · ${safe(formatOrderCode(i.orderId, idx))}</b><p>${safe([i.ingredient, i.level, i.detail].filter(Boolean).join(" · "))}</p></div>`).join("") || "<p>Cocina y delivery aún no han reportado incidencias.</p>"}</section>
        <section class="work-panel public-settings-panel"><h2>Ajustes de la web pública</h2>
          <div class="form-check form-switch public-setting-switch">
            <input class="form-check-input" type="checkbox" role="switch" id="toggleAccessibilityWidget" ${a11yEnabled ? "checked" : ""}>
            <label class="form-check-label" for="toggleAccessibilityWidget">
              <span class="d-block fw-semibold">Botón flotante de accesibilidad en carta y portal</span>
              <small id="accessibilityWidgetStatus" class="text-secondary">${a11yEnabled ? "Activado" : "Desactivado (predeterminado)"}</small>
            </label>
          </div>
        </section></div></div>`;
}

const shiftStages = {
  waiter: [["Pendiente", "Por atender"], ["En preparación", "En cocina"], ["Listo", "Por despachar"]],
  cook: [["Pendiente", "Por preparar"], ["En preparación", "En preparación"], ["Demorados", "Demorados ≥15m"], ["Listo", "Listos"]],
  delivery: [["Listo", "Por recoger"], ["En camino", "En camino"], ["Entregado", "Entregados"]]
};
let stageFilter = "";

function readyOrdersBanner() {
  if (!["waiter", "admin"].includes(model.currentRole)) return "";
  const ready = getVisibleOrders().filter((order) => order.status === "Listo" && order.channel !== "Delivery" && !order.paid);
  if (!ready.length) return "";
  return `<section class="ready-orders-banner mb-4" aria-label="Pedidos listos para entregar o cobrar">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
      <div class="d-flex align-items-center gap-2">
        <span class="ready-banner-icon">${icon("bi-bell-fill")}</span>
        <div>
          <h2 class="h6 fw-bold mb-0">Listos para entregar / cobrar</h2>
          <div class="small text-secondary">${ready.length} ${ready.length === 1 ? "pedido listo" : "pedidos listos"} en barra</div>
        </div>
      </div>
    </div>
    <div class="ready-orders-list">
      ${ready.map((order, idx) => `<div class="ready-order-chip">
        <div class="ready-order-meta">
          <strong>${safe(formatOrderCode(order.id, idx))}</strong>
          <span>${safe(order.channel)} · ${safe(formatCustomerName(order.customer))}</span>
          <small class="fw-semibold text-danger">${money(order.total)}</small>
        </div>
        <button type="button" class="btn btn-primary btn-sm touch-action-btn" data-collect="${safe(order.id)}">Registrar cobro</button>
      </div>`).join("")}
    </div>
  </section>`;
}

function cookDashboardOrders(visible) {
  const active = visible.filter((order) => ["Pendiente", "En preparación", "Listo"].includes(order.status));
  const filtered = active.filter((order) => {
    if (!stageFilter) return true;
    if (stageFilter === "Demorados") {
      return ["Pendiente", "En preparación"].includes(order.status) && kitchenWaitMinutes(order) >= kitchenWaitLimitMinutes;
    }
    return order.status === stageFilter;
  });
  const priority = { "Pendiente": 0, "En preparación": 1, "Listo": 2 };
  filtered.sort((a, b) => (priority[a.status] ?? 9) - (priority[b.status] ?? 9) || Number(a.createdAt || 0) - Number(b.createdAt || 0));
  return filtered;
}

function formatTableReqItems(req) {
  const items = Array.isArray(req?.items) ? req.items : [];
  if (!items.length) return "Sin detalle";
  return items
    .map((item) => {
      const qty = Number(item.cantidad ?? item.quantity) || 1;
      const name = item.nombre || item.name || model.products.find((p) => p.id === (item.producto || item.productId))?.name || item.producto || "Producto";
      const note = item.observacion || item.note;
      return `${qty}× ${name}${note ? ` (${note})` : ""}`;
    })
    .join(", ");
}

function tableLabelFromChannelOrNum(item) {
  if (item?.mesa_label) return item.mesa_label;
  if (item?.mesa != null) return `Salón - Mesa ${String(item.mesa).padStart(2, "0")}`;
  return "Salón - Mesa 01";
}

function tableRequestsTray() {
  if (!["waiter", "admin"].includes(model.currentRole)) return "";
  const pendingReqs = (model.tableRequests || []).filter((r) => r.estado === "esperando_mesero");
  const pendingCalls = (model.tableCalls || []).filter((c) => c.estado === "pendiente");
  if (!pendingReqs.length && !pendingCalls.length) {
    return "";
  }
  return `<section class="card border-0 shadow-sm mb-4 table-requests-tray table-requests-has-items" aria-label="Pedidos QR de mesas y llamados">
    <div class="card-body">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="d-flex align-items-center gap-2">
          <span class="tray-pulse-dot" aria-hidden="true"></span>
          <div>
            <h2 class="panel-title mb-0">Pedidos QR de Mesas y Llamados</h2>
            <div class="small text-secondary">${pendingReqs.length} pedido(s) QR · ${pendingCalls.length} llamado(s)</div>
          </div>
        </div>
      </div>
      <div class="table-requests-grid">
        ${pendingReqs.map((req) => `<article class="table-request-card table-request-order">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span class="badge text-bg-danger">${safe(tableLabelFromChannelOrNum(req))}</span>
              ${req.cliente ? `<strong class="ms-2 small">${safe(req.cliente)}</strong>` : ""}
            </div>
            <strong class="text-danger">${money(req.total)}</strong>
          </div>
          <p class="small mb-2">${safe(formatTableReqItems(req))}</p>
          ${req.nota ? `<p class="small text-secondary mb-2">${icon("bi-chat-left-text", "me-1")}${safe(req.nota)}</p>` : ""}
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary btn-sm touch-action-btn" data-confirm-table-request="${safe(req.id)}">${icon("bi-check2-circle", "me-1")}Confirmar y Enviar a Cocina</button>
            <button type="button" class="btn btn-outline-secondary btn-sm touch-action-btn" data-edit-table-request="${safe(req.id)}">${icon("bi-pencil", "me-1")}Editar en comanda</button>
            <button type="button" class="btn btn-outline-danger btn-sm touch-action-btn" data-reject-table-request="${safe(req.id)}">Descartar</button>
          </div>
        </article>`).join("")}
        ${pendingCalls.map((call) => `<article class="table-request-card table-request-call">
          <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
            <div>
              <span class="badge text-bg-warning text-dark">${icon("bi-bell-fill", "me-1")}${safe(tableLabelFromChannelOrNum(call))}</span>
              <div class="small fw-semibold mt-1">${safe(call.motivo || "Atención en mesa")}</div>
            </div>
            <small class="text-secondary">${safe(formatAlertTime(call.creado_en))}</small>
          </div>
          <button type="button" class="btn btn-success btn-sm touch-action-btn" data-attend-table-call="${safe(call.id)}">${icon("bi-check-lg", "me-1")}Atendido</button>
        </article>`).join("")}
      </div>
    </div>
  </section>`;
}

function renderUrgentAlertBanner() {
  const banner = document.getElementById("urgentAlertBanner");
  if (!banner) return;
  if (!model.sessionActive || !model.currentRole) {
    banner.classList.add("d-none");
    banner.replaceChildren();
    return;
  }

  const alarmState = notifications.getState();
  const showSilenceBtn = alarmState.alarmActive && !alarmState.alarmSilenced && alarmState.soundEnabled;
  const silenceControl = showSilenceBtn
    ? `<button type="button" class="btn btn-light btn-sm fw-bold touch-action-btn" id="silenceAlarmButton">${icon("bi-volume-mute-fill", "me-1")}Silenciar timbre</button>`
    : alarmState.alarmActive
      ? '<span class="badge text-bg-dark">Timbre silenciado</span>'
      : "";

  if (model.currentRole === "waiter" || model.currentRole === "admin") {
    const pendingReqs = (model.tableRequests || []).filter((r) => r.estado === "esperando_mesero");
    const pendingCalls = (model.tableCalls || []).filter((c) => c.estado === "pendiente");
    if (!pendingReqs.length && !pendingCalls.length) {
      banner.classList.add("d-none");
      banner.replaceChildren();
      return;
    }
    banner.classList.remove("d-none");
    banner.innerHTML = `<div class="urgent-banner-inner urgent-banner-waiter">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <div class="d-flex align-items-center gap-2">
          <span class="urgent-bell-pulse">${icon("bi-bell-fill")}</span>
          <strong>¡Atención urgente en salón! (${pendingReqs.length} QR · ${pendingCalls.length} llamado(s))</strong>
        </div>
        ${silenceControl}
      </div>
      <div class="urgent-items-list">
        ${pendingReqs.map((req) => `<div class="urgent-item-row">
          <div class="urgent-item-copy">
            <strong>${safe(tableLabelFromChannelOrNum(req))}</strong>${req.cliente ? ` · <span>${safe(req.cliente)}</span>` : ""} · <b>${money(req.total)}</b>
            <div class="small">${safe(formatTableReqItems(req))}</div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-light btn-sm fw-semibold touch-action-btn" data-confirm-table-request="${safe(req.id)}">Confirmar y Enviar a Cocina</button>
            <button type="button" class="btn btn-outline-light btn-sm touch-action-btn" data-edit-table-request="${safe(req.id)}">Editar en comanda</button>
            <button type="button" class="btn btn-outline-light btn-sm touch-action-btn" data-reject-table-request="${safe(req.id)}">Descartar</button>
          </div>
        </div>`).join("")}
        ${pendingCalls.map((call) => `<div class="urgent-item-row urgent-item-call">
          <div class="urgent-item-copy">
            <strong>Llamado · ${safe(tableLabelFromChannelOrNum(call))}</strong> · <span>${safe(call.motivo || "Atención en mesa")}</span>
          </div>
          <button type="button" class="btn btn-light btn-sm fw-semibold touch-action-btn" data-attend-table-call="${safe(call.id)}">Atendido</button>
        </div>`).join("")}
      </div>
    </div>`;
    return;
  }

  if (model.currentRole === "cook") {
    const pendingOrders = getVisibleOrders().filter((o) => o.status === "Pendiente");
    if (!pendingOrders.length) {
      banner.classList.add("d-none");
      banner.replaceChildren();
      return;
    }
    banner.classList.remove("d-none");
    banner.innerHTML = `<div class="urgent-banner-inner urgent-banner-cook">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
        <div class="d-flex align-items-center gap-2">
          <span class="urgent-bell-pulse">${icon("bi-fire")}</span>
          <strong>¡${pendingOrders.length} comanda(s) nueva(s) por iniciar!</strong>
        </div>
        ${silenceControl}
      </div>
      <div class="urgent-items-list">
        ${pendingOrders.slice(0, 4).map((order, idx) => `<div class="urgent-item-row">
          <div class="urgent-item-copy">
            <strong>${safe(formatOrderCode(order.id, idx))}</strong> · <span>${safe(kitchenChannelLabel(order.channel))}</span> · <small>${safe(order.time)}</small>
            <div class="small">${safe(order.product)}</div>
          </div>
          <button type="button" class="btn btn-light btn-sm fw-semibold touch-action-btn" data-kitchen-advance="${safe(order.id)}">${icon("bi-fire", "me-1")}Iniciar preparación</button>
        </div>`).join("")}
      </div>
    </div>`;
    return;
  }

  banner.classList.add("d-none");
  banner.replaceChildren();
}

function staffDashboardView() {
  const stages = shiftStages[model.currentRole];
  const visible = getVisibleOrders();
  if (model.currentRole === "cook") {
    const orders = cookDashboardOrders(visible);
    const delayedCount = visible.filter((order) =>
      ["Pendiente", "En preparación"].includes(order.status) && kitchenWaitMinutes(order) >= kitchenWaitLimitMinutes
    ).length;
    const incidents = [...model.stockIncidents].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 3);
    const incidentAlerts = incidents.length
      ? `<div class="alert alert-danger border-0 mb-3"><strong>${icon("bi-exclamation-octagon-fill", "me-2")}Incidencias de cocina</strong><ul class="mb-0 mt-2">${incidents.map((incident, idx) => `<li>${safe(incident.detail)} · ${safe(formatOrderCode(incident.orderId, idx))}</li>`).join("")}</ul></div>`
      : "";
    return `${stationHeader()}
      <section class="station-agenda work-panel">
        ${incidentAlerts}
        <div class="agenda-title">
          <h2>Comandas del turno</h2>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary btn-sm touch-action-btn" data-page="orders">${icon("bi-fire", "me-1")}Abrir monitor</button>
            <button class="agenda-all" data-stage="" aria-pressed="${!stageFilter}">Ver todas</button>
          </div>
        </div>
        <div class="stage-picks stage-picks-4">
          ${stages.map(([status, label]) => {
            const count = status === "Demorados"
              ? delayedCount
              : visible.filter((order) => order.status === status).length;
            return `<button data-stage="${status}" aria-pressed="${stageFilter === status}"><span>${label}</span><strong>${count}</strong></button>`;
          }).join("")}
        </div>
        <div class="kitchen-dash-list">
          ${orders.length ? orders.map((order, idx) => {
            const wait = kitchenWaitMinutes(order);
            const isReady = order.status === "Listo";
            const delayed = !isReady && wait >= kitchenWaitLimitMinutes;
            const customerName = isNamedCustomer(order.customer) ? order.customer.trim() : "";
            const nextLabel = order.status === "Pendiente" ? "Iniciar preparación" : order.status === "En preparación" ? "Marcar como listo" : "";
            return `<article class="kitchen-dash-card ${delayed ? "kitchen-order-delayed" : ""}">
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
                <div>
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <strong>${safe(formatOrderCode(order.id, idx))}</strong>
                    <span class="badge text-bg-light border">${safe(kitchenChannelLabel(order.channel))}</span>
                    ${statusPill(order.status, order.pendingSync)}
                  </div>
                  <div class="small text-secondary mt-1">${safe(order.time)}${customerName ? ` · ${safe(customerName)}` : ""}</div>
                </div>
                ${isReady
                  ? '<span class="badge kitchen-wait bg-success">Listo para despacho</span>'
                  : `<span class="badge kitchen-wait ${delayed ? "bg-danger text-white" : "bg-warning text-dark"}" data-order-wait="${safe(order.id)}">${wait} min esperando</span>`}
              </div>
              <p class="mb-2 mt-2 small fw-semibold">${safe(order.product)}</p>
              ${order.items?.filter((i) => i.note).map((i) => `<div class="alert alert-warning py-1 px-2 mb-2 small">${icon("bi-exclamation-triangle-fill", "me-1")}${safe(i.name)}: ${safe(i.note)}</div>`).join("") || ""}
              <div class="d-flex flex-wrap gap-2 mt-2">
                ${nextLabel ? `<button type="button" class="btn ${order.status === "Pendiente" ? "btn-danger" : "btn-success"} btn-sm touch-action-btn" data-kitchen-advance="${safe(order.id)}">${icon(order.status === "Pendiente" ? "bi-fire" : "bi-check2-circle", "me-1")}${nextLabel}</button>` : ""}
                <button type="button" class="btn btn-outline-danger btn-sm touch-action-btn" data-report-order="${safe(order.id)}" data-bs-toggle="modal" data-bs-target="#stockIncidentModal">${icon("bi-exclamation-triangle", "me-1")}Incidencia</button>
              </div>
            </article>`;
          }).join("") : "<p class='queue-empty'>No hay comandas en esta etapa del turno.</p>"}
        </div>
      </section>`;
  }

  const orders = visible.filter(order => stageFilter ? order.status === stageFilter : stages.some(([status]) => status === order.status));
  orders.sort((a, b) => Number(a.status === "Entregado") - Number(b.status === "Entregado") ||
    Number(a.createdAt || 0) - Number(b.createdAt || 0));
  return `${stationHeader()}
    ${model.currentRole === "waiter" ? `<div class="mt-3">${tableRequestsTray()}${readyOrdersBanner()}</div>` : ""}
    <section class="station-agenda work-panel"><div class="agenda-title">
    <h2>${model.currentRole === "delivery" ? "Entregas asignadas" : "Comandas del turno"}</h2>
    <div class="d-flex flex-wrap gap-2">${model.currentRole === "delivery" ? `<button type="button" class="btn btn-primary btn-sm" data-page="orders">${icon("bi-bicycle", "me-1")}Ver mis entregas</button>` : ""}<button class="agenda-all" data-stage="" aria-pressed="${!stageFilter}">Ver todas</button></div></div>
    <div class="stage-picks">${stages.map(([status,label]) => `<button data-stage="${status}" aria-pressed="${stageFilter === status}">
      <span>${label}</span><strong>${visible.filter(order => order.status === status).length}</strong></button>`).join("")}</div>
    <div class="station-list">${orders.map((order, idx) => `<details class="queue-order" data-order-id="${safe(order.id)}"><summary><span><b>${safe(formatOrderCode(order.id, idx))}</b>
      <small>${safe(model.currentRole === "delivery" ? order.address || formatCustomerName(order.customer) : order.channel)} · ${safe(order.time)}</small></span>
      ${statusPill(order.status, order.pendingSync)}${icon("bi-chevron-down")}</summary><div class="queue-detail"><p>${safe(order.product)} · ${safe(formatCustomerName(order.customer))}</p>
      ${collectionButton(order)}</div></details>`).join("") || "<p class='queue-empty'>No hay pedidos en esta etapa del turno.</p>"}</div></section>`;
}

function getTableMapChannels() {
  const count = getTableCount();
  return [
    ...Array.from({ length: count }, (_, i) => ({
      value: `Salón - Mesa ${String(i + 1).padStart(2, "0")}`,
      label: `Mesa ${String(i + 1).padStart(2, "0")}`
    })),
    { value: "Para llevar", label: "Para llevar" },
    { value: "Delivery", label: "Delivery" }
  ];
}

function channelStatusOnMap(channelValue) {
  const hasPendingReq = (model.tableRequests || []).some(
    (req) => req.estado === "esperando_mesero" && tableLabelFromChannelOrNum(req) === channelValue
  );
  const hasPendingCall = (model.tableCalls || []).some(
    (call) => call.estado === "pendiente" && tableLabelFromChannelOrNum(call) === channelValue
  );
  if (hasPendingReq || hasPendingCall) return "QR / Llamado";

  const active = getVisibleOrders().filter((order) => ["Pendiente", "En preparación", "Listo", "En camino"].includes(order.status));
  const matching = active.filter((order) => {
    const normalized = order.channel === "Delivery" || order.channel === "Para llevar"
      ? order.channel
      : normalizeOrderChannel(order.channel);
    return normalized === channelValue;
  });
  if (matching.some((o) => o.status === "Listo")) return "Listo";
  if (matching.length > 0) return "En cocina";
  return "Libre";
}

function renderTableMap() {
  const container = document.getElementById("tableMapGrid");
  if (!container) return;
  container.innerHTML = getTableMapChannels().map(({ value, label }) => {
    const status = channelStatusOnMap(value);
    const statusClass =
      status === "QR / Llamado"
        ? "table-tile-urgent"
        : status === "Listo"
          ? "table-tile-ready"
          : status === "En cocina"
            ? "table-tile-cooking"
            : "table-tile-free";
    const selected = model.comanda.channel === value;
    return `<button type="button" class="table-tile ${statusClass} ${selected ? "is-selected" : ""}" data-select-channel="${safe(value)}" aria-pressed="${selected}">
      <strong class="table-tile-name">${safe(label)}</strong>
      <span class="table-tile-status">${status}</span>
    </button>`;
  }).join("");
}

const QUICK_NOTE_CHIPS = ["Sin cremas", "Ají aparte", "Sin ensalada", "Bien cocido", "Papas al hilo"];

function noteHasChip(note, chip) {
  const target = chip.toLowerCase();
  return String(note || "")
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .includes(target);
}

function toggleNoteChip(note, chip) {
  const target = chip.toLowerCase();
  const parts = String(note || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const exists = parts.some((part) => part.toLowerCase() === target);
  const next = exists ? parts.filter((part) => part.toLowerCase() !== target) : [...parts, chip];
  return next.join(", ");
}

function orderEntryView() {
  const isEditing = Boolean(model.comanda.editingOrderId);
  const isConfirmingQr = Boolean(model.comanda.confirmingRequestId);
  const tableCount = getTableCount();
  const categories = menuCategories.map((category) => {
    const meta = getCategoryMeta(category);
    return `<button class="nav-link cat-pill-btn ${model.comanda.category === category ? "active" : ""}" type="button" data-menu-category="${safe(category)}"><span class="cat-chip-icon" aria-hidden="true">${meta.iconSvg}</span><span>${safe(category)}</span></button>`;
  }).join("");
  const mesaOptions = Array.from({ length: tableCount }, (_, index) => {
    const mesa = `Salón - Mesa ${String(index + 1).padStart(2, "0")}`;
    return `<option value="${mesa}" ${model.comanda.channel === mesa ? "selected" : ""}>${mesa}</option>`;
  }).join("");
  const standardChannels = new Set([...Array.from({ length: tableCount }, (_, i) => `Salón - Mesa ${String(i + 1).padStart(2, "0")}`), "Para llevar", "Delivery"]);
  const extraChannelOption = model.comanda.channel && !standardChannels.has(model.comanda.channel)
    ? `<option value="${safe(model.comanda.channel)}" selected>${safe(model.comanda.channel)}</option>`
    : "";
  const activeFilterOptions = ["Todos", "Listos", "En cocina", "Pendientes"];
  const activeAllCount = getVisibleOrders().filter((o) => ["Pendiente", "En preparación", "Listo"].includes(o.status)).length;
  const draftQty = model.comanda.items.reduce((sum, item) => sum + item.quantity, 0);
  return `${pageHeader("Carta y registro de pedidos", "Arma la comanda, atiende pedidos QR y envíalos a cocina.")}
    ${tableRequestsTray()}
    <div id="readyOrdersBannerSlot">${readyOrdersBanner()}</div>
    <section class="card border-0 shadow-sm mb-4 table-map-panel pos-section" id="posTables" tabindex="-1" aria-label="Mapa visual de mesas">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 class="panel-title mb-0">Mapa visual de mesas</h2>
          <div class="table-map-legend small text-secondary">
            <span class="legend-dot legend-urgent">QR / Llamado</span>
            <span class="legend-dot legend-ready">Listo</span>
            <span class="legend-dot legend-cooking">En cocina</span>
            <span class="legend-dot legend-free">Libre</span>
          </div>
        </div>
        <div id="tableMapGrid" class="table-map-grid"></div>
      </div>
    </section>
    <nav class="pos-shortcuts d-lg-none" aria-label="Secciones del pedido">
      <button type="button" data-pos-section="posTables">${icon("bi-grid-3x3-gap")} Mesas</button>
      <button type="button" data-pos-section="posMenu">${icon("bi-book")} Carta</button>
      <button type="button" data-pos-section="posDraft">${icon("bi-basket")} Comanda (<b id="draftQuantity">${draftQty}</b> · <span id="draftTotalBadge" class="pos-draft-total">${money(comandaTotal())}</span>)</button>
      <button type="button" data-pos-section="posOrders">${icon("bi-receipt")} Activos (<b id="activeOrdersShortcutCount">${activeAllCount}</b>)</button>
    </nav>
    <div class="row g-4 align-items-start">
      <div class="col-lg-7 pos-section" id="posMenu" tabindex="-1">
        <div class="card border-0 shadow-sm"><div class="card-body">
          <div class="input-group mb-3">
            <span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span>
            <input id="menuSearch" class="form-control border-start-0" value="${safe(model.comanda.search)}" placeholder="Buscar en la carta..." aria-label="Buscar productos">
            <button type="button" class="btn btn-outline-secondary ${model.comanda.search ? "" : "d-none"}" id="clearMenuSearch" aria-label="Limpiar búsqueda">&times;</button>
          </div>
          <nav class="nav nav-pills menu-categories mb-3" id="menuCategories" aria-label="Categorías de la carta">${categories}</nav>
          <div class="row row-cols-1 row-cols-md-2 g-3" id="menuProductGrid"></div>
        </div></div>
      </div>
      <div class="col-lg-5 pos-section" id="posDraft" tabindex="-1">
        <div class="card border-0 shadow-sm comanda-card">
          <div class="card-body">
            <div class="d-flex align-items-start justify-content-between gap-2 mb-3">
              <div>
                <div class="eyebrow">${isConfirmingQr ? "PEDIDO QR POR CONFIRMAR" : isEditing ? "EDITANDO PEDIDO" : "COMANDA ACTIVA"}</div>
                <h2 class="panel-title mb-0" id="comandaChannelTitle">${isEditing ? `Editar ${safe(formatOrderCode(model.comanda.editingOrderId))}` : safe(model.comanda.channel)}</h2>
              </div>
              <div class="d-flex align-items-center gap-2">
                <button type="button" class="btn btn-link btn-sm text-danger p-0 text-decoration-none ${model.comanda.items.length ? "" : "d-none"}" id="clearComandaButton">Vaciar</button>
                <span class="badge rounded-pill ${isConfirmingQr ? "text-bg-danger" : isEditing ? "text-bg-warning" : "text-bg-light"}">${isConfirmingQr ? "Solicitud QR" : isEditing ? "Pendiente" : "Borrador"}</span>
              </div>
            </div>
            <label for="orderChannel" class="form-label small fw-semibold">Canal / Mesa</label>
            <select id="orderChannel" class="form-select mb-3" aria-label="Canal de atención">
              <optgroup label="Salón">${mesaOptions}</optgroup>
              <option value="Para llevar" ${model.comanda.channel === "Para llevar" ? "selected" : ""}>Para llevar</option>
              <option value="Delivery" ${model.comanda.channel === "Delivery" ? "selected" : ""}>Delivery</option>
              ${extraChannelOption}
            </select>
            <div class="mb-3"><label for="orderCustomer" class="form-label small fw-semibold">Cliente <span class="text-secondary fw-normal">(opcional)</span></label><input id="orderCustomer" class="form-control" maxlength="60" value="${safe(model.comanda.customer)}" placeholder="Nombre del cliente"></div>
            <div class="mb-3 ${model.comanda.channel === "Delivery" ? "" : "d-none"}" id="deliveryAddressField">
              <label for="deliveryAddress" class="form-label small fw-semibold">Dirección de entrega</label>
              <input id="deliveryAddress" class="form-control" maxlength="160" value="${safe(model.comanda.address)}" placeholder="Dirección y referencia" ${model.comanda.channel === "Delivery" ? "required" : ""}>
              <div class="invalid-feedback">Ingresa la dirección para el delivery.</div>
            </div>
            <div class="comanda-items-heading d-flex justify-content-between align-items-center py-2 border-top border-bottom"><span class="small fw-semibold">Detalle del pedido</span><span id="comandaItemCount" class="small text-secondary">0 productos</span></div>
            <div id="comandaItems" class="comanda-items"></div>
            <div class="d-flex justify-content-between align-items-center border-top pt-3 mt-2"><span class="fw-semibold">Total</span><span id="comandaTotal" class="h5 fw-bold text-danger mb-0">${money(0)}</span></div>
            <div class="small text-secondary mt-1">Importes expresados en soles (S/).</div>
            <div id="comandaError" class="alert alert-danger small py-2 mt-3 mb-0 d-none" role="alert"></div>
            <button type="button" class="btn btn-danger w-100 mt-3 py-2 fw-semibold touch-action-btn" id="sendComandaButton" ${model.comanda.items.length ? "" : "disabled"}>
              <i class="bi bi-send me-2"></i>${isConfirmingQr ? "Confirmar y Enviar a Cocina" : isEditing ? "Guardar cambios" : "Enviar Comanda a Cocina"}
            </button>
            ${isEditing || isConfirmingQr ? `<button type="button" class="btn btn-light w-100 mt-2" id="cancelEditOrder">${isConfirmingQr ? "Cancelar revisión QR" : "Dejar de editar"}</button>` : ""}
          </div>
        </div>
      </div>
    </div>
    <div class="card border-0 shadow-sm mt-4 pos-section" id="posOrders" tabindex="-1">
      <div class="card-body pb-2">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <div><h2 class="panel-title mb-1">Pedidos activos</h2><p class="text-secondary small mb-0">Hamburguesas y pedidos en preparación no se pueden modificar ni cancelar.</p></div>
          <span class="badge rounded-pill text-bg-light" id="activeOrderCount">0 activos</span>
        </div>
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-5">
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span>
              <input id="activeOrdersSearch" class="form-control border-start-0" value="${safe(model.activeOrdersSearch)}" placeholder="Buscar por mesa, código, cliente o plato..." aria-label="Buscar pedidos activos">
              <button type="button" class="btn btn-outline-secondary ${model.activeOrdersSearch ? "" : "d-none"}" id="clearActiveOrdersSearch" aria-label="Limpiar búsqueda de pedidos activos">&times;</button>
            </div>
          </div>
          <div class="col-12 col-md-7 d-flex justify-content-md-end">
            <div class="active-order-filters queue-filters mb-0" role="group" aria-label="Filtrar pedidos activos">
              ${activeFilterOptions.map((opt) => `<button type="button" data-active-order-filter="${opt}" aria-pressed="${activeOrdersFilter === opt}">${opt}</button>`).join("")}
            </div>
          </div>
        </div>
      </div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Pedido</th><th>Cliente</th><th>Canal</th><th>Detalle</th><th>Estado</th><th>Total</th><th class="text-end">Acciones</th></tr></thead><tbody id="activeOrderTableBody"></tbody></table></div>
    </div>`;
}

function renderMenuProducts() {
  const search = model.comanda.search.trim().toLowerCase();
  const clearBtn = document.getElementById("clearMenuSearch");
  if (clearBtn) clearBtn.classList.toggle("d-none", !model.comanda.search);
  const products = model.products.filter((product) =>
    (model.comanda.category === "Todas" || product.category === model.comanda.category) &&
    `${product.name} ${product.category}`.toLowerCase().includes(search));
  const grid = document.getElementById("menuProductGrid");
  if (!grid) return;
  if (!products.length) {
    grid.innerHTML = '<div class="col-12"><div class="empty-state"><i class="bi bi-search"></i>No hay productos para esta búsqueda.</div></div>';
    return;
  }
  const quantities = new Map(model.comanda.items.map((item) => [item.productId, item.quantity]));
  grid.innerHTML = products.map((product) => {
    const inCartQty = quantities.get(product.id) || 0;
    const canAdd = product.available && product.price != null;
    const actionControl = inCartQty > 0
      ? `<div class="btn-group btn-group-sm pos-card-qty" role="group" aria-label="Cantidad de ${safe(product.name)}">
          <button type="button" class="btn btn-outline-danger" data-cart-change="-1" data-product-id="${safe(product.id)}" aria-label="Quitar uno">−</button>
          <span class="btn btn-danger disabled opacity-100 fw-bold">${inCartQty}</span>
          <button type="button" class="btn btn-outline-danger" data-cart-change="1" data-product-id="${safe(product.id)}" ${canAdd ? "" : "disabled"} aria-label="Agregar uno">+</button>
        </div>`
      : `<button type="button" class="btn btn-danger btn-sm" data-add-product="${safe(product.id)}" ${canAdd ? "" : "disabled"}><i class="bi bi-plus-lg me-1"></i>Agregar</button>`;
    return `<div class="col"><article class="card menu-product-card h-100 border ${inCartQty > 0 ? "is-in-comanda" : ""}">
    <div class="card-body d-flex flex-column">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <span class="product-thumb"><img src="${safe(product.image)}" alt="" loading="lazy" width="44" height="44"></span>
        <div class="d-flex flex-column align-items-end gap-1">
          <span class="badge ${product.available ? "bg-success" : "bg-danger"}">${product.available ? "Disponible" : "Agotado"}</span>
          ${inCartQty > 0 ? `<span class="badge text-bg-warning product-in-cart-badge">${inCartQty} en comanda</span>` : ""}
        </div>
      </div>
      <div class="mt-3"><h3 class="h6 fw-bold mb-1">${safe(product.name)}</h3><div class="small text-secondary">${safe(product.category)}</div></div>
      <div class="d-flex align-items-center justify-content-between gap-2 mt-auto pt-3"><span class="fw-bold">${money(product.price)}</span>
        ${actionControl}
      </div>
    </div>
  </article></div>`;
  }).join("");
}

function comandaTotal() {
  return model.comanda.items.reduce((sum, item) => {
    const product = model.products.find((entry) => entry.id === item.productId);
    return sum + (product ? product.price * item.quantity : 0);
  }, 0);
}

function renderComanda() {
  const container = document.getElementById("comandaItems");
  if (!container) return;
  const quantity = model.comanda.items.reduce((sum, item) => sum + item.quantity, 0);
  const total = comandaTotal();
  const channelTitle = document.getElementById("comandaChannelTitle");
  if (channelTitle && !model.comanda.editingOrderId) {
    channelTitle.textContent = model.comanda.channel;
  }
  const clearBtn = document.getElementById("clearComandaButton");
  if (clearBtn) clearBtn.classList.toggle("d-none", model.comanda.items.length === 0);
  document.getElementById("draftQuantity").textContent = quantity;
  const draftTotalBadge = document.getElementById("draftTotalBadge");
  if (draftTotalBadge) draftTotalBadge.textContent = money(total);
  document.getElementById("comandaItemCount").textContent = `${quantity} ${quantity === 1 ? "producto" : "productos"}`;
  document.getElementById("comandaTotal").textContent = money(total);
  document.getElementById("sendComandaButton").disabled = model.comanda.items.length === 0;
  if (!model.comanda.items.length) {
    container.innerHTML = `<div class="empty-state comanda-empty">${icon("bi-basket")}Tu comanda está vacía.<span class="d-block small mt-1">Agrega productos desde la carta.</span></div>`;
    return;
  }
  container.innerHTML = model.comanda.items.map((item) => {
    const product = model.products.find((entry) => entry.id === item.productId);
    if (!product) return "";
    return `<div class="comanda-item py-3 border-bottom">
      <div class="d-flex justify-content-between gap-2"><div><div class="fw-semibold small">${safe(product.name)}</div><div class="text-secondary small">${money(product.price)} c/u</div></div><div class="fw-semibold small text-nowrap">${money(product.price * item.quantity)}</div></div>
      <div class="d-flex align-items-center justify-content-between gap-2 mt-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Cantidad de ${safe(product.name)}">
          <button type="button" class="btn btn-outline-secondary btn-sm touch-qty-btn" data-cart-change="-1" data-product-id="${safe(product.id)}" aria-label="Quitar una unidad">−</button>
          <span class="btn btn-outline-secondary quantity-value" aria-live="polite">${item.quantity}</span>
          <button type="button" class="btn btn-outline-secondary btn-sm touch-qty-btn" data-cart-change="1" data-product-id="${safe(product.id)}" aria-label="Agregar una unidad">+</button>
        </div>
        <button type="button" class="btn btn-sm btn-link text-danger p-0" data-remove-cart-item="${safe(product.id)}">Quitar</button>
      </div>
      <label class="form-label small text-secondary mt-2 mb-1" for="note-${safe(product.id)}">Observaciones / variante para cocina</label>
      <div class="note-chips mb-2" role="group" aria-label="Notas rápidas para ${safe(product.name)}">
        ${QUICK_NOTE_CHIPS.map((chip) => {
          const active = noteHasChip(item.note, chip);
          return `<button type="button" class="note-chip" data-note-chip="${safe(chip)}" data-product-id="${safe(product.id)}" aria-pressed="${active}">${safe(chip)}</button>`;
        }).join("")}
      </div>
      <input id="note-${safe(product.id)}" class="form-control form-control-sm" data-item-note="${safe(product.id)}" maxlength="120" value="${safe(item.note)}" placeholder="Ej. sin cremas, ají aparte">
    </div>`;
  }).join("");
}

function orderContainsHamburger(order) {
  if (order.items?.some((item) => model.products.find((product) => product.id === item.productId)?.category === "Hamburguesas")) return true;
  return model.products.some((product) => product.category === "Hamburguesas" && order.product.includes(product.name));
}

function canModifyOrder(order) {
  return order.status === "Pendiente" && !orderContainsHamburger(order);
}

function renderActiveOrders() {
  const statusMap = {
    Todos: ["Pendiente", "En preparación", "Listo"],
    Listos: ["Listo"],
    "En cocina": ["En preparación"],
    Pendientes: ["Pendiente"]
  };
  const allowed = statusMap[activeOrdersFilter] || statusMap.Todos;
  const allActive = getVisibleOrders().filter((order) => ["Pendiente", "En preparación", "Listo"].includes(order.status));
  const shortcutCount = document.getElementById("activeOrdersShortcutCount");
  if (shortcutCount) shortcutCount.textContent = allActive.length;

  const clearBtn = document.getElementById("clearActiveOrdersSearch");
  if (clearBtn) clearBtn.classList.toggle("d-none", !model.activeOrdersSearch);
  const query = model.activeOrdersSearch.trim().toLowerCase();

  const orders = allActive.filter((order, idx) => {
    if (!allowed.includes(order.status)) return false;
    if (!query) return true;
    const code = formatOrderCode(order.id, idx).toLowerCase();
    const haystack = `${code} ${order.channel} ${order.customer} ${order.product}`.toLowerCase();
    return haystack.includes(query);
  });

  document.getElementById("activeOrderCount").textContent = `${orders.length} ${orders.length === 1 ? "activo" : "activos"}`;
  document.getElementById("activeOrderTableBody").innerHTML = orders.length ? orders.map((order, idx) => {
    const editable = canModifyOrder(order);
    const details = order.items?.length
      ? order.items.map((item) => `${item.quantity}× ${safe(item.name)}${item.note ? ` <span class="text-secondary">(${safe(item.note)})</span>` : ""}`).join("<br>")
      : safe(order.product);
    return `<tr>
      <td class="fw-semibold">${safe(formatOrderCode(order.id, idx))}</td>
      <td>${safe(formatCustomerName(order.customer))}</td>
      <td>${safe(order.channel)}</td>
      <td class="small">${details}</td>
      <td>${statusPill(order.status, order.pendingSync)}</td>
      <td class="fw-semibold text-nowrap">${money(order.total)}</td>
      <td class="text-end text-nowrap">
        ${collectionButton(order)}
        <button type="button" class="btn btn-outline-secondary btn-sm" data-edit-order="${safe(order.id)}" ${editable ? "" : "disabled"} title="${editable ? "Modificar pedido" : "No se puede modificar una hamburguesa o un pedido en preparación"}">${icon("bi-pencil")}</button>
        <button type="button" class="btn btn-outline-danger btn-sm ms-1" data-cancel-order="${safe(order.id)}" ${editable ? "" : "disabled"} title="${editable ? "Cancelar pedido" : "No se puede cancelar una hamburguesa o un pedido en preparación"}">${icon("bi-x-lg")}</button>
      </td>
    </tr>`;
  }).join("") : '<tr><td colspan="7"><div class="empty-state"><i class="bi bi-receipt"></i>No hay pedidos activos que coincidan con el filtro.</div></td></tr>';
}

function updateOrderEntryView() {
  renderTableMap();
  renderMenuProducts();
  renderComanda();
  renderActiveOrders();
}

function staffOrdersView() {
  const title = role().navigationLabels?.orders || pageDetails.orders.title;
  const subtitle = model.currentRole === "delivery" ? "Consulta tus pedidos asignados y actualiza su estado de entrega." : pageDetails.orders.subtitle;
  const statuses = ["Pendiente", "En preparación", "Listo", "Completado", "Cancelado"];
  return `${pageHeader(title, subtitle)}
    <div class="card border-0 shadow-sm"><div class="card-body">
      <div class="row g-2 align-items-center mb-3">
        <div class="col-12 col-md"><div class="input-group"><span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span><input id="orderSearch" class="form-control border-start-0" value="${safe(model.orderSearch)}" placeholder="Buscar por pedido o cliente..." aria-label="Buscar pedidos"></div></div>
        <div class="col-6 col-md-3"><select id="orderStatusFilter" class="form-select" aria-label="Filtrar por estado"><option value="">Todos los estados</option>${statuses.map(s => `<option value="${s}" ${model.orderStatusFilter === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        <div class="col-6 col-md-auto"><button class="btn btn-light w-100" id="clearOrderFilters">${icon("bi-arrow-counterclockwise", "me-1")}Limpiar</button></div>
      </div>
      <div class="d-flex flex-wrap align-items-center justify-content-between mb-2"><h2 class="panel-title mb-0">Pedidos recientes</h2><span class="text-secondary small" id="orderCount"></span></div>
    </div><div class="table-responsive"><table class="table mb-0"><thead><tr><th>Pedido</th><th>Cliente / canal</th><th>Producto</th><th>Hora</th><th>Estado</th><th class="text-end">Total</th></tr></thead><tbody id="orderTableBody"></tbody></table></div></div>`;
}

function deliveryOrdersView() {
  const orders = getVisibleOrders();
  const cards = orders.length ? orders.map((order, idx) => {
    const nextLabel = order.status === "Listo" ? "Marcar en camino" : order.status === "En camino" ? "Confirmar entrega y cobro" : "";
    const incident = model.deliveryIncidents.filter((entry) => entry.orderId === order.id).at(-1);
    const hasCoords = Number.isFinite(Number(order.latitude)) && Number.isFinite(Number(order.longitude));
    const mapQuery = hasCoords
      ? `${Number(order.latitude).toFixed(6)},${Number(order.longitude).toFixed(6)}`
      : (order.address || "").trim();
    const mapHref = mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}` : "";
    return `<div class="col-12 col-xl-6"><article class="card border-0 shadow-sm h-100 delivery-card"><div class="card-body">
      <div class="d-flex justify-content-between align-items-start gap-2"><div><div class="text-secondary small">${safe(formatOrderCode(order.id, idx))}</div><h2 class="h5 fw-bold mb-1">${safe(formatCustomerName(order.customer))}</h2></div>${statusPill(order.status, order.pendingSync)}</div>
      <p class="delivery-address">${icon("bi-geo-alt-fill")} ${safe(order.address || "Dirección no registrada")}</p>
      <p class="text-secondary small mb-2"><strong>Pedido:</strong> ${safe(order.product)}</p>
      <div class="delivery-total"><span>Total del pedido</span><strong>${money(order.total)}</strong></div>
      ${incident ? `<p class="alert alert-warning small py-2">Incidencia reportada: ${safe(incident.detail)}</p>` : ""}
      <div class="d-flex flex-wrap gap-2">${nextLabel ? `<button type="button" class="btn btn-primary btn-sm" data-delivery-next="${safe(order.id)}">${nextLabel}</button>` : ""}
        ${mapHref ? `<a class="btn btn-outline-primary btn-sm" href="${safe(mapHref)}" target="_blank" rel="noopener noreferrer">${icon("bi-map", "me-1")}Abrir en mapa</a>` : ""}
        ${order.status !== "Entregado" ? `<button type="button" class="btn btn-outline-secondary btn-sm" data-delivery-incident="${safe(order.id)}">Reportar incidencia</button>` : ""}</div>
      <div id="delivery-incident-${safe(order.id)}" class="delivery-incident-form mt-3 d-none">
        <label class="form-label small fw-semibold" for="delivery-incident-text-${safe(order.id)}">Describe la incidencia</label>
        <textarea id="delivery-incident-text-${safe(order.id)}" class="form-control mb-2" maxlength="240" rows="2" placeholder="Ejemplo: no se encontró la dirección"></textarea>
        <button type="button" class="btn btn-outline-danger btn-sm" data-save-delivery-incident="${safe(order.id)}">Guardar incidencia</button>
      </div>
    </div></article></div>`;
  }).join("") : '<div class="col-12"><div class="empty-state bg-white rounded-3">No tienes entregas asignadas listas por ahora.</div></div>';
  return `${pageHeader("Mis entregas", "Revisa dirección y monto. Marca la salida, confirma la entrega o reporta una incidencia.")}

    <div class="row g-3">${cards}</div>`;
}

const kitchenWaitLimitMinutes = 15;

function kitchenChannelLabel(channel) {
  if (channel === "Delivery") return "Delivery";
  if (channel === "Para llevar") return "Para llevar";
  const mesa = channel.match(/Mesa\s+\d+/i);
  return mesa ? mesa[0] : "Mesa";
}

function kitchenWaitMinutes(order) {
  const createdAt = Number(order.createdAt) || Date.now();
  return Math.max(0, Math.floor((Date.now() - createdAt) / 60000));
}

function isNamedCustomer(customer) {
  const name = String(customer || "").trim();
  return Boolean(name) && name.toLowerCase() !== "cliente mostrador";
}

function kitchenOrderCard(order, idx = 0) {
  const wait = kitchenWaitMinutes(order);
  const isReady = order.status === "Listo";
  const delayed = !isReady && wait >= kitchenWaitLimitMinutes;
  const waitClass = delayed ? "bg-danger text-white" : "bg-warning text-dark";
  const borderClass = order.status === "Pendiente" ? "border-danger" : order.status === "En preparación" ? "border-warning" : "border-success";
  const channelClass = order.channel === "Delivery" ? "text-bg-primary" : order.channel === "Para llevar" ? "text-bg-secondary" : "text-bg-danger";
  const items = order.items?.length ? order.items : [{ name: order.product, quantity: 1, note: "" }];
  const orderIncidents = model.stockIncidents.filter((incident) => incident.orderId === order.id);
  const nextStatus = order.status === "Pendiente" ? "En preparación" : order.status === "En preparación" ? "Listo" : null;
  const nextLabel = order.status === "Pendiente" ? "Iniciar preparación" : order.status === "En preparación" ? "Marcar como listo" : "Comanda lista";
  const customerName = isNamedCustomer(order.customer) ? order.customer.trim() : "";
  return `<div class="col">
    <article class="card kitchen-order-card border-start border-4 ${borderClass} ${delayed ? "kitchen-order-delayed" : ""} h-100">
      <div class="card-header bg-white border-0 pb-0">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <h2 class="h5 fw-bold mb-2">#${safe(formatOrderCode(order.id, idx))}</h2>
            <span class="badge ${channelClass}">${safe(kitchenChannelLabel(order.channel))}</span>
            ${customerName ? `<div class="small fw-semibold text-secondary mt-2">${icon("bi-person", "me-1")}${safe(customerName)}</div>` : ""}
          </div>
          ${isReady
            ? '<span class="badge kitchen-wait bg-success">Listo para despacho</span>'
            : `<span class="badge kitchen-wait ${waitClass}" data-order-wait="${safe(order.id)}">${wait} min esperando</span>`}
        </div>
        <div class="d-flex justify-content-between align-items-center mt-3 small text-secondary"><span>Hora del pedido</span><span>${safe(order.time)}</span></div>
      </div>
      <div class="card-body pt-3">
        <div class="d-flex justify-content-between align-items-center mb-2"><h3 class="small text-uppercase fw-bold text-secondary mb-0">Comanda</h3>${statusPill(order.status, order.pendingSync)}</div>
        ${items.map((item) => `<div class="kitchen-product-row d-flex gap-2 mb-2"><span class="badge text-bg-dark align-self-start">${Number(item.quantity) || 1}×</span><div class="fw-semibold">${safe(item.name || order.product)}</div></div>${item.note ? `<div class="alert alert-warning py-1 px-2 mb-2 small"><i class="bi bi-exclamation-triangle-fill me-1"></i>${safe(item.note)}</div>` : ""}`).join("")}
        ${orderIncidents.map((incident) => `<div class="alert alert-danger py-1 px-2 mb-2 small"><i class="bi bi-exclamation-octagon-fill me-1"></i>${safe(incident.detail)}</div>`).join("")}
      </div>
      <div class="card-footer bg-white border-0 pt-0">
        <button type="button" class="btn ${nextStatus ? "btn-danger" : "btn-outline-success"} w-100 mb-2 touch-action-btn" data-kitchen-advance="${safe(order.id)}" ${nextStatus ? "" : "disabled"}>
          <i class="bi ${order.status === "Pendiente" ? "bi-fire" : order.status === "En preparación" ? "bi-check2-circle" : "bi-check-all"} me-1"></i>${nextLabel}
        </button>
        <button type="button" class="btn btn-outline-danger btn-sm w-100 touch-action-btn" data-report-order="${safe(order.id)}" data-bs-toggle="modal" data-bs-target="#stockIncidentModal">
          <i class="bi bi-exclamation-triangle me-1"></i>Reportar Incidencia / Stock
        </button>
      </div>
    </article>
  </div>`;
}

function kitchenProductionSummary(orders) {
  const counts = new Map();
  for (const order of orders) {
    if (!["Pendiente", "En preparación"].includes(order.status)) continue;
    const lines = order.items?.length ? order.items : [{ name: order.product, quantity: 1 }];
    for (const line of lines) {
      const name = String(line.name || order.product || "").trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + (Number(line.quantity) || 1));
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function kitchenMonitorView() {
  const priority = { "Pendiente": 0, "En preparación": 1, "Listo": 2 };
  const allActive = getVisibleOrders()
    .filter((order) => ["Pendiente", "En preparación", "Listo"].includes(order.status))
    .sort((a, b) => (priority[a.status] ?? 9) - (priority[b.status] ?? 9) || Number(a.createdAt || 0) - Number(b.createdAt || 0));
  const pendingCount = allActive.filter((order) => order.status === "Pendiente").length;
  const preparingCount = allActive.filter((order) => order.status === "En preparación").length;
  const readyCount = allActive.filter((order) => order.status === "Listo").length;
  const delayedCount = allActive.filter((order) => ["Pendiente", "En preparación"].includes(order.status) && kitchenWaitMinutes(order) >= kitchenWaitLimitMinutes).length;

  const filteredOrders = allActive.filter((order) => {
    if (kitchenFilter === "Pendientes") return order.status === "Pendiente";
    if (kitchenFilter === "En preparación") return order.status === "En preparación";
    if (kitchenFilter === "Listos") return order.status === "Listo";
    if (kitchenFilter === "Demorados") {
      return ["Pendiente", "En preparación"].includes(order.status) && kitchenWaitMinutes(order) >= kitchenWaitLimitMinutes;
    }
    return true;
  });

  const production = kitchenProductionSummary(allActive);
  const filterButtons = [
    ["Activos", `Activos (${allActive.length})`],
    ["Pendientes", `Pendientes (${pendingCount})`],
    ["En preparación", `En preparación (${preparingCount})`],
    ["Listos", `Listos (${readyCount})`],
    ["Demorados", `Demorados ≥15m (${delayedCount})`]
  ];

  const incidents = [...model.stockIncidents].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 3);
  const incidentAlerts = incidents.length ? `<div class="alert alert-danger border-0 mb-3"><strong>${icon("bi-exclamation-octagon-fill", "me-2")}Incidencias de stock reportadas</strong><ul class="mb-0 mt-2">${incidents.map((incident, idx) => `<li>${safe(incident.detail)} · ${safe(formatOrderCode(incident.orderId, idx))}</li>`).join("")}</ul></div>` : "";
  return `${pageHeader("Monitor de cocina", "Prioriza las comandas por tiempo de espera y mantén el equipo al día.", `<span class="badge rounded-pill text-bg-success-subtle text-success py-2 px-3">${icon("bi-broadcast", "me-1")}En vivo</span>`)}
    ${incidentAlerts}
    <section class="card border-0 shadow-sm mb-3 kitchen-production-summary">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h2 class="panel-title mb-0">Resumen de producción</h2>
          <span class="small text-secondary">Platos pendientes + en preparación</span>
        </div>
        ${production.length
          ? `<div class="production-pill-list">${production.map(([name, qty]) => `<span class="production-pill"><strong>${qty}×</strong> ${safe(name)}</span>`).join("")}</div>`
          : '<p class="text-secondary small mb-0">No hay platos pendientes por preparar.</p>'}
      </div>
    </section>
    <div class="kitchen-board rounded-4 p-3 p-lg-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 text-light mb-3">
        <div><h2 class="h5 fw-bold mb-1">Comandas activas</h2><div class="small text-white-50">El tiempo cambia a alerta roja después de ${kitchenWaitLimitMinutes} minutos.</div></div>
        <div class="d-flex flex-wrap gap-2"><span class="badge bg-warning text-dark">${pendingCount} pendientes</span><span class="badge bg-info text-dark">${preparingCount} en preparación</span><span class="badge bg-success">${readyCount} listos</span>${delayedCount ? `<span class="badge bg-danger">${delayedCount} demorados</span>` : ""}</div>
      </div>
      <div class="kitchen-filters mb-3" role="group" aria-label="Filtrar comandas de cocina">
        ${filterButtons.map(([key, label]) => `<button type="button" class="kitchen-filter-btn" data-kitchen-filter="${key}" aria-pressed="${kitchenFilter === key}">${safe(label)}</button>`).join("")}
      </div>
      <div class="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3" id="kitchenOrderGrid">
        ${filteredOrders.length ? filteredOrders.map((order, idx) => kitchenOrderCard(order, idx)).join("") : '<div class="col-12"><div class="kitchen-empty text-center py-5"><i class="bi bi-check2-circle fs-1"></i><div class="mt-2">No hay comandas en este filtro.</div></div></div>'}
      </div>
    </div>`;
}

function updateKitchenWaitTimers() {
  document.querySelectorAll("[data-order-wait]").forEach((timer) => {
    const order = model.orders.find((item) => item.id === timer.dataset.orderWait);
    if (!order || order.status === "Listo") return;
    const wait = kitchenWaitMinutes(order);
    const delayed = wait >= kitchenWaitLimitMinutes;
    timer.textContent = `${wait} min esperando`;
    timer.className = `badge kitchen-wait ${delayed ? "bg-danger text-white" : "bg-warning text-dark"}`;
    const card = timer.closest(".kitchen-order-card, .kitchen-dash-card");
    if (card) card.classList.toggle("kitchen-order-delayed", delayed);
  });
}

function ordersView() {
  if (model.currentRole === "cook") return kitchenMonitorView();
  if (model.currentRole === "delivery") return deliveryOrdersView();
  return ["admin", "waiter"].includes(model.currentRole) ? orderEntryView() : staffOrdersView();
}

let productSearch = "";

function productCards() {
  const matches = model.products.filter(p => p.name.toLocaleLowerCase().includes(productSearch.trim().toLocaleLowerCase()));
  if (!matches.length) return "<p>No hay productos con ese nombre.</p>";
  return matches.map((product) => `<div class="col-12 col-md-6 col-xl-4"><div class="card border-0 shadow-sm h-100"><div class="card-body">
      <div class="d-flex align-items-start justify-content-between"><span class="product-thumb"><img src="${safe(product.image)}" alt="" loading="lazy" width="44" height="44"></span><span class="badge rounded-pill ${product.available ? "text-bg-success" : "text-bg-secondary"}">${product.available ? "Disponible" : "Agotado"}</span></div>
      <h2 class="h6 fw-bold mt-3 mb-1">${safe(product.name)}</h2><div class="text-secondary small">${safe(product.category)} · ${safe(product.id)}</div>
      <div class="d-flex justify-content-between align-items-center mt-3"><span class="fw-bold">${money(product.price)}</span><button class="btn btn-sm btn-outline-primary" data-edit-product="${safe(product.id)}">Editar producto</button></div>
    </div></div></div>`).join("");
}

function productsView() {
  return `${pageHeader("Carta del local", "Consulta los precios de la carta y ajusta la disponibilidad del turno.")}
  <label for="productLookup" class="form-label">Buscar producto</label>
  <input id="productLookup" type="search" class="form-control mb-3" value="${safe(productSearch)}" placeholder="Nombre del producto">
  <div id="productMatches" class="row g-3">${productCards()}</div>`;
}

function inventoryView() {
  return pageHeader("Inventario", "Revisa el stock, solicita insumos y registra las reposiciones.") + inventoryPanel();
}

function salesView() {
  return pageHeader("Ventas y caja", "Consulta los cobros registrados por fecha y medio de pago.") + `<section id="sales-pane">${salesPanel()}</section>`;
}

function reportsView() {
  const today = localDateISO();
  const shiftDate = (timestamp) => new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date(timestamp));
  const quantities = new Map();
  for (const order of model.orders.filter(o => o.status !== "Cancelado" && Number.isFinite(o.createdAt) && shiftDate(o.createdAt) === today)) {
    for (const line of order.items || []) {
      quantities.set(line.name, (quantities.get(line.name) || 0) + line.quantity);
    }
  }
  const top = [...quantities].sort((a,b) => b[1] - a[1]).slice(0,3);
  return pageHeader("Reportes", "Consulta las ventas del periodo y los productos más pedidos del turno.") + `<section id="sales-pane">${salesPanel()}</section>` + `<section class="work-panel mt-3"><h2>Productos más pedidos del turno</h2>
    ${top.map(([name, quantity]) => `<div class="stock-line"><b>${safe(name)}</b><span>${quantity} unidades</span></div>`).join("") || "<p>Aún no hay productos registrados.</p>"}</section>`;
}

function inventoryPanel() {
  const criticalCount = model.inventory.filter((item) => item.stock <= item.minimum).length;
  const pendingOrders = model.purchaseOrders.filter((order) => order.status === "Pendiente").length;
  return `<div class="row g-3 mb-4">
      ${statCard("Total insumos", String(model.inventory.length), "bi-boxes", "text-primary bg-danger-subtle", "Insumos activos registrados")}
      ${statCard("Insumos en stock crítico", String(criticalCount).padStart(2, "0"), "bi-exclamation-triangle", "text-danger bg-danger-subtle", "En el mínimo o por debajo")}
      ${statCard("Órdenes de abastecimiento pendientes", String(pendingOrders).padStart(2, "0"), "bi-truck", "text-warning bg-warning-subtle", "Pendientes de recepción")}
    </div>
    <div class="card border-0 shadow-sm">
      <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div><h2 class="panel-title mb-1">Existencias e insumos críticos</h2><p class="text-secondary small mb-0">Revisa niveles actuales frente al stock mínimo definido.</p></div>
        <div class="d-flex flex-wrap gap-2">
          <div class="input-group input-group-sm" style="width:auto"><span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span><input id="inventorySearch" class="form-control border-start-0" value="${safe(model.inventorySearch)}" placeholder="Buscar insumo..." aria-label="Buscar insumo"></div>
          <button type="button" class="btn btn-outline-primary btn-sm" data-bs-toggle="modal" data-bs-target="#purchaseReceiptModal">${icon("bi-box-arrow-in-down", "me-1")}Registrar Compra / Recepción</button>
          <button type="button" class="btn btn-primary btn-sm" id="generateSupplyOrder">${icon("bi-file-earmark-plus", "me-1")}Generar Orden de Abastecimiento</button>
        </div>
      </div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Insumo</th><th>Unidad de medida</th><th>Stock actual</th><th>Stock mínimo</th><th>Estado</th></tr></thead><tbody id="inventoryTableBody">${inventoryRows()}</tbody></table></div>
    </div>
    <div class="card border-0 shadow-sm mt-3"><div class="card-body pb-2 d-flex justify-content-between align-items-center"><h2 class="panel-title mb-0">Órdenes de abastecimiento</h2><span class="text-secondary small">${pendingOrders} pendientes</span></div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Orden</th><th>Insumos solicitados</th><th>Estado</th></tr></thead><tbody>${model.purchaseOrders.length ? model.purchaseOrders.map((order) => `<tr><td class="fw-semibold">${safe(order.id)}</td><td>${order.items.map(safe).join(", ")}</td><td><span class="status-pill ${order.status === "Pendiente" ? "status-pending" : "status-ready"}">${safe(order.status)}</span></td></tr>`).join("") : '<tr><td colspan="3"><div class="empty-state">No hay órdenes de abastecimiento.</div></td></tr>'}</tbody></table></div>
    </div>
    <div class="card border-0 shadow-sm mt-3"><div class="card-body pb-2"><h2 class="panel-title mb-0">Recepciones recientes y control de calidad</h2></div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Fecha</th><th>Insumo</th><th>Cantidad</th><th>Proveedor</th><th>Control de calidad</th></tr></thead><tbody>${model.receipts.length ? model.receipts.slice().reverse().map((receipt) => `<tr><td>${safe(receipt.date)}</td><td class="fw-semibold">${safe(receipt.ingredient)}<small class="d-block text-secondary">${safe(receipt.orderId || "Compra directa")}</small></td><td>${receipt.quantity} ${safe(receipt.unit)}</td><td>${safe(receipt.supplier || "No indicado")}</td><td><span class="badge ${receipt.quality === "Conforme" ? "bg-success" : "bg-danger"}">${safe(receipt.quality)}</span></td></tr>`).join("") : '<tr><td colspan="5"><div class="empty-state">Aún no hay recepciones registradas.</div></td></tr>'}</tbody></table></div>
    </div>`;
}

function inventoryRows() {
  const query = model.inventorySearch.trim().toLowerCase();
  const items = model.inventory.filter((item) => !query || `${item.name} ${item.unit}`.toLowerCase().includes(query));
  if (!items.length) return `<tr><td colspan="5"><div class="empty-state">${icon("bi-box-seam")}No hay insumos que coincidan con la búsqueda.</div></td></tr>`;
  return items.map((item) => {
    const outOfStock = item.stock <= 0;
    const critical = item.stock <= item.minimum;
    const severe = item.stock < item.minimum * 0.75;
    const badge = outOfStock
      ? '<span class="badge bg-danger">Agotado</span>'
      : critical
        ? `<span class="badge ${severe ? "bg-danger" : "bg-warning text-dark"}">Stock Mínimo</span>`
        : '<span class="badge bg-success">Óptimo</span>';
    return `<tr><td class="fw-semibold">${safe(item.name)}</td><td>${safe(item.unit)}</td><td class="${critical ? "stock-low" : "stock-ok"}">${item.stock} ${safe(item.unit)}</td><td>${item.minimum} ${safe(item.unit)}</td><td>${badge}</td></tr>`;
  }).join("");
}

function filteredSales() {
  const { startDate, endDate } = model.salesFilter;
  return model.sales.filter((sale) => sale.date >= startDate && sale.date <= endDate);
}

function salesPanel() {
  const { startDate, endDate } = model.salesFilter;
  return `<div class="card border-0 shadow-sm mb-3"><div class="card-body">
      <div class="row g-3 align-items-end">
        <div class="col-12 col-md-4"><label for="salesStartDate" class="form-label small fw-semibold">Fecha inicio</label><input id="salesStartDate" type="date" class="form-control" value="${safe(startDate)}" max="${localDateISO()}" required></div>
        <div class="col-12 col-md-4"><label for="salesEndDate" class="form-label small fw-semibold">Fecha fin</label><input id="salesEndDate" type="date" class="form-control" value="${safe(endDate)}" max="${localDateISO()}" required></div>
        <div class="col-12 col-md-4"><button type="button" class="btn btn-primary w-100" id="querySalesReport"><i class="bi bi-search me-1"></i>Consultar</button></div>
      </div>
      <div id="salesDateError" class="alert alert-danger small mt-3 mb-0 d-none" role="alert"></div>
    </div></div>
    <div id="salesReportResults">${salesReportResults()}</div>`;
}

function salesReportResults() {
  const sales = filteredSales();
  const total = sales.reduce((sum, sale) => sum + Number(sale.total), 0);
  const byMethod = [...new Set([...paymentMethods, ...sales.map(sale => sale.method)])].map((method) => ({
    method,
    total: sales.filter((sale) => sale.method === method).reduce((sum, sale) => sum + Number(sale.total), 0)
  }));
  const rows = sales.length ? sales.map((sale) => `<tr>
    <td>${safe(sale.date)}</td><td class="fw-semibold">${safe(sale.receipt)}${sale.orderId ? `<small class="d-block text-secondary">${safe(sale.orderId)}</small>` : ""}</td><td>${safe(sale.customer)}</td><td>${safe(sale.channel)}</td><td>${safe(sale.method)}</td><td class="text-end fw-semibold">${money(sale.total)}</td>
  </tr>`).join("") : '<tr><td colspan="6"><div class="empty-state"><i class="bi bi-receipt"></i>No hay ventas en el periodo seleccionado.</div></td></tr>';
  return `<div class="row g-3 mb-3">
      ${statCard("Total vendido en el periodo", money(total), "bi-cash-stack", "text-success bg-success-subtle", `${sales.length} ventas registradas`)}
      ${byMethod.map((item) => statCard(safe(item.method), money(item.total), item.method === "Efectivo" ? "bi-cash" : item.method === "Tarjeta" ? "bi-credit-card" : "bi-phone", item.method === "Efectivo" ? "text-primary bg-danger-subtle" : item.method === "Tarjeta" ? "text-info bg-info-subtle" : "text-warning bg-warning-subtle", "Total por medio de pago")).join("")}
    </div>
    <div class="card border-0 shadow-sm">
      <div class="card-body pb-2 d-flex flex-wrap justify-content-between align-items-center gap-2"><div><h2 class="panel-title mb-1">Detalle de ventas y cuadre</h2><p class="text-secondary small mb-0">${safe(model.salesFilter.startDate)} al ${safe(model.salesFilter.endDate)}</p></div><button type="button" class="btn btn-primary btn-sm" id="downloadSalesXlsx">Descargar Excel (.xlsx)</button><button type="button" class="btn btn-outline-primary btn-sm" id="downloadSalesPdf"><i class="bi bi-file-earmark-pdf me-1"></i>Descargar Reporte PDF</button></div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Fecha</th><th>N.° comprobante</th><th>Cliente</th><th>Canal</th><th>Método de pago</th><th class="text-end">Total</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
}

function usersView() {
  return `${pageHeader("Equipo del local", "Consulta los permisos de cada integrante del equipo.")}
    <div class="work-panel">${model.users.map(user => ({...model.roles[roleCodes[user.rol]], user:user.nombre, label:model.roles[roleCodes[user.rol]].label + (user.activo ? "" : " · Inactivo")})).map(account => `<details class="queue-order">
    <summary><span><b>${safe(account.user)}</b><small>${safe(account.label)}</small></span><span>Permisos</span>${icon("bi-chevron-down")}</summary>
    <div class="queue-detail">${account.pages.map(page => safe(account.navigationLabels?.[page] || model.navigation.find(item => item.id === page).label)).join(" · ")}</div>
    </details>`).join("")}</div>`;
}

function tablesView() {
  const count = getTableCount();
  const baseUrl = typeof window !== "undefined" ? window.location.href : "http://localhost/";
  const cards = Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const label = `Mesa ${String(n).padStart(2, "0")}`;
    const url = buildTableMenuUrl(n, baseUrl);
    const svg = renderQrSvg(url, { size: 180, margin: 2 });
    return `<div class="col-12 col-sm-6 col-md-4 col-xl-3 qr-card-col">
      <article class="card border-0 shadow-sm h-100 qr-table-card">
        <div class="card-body d-flex flex-column align-items-center text-center">
          <div class="qr-card-badge mb-2">${safe(label)}</div>
          <div class="qr-svg-wrap mb-2">${svg}</div>
          <code class="qr-short-url small text-secondary mb-3">${safe(url)}</code>
          <div class="qr-card-actions d-grid gap-2 w-100 mt-auto">
            <button type="button" class="btn btn-primary btn-sm touch-action-btn" data-download-qr="${n}">${icon("bi-download", "me-1")}Descargar QR (PNG)</button>
            <div class="d-flex gap-2">
              <a class="btn btn-outline-secondary btn-sm flex-fill touch-action-btn" href="../mesa/?m=${n}" target="_blank" rel="noopener noreferrer">${icon("bi-box-arrow-up-right", "me-1")}Ver menú</a>
              <button type="button" class="btn btn-outline-primary btn-sm flex-fill touch-action-btn" data-copy-qr-url="${safe(url)}">${icon("bi-clipboard", "me-1")}Copiar link</button>
            </div>
          </div>
        </div>
      </article>
    </div>`;
  }).join("");

  return `${pageHeader("Mesas y QR", "Configura la cantidad de mesas del salón, descarga o imprime sus códigos QR.")}
    <section class="card border-0 shadow-sm mb-4 qr-config-card">
      <div class="card-body">
        <form id="tableConfigForm" class="row g-3 align-items-end">
          <div class="col-12 col-sm-6 col-md-4">
            <label for="tableCountInput" class="form-label small fw-semibold">Cantidad de mesas del local (1–50)</label>
            <input id="tableCountInput" type="number" min="1" max="50" step="1" class="form-control" value="${count}" required>
          </div>
          <div class="col-12 col-sm-6 col-md-auto">
            <button type="submit" class="btn btn-primary touch-action-btn w-100" id="saveTableCountButton">${icon("bi-check2", "me-1")}Guardar mesas</button>
          </div>
          <div class="col-12 col-md-auto ms-md-auto">
            <button type="button" class="btn btn-outline-primary touch-action-btn w-100" id="printAllQrButton">${icon("bi-printer", "me-1")}Imprimir todos los QR</button>
          </div>
        </form>
      </div>
    </section>
    <div class="row g-3 qr-print-grid">${cards}</div>`;
}

const views = { dashboard: dashboardView, orders: ordersView, tables: tablesView, products: productsView, inventory: inventoryView, sales: salesView, users: usersView, reports: reportsView };

function renderPage() {
  if (!model.sessionActive) return;
  if (!role().pages.includes(model.currentPage)) model.currentPage = "dashboard";
  renderNavigation();
  renderUrgentAlertBanner();
  const content = document.getElementById("appContent");
  const openQueueOrderIds = new Set(
    [...content.querySelectorAll("details.queue-order[open][data-order-id]")].map((el) => el.dataset.orderId)
  );
  content.innerHTML = views[model.currentPage]();
  for (const details of content.querySelectorAll("details.queue-order[data-order-id]")) {
    if (openQueueOrderIds.has(details.dataset.orderId)) details.open = true;
  }
  if (model.currentPage === "orders") {
    if (["admin", "waiter"].includes(model.currentRole)) updateOrderEntryView();
    else if (model.currentRole === "cook") updateKitchenWaitTimers();
    else if (document.getElementById("orderTableBody")) updateOrderTable();
  }
  if (model.currentPage === "inventory") updateInventoryTable();
}

function updateOrderTable() {
  const searchInput = document.getElementById("orderSearch");
  const statusSelect = document.getElementById("orderStatusFilter");
  if (searchInput) model.orderSearch = searchInput.value;
  if (statusSelect) model.orderStatusFilter = statusSelect.value;
  const search = model.orderSearch.trim().toLowerCase();
  const status = model.orderStatusFilter;
  const filtered = getVisibleOrders().filter((order) => (!status || order.status === status) &&
    `${order.id} ${order.customer} ${order.product}`.toLowerCase().includes(search));
  document.getElementById("orderTableBody").innerHTML = orderRows(filtered);
  document.getElementById("orderCount").textContent = `${filtered.length} ${filtered.length === 1 ? "pedido" : "pedidos"}`;
}

function updateInventoryTable() {
  const tableBody = document.getElementById("inventoryTableBody");
  if (tableBody) tableBody.innerHTML = inventoryRows();
}

async function submitSalesQuery() {
  if (!model.sessionActive || model.currentRole !== "admin") return;
  const startDate = document.getElementById("salesStartDate").value;
  const endDate = document.getElementById("salesEndDate").value;
  const today = localDateISO();
  const error = document.getElementById("salesDateError");
  if (!startDate || !endDate) {
    error.textContent = "Selecciona la fecha de inicio y la fecha de fin.";
  } else if (startDate > today || endDate > today) {
    error.textContent = "El rango no puede incluir fechas futuras.";
  } else if (startDate > endDate) {
    error.textContent = "La fecha de inicio no puede ser posterior a la fecha de fin.";
  } else {
    model.sales = await rpc("ventas_intervalo",{desde:startDate,hasta:endDate});
    model.salesFilter = { startDate, endDate };
    error.classList.add("d-none");
    document.getElementById("salesReportResults").innerHTML = salesReportResults();
    return true;
  }
  error.classList.remove("d-none");
}

function generateSupplyOrder() {
  if (!model.sessionActive || model.currentRole !== "admin") return;
  const requested = new Set(model.purchaseOrders.filter(o => o.status === "Pendiente").flatMap(o => o.items.filter(i => !o.received?.includes(i))));
  const criticalItems = model.inventory.filter(item => item.stock <= item.minimum && !requested.has(item.name)).map(item => item.name);
  if (!criticalItems.length) {
    showToast("Todos los insumos críticos ya están cubiertos o sobre el mínimo.", "warning");
    return;
  }
  commit("solicitar_abastecimiento",{p_insumos:model.inventory.filter(i=>criticalItems.includes(i.name)).map(i=>i.id)});
}

function registerPurchaseReceipt(event) {
  event.preventDefault();
  if (!model.sessionActive || model.currentRole !== "admin") return;
  const modalError = document.getElementById("purchaseReceiptError");
  clearInlineError(modalError);
  const ingredientName = document.getElementById("purchaseIngredient").value;
  const quantity = Number(document.getElementById("purchaseQuantity").value);
  const supplier = document.getElementById("purchaseSupplier").value.trim();
  const quality = document.querySelector('input[name="purchaseQuality"]:checked')?.value;
  const ingredient = model.inventory.find((item) => item.name === ingredientName);
  if (!ingredient || !Number.isFinite(quantity) || quantity <= 0 || !supplier || !quality) {
    showInlineError(modalError, "Completa insumo, cantidad válida, proveedor y control de calidad.");
    return;
  }
  const accepted = quality === "Conforme";
  const orderId = document.getElementById("receiptOrder").value;
  const purchase = model.purchaseOrders.find(o => o.id === orderId && o.status === "Pendiente");
  if (orderId && (!purchase || !purchase.items.includes(ingredientName) || purchase.received?.includes(ingredientName))) {
    showInlineError(modalError, "La orden o el insumo seleccionado ya no está pendiente de recepción.");
    return;
  }
  const form=event.currentTarget;
  const signature=JSON.stringify([orderId,ingredient.id,supplier,quantity,accepted,document.getElementById("receiptComplete").checked]);
  if (form.dataset.signature!==signature) { form.dataset.requestId=crypto.randomUUID(); form.dataset.signature=signature; }
  commit("recibir_insumo",{p_id:form.dataset.requestId,p_orden:orderId || null,p_insumo:ingredient.id,p_proveedor:supplier,
    p_cantidad:quantity,p_conforme:accepted,p_completa:Boolean(purchase && document.getElementById("receiptComplete").checked)},()=>{
    delete form.dataset.signature;
    bootstrap.Modal.getInstance(document.getElementById("purchaseReceiptModal")).hide();
  }, (err) => showInlineError(modalError, err.message || "No se pudo registrar la recepción."));
}

function downloadSalesReport() {
  if (!model.sessionActive || model.currentRole !== "admin") return;
  window.print();
}

function showToast(message, type = "success") {
  const toastRegion = document.getElementById("toastRegion");
  if (!toastRegion) return;
  while (toastRegion.children.length >= 3) {
    toastRegion.firstElementChild?.remove();
  }
  const toastElement = document.createElement("div");
  toastElement.className = `toast align-items-center text-bg-${type} border-0`;
  toastElement.setAttribute("role", "status");
  const closeClass = ["warning", "info"].includes(type) ? "" : "btn-close-white";
  toastElement.innerHTML = `<div class="d-flex"><div class="toast-body">${icon(type === "success" ? "bi-check-circle-fill" : type === "warning" ? "bi-exclamation-triangle-fill" : "bi-info-circle-fill", "me-2")}${safe(message)}</div><button type="button" class="btn-close ${closeClass} me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar"></button></div>`;
  toastRegion.appendChild(toastElement);
  const toast = new bootstrap.Toast(toastElement, { delay: 3800 });
  toastElement.addEventListener("hidden.bs.toast", () => toastElement.remove(), { once: true });
  toast.show();
}

function formatAlertTime(timestamp) {
  try {
    return new Intl.DateTimeFormat("es-PE", {
      timeZone: "America/Lima",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date(timestamp || Date.now()));
  } catch {
    return "";
  }
}

function renderAlertsUI(state) {
  const soundButton = document.getElementById("soundToggleButton");
  if (soundButton) {
    const enabled = Boolean(state.soundEnabled);
    soundButton.setAttribute("aria-pressed", String(enabled));
    soundButton.setAttribute("aria-label", enabled ? "Silenciar alertas de sonido" : "Activar alertas de sonido");
    soundButton.title = enabled ? "Alertas sonoras activadas" : "Alertas sonoras silenciadas";
    const iconEl = soundButton.querySelector("i");
    if (iconEl) iconEl.className = `bi ${enabled ? "bi-volume-up-fill" : "bi-volume-mute-fill"}`;
  }

  const badge = document.getElementById("alertsUnreadBadge");
  if (badge) {
    const unread = Number(state.unreadCount) || 0;
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.classList.toggle("d-none", unread <= 0);
  }

  const list = document.getElementById("alertsList");
  if (list) {
    if (!state.items?.length) {
      list.innerHTML = '<div class="alerts-empty small text-secondary p-3 text-center">Sin alertas nuevas en este turno.</div>';
    } else {
      list.innerHTML = state.items.map((item) => {
        const glyph = item.kind === "ready"
          ? "bi-check-circle-fill text-success"
          : item.kind === "warning" || String(item.kind).startsWith("urgent_")
            ? "bi-exclamation-triangle-fill text-danger"
            : "bi-receipt text-primary";
        return `<button type="button" class="alert-item ${item.read ? "" : "is-unread"}" ${item.orderId ? `data-alert-order-id="${safe(item.orderId)}"` : ""}>
          <i class="bi ${glyph} alert-item-icon" aria-hidden="true"></i>
          <div class="alert-item-body">
            <div class="d-flex justify-content-between gap-2"><strong>${safe(item.title)}</strong><small>${safe(formatAlertTime(item.createdAt))}</small></div>
            <div class="small text-secondary">${safe(item.message)}</div>
          </div>
        </button>`;
      }).join("");
    }
  }

  const permBtn = document.getElementById("alertsBrowserPermButton");
  if (permBtn) {
    const perm = state.browserPermission;
    if (perm === "unsupported") {
      permBtn.classList.add("d-none");
    } else if (perm === "granted") {
      permBtn.classList.remove("d-none");
      permBtn.disabled = true;
      permBtn.innerHTML = '<i class="bi bi-check-circle me-1" aria-hidden="true"></i>Avisos activos';
    } else if (perm === "denied") {
      permBtn.classList.remove("d-none");
      permBtn.disabled = false;
      permBtn.innerHTML = '<i class="bi bi-bell-slash me-1" aria-hidden="true"></i>Avisos bloqueados';
    } else {
      permBtn.classList.remove("d-none");
      permBtn.disabled = false;
      permBtn.innerHTML = '<i class="bi bi-bell me-1" aria-hidden="true"></i>Activar avisos del navegador';
    }
  }
  renderUrgentAlertBanner();
}

const notifications = createNotificationManager({ onChange: renderAlertsUI });

function unsubscribeShiftRealtime() {
  if (realtimeDebounceTimer) {
    clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = null;
  }
  if (shiftChannel && db) {
    try {
      if (typeof db.removeChannel === "function") db.removeChannel(shiftChannel);
      else if (typeof shiftChannel.unsubscribe === "function") shiftChannel.unsubscribe();
    } catch {}
  }
  shiftChannel = null;
}

function scheduleRealtimeRefresh() {
  if (!model.sessionActive || document.visibilityState !== "visible") return;
  if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
  realtimeDebounceTimer = setTimeout(async () => {
    realtimeDebounceTimer = null;
    if (!model.sessionActive || busy || liveRefreshing) return;
    liveRefreshing = true;
    try {
      await refresh({ notifyOffline: false });
      if (model.sessionActive && !shouldPauseDomRender()) {
        renderPage();
      }
    } catch {
      // Degradar silenciosamente si Realtime falla
    } finally {
      liveRefreshing = false;
    }
  }, 800);
}

function subscribeShiftRealtime() {
  unsubscribeShiftRealtime();
  if (!db || typeof db.channel !== "function" || !model.sessionActive) return;
  try {
    shiftChannel = db
      .channel("shift-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "pedidos" }, scheduleRealtimeRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "incidencias" }, scheduleRealtimeRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "solicitudes_mesa" }, scheduleRealtimeRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "llamados_mesa" }, scheduleRealtimeRefresh)
      .subscribe(() => {});
  } catch {
    shiftChannel = null;
  }
}

function resetComanda() {
  delete model.comanda.requestId;
  model.comanda.items = [];
  model.comanda.channel = "Salón - Mesa 01";
  model.comanda.customer = "";
  model.comanda.address = "";
  model.comanda.editingOrderId = null;
  model.comanda.confirmingRequestId = null;
}

function sendComanda() {
  const error = document.getElementById("comandaError");
  const addressInput = document.getElementById("deliveryAddress");
  const customerInput = document.getElementById("orderCustomer");
  if (!model.comanda.items.length) return;
  if (model.comanda.customer.trim() && !isValidCustomerName(model.comanda.customer)) {
    customerInput.classList.add("is-invalid");
    error.textContent = "Ingresa un nombre de cliente válido (mínimo 2 letras, sin números ni símbolos).";
    error.classList.remove("d-none");
    customerInput.focus();
    return;
  }
  if (model.comanda.channel === "Delivery" && !model.comanda.address.trim()) {
    addressInput.classList.add("is-invalid");
    error.textContent = "Ingresa la dirección para enviar este pedido por delivery.";
    error.classList.remove("d-none");
    addressInput.focus();
    return;
  }
  const items = model.comanda.items.map((item) => {
    const product = model.products.find((entry) => entry.id === item.productId);
    return product ? { productId: product.id, name: product.name, category: product.category, price: product.price, quantity: item.quantity, note: item.note.trim() } : null;
  }).filter(Boolean);
  if (items.some(item => !model.products.find(product => product.id === item.productId)?.available)) {
    error.textContent = "Retira los productos agotados antes de enviar la comanda.";
    error.classList.remove("d-none");
    return;
  }
  if (!items.length) return;
  error.classList.add("d-none");
  const draft = model.comanda;
  const channel = draft.channel === "Delivery" ? "delivery" : draft.channel === "Para llevar" ? "recojo" : "salon";
  draft.requestId ??= crypto.randomUUID();
  const isConfirmingQr = Boolean(draft.confirmingRequestId);
  const isEdit = Boolean(draft.editingOrderId);
  const rpcName = isEdit ? "editar_pedido" : "registrar_pedido";
  const rpcArgs = {
    p_id: draft.editingOrderId || draft.requestId, p_canal: channel,
    p_items: items.map(i => ({ producto: i.productId, cantidad: i.quantity, observacion: i.note })),
    p_contacto: { cliente: draft.customer.trim(), direccion: channel === "delivery" ? draft.address.trim() : null, mesa: channel === "salon" ? draft.channel : null }
  };
  const queueOrderOffline = () => {
    const userId = profile?.usuario;
    const op = { id: rpcArgs.p_id, rpcName: "registrar_pedido", args: rpcArgs, summary: `Nuevo pedido (${draft.channel})`, userId };
    enqueueOfflineOp(op, undefined, userId);
    applyOfflineOpLocally(op);
    resetComanda();
    renderPage();
    updateSyncStatus();
    showToast("Sin Wi-Fi: pedido guardado en cola para sincronizar.", "warning");
  };
  operation(async () => {
    if (isConfirmingQr) {
      await confirmTableRequest({
        requestId: draft.confirmingRequestId,
        items: rpcArgs.p_items,
        customer: draft.customer.trim() || null
      });
      resetComanda();
      await refresh();
      renderPage();
      showToast("Pedido QR confirmado y enviado a cocina.");
      return;
    }
    if (!isEdit && typeof navigator !== "undefined" && navigator.onLine === false) {
      queueOrderOffline();
      return;
    }
    try {
      await rpc(rpcName, rpcArgs);
      resetComanda();
      await refresh();
      renderPage();
      showToast("Cambios guardados.");
    } catch (err) {
      if (!isEdit && isNetworkFailure(err)) {
        queueOrderOffline();
        return;
      }
      error.textContent = err.message || "No se pudo enviar la comanda.";
      error.classList.remove("d-none");
      if (isEdit) {
        try {
          await refresh();
          renderPage();
        } catch { /* mantener mensaje de error principal */ }
      }
    }
  });
}

function beginOrderEdit(orderId) {
  const order = model.orders.find((item) => item.id === orderId);
  if (!order || !canModifyOrder(order)) {
    showToast("No se pueden modificar hamburguesas ni pedidos que ya estén en preparación.", "warning");
    return;
  }
  const existingItems = order.items?.length
    ? order.items
    : model.products.filter((product) => product.name === order.product).slice(0, 1).map((product) => ({
      productId: product.id,
      quantity: 1,
      note: ""
    }));
  if (!existingItems.length) {
    showToast("No se pudieron cargar los productos de este pedido.", "warning");
    return;
  }
  model.comanda.items = existingItems.map((item) => ({ productId: item.productId, quantity: item.quantity, note: item.note || "" }));
  model.comanda.channel = normalizeOrderChannel(order.channel);
  model.comanda.customer = order.customer === "Cliente mostrador" ? "" : order.customer;
  model.comanda.address = order.address || "";
  model.comanda.editingOrderId = order.id;
  renderPage();
  document.getElementById("orderChannel").focus();
}

function showLoginError(message) {
  document.getElementById("loginErrorMessage").textContent = message;
  document.getElementById("loginError").classList.remove("d-none");
}

function clearLoginError() {
  document.getElementById("loginError").classList.add("d-none");
  document.getElementById("loginUsername").classList.remove("is-invalid");
  document.getElementById("loginPassword").classList.remove("is-invalid");
  document.querySelector("#loginUsername").parentElement.querySelector(".invalid-feedback").textContent = "Ingresa tu correo del equipo.";
  document.querySelector("#loginPassword").parentElement.querySelector(".invalid-feedback").textContent = "Ingresa tu contraseña.";
}

function login(roleId) {
  const station = { admin: "gerencia", waiter: "mesas", cook: "cocina", delivery: "reparto" }[roleId];
  const stationLink = document.getElementById("stationAppLink");
  stationLink.href = "./?app=" + station;
  stationLink.lastChild.textContent = "App de " + station.charAt(0).toUpperCase() + station.slice(1);
  stageFilter = "";
  kitchenFilter = "Activos";
  activeOrdersFilter = "Todos";
  model.currentRole = roleId;
  model.currentPage = "dashboard";
  model.sessionActive = true;
  prevSnapshot = captureShiftBaseline();
  hasShiftBaseline = true;
  syncPersistentAlarm();
  subscribeShiftRealtime();
  document.body.classList.remove("login-mode");
  document.getElementById("loginScreen").classList.add("d-none");
  document.getElementById("appShell").classList.remove("d-none");
  renderPage();
}

function logout() {
  const pendingForUser = profile?.usuario ? getOfflineQueue(undefined, profile.usuario).length : 0;
  unsubscribeShiftRealtime();
  hasShiftBaseline = false;
  prevSnapshot = null;
  profile = null;
  model.sessionActive = false;
  if (typeof localStorage !== "undefined") {
    try { localStorage.removeItem(SHIFT_CACHE_KEY); } catch {}
  }
  notifications.clear();
  Object.assign(model,{products:[],orders:[],users:[],inventory:[],sales:[],stockIncidents:[],deliveryIncidents:[],receipts:[],purchaseOrders:[],tableRequests:[],tableCalls:[]});
  document.getElementById("appContent").replaceChildren();
  model.currentRole = null;
  model.currentPage = "dashboard";
  resetComanda();
  model.orderSearch = "";
  model.orderStatusFilter = "";
  model.activeOrdersSearch = "";
  model.inventorySearch = "";
  model.comanda.category = "Todas";
  model.comanda.search = "";
  kitchenFilter = "Activos";
  activeOrdersFilter = "Todos";
  renderUrgentAlertBanner();
  updateSyncStatus();
  document.getElementById("appShell").classList.add("d-none");
  document.getElementById("loginScreen").classList.remove("d-none");
  document.body.classList.add("login-mode");
  document.getElementById("loginForm").reset();
  document.getElementById("loginPassword").type = "password";
  document.querySelector("#togglePassword i").className = "bi bi-eye";
  document.getElementById("togglePassword").setAttribute("aria-label", "Mostrar contraseña");
  document.getElementById("togglePassword").setAttribute("aria-pressed", "false");
  clearLoginError();
  if (pendingForUser > 0) {
    showToast(`Cerraste sesión con ${pendingForUser} operación(es) pendiente(s) de sincronizar; quedan guardadas para tu usuario.`, "warning");
  }
}

document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearLoginError();
  const usernameInput = document.getElementById("loginUsername");
  const passwordInput = document.getElementById("loginPassword");
  const username = usernameInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  if (!username) usernameInput.classList.add("is-invalid");
  if (!password) passwordInput.classList.add("is-invalid");
  if (!username || !password) return;

  if (!db) { showLoginError("El acceso está pendiente de configuración por la administración."); return; }
  const button = event.currentTarget.querySelector("[type=submit]");
  if (button.disabled) return;
  button.disabled = true;
  try {
    const {user} = await result(db.auth.signInWithPassword({email:username,password}));
    profile = await result(db.from("personal").select("*").eq("usuario",user.id).eq("activo",true).maybeSingle());
    if (!profile || !roleCodes[profile.rol]) throw new Error("No tienes un perfil activo. Consulta con la administración.");
    const roleId=roleCodes[profile.rol];
    Object.assign(model.roles[roleId],{user:profile.nombre,initials:profile.nombre.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join("")});
    model.salesFilter={startDate:localDateISO(-6),endDate:localDateISO()};
    await refresh();
    passwordInput.value = "";
    login(roleId);
  } catch(error) {
    profile=null;
    await db.auth.signOut({scope:"local"});
    showLoginError(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos." : error.message);
  } finally { button.disabled = false; }
});

document.getElementById("loginForm").addEventListener("input", (event) => {
  if (event.target.matches("#loginUsername, #loginPassword")) {
    event.target.classList.remove("is-invalid");
    clearLoginError();
  }
});

document.getElementById("togglePassword").addEventListener("click", (event) => {
  const passwordInput = document.getElementById("loginPassword");
  const visible = passwordInput.type === "password";
  passwordInput.type = visible ? "text" : "password";
  event.currentTarget.setAttribute("aria-label", visible ? "Ocultar contraseña" : "Mostrar contraseña");
  event.currentTarget.setAttribute("aria-pressed", String(visible));
  event.currentTarget.querySelector("i").className = `bi ${visible ? "bi-eye-slash" : "bi-eye"}`;
});

function canCollect(order) {
  if (!model.sessionActive || !order || order.paid) return false;
  if (model.currentRole === "delivery") return order.status === "En camino" && order.channel === "Delivery" && order.assignedId === profile.usuario;
  return ["admin", "waiter"].includes(model.currentRole) && order.status === "Listo" && order.channel !== "Delivery";
}

let paymentOpener = null;
function openCollection(order) {
  if (!canCollect(order)) return;
  paymentOpener = document.activeElement;
  const dialog = document.getElementById("paymentDialog");
  dialog.dataset.orderId = order.id;
  dialog.querySelector("form").reset();
  clearInlineError(document.getElementById("paymentDialogError"));
  document.getElementById("paymentSummary").textContent = `${formatOrderCode(order.id)} · ${formatCustomerName(order.customer)} · ${money(order.total)}`;
  dialog.showModal();
}

const paymentDialog = document.getElementById("paymentDialog");
paymentDialog.querySelector(".payment-close").addEventListener("click", () => paymentDialog.close());
paymentDialog.addEventListener("close", () => {
  clearInlineError(document.getElementById("paymentDialogError"));
  const target = paymentOpener?.isConnected
    ? paymentOpener
    : document.querySelector(`[data-collect="${CSS.escape(paymentDialog.dataset.orderId || "")}"]`) || document.getElementById("appContent");
  target?.focus({ preventScroll: true });
  paymentOpener = null;
});
paymentDialog.querySelector("form").addEventListener("submit", event => {
  event.preventDefault();
  const dialogError = document.getElementById("paymentDialogError");
  clearInlineError(dialogError);
  const order = model.orders.find(o => o.id === paymentDialog.dataset.orderId);
  const method = event.target.elements.method.value;
  if (!canCollect(order) || !paymentMethods.includes(method) || model.sales.some(s => s.orderId === order.id)) {
    showInlineError(dialogError, "Selecciona un medio de pago válido para este pedido.");
    return;
  }
  commit("cobrar_pedido",{p_pedido:order.id,p_medio:method},()=>paymentDialog.close(),(err)=>showInlineError(dialogError, err.message || "No se pudo registrar el cobro."));
});

document.addEventListener("click", (event) => {
  const sectionButton = event.target.closest("[data-pos-section]");
  if (sectionButton) {
    const section = document.getElementById(sectionButton.dataset.posSection);
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start", behavior: "instant" });
    return;
  }
  const stageButton = event.target.closest("[data-stage]");
  if (stageButton && model.sessionActive && model.currentPage === "dashboard" && shiftStages[model.currentRole]) {
    stageFilter = stageButton.dataset.stage;
    renderPage();
    document.querySelector('[data-stage="' + stageFilter + '"]')?.focus({ preventScroll: true });
    return;
  }
  const queue = event.target.closest("[data-queue]");
  if (queue && model.currentRole === "admin") {
    queueFilter = queue.dataset.queue;
    document.querySelectorAll("[data-queue]").forEach(b => b.setAttribute("aria-pressed", String(b === queue)));
    document.getElementById("shiftQueue").innerHTML = queueContent();
    return;
  }
  const collect = event.target.closest("[data-collect]");
  if (collect) { openCollection(model.orders.find(o => o.id === collect.dataset.collect)); return; }
  if (event.target.closest("#generateSupplyOrder")) {
    generateSupplyOrder();
    return;
  }
  if (event.target.closest("#querySalesReport")) {
    operation(submitSalesQuery);
    return;
  }
  if (event.target.closest("#downloadSalesXlsx")) {
    operation(async()=>{
      if (!(await submitSalesQuery())) return;
      if (!model.sales.length) {
        showToast("No hay ventas en el periodo seleccionado para exportar.", "warning");
        return;
      }
      await exportSales(model.sales,model.salesFilter.startDate,model.salesFilter.endDate);
    });
    return;
  }
  if (event.target.closest("#downloadSalesPdf")) {
    downloadSalesReport();
    return;
  }
  const reportOrder = event.target.closest("[data-report-order]");
  if (reportOrder) {
    model.currentIncidentOrderId = reportOrder.dataset.reportOrder;
    document.getElementById("incidentOrderLabel").textContent = `Comanda ${formatOrderCode(model.currentIncidentOrderId)}`;
  }
  if (event.target.closest("#soundToggleButton")) {
    const enabled = notifications.toggleSound();
    showToast(enabled ? "Alertas sonoras activadas." : "Alertas sonoras silenciadas.", "info");
    return;
  }
  if (event.target.closest("#alertsMarkReadButton")) {
    notifications.markAllRead();
    return;
  }
  if (event.target.closest("#alertsTestSoundButton")) {
    notifications.testAlert();
    showToast("Alerta de prueba reproducida.", "info");
    return;
  }
  if (event.target.closest("#alertsBrowserPermButton")) {
    notifications.requestBrowserPermission().then((perm) => {
      if (perm === "granted") showToast("Avisos del navegador activados.", "success");
      else if (perm === "denied") showToast("El navegador bloqueó las notificaciones. Habílitalas en la configuración del sitio.", "warning");
      else if (perm === "unsupported") showToast("Este navegador no soporta notificaciones del sistema.", "warning");
    });
    return;
  }
  const alertItem = event.target.closest("[data-alert-order-id]");
  if (alertItem && model.sessionActive) {
    notifications.markAllRead();
    if (role().pages.includes("orders")) {
      model.currentPage = "orders";
      renderPage();
    }
    return;
  }
  if (event.target.closest("#silenceAlarmButton")) {
    notifications.silenceCurrentAlarm();
    return;
  }
  const confirmReqBtn = event.target.closest("[data-confirm-table-request]");
  if (confirmReqBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    const requestId = confirmReqBtn.dataset.confirmTableRequest;
    operation(async () => {
      await confirmTableRequest({ requestId });
      await refresh();
      renderPage();
      showToast("Pedido QR confirmado y enviado a cocina.");
    });
    return;
  }
  const editReqBtn = event.target.closest("[data-edit-table-request]");
  if (editReqBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    const req = (model.tableRequests || []).find((r) => r.id === editReqBtn.dataset.editTableRequest);
    if (!req) return;
    const reqItems = Array.isArray(req.items) ? req.items : [];
    const mappedItems = reqItems
      .map((line) => ({
        productId: line.producto || line.productId,
        quantity: Math.max(1, Number(line.cantidad ?? line.quantity) || 1),
        note: String(line.observacion || line.note || "")
      }))
      .filter((item) => Boolean(item.productId));
    model.comanda.items = mappedItems;
    model.comanda.channel = normalizeOrderChannel(tableLabelFromChannelOrNum(req));
    model.comanda.customer = req.cliente || "";
    model.comanda.address = "";
    model.comanda.editingOrderId = null;
    model.comanda.confirmingRequestId = req.id;
    model.currentPage = "orders";
    renderPage();
    document.getElementById("posDraft")?.scrollIntoView({ block: "start", behavior: "instant" });
    document.getElementById("orderChannel")?.focus({ preventScroll: true });
    return;
  }
  const rejectReqBtn = event.target.closest("[data-reject-table-request]");
  if (rejectReqBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    const requestId = rejectReqBtn.dataset.rejectTableRequest;
    operation(async () => {
      await rejectTableRequest(requestId);
      if (model.comanda.confirmingRequestId === requestId) resetComanda();
      await refresh();
      renderPage();
      showToast("Solicitud QR descartada.", "info");
    });
    return;
  }
  const attendCallBtn = event.target.closest("[data-attend-table-call]");
  if (attendCallBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    const callId = attendCallBtn.dataset.attendTableCall;
    operation(async () => {
      await attendTableCall(callId);
      await refresh();
      renderPage();
      showToast("Llamado de mesa atendido.");
    });
    return;
  }
  if (event.target.closest("#clearMenuSearch")) {
    model.comanda.search = "";
    const input = document.getElementById("menuSearch");
    if (input) {
      input.value = "";
      input.focus();
    }
    renderMenuProducts();
    return;
  }
  if (event.target.closest("#clearComandaButton")) {
    model.comanda.items = [];
    renderComanda();
    renderMenuProducts();
    return;
  }
  if (event.target.closest("#clearActiveOrdersSearch")) {
    model.activeOrdersSearch = "";
    const input = document.getElementById("activeOrdersSearch");
    if (input) {
      input.value = "";
      input.focus();
    }
    renderActiveOrders();
    return;
  }
  if (event.target.closest("#printAllQrButton") && model.sessionActive && model.currentRole === "admin") {
    window.print();
    return;
  }
  const downloadQrBtn = event.target.closest("[data-download-qr]");
  if (downloadQrBtn && model.sessionActive && model.currentRole === "admin") {
    const tableNumber = Number(downloadQrBtn.dataset.downloadQr);
    const baseUrl = typeof window !== "undefined" ? window.location.href : "http://localhost/";
    const url = buildTableMenuUrl(tableNumber, baseUrl);
    operation(async () => {
      const dataUrl = await renderTableQrCardDataUrl({
        tableNumber,
        url,
        logoSrc: "../assets/images/web/logo.webp"
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `burgers-gm-mesa-${String(tableNumber).padStart(2, "0")}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
    });
    return;
  }
  const copyQrBtn = event.target.closest("[data-copy-qr-url]");
  if (copyQrBtn) {
    const url = copyQrBtn.dataset.copyQrUrl;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url)
        .then(() => showToast("Enlace copiado al portapapeles."))
        .catch(() => showToast("No se pudo copiar automáticamente.", "warning"));
    } else {
      showToast(url, "info");
    }
    return;
  }
  const kitchenFilterBtn = event.target.closest("[data-kitchen-filter]");
  if (kitchenFilterBtn && model.sessionActive && model.currentRole === "cook") {
    kitchenFilter = kitchenFilterBtn.dataset.kitchenFilter;
    renderPage();
    return;
  }
  const selectChannelBtn = event.target.closest("[data-select-channel]");
  if (selectChannelBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    const channel = selectChannelBtn.dataset.selectChannel;
    model.comanda.channel = channel;
    const channelSelect = document.getElementById("orderChannel");
    if (channelSelect) channelSelect.value = channel;
    const delivery = channel === "Delivery";
    const addressField = document.getElementById("deliveryAddressField");
    const addressInput = document.getElementById("deliveryAddress");
    if (addressField) addressField.classList.toggle("d-none", !delivery);
    if (addressInput) {
      addressInput.required = delivery;
      addressInput.classList.remove("is-invalid");
    }
    document.getElementById("comandaError")?.classList.add("d-none");
    const channelTitle = document.getElementById("comandaChannelTitle");
    if (channelTitle && !model.comanda.editingOrderId) channelTitle.textContent = channel;
    renderTableMap();
    return;
  }
  const activeFilterBtn = event.target.closest("[data-active-order-filter]");
  if (activeFilterBtn && model.sessionActive && ["admin", "waiter"].includes(model.currentRole)) {
    activeOrdersFilter = activeFilterBtn.dataset.activeOrderFilter;
    document.querySelectorAll("[data-active-order-filter]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn === activeFilterBtn));
    });
    renderActiveOrders();
    return;
  }
  const noteChipBtn = event.target.closest("[data-note-chip]");
  if (noteChipBtn) {
    const item = model.comanda.items.find((entry) => entry.productId === noteChipBtn.dataset.productId);
    if (!item) return;
    item.note = toggleNoteChip(item.note, noteChipBtn.dataset.noteChip);
    renderComanda();
    return;
  }
  const kitchenAdvance = event.target.closest("[data-kitchen-advance]");
  if (kitchenAdvance) {
    const order = model.orders.find((item) => item.id === kitchenAdvance.dataset.kitchenAdvance);
    const nextStatus = { "Pendiente": "En preparación", "En preparación": "Listo" };
    if (!model.sessionActive || model.currentRole !== "cook") return;
    if (order && ["Pendiente", "En preparación"].includes(order.status) && nextStatus[order.status]) {
      commit("avanzar_pedido",{p_pedido:order.id,p_destino:order.status==="Pendiente"?"preparando":"listo"});
    } else if (order) {
      showToast("Esta comanda ya no puede avanzar de estado.", "warning");
    }
    return;
  }
  const deliveryNext = event.target.closest("[data-delivery-next]");
  if (deliveryNext) {
    if (!model.sessionActive || model.currentRole !== "delivery") return;
    const order = getVisibleOrders().find((item) => item.id === deliveryNext.dataset.deliveryNext);
    if (!order || !["Listo", "En camino"].includes(order.status)) return;
    if (order.status === "En camino") {
      openCollection(order);
      return;
    }
    commit("avanzar_pedido",{p_pedido:order.id,p_destino:"en_camino"});
    return;
  }
  const deliveryIncident = event.target.closest("[data-delivery-incident]");
  if (deliveryIncident) {
    if (!model.sessionActive || model.currentRole !== "delivery") return;
    const form = document.getElementById(`delivery-incident-${deliveryIncident.dataset.deliveryIncident}`);
    if (form) { form.classList.toggle("d-none"); if (!form.classList.contains("d-none")) form.querySelector("textarea").focus(); }
    return;
  }
  const saveDeliveryIncident = event.target.closest("[data-save-delivery-incident]");
  if (saveDeliveryIncident) {
    if (!model.sessionActive || model.currentRole !== "delivery") return;
    const order = getVisibleOrders().find((item) => item.id === saveDeliveryIncident.dataset.saveDeliveryIncident);
    const detail = document.getElementById(`delivery-incident-text-${saveDeliveryIncident.dataset.saveDeliveryIncident}`)?.value.trim();
    if (!order || !detail) { showToast("Describe la incidencia antes de guardarla.", "warning"); return; }
    commit("reportar_incidencia",{p_pedido:order.id,p_detalle:detail});
    return;
  }
  const menuCategory = event.target.closest("[data-menu-category]");
  if (menuCategory) {
    model.comanda.category = menuCategory.dataset.menuCategory;
    document.querySelectorAll("#menuCategories [data-menu-category]").forEach((button) => {
      button.classList.toggle("active", button.dataset.menuCategory === model.comanda.category);
    });
    renderMenuProducts();
    return;
  }
  const addProduct = event.target.closest("[data-add-product]");
  if (addProduct) {
    const product = model.products.find((item) => item.id === addProduct.dataset.addProduct);
    if (!product || !product.available || product.price == null) return;
    const cartItem = model.comanda.items.find((item) => item.productId === product.id);
    if (cartItem) cartItem.quantity += 1;
    else model.comanda.items.push({ productId: product.id, quantity: 1, note: "" });
    renderComanda();
    renderMenuProducts();
    return;
  }
  const cartChange = event.target.closest("[data-cart-change]");
  if (cartChange) {
    const cartItem = model.comanda.items.find((item) => item.productId === cartChange.dataset.productId);
    if (!cartItem) return;
    cartItem.quantity += Number(cartChange.dataset.cartChange);
    if (cartItem.quantity <= 0) model.comanda.items = model.comanda.items.filter((item) => item !== cartItem);
    renderComanda();
    renderMenuProducts();
    return;
  }
  const removeCartItem = event.target.closest("[data-remove-cart-item]");
  if (removeCartItem) {
    model.comanda.items = model.comanda.items.filter((item) => item.productId !== removeCartItem.dataset.removeCartItem);
    renderComanda();
    renderMenuProducts();
    return;
  }
  if (event.target.closest("#sendComandaButton")) {
    sendComanda();
    return;
  }
  if (event.target.closest("#cancelEditOrder")) {
    resetComanda();
    renderPage();
    showToast("Edición cancelada.");
    return;
  }
  const editOrder = event.target.closest("[data-edit-order]");
  if (editOrder) {
    beginOrderEdit(editOrder.dataset.editOrder);
    return;
  }
  const cancelOrder = event.target.closest("[data-cancel-order]");
  if (cancelOrder) {
    const order = model.orders.find((item) => item.id === cancelOrder.dataset.cancelOrder);
    if (!order || !canModifyOrder(order)) {
      showToast("No se pueden cancelar hamburguesas ni pedidos que ya estén en preparación.", "warning");
      return;
    }
    commit("avanzar_pedido",{p_pedido:order.id,p_destino:"cancelado"});
    return;
  }
  const pageLink = event.target.closest("[data-page]");
  if (pageLink) {
    event.preventDefault();
    const page = pageLink.dataset.page;
    if (!role().pages.includes(page)) return;
    model.currentPage = page;
    renderPage();
    const offcanvasElement = document.getElementById("mobileSidebar");
    const offcanvas = bootstrap.Offcanvas.getInstance(offcanvasElement);
    const focusPage = () => document.getElementById("appContent").focus({ preventScroll: true });
    if (offcanvasElement.classList.contains("show") && offcanvas) {
      offcanvasElement.addEventListener("hidden.bs.offcanvas", focusPage, { once: true });
      offcanvas.hide();
    } else focusPage();
    window.scrollTo(0, 0);
    return;
  }
  if (event.target.closest("#clearOrderFilters")) {
    model.orderSearch = "";
    model.orderStatusFilter = "";
    document.getElementById("orderSearch").value = "";
    document.getElementById("orderStatusFilter").value = "";
    updateOrderTable();
    return;
  }
  const editProduct = event.target.closest("[data-edit-product]");
  if (editProduct && model.currentRole === "admin") {
    const index = model.products.findIndex(p=>p.id === editProduct.dataset.editProduct);
    if (index>=0) openProductEditor(model.products[index], row=>{
      model.products[index] = productFromRow(row);
      document.getElementById("productMatches").innerHTML = productCards();
      showToast("Producto actualizado en la carta.");
    });
    return;
  }
  if (event.target.closest("#reloadShift")) { operation(async()=>{ await refresh(); renderPage(); }); return; }
  if (event.target.closest("#logoutButton")) {
    if (!busy) { void db.auth.signOut({scope:"local"}).finally(() => logout()); }
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "productLookup") {
    productSearch = event.target.value;
    document.getElementById("productMatches").innerHTML = productCards();
  }
  if (event.target.id === "orderSearch") updateOrderTable();
  if (event.target.id === "inventorySearch") {
    model.inventorySearch = event.target.value;
    updateInventoryTable();
  }
  if (event.target.id === "menuSearch") {
    model.comanda.search = event.target.value;
    renderMenuProducts();
  }
  if (event.target.id === "activeOrdersSearch") {
    model.activeOrdersSearch = event.target.value;
    renderActiveOrders();
  }
  if (event.target.id === "orderCustomer") {
    model.comanda.customer = event.target.value;
    event.target.classList.remove("is-invalid");
    document.getElementById("comandaError").classList.add("d-none");
  }
  if (event.target.id === "deliveryAddress") {
    model.comanda.address = event.target.value;
    event.target.classList.remove("is-invalid");
    document.getElementById("comandaError").classList.add("d-none");
  }
  if (event.target.matches("[data-item-note]")) {
    const item = model.comanda.items.find((entry) => entry.productId === event.target.dataset.itemNote);
    if (item) item.note = event.target.value;
  }
});
document.addEventListener("change", (event) => {
  if (event.target.matches("[data-dispatch]") && event.target.value) {
    commit("asignar_reparto",{p_pedido:event.target.dataset.dispatch,p_repartidor:event.target.value});
  }
  if (event.target.id === "orderStatusFilter") updateOrderTable();
  if (event.target.id === "orderChannel") {
    model.comanda.channel = event.target.value;
    const delivery = event.target.value === "Delivery";
    document.getElementById("deliveryAddressField").classList.toggle("d-none", !delivery);
    document.getElementById("deliveryAddress").required = delivery;
    document.getElementById("deliveryAddress").classList.remove("is-invalid");
    document.getElementById("comandaError").classList.add("d-none");
    const channelTitle = document.getElementById("comandaChannelTitle");
    if (channelTitle && !model.comanda.editingOrderId) channelTitle.textContent = event.target.value;
    renderTableMap();
  }
  if (event.target.id === "toggleAccessibilityWidget" && model.sessionActive && model.currentRole === "admin") {
    const toggle = event.target;
    const checked = Boolean(toggle.checked);
    toggle.disabled = true;
    operation(async () => {
      const saved = await updatePublicConfig({ showAccessibility: checked, tableCount: getTableCount() });
      const nextValue = saved && typeof saved.showAccessibility === "boolean" ? saved.showAccessibility : checked;
      model.publicConfig = { ...(model.publicConfig || {}), showAccessibility: nextValue };
      syncAccessibilityWidget(nextValue);
      toggle.checked = nextValue;
      updateAccessibilityToggleLabel(nextValue);
      showToast(nextValue ? "Botón flotante de accesibilidad activado en la web pública." : "Botón flotante de accesibilidad desactivado en la web pública.");
    }, (err) => {
      toggle.checked = !checked;
      updateAccessibilityToggleLabel(!checked);
      showToast(err.message || "No se pudo guardar la configuración pública.", "warning");
    }).finally(() => {
      toggle.disabled = false;
    });
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "tableConfigForm" && model.sessionActive && model.currentRole === "admin") {
    event.preventDefault();
    const input = document.getElementById("tableCountInput");
    const nextCount = Number(input?.value);
    if (!Number.isInteger(nextCount) || nextCount < 1 || nextCount > 50) {
      showToast("Ingresa una cantidad de mesas válida entre 1 y 50.", "warning");
      input?.focus();
      return;
    }
    const submitBtn = document.getElementById("saveTableCountButton");
    if (submitBtn) submitBtn.disabled = true;
    operation(async () => {
      const saved = await updatePublicConfig({
        showAccessibility: Boolean(model.publicConfig?.showAccessibility),
        tableCount: nextCount
      });
      model.publicConfig = {
        ...(model.publicConfig || {}),
        tableCount: saved?.tableCount ?? nextCount
      };
      renderPage();
      showToast(`Cantidad de mesas actualizada a ${model.publicConfig.tableCount}.`);
    }).finally(() => {
      if (submitBtn) submitBtn.disabled = false;
    });
  }
});

function updateClock() {
  document.getElementById("liveClock").textContent = new Intl.DateTimeFormat("es-PE", {
    weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
  }).format(new Date());
}

document.getElementById("stockIncidentModal").addEventListener("show.bs.modal", () => {
  clearInlineError(document.getElementById("stockIncidentError"));
  document.getElementById("incidentOrderLabel").textContent = model.currentIncidentOrderId
    ? `Comanda ${formatOrderCode(model.currentIncidentOrderId)}`
    : "Incidencia general de cocina";
});

function receiptIngredients() {
  const order = model.purchaseOrders.find(o => o.id === document.getElementById("receiptOrder").value);
  const items = model.inventory.filter(i => !order || (order.items.includes(i.name) && !order.received?.includes(i.name)));
  document.getElementById("purchaseIngredient").innerHTML = `<option value="">Selecciona el insumo</option>${items.map(i => `<option value="${safe(i.name)}">${safe(i.name)} (${i.stock} ${safe(i.unit)})</option>`).join("")}`;
  document.getElementById("receiptComplete").checked = false;
  document.getElementById("receiptCompleteLabel").hidden = !order;
}

document.getElementById("purchaseReceiptModal").addEventListener("show.bs.modal", () => {
  clearInlineError(document.getElementById("purchaseReceiptError"));
  document.getElementById("receiptOrder").innerHTML = '<option value="">Compra directa</option>' +
    model.purchaseOrders.filter(o => o.status === "Pendiente").map(o => `<option>${safe(o.id)}</option>`).join("");
  receiptIngredients();
});
document.getElementById("receiptOrder").addEventListener("change", receiptIngredients);

document.getElementById("purchaseReceiptForm").addEventListener("submit", registerPurchaseReceipt);
document.getElementById("purchaseReceiptModal").addEventListener("hidden.bs.modal", () => {
  clearInlineError(document.getElementById("purchaseReceiptError"));
  document.getElementById("purchaseReceiptForm").reset();
});

document.getElementById("stockIncidentForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!model.sessionActive || model.currentRole !== "cook") return;
  const modalError = document.getElementById("stockIncidentError");
  clearInlineError(modalError);
  const order = model.orders.find((item) => item.id === model.currentIncidentOrderId);
  if (!order || !["Pendiente", "En preparación", "Listo"].includes(order.status)) {
    showInlineError(modalError, "La comanda asociada ya no está activa.");
    return;
  }
  const ingredient = document.getElementById("incidentIngredient").value;
  const level = document.getElementById("incidentLevel").value;
  const detail = document.getElementById("incidentDetail").value.trim();
  if (!ingredient || !level || !detail) {
    showInlineError(modalError, "Completa el insumo, nivel y detalle de la incidencia.");
    return;
  }
  commit("reportar_incidencia",{p_pedido:order.id,p_detalle:[ingredient,level,detail].join(" · ")},()=>{
    bootstrap.Modal.getInstance(document.getElementById("stockIncidentModal")).hide();
  }, (err) => showInlineError(modalError, err.message || "No se pudo enviar la alerta."));
});

document.getElementById("stockIncidentModal").addEventListener("hidden.bs.modal", () => {
  model.currentIncidentOrderId = null;
  clearInlineError(document.getElementById("stockIncidentError"));
  document.getElementById("stockIncidentForm").reset();
});

let liveRefreshing = false;
function shouldSkipBackgroundFetch() {
  return document.visibilityState !== "visible" || busy || liveRefreshing;
}
function shouldPauseDomRender() {
  return busy
    || model.comanda.items.length > 0
    || Boolean(model.comanda.editingOrderId)
    || Boolean(model.comanda.confirmingRequestId)
    || Boolean(document.querySelector(".modal.show, dialog[open], .delivery-incident-form:not(.d-none)"))
    || Boolean(document.activeElement?.matches("input, textarea, select"));
}
window.addEventListener("online", () => {
  updateSyncStatus();
  syncOfflineQueue();
});
window.addEventListener("offline", () => {
  updateSyncStatus();
});
document.getElementById("syncNowButton")?.addEventListener("click", () => {
  operation(() => syncOfflineQueue());
});
updateSyncStatus();
renderAlertsUI(notifications.getState());
syncAccessibilityWidget(Boolean(model.publicConfig?.showAccessibility));
publicConfig()
  .then((cfg) => {
    if (!cfg) return;
    model.publicConfig = cfg;
    syncAccessibilityWidget(Boolean(cfg.showAccessibility));
    const toggle = document.getElementById("toggleAccessibilityWidget");
    if (toggle) {
      toggle.checked = Boolean(cfg.showAccessibility);
      updateAccessibilityToggleLabel(Boolean(cfg.showAccessibility));
    }
  })
  .catch(() => {});

updateClock();
window.setInterval(updateClock, 1000);
window.setInterval(async () => {
  if (!model.sessionActive) return;
  if (model.currentRole === "cook" && ["dashboard", "orders"].includes(model.currentPage)) updateKitchenWaitTimers();
  if (profile?.usuario && typeof navigator !== "undefined" && navigator.onLine && getOfflineQueue(undefined, profile.usuario).length > 0 && !busy && !syncingQueue) {
    await syncOfflineQueue({ silent: true });
  }
  if (shouldSkipBackgroundFetch()) return;
  liveRefreshing = true;
  try {
    await refresh({ notifyOffline: false });
    if (model.sessionActive && !shouldPauseDomRender()) {
      renderPage();
    }
  } catch {
    // Silencioso en refresco automático de fondo para no interrumpir al usuario
  } finally {
    liveRefreshing = false;
  }
}, 6000);
document.body.classList.add("login-mode");
if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    const hasPendingOps = getOfflineQueue(undefined, profile?.usuario).length > 0;
    if (!model.sessionActive && !hasPendingOps && !busy && !model.comanda.items.length && !model.comanda.editingOrderId && !document.querySelector(".modal.show, dialog[open]")) {
      reloading = true;
      location.reload();
    } else {
      showToast("Hay una nueva versión disponible. Recarga cuando termines tu turno.", "info");
    }
  });
  navigator.serviceWorker.register("../sw.js", { updateViaCache: "none" })
    .then((reg) => {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}
