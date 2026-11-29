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

export function getOfflineQueue(storage) {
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

export function enqueueOfflineOp(op, storage) {
  const queue = getOfflineQueue(storage);
  const entry = {
    id: op.id,
    rpcName: op.rpcName,
    args: op.args ?? {},
    summary: op.summary || "",
    createdAt: op.createdAt || new Date().toISOString()
  };
  const exists = queue.some((item) => item.id === entry.id && item.rpcName === entry.rpcName);
  if (exists) {
    return { added: false, queue };
  }
  const next = [...queue, entry];
  writeQueue(next, storage);
  return { added: true, queue: next };
}

export function removeOfflineOp(id, rpcName, storage) {
  const queue = getOfflineQueue(storage);
  const next = queue.filter((item) => !(item.id === id && item.rpcName === rpcName));
  writeQueue(next, storage);
  return next;
}

export function clearOfflineQueue(storage) {
  const store = resolveStorage(storage);
  if (!store) return;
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

export async function flushOfflineQueue(executor, { storage, onSynced } = {}) {
  const queue = getOfflineQueue(storage);
  let synced = 0;
  const failed = [];
  let stoppedByNetwork = false;

  for (const op of queue) {
    try {
      await executor(op);
      removeOfflineOp(op.id, op.rpcName, storage);
      synced += 1;
      onSynced?.(op);
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        removeOfflineOp(op.id, op.rpcName, storage);
        synced += 1;
        onSynced?.(op);
      } else if (isNetworkFailure(error)) {
        stoppedByNetwork = true;
        break;
      } else {
        removeOfflineOp(op.id, op.rpcName, storage);
        failed.push({ op, error });
      }
    }
  }

  return {
    synced,
    remaining: getOfflineQueue(storage).length,
    failed,
    stoppedByNetwork
  };
}
