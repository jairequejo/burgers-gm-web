import { configured, publicConfig, publicMenu } from "./database.js";
import { catalog as printedMenu, categories, ORDER_PHONE } from "./catalog.js";
import { syncAccessibilityWidget } from "./accessibility.js";
import { getCategoryMeta } from "./category-icons.js";

let catalog = printedMenu;
let menuFallbackNotice = "";
let byId = new Map(catalog.map((item) => [item.id, item]));
// IDs cambiaron al catálogo de la carta fotografiada: no reutilizar carritos v1.
const STORAGE_KEY = "burgers-gm-cart-v2";
const soles = (amount) => Number.isFinite(amount) ? `S/ ${amount.toFixed(2)}` : "Por confirmar";
const cleanLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

export function isValidCustomerName(value) {
  const name = cleanLine(value);
  const letters = (name.match(/\p{L}/gu) || []).length;
  return letters >= 2 && /^[\p{L}\s.'-]+$/u.test(name);
}

export function sanitizeCart(value) {
  if (!Array.isArray(value)) return [];
  const result = new Map();
  for (const entry of value) {
    if (!entry || !byId.has(entry.id)) continue;
    const quantity = Number(entry.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) continue;
    result.set(entry.id, Math.min(99, (result.get(entry.id) || 0) + quantity));
  }
  return [...result].map(([id, quantity]) => ({ id, quantity }));
}

export function cartSubtotal(cart) {
  return sanitizeCart(cart).reduce((total, entry) => total + (byId.get(entry.id).price ?? 0) * entry.quantity, 0);
}

function hasUnpricedItems(cart) {
  return sanitizeCart(cart).some(({ id }) => byId.get(id).price === null);
}

function cartTotalLabel(cart) {
  const amount = cartSubtotal(cart);
  if (!hasUnpricedItems(cart)) return soles(amount);
  return amount > 0 ? `${soles(amount)} + por confirmar` : "Por confirmar";
}

function mapLink(point) {
  if (!point || !Number.isFinite(point.latitude) || Math.abs(point.latitude) > 90
    || !Number.isFinite(point.longitude) || Math.abs(point.longitude) > 180) return "";
  return `https://www.google.com/maps/search/?api=1&query=${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`;
}

export function formatOrderMessage(cart, details) {
  const items = sanitizeCart(cart);
  if (!items.length) throw new Error("El carrito está vacío.");
  const name = cleanLine(details.name);
  const phone = cleanLine(details.phone);
  const address = cleanLine(details.address);
  const pickup = details.method === "pickup";
  const locationUrl = pickup ? "" : mapLink(details.location);
  if (!isValidCustomerName(name)) throw new Error("Ingresa un nombre válido (solo letras y espacios).");
  if (!/^9\d{8}$/.test(phone) || (!pickup && !address && !locationUrl)) throw new Error("Completa tus datos de entrega.");
  const lines = [
    pickup ? "Solicitud de recojo en el local - Burger's G&M" : "Solicitud de pedido delivery - Burger's G&M",
    "Cliente: " + name,
    "Celular: " + phone
  ];
  if (!pickup) {
    lines.push(locationUrl ? "Ubicación de entrega: " + locationUrl : "Dirección: " + address);
    const reference = cleanLine(details.reference);
    if (reference) lines.push("Referencia: " + reference);
  }
  lines.push("", "Productos:");
  for (const { id, quantity } of items) {
    const item = byId.get(id);
    lines.push(`${quantity} x ${item.name} - ${item.price === null ? "precio por confirmar" : soles(item.price * quantity)}`);
  }
  lines.push("", hasUnpricedItems(items)
    ? cartSubtotal(items) > 0
      ? `Subtotal de productos con precio publicado: ${soles(cartSubtotal(items))}`
      : "Subtotal: por confirmar"
    : `Subtotal referencial: ${soles(cartSubtotal(items))}`);
  if (!pickup) lines.push("Costo de delivery: por confirmar");
  lines.push("Forma de pago: " + cleanLine(details.payment || "Por coordinar"));
  const notes = cleanLine(details.notes);
  if (notes) lines.push("Indicaciones: " + notes);
  if (details.askPromo) lines.push("Consulta: confirmar si aplica la promoción 2x1 de martes y jueves.");
  lines.push(pickup ? "Por favor, confirmen disponibilidad, precio final y hora de recojo."
    : "Por favor, confirmen disponibilidad, precio final y tiempo de entrega.");
  return lines.join("\n");
}

function readCart() {
  try { return sanitizeCart(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")); }
  catch { return []; }
}

if (typeof document !== "undefined") {
  const initialCart = readCart();
  const initialCount = initialCart.reduce((total, entry) => total + entry.quantity, 0);
  const initialTotal = cartTotalLabel(initialCart);
  if (document.getElementById("cartCount")) document.getElementById("cartCount").textContent = initialCount;
  if (document.getElementById("headerCartCount")) document.getElementById("headerCartCount").textContent = initialCount;
  if (document.getElementById("mobileCartCount")) document.getElementById("mobileCartCount").textContent = initialCount;
  if (document.getElementById("mobileCartTotal")) document.getElementById("mobileCartTotal").textContent = initialTotal;
  if (document.getElementById("mobileCartBar")) {
    document.getElementById("mobileCartBar").hidden = initialCount === 0;
    document.getElementById("mobileCartBar").setAttribute("aria-label", `Ver carrito, ${initialCount} ${initialCount === 1 ? "producto" : "productos"}`);
  }
}

if (typeof document !== "undefined") {
  publicConfig()
    .then((cfg) => syncAccessibilityWidget(Boolean(cfg?.showAccessibility)))
    .catch(() => syncAccessibilityWidget(false));
}

if (configured && typeof document !== "undefined") {
  const positions = new Map(printedMenu.map((item, index) => [item.id, index]));
  try {
    // La carta impresa sigue accesible durante la instalación inicial de la migración.
    catalog = (await publicMenu()) ?? printedMenu;
    catalog.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
    byId = new Map(catalog.map((item) => [item.id, item]));
  } catch {
    catalog = printedMenu;
    catalog.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
    byId = new Map(catalog.map((item) => [item.id, item]));
    menuFallbackNotice = "Mostrando carta referencial local.";
  }
}

if (typeof document !== "undefined") {
  let cart = readCart();
  let activeCategory = "Hamburguesas";
  let search = "";
  const $ = (id) => document.getElementById(id);
  const grid = $("productGrid");
  const filters = $("categoryFilters");
  const cartItems = $("cartItems");
  const form = $("checkoutForm");

  const promoCategory = "Selección 2×1";
  const promoNames = new Set(["extra", "suprema", "hawaiana", "mixta", "salvaje", "G&M"]
    .map((name) => "Hamburguesa " + name));
  const features = {
    extra: { name: "Hamburguesa extra", title: "La Extra", copy: "Tocino, queso y huevo sobre la carne, con lechuga, tomate y tus papas fritas o al hilo." },
    clasica: { name: "Hamburguesa clásica", title: "La Clásica", copy: "Carne, lechuga y tomate en cada mordida. Elige tus papas fritas o al hilo." },
    gm: { name: "Hamburguesa G&M", title: "La G&M", copy: "Doble carne con queso, tocino y huevo. Plátano, chorizo y piña completan la hamburguesa de la casa." }
  };
  const drawer = $("carrito");
  let opener = null;
  let feedbackTimer;

  let deliveryPoint = null;
  let locationRequest = 0;
  let locating = false;

  function setDeliveryMode(useLocation, message = "") {
    $("manualMode").setAttribute("aria-pressed", String(!useLocation));
    $("locateMe").setAttribute("aria-pressed", String(useLocation));
    $("manualAddress").hidden = useLocation;
    $("deliveryAddress").disabled = useLocation;
    $("deliveryAddress").required = !useLocation;
    $("locationStatus").textContent = message;
    $("locationPreview").hidden = !deliveryPoint;
    if (deliveryPoint) $("locationPreview").href = mapLink(deliveryPoint);
    else $("locationPreview").removeAttribute("href");
  }

  function useManualAddress(message = "") {
    locationRequest++;
    locating = false;
    deliveryPoint = null;
    setDeliveryMode(false, message);
  }

  $("manualMode").addEventListener("click", () => {
    useManualAddress();
    $("deliveryAddress").focus();
  });
  $("locateMe").addEventListener("click", () => {
    if (locating) return;
    if (!window.isSecureContext || !navigator.geolocation) {
      useManualAddress("Este navegador no puede obtener tu ubicación. Escribe la dirección de entrega.");
      return;
    }
    locating = true;
    deliveryPoint = null;
    const request = ++locationRequest;
    setDeliveryMode(true, "Buscando tu ubicación. Acepta el permiso del navegador o elige escribir la dirección.");
    $("checkoutError").hidden = true;
    navigator.geolocation.getCurrentPosition((position) => {
      if (request !== locationRequest) return;
      locating = false;
      const { latitude, longitude } = position.coords;
      deliveryPoint = { latitude, longitude };
      if (!mapLink(deliveryPoint)) {
        useManualAddress("No se obtuvo un punto válido. Escribe tu dirección o vuelve a intentarlo.");
        return;
      }
      setDeliveryMode(true, "Ubicación lista. Se incluirá un enlace al punto en tu mensaje de WhatsApp.");
    }, (error) => {
      if (request !== locationRequest) return;
      useManualAddress(error.code === 1
        ? "Permiso de ubicación denegado. Puedes continuar escribiendo la dirección."
        : "No pudimos ubicarte. Escribe tu dirección o vuelve a intentarlo.");
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  });

  let orderMethod = null;
  const methodButtons = document.querySelectorAll("[data-method]");

  function chooseMethod(method) {
    orderMethod = method;
    if (method !== "delivery" && (locating || deliveryPoint)) useManualAddress();
    for (const button of methodButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.method === method));
    }
    $("pickupInfo").hidden = method !== "pickup";
    $("deliveryFields").hidden = method !== "delivery";
    $("deliveryFields").disabled = method !== "delivery";
    form.hidden = !method;
    $("checkoutError").hidden = true;
  }

  function showReview() {
    $("cartReview").hidden = false;
    $("orderOptions").hidden = true;
    $("clearCart").hidden = !cart.length;
    chooseMethod(null);
    drawer.scrollTop = 0;
  }

  $("confirmCart").addEventListener("click", () => {
    if (!cart.length) return;
    $("cartReview").hidden = true;
    $("clearCart").hidden = true;
    $("orderOptions").hidden = false;
    drawer.scrollTop = 0;
    $("orderOptionsTitle").focus();
  });
  $("backToCart").addEventListener("click", () => {
    showReview();
    $("confirmCart").focus();
  });
  for (const button of methodButtons) {
    button.addEventListener("click", () => chooseMethod(button.dataset.method));
  }

  function openCart(trigger) {
    if (drawer.open) return;
    clearTimeout(feedbackTimer);
    $("cartFeedback").textContent = "";
    opener = trigger;
    showReview();
    drawer.showModal();
    document.body.classList.add("cart-open");
    $("closeCart").focus();
  }

  document.querySelectorAll('a[href="#carrito"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openCart(link);
    });
  });
  $("closeCart").addEventListener("click", () => drawer.close());
  drawer.addEventListener("click", (event) => {
    if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) drawer.close();
  });
  drawer.addEventListener("close", () => {
    if (locating) useManualAddress();
    document.body.classList.remove("cart-open");
    (opener && !opener.hidden ? opener : document.querySelector(".header-cart")).focus({ preventScroll: true });
    if (location.hash === "#carrito") history.replaceState(null, "", location.pathname + location.search);
  });
  window.addEventListener("hashchange", () => {
    if (location.hash === "#carrito") openCart(null);
  });

  function selectFeature(selected) {
    if (!selected) return;
    const feature = features[selected.dataset.feature];
    const item = catalog.find((product) => product.name === feature.name);
    const photo = $("featureImage");
    const largeImage = "assets/images/web/hamburguesa-" + selected.dataset.feature + "-grande.webp";
    if (catalog !== printedMenu) { photo.removeAttribute("srcset"); photo.src=item.image; }
    else { photo.srcset=item.image+" 560w, "+largeImage+" 1152w"; photo.src=largeImage; }
    photo.alt = item.name + " con papas";
    $("hero-title").firstChild.textContent = feature.title;
    $("featureDescription").textContent = catalog !== printedMenu ? item.description : feature.copy;
    $("featureAdd").dataset.addId = item.id;
    $("featureAdd").textContent = "Agregar · " + soles(item.price);
    for (const button of selected.parentElement.children) {
      button.setAttribute("aria-pressed", String(button === selected));
    }
  }
  document.querySelector(".feature-picker").addEventListener("click",event=>selectFeature(event.target.closest("[data-feature]")));
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); }
    catch { /* El carrito funciona durante la visita aunque el navegador bloquee el almacenamiento. */ }
  }

  function createCategoryIcon(category) {
    const iconBox = document.createElement("span");
    iconBox.className = "cat-chip-icon";
    iconBox.setAttribute("aria-hidden", "true");
    const meta = getCategoryMeta(category);
    if (meta?.iconSvg && typeof DOMParser !== "undefined") {
      const parsed = new DOMParser().parseFromString(meta.iconSvg, "image/svg+xml");
      const svg = parsed.documentElement;
      if (svg && svg.nodeName.toLowerCase() === "svg") {
        iconBox.append(document.importNode(svg, true));
      }
    }
    return iconBox;
  }

  function renderFilters() {
    if (filters.childElementCount) {
      for (const button of filters.children) {
        button.setAttribute("aria-pressed", String(button.dataset.category === activeCategory));
      }
      return;
    }
    for (const category of [...categories, promoCategory]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "category-chip";
      const label = document.createElement("span");
      label.textContent = category;
      button.append(createCategoryIcon(category), label);
      button.dataset.category = category;
      button.setAttribute("aria-pressed", String(activeCategory === category));
      filters.append(button);
    }
  }

  function normalized(value) {
    return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function renderProducts() {
    const query = normalized(search);
    const visible = catalog.filter((item) => (activeCategory === "Todas" || item.category === activeCategory
      || (activeCategory === promoCategory && promoNames.has(item.name)))
      && normalized(`${item.name} ${item.category} ${item.description}`).includes(query));
    const cartQty = new Map(cart.map((entry) => [entry.id, entry.quantity]));
    grid.replaceChildren();
    for (const item of visible) {
      const qtyInCart = cartQty.get(item.id) || 0;
      const card = document.createElement("article");
      card.className = qtyInCart > 0 ? "product-card in-cart" : "product-card";
      if (item.image) {
        const media = document.createElement("div");
        media.className = "product-media";
        const photo = document.createElement("img");
        photo.src = item.image;
        photo.alt = "";
        photo.loading = "lazy";
        photo.decoding = "async";
        photo.width = 560;
        photo.height = 560;
        photo.addEventListener("error", () => media.remove(), { once: true });
        media.append(photo);
        card.append(media);
      }
      const copy = document.createElement("div");
      copy.className = "product-copy";
      const title = document.createElement("h3");
      title.textContent = item.name;
      const description = document.createElement("p");
      description.textContent = item.description || "Confirma disponibilidad con el local.";
      copy.append(title, description);
      const actions = document.createElement("div");
      actions.className = "product-actions";
      const price = document.createElement("span");
      price.className = "product-price";
      price.textContent = soles(item.price);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "add-button";
      button.textContent = qtyInCart > 0 ? `Agregar · ${qtyInCart}` : "Agregar";
      button.dataset.addId = item.id;
      button.setAttribute("aria-label", `Agregar ${item.name} al carrito`);
      actions.append(price, button);
      card.append(copy, actions);
      grid.append(card);
    }
    const countText = `${visible.length} ${visible.length === 1 ? "producto" : "productos"}`;
    $("resultCount").hidden = false;
    $("resultCount").textContent = menuFallbackNotice ? `${countText} · ${menuFallbackNotice}` : countText;
    $("emptyResults").hidden = visible.length !== 0;
  }

  function renderCart() {
    cart = sanitizeCart(cart);
    const count = cart.reduce((total, entry) => total + entry.quantity, 0);
    $("cartCount").textContent = count;
    $("headerCartCount").textContent = count;
    $("mobileCartCount").textContent = count;
    $("cartSubtotal").textContent = cartTotalLabel(cart);
    $("mobileCartTotal").textContent = cartTotalLabel(cart);
    $("mobileCartBar").hidden = count === 0;
    $("mobileCartBar").setAttribute("aria-label", `Ver carrito, ${count} ${count === 1 ? "producto" : "productos"}`);
    $("cartEmpty").hidden = count > 0;
    if (!count) showReview();
    document.querySelector(".cart-summary").hidden = count === 0;
    $("clearCart").hidden = count === 0;
    $("checkoutButton").disabled = count === 0;
    cartItems.replaceChildren();
    for (const { id, quantity } of cart) {
      const item = byId.get(id);
      const row = document.createElement("div");
      row.className = "cart-item";
      const name = document.createElement("strong");
      name.textContent = item.name;
      const price = document.createElement("span");
      price.textContent = item.price === null ? "Por confirmar" : soles(item.price * quantity);
      const controls = document.createElement("div");
      controls.className = "qty-controls";
      const less = document.createElement("button");
      less.type = "button";
      less.textContent = "−";
      less.dataset.changeId = id;
      less.dataset.delta = "-1";
      less.setAttribute("aria-label", `Quitar una unidad de ${item.name}`);
      const qty = document.createElement("span");
      qty.textContent = quantity;
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = "+";
      more.dataset.changeId = id;
      more.dataset.delta = "1";
      more.setAttribute("aria-label", `Agregar una unidad de ${item.name}`);
      controls.append(less, qty, more);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-item";
      remove.textContent = "Eliminar";
      remove.dataset.removeId = id;
      remove.setAttribute("aria-label", `Eliminar ${item.name} del carrito`);
      const nodes = [name, price, controls, remove];
      if (item.image) {
        const photo = document.createElement("img");
        photo.className = "cart-photo";
        photo.src = item.image;
        photo.alt = "";
        photo.width = 88;
        photo.height = 88;
        photo.addEventListener("error", () => photo.remove(), { once: true });
        nodes.unshift(photo);
      }
      row.append(...nodes);
      cartItems.append(row);
    }
    persist();
    syncProductCardBadges();
  }

  function syncProductCardBadges() {
    if (!grid) return;
    const cartQty = new Map(cart.map((entry) => [entry.id, entry.quantity]));
    for (const button of grid.querySelectorAll("button[data-add-id]")) {
      const qty = cartQty.get(button.dataset.addId) || 0;
      button.textContent = qty > 0 ? `Agregar · ${qty}` : "Agregar";
      button.closest(".product-card")?.classList.toggle("in-cart", qty > 0);
    }
  }

  function selectCategory(category) {
    activeCategory = category;
    search = "";
    $("menuSearch").value = "";
    renderFilters();
    renderProducts();
  }
  filters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (button) selectCategory(button.dataset.category);
  });
  $("seePromo").addEventListener("click", () => {
    selectCategory(promoCategory);
    filters.scrollLeft = filters.scrollWidth;
  });
  $("resetSearch").addEventListener("click", () => {
    selectCategory("Todas");
    filters.scrollLeft = 0;
    $("menuSearch").focus();
  });
  $("menuSearch").addEventListener("input", (event) => {
    search = event.target.value.trim();
    activeCategory = "Todas";
    renderFilters();
    filters.scrollLeft = 0;
    renderProducts();
  });

  function addProduct(id) {
    const product = byId.get(id);
    const entry = cart.find((line) => line.id === id);
    if (entry) entry.quantity = Math.min(99, entry.quantity + 1);
    else cart.push({ id, quantity: 1 });
    renderCart();
    const quantity = entry ? entry.quantity : 1;
    $("cartFeedback").textContent = product.name + " · " + quantity + " en tu pedido";
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { $("cartFeedback").textContent = ""; }, 2000);
  }
  $("featureAdd").addEventListener("click", (event) => addProduct(event.currentTarget.dataset.addId));
  grid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-add-id]");
    if (button) addProduct(button.dataset.addId);
  });
  cartItems.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.removeId) cart = cart.filter((entry) => entry.id !== button.dataset.removeId);
    if (button.dataset.changeId) {
      const item = cart.find((entry) => entry.id === button.dataset.changeId);
      if (item) item.quantity += Number(button.dataset.delta);
      cart = cart.filter((entry) => entry.quantity > 0);
    }
    renderCart();
    const nextControl = [...cartItems.querySelectorAll("button")].find((control) =>
      control.dataset.changeId === button.dataset.changeId && control.dataset.delta === button.dataset.delta
      && control.dataset.removeId === button.dataset.removeId);
    (nextControl || cartItems.querySelector("button") || $("closeCart")).focus({ preventScroll: true });
  });
  $("clearCart").addEventListener("click", () => { cart = []; renderCart(); $("closeCart").focus(); });
  $("customerName").addEventListener("input", () => $("customerName").setCustomValidity(""));
  $("customerPhone").addEventListener("input", () => $("customerPhone").setCustomValidity(""));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = $("checkoutError");
    error.hidden = true;
    if (!cart.length) { error.textContent = "Agrega al menos un producto."; error.hidden = false; return; }
    if (!orderMethod || $("orderOptions").hidden) return;
    if (locating) {
      $("locationStatus").textContent = "Aún estamos buscando tu ubicación. Espera un momento o elige escribir la dirección.";
      $("locateMe").focus();
      return;
    }
    const nameInput = $("customerName");
    if (cleanLine(nameInput.value) && !isValidCustomerName(nameInput.value)) {
      nameInput.setCustomValidity("Ingresa un nombre válido (solo letras y espacios).");
    } else {
      nameInput.setCustomValidity("");
    }
    const phoneInput = $("customerPhone");
    if (!/^9\d{8}$/.test(cleanLine(phoneInput.value))) {
      phoneInput.setCustomValidity("Ingresa un celular de 9 dígitos que empiece con 9.");
    } else {
      phoneInput.setCustomValidity("");
    }
    if (!form.reportValidity()) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      error.textContent = "Sin conexión a internet. Tu pedido sigue guardado en el carrito para enviarlo apenas tengas Wi-Fi.";
      error.hidden = false;
      return;
    }
    try {
      const message = formatOrderMessage(cart, {
        name: $("customerName").value,
        phone: $("customerPhone").value,
        method: orderMethod,
        address: deliveryPoint ? "" : $("deliveryAddress").value,
        location: deliveryPoint,
        reference: $("addressReference").value,
        payment: form.elements.payment.value,
        notes: $("orderNotes").value,
        askPromo: $("askPromo").checked
      });
      const url = `https://wa.me/${ORDER_PHONE}?text=${encodeURIComponent(message)}`;
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    }
  });

  renderFilters();
  renderProducts();
  renderCart();
  const choices = [...document.querySelectorAll("[data-feature]")];
  for (const button of choices) button.hidden = !catalog.some(p=>p.name===features[button.dataset.feature].name);
  const first = choices.find(b=>!b.hidden);
  if (first) selectFeature(first);
  else {
    $("featureAdd").hidden=true;
    $("hero-title").textContent="Burger’s G&M";
    $("featureDescription").textContent="Consulta la carta disponible del local.";
  }
  if (location.hash === "#carrito") openCart(null);
}

if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    if (document.querySelector("#carrito[open]")) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
    .then((reg) => {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}
