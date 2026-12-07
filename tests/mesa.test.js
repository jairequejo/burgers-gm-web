import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { catalog, categories } from "../assets/js/catalog.js";
import {
  QUICK_ITEM_NOTES,
  WAITER_REASONS,
  parseTableNumberParam,
  validateTableNumber,
  formatTableLabel,
  resolveMesaImageUrl,
  sanitizeMesaCart,
  mesaCartTotals,
  buildTableOrderPayload,
  mapOrderStatusStep,
  getCategorySummary,
  toggleQuickNoteText
} from "../assets/js/mesa.js";

const catalogMap = new Map(catalog.map((item) => [item.id, { ...item, available: true }]));

test("parseTableNumberParam extrae ?m= y ?mesa= válidos y descarta inválidos", () => {
  assert.equal(parseTableNumberParam("?m=4"), 4);
  assert.equal(parseTableNumberParam("?mesa=09"), 9);
  assert.equal(parseTableNumberParam("https://jairequejo.github.io/burgers-gm-web/mesa/?m=12#cat-hamburguesas"), 12);
  assert.equal(parseTableNumberParam(new URLSearchParams("m=7")), 7);
  assert.equal(parseTableNumberParam("?m=0"), null);
  assert.equal(parseTableNumberParam("?m=-3"), null);
  assert.equal(parseTableNumberParam("?m=abc"), null);
  assert.equal(parseTableNumberParam("?m=4.5"), null);
  assert.equal(parseTableNumberParam(""), null);
  assert.equal(parseTableNumberParam(null), null);
});

test("validateTableNumber valida contra tableCount dinámico y formatea etiqueta", () => {
  assert.equal(validateTableNumber(1, 10), 1);
  assert.equal(validateTableNumber("10", 10), 10);
  assert.equal(validateTableNumber(11, 10), null);
  assert.equal(validateTableNumber(15, 18), 15);
  assert.equal(validateTableNumber(0, 18), null);
  assert.equal(validateTableNumber(51, 80), null);
  assert.equal(validateTableNumber(50, 80), 50);
  assert.equal(formatTableLabel(4), "Mesa 04");
  assert.equal(formatTableLabel(14), "Mesa 14");
  assert.equal(formatTableLabel(null), "Mesa");
});

test("resolveMesaImageUrl resuelve rutas locales de catalog.js y preserva URLs absolutas", () => {
  const localUrl = resolveMesaImageUrl("assets/images/web/hamburguesa-clasica.webp");
  assert.ok(localUrl.startsWith("file://"));
  assert.ok(existsSync(new URL(localUrl)));

  const dotDotUrl = resolveMesaImageUrl("../assets/images/web/logo.webp");
  assert.ok(existsSync(new URL(dotDotUrl)));

  const supabaseUrl = "https://iydkuuvnvazxuvfrgjvx.supabase.co/storage/v1/object/public/carta/productos/1/foto.webp";
  assert.equal(resolveMesaImageUrl(supabaseUrl), supabaseUrl);
  assert.equal(resolveMesaImageUrl("/assets/images/web/logo.webp"), "/assets/images/web/logo.webp");
  assert.equal(resolveMesaImageUrl("data:image/png;base64,AAA"), "data:image/png;base64,AAA");
  assert.ok(existsSync(new URL(resolveMesaImageUrl(""))));

  for (const item of catalog) {
    const resolved = resolveMesaImageUrl(item.image);
    assert.ok(existsSync(new URL(resolved)), `Imagen inexistente para ${item.name}: ${resolved}`);
  }
});

test("sanitizeMesaCart y buildTableOrderPayload filtran no disponibles/sin precio y arman payload", () => {
  const classic = catalog.find((item) => item.name === "Hamburguesa clásica");
  const unpriced = catalog.find((item) => item.price === null);
  const customMap = new Map(catalogMap);
  const unavailable = catalog.find((item) => item.name === "Chaufa de pollo");
  customMap.set(unavailable.id, { ...unavailable, available: false });

  const sanitized = sanitizeMesaCart([
    { id: classic.id, quantity: 2, note: "  Sin   cremas " },
    { id: classic.id, quantity: 30, note: "ignorar" },
    { id: unpriced.id, quantity: 1, note: "" },
    { id: unavailable.id, quantity: 1, note: "" },
    { id: "no-existe", quantity: 2, note: "" }
  ], customMap);

  assert.deepEqual(sanitized, [{ id: classic.id, quantity: 20, note: "Sin cremas" }]);

  const totals = mesaCartTotals([{ id: classic.id, quantity: 3, note: "" }], customMap);
  assert.deepEqual(totals, { itemCount: 3, subtotal: 23.7 });

  const payload = buildTableOrderPayload({
    tableNumber: 5,
    tableCount: 12,
    items: [{ id: classic.id, quantity: 2, note: "Ají aparte" }],
    customer: "  Camila Ríos ",
    note: " Traer servilletas ",
    catalogMap: customMap
  });
  assert.deepEqual(payload, {
    tableNumber: 5,
    items: [{ id: classic.id, quantity: 2, note: "Ají aparte" }],
    customer: "Camila Ríos",
    note: "Traer servilletas"
  });

  const anonPayload = buildTableOrderPayload({
    tableNumber: 2,
    tableCount: 10,
    items: [{ id: classic.id, quantity: 1 }],
    customer: "",
    note: "",
    catalogMap: customMap
  });
  assert.equal(anonPayload.customer, null);
  assert.equal(anonPayload.note, null);

  assert.throws(() => buildTableOrderPayload({
    tableNumber: 15, tableCount: 10, items: [{ id: classic.id, quantity: 1 }], catalogMap: customMap
  }), /mesa válido/);
  assert.throws(() => buildTableOrderPayload({
    tableNumber: 1, tableCount: 10, items: [{ id: unpriced.id, quantity: 1 }], catalogMap: customMap
  }), /al menos un producto/);
  assert.throws(() => buildTableOrderPayload({
    tableNumber: 1, tableCount: 10, items: [{ id: classic.id, quantity: 1 }], customer: "12345", catalogMap: customMap
  }), /nombre válido/);
});

test("mapOrderStatusStep, toggleQuickNoteText y getCategorySummary cubren estados y categorías", () => {
  assert.equal(mapOrderStatusStep({ estado: "esperando_mesero" }).step, 1);
  assert.equal(mapOrderStatusStep({ estado: "confirmado", pedido_estado: "pendiente" }).step, 2);
  assert.equal(mapOrderStatusStep({ estado: "confirmado", pedido_estado: "preparando" }).step, 3);
  assert.equal(mapOrderStatusStep({ estado: "confirmado", pedido_estado: "listo" }).key, "ready");
  assert.equal(mapOrderStatusStep({ estado: "rechazado" }).key, "rejected");

  let note = toggleQuickNoteText("", "Sin cremas");
  assert.equal(note, "Sin cremas");
  note = toggleQuickNoteText(note, "Ají aparte");
  assert.equal(note, "Sin cremas, Ají aparte");
  note = toggleQuickNoteText(note, "Sin cremas");
  assert.equal(note, "Ají aparte");

  const summary = getCategorySummary(catalog.map((i) => ({ ...i, available: true })), categories);
  assert.equal(summary.length, 12);
  const burgers = summary.find((c) => c.category === "Hamburguesas");
  assert.equal(burgers.availableCount, 14);
  assert.equal(burgers.minPrice, 7.90);

  assert.ok(QUICK_ITEM_NOTES.includes("Sin cremas"));
  assert.ok(WAITER_REASONS.includes("Pedir la cuenta"));
});

test("mesa/index.html cumple CSP, noindex y carga modular sin scripts inline", () => {
  const html = readFileSync(new URL("../mesa/index.html", import.meta.url), "utf8");
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  assert.match(html, /name="robots"\s+content="noindex,\s*nofollow"/);
  assert.match(html, /src="\.\.\/assets\/js\/mesa\.js"/);
  assert.match(html, /href="\.\.\/assets\/css\/mesa\.css"/);
  const scriptTags = html.match(/<script\b[^>]*>/gi) || [];
  assert.equal(scriptTags.length, 1);
  assert.match(scriptTags[0], /type="module"/);
});
