import { configured, publicConfig, publicMenu, submitTableOrder, callWaiter, checkTableOrderStatus } from "./database.js";
import { catalog as printedMenu, categories } from "./catalog.js";
import { getCategoryMeta } from "./category-icons.js";
import { syncAccessibilityWidget } from "./accessibility.js";

export const MESA_CART_STORAGE_PREFIX = "burgers-gm-mesa-cart-v1-";
export const TABLE_ORDERS_STORAGE_KEY = "burgers-gm-table-orders-v1";
export const WAITER_COOLDOWN_STORAGE_KEY = "burgers-gm-waiter-cooldown-v1";
export const WAITER_COOLDOWN_MS = 30_000;
export const ORDER_POLL_INTERVAL_MS = 8_000;
export const MAX_ITEM_QUANTITY = 20;

export const QUICK_ITEM_NOTES = Object.freeze([
  "Sin cremas",
  "Ají aparte",
  "Sin ensalada",
  "Bien cocido",
  "Papas al hilo"
]);

export const WAITER_REASONS = Object.freeze([
  "Necesito atención",
  "Pedir la cuenta",
  "Servilletas / cubiertos",
  "Consultar bebida o plato"
]);

const DEFAULT_TABLE_COUNT = 10;
const MAX_TABLE_COUNT = 50;
const TRACKED_ORDER_MAX_AGE_MS = 12 * 3600 * 1000;

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function slugifyCategory(value) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function cleanMesaText(value, maxLen = 140) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

export function formatSoles(amount) {
  return Number.isFinite(amount) ? `S/ ${amount.toFixed(2)}` : "Por confirmar";
}

export function normalizeTableCount(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_TABLE_COUNT;
  return Math.min(MAX_TABLE_COUNT, parsed);
}

export function parseTableNumberParam(searchOrUrl) {
  if (searchOrUrl == null) return null;
  let params;
  if (searchOrUrl instanceof URLSearchParams) {
    params = searchOrUrl;
  } else {
    const raw = String(searchOrUrl).trim();
    if (!raw) return null;
    if (/^[a-z]+:\/\//i.test(raw)) {
      try {
        params = new URL(raw).searchParams;
      } catch {
        return null;
      }
    } else {
      const queryPart = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1).split("#")[0] : raw.replace(/^\?/, "").split("#")[0];
      params = new URLSearchParams(queryPart);
    }
  }
  const candidate = params.get("m") ?? params.get("mesa");
  if (candidate == null) return null;
  const trimmed = candidate.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isInteger(num) && num >= 1 ? num : null;
}

export function validateTableNumber(tableNumber, tableCount = DEFAULT_TABLE_COUNT) {
  const max = normalizeTableCount(tableCount);
  const num = typeof tableNumber === "string" && /^\d+$/.test(tableNumber.trim())
    ? Number.parseInt(tableNumber.trim(), 10)
    : Number(tableNumber);
  if (!Number.isInteger(num) || num < 1 || num > max) return null;
  return num;
}

export function formatTableLabel(tableNumber) {
  const num = Number(tableNumber);
  if (!Number.isInteger(num) || num < 1) return "Mesa";
  return `Mesa ${String(num).padStart(2, "0")}`;
}

export function resolveMesaImageUrl(path) {
  const raw = String(path ?? "").trim();
  if (!raw) return new URL("../../assets/images/web/logo.webp", import.meta.url).href;
  if (/^(https?:\/\/|data:|blob:|\/)/i.test(raw)) return raw;
  const cleanPath = raw.replace(/^(\.\.?\/)+/, "");
  if (!cleanPath) return new URL("../../assets/images/web/logo.webp", import.meta.url).href;
  return new URL("../../" + cleanPath, import.meta.url).href;
}

export function isValidOptionalCustomerName(value) {
  const name = cleanMesaText(value, 60);
  if (!name) return true;
  const letters = (name.match(/\p{L}/gu) || []).length;
  return letters >= 2 && /^[\p{L}\s.'-]+$/u.test(name);
}

export function toggleQuickNoteText(currentNote, chipText) {
  const chip = cleanMesaText(chipText, 60);
  if (!chip) return cleanMesaText(currentNote, 140);
  const parts = String(currentNote ?? "")
    .split(",")
    .map((part) => cleanMesaText(part, 80))
    .filter(Boolean);
  const targetNorm = normalizeText(chip);
  const existingIdx = parts.findIndex((part) => normalizeText(part) === targetNorm);
  if (existingIdx >= 0) {
    parts.splice(existingIdx, 1);
  } else {
    parts.push(chip);
  }
  return cleanMesaText(parts.join(", "), 140);
}

export function hasQuickNote(currentNote, chipText) {
  const targetNorm = normalizeText(cleanMesaText(chipText, 60));
  if (!targetNorm) return false;
  return String(currentNote ?? "")
    .split(",")
    .map((part) => normalizeText(cleanMesaText(part, 80)))
    .includes(targetNorm);
}

export function sanitizeMesaCart(entries, catalogMap) {
  if (!Array.isArray(entries) || !(catalogMap instanceof Map)) return [];
  const merged = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const item = catalogMap.get(entry.id);
    if (!item || item.available === false) continue;
    if (item.price === null || !Number.isFinite(item.price) || item.price <= 0) continue;
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1) continue;
    const note = cleanMesaText(entry.note, 140);
    const prev = merged.get(entry.id);
    if (prev) {
      prev.quantity = Math.min(MAX_ITEM_QUANTITY, prev.quantity + qty);
      if (note && !prev.note) prev.note = note;
    } else {
      merged.set(entry.id, {
        id: entry.id,
        quantity: Math.min(MAX_ITEM_QUANTITY, qty),
        note
      });
    }
  }
  return [...merged.values()];
}

export function mesaCartTotals(cart, catalogMap) {
  const clean = sanitizeMesaCart(cart, catalogMap);
  let itemCount = 0;
  let subtotal = 0;
  for (const line of clean) {
    const item = catalogMap.get(line.id);
    itemCount += line.quantity;
    subtotal += (item?.price ?? 0) * line.quantity;
  }
  return { itemCount, subtotal: Math.round(subtotal * 100) / 100 };
}

export function buildTableOrderPayload({ tableNumber, tableCount = DEFAULT_TABLE_COUNT, items, customer = "", note = "", catalogMap }) {
  const validTable = validateTableNumber(tableNumber, tableCount);
  if (validTable === null) {
    throw new Error("Elige un número de mesa válido antes de enviar el pedido.");
  }
  const cleanItems = sanitizeMesaCart(items, catalogMap);
  if (!cleanItems.length) {
    throw new Error("Agrega al menos un producto disponible a tu pedido.");
  }
  const cleanCustomer = cleanMesaText(customer, 60);
  if (!isValidOptionalCustomerName(cleanCustomer)) {
    throw new Error("Ingresa un nombre válido (solo letras y espacios) o déjalo vacío.");
  }
  const cleanNote = cleanMesaText(note, 200);
  return {
    tableNumber: validTable,
    items: cleanItems.map(({ id, quantity, note: itemNote }) => ({
      id,
      quantity,
      note: itemNote || ""
    })),
    customer: cleanCustomer || null,
    note: cleanNote || null
  };
}

export function mapOrderStatusStep(statusInfo) {
  const estado = String(statusInfo?.estado ?? "esperando_mesero").toLowerCase();
  const pedidoEstado = String(statusInfo?.pedido_estado ?? "").toLowerCase();

  if (estado === "rechazado" || pedidoEstado === "cancelado") {
    return {
      key: "rejected",
      step: 0,
      label: "No confirmado · Consulta con el mesero",
      terminal: true
    };
  }
  if (estado === "confirmado") {
    if (pedidoEstado === "entregado" || pedidoEstado === "completado") {
      return {
        key: "done",
        step: 4,
        label: "Entregado en mesa",
        terminal: true
      };
    }
    if (pedidoEstado === "listo") {
      return {
        key: "ready",
        step: 4,
        label: "¡Listo! Ya sale a tu mesa",
        terminal: false
      };
    }
    if (pedidoEstado === "preparando") {
      return {
        key: "preparing",
        step: 3,
        label: "Preparando en cocina",
        terminal: false
      };
    }
    return {
      key: "confirmed",
      step: 2,
      label: "Confirmado · En cocina",
      terminal: false
    };
  }
  return {
    key: "waiting",
    step: 1,
    label: "Enviado al mesero",
    terminal: false
  };
}

export function getCategorySummary(catalogList, orderedCategories = categories) {
  const byCategory = new Map();
  for (const cat of orderedCategories) {
    if (cat && cat !== "Todas") byCategory.set(cat, []);
  }
  for (const item of catalogList) {
    if (!item?.category) continue;
    if (!byCategory.has(item.category)) byCategory.set(item.category, []);
    byCategory.get(item.category).push(item);
  }
  const summary = [];
  for (const [category, items] of byCategory) {
    if (!items.length) continue;
    const availableItems = items.filter((item) => item.available !== false);
    const priced = (availableItems.length ? availableItems : items)
      .map((item) => item.price)
      .filter((price) => price !== null && Number.isFinite(price) && price > 0);
    summary.push({
      category,
      availableCount: availableItems.length,
      totalCount: items.length,
      minPrice: priced.length ? Math.min(...priced) : null
    });
  }
  return summary;
}

export function friendlyMesaError(error) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Sin conexión a internet. Revisa tu Wi-Fi o datos móviles e intenta otra vez.";
  }
  const msg = String(error?.message ?? error ?? "").trim();
  if (!msg) return "No pudimos comunicarnos con el local. Inténtalo de nuevo o llama al mesero.";
  if (/PGRST202|404|could not find the function|does not exist/i.test(msg)) {
    return "El servicio de pedidos en mesa aún no está activado en el servidor. Avisa al mesero.";
  }
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(msg)) {
    return "No hay buena señal para enviar tu solicitud. Intenta nuevamente o avisa al mesero.";
  }
  return msg;
}

function renderCategorySvg(container, svgString) {
  container.replaceChildren();
  const raw = String(svgString ?? "").trim();
  if (!raw) return;
  if (typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
      const svg = doc.documentElement;
      if (svg && svg.nodeName.toLowerCase() === "svg" && !doc.querySelector("parsererror")) {
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
        container.append(document.importNode(svg, true));
        return;
      }
    } catch {
      // Ignora SVG malformado sin romper el render.
    }
  }
}

if (typeof document !== "undefined") {
  const $ = (id) => document.getElementById(id);

  let catalog = [...printedMenu];
  let catalogMap = new Map(catalog.map((item) => [item.id, item]));
  let tableCount = DEFAULT_TABLE_COUNT;
  let activeTable = null;
  let activeCategory = null;
  let searchQuery = "";
  let cart = [];
  let trackedOrders = [];
  let toastTimer = null;
  let cooldownTimer = null;
  let pollTimer = null;
  let isSubmittingOrder = false;
  let isCallingWaiter = false;
  let lastOpener = null;

  function loadCartForTable(tableNum) {
    if (!tableNum) return [];
    try {
      const raw = localStorage.getItem(MESA_CART_STORAGE_PREFIX + tableNum);
      if (!raw) return [];
      return sanitizeMesaCart(JSON.parse(raw), catalogMap);
    } catch {
      return [];
    }
  }

  function saveCart() {
    if (!activeTable) return;
    try {
      localStorage.setItem(MESA_CART_STORAGE_PREFIX + activeTable, JSON.stringify(cart));
    } catch {
      // Funciona en memoria si localStorage está bloqueado.
    }
  }

  function loadTrackedOrders() {
    try {
      const raw = localStorage.getItem(TABLE_ORDERS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const cutoff = Date.now() - TRACKED_ORDER_MAX_AGE_MS;
      return parsed
        .filter((o) => o && o.id && o.token && Number.isInteger(o.mesa))
        .filter((o) => !o.creado_en || Date.parse(o.creado_en) >= cutoff || Number.isNaN(Date.parse(o.creado_en)))
        .slice(0, 6);
    } catch {
      return [];
    }
  }

  function saveTrackedOrders() {
    try {
      localStorage.setItem(TABLE_ORDERS_STORAGE_KEY, JSON.stringify(trackedOrders.slice(0, 6)));
    } catch {}
  }

  function getWaiterCooldownMap() {
    try {
      const raw = localStorage.getItem(WAITER_COOLDOWN_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function getWaiterCooldownRemainingMs(tableNum) {
    if (!tableNum) return 0;
    const map = getWaiterCooldownMap();
    const lastTs = Number(map[String(tableNum)] || 0);
    if (!lastTs) return 0;
    const elapsed = Date.now() - lastTs;
    return elapsed < WAITER_COOLDOWN_MS ? WAITER_COOLDOWN_MS - elapsed : 0;
  }

  function setWaiterCooldown(tableNum) {
    if (!tableNum) return;
    try {
      const map = getWaiterCooldownMap();
      map[String(tableNum)] = Date.now();
      localStorage.setItem(WAITER_COOLDOWN_STORAGE_KEY, JSON.stringify(map));
    } catch {}
  }

  function showToast(message) {
    const toast = $("mesaToast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      toast.textContent = "";
    }, 2400);
  }

  function updateTableHeaderUI() {
    const label = activeTable ? formatTableLabel(activeTable) : "Elige tu mesa";
    $("tableBadgeText").textContent = label;
    $("categoriesMesaKicker").textContent = activeTable ? `${label} · Atención en salón` : "Atención en salón";
    $("orderSheetMesaLabel").textContent = label;
    $("waiterSheetMesaLabel").textContent = label;
    $("cancelTableSelectBtn").hidden = !activeTable;
  }

  function renderTableSelector() {
    const grid = $("tableGrid");
    grid.replaceChildren();
    for (let num = 1; num <= tableCount; num++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "table-choice-btn";
      btn.dataset.selectTable = String(num);
      btn.setAttribute("aria-pressed", String(num === activeTable));
      const small = document.createElement("small");
      small.textContent = "Mesa";
      const strong = document.createElement("strong");
      strong.textContent = String(num).padStart(2, "0");
      btn.append(small, strong);
      grid.append(btn);
    }
  }

  function updateTableUrl(tableNum) {
    const url = new URL(window.location.href);
    url.searchParams.delete("mesa");
    url.searchParams.set("m", String(tableNum));
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }

  function selectTable(tableNum) {
    const valid = validateTableNumber(tableNum, tableCount);
    if (!valid) return;
    activeTable = valid;
    cart = loadCartForTable(activeTable);
    updateTableUrl(activeTable);
    updateTableHeaderUI();
    $("tableSelectorSection").hidden = true;
    $("menuControlsSection").hidden = false;
    renderAll();
    void refreshTrackedOrders();
  }

  function openTableSelector(allowCancel = true) {
    renderTableSelector();
    $("cancelTableSelectBtn").hidden = !(allowCancel && activeTable);
    $("tableSelectorSection").hidden = false;
    if (!activeTable) {
      $("menuControlsSection").hidden = true;
      $("categoriesView").hidden = true;
      $("productsView").hidden = true;
      $("searchView").hidden = true;
      $("bottomOrderBar").hidden = true;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function categoryHash(category) {
    return `#cat-${encodeURIComponent(slugifyCategory(category))}`;
  }

  function findCategoryByHash(hash) {
    if (!hash || !hash.startsWith("#cat-")) return null;
    const targetSlug = decodeURIComponent(hash.slice(5));
    const summary = getCategorySummary(catalog, categories);
    return summary.find((entry) => slugifyCategory(entry.category) === targetSlug)?.category ?? null;
  }

  function openCategory(category, { historyMode = "push" } = {}) {
    activeCategory = category;
    searchQuery = "";
    $("mesaSearch").value = "";
    $("clearSearchBtn").hidden = true;

    const url = new URL(window.location.href);
    const nextUrl = url.pathname + url.search + categoryHash(category);
    if (historyMode === "push") {
      history.pushState({ view: "category", category }, "", nextUrl);
    } else if (historyMode === "replace") {
      history.replaceState({ view: "category", category }, "", nextUrl);
    }
    renderViews();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function showCategoriesView({ fromPopstate = false } = {}) {
    activeCategory = null;
    searchQuery = "";
    $("mesaSearch").value = "";
    $("clearSearchBtn").hidden = true;
    if (!fromPopstate) {
      if (history.state?.view === "category") {
        history.back();
        return;
      }
      const url = new URL(window.location.href);
      history.replaceState({ view: "categories" }, "", url.pathname + url.search);
    }
    renderViews();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function getCartEntry(productId) {
    return cart.find((line) => line.id === productId) || null;
  }

  function addProduct(productId) {
    if (!activeTable) {
      openTableSelector(false);
      return;
    }
    const item = catalogMap.get(productId);
    if (!item || item.available === false || item.price === null) return;
    const existing = getCartEntry(productId);
    if (existing) {
      if (existing.quantity >= MAX_ITEM_QUANTITY) {
        showToast(`Máximo ${MAX_ITEM_QUANTITY} unidades por plato.`);
        return;
      }
      existing.quantity += 1;
    } else {
      cart.push({ id: productId, quantity: 1, note: "" });
    }
    saveCart();
    renderAll();
    const qty = existing ? existing.quantity : 1;
    showToast(`${item.name} · ${qty} en tu pedido`);
  }

  function changeProductQty(productId, delta) {
    const existing = getCartEntry(productId);
    if (!existing) return;
    const next = existing.quantity + delta;
    if (next <= 0) {
      cart = cart.filter((line) => line.id !== productId);
    } else {
      existing.quantity = Math.min(MAX_ITEM_QUANTITY, next);
    }
    saveCart();
    renderAll();
  }

  function updateProductNote(productId, noteText) {
    const existing = getCartEntry(productId);
    if (!existing) return;
    existing.note = cleanMesaText(noteText, 140);
    saveCart();
  }

  function toggleProductQuickNote(productId, chipText) {
    const existing = getCartEntry(productId);
    if (!existing) return;
    existing.note = toggleQuickNoteText(existing.note, chipText);
    saveCart();
    renderAll();
  }

  function renderCategoryGrid() {
    const grid = $("categoryGrid");
    grid.replaceChildren();
    const summary = getCategorySummary(catalog, categories);

    for (const entry of summary) {
      const meta = getCategoryMeta(entry.category);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "category-card";
      card.dataset.openCategory = entry.category;
      if (meta?.color) card.style.setProperty("--cat-color", meta.color);
      if (meta?.accent) card.style.setProperty("--cat-accent", meta.accent);

      const iconWrap = document.createElement("span");
      iconWrap.className = "category-card-icon";
      renderCategorySvg(iconWrap, meta?.iconSvg);

      const body = document.createElement("div");
      body.className = "category-card-body";
      const h2 = document.createElement("h2");
      h2.textContent = entry.category;
      const tagline = document.createElement("p");
      tagline.textContent = meta?.tagline || "Platos preparados al momento";
      body.append(h2, tagline);

      const foot = document.createElement("div");
      foot.className = "category-card-foot";
      const count = document.createElement("span");
      count.className = "category-card-count";
      count.textContent = `${entry.availableCount} ${entry.availableCount === 1 ? "opción" : "opciones"}`;
      const minPrice = document.createElement("span");
      minPrice.className = "category-card-price";
      minPrice.textContent = entry.minPrice ? `Desde ${formatSoles(entry.minPrice)}` : "Consultar";
      foot.append(count, minPrice);

      card.append(iconWrap, body, foot);
      grid.append(card);
    }
  }

  function renderCategoryPills() {
    const pills = $("categoryPills");
    pills.replaceChildren();
    const summary = getCategorySummary(catalog, categories);
    for (const entry of summary) {
      const meta = getCategoryMeta(entry.category);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-pill-btn";
      btn.dataset.pillCategory = entry.category;
      btn.setAttribute("aria-current", String(entry.category === activeCategory));
      if (meta?.color) btn.style.setProperty("--cat-color", meta.color);

      const icon = document.createElement("span");
      icon.className = "pill-icon";
      renderCategorySvg(icon, meta?.iconSvg);
      const label = document.createElement("span");
      label.textContent = entry.category;
      btn.append(icon, label);
      pills.append(btn);
    }
    const currentPill = pills.querySelector('[aria-current="true"]');
    currentPill?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  function createProductCard(item, { showCategoryTag = false } = {}) {
    const entry = getCartEntry(item.id);
    const qty = entry ? entry.quantity : 0;
    const isUnavailable = item.available === false;
    const isConsult = item.price === null || !Number.isFinite(item.price) || item.price <= 0;

    const card = document.createElement("article");
    card.className = "product-card";
    if (qty > 0) card.classList.add("is-in-order");
    if (isUnavailable) card.classList.add("is-unavailable");

    const main = document.createElement("div");
    main.className = "product-card-main";

    const thumb = document.createElement("div");
    thumb.className = "product-thumb";
    const img = document.createElement("img");
    img.src = resolveMesaImageUrl(item.image);
    img.alt = item.name;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = 96;
    img.height = 96;
    img.addEventListener("error", () => {
      img.src = resolveMesaImageUrl("assets/images/web/logo.webp");
    }, { once: true });
    thumb.append(img);

    const info = document.createElement("div");
    info.className = "product-info";
    if (showCategoryTag) {
      const tag = document.createElement("span");
      tag.className = "product-cat-tag";
      tag.textContent = item.category;
      info.append(tag);
    }

    const title = document.createElement("h2");
    title.textContent = item.name;
    const desc = document.createElement("p");
    desc.className = "product-desc";
    desc.textContent = item.description || "Preparado al momento en nuestro local.";

    const bottom = document.createElement("div");
    bottom.className = "product-bottom-row";
    const price = document.createElement("span");
    price.className = "product-price";
    if (isUnavailable) {
      price.classList.add("is-consult");
      price.textContent = "Agotado";
    } else if (isConsult) {
      price.classList.add("is-consult");
      price.textContent = "Precio por confirmar";
    } else {
      price.textContent = formatSoles(item.price);
    }
    bottom.append(price);

    if (isUnavailable) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "disabled-dish-btn";
      btn.disabled = true;
      btn.textContent = "Agotado";
      bottom.append(btn);
    } else if (isConsult) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "disabled-dish-btn";
      btn.disabled = true;
      btn.textContent = "Consultar con el mesero";
      bottom.append(btn);
    } else if (qty === 0) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "add-dish-btn";
      btn.dataset.addId = item.id;
      btn.textContent = "+ Agregar";
      btn.setAttribute("aria-label", `Agregar ${item.name} al pedido`);
      bottom.append(btn);
    } else {
      const stepper = document.createElement("div");
      stepper.className = "qty-stepper";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.dataset.qtyId = item.id;
      minus.dataset.delta = "-1";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `Quitar una unidad de ${item.name}`);

      const count = document.createElement("span");
      count.textContent = String(qty);

      const plus = document.createElement("button");
      plus.type = "button";
      plus.dataset.qtyId = item.id;
      plus.dataset.delta = "1";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Agregar otra unidad de ${item.name}`);

      stepper.append(minus, count, plus);
      bottom.append(stepper);
    }

    info.append(title, desc, bottom);
    main.append(thumb, info);
    card.append(main);

    if (qty > 0) {
      card.append(createItemNotesPanel(item.id, entry.note));
    }

    return card;
  }

  function createItemNotesPanel(productId, currentNote) {
    const panel = document.createElement("div");
    panel.className = "item-notes-panel";

    const top = document.createElement("div");
    top.className = "item-notes-top";
    const label = document.createElement("span");
    label.className = "item-notes-label";
    label.textContent = "Notas rápidas para cocina:";
    top.append(label);

    const chips = document.createElement("div");
    chips.className = "notes-chips-row";
    for (const chipText of QUICK_ITEM_NOTES) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "note-chip";
      chip.dataset.noteId = productId;
      chip.dataset.noteChip = chipText;
      chip.setAttribute("aria-pressed", String(hasQuickNote(currentNote, chipText)));
      chip.textContent = chipText;
      chips.append(chip);
    }

    const input = document.createElement("input");
    input.type = "text";
    input.className = "item-note-input";
    input.maxLength = 140;
    input.placeholder = "Otra indicación (ej. sin cebolla, poco hielo)...";
    input.value = currentNote || "";
    input.dataset.noteInputId = productId;
    input.setAttribute("aria-label", "Nota libre para este plato");

    panel.append(top, chips, input);
    return panel;
  }

  function renderProductsForCategory() {
    if (!activeCategory) return;
    const meta = getCategoryMeta(activeCategory);
    const items = catalog.filter((item) => item.category === activeCategory);
    const availCount = items.filter((item) => item.available !== false).length;

    const iconWrap = $("activeCategoryIcon");
    if (meta?.color) iconWrap.style.setProperty("--cat-color", meta.color);
    if (meta?.accent) iconWrap.style.setProperty("--cat-accent", meta.accent);
    renderCategorySvg(iconWrap, meta?.iconSvg);
    $("activeCategoryTitle").textContent = activeCategory;
    $("activeCategoryCount").textContent = `${availCount} de ${items.length} disponibles`;

    renderCategoryPills();

    const grid = $("productGrid");
    grid.replaceChildren(...items.map((item) => createProductCard(item)));
  }

  function renderSearchResults() {
    const q = normalizeText(searchQuery);
    const matches = catalog.filter((item) =>
      normalizeText(`${item.name} ${item.category} ${item.description}`).includes(q)
    );
    $("searchResultsTitle").textContent = `Resultados para “${searchQuery}”`;
    $("searchResultsCount").textContent = `${matches.length} ${matches.length === 1 ? "plato encontrado" : "platos encontrados"}`;
    const grid = $("searchProductGrid");
    grid.replaceChildren(...matches.map((item) => createProductCard(item, { showCategoryTag: true })));
    $("searchEmptyState").hidden = matches.length > 0;
  }

  function renderViews() {
    if (!activeTable) {
      $("categoriesView").hidden = true;
      $("productsView").hidden = true;
      $("searchView").hidden = true;
      return;
    }
    const isSearching = searchQuery.length > 0;
    if (isSearching) {
      $("categoriesView").hidden = true;
      $("productsView").hidden = true;
      $("searchView").hidden = false;
      renderSearchResults();
      return;
    }
    $("searchView").hidden = true;
    if (activeCategory) {
      $("categoriesView").hidden = true;
      $("productsView").hidden = false;
      renderProductsForCategory();
    } else {
      $("productsView").hidden = true;
      $("categoriesView").hidden = false;
      renderCategoryGrid();
    }
  }

  function renderBottomBarAndSheet() {
    cart = sanitizeMesaCart(cart, catalogMap);
    const { itemCount, subtotal } = mesaCartTotals(cart, catalogMap);

    $("bottomOrderBar").hidden = !activeTable || itemCount === 0;
    const itemWord = itemCount === 1 ? "ítem" : "ítems";
    $("bottomOrderSummary").textContent = `${itemCount} ${itemWord} · ${formatSoles(subtotal)}`;

    $("clearOrderBtn").hidden = itemCount === 0;
    $("sheetEmptyNotice").hidden = itemCount > 0;
    $("tableOrderForm").hidden = itemCount === 0;
    $("sheetSubtotal").textContent = formatSoles(subtotal);

    const container = $("sheetCartItems");
    container.replaceChildren();
    for (const line of cart) {
      const item = catalogMap.get(line.id);
      const row = document.createElement("div");
      row.className = "sheet-cart-row";

      const top = document.createElement("div");
      top.className = "sheet-cart-top";

      const img = document.createElement("img");
      img.className = "sheet-cart-thumb";
      img.src = resolveMesaImageUrl(item.image);
      img.alt = "";
      img.width = 56;
      img.height = 56;

      const info = document.createElement("div");
      info.className = "sheet-cart-info";
      const name = document.createElement("strong");
      name.textContent = item.name;
      const lineTotal = document.createElement("span");
      lineTotal.textContent = formatSoles(item.price * line.quantity);
      info.append(name, lineTotal);

      const controls = document.createElement("div");
      controls.className = "sheet-cart-controls";
      const stepper = document.createElement("div");
      stepper.className = "qty-stepper";

      const minus = document.createElement("button");
      minus.type = "button";
      minus.dataset.qtyId = item.id;
      minus.dataset.delta = "-1";
      minus.textContent = "−";
      minus.setAttribute("aria-label", `Quitar una unidad de ${item.name}`);

      const qtySpan = document.createElement("span");
      qtySpan.textContent = String(line.quantity);

      const plus = document.createElement("button");
      plus.type = "button";
      plus.dataset.qtyId = item.id;
      plus.dataset.delta = "1";
      plus.textContent = "+";
      plus.setAttribute("aria-label", `Agregar otra unidad de ${item.name}`);

      stepper.append(minus, qtySpan, plus);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "sheet-remove-btn";
      remove.dataset.removeId = item.id;
      remove.textContent = "Quitar";

      controls.append(stepper, remove);
      top.append(img, info);
      row.append(top, controls, createItemNotesPanel(item.id, line.note));
      container.append(row);
    }
  }

  function renderTracker() {
    const visibleOrders = trackedOrders.filter((order) => !order.dismissed && (!activeTable || order.mesa === activeTable));
    const section = $("orderTrackerSection");
    const list = $("trackerList");
    if (!visibleOrders.length) {
      section.hidden = true;
      list.replaceChildren();
      return;
    }
    section.hidden = false;
    list.replaceChildren();

    const stepLabels = [
      "Enviado al mesero",
      "Confirmado · En cocina",
      "Preparando",
      "¡Listo!"
    ];

    for (const order of visibleOrders) {
      const status = mapOrderStatusStep(order);
      const card = document.createElement("article");
      card.className = "tracker-card";
      if (status.key === "ready" || status.key === "done") card.classList.add("is-ready");
      if (status.key === "rejected") card.classList.add("is-rejected");

      const top = document.createElement("div");
      top.className = "tracker-card-top";
      const titleWrap = document.createElement("div");
      titleWrap.className = "tracker-card-title";
      const title = document.createElement("strong");
      title.textContent = `${order.mesaLabel || formatTableLabel(order.mesa)} · ${status.label}`;
      const sub = document.createElement("span");
      sub.textContent = `Total: ${formatSoles(Number(order.total))}`;
      titleWrap.append(title, sub);

      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "tracker-dismiss-btn";
      dismiss.dataset.dismissOrder = order.id;
      dismiss.setAttribute("aria-label", "Ocultar seguimiento de este pedido");
      dismiss.textContent = "×";

      top.append(titleWrap, dismiss);
      card.append(top);

      if (status.key === "rejected") {
        const note = document.createElement("p");
        note.className = "tracker-rejected-note";
        note.textContent = "Este pedido no pudo confirmarse. Por favor toca «Llamar al mesero» para ayudarte.";
        card.append(note);
      } else {
        const steps = document.createElement("div");
        steps.className = "tracker-steps";
        stepLabels.forEach((lbl, idx) => {
          const stepNum = idx + 1;
          const el = document.createElement("div");
          el.className = "tracker-step";
          if (stepNum < status.step) el.classList.add("is-done");
          else if (stepNum === status.step) el.classList.add("is-active");
          const bar = document.createElement("div");
          bar.className = "tracker-step-bar";
          const txt = document.createElement("span");
          txt.textContent = lbl;
          el.append(bar, txt);
          steps.append(el);
        });
        card.append(steps);
      }
      list.append(card);
    }
  }

  function renderWaiterSheetState() {
    const grid = $("waiterReasonGrid");
    if (!grid.childElementCount) {
      for (const reason of WAITER_REASONS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "waiter-reason-btn";
        btn.dataset.waiterReason = reason;
        const label = document.createElement("span");
        label.textContent = reason;
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "→";
        btn.append(label, arrow);
        grid.append(btn);
      }
    }

    const remainingMs = getWaiterCooldownRemainingMs(activeTable);
    const secs = Math.ceil(remainingMs / 1000);
    const inCooldown = remainingMs > 0;

    $("callWaiterBtn").classList.toggle("is-cooldown", inCooldown);
    for (const btn of grid.querySelectorAll("button")) {
      btn.disabled = inCooldown || isCallingWaiter;
    }

    const cooldownEl = $("waiterCooldownText");
    if (inCooldown) {
      cooldownEl.hidden = false;
      cooldownEl.textContent = `Aviso enviado. Podrás volver a llamar en ${secs} s.`;
    } else {
      cooldownEl.hidden = true;
      cooldownEl.textContent = "";
    }
  }

  function startCooldownTicker() {
    clearInterval(cooldownTimer);
    renderWaiterSheetState();
    if (getWaiterCooldownRemainingMs(activeTable) <= 0) return;
    cooldownTimer = setInterval(() => {
      renderWaiterSheetState();
      if (getWaiterCooldownRemainingMs(activeTable) <= 0) {
        clearInterval(cooldownTimer);
      }
    }, 1000);
  }

  function renderAll() {
    renderViews();
    renderBottomBarAndSheet();
    renderTracker();
    renderWaiterSheetState();
  }

  async function refreshTrackedOrders() {
    if (!configured) return;
    const pollTargets = trackedOrders.filter((order) => {
      if (order.dismissed) return false;
      return !mapOrderStatusStep(order).terminal;
    });
    if (!pollTargets.length) return;

    let changed = false;
    await Promise.all(pollTargets.map(async (order) => {
      try {
        const latest = await checkTableOrderStatus({ id: order.id, token: order.token });
        if (!latest || typeof latest !== "object") return;
        const nextEstado = latest.estado ?? order.estado;
        const nextPedidoEstado = latest.pedido_estado ?? order.pedido_estado ?? null;
        const nextUpdated = latest.actualizado_en || latest.atendido_en || order.actualizado_en;
        if (nextEstado !== order.estado || nextPedidoEstado !== order.pedido_estado || nextUpdated !== order.actualizado_en) {
          order.estado = nextEstado;
          order.pedido_estado = nextPedidoEstado;
          order.actualizado_en = nextUpdated;
          if (latest.total != null) order.total = Number(latest.total);
          changed = true;
        }
      } catch {
        // Ignora errores temporales de red durante polling.
      }
    }));

    if (changed) {
      saveTrackedOrders();
      renderTracker();
    }
  }

  function openDialog(dialog, openerEl) {
    if (dialog.open) return;
    lastOpener = openerEl || document.activeElement;
    dialog.showModal();
    document.body.classList.add("sheet-open");
  }

  function setupDialogClose(dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      if (!$("orderSheet").open && !$("waiterSheet").open) {
        document.body.classList.remove("sheet-open");
      }
      if (dialog === $("orderSheet")) {
        renderViews();
      }
      if (lastOpener && lastOpener.isConnected) {
        lastOpener.focus({ preventScroll: true });
      }
    });
  }

  function handleCardInteraction(container) {
    container.addEventListener("click", (event) => {
      const addBtn = event.target.closest("button[data-add-id]");
      if (addBtn) {
        addProduct(addBtn.dataset.addId);
        return;
      }
      const qtyBtn = event.target.closest("button[data-qty-id]");
      if (qtyBtn) {
        changeProductQty(qtyBtn.dataset.qtyId, Number(qtyBtn.dataset.delta));
        return;
      }
      const removeBtn = event.target.closest("button[data-remove-id]");
      if (removeBtn) {
        const id = removeBtn.dataset.removeId;
        cart = cart.filter((line) => line.id !== id);
        saveCart();
        renderAll();
        return;
      }
      const chipBtn = event.target.closest("button[data-note-chip]");
      if (chipBtn) {
        toggleProductQuickNote(chipBtn.dataset.noteId, chipBtn.dataset.noteChip);
      }
    });

    container.addEventListener("input", (event) => {
      const noteInput = event.target.closest("input[data-note-input-id]");
      if (!noteInput) return;
      updateProductNote(noteInput.dataset.noteInputId, noteInput.value);
      const itemId = noteInput.dataset.noteInputId;
      const entry = getCartEntry(itemId);
      const card = noteInput.closest(".item-notes-panel");
      if (card && entry) {
        for (const chip of card.querySelectorAll("button[data-note-chip]")) {
          chip.setAttribute("aria-pressed", String(hasQuickNote(entry.note, chip.dataset.noteChip)));
        }
      }
    });
  }

  // Wire up events
  $("brandHomeLink").addEventListener("click", (event) => {
    event.preventDefault();
    if (!activeTable) {
      openTableSelector(false);
      return;
    }
    showCategoriesView();
  });

  $("tableBadgeBtn").addEventListener("click", () => openTableSelector(true));
  $("cancelTableSelectBtn").addEventListener("click", () => {
    $("tableSelectorSection").hidden = true;
  });

  $("tableGrid").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-select-table]");
    if (btn) selectTable(Number(btn.dataset.selectTable));
  });

  $("categoryGrid").addEventListener("click", (event) => {
    const card = event.target.closest("button[data-open-category]");
    if (card) openCategory(card.dataset.openCategory, { historyMode: "push" });
  });

  $("categoryPills").addEventListener("click", (event) => {
    const pill = event.target.closest("button[data-pill-category]");
    if (pill && pill.dataset.pillCategory !== activeCategory) {
      openCategory(pill.dataset.pillCategory, { historyMode: "replace" });
    }
  });

  $("backToCategoriesBtn").addEventListener("click", () => showCategoriesView());

  $("mesaSearch").addEventListener("input", (event) => {
    searchQuery = event.target.value.trim();
    $("clearSearchBtn").hidden = searchQuery.length === 0;
    renderViews();
  });

  function clearSearch() {
    searchQuery = "";
    $("mesaSearch").value = "";
    $("clearSearchBtn").hidden = true;
    renderViews();
  }

  $("clearSearchBtn").addEventListener("click", () => {
    clearSearch();
    $("mesaSearch").focus();
  });
  $("resetSearchBtn").addEventListener("click", clearSearch);
  $("emptyResetSearchBtn").addEventListener("click", clearSearch);

  handleCardInteraction($("productGrid"));
  handleCardInteraction($("searchProductGrid"));
  handleCardInteraction($("sheetCartItems"));

  $("openOrderSheetBtn").addEventListener("click", (event) => {
    $("orderError").hidden = true;
    renderBottomBarAndSheet();
    openDialog($("orderSheet"), event.currentTarget);
  });
  $("closeOrderSheetBtn").addEventListener("click", () => $("orderSheet").close());
  setupDialogClose($("orderSheet"));

  $("clearOrderBtn").addEventListener("click", () => {
    cart = [];
    saveCart();
    renderAll();
    $("orderSheet").close();
  });

  $("tableOrderForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (isSubmittingOrder) return;
    const errorEl = $("orderError");
    errorEl.hidden = true;

    let payload;
    try {
      payload = buildTableOrderPayload({
        tableNumber: activeTable,
        tableCount,
        items: cart,
        customer: $("customerNameInput").value,
        note: $("orderNoteInput").value,
        catalogMap
      });
    } catch (validationError) {
      errorEl.textContent = validationError.message;
      errorEl.hidden = false;
      return;
    }

    if (!configured) {
      errorEl.textContent = "Este entorno local no tiene conexión con la cocina. Solicita al mesero tomar tu orden.";
      errorEl.hidden = false;
      return;
    }

    const submitBtn = $("submitOrderBtn");
    isSubmittingOrder = true;
    submitBtn.disabled = true;
    submitBtn.textContent = "Enviando pedido...";

    try {
      const response = await submitTableOrder(payload);
      const tracked = {
        id: response.id,
        token: response.token,
        mesa: payload.tableNumber,
        mesaLabel: response.mesa_label || formatTableLabel(payload.tableNumber),
        estado: response.estado || "esperando_mesero",
        pedido_estado: null,
        total: response.total ?? mesaCartTotals(cart, catalogMap).subtotal,
        creado_en: response.creado_en || new Date().toISOString(),
        actualizado_en: response.creado_en || new Date().toISOString(),
        dismissed: false
      };
      trackedOrders = [tracked, ...trackedOrders.filter((o) => o.id !== tracked.id)].slice(0, 6);
      saveTrackedOrders();

      cart = [];
      saveCart();
      $("orderNoteInput").value = "";
      $("orderSheet").close();
      renderAll();
      showToast(`¡Pedido enviado para ${formatTableLabel(payload.tableNumber)}!`);
    } catch (err) {
      errorEl.textContent = friendlyMesaError(err);
      errorEl.hidden = false;
    } finally {
      isSubmittingOrder = false;
      submitBtn.disabled = false;
      submitBtn.textContent = "Enviar pedido al mesero";
    }
  });

  $("callWaiterBtn").addEventListener("click", (event) => {
    if (!activeTable) {
      openTableSelector(false);
      showToast("Primero elige tu número de mesa.");
      return;
    }
    $("waiterErrorMsg").hidden = true;
    $("waiterStatusMsg").hidden = true;
    startCooldownTicker();
    openDialog($("waiterSheet"), event.currentTarget);
  });
  $("closeWaiterSheetBtn").addEventListener("click", () => $("waiterSheet").close());
  setupDialogClose($("waiterSheet"));

  $("waiterReasonGrid").addEventListener("click", async (event) => {
    const btn = event.target.closest("button[data-waiter-reason]");
    if (!btn || isCallingWaiter) return;
    if (!activeTable) return;
    if (getWaiterCooldownRemainingMs(activeTable) > 0) return;

    const reason = btn.dataset.waiterReason;
    const errorEl = $("waiterErrorMsg");
    const statusEl = $("waiterStatusMsg");
    errorEl.hidden = true;
    statusEl.hidden = true;

    if (!configured) {
      errorEl.textContent = "Este entorno no está conectado al salón. Puedes acercarte a barra o llamar directamente.";
      errorEl.hidden = false;
      return;
    }

    isCallingWaiter = true;
    renderWaiterSheetState();
    try {
      await callWaiter({ tableNumber: activeTable, reason });
      setWaiterCooldown(activeTable);
      startCooldownTicker();
      statusEl.textContent = `¡Mesero avisado para ${formatTableLabel(activeTable)}!`;
      statusEl.hidden = false;
      showToast(`¡Mesero avisado para ${formatTableLabel(activeTable)}!`);
    } catch (err) {
      errorEl.textContent = friendlyMesaError(err);
      errorEl.hidden = false;
    } finally {
      isCallingWaiter = false;
      renderWaiterSheetState();
    }
  });

  $("trackerList").addEventListener("click", (event) => {
    const dismissBtn = event.target.closest("button[data-dismiss-order]");
    if (!dismissBtn) return;
    const id = dismissBtn.dataset.dismissOrder;
    const target = trackedOrders.find((o) => o.id === id);
    if (target) target.dismissed = true;
    saveTrackedOrders();
    renderTracker();
  });

  window.addEventListener("popstate", (event) => {
    const stateCategory = event.state?.view === "category" ? event.state.category : findCategoryByHash(window.location.hash);
    if (stateCategory) {
      activeCategory = stateCategory;
      renderViews();
    } else {
      showCategoriesView({ fromPopstate: true });
    }
  });

  // Inicialización de arranque
  (async function initMesaApp() {
    trackedOrders = loadTrackedOrders();

    try {
      const cfg = await publicConfig();
      tableCount = normalizeTableCount(cfg?.tableCount);
      syncAccessibilityWidget(Boolean(cfg?.showAccessibility));
    } catch {
      tableCount = DEFAULT_TABLE_COUNT;
      syncAccessibilityWidget(false);
    }

    if (configured) {
      const positions = new Map(printedMenu.map((item, idx) => [item.id, idx]));
      try {
        const remoteMenu = await publicMenu();
        if (Array.isArray(remoteMenu) && remoteMenu.length) {
          catalog = remoteMenu;
          catalog.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
          catalogMap = new Map(catalog.map((item) => [item.id, item]));
        }
      } catch {
        $("mesaNotice").textContent = "Mostrando carta referencial local.";
        $("mesaNotice").hidden = false;
      }
    }

    const requestedTable = parseTableNumberParam(window.location.search);
    const validTable = validateTableNumber(requestedTable, tableCount);
    const initialCategory = findCategoryByHash(window.location.hash);
    if (initialCategory) {
      activeCategory = initialCategory;
    }

    if (validTable) {
      activeTable = validTable;
      cart = loadCartForTable(activeTable);
      updateTableHeaderUI();
      $("tableSelectorSection").hidden = true;
      $("menuControlsSection").hidden = false;
      renderAll();
      void refreshTrackedOrders();
    } else {
      updateTableHeaderUI();
      openTableSelector(false);
      renderTracker();
    }

    startCooldownTicker();
    pollTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshTrackedOrders();
      }
    }, ORDER_POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        void refreshTrackedOrders();
      }
    });
  })();

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloading) return;
      if ($("orderSheet")?.open || $("waiterSheet")?.open) return;
      reloading = true;
      location.reload();
    });
    navigator.serviceWorker.register("../sw.js", { updateViaCache: "none" })
      .then((reg) => {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  }
}
