import { projectUrl, publishableKey } from "./supabase-config.js";
import { isNetworkFailure } from "./offline-queue.js";

const PUBLIC_MENU_CACHE_KEY = "burgers-gm-public-menu-v1";

export const configured = Boolean(projectUrl && publishableKey);
const root = projectUrl.replace(/\/$/, "");
export function productFromRow(row) {
  const path = row.imagen;
  const image = path?.startsWith("productos/")
    ? root + "/storage/v1/object/public/carta/" + path
    : new URL("../../" + (path || "assets/images/web/logo.webp"), import.meta.url).href;
  return { id: row.id, name: row.nombre, category: row.categoria, price: row.precio,
    description: row.descripcion, image, available: row.disponible ?? true, version: row.version };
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
    items, product:items.map(i=>i.quantity+"× "+i.name).join(", "), total:items.reduce((sum,i)=>sum+i.quantity*(i.price ?? 0),0),
    assignedDelivery:assigned?.nombre || "", assignedId:assigned?.usuario };
}
export async function loadShift(profile, period) {
  const admin = profile.rol === "admin";
  const cook = profile.rol === "cocina";
  const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const [products,staff,tickets,incidents,ingredients,purchases,receipts,sales] = await Promise.all([
    admin || profile.rol==="mesero" ? rows("productos","id") : [],
    admin ? rows("personal","usuario") : [profile],
    cook ? rpc("comandas_cocina") : rows("pedidos","id","*,detalle_pedido(*),contacto_pedido(*),repartos(*)", q => q.or(`estado.in.(pendiente,preparando,listo,en_camino),creado_en.gte.${since}`)),
    rows("incidencias","id","*", q => q.gte("fecha", since)), admin ? rows("insumos","id") : [],
    admin ? rows("ordenes_abastecimiento","id","*,insumos_solicitados(*)") : [],
    admin ? rows("recepciones","id","*", q => q.gte("fecha", since)) : [],
    admin ? rpc("ventas_intervalo",{desde:period.startDate,hasta:period.endDate}) : []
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
    stockIncidents:incidents.filter(isKitchen).map(notice), deliveryIncidents:incidents.filter(i=>!isKitchen(i)).map(notice),
    inventory:ingredients.map(i=>({id:i.id,name:i.nombre,unit:i.unidad,stock:i.stock,minimum:i.minimo,category:"Insumo"})),
    purchaseOrders:purchases.map(o=>({id:String(o.id),items:o.insumos_solicitados.map(l=>names.get(l.insumo)?.nombre),
      received:o.insumos_solicitados.filter(l=>l.completo).map(l=>names.get(l.insumo)?.nombre),
      status:o.insumos_solicitados.every(l=>l.completo)?"Recibida":"Pendiente"})),
    receipts:receipts.map(r=>({date:new Date(r.fecha).toLocaleDateString("es-PE",{timeZone:"America/Lima"}),orderId:r.orden,
      ingredient:names.get(r.insumo)?.nombre,unit:names.get(r.insumo)?.unidad,quantity:r.cantidad,supplier:r.proveedor,
      quality:r.conforme?"Conforme":"No conforme"})) };
}
