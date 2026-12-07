export const SOUND_STORAGE_KEY = "burgers-gm-sound-enabled-v1";
const MAX_NOTIFICATIONS = 30;

function formatOrderCode(id) {
  const clean = String(id || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length >= 5) {
    return `PED-${clean.slice(-5)}`;
  }
  return `PED-${clean.padStart(4, "0")}`;
}

function normalizeRole(role) {
  const map = { cocina: "cook", mesero: "waiter", reparto: "delivery" };
  return map[role] || role;
}

function incidentKey(incident) {
  return `${incident?.orderId || ""}::${incident?.createdAt || ""}::${incident?.detail || ""}`;
}

function previousSnapshotTime(previous, now) {
  const candidate = Number(previous?.checkedAt ?? previous?.savedAt ?? previous?.timestamp ?? previous?.now);
  return Number.isFinite(candidate) ? candidate : now - 60000;
}

function crossedWaitLimit(prevOrder, currOrder, prevNow, now, waitLimitMs) {
  if (!prevOrder || !currOrder) return false;
  const activeKitchenStates = new Set(["Pendiente", "En preparación"]);
  if (!activeKitchenStates.has(prevOrder.status) || !activeKitchenStates.has(currOrder.status)) {
    return false;
  }
  const createdAt = Number(currOrder.createdAt);
  if (!Number.isFinite(createdAt)) return false;
  const prevWait = prevNow - createdAt;
  const currWait = now - createdAt;
  return prevWait < waitLimitMs && currWait >= waitLimitMs;
}

/**
 * Compares two shift snapshots and returns role-specific notification events.
 */
export function detectShiftEvents(previous, current, role, now = Date.now(), waitLimitMinutes = 15) {
  if (!previous || !current) return [];

  const normalizedRole = normalizeRole(role);
  const waitLimitMs = Math.max(1, Number(waitLimitMinutes) || 15) * 60000;
  const prevNow = previousSnapshotTime(previous, now);

  const prevOrders = Array.isArray(previous.orders) ? previous.orders : [];
  const currOrders = Array.isArray(current.orders) ? current.orders : [];
  const prevOrderMap = new Map(prevOrders.map((order) => [order.id, order]));

  const prevStockIncidents = Array.isArray(previous.stockIncidents) ? previous.stockIncidents : [];
  const currStockIncidents = Array.isArray(current.stockIncidents) ? current.stockIncidents : [];
  const prevStockIncidentKeys = new Set(prevStockIncidents.map(incidentKey));

  const prevDeliveryIncidents = Array.isArray(previous.deliveryIncidents) ? previous.deliveryIncidents : [];
  const currDeliveryIncidents = Array.isArray(current.deliveryIncidents) ? current.deliveryIncidents : [];
  const prevDeliveryIncidentKeys = new Set(prevDeliveryIncidents.map(incidentKey));

  const prevInventory = Array.isArray(previous.inventory) ? previous.inventory : [];
  const currInventory = Array.isArray(current.inventory) ? current.inventory : [];
  const prevInventoryMap = new Map(prevInventory.map((item) => [item.id ?? item.name, item]));

  const events = [];

  if (normalizedRole === "cook") {
    for (const order of currOrders) {
      const prevOrder = prevOrderMap.get(order.id);
      const code = formatOrderCode(order.id);
      if (!prevOrder && order.status === "Pendiente") {
        events.push({
          id: `order-new:${order.id}`,
          kind: "order",
          title: `Nuevo pedido ${code}`,
          message: `${order.channel || "Local"} · ${order.product || "Nueva comanda"}`,
          orderId: order.id,
          createdAt: now
        });
      }
      if (crossedWaitLimit(prevOrder, order, prevNow, now, waitLimitMs)) {
        const mins = Math.max(waitLimitMinutes, Math.floor((now - Number(order.createdAt)) / 60000));
        events.push({
          id: `order-delayed:${order.id}`,
          kind: "warning",
          title: `Pedido demorado ${code}`,
          message: `${order.channel || "Local"} · ${mins} min en espera`,
          orderId: order.id,
          createdAt: now
        });
      }
    }
  } else if (normalizedRole === "waiter") {
    for (const order of currOrders) {
      const prevOrder = prevOrderMap.get(order.id);
      if (order.status === "Listo" && (!prevOrder || prevOrder.status !== "Listo")) {
        const code = formatOrderCode(order.id);
        events.push({
          id: `order-ready:${order.id}`,
          kind: "ready",
          title: `Pedido listo ${code}`,
          message: `${order.channel || "Local"} · ${order.customer || "Cliente"}`,
          orderId: order.id,
          createdAt: now
        });
      }
    }
    for (const incident of currStockIncidents) {
      const key = incidentKey(incident);
      if (!prevStockIncidentKeys.has(key)) {
        const code = incident.orderId ? formatOrderCode(incident.orderId) : "Cocina";
        events.push({
          id: `incident-stock:${key}`,
          kind: "warning",
          title: `Incidencia de cocina (${code})`,
          message: incident.detail || "Stock bajo o incidencia reportada.",
          orderId: incident.orderId || null,
          createdAt: incident.createdAt || now
        });
      }
    }
  } else if (normalizedRole === "delivery") {
    for (const order of currOrders) {
      if (order.channel !== "Delivery") continue;
      const prevOrder = prevOrderMap.get(order.id);
      const code = formatOrderCode(order.id);
      const hasAssignee = Boolean(order.assignedId || order.assignedDelivery);
      const hadAssignee = Boolean(prevOrder?.assignedId || prevOrder?.assignedDelivery);
      const isReady = order.status === "Listo";
      const becameReady = isReady && (!prevOrder || prevOrder.status !== "Listo");
      const newlyAssigned =
        !["Entregado", "Cancelado"].includes(order.status) &&
        ((!prevOrder && hasAssignee) || (prevOrder && !hadAssignee && hasAssignee));

      if (becameReady) {
        events.push({
          id: `delivery-ready:${order.id}`,
          kind: "ready",
          title: `Delivery listo ${code}`,
          message: `${order.address || order.customer || "Pedido listo para recoger"}`,
          orderId: order.id,
          createdAt: now
        });
      } else if (newlyAssigned) {
        events.push({
          id: `delivery-assigned:${order.id}:${order.assignedId || order.assignedDelivery}`,
          kind: "order",
          title: `Delivery asignado ${code}`,
          message: `${order.address || order.customer || "Nueva entrega asignada"}`,
          orderId: order.id,
          createdAt: now
        });
      }
    }
  } else if (normalizedRole === "admin") {
    for (const order of currOrders) {
      const prevOrder = prevOrderMap.get(order.id);
      const code = formatOrderCode(order.id);
      if (!prevOrder && order.status !== "Cancelado") {
        events.push({
          id: `order-new:${order.id}`,
          kind: "order",
          title: `Nuevo pedido ${code}`,
          message: `${order.channel || "Local"} · ${order.customer || "Cliente"}`,
          orderId: order.id,
          createdAt: now
        });
      }
      if (crossedWaitLimit(prevOrder, order, prevNow, now, waitLimitMs)) {
        const mins = Math.max(waitLimitMinutes, Math.floor((now - Number(order.createdAt)) / 60000));
        events.push({
          id: `order-delayed:${order.id}`,
          kind: "warning",
          title: `Pedido demorado ${code}`,
          message: `${order.channel || "Local"} · ${mins} min en espera`,
          orderId: order.id,
          createdAt: now
        });
      }
    }
    for (const incident of currStockIncidents) {
      const key = incidentKey(incident);
      if (!prevStockIncidentKeys.has(key)) {
        const code = incident.orderId ? formatOrderCode(incident.orderId) : "Cocina";
        events.push({
          id: `incident-stock:${key}`,
          kind: "warning",
          title: `Incidencia de cocina (${code})`,
          message: incident.detail || "Incidencia reportada por cocina.",
          orderId: incident.orderId || null,
          createdAt: incident.createdAt || now
        });
      }
    }
    for (const incident of currDeliveryIncidents) {
      const key = incidentKey(incident);
      if (!prevDeliveryIncidentKeys.has(key)) {
        const code = incident.orderId ? formatOrderCode(incident.orderId) : "Delivery";
        events.push({
          id: `incident-delivery:${key}`,
          kind: "warning",
          title: `Incidencia de delivery (${code})`,
          message: incident.detail || "Incidencia reportada por reparto.",
          orderId: incident.orderId || null,
          createdAt: incident.createdAt || now
        });
      }
    }
    for (const item of currInventory) {
      const prevItem = prevInventoryMap.get(item.id ?? item.name);
      if (
        prevItem &&
        Number(prevItem.stock) > Number(prevItem.minimum) &&
        Number(item.stock) <= Number(item.minimum)
      ) {
        events.push({
          id: `stock-low:${item.id ?? item.name}`,
          kind: "warning",
          title: `Stock bajo: ${item.name}`,
          message: `${item.stock} / mín. ${item.minimum}${item.unit ? ` ${item.unit}` : ""}`,
          orderId: null,
          createdAt: now
        });
      }
    }
  }

  return events;
}

function readSoundPreference() {
  if (typeof localStorage === "undefined") return true;
  try {
    const raw = localStorage.getItem(SOUND_STORAGE_KEY);
    return raw === null ? true : raw !== "false";
  } catch {
    return true;
  }
}

function saveSoundPreference(enabled) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(Boolean(enabled)));
  } catch {}
}

function currentBrowserPermission() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission || "default";
}

const TONE_PATTERNS = {
  order: [587.33, 783.99],
  ready: [523.25, 659.25, 783.99],
  warning: [440, 349.23]
};

/**
 * Manages the in-memory notification tray, audio alerts, vibration and browser notifications.
 */
export function createNotificationManager({ onChange } = {}) {
  let items = [];
  const seenIds = new Set();
  let soundEnabled = readSoundPreference();
  let audioContext = null;

  function ensureAudioContext() {
    if (audioContext) return audioContext;
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      audioContext = new AudioCtx();
      return audioContext;
    } catch {
      return null;
    }
  }

  function unlockAudio() {
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    const onFirstGesture = () => {
      unlockAudio();
      document.removeEventListener("pointerdown", onFirstGesture, true);
      document.removeEventListener("keydown", onFirstGesture, true);
      document.removeEventListener("click", onFirstGesture, true);
    };
    document.addEventListener("pointerdown", onFirstGesture, { capture: true, passive: true });
    document.addEventListener("keydown", onFirstGesture, { capture: true, passive: true });
    document.addEventListener("click", onFirstGesture, { capture: true, passive: true });
  }

  function playTone(kind = "order", { force = false } = {}) {
    if (!soundEnabled && !force) return false;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume().catch(() => {});
      }
      const notes = TONE_PATTERNS[kind] || TONE_PATTERNS.order;
      const start = ctx.currentTime || 0;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = start + idx * 0.13;
        const duration = kind === "warning" ? 0.14 : 0.11;
        osc.type = kind === "warning" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
      });
      return true;
    } catch {
      return false;
    }
  }

  function getState() {
    return {
      items: items.map((item) => ({ ...item })),
      unreadCount: items.reduce((count, item) => count + (item.read ? 0 : 1), 0),
      soundEnabled,
      browserPermission: currentBrowserPermission()
    };
  }

  function notifyChange() {
    onChange?.(getState());
  }

  function triggerDeviceAlerts(topEvent, priorityKind, { forceSound = false } = {}) {
    playTone(priorityKind, { force: forceSound });
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate([120, 60, 120]);
      }
    } catch {}
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && topEvent) {
        new Notification(topEvent.title, {
          body: topEvent.message,
          tag: topEvent.id
        });
      }
    } catch {}
  }

  function push(events) {
    if (!Array.isArray(events) || !events.length) return [];
    const added = [];
    for (const event of events) {
      if (!event || !event.id || seenIds.has(event.id)) continue;
      seenIds.add(event.id);
      added.push({
        id: event.id,
        kind: event.kind || "order",
        title: event.title || "Alerta del turno",
        message: event.message || "",
        orderId: event.orderId ?? null,
        createdAt: event.createdAt || Date.now(),
        read: false
      });
    }
    if (!added.length) return [];

    const ordered = [...added].sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
    items = [...ordered, ...items].slice(0, MAX_NOTIFICATIONS);

    const priorityKind = added.some((e) => e.kind === "warning")
      ? "warning"
      : added.some((e) => e.kind === "ready")
        ? "ready"
        : "order";
    triggerDeviceAlerts(ordered[0], priorityKind);
    notifyChange();
    return ordered;
  }

  async function requestBrowserPermission() {
    if (typeof Notification === "undefined" || typeof Notification.requestPermission !== "function") {
      notifyChange();
      return "unsupported";
    }
    try {
      const perm = await Notification.requestPermission();
      notifyChange();
      return perm;
    } catch {
      notifyChange();
      return currentBrowserPermission();
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    saveSoundPreference(soundEnabled);
    notifyChange();
    return soundEnabled;
  }

  function testAlert() {
    const sample = {
      id: `test-alert-${Date.now()}`,
      kind: "ready",
      title: "Alerta de prueba · Burger's G&M",
      message: "Sonido y notificaciones del turno configurados correctamente."
    };
    triggerDeviceAlerts(sample, "ready", { forceSound: true });
    return true;
  }

  function markAllRead() {
    items = items.map((item) => (item.read ? item : { ...item, read: true }));
    notifyChange();
    return getState();
  }

  function clear() {
    items = [];
    notifyChange();
    return getState();
  }

  return {
    playTone,
    push,
    requestBrowserPermission,
    toggleSound,
    testAlert,
    markAllRead,
    clear,
    getState
  };
}
