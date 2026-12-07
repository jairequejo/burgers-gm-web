import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { catalog, ORDER_PHONE } from "../assets/js/catalog.js";
import { sanitizeCart, cartSubtotal, formatOrderMessage } from "../assets/js/menu.js";
import { syncAccessibilityWidget } from "../assets/js/accessibility.js";

test("la carta tiene productos y un teléfono peruano para pedidos", () => {
  assert.equal(catalog.length, 90);
  assert.match(ORDER_PHONE, /^519\d{8}$/);
  assert.equal(new Set(catalog.map((item) => item.id)).size, catalog.length);
  assert.ok(catalog.every((item) => (item.price === null || item.price > 0) && item.name && item.category));
  assert.equal(catalog.find((item) => item.name === "Hamburguesa clásica").price, 7.90);
  assert.equal(catalog.find((item) => item.name === "Hamburguesa G&M").price, 29.90);
  assert.equal(catalog.find((item) => item.name === "Ensalada de frutas especial").price, null);
});

test("el carrito descarta datos ajenos al catálogo y limita cantidades", () => {
  const id = catalog[0].id;
  assert.deepEqual(sanitizeCart([{ id, quantity: 2 }, { id, quantity: 120 }, { id: "missing", quantity: 1 }, { id, quantity: -4 }]), [{ id, quantity: 99 }]);
  assert.equal(cartSubtotal([{ id, quantity: 2 }]), catalog[0].price * 2);
  assert.deepEqual(sanitizeCart([{ id: "item-1", quantity: 1 }]), []);
});

test("el mensaje de WhatsApp muestra el pedido sin emojis y con precio referencial", () => {
  const message = formatOrderMessage([{ id: catalog[0].id, quantity: 2 }], {
    name: "Ana Pérez", phone: "987654321", address: "Jr. Ejemplo 123",
    reference: "Frente al parque", payment: "Efectivo", notes: "Sin cebolla", askPromo: true
  });
  assert.match(message, /2 x Hamburguesa clásica - S\/ 15\.80/);
  assert.match(message, /Subtotal referencial: S\/ 15\.80/);
  assert.match(message, /Costo de delivery: por confirmar/);
  assert.match(message, /Dirección: Jr\. Ejemplo 123/);
  assert.match(message, /promoción 2x1/);
  assert.doesNotMatch(message, /\p{Extended_Pictographic}/u);
  assert.equal(decodeURIComponent(encodeURIComponent(message)), message);
});

test("un producto sin precio se puede consultar sin inventar un importe", () => {
  const known = catalog.find((item) => item.name === "Hamburguesa clásica");
  const unknown = catalog.find((item) => item.name === "Gaseosas");
  const cart = [{ id: known.id, quantity: 1 }, { id: unknown.id, quantity: 2 }];
  assert.equal(cartSubtotal(cart), 7.90);
  const message = formatOrderMessage(cart, {
    name: "Ana", phone: "987654321", address: "Jr. Ejemplo 123"
  });
  assert.match(message, /2 x Gaseosas - precio por confirmar/);
  assert.match(message, /Subtotal de productos con precio publicado: S\/ 7\.90/);
  assert.doesNotMatch(message, /NaN|S\/ 0\.00/);
});

test("no permite crear un mensaje sin dirección o celular válido", () => {
  const cart = [{ id: catalog[0].id, quantity: 1 }];
  assert.throws(() => formatOrderMessage(cart, { name: "Ana", phone: "123", address: "Cajamarca" }));
  assert.throws(() => formatOrderMessage(cart, { name: "Ana", phone: "987654321", address: "" }));
});

test("cada receta y presentación tiene su imagen disponible", () => {
  const recipesByImage = new Map();
  for (const item of catalog) {
    assert.ok(item.image && existsSync(new URL("../" + item.image, import.meta.url)), item.name);
    // La carta ofrece dos precios para estos extras sin especificar otra presentación.
    const recipe = item.category === "Extras" ? item.name.replace(/ \(opción de S\/ [\d.]+\)$/, "") : item.name;
    const key = item.category + "/" + recipe;
    if (recipesByImage.has(item.image)) assert.equal(recipesByImage.get(item.image), key);
    recipesByImage.set(item.image, key);
  }
});

test("el cliente puede enviar solo su punto GPS o solo su dirección", () => {
  const cart = [{ id: catalog[0].id, quantity: 1 }];
  const contact = { name: "Ana", phone: "987654321" };
  const location = { latitude: -7.16, longitude: -78.5 };
  const message = formatOrderMessage(cart, { ...contact, location, address: "Dirección anterior" });
  assert.match(message, /maps\/search\/\?api=1&query=-7\.160000,-78\.500000/);
  assert.doesNotMatch(message, /Dirección anterior/);
  assert.doesNotMatch(formatOrderMessage(cart, { ...contact, address: "Calle 123" }), /maps\/search/);
  assert.throws(() => formatOrderMessage(cart, { ...contact, location: { latitude: 91, longitude: 0 } }));
});

test("el recojo pide hora en el local y omite los datos del reparto", () => {
  const cart = [{ id: catalog[0].id, quantity: 2 }];
  const customer = { method: "pickup", name: "Ana", phone: "987654321" };
  assert.match(formatOrderMessage(cart, customer), /hora de recojo/);
  const message = formatOrderMessage(cart, { ...customer, address: "Dirección anterior",
    reference: "Referencia anterior", location: { latitude: -7, longitude: -78 } });
  assert.match(message, /2 x Hamburguesa clásica/);
  assert.doesNotMatch(message, /delivery|Dirección anterior|Referencia anterior|google.com/i);
  assert.throws(() => formatOrderMessage(cart, { ...customer, phone: "" }));
});

test("RF-06 y RF-04: valida nombre de cliente con letras y soporta todos los medios de pago", () => {
  const cart = [{ id: catalog[0].id, quantity: 1 }];
  assert.throws(() => formatOrderMessage(cart, { name: "12345", phone: "987654321", address: "Cajamarca" }));
  assert.throws(() => formatOrderMessage(cart, { name: "A", phone: "987654321", address: "Cajamarca" }));
  for (const payment of ["Efectivo", "Yape", "Plin", "Tarjeta", "Transferencia"]) {
    const msg = formatOrderMessage(cart, { name: "María O'Connor", phone: "987654321", address: "Jr. Lima 100", payment });
    assert.match(msg, new RegExp(`Forma de pago: ${payment}`));
  }
});

test("syncAccessibilityWidget(false) no lanza error sin DOM y limpia si existe", () => {
  assert.doesNotThrow(() => syncAccessibilityWidget(false));
  assert.doesNotThrow(() => syncAccessibilityWidget(true));
});

test("accessibility.js cumple estructura limpia, sin IDs duplicados ni setInterval", () => {
  const source = readFileSync(new URL("../assets/js/accessibility.js", import.meta.url), "utf8");
  assert.match(source, /export\s+function\s+syncAccessibilityWidget\b/);
  assert.match(source, /#bgm-a11y-reset/);
  assert.equal((source.match(/id="bgm-a11y-close"/g) || []).length, 1);
  assert.doesNotMatch(source, /\bsetInterval\b/);
  assert.doesNotMatch(source, /Comic Sans MS/i);
  assert.match(source, /html\.bgm-a11y-contrast-dark/);
  assert.match(source, /html\.bgm-a11y-contrast-light/);
});
