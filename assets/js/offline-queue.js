export const OFFLINE_QUEUE_KEY = "burgers-gm-offline-queue-v1";

function resolveStorage(storage) {
  if (storage) return storage;
  return typeof localStorage !== "undefined" ? localStorage : null;
}

function writeQueue(queue, storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  store.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

function readAllQueue(storage) {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOfflineQueue(storage, userId = null) {
  const queue = readAllQueue(storage);
  return userId ? queue.filter((item) => item.userId === userId) : queue;
}

export function enqueueOfflineOp(op, storage) {
  const queue = readAllQueue(storage);
  const entry = {
    id: op.id,
    rpcName: op.rpcName,
    args: op.args ?? {},
    summary: op.summary || "",
    userId: op.userId ?? null,
    createdAt: op.createdAt || new Date().toISOString()
  };
  const exists = queue.some((item) =>
    item.id === entry.id && item.rpcName === entry.rpcName && (item.userId ?? null) === entry.userId
  );
  if (exists) {
    return { added: false, queue };
  }
  const next = [...queue, entry];
  writeQueue(next, storage);
  return { added: true, queue: next };
}

export function removeOfflineOp(id, rpcName, storage, userId = undefined) {
  const queue = readAllQueue(storage);
  const next = queue.filter((item) => {
    if (item.id !== id || item.rpcName !== rpcName) return true;
    if (userId === undefined) return false;
    return (item.userId ?? null) !== (userId ?? null);
  });
  writeQueue(next, storage);
  return next;
}

export function clearOfflineQueue(storage, userId = null) {
  const store = resolveStorage(storage);
  if (!store) return;
  if (userId) {
    const remaining = readAllQueue(storage).filter((item) => item.userId !== userId);
    writeQueue(remaining, storage);
    return;
  }
  if (typeof store.removeItem === "function") {
    store.removeItem(OFFLINE_QUEUE_KEY);
  } else {
    store.setItem(OFFLINE_QUEUE_KEY, "[]");
  }
}

export function isNetworkFailure(error) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (!error) return false;
  const message = String(error.message || error);
  return /failed to fetch|networkerror|load failed|err_internet_disconnected|timeout|network request failed|fetch failed/i.test(message);
}

function isDuplicateKeyError(error) {
  if (!error) return false;
  const code = String(error.code || "");
  const message = String(error.message || error);
  return code === "23505" || /duplicate key|23505/i.test(message);
}

export async function flushOfflineQueue(executor, { storage, userId = null, onSynced } = {}) {
  const queue = getOfflineQueue(storage, userId);
  let synced = 0;
  const failed = [];
  let stoppedByNetwork = false;

  for (const op of queue) {
    const opOwner = userId ?? op.userId ?? null;
    try {
      await executor(op);
      removeOfflineOp(op.id, op.rpcName, storage, opOwner);
      synced += 1;
      onSynced?.(op);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        removeOfflineOp(op.id, op.rpcName, storage, opOwner);
        synced += 1;
        onSynced?.(op);
      } else if (isNetworkFailure(error)) {
        stoppedByNetwork = true;
        break;
      } else {
        removeOfflineOp(op.id, op.rpcName, storage, opOwner);
        failed.push({ op, error });
      }
    }
  }

  return {
    synced,
    remaining: getOfflineQueue(storage, userId).length,
    failed,
    stoppedByNetwork
  };
}
