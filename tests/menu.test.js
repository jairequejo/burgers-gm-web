import test from "node:test";
import assert from "node:assert/strict";
import { catalog, ORDER_PHONE } from "../assets/js/catalog.js";
import { sanitizeCart, cartSubtotal, formatOrderMessage } from "../assets/js/menu.js";

test("la carta tiene productos y un teléfono peruano para pedidos", () => {
  assert.ok(catalog.length >= 60);
  assert.match(ORDER_PHONE, /^519\d{8}$/);
  assert.ok(catalog.every((item) => item.price > 0 && item.name && item.category));
});

test("el carrito descarta datos ajenos al catálogo y limita cantidades", () => {
  const id = catalog[0].id;
  assert.deepEqual(sanitizeCart([{ id, quantity: 2 }, { id, quantity: 120 }, { id: "missing", quantity: 1 }, { id, quantity: -4 }]), [{ id, quantity: 99 }]);
  assert.equal(cartSubtotal([{ id, quantity: 2 }]), catalog[0].price * 2);
});

test("el mensaje de WhatsApp muestra el pedido sin emojis y con precio referencial", () => {
  const message = formatOrderMessage([{ id: catalog[0].id, quantity: 2 }], {
    name: "Ana Pérez", phone: "987654321", address: "Jr. Ejemplo 123",
    reference: "Frente al parque", payment: "Efectivo", notes: "Sin cebolla", askPromo: true
  });
  assert.match(message, /2 x Hamburguesa clásica - S\/ 20\.00/);
  assert.match(message, /Subtotal referencial: S\/ 20\.00/);
  assert.match(message, /Costo de delivery: por confirmar/);
  assert.match(message, /Dirección: Jr\. Ejemplo 123/);
  assert.match(message, /promoción 2x1/);
  assert.doesNotMatch(message, /\p{Extended_Pictographic}/u);
  assert.equal(decodeURIComponent(encodeURIComponent(message)), message);
});

test("no permite crear un mensaje sin dirección o celular válido", () => {
  const cart = [{ id: catalog[0].id, quantity: 1 }];
  assert.throws(() => formatOrderMessage(cart, { name: "Ana", phone: "123", address: "Cajamarca" }));
  assert.throws(() => formatOrderMessage(cart, { name: "Ana", phone: "987654321", address: "" }));
});
