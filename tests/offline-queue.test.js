import test from "node:test";
import assert from "node:assert/strict";
import {
  OFFLINE_QUEUE_KEY,
  clearOfflineQueue,
  enqueueOfflineOp,
  flushOfflineQueue,
  getOfflineQueue,
  isNetworkFailure,
  removeOfflineOp
} from "../assets/js/offline-queue.js";

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}

test("enqueueOfflineOp guarda en orden FIFO y evita duplicados por id y rpcName", () => {
  const storage = createMemoryStorage();
  const first = enqueueOfflineOp({ id: "ord-1", rpcName: "registrar_pedido", args: { p_id: "ord-1" }, summary: "Pedido 1" }, storage);
  const dup = enqueueOfflineOp({ id: "ord-1", rpcName: "registrar_pedido", args: { p_id: "ord-1" }, summary: "Pedido 1" }, storage);
  const diffRpc = enqueueOfflineOp({ id: "ord-1", rpcName: "avanzar_pedido", args: { p_pedido: "ord-1", p_destino: "preparando" } }, storage);

  assert.equal(first.added, true);
  assert.equal(dup.added, false);
  assert.equal(diffRpc.added, true);

  const queue = getOfflineQueue(storage);
  assert.equal(queue.length, 2);
  assert.equal(queue[0].rpcName, "registrar_pedido");
  assert.equal(queue[1].rpcName, "avanzar_pedido");
  assert.ok(storage.getItem(OFFLINE_QUEUE_KEY));

  removeOfflineOp("ord-1", "registrar_pedido", storage);
  assert.equal(getOfflineQueue(storage).length, 1);
  clearOfflineQueue(storage);
  assert.equal(getOfflineQueue(storage).length, 0);
});

test("isNetworkFailure reconoce errores de red y modo offline", () => {
  assert.equal(isNetworkFailure(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkFailure(new Error("NetworkError when attempting to fetch resource.")), true);
  assert.equal(isNetworkFailure(new Error("Load failed")), true);
  assert.equal(isNetworkFailure(new Error("net::ERR_INTERNET_DISCONNECTED")), true);
  assert.equal(isNetworkFailure(new Error("Request timeout after 5000ms")), true);
  assert.equal(isNetworkFailure(new Error("El pedido ya fue cobrado.")), false);
});

test("flushOfflineQueue sincroniza en orden FIFO y trata error 23505 como sincronizado", async () => {
  const storage = createMemoryStorage();
  enqueueOfflineOp({ id: "1", rpcName: "registrar_pedido", args: { p_id: "1" } }, storage);
  enqueueOfflineOp({ id: "2", rpcName: "avanzar_pedido", args: { p_pedido: "1", p_destino: "preparando" } }, storage);
  enqueueOfflineOp({ id: "3", rpcName: "cobrar_pedido", args: { p_pedido: "1", p_medio: "Efectivo" } }, storage);

  const executed = [];
  const result = await flushOfflineQueue(async (op) => {
    executed.push(op.id);
    if (op.id === "2") {
      const err = new Error('duplicate key value violates unique constraint "pedidos_pkey"');
      err.code = "23505";
      throw err;
    }
  }, { storage });

  assert.deepEqual(executed, ["1", "2", "3"]);
  assert.equal(result.synced, 3);
  assert.equal(result.remaining, 0);
  assert.equal(result.failed.length, 0);
  assert.equal(result.stoppedByNetwork, false);
  assert.equal(getOfflineQueue(storage).length, 0);
});

test("flushOfflineQueue se detiene ante fallo de red y conserva operaciones restantes", async () => {
  const storage = createMemoryStorage();
  enqueueOfflineOp({ id: "a", rpcName: "registrar_pedido", args: { p_id: "a" } }, storage);
  enqueueOfflineOp({ id: "b", rpcName: "avanzar_pedido", args: { p_pedido: "a", p_destino: "listo" } }, storage);
  enqueueOfflineOp({ id: "c", rpcName: "cobrar_pedido", args: { p_pedido: "a", p_medio: "Yape" } }, storage);

  const result = await flushOfflineQueue(async (op) => {
    if (op.id === "b") {
      throw new TypeError("Failed to fetch");
    }
  }, { storage });

  assert.equal(result.synced, 1);
  assert.equal(result.remaining, 2);
  assert.equal(result.stoppedByNetwork, true);
  assert.deepEqual(getOfflineQueue(storage).map((op) => op.id), ["b", "c"]);
});

test("flushOfflineQueue reporta errores permanentes de negocio sin detener la cola", async () => {
  const storage = createMemoryStorage();
  enqueueOfflineOp({ id: "x", rpcName: "avanzar_pedido", args: { p_pedido: "x", p_destino: "listo" } }, storage);
  enqueueOfflineOp({ id: "y", rpcName: "cobrar_pedido", args: { p_pedido: "y", p_medio: "Plin" } }, storage);

  const result = await flushOfflineQueue(async (op) => {
    if (op.id === "x") {
      throw new Error("Transición de estado no permitida");
    }
  }, { storage });

  assert.equal(result.synced, 1);
  assert.equal(result.remaining, 0);
  assert.equal(result.stoppedByNetwork, false);
  assert.equal(result.failed.length, 1);
  assert.equal(result.failed[0].op.id, "x");
});

test("getOfflineQueue y enqueueOfflineOp aíslan operaciones por userId", () => {
  const storage = createMemoryStorage();
  enqueueOfflineOp({ id: "ord-1", rpcName: "avanzar_pedido", userId: "mesero-1" }, storage);
  enqueueOfflineOp({ id: "ord-1", rpcName: "avanzar_pedido", userId: "cocina-1" }, storage);
  const dupCocina = enqueueOfflineOp({ id: "ord-1", rpcName: "avanzar_pedido", userId: "cocina-1" }, storage);
  enqueueOfflineOp({ id: "ord-2", rpcName: "registrar_pedido" }, storage);

  assert.equal(dupCocina.added, false);
  assert.equal(getOfflineQueue(storage).length, 3);
  assert.equal(getOfflineQueue(storage, null).length, 3);
  assert.equal(getOfflineQueue(storage, "mesero-1").length, 1);
  assert.equal(getOfflineQueue(storage, "cocina-1").length, 1);
  assert.equal(getOfflineQueue(storage)[2].userId, null);
});

test("flushOfflineQueue con userId no ejecuta ni borra operaciones de otros usuarios", async () => {
  const storage = createMemoryStorage();
  enqueueOfflineOp({ id: "m-1", rpcName: "registrar_pedido", args: { p_id: "m-1" }, userId: "mesero-1" }, storage);
  enqueueOfflineOp({ id: "c-1", rpcName: "avanzar_pedido", args: { p_pedido: "m-1", p_destino: "preparando" }, userId: "cocina-1" }, storage);
  enqueueOfflineOp({ id: "c-2", rpcName: "avanzar_pedido", args: { p_pedido: "m-2", p_destino: "listo" }, userId: "cocina-1" }, storage);
  enqueueOfflineOp({ id: "m-2", rpcName: "cobrar_pedido", args: { p_pedido: "m-1", p_medio: "Efectivo" }, userId: "mesero-1" }, storage);
  enqueueOfflineOp({ id: "legacy-1", rpcName: "registrar_pedido", args: { p_id: "legacy-1" } }, storage);

  const executedByCook = [];
  const cookResult = await flushOfflineQueue(async (op) => {
    executedByCook.push(op.id);
    if (op.id === "c-2") {
      throw new TypeError("Failed to fetch");
    }
  }, { storage, userId: "cocina-1" });

  assert.deepEqual(executedByCook, ["c-1", "c-2"]);
  assert.equal(cookResult.synced, 1);
  assert.equal(cookResult.remaining, 1);
  assert.equal(cookResult.stoppedByNetwork, true);

  assert.deepEqual(getOfflineQueue(storage, "mesero-1").map((op) => op.id), ["m-1", "m-2"]);
  assert.deepEqual(getOfflineQueue(storage, "cocina-1").map((op) => op.id), ["c-2"]);
  assert.deepEqual(getOfflineQueue(storage).map((op) => op.id), ["m-1", "c-2", "m-2", "legacy-1"]);

  const executedByWaiter = [];
  const waiterResult = await flushOfflineQueue(async (op) => {
    executedByWaiter.push(op.id);
  }, { storage, userId: "mesero-1" });

  assert.deepEqual(executedByWaiter, ["m-1", "m-2"]);
  assert.equal(waiterResult.synced, 2);
  assert.equal(waiterResult.remaining, 0);
  assert.equal(waiterResult.stoppedByNetwork, false);
  assert.deepEqual(getOfflineQueue(storage, "cocina-1").map((op) => op.id), ["c-2"]);
  assert.deepEqual(getOfflineQueue(storage).map((op) => op.id), ["c-2", "legacy-1"]);
});
