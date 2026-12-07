import { projectUrl, publishableKey } from "./supabase-config.js";
import { isNetworkFailure } from "./offline-queue.js";

const PUBLIC_MENU_CACHE_KEY = "burgers-gm-public-menu-v1";
export const PUBLIC_CONFIG_CACHE_KEY = "burgers-gm-public-config-v1";

export const configured = Boolean(projectUrl && publishableKey);
const root = projectUrl.replace(/\/$/, "");
export function productFromRow(row) {
  const path = row.imagen;
  const image = path?.startsWith("productos/")
    ? root + "/storage/v1/object/public/carta/" + path
    : new URL("../../" + (path || "assets/images/web/logo.webp"), import.meta.url).href;
  return { id: row.id, name: row.nombre, category: row.categoria, price: row.precio,
    description: row.descripcion, image, imagePath: path || "", available: row.disponible ?? true, version: row.version };
}
function readCachedPublicMenu() {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PUBLIC_MENU_CACHE_KEY);
    if (!raw) return null;
    const rowsData = JSON.parse(raw);
    return Array.isArray(rowsData) ? rowsData.map(productFromRow) : null;
  } catch {
    return null;
  }
}

export async function publicMenu() {
  try {
    const response = await fetch(root + "/rest/v1/rpc/carta_publica", {
      method: "POST", headers: { apikey: publishableKey, "Content-Type": "application/json" }, body: "{}",
      cache: "no-store"
    });
    if (!response.ok) {
      const error = await response.json().catch(()=>({}));
      if (response.status===404 && error.code==="PGRST202") return null;
      throw new Error("No se pudo consultar la carta del local.");
    }
    const rowsData = await response.json();
    if (typeof localStorage !== "undefined") {
      try { localStorage.setItem(PUBLIC_MENU_CACHE_KEY, JSON.stringify(rowsData)); } catch {}
    }
    return rowsData.map(productFromRow);
  } catch (error) {
    if (isNetworkFailure(error)) {
      return readCachedPublicMenu();
    }
    throw error;
  }
}

const DEFAULT_TABLE_COUNT = 10;

function normalizeTableCount(value, fallback = DEFAULT_TABLE_COUNT) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 50 ? parsed : fallback;
}

function writeCachedPublicConfig(config) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      PUBLIC_CONFIG_CACHE_KEY,
      JSON.stringify({
        showAccessibility: Boolean(config?.showAccessibility),
        tableCount: normalizeTableCount(config?.tableCount)
      })
    );
  } catch {}
}

function parsePublicConfig(payload) {
  const value = Array.isArray(payload) ? payload[0] : payload;
  if (typeof value === "boolean") {
    return { showAccessibility: value, tableCount: DEFAULT_TABLE_COUNT };
  }
  if (value && typeof value === "object") {
    return {
      showAccessibility: Boolean(value.mostrar_accesibilidad),
      tableCount: normalizeTableCount(value.cantidad_mesas)
    };
  }
  return { showAccessibility: false, tableCount: DEFAULT_TABLE_COUNT };
}

export function readCachedPublicConfig() {
  if (typeof localStorage === "undefined") {
    return { showAccessibility: false, tableCount: DEFAULT_TABLE_COUNT };
  }
  try {
    const raw = localStorage.getItem(PUBLIC_CONFIG_CACHE_KEY);
    if (!raw) return { showAccessibility: false, tableCount: DEFAULT_TABLE_COUNT };
    const parsed = JSON.parse(raw);
    return {
      showAccessibility: Boolean(parsed?.showAccessibility),
      tableCount: normalizeTableCount(parsed?.tableCount)
    };
  } catch {
    return { showAccessibility: false, tableCount: DEFAULT_TABLE_COUNT };
  }
}

export async function publicConfig() {
  if (!configured) return readCachedPublicConfig();
  try {
    const response = await fetch(root + "/rest/v1/rpc/configuracion_publica", {
      method: "POST",
      headers: { apikey: publishableKey, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store"
    });
    if (!response.ok) {
      return readCachedPublicConfig();
    }
    const payload = await response.json();
    const config = parsePublicConfig(payload);
    writeCachedPublicConfig(config);
    return config;
  } catch {
    return readCachedPublicConfig();
  }
}

export async function updatePublicConfig(input) {
  const cached = readCachedPublicConfig();
  const isObject = input !== null && typeof input === "object";
  const nextShow = isObject
    ? (input.showAccessibility === undefined ? null : Boolean(input.showAccessibility))
    : Boolean(input);
  const nextTables = isObject && input.tableCount !== undefined && input.tableCount !== null
    ? normalizeTableCount(input.tableCount, null)
    : null;
  if (isObject && input.tableCount !== undefined && input.tableCount !== null && nextTables === null) {
    throw new Error("Cantidad de mesas inválida (1 a 50).");
  }
  const payload = await rpc("actualizar_configuracion", {
    p_mostrar_accesibilidad: nextShow,
    p_cantidad_mesas: nextTables
  });
  const config = {
    showAccessibility: payload && typeof payload === "object" && "mostrar_accesibilidad" in payload
      ? Boolean(payload.mostrar_accesibilidad)
      : (nextShow ?? cached.showAccessibility),
    tableCount: payload && typeof payload === "object" && "cantidad_mesas" in payload
      ? normalizeTableCount(payload.cantidad_mesas, cached.tableCount)
      : (nextTables ?? cached.tableCount)
  };
  writeCachedPublicConfig(config);
  return config;
}

function normalizeTableItems(items) {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    producto: item.productId || item.id || item.producto,
    cantidad: Number.parseInt(item.quantity ?? item.cantidad, 10),
    observacion: String(item.note ?? item.observacion ?? "").trim()
  }));
}

async function publicRpc(name, body = {}) {
  if (!configured) {
    throw new Error("La conexión con el local no está configurada.");
  }
  const response = await fetch(root + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 404 && data?.code === "PGRST202") {
      throw new Error("Esta función de salón aún no está habilitada en la base.");
    }
    throw new Error(data?.message || "No se pudo completar la operación.");
  }
  return data;
}

export async function submitTableOrder({ tableNumber, items, customer = "", note = "" }) {
  const mesa = Number.parseInt(tableNumber, 10);
  const payload = await publicRpc("enviar_solicitud_mesa", {
    p_mesa: mesa,
    p_items: normalizeTableItems(items),
    p_cliente: String(customer || "").trim() || null,
    p_nota: String(note || "").trim() || null
  });
  return {
    id: payload.id,
    token: payload.token,
    mesa_label: payload.mesa_label,
    estado: payload.estado,
    total: Number(payload.total),
    creado_en: payload.creado_en
  };
}

export async function callWaiter({ tableNumber, reason = "Atención en mesa" }) {
  const mesa = Number.parseInt(tableNumber, 10);
  const payload = await publicRpc("llamar_mesero", {
    p_mesa: mesa,
    p_motivo: String(reason || "").trim() || "Atención en mesa"
  });
  return {
    id: payload.id,
    mesa_label: payload.mesa_label,
    motivo: payload.motivo,
    estado: payload.estado,
    creado_en: payload.creado_en
  };
}

export async function checkTableOrderStatus({ id, token }) {
  const payload = await publicRpc("estado_solicitud_mesa", {
    p_id: id,
    p_token: token
  });
  return {
    id: payload.id,
    estado: payload.estado,
    pedido_estado: payload.pedido_estado ?? null,
    mesa_label: payload.mesa_label,
    total: Number(payload.total),
    creado_en: payload.creado_en,
    atendido_en: payload.atendido_en ?? null,
    actualizado_en: payload.actualizado_en ?? payload.atendido_en ?? payload.creado_en ?? null
  };
}

export async function confirmTableRequest({ requestId, items = null, customer = null }) {
  const normalizedItems = Array.isArray(items) ? normalizeTableItems(items) : null;
  const cleanCustomer = customer === null || customer === undefined ? null : (String(customer).trim() || null);
  return rpc("confirmar_solicitud_mesa", {
    p_solicitud: requestId,
    p_items: normalizedItems,
    p_cliente: cleanCustomer
  });
}

export async function rejectTableRequest(requestId) {
  return rpc("rechazar_solicitud_mesa", { p_solicitud: requestId });
}

export async function attendTableCall(callId) {
  return rpc("atender_llamado_mesa", { p_llamado: callId });
}

export const db = configured && globalThis.supabase
  ? globalThis.supabase.createClient(root, publishableKey, { auth: { persistSession: false, detectSessionInUrl: false } })
  : null;
export async function result(query) {
  const {data,error} = await query;
  if (error) throw new Error(error.message);
  return data;
}
export function rpc(name, args) { return result(db.rpc(name,args)); }

export async function rows(table, key, columns = "*", apply = null) {
  const all = [];
  // La paginación por clave también funciona con un límite del servidor menor a 1000.
  for (;;) {
    let query = db.from(table).select(columns).order(key).limit(500);
    if (apply) query = apply(query);
    if (all.length) query = query.gt(key,all.at(-1)[key]);
    const page = await result(query);
    if (!page.length) return all;
    all.push(...page);
  }
}
const states = { pendiente:"Pendiente", preparando:"En preparación", listo:"Listo", en_camino:"En camino",
  completado:"Completado", entregado:"Entregado", cancelado:"Cancelado" };
const channelLabel = p => p.canal === "delivery" ? "Delivery" : p.canal === "recojo" ? "Para llevar" : p.mesa || "En tienda";
const clock = new Intl.DateTimeFormat("es-PE",{timeZone:"America/Lima",hour:"2-digit",minute:"2-digit",hour12:false});
function orderFromRow(p, lines, contact, assigned) {
  const items = lines.map(d => ({ productId:d.producto, name:d.nombre, quantity:d.cantidad, note:d.observacion || "", price:d.precio_unitario }));
  return {id:p.id, channel:channelLabel(p),status:states[p.estado],paid:["completado","entregado"].includes(p.estado),createdAt:Date.parse(p.creado_en), time:clock.format(new Date(p.creado_en)),
    customer:contact?.cliente || "Cliente mostrador",address:contact?.direccion || (contact?.latitud != null ? [contact.latitud,contact.longitud].join(", ") : ""),
    latitude:contact?.latitud ?? null, longitude:contact?.longitud ?? null,
    items, product:items.map(i=>i.quantity+"× "+i.name).join(", "), total:items.reduce((sum,i)=>sum+i.quantity*(i.price ?? 0),0),
    assignedDelivery:assigned?.nombre || "", assignedId:assigned?.usuario };
}
export async function loadShift(profile, period) {
  const admin = profile.rol === "admin";
  const waiter = profile.rol === "mesero";
  const cook = profile.rol === "cocina";
  const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const [products,staff,tickets,incidents,ingredients,purchases,receipts,sales,tableRequests,tableCalls,cfg] = await Promise.all([
    admin || waiter ? rows("productos","id") : [],
    admin ? rows("personal","usuario") : [profile],
    cook ? rpc("comandas_cocina") : rows("pedidos","id","*,detalle_pedido(*),contacto_pedido(*),repartos(*)", q => q.or(`estado.in.(pendiente,preparando,listo,en_camino),creado_en.gte.${since}`)),
    rows("incidencias","id","*", q => q.gte("fecha", since)), admin ? rows("insumos","id") : [],
    admin ? rows("ordenes_abastecimiento","id","*,insumos_solicitados(*)") : [],
    admin ? rows("recepciones","id","*", q => q.gte("fecha", since)) : [],
    admin ? rpc("ventas_intervalo",{desde:period.startDate,hasta:period.endDate}) : [],
    admin || waiter ? rows("solicitudes_mesa","id","*", q => q.or(`estado.eq.esperando_mesero,creado_en.gte.${since}`)).catch(() => []) : [],
    admin || waiter ? rows("llamados_mesa","id","*", q => q.or(`estado.eq.pendiente,creado_en.gte.${since}`)).catch(() => []) : [],
    publicConfig().catch(() => readCachedPublicConfig())
  ]);
  let orders;
  if (cook) {
    const grouped = new Map();
    for (const line of tickets) {
      if (!grouped.has(line.pedido)) grouped.set(line.pedido,[]);
      grouped.get(line.pedido).push({...line,nombre:line.producto});
    }
    orders=Array.from(grouped,([id,lines])=>orderFromRow({...lines[0],id},lines));
  } else {
    orders=tickets.map(p=>orderFromRow(p,p.detalle_pedido,p.contacto_pedido,staff.find(s=>s.usuario===p.repartos?.repartidor)));
  }
  const names=new Map(ingredients.map(i=>[i.id,i]));
  const notice=i=>({ orderId:i.pedido,detail:i.detalle,createdAt:Date.parse(i.fecha) });
  const isKitchen=i=> cook || staff.find(s=>s.usuario===i.autor)?.rol==="cocina";
  return {products:products.map(productFromRow), users:staff, orders:orders.sort((a,b)=>b.createdAt-a.createdAt), sales,
    tableCount: normalizeTableCount(cfg?.tableCount),
    tableRequests: tableRequests
      .map(r => ({ ...r, total: Number(r.total ?? 0), createdAt: Date.parse(r.creado_en) }))
      .sort((a, b) => b.createdAt - a.createdAt),
    tableCalls: tableCalls
      .map(c => ({ ...c, createdAt: Date.parse(c.creado_en) }))
      .sort((a, b) => b.createdAt - a.createdAt),
    stockIncidents:incidents.filter(isKitchen).map(notice), deliveryIncidents:incidents.filter(i=>!isKitchen(i)).map(notice),
    inventory:ingredients.map(i=>({id:i.id,name:i.nombre,unit:i.unidad,stock:i.stock,minimum:i.minimo,category:"Insumo"})),
    purchaseOrders:purchases.map(o=>({id:String(o.id),items:o.insumos_solicitados.map(l=>names.get(l.insumo)?.nombre),
      received:o.insumos_solicitados.filter(l=>l.completo).map(l=>names.get(l.insumo)?.nombre),
      status:o.insumos_solicitados.every(l=>l.completo)?"Recibida":"Pendiente"})),
    receipts:receipts.map(r=>({date:new Date(r.fecha).toLocaleDateString("es-PE",{timeZone:"America/Lima"}),orderId:r.orden,
      ingredient:names.get(r.insumo)?.nombre,unit:names.get(r.insumo)?.unidad,quantity:r.cantidad,supplier:r.proveedor,
      quality:r.conforme?"Conforme":"No conforme"})) };
}
