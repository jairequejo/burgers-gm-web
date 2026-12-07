import test from "node:test";
import assert from "node:assert/strict";
import {
  SOUND_STORAGE_KEY,
  createNotificationManager,
  detectShiftEvents
} from "../assets/js/notifications.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); }
  };
}

test("detectShiftEvents retorna [] cuando no hay snapshot previo", () => {
  const current = {
    orders: [{ id: "ord-00001", channel: "Salón - Mesa 01", status: "Pendiente", product: "1× Clásica", createdAt: 1000 }],
    stockIncidents: [],
    deliveryIncidents: [],
    inventory: []
  };
  assert.deepEqual(detectShiftEvents(null, current, "cook", 2000), []);
  assert.deepEqual(detectShiftEvents(undefined, current, "admin", 2000), []);
});

test("cook detecta nuevos pedidos en Pendiente y pedidos que cruzan waitLimitMinutes", () => {
  const now = 1_700_000_000_000;
  const previous = {
    checkedAt: now - 30_000,
    orders: [
      { id: "uuid-ord-11111", channel: "Salón - Mesa 01", status: "Pendiente", product: "1× Clásica", createdAt: now - 15 * 60_000 },
      { id: "uuid-ord-22222", channel: "Para llevar", status: "En preparación", product: "2× Extra", createdAt: now - 20 * 60_000 },
      { id: "uuid-ord-33333", channel: "Delivery", status: "Listo", product: "1× Royal", createdAt: now - 15 * 60_000 }
    ]
  };
  const current = {
    orders: [
      ...previous.orders,
      { id: "uuid-ord-44444", channel: "Salón - Mesa 02", status: "Pendiente", product: "1× Pollo", createdAt: now - 5_000 }
    ]
  };

  const events = detectShiftEvents(previous, current, "cook", now, 15);
  assert.equal(events.length, 2);

  const newOrder = events.find((e) => e.orderId === "uuid-ord-44444");
  assert.equal(newOrder.kind, "urgent_kitchen_order");
  assert.match(newOrder.title, /PED-44444/);
  assert.equal(newOrder.createdAt, now);

  const delayedOrder = events.find((e) => e.orderId === "uuid-ord-11111");
  assert.equal(delayedOrder.kind, "warning");
  assert.match(delayedOrder.title, /PED-11111/);

  // No re-dispara para uuid-ord-22222 (ya superaba los 15 min antes) ni uuid-ord-33333 (ya está Listo)
  assert.equal(events.some((e) => e.orderId === "uuid-ord-22222"), false);
  assert.equal(events.some((e) => e.orderId === "uuid-ord-33333"), false);
});

test("waiter detecta pedidos que pasan a Listo y nuevas incidencias de cocina", () => {
  const now = 1_700_000_000_000;
  const previous = {
    orders: [
      { id: "ord-aaa11", channel: "Salón - Mesa 03", customer: "Ana", status: "En preparación" },
      { id: "ord-bbb22", channel: "Salón - Mesa 04", customer: "Luis", status: "Listo" }
    ],
    stockIncidents: [
      { orderId: "ord-bbb22", detail: "Papas · Stock bajo · Quedan 2 porciones", createdAt: now - 60_000 }
    ]
  };
  const current = {
    orders: [
      { id: "ord-aaa11", channel: "Salón - Mesa 03", customer: "Ana", status: "Listo" },
      { id: "ord-bbb22", channel: "Salón - Mesa 04", customer: "Luis", status: "Listo" }
    ],
    stockIncidents: [
      ...previous.stockIncidents,
      { orderId: "ord-aaa11", detail: "Aceite · Stock bajo · Cambio requerido", createdAt: now }
    ]
  };

  const events = detectShiftEvents(previous, current, "waiter", now);
  assert.equal(events.length, 2);

  const readyEv = events.find((e) => e.kind === "ready");
  assert.equal(readyEv.orderId, "ord-aaa11");
  assert.match(readyEv.title, /PED-AAA11/);

  const incidentEv = events.find((e) => e.kind === "warning");
  assert.equal(incidentEv.orderId, "ord-aaa11");
  assert.match(incidentEv.message, /Aceite/);
});

test("delivery detecta pedidos Delivery asignados nuevos o que pasan a Listo", () => {
  const now = 1_700_000_000_000;
  const previous = {
    orders: [
      { id: "del-10001", channel: "Delivery", status: "En preparación", assignedId: null, address: "Jr. Lima 10" },
      { id: "del-20002", channel: "Delivery", status: "En preparación", assignedId: "rep-1", address: "Av. Perú 20" },
      { id: "sal-30003", channel: "Salón - Mesa 01", status: "Pendiente", assignedId: null }
    ]
  };
  const current = {
    orders: [
      { id: "del-10001", channel: "Delivery", status: "En preparación", assignedId: "rep-1", address: "Jr. Lima 10" },
      { id: "del-20002", channel: "Delivery", status: "Listo", assignedId: "rep-1", address: "Av. Perú 20" },
      { id: "del-40004", channel: "Delivery", status: "En camino", assignedId: "rep-1", address: "Jr. Cajamarca 40" },
      { id: "sal-30003", channel: "Salón - Mesa 01", status: "Listo", assignedId: null }
    ]
  };

  const events = detectShiftEvents(previous, current, "delivery", now);
  assert.equal(events.length, 3);
  assert.equal(events.find((e) => e.orderId === "del-10001").kind, "order");
  assert.equal(events.find((e) => e.orderId === "del-20002").kind, "ready");
  assert.equal(events.find((e) => e.orderId === "del-40004").kind, "order");
  assert.equal(events.some((e) => e.orderId === "sal-30003"), false);
});

test("admin detecta pedidos nuevos, demoras >=15m, incidencias de cocina/delivery y caída de stock", () => {
  const now = 1_700_000_000_000;
  const previous = {
    checkedAt: now - 10_000,
    orders: [
      { id: "adm-11111", channel: "Salón - Mesa 05", customer: "Carlos", status: "Pendiente", createdAt: now - 15 * 60_000 }
    ],
    stockIncidents: [],
    deliveryIncidents: [],
    inventory: [
      { id: "ins-1", name: "Carne", unit: "kg", stock: 6, minimum: 5 },
      { id: "ins-2", name: "Pan", unit: "unid", stock: 10, minimum: 20 }
    ]
  };
  const current = {
    orders: [
      ...previous.orders,
      { id: "adm-22222", channel: "Para llevar", customer: "Lucía", status: "Pendiente", createdAt: now - 2_000 }
    ],
    stockIncidents: [
      { orderId: "adm-11111", detail: "Gas · Stock bajo · Balón al 10%", createdAt: now }
    ],
    deliveryIncidents: [
      { orderId: "adm-22222", detail: "Cliente no contesta", createdAt: now }
    ],
    inventory: [
      { id: "ins-1", name: "Carne", unit: "kg", stock: 5, minimum: 5 },
      { id: "ins-2", name: "Pan", unit: "unid", stock: 8, minimum: 20 }
    ]
  };

  const events = detectShiftEvents(previous, current, "admin", now, 15);
  assert.equal(events.length, 5);
  assert.equal(events.filter((e) => e.kind === "order").length, 1);
  assert.equal(events.filter((e) => e.kind === "warning").length, 4);
  assert.ok(events.some((e) => e.id === "stock-low:ins-1"));
  assert.equal(events.some((e) => e.id === "stock-low:ins-2"), false);
});

test("createNotificationManager deduplica, limita a 30, marca leídas y persiste sonido", () => {
  const storage = createMemoryStorage();
  const originalLocalStorage = globalThis.localStorage;
  globalThis.localStorage = storage;

  try {
    const changes = [];
    const manager = createNotificationManager({ onChange: (s) => changes.push(s) });
    assert.equal(manager.getState().soundEnabled, true);
    assert.equal(manager.getState().unreadCount, 0);

    const batch = Array.from({ length: 35 }, (_, i) => ({
      id: `ev-${i}`,
      kind: i % 2 === 0 ? "order" : "ready",
      title: `Evento ${i}`,
      message: "Detalle",
      orderId: `ord-${i}`,
      createdAt: 1000 + i
    }));

    const added = manager.push(batch);
    assert.equal(added.length, 35);
    assert.equal(manager.getState().items.length, 30);
    assert.equal(manager.getState().items[0].id, "ev-34");
    assert.equal(manager.getState().unreadCount, 30);

    // Duplicados no se vuelven a insertar
    assert.deepEqual(manager.push([batch[0], batch[34]]), []);

    manager.markAllRead();
    assert.equal(manager.getState().unreadCount, 0);

    const nextSound = manager.toggleSound();
    assert.equal(nextSound, false);
    assert.equal(storage.getItem(SOUND_STORAGE_KEY), "false");

    manager.clear();
    assert.equal(manager.getState().items.length, 0);
    assert.ok(changes.length >= 4);
  } finally {
    if (originalLocalStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = originalLocalStorage;
  }
});

test("waiter y admin detectan pedidos QR (urgent_table_order) y llamados de mesa (urgent_table_call)", () => {
  const now = 1_700_000_000_000;
  const previous = {
    orders: [],
    stockIncidents: [],
    deliveryIncidents: [],
    inventory: [],
    tableRequests: [
      { id: "req-old", mesa: 1, mesa_label: "Salón - Mesa 01", estado: "esperando_mesero", total: 15, items: [] }
    ],
    tableCalls: [
      { id: "call-old", mesa: 2, mesa_label: "Salón - Mesa 02", motivo: "Cuenta", estado: "pendiente" }
    ]
  };
  const current = {
    orders: [],
    stockIncidents: [],
    deliveryIncidents: [],
    inventory: [],
    tableRequests: [
      ...previous.tableRequests,
      { id: "req-new", mesa: 3, mesa_label: "Salón - Mesa 03", cliente: "Sofía", estado: "esperando_mesero", total: 24.9, items: [{ nombre: "Clásica", cantidad: 2 }], creado_en: new Date(now).toISOString() },
      { id: "req-done", mesa: 4, mesa_label: "Salón - Mesa 04", estado: "confirmado", total: 10, items: [] }
    ],
    tableCalls: [
      ...previous.tableCalls,
      { id: "call-new", mesa: 5, mesa_label: "Salón - Mesa 05", motivo: "Pedir la cuenta", estado: "pendiente", creado_en: new Date(now).toISOString() },
      { id: "call-done", mesa: 6, mesa_label: "Salón - Mesa 06", motivo: "Atendido", estado: "atendido" }
    ]
  };

  for (const role of ["waiter", "admin"]) {
    const events = detectShiftEvents(previous, current, role, now);
    assert.equal(events.length, 2);
    const reqEv = events.find((e) => e.kind === "urgent_table_order");
    const callEv = events.find((e) => e.kind === "urgent_table_call");
    assert.ok(reqEv);
    assert.equal(reqEv.orderId, "req-new");
    assert.match(reqEv.title, /Mesa 03/);
    assert.match(reqEv.message, /Sofía/);
    assert.ok(callEv);
    assert.match(callEv.title, /Mesa 05/);
    assert.match(callEv.message, /Pedir la cuenta/);
  }
});

test("createNotificationManager gestiona alarma persistente, silencio y reactivación ante nuevos ítems", () => {
  const manager = createNotificationManager({ alarmIntervalMs: 60_000 });
  try {
    let state = manager.getState();
    assert.equal(state.alarmActive, false);
    assert.equal(state.alarmSilenced, false);

    state = manager.setPersistentAlarmActive(true, "urgent_table_order", "req:1");
    assert.equal(state.alarmActive, true);
    assert.equal(state.alarmKind, "urgent_table_order");
    assert.equal(state.alarmSilenced, false);

    state = manager.silenceCurrentAlarm();
    assert.equal(state.alarmActive, true);
    assert.equal(state.alarmSilenced, true);

    // Misma firma sigue silenciada
    state = manager.setPersistentAlarmActive(true, "urgent_table_order", "req:1");
    assert.equal(state.alarmSilenced, true);

    // Nuevo ítem distinto reactiva el timbre automáticamente
    state = manager.setPersistentAlarmActive(true, "urgent_table_call", "req:1|call:2");
    assert.equal(state.alarmActive, true);
    assert.equal(state.alarmKind, "urgent_table_call");
    assert.equal(state.alarmSilenced, false);

    // Silenciar ambos y luego atender req:1 mantiene call:2 silenciado
    manager.silenceCurrentAlarm();
    state = manager.setPersistentAlarmActive(true, "urgent_table_call", "call:2");
    assert.equal(state.alarmSilenced, true);

    // Desactivar al no quedar ítems urgentes
    state = manager.setPersistentAlarmActive(false);
    assert.equal(state.alarmActive, false);
    assert.equal(state.alarmSilenced, false);
    assert.equal(state.alarmSignature, "");
  } finally {
    manager.setPersistentAlarmActive(false);
  }
});
