import { catalog, categories, ORDER_PHONE } from "./catalog.js";

const byId = new Map(catalog.map((item) => [item.id, item]));
const STORAGE_KEY = "burgers-gm-cart-v1";
const soles = (amount) => `S/ ${amount.toFixed(2)}`;
const cleanLine = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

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
  return sanitizeCart(cart).reduce((total, entry) => total + byId.get(entry.id).price * entry.quantity, 0);
}

export function formatOrderMessage(cart, details) {
  const items = sanitizeCart(cart);
  if (!items.length) throw new Error("El carrito está vacío.");
  const name = cleanLine(details.name);
  const phone = cleanLine(details.phone);
  const address = cleanLine(details.address);
  if (!name || !/^9\d{8}$/.test(phone) || !address) throw new Error("Completa tus datos de entrega.");
  const lines = [
    "Solicitud de pedido delivery - Burger's G&M",
    "Cliente: " + name,
    "Celular: " + phone,
    "Dirección: " + address
  ];
  const reference = cleanLine(details.reference);
  if (reference) lines.push("Referencia: " + reference);
  lines.push("", "Productos:");
  for (const { id, quantity } of items) {
    const item = byId.get(id);
    lines.push(`${quantity} x ${item.name} - ${soles(item.price * quantity)}`);
  }
  lines.push("", `Subtotal referencial: ${soles(cartSubtotal(items))}`);
  lines.push("Costo de delivery: por confirmar");
  lines.push("Forma de pago: " + cleanLine(details.payment || "Por coordinar"));
  const notes = cleanLine(details.notes);
  if (notes) lines.push("Indicaciones: " + notes);
  if (details.askPromo) lines.push("Consulta: confirmar si aplica la promoción 2x1 de martes y jueves.");
  lines.push("Por favor, confirmen disponibilidad, precio final y tiempo de entrega.");
  return lines.join("\n");
}

function readCart() {
  try { return sanitizeCart(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")); }
  catch { return []; }
}

if (typeof document !== "undefined") {
  let cart = readCart();
  let activeCategory = "Todas";
  let search = "";
  const $ = (id) => document.getElementById(id);
  const grid = $("productGrid");
  const filters = $("categoryFilters");
  const cartItems = $("cartItems");
  const form = $("checkoutForm");

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); }
    catch { /* El carrito funciona durante la visita aunque el navegador bloquee el almacenamiento. */ }
  }

  function renderFilters() {
    filters.replaceChildren();
    for (const category of categories) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = category;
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
    const visible = catalog.filter((item) => (activeCategory === "Todas" || item.category === activeCategory)
      && normalized(`${item.name} ${item.category} ${item.description}`).includes(query));
    grid.replaceChildren();
    for (const item of visible) {
      const card = document.createElement("article");
      card.className = "product-card";
      const top = document.createElement("div");
      top.className = "product-card-top";
      const category = document.createElement("span");
      category.className = "product-category";
      category.textContent = item.category;
      const price = document.createElement("span");
      price.className = "product-price";
      price.textContent = soles(item.price);
      top.append(category, price);
      const title = document.createElement("h3");
      title.textContent = item.name;
      const description = document.createElement("p");
      description.textContent = item.description || "Confirma disponibilidad con el local.";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "add-button";
      button.textContent = "Agregar al carrito";
      button.dataset.addId = item.id;
      button.setAttribute("aria-label", `Agregar ${item.name} al carrito`);
      card.append(top, title, description, button);
      grid.append(card);
    }
    $("resultCount").textContent = `${visible.length} ${visible.length === 1 ? "producto" : "productos"}`;
    $("emptyResults").hidden = visible.length !== 0;
  }

  function renderCart() {
    cart = sanitizeCart(cart);
    const count = cart.reduce((total, entry) => total + entry.quantity, 0);
    const total = cartSubtotal(cart);
    $("cartCount").textContent = count;
    $("headerCartCount").textContent = count;
    $("mobileCartCount").textContent = count;
    $("cartSubtotal").textContent = soles(total);
    $("mobileCartTotal").textContent = soles(total);
    $("mobileCartBar").hidden = count === 0;
    $("mobileCartBar").setAttribute("aria-label", `Ver carrito, ${count} ${count === 1 ? "producto" : "productos"}`);
    $("cartEmpty").hidden = count > 0;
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
      price.textContent = soles(item.price * quantity);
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
      row.append(name, price, controls, remove);
      cartItems.append(row);
    }
    persist();
  }

  filters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    activeCategory = button.dataset.category;
    renderFilters();
    renderProducts();
  });
  $("menuSearch").addEventListener("input", (event) => {
    search = event.target.value.trim();
    renderProducts();
  });
  grid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-add-id]");
    if (!button) return;
    const item = cart.find((entry) => entry.id === button.dataset.addId);
    if (item) item.quantity = Math.min(99, item.quantity + 1);
    else cart.push({ id: button.dataset.addId, quantity: 1 });
    renderCart();
    button.textContent = "Agregado";
    window.setTimeout(() => { if (button.isConnected) button.textContent = "Agregar al carrito"; }, 900);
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
  });
  $("clearCart").addEventListener("click", () => { cart = []; renderCart(); });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = $("checkoutError");
    error.hidden = true;
    if (!cart.length) { error.textContent = "Agrega al menos un producto."; error.hidden = false; return; }
    if (!form.reportValidity()) return;
    try {
      const message = formatOrderMessage(cart, {
        name: $("customerName").value,
        phone: $("customerPhone").value,
        address: $("deliveryAddress").value,
        reference: $("addressReference").value,
        payment: $("paymentMethod").value,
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
}
