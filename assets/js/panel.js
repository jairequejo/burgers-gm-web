import { catalog, categories as menuCategories } from "./catalog.js";
/* Modelo de demostración por pestaña. El esquema para Supabase se entrega por separado. */
function localDateISO(daysOffset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const model = {
  currentRole: null,
  currentPage: "dashboard",
  sessionActive: false,
  currentIncidentOrderId: null,
  stockIncidents: [],
  deliveryIncidents: [],
  purchaseOrders: [
    { id: "ABS-0021", status: "Pendiente", items: ["Carne de hamburguesa", "Aceite"] },
    { id: "ABS-0022", status: "Pendiente", items: ["Pollo"] }
  ],
  receipts: [],
  salesFilter: { startDate: localDateISO(-6), endDate: localDateISO() },
  comanda: {
    items: [],
    category: "Todas",
    search: "",
    channel: "Salón - Mesa 01",
    customer: "",
    address: "",
    editingOrderId: null
  },
  roles: {
    admin: { label: "Administrador", user: "Gabriela Mendoza", username: "admin", password: "demo123", initials: "GM", pages: ["dashboard", "orders", "products", "inventory", "sales", "users", "reports"], canCreateOrders: true },
    waiter: { label: "Mesero", user: "Luis Castillo", username: "mesero", password: "demo123", initials: "LC", pages: ["dashboard", "orders"], canCreateOrders: true },
    cook: { label: "Cocinero", user: "Diego Rojas", username: "cocinero", password: "demo123", initials: "DR", pages: ["dashboard", "orders"], navigationLabels: { orders: "Monitor de cocina" } },
    delivery: { label: "Delivery", user: "Marco Vásquez", username: "delivery", password: "demo123", initials: "MV", pages: ["dashboard", "orders"], orderChannel: "Delivery", navigationLabels: { orders: "Mis entregas" } }
  },
  navigation: [
    { id: "dashboard", label: "Panel principal", icon: "bi-grid-1x2" },
    { id: "orders", label: "Pedidos", icon: "bi-receipt", count: 3 },
    { id: "products", label: "Productos", icon: "bi-egg-fried" },
    { id: "inventory", label: "Inventario", icon: "bi-box-seam" },
    { id: "sales", label: "Ventas", icon: "bi-cash-coin" },
    { id: "users", label: "Usuarios", icon: "bi-people" },
    { id: "reports", label: "Reportes", icon: "bi-bar-chart-line" }
  ],
  products: catalog.map(item => ({ ...item, available: true })),
  orders: [
    { id: "PED-1049", customer: "Cliente de prueba", product: "Burger doble G&M", items: [{ productId: "P-002", name: "Burger doble G&M", category: "Hamburguesas", price: 26, quantity: 1, note: "Sin cebolla" }], channel: "Delivery", address: "Dirección de ejemplo, Cajamarca", assignedDelivery: "Marco Vásquez", time: "12:12", createdAt: Date.now() - 23 * 60 * 1000, total: 26, status: "Listo" },
    { id: "PED-1048", customer: "María Paredes", product: "Burger doble G&M", items: [{ productId: "P-002", name: "Burger doble G&M", category: "Hamburguesas", price: 26, quantity: 1, note: "Sin cremas; ají aparte" }], channel: "Delivery", address: "Dirección de ejemplo, Cajamarca", assignedDelivery: "Marco Vásquez", time: "12:04", createdAt: Date.now() - 31 * 60 * 1000, total: 31, status: "En preparación" },
    { id: "PED-1047", customer: "José Díaz", product: "Salchipapa clásica", items: [{ productId: "salchipapas-salchipapa-clasica", name: "Salchipapa clásica", category: "Salchipapas", price: 7.5, quantity: 1, note: "Sin cebolla" }], channel: "En tienda", time: "11:58", createdAt: Date.now() - 37 * 60 * 1000, total: 7.5, status: "Pendiente" },
    { id: "PED-1046", customer: "Ana Salazar", product: "Burger clásica", items: [{ productId: "P-001", name: "Burger clásica", category: "Hamburguesas", price: 18, quantity: 1, note: "Término medio" }], channel: "Para llevar", time: "11:42", createdAt: Date.now() - 52 * 60 * 1000, total: 18, status: "Listo" },
    { id: "PED-1045", customer: "Pedro Rojas", product: "Burger doble G&M", channel: "En tienda", time: "11:25", total: 26, status: "Completado" },
    { id: "PED-1044", customer: "Lucía Vera", product: "Combo familiar", channel: "Delivery", address: "Dirección de ejemplo, Cajamarca", assignedDelivery: "Marco Vásquez", time: "11:10", total: 54, status: "Entregado" },
    { id: "PED-1043", customer: "Carlos León", product: "Papas crocantes", channel: "Para llevar", time: "10:52", total: 9, status: "Cancelado" }
  ],
  inventory: [
    { name: "Carne de hamburguesa", category: "Carnes", stock: 8, unit: "kg", minimum: 10 },
    { name: "Papas", category: "Congelados", stock: 16, unit: "kg", minimum: 20 },
    { name: "Pollo", category: "Carnes", stock: 12, unit: "kg", minimum: 10 },
    { name: "Arroz", category: "Abarrotes", stock: 18, unit: "kg", minimum: 8 },
    { name: "Aceite", category: "Abarrotes", stock: 4, unit: "L", minimum: 6 },
    { name: "Cremas", category: "Salsas", stock: 9, unit: "L", minimum: 5 },
    { name: "Empaques", category: "Descartables", stock: 120, unit: "unid.", minimum: 50 }
  ],
  sales: [
    { id: "V-0861", receipt: "B001-00861", customer: "Pedro Rojas", date: localDateISO(), channel: "En tienda", method: "Yape/Plin", total: 26 },
    { id: "V-0860", receipt: "B001-00860", customer: "Lucía Vera", date: localDateISO(), channel: "Delivery", method: "Efectivo", total: 54 },
    { id: "V-0859", receipt: "B001-00859", customer: "Carlos León", date: localDateISO(-1), channel: "Para llevar", method: "Tarjeta", total: 9 },
    { id: "V-0858", receipt: "B001-00858", customer: "Diana Ruiz", date: localDateISO(-2), channel: "Delivery", method: "Yape/Plin", total: 31 },
    { id: "V-0857", receipt: "B001-00857", customer: "Ana Salazar", date: localDateISO(-3), channel: "En tienda", method: "Efectivo", total: 49 },
    { id: "V-0856", receipt: "B001-00856", customer: "José Díaz", date: localDateISO(-5), channel: "Para llevar", method: "Tarjeta", total: 18 }
  ],
  users: [
    { name: "Gabriela Mendoza", email: "gabriela@burgersgm.pe", role: "Administrador", status: "Activo" },
    { name: "Luis Castillo", email: "luis@burgersgm.pe", role: "Mesero", status: "Activo" },
    { name: "Diego Rojas", email: "diego@burgersgm.pe", role: "Cocinero", status: "Activo" },
    { name: "Marco Vásquez", email: "marco@burgersgm.pe", role: "Delivery", status: "Activo" }
  ]
};



const pageDetails = {
  orders: { title: "Gestión de pedidos", subtitle: "Registra y da seguimiento a los pedidos de tu sucursal." },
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
  ["Gestión del local", ["products", "inventory", "users"]],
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
    <div class="d-flex justify-content-between align-items-start"><span class="stat-label">${label}</span><span class="stat-icon ${color}">${icon(iconName)}</span></div>
    <div class="stat-value">${value}</div><span class="trend-up">${note}</span>
  </div></div></div>`;
}

function statusPill(status) {
  const classes = { "Pendiente": "status-pending", "En preparación": "status-progress", "Listo": "status-ready", "En camino": "status-progress", "Entregado": "status-completed", "Completado": "status-completed", "Cancelado": "status-cancelled" };
  return `<span class="status-pill ${classes[status] || "status-completed"}">${safe(status)}</span>`;
}

function orderRows(orders) {
  if (!orders.length) return '<tr><td colspan="6"><div class="empty-state"><i class="bi bi-inbox"></i>No hay pedidos que coincidan con los filtros.</div></td></tr>';
  return orders.map((order) => `<tr>
    <td class="fw-semibold">${safe(order.id)}</td><td>${safe(order.customer)}<div class="text-secondary small">${safe(order.channel)}</div></td>
    <td>${safe(order.product)}</td><td>${safe(order.time)}</td><td>${statusPill(order.status)}</td>
    <td class="text-end fw-semibold">${money(order.total)}</td>
  </tr>`).join("");
}

function getVisibleOrders() {
  if (model.currentRole === "delivery") return model.orders.filter((order) => order.channel === "Delivery" && order.assignedDelivery === role().user && ["Listo", "En camino", "Entregado"].includes(order.status));
  return model.orders.filter((order) => !role().orderChannel || order.channel === role().orderChannel);
}

const queueGroups = {
  Todos: ["Pendiente", "En preparación", "Listo", "En camino"],
  Cocina: ["Pendiente", "En preparación"],
  Despacho: ["Listo", "En camino"]
};
const paymentMethods = ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"];
let queueFilter = "Todos";

function queueContent() {
  const orders = model.orders.filter(order => queueGroups[queueFilter].includes(order.status));
  return orders.map(order => `<details class="queue-order">
    <summary><span><b>${safe(order.id)}</b><small>${safe(order.channel)} · ${safe(order.customer)}</small></span>
    ${statusPill(order.status)}${icon("bi-chevron-down")}</summary>
    <div class="queue-detail"><p>${safe(order.product)}</p><p>${money(order.total)} · ${safe(order.time)}</p>
    ${order.assignedDelivery ? `<p>Repartidor: ${safe(order.assignedDelivery)}</p>` : ""}
    ${order.items?.filter(i => i.note).map(i => `<p>${safe(i.name)} · ${safe(i.note)}</p>`).join("") || ""}
    ${collectionButton(order)}</div></details>`).join("") || '<p class="queue-empty">No quedan pedidos en esta etapa.</p>';
}

function collectionButton(order) {
  if (!["admin", "waiter"].includes(model.currentRole) || order.channel === "Delivery" || order.status !== "Listo" || order.paid) return "";
  return `<button type="button" class="btn btn-primary btn-sm" data-collect="${safe(order.id)}">Registrar cobro</button>`;
}

function dashboardView() {
  if (model.currentRole !== "admin") return staffDashboardView();
  const sales = model.sales.filter(sale => sale.date === localDateISO());
  const critical = model.inventory.filter(i => i.stock <= i.minimum);
  const incidents = [...model.stockIncidents.map(i => ({...i, area: "Cocina"})),
    ...model.deliveryIncidents.map(i => ({...i, area: "Delivery"}))].sort((a,b) => b.createdAt - a.createdAt);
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
        ${incidents.map(i => `<div class="shift-incident"><b>${safe(i.area)} · ${safe(i.orderId)}</b><p>${safe([i.ingredient, i.level, i.detail].filter(Boolean).join(" · "))}</p></div>`).join("") || "<p>Cocina y delivery aún no han reportado incidencias.</p>"}</section></div></div>`;
}

const shiftStages = {
  waiter: [["Pendiente", "Por atender"], ["En preparación", "En cocina"], ["Listo", "Por despachar"]],
  cook: [["Pendiente", "Por preparar"], ["En preparación", "En preparación"], ["Listo", "Listos"]],
  delivery: [["Listo", "Por recoger"], ["En camino", "En camino"], ["Entregado", "Entregados"]]
};
let stageFilter = "";
function staffDashboardView() {
  const stages = shiftStages[model.currentRole];
  const visible = getVisibleOrders();
  const orders = visible.filter(order => stageFilter ? order.status === stageFilter : stages.some(([status]) => status === order.status));
  orders.sort((a, b) => Number(a.status === "Entregado") - Number(b.status === "Entregado") ||
    Number(a.createdAt || 0) - Number(b.createdAt || 0));
  return `${stationHeader()}<section class="station-agenda work-panel"><div class="agenda-title">
    <h2>${model.currentRole === "delivery" ? "Entregas asignadas" : "Comandas del turno"}</h2>
    <button class="agenda-all" data-stage="" aria-pressed="${!stageFilter}">Ver todas</button></div>
    <div class="stage-picks">${stages.map(([status,label]) => `<button data-stage="${status}" aria-pressed="${stageFilter === status}">
      <span>${label}</span><strong>${visible.filter(order => order.status === status).length}</strong></button>`).join("")}</div>
    <div class="station-list">${orders.map(order => `<details class="queue-order"><summary><span><b>${safe(order.id)}</b>
      <small>${safe(model.currentRole === "delivery" ? order.address || order.customer : order.channel)} · ${safe(order.time)}</small></span>
      ${statusPill(order.status)}${icon("bi-chevron-down")}</summary><div class="queue-detail"><p>${safe(order.product)} · ${safe(order.customer)}</p>
      ${collectionButton(order)}</div></details>`).join("") || "<p class='queue-empty'>No hay pedidos en esta etapa del turno.</p>"}</div></section>`;
}

function orderEntryView() {
  const isEditing = Boolean(model.comanda.editingOrderId);
  const categories = menuCategories.map((category) => `<button class="nav-link ${model.comanda.category === category ? "active" : ""}" type="button" data-menu-category="${safe(category)}">${safe(category)}</button>`).join("");
  const mesaOptions = Array.from({ length: 10 }, (_, index) => {
    const mesa = `Salón - Mesa ${String(index + 1).padStart(2, "0")}`;
    return `<option value="${mesa}" ${model.comanda.channel === mesa ? "selected" : ""}>${mesa}</option>`;
  }).join("");
  return `${pageHeader("Carta y registro de pedidos", "Arma la comanda, agrega indicaciones y envíala a cocina.")}
    <nav class="pos-shortcuts d-lg-none" aria-label="Secciones del pedido">
      <button data-pos-section="posMenu"><i class="bi bi-grid"></i> Carta</button>
      <button data-pos-section="posDraft"><i class="bi bi-basket"></i> Comanda <b id="draftQuantity"></b></button>
      <button data-pos-section="posOrders"><i class="bi bi-receipt"></i> Activos</button>
    </nav>
    <div class="row g-4 align-items-start">
      <div class="col-lg-7 pos-section" id="posMenu" tabindex="-1">
        <div class="card border-0 shadow-sm"><div class="card-body">
          <div class="input-group mb-3"><span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span><input id="menuSearch" class="form-control border-start-0" value="${safe(model.comanda.search)}" placeholder="Buscar en la carta..." aria-label="Buscar productos"></div>
          <nav class="nav nav-pills menu-categories mb-3" id="menuCategories" aria-label="Categorías de la carta">${categories}</nav>
          <div class="row row-cols-1 row-cols-md-2 g-3" id="menuProductGrid"></div>
        </div></div>
      </div>
      <div class="col-lg-5 pos-section" id="posDraft" tabindex="-1">
        <div class="card border-0 shadow-sm comanda-card">
          <div class="card-body">
            <div class="d-flex align-items-center justify-content-between mb-3">
              <div><div class="eyebrow">NUEVO PEDIDO</div><h2 class="panel-title mb-0">${isEditing ? `Editar ${safe(model.comanda.editingOrderId)}` : "Comanda activa"}</h2></div>
              <span class="badge rounded-pill ${isEditing ? "text-bg-warning" : "text-bg-light"}">${isEditing ? "Pendiente" : "Borrador"}</span>
            </div>
            <label for="orderChannel" class="form-label small fw-semibold">Canal de atención</label>
            <select id="orderChannel" class="form-select mb-3" aria-label="Canal de atención">
              <optgroup label="Salón">${mesaOptions}</optgroup>
              <option value="Para llevar" ${model.comanda.channel === "Para llevar" ? "selected" : ""}>Para llevar</option>
              <option value="Delivery" ${model.comanda.channel === "Delivery" ? "selected" : ""}>Delivery</option>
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
            <button type="button" class="btn btn-danger w-100 mt-3 py-2 fw-semibold" id="sendComandaButton" ${model.comanda.items.length ? "" : "disabled"}>
              <i class="bi bi-send me-2"></i>${isEditing ? "Guardar cambios" : "Enviar Comanda a Cocina"}
            </button>
            ${isEditing ? '<button type="button" class="btn btn-light w-100 mt-2" id="cancelEditOrder">Dejar de editar</button>' : ""}
          </div>
        </div>
      </div>
    </div>
    <div class="card border-0 shadow-sm mt-4 pos-section" id="posOrders" tabindex="-1">
      <div class="card-body pb-2 d-flex flex-wrap justify-content-between align-items-center gap-2"><div><h2 class="panel-title mb-1">Pedidos activos</h2><p class="text-secondary small mb-0">Hamburguesas y pedidos en preparación no se pueden modificar ni cancelar.</p></div><span class="badge rounded-pill text-bg-light" id="activeOrderCount">0 activos</span></div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Pedido</th><th>Cliente</th><th>Canal</th><th>Detalle</th><th>Estado</th><th>Total</th><th class="text-end">Acciones</th></tr></thead><tbody id="activeOrderTableBody"></tbody></table></div>
    </div>`;
}

function renderMenuProducts() {
  const search = model.comanda.search.trim().toLowerCase();
  const products = model.products.filter((product) =>
    (model.comanda.category === "Todas" || product.category === model.comanda.category) &&
    `${product.name} ${product.category}`.toLowerCase().includes(search));
  const grid = document.getElementById("menuProductGrid");
  if (!products.length) {
    grid.innerHTML = '<div class="col-12"><div class="empty-state"><i class="bi bi-search"></i>No hay productos para esta búsqueda.</div></div>';
    return;
  }
  grid.innerHTML = products.map((product) => `<div class="col"><article class="card menu-product-card h-100 border">
    <div class="card-body d-flex flex-column">
      <div class="d-flex justify-content-between align-items-start gap-2"><span class="product-thumb"><img src="../${safe(product.image)}" alt="" loading="lazy" width="44" height="44"></span><span class="badge ${product.available ? "bg-success" : "bg-danger"}">${product.available ? "Disponible" : "Agotado"}</span></div>
      <div class="mt-3"><h3 class="h6 fw-bold mb-1">${safe(product.name)}</h3><div class="small text-secondary">${safe(product.category)}</div></div>
      <div class="d-flex align-items-center justify-content-between gap-2 mt-auto pt-3"><span class="fw-bold">${money(product.price)}</span>
        <button type="button" class="btn btn-danger btn-sm" data-add-product="${safe(product.id)}" ${product.available && product.price != null ? "" : "disabled"}><i class="bi bi-plus-lg me-1"></i>Agregar</button>
      </div>
    </div>
  </article></div>`).join("");
}

function comandaTotal() {
  return model.comanda.items.reduce((sum, item) => {
    const product = model.products.find((entry) => entry.id === item.productId);
    return sum + (product ? product.price * item.quantity : 0);
  }, 0);
}

function renderComanda() {
  const container = document.getElementById("comandaItems");
  const quantity = model.comanda.items.reduce((sum, item) => sum + item.quantity, 0);
  document.getElementById("draftQuantity").textContent = quantity;
  document.getElementById("comandaItemCount").textContent = `${quantity} ${quantity === 1 ? "producto" : "productos"}`;
  document.getElementById("comandaTotal").textContent = money(comandaTotal());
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
          <button type="button" class="btn btn-outline-secondary btn-sm" data-cart-change="-1" data-product-id="${safe(product.id)}" aria-label="Quitar una unidad">−</button>
          <span class="btn btn-outline-secondary quantity-value" aria-live="polite">${item.quantity}</span>
          <button type="button" class="btn btn-outline-secondary btn-sm" data-cart-change="1" data-product-id="${safe(product.id)}" aria-label="Agregar una unidad">+</button>
        </div>
        <button type="button" class="btn btn-sm btn-link text-danger p-0" data-remove-cart-item="${safe(product.id)}">Quitar</button>
      </div>
      <label class="form-label small text-secondary mt-2 mb-1" for="note-${safe(product.id)}">Observaciones / variante para cocina</label>
      <input id="note-${safe(product.id)}" class="form-control form-control-sm" data-item-note="${safe(product.id)}" maxlength="120" value="${safe(item.note)}" placeholder="Ej. sin cremas, ají aparte">
    </div>`;
  }).join("");
}

function orderContainsHamburger(order) {
  if (order.items?.some((item) => item.category === "Hamburguesas")) return true;
  return model.products.some((product) => product.category === "Hamburguesas" && order.product.includes(product.name));
}

function canModifyOrder(order) {
  return order.status === "Pendiente" && !orderContainsHamburger(order);
}

function renderActiveOrders() {
  const orders = getVisibleOrders().filter((order) => ["Pendiente", "En preparación", "Listo"].includes(order.status));
  document.getElementById("activeOrderCount").textContent = `${orders.length} ${orders.length === 1 ? "activo" : "activos"}`;
  document.getElementById("activeOrderTableBody").innerHTML = orders.length ? orders.map((order) => {
    const editable = canModifyOrder(order);
    const details = order.items?.length
      ? order.items.map((item) => `${item.quantity}× ${safe(item.name)}${item.note ? ` <span class="text-secondary">(${safe(item.note)})</span>` : ""}`).join("<br>")
      : safe(order.product);
    return `<tr>
      <td class="fw-semibold">${safe(order.id)}</td><td>${safe(order.customer || "Cliente mostrador")}</td><td>${safe(order.channel)}</td>
      <td class="small">${details}</td><td>${statusPill(order.status)}</td><td class="fw-semibold text-nowrap">${money(order.total)}</td>
      <td class="text-end text-nowrap">
        ${collectionButton(order)}
        <button type="button" class="btn btn-outline-secondary btn-sm" data-edit-order="${safe(order.id)}" ${editable ? "" : "disabled"} title="${editable ? "Modificar pedido" : "No se puede modificar una hamburguesa o un pedido en preparación"}">${icon("bi-pencil")}</button>
        <button type="button" class="btn btn-outline-danger btn-sm ms-1" data-cancel-order="${safe(order.id)}" ${editable ? "" : "disabled"} title="${editable ? "Cancelar pedido" : "No se puede cancelar una hamburguesa o un pedido en preparación"}">${icon("bi-x-lg")}</button>
      </td>
    </tr>`;
  }).join("") : '<tr><td colspan="7"><div class="empty-state"><i class="bi bi-receipt"></i>No hay pedidos activos.</div></td></tr>';
}

function updateOrderEntryView() {
  renderMenuProducts();
  renderComanda();
  renderActiveOrders();
}

function staffOrdersView() {
  const title = role().navigationLabels?.orders || pageDetails.orders.title;
  const subtitle = model.currentRole === "delivery" ? "Consulta tus pedidos asignados y actualiza su estado de entrega." : pageDetails.orders.subtitle;
  return `${pageHeader(title, subtitle)}
    <div class="card border-0 shadow-sm"><div class="card-body">
      <div class="row g-2 align-items-center mb-3">
        <div class="col-12 col-md"><div class="input-group"><span class="input-group-text bg-white border-end-0">${icon("bi-search")}</span><input id="orderSearch" class="form-control border-start-0" placeholder="Buscar por pedido o cliente..." aria-label="Buscar pedidos"></div></div>
        <div class="col-6 col-md-3"><select id="orderStatusFilter" class="form-select" aria-label="Filtrar por estado"><option value="">Todos los estados</option><option>Pendiente</option><option>En preparación</option><option>Listo</option><option>Completado</option><option>Cancelado</option></select></div>
        <div class="col-6 col-md-auto"><button class="btn btn-light w-100" id="clearOrderFilters"><i class="bi bi-arrow-counterclockwise me-1"></i>Limpiar</button></div>
      </div>
      <div class="d-flex flex-wrap align-items-center justify-content-between mb-2"><h2 class="panel-title mb-0">Pedidos recientes</h2><span class="text-secondary small" id="orderCount"></span></div>
    </div><div class="table-responsive"><table class="table mb-0"><thead><tr><th>Pedido</th><th>Cliente / canal</th><th>Producto</th><th>Hora</th><th>Estado</th><th class="text-end">Total</th></tr></thead><tbody id="orderTableBody"></tbody></table></div></div>`;
}

function deliveryOrdersView() {
  const orders = getVisibleOrders();
  const cards = orders.length ? orders.map((order) => {
    const nextLabel = order.status === "Listo" ? "Marcar en camino" : order.status === "En camino" ? "Confirmar entrega y cobro" : "";
    const incident = model.deliveryIncidents.filter((entry) => entry.orderId === order.id).at(-1);
    return `<div class="col-12 col-xl-6"><article class="card border-0 shadow-sm h-100 delivery-card"><div class="card-body">
      <div class="d-flex justify-content-between align-items-start gap-2"><div><div class="text-secondary small">${safe(order.id)}</div><h2 class="h5 fw-bold mb-1">${safe(order.customer)}</h2></div>${statusPill(order.status)}</div>
      <p class="delivery-address"><i class="bi bi-geo-alt-fill" aria-hidden="true"></i> ${safe(order.address || "Dirección no registrada")}</p>
      <p class="text-secondary small mb-2"><strong>Pedido:</strong> ${safe(order.product)}</p>
      <div class="delivery-total"><span>Total del pedido</span><strong>${money(order.total)}</strong></div>
      ${incident ? `<p class="alert alert-warning small py-2">Incidencia reportada: ${safe(incident.detail)}</p>` : ""}
      <div class="d-flex flex-wrap gap-2">${nextLabel ? `<button type="button" class="btn btn-primary btn-sm" data-delivery-next="${safe(order.id)}">${nextLabel}</button>` : ""}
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

function kitchenOrderCard(order) {
  const wait = kitchenWaitMinutes(order);
  const waitClass = wait >= kitchenWaitLimitMinutes ? "bg-danger text-white" : "bg-warning text-dark";
  const borderClass = order.status === "Pendiente" ? "border-danger" : order.status === "En preparación" ? "border-warning" : "border-success";
  const channelClass = order.channel === "Delivery" ? "text-bg-primary" : order.channel === "Para llevar" ? "text-bg-secondary" : "text-bg-danger";
  const items = order.items?.length ? order.items : [{ name: order.product, quantity: 1, note: "" }];
  const orderIncidents = model.stockIncidents.filter((incident) => incident.orderId === order.id);
  const nextStatus = order.status === "Pendiente" ? "En preparación" : order.status === "En preparación" ? "Listo" : null;
  const nextLabel = order.status === "Pendiente" ? "Iniciar preparación" : order.status === "En preparación" ? "Marcar como listo" : "Comanda lista";
  return `<div class="col">
    <article class="card kitchen-order-card border-start border-4 ${borderClass} h-100">
      <div class="card-header bg-white border-0 pb-0">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div><h2 class="h5 fw-bold mb-2">#${safe(order.id)}</h2><span class="badge ${channelClass}">${safe(kitchenChannelLabel(order.channel))}</span></div>
          <span class="badge kitchen-wait ${waitClass}" data-order-wait="${safe(order.id)}">${wait} min esperando</span>
        </div>
        <div class="d-flex justify-content-between align-items-center mt-3 small text-secondary"><span>Hora del pedido</span><span>${safe(order.time)}</span></div>
      </div>
      <div class="card-body pt-3">
        <div class="d-flex justify-content-between align-items-center mb-2"><h3 class="small text-uppercase fw-bold text-secondary mb-0">Comanda</h3>${statusPill(order.status)}</div>
        ${items.map((item) => `<div class="kitchen-product-row d-flex gap-2 mb-2"><span class="badge text-bg-dark align-self-start">${Number(item.quantity) || 1}×</span><div class="fw-semibold">${safe(item.name || order.product)}</div></div>${item.note ? `<div class="alert alert-warning py-1 px-2 mb-2 small"><i class="bi bi-exclamation-triangle-fill me-1"></i>${safe(item.note)}</div>` : ""}`).join("")}
        ${orderIncidents.map((incident) => `<div class="alert alert-danger py-1 px-2 mb-2 small"><i class="bi bi-exclamation-octagon-fill me-1"></i>${safe(incident.ingredient)} · ${safe(incident.level)}${incident.detail ? `: ${safe(incident.detail)}` : ""}</div>`).join("")}
      </div>
      <div class="card-footer bg-white border-0 pt-0">
        <button type="button" class="btn ${nextStatus ? "btn-danger" : "btn-outline-success"} w-100 mb-2" data-kitchen-advance="${safe(order.id)}" ${nextStatus ? "" : "disabled"}>
          <i class="bi ${order.status === "Pendiente" ? "bi-fire" : order.status === "En preparación" ? "bi-check2-circle" : "bi-check-all"} me-1"></i>${nextLabel}
        </button>
        <button type="button" class="btn btn-outline-danger btn-sm w-100" data-report-order="${safe(order.id)}" data-bs-toggle="modal" data-bs-target="#stockIncidentModal">
          <i class="bi bi-exclamation-triangle me-1"></i>Reportar Incidencia / Stock
        </button>
      </div>
    </article>
  </div>`;
}

function kitchenMonitorView() {
  const activeOrders = getVisibleOrders()
    .filter((order) => ["Pendiente", "En preparación", "Listo"].includes(order.status))
    .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
  const pendingCount = activeOrders.filter((order) => order.status === "Pendiente").length;
  const preparingCount = activeOrders.filter((order) => order.status === "En preparación").length;
  const incidents = model.stockIncidents.slice(-3).reverse();
  const incidentAlerts = incidents.length ? `<div class="alert alert-danger border-0 mb-3"><strong><i class="bi bi-exclamation-octagon-fill me-2"></i>Incidencias de stock reportadas</strong><ul class="mb-0 mt-2">${incidents.map((incident) => `<li>${safe(incident.ingredient)} (${safe(incident.level)}) · ${safe(incident.orderId)}</li>`).join("")}</ul></div>` : "";
  return `${pageHeader("Monitor de cocina", "Prioriza las comandas por tiempo de espera y mantén el equipo al día.", '<span class="badge rounded-pill text-bg-success-subtle text-success py-2 px-3"><i class="bi bi-broadcast me-1"></i>En vivo</span>')}
    ${incidentAlerts}
    <div class="kitchen-board rounded-4 p-3 p-lg-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 text-light mb-3">
        <div><h2 class="h5 fw-bold mb-1">Comandas activas</h2><div class="small text-white-50">El tiempo cambia a alerta roja después de ${kitchenWaitLimitMinutes} minutos.</div></div>
        <div class="d-flex flex-wrap gap-2"><span class="badge bg-warning text-dark">${pendingCount} pendientes</span><span class="badge bg-info text-dark">${preparingCount} en preparación</span><span class="badge bg-success">${activeOrders.filter((order) => order.status === "Listo").length} listos</span></div>
      </div>
      <div class="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-3" id="kitchenOrderGrid">
        ${activeOrders.length ? activeOrders.map(kitchenOrderCard).join("") : '<div class="col-12"><div class="kitchen-empty text-center py-5"><i class="bi bi-check2-circle fs-1"></i><div class="mt-2">No hay comandas pendientes.</div></div></div>'}
      </div>
    </div>`;
}

function updateKitchenWaitTimers() {
  document.querySelectorAll("[data-order-wait]").forEach((timer) => {
    const order = model.orders.find((item) => item.id === timer.dataset.orderWait);
    if (!order) return;
    const wait = kitchenWaitMinutes(order);
    timer.textContent = `${wait} min esperando`;
    timer.className = `badge kitchen-wait ${wait >= kitchenWaitLimitMinutes ? "bg-danger text-white" : "bg-warning text-dark"}`;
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
      <div class="d-flex align-items-start justify-content-between"><span class="product-thumb"><img src="../${safe(product.image)}" alt="" loading="lazy" width="44" height="44"></span><span class="badge rounded-pill ${product.available ? "text-bg-success" : "text-bg-secondary"}">${product.available ? "Disponible" : "Agotado"}</span></div>
      <h2 class="h6 fw-bold mt-3 mb-1">${safe(product.name)}</h2><div class="text-secondary small">${safe(product.category)} · ${safe(product.id)}</div>
      <div class="d-flex justify-content-between align-items-center mt-3"><span class="fw-bold">${money(product.price)}</span><button class="btn btn-sm btn-outline-primary" data-availability="${safe(product.id)}">${product.available ? "Marcar agotado" : "Habilitar"}</button></div>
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
  const quantities = new Map();
  for (const order of model.orders.filter(o => o.status !== "Cancelado")) {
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
          <button type="button" class="btn btn-outline-primary btn-sm" data-bs-toggle="modal" data-bs-target="#purchaseReceiptModal"><i class="bi bi-box-arrow-in-down me-1"></i>Registrar Compra / Recepción</button>
          <button type="button" class="btn btn-primary btn-sm" id="generateSupplyOrder"><i class="bi bi-file-earmark-plus me-1"></i>Generar Orden de Abastecimiento</button>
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
  return model.inventory.map((item) => {
    const critical = item.stock <= item.minimum;
    const severe = item.stock < item.minimum * 0.75;
    const badge = critical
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
      ${byMethod.map((item) => statCard(item.method, money(item.total), item.method === "Efectivo" ? "bi-cash" : item.method === "Tarjeta" ? "bi-credit-card" : "bi-phone", item.method === "Efectivo" ? "text-primary bg-danger-subtle" : item.method === "Tarjeta" ? "text-info bg-info-subtle" : "text-warning bg-warning-subtle", "Total por medio de pago")).join("")}
    </div>
    <div class="card border-0 shadow-sm">
      <div class="card-body pb-2 d-flex flex-wrap justify-content-between align-items-center gap-2"><div><h2 class="panel-title mb-1">Detalle de ventas y cuadre</h2><p class="text-secondary small mb-0">${safe(model.salesFilter.startDate)} al ${safe(model.salesFilter.endDate)}</p></div><button type="button" class="btn btn-outline-primary btn-sm" id="downloadSalesPdf"><i class="bi bi-file-earmark-pdf me-1"></i>Descargar Reporte PDF</button></div>
      <div class="table-responsive"><table class="table mb-0"><thead><tr><th>Fecha</th><th>N.° comprobante</th><th>Cliente</th><th>Canal</th><th>Método de pago</th><th class="text-end">Total</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>`;
}

function usersView() {
  return `${pageHeader("Equipo del local", "Consulta los permisos de cada perfil de demostración.")}
    <div class="work-panel">${Object.values(model.roles).map(account => `<details class="queue-order">
    <summary><span><b>${safe(account.user)}</b><small>${safe(account.label)}</small></span><span>Permisos</span>${icon("bi-chevron-down")}</summary>
    <div class="queue-detail">${account.pages.map(page => safe(account.navigationLabels?.[page] || model.navigation.find(item => item.id === page).label)).join(" · ")}</div>
    </details>`).join("")}</div>`;
}

const views = { dashboard: dashboardView, orders: ordersView, products: productsView, inventory: inventoryView, sales: salesView, users: usersView, reports: reportsView };

function renderPage() {
  if (!model.sessionActive) return;
  if (!role().pages.includes(model.currentPage)) model.currentPage = "dashboard";
  renderNavigation();
  const content = document.getElementById("appContent");
  content.innerHTML = views[model.currentPage]();
  if (model.currentPage === "orders") {
    if (["admin", "waiter"].includes(model.currentRole)) updateOrderEntryView();
    else if (model.currentRole === "cook") updateKitchenWaitTimers();
  }
  if (model.currentPage === "inventory") updateInventoryTable();

}

function updateOrderTable() {
  const search = (document.getElementById("orderSearch")?.value || "").trim().toLowerCase();
  const status = document.getElementById("orderStatusFilter")?.value || "";
  const filtered = getVisibleOrders().filter((order) => (!status || order.status === status) &&
    `${order.id} ${order.customer} ${order.product}`.toLowerCase().includes(search));
  document.getElementById("orderTableBody").innerHTML = orderRows(filtered);
  document.getElementById("orderCount").textContent = `${filtered.length} ${filtered.length === 1 ? "pedido" : "pedidos"}`;
}

function updateInventoryTable(forceLowStock) {
  const tableBody = document.getElementById("inventoryTableBody");
  if (tableBody) tableBody.innerHTML = inventoryRows();
}

function submitSalesQuery() {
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
    model.salesFilter = { startDate, endDate };
    error.classList.add("d-none");
    document.getElementById("salesReportResults").innerHTML = salesReportResults();
    return;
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
  const nextNumber = Math.max(0, ...model.purchaseOrders.map((order) => Number(order.id.split("-")[1]) || 0)) + 1;
  model.purchaseOrders.push({ id: `ABS-${String(nextNumber).padStart(4, "0")}`, status: "Pendiente", items: criticalItems, date: localDateISO() });
  renderPage();
  showToast(`Orden ABS-${String(nextNumber).padStart(4, "0")} generada para ${criticalItems.length} insumos.`);
}

function registerPurchaseReceipt(event) {
  event.preventDefault();
  if (!model.sessionActive || model.currentRole !== "admin") return;
  const ingredientName = document.getElementById("purchaseIngredient").value;
  const quantity = Number(document.getElementById("purchaseQuantity").value);
  const supplier = document.getElementById("purchaseSupplier").value.trim();
  const quality = document.querySelector('input[name="purchaseQuality"]:checked')?.value;
  const ingredient = model.inventory.find((item) => item.name === ingredientName);
  if (!ingredient || !Number.isFinite(quantity) || quantity <= 0 || !quality) return;
  const accepted = quality === "Conforme";
  const orderId = document.getElementById("receiptOrder").value;
  const purchase = model.purchaseOrders.find(o => o.id === orderId && o.status === "Pendiente");
  if (orderId && (!purchase || !purchase.items.includes(ingredientName) || purchase.received?.includes(ingredientName))) return;
  if (accepted && purchase && document.getElementById("receiptComplete").checked) {
    purchase.received = [...(purchase.received || []), ingredientName];
    if (purchase.items.every(name => purchase.received.includes(name))) purchase.status = "Recibida";
  }
  if (accepted) ingredient.stock = Number((ingredient.stock + quantity).toFixed(2));
  model.receipts.push({
    date: localDateISO(),
    orderId,
    ingredient: ingredient.name,
    quantity,
    unit: ingredient.unit,
    supplier,
    quality
  });
  bootstrap.Modal.getInstance(document.getElementById("purchaseReceiptModal")).hide();
  renderPage();
  showToast(accepted
    ? `Recepción conforme registrada. Stock de ${ingredient.name} actualizado.`
    : `Recepción de ${ingredient.name} marcada como No Conforme / Devolución; el stock no se modificó.`,
  accepted ? "success" : "warning");
}

function downloadSalesReport() {
  if (!model.sessionActive || model.currentRole !== "admin") return;
  window.print();
}

function showToast(message, type = "success") {
  const toastRegion = document.getElementById("toastRegion");
  const toastElement = document.createElement("div");
  toastElement.className = `toast align-items-center text-bg-${type} border-0`;
  toastElement.setAttribute("role", "status");
  toastElement.innerHTML = `<div class="d-flex"><div class="toast-body">${icon(type === "success" ? "bi-check-circle-fill" : "bi-info-circle-fill", "me-2")}${safe(message)}</div><button type="button" class="btn-close ${type === "warning" ? "" : "btn-close-white"} me-2 m-auto" data-bs-dismiss="toast" aria-label="Cerrar"></button></div>`;
  toastRegion.replaceChildren(toastElement);
  const toast = new bootstrap.Toast(toastElement, { delay: 3200 });
  toastElement.addEventListener("hidden.bs.toast", () => toastElement.remove(), { once: true });
  toast.show();
}

function resetComanda() {
  model.comanda.items = [];
  model.comanda.channel = "Salón - Mesa 01";
  model.comanda.customer = "";
  model.comanda.address = "";
  model.comanda.editingOrderId = null;
}

function sendComanda() {
  const error = document.getElementById("comandaError");
  const addressInput = document.getElementById("deliveryAddress");
  if (!model.comanda.items.length) return;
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
  const orderData = {
    customer: model.comanda.customer.trim() || "Cliente mostrador",
    product: items.map((item) => `${item.quantity}× ${item.name}`).join(", "),
    items,
    channel: model.comanda.channel,
    address: model.comanda.channel === "Delivery" ? model.comanda.address.trim() : "",
    assignedDelivery: model.comanda.channel === "Delivery" ? model.roles.delivery.user : "",
    total: Number(comandaTotal().toFixed(2)),
    time: new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()),
    status: "Pendiente"
  };
  let message;
  if (model.comanda.editingOrderId) {
    const existing = model.orders.find((order) => order.id === model.comanda.editingOrderId);
    if (!existing || existing.status !== "Pendiente" || items.some((item) => item.category === "Hamburguesas")) {
      error.textContent = "No se pueden modificar hamburguesas ni pedidos que ya estén en preparación.";
      error.classList.remove("d-none");
      return;
    }
    Object.assign(existing, orderData);
    message = `Se guardaron los cambios de ${existing.id}.`;
  } else {
    const nextNumber = Math.max(...model.orders.map((order) => Number(order.id.split("-")[1]))) + 1;
    const newOrder = { id: `PED-${nextNumber}`, createdAt: Date.now(), ...orderData };
    model.orders.unshift(newOrder);
    message = `Comanda ${newOrder.id} enviada a cocina.`;
  }
  resetComanda();
  updateOrderEntryView();
  renderNavigation();
  showToast(message);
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
  model.comanda.channel = order.channel === "En tienda" ? "Salón - Mesa 01" : order.channel;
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
  document.querySelector("#loginUsername").parentElement.querySelector(".invalid-feedback").textContent = "Ingresa tu usuario.";
  document.querySelector("#loginPassword").parentElement.querySelector(".invalid-feedback").textContent = "Ingresa tu contraseña.";
}

function login(roleId) {
  stageFilter = "";
  model.currentRole = roleId;
  model.currentPage = "dashboard";
  model.sessionActive = true;
  document.body.classList.remove("login-mode");
  document.getElementById("loginScreen").classList.add("d-none");
  document.getElementById("appShell").classList.remove("d-none");
  renderPage();
}

function logout() {
  model.sessionActive = false;
  model.currentRole = null;
  model.currentPage = "dashboard";
  resetComanda();
  model.comanda.category = "Todas";
  model.comanda.search = "";
  document.getElementById("appShell").classList.add("d-none");
  document.getElementById("loginScreen").classList.remove("d-none");
  document.body.classList.add("login-mode");
  document.getElementById("loginForm").reset();
  document.getElementById("loginPassword").type = "password";
  document.querySelector("#togglePassword i").className = "bi bi-eye";
  document.getElementById("togglePassword").setAttribute("aria-label", "Mostrar contraseña");
  document.getElementById("togglePassword").setAttribute("aria-pressed", "false");
  clearLoginError();
}

document.getElementById("loginForm").addEventListener("submit", (event) => {
  event.preventDefault();
  clearLoginError();
  const usernameInput = document.getElementById("loginUsername");
  const passwordInput = document.getElementById("loginPassword");
  const username = usernameInput.value.trim().toLowerCase();
  const password = passwordInput.value;
  if (!username) usernameInput.classList.add("is-invalid");
  if (!password) passwordInput.classList.add("is-invalid");
  if (!username || !password) return;

  const match = Object.entries(model.roles).find(([, account]) =>
    account.username === username && account.password === password);
  if (!match) {
    showLoginError("Usuario o contraseña incorrectos. Revisa tus datos e inténtalo nuevamente.");
    usernameInput.classList.add("is-invalid");
    passwordInput.classList.add("is-invalid");
    usernameInput.parentElement.querySelector(".invalid-feedback").textContent = "Verifica tus credenciales.";
    passwordInput.parentElement.querySelector(".invalid-feedback").textContent = "Verifica tus credenciales.";
    return;
  }
  login(match[0]);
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
  if (model.currentRole === "delivery") return order.status === "En camino" && order.channel === "Delivery" && order.assignedDelivery === role().user;
  return ["admin", "waiter"].includes(model.currentRole) && order.status === "Listo" && order.channel !== "Delivery";
}

function openCollection(order) {
  if (!canCollect(order)) return;
  const dialog = document.getElementById("paymentDialog");
  dialog.dataset.orderId = order.id;
  dialog.querySelector("form").reset();
  document.getElementById("paymentSummary").textContent = order.id + " · " + order.customer + " · " + money(order.total);
  dialog.showModal();
}

const paymentDialog = document.getElementById("paymentDialog");
paymentDialog.querySelector(".payment-close").addEventListener("click", () => paymentDialog.close());
paymentDialog.querySelector("form").addEventListener("submit", event => {
  event.preventDefault();
  const order = model.orders.find(o => o.id === paymentDialog.dataset.orderId);
  const method = event.target.elements.method.value;
  if (!canCollect(order) || !paymentMethods.includes(method) || model.sales.some(s => s.orderId === order.id)) return;
  model.sales.unshift({ id: "V-" + order.id, orderId: order.id, receipt: "INT-" + order.id,
    customer: order.customer, channel: order.channel, date: localDateISO(), method, total: order.total });
  order.paid = true;
  order.status = order.channel === "Delivery" ? "Entregado" : "Completado";
  paymentDialog.close();
  renderPage();
  showToast("Cobro registrado para " + order.id);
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
    submitSalesQuery();
    return;
  }
  if (event.target.closest("#downloadSalesPdf")) {
    downloadSalesReport();
    return;
  }
  const reportOrder = event.target.closest("[data-report-order]");
  if (reportOrder) {
    model.currentIncidentOrderId = reportOrder.dataset.reportOrder;
    document.getElementById("incidentOrderLabel").textContent = `Comanda #${model.currentIncidentOrderId}`;
  }
  const kitchenAdvance = event.target.closest("[data-kitchen-advance]");
  if (kitchenAdvance) {
    const order = model.orders.find((item) => item.id === kitchenAdvance.dataset.kitchenAdvance);
    const nextStatus = { "Pendiente": "En preparación", "En preparación": "Listo" };
    if (!model.sessionActive || model.currentRole !== "cook") return;
    if (order && ["Pendiente", "En preparación"].includes(order.status) && nextStatus[order.status]) {
      order.status = nextStatus[order.status];
      order.startedAt = order.status === "En preparación" ? Date.now() : order.startedAt;
      renderPage();
      showToast(`${order.id} actualizado: ${order.status}`);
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
    order.status = "En camino";
    renderPage();
    showToast(`${order.id} actualizado: ${order.status}`);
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
    model.deliveryIncidents.push({ orderId: order.id, detail, createdAt: Date.now() });
    renderPage();
    showToast(`Incidencia registrada para ${order.id}.`, "warning");
    return;
  }
  const demoRoleButton = event.target.closest("[data-demo-role]");
  if (demoRoleButton) {
    const account = model.roles[demoRoleButton.dataset.demoRole];
    if (!account) return;
    document.getElementById("loginUsername").value = account.username;
    document.getElementById("loginPassword").value = account.password;
    document.getElementById("loginForm").requestSubmit();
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
    return;
  }
  const cartChange = event.target.closest("[data-cart-change]");
  if (cartChange) {
    const cartItem = model.comanda.items.find((item) => item.productId === cartChange.dataset.productId);
    if (!cartItem) return;
    cartItem.quantity += Number(cartChange.dataset.cartChange);
    if (cartItem.quantity <= 0) model.comanda.items = model.comanda.items.filter((item) => item !== cartItem);
    renderComanda();
    return;
  }
  const removeCartItem = event.target.closest("[data-remove-cart-item]");
  if (removeCartItem) {
    model.comanda.items = model.comanda.items.filter((item) => item.productId !== removeCartItem.dataset.removeCartItem);
    renderComanda();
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
    order.status = "Cancelado";
    updateOrderEntryView();
    renderNavigation();
    showToast(`${order.id} fue cancelado.`);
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
    document.getElementById("orderSearch").value = "";
    document.getElementById("orderStatusFilter").value = "";
    updateOrderTable();
    return;
  }
  if (event.target.closest("#inventoryFilter")) {
    const filter = document.getElementById("inventoryFilter");
    filter.classList.toggle("active");
    filter.classList.toggle("btn-warning", filter.classList.contains("active"));
    filter.classList.toggle("btn-outline-secondary", !filter.classList.contains("active"));
    updateInventoryTable();
    return;
  }
  if (event.target.closest("#showLowStock")) {
    const filter = document.getElementById("inventoryFilter");
    if (!filter.classList.contains("active")) {
      filter.classList.add("active", "btn-warning");
      filter.classList.remove("btn-outline-secondary");
    }
    updateInventoryTable(true);
    return;
  }
  const availability = event.target.closest("[data-availability]");
  if (availability && model.currentRole === "admin") {
    const product = model.products.find(item => item.id === availability.dataset.availability);
    if (product) {
      product.available = !product.available;
      document.getElementById("productMatches").innerHTML = productCards();
      document.querySelector(`[data-availability="${CSS.escape(product.id)}"]`)?.focus();
    }
    return;
  }
  if (event.target.closest("#logoutButton")) {
    logout();
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "productLookup") {
    productSearch = event.target.value;
    document.getElementById("productMatches").innerHTML = productCards();
  }
  if (event.target.id === "orderSearch") updateOrderTable();
  if (event.target.id === "inventorySearch") updateInventoryTable();
  if (event.target.id === "menuSearch") {
    model.comanda.search = event.target.value;
    renderMenuProducts();
  }
  if (event.target.id === "orderCustomer") model.comanda.customer = event.target.value;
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
  if (event.target.id === "orderStatusFilter") updateOrderTable();
  if (event.target.id === "orderChannel") {
    model.comanda.channel = event.target.value;
    const delivery = event.target.value === "Delivery";
    document.getElementById("deliveryAddressField").classList.toggle("d-none", !delivery);
    document.getElementById("deliveryAddress").required = delivery;
    document.getElementById("deliveryAddress").classList.remove("is-invalid");
    document.getElementById("comandaError").classList.add("d-none");
  }
});

function updateClock() {
  document.getElementById("liveClock").textContent = new Intl.DateTimeFormat("es-PE", {
    weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
  }).format(new Date());
}

document.getElementById("stockIncidentModal").addEventListener("show.bs.modal", () => {
  document.getElementById("incidentOrderLabel").textContent = model.currentIncidentOrderId
    ? `Comanda #${model.currentIncidentOrderId}`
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
  document.getElementById("receiptOrder").innerHTML = '<option value="">Compra directa</option>' +
    model.purchaseOrders.filter(o => o.status === "Pendiente").map(o => `<option>${safe(o.id)}</option>`).join("");
  receiptIngredients();
});
document.getElementById("receiptOrder").addEventListener("change", receiptIngredients);

document.getElementById("purchaseReceiptForm").addEventListener("submit", registerPurchaseReceipt);
document.getElementById("purchaseReceiptModal").addEventListener("hidden.bs.modal", () => {
  document.getElementById("purchaseReceiptForm").reset();
});

document.getElementById("stockIncidentForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!model.sessionActive || model.currentRole !== "cook") return;
  const order = model.orders.find((item) => item.id === model.currentIncidentOrderId);
  if (!order || !["Pendiente", "En preparación", "Listo"].includes(order.status)) {
    showToast("La comanda asociada ya no está activa.", "warning");
    return;
  }
  const ingredient = document.getElementById("incidentIngredient").value;
  const level = document.getElementById("incidentLevel").value;
  const detail = document.getElementById("incidentDetail").value.trim();
  if (!ingredient || !level || !detail) return;
  model.stockIncidents.push({
    orderId: model.currentIncidentOrderId || "Cocina",
    ingredient,
    level,
    detail,
    createdAt: Date.now()
  });
  bootstrap.Modal.getInstance(document.getElementById("stockIncidentModal")).hide();
  if (model.currentPage === "orders") renderPage();
  showToast(`Incidencia de ${ingredient} registrada para cocina.`, "warning");
});

document.getElementById("stockIncidentModal").addEventListener("hidden.bs.modal", () => {
  model.currentIncidentOrderId = null;
  document.getElementById("stockIncidentForm").reset();
});

updateClock();
window.setInterval(updateClock, 1000);
window.setInterval(() => {
  if (model.sessionActive && model.currentRole === "cook" && ["dashboard", "orders"].includes(model.currentPage)) updateKitchenWaitTimers();
}, 30000);
document.body.classList.add("login-mode");
