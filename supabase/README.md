# Crear la base de Burger’s G&M en Supabase

El portal publicado funciona como demostración en una pestaña. Esta guía crea una base PostgreSQL para trabajar con usuarios reales, los 90 productos de la carta y operaciones asociadas a cada pedido. Crear la base y conectar el portal son dos etapas distintas.

## 1. Crear el proyecto

1. Inicia sesión en [Supabase](https://supabase.com/dashboard) y elige **New project**.
2. Selecciona tu organización, ponle el nombre **burgers-gm**, guarda la contraseña de la base en tu gestor y elige una región cercana al local.
3. Espera a que el proyecto esté disponible. En **SQL Editor**, abre una consulta nueva. Usa un proyecto vacío para que las tablas y los permisos tengan la estructura de esta guía.

## 2. Crear tablas y cargar la carta

Ejecuta estos dos archivos **en orden**, cada uno completo en una consulta. En GitHub puedes abrir **Raw** para copiar solo el SQL.

| Orden | Archivo | Resultado |
| --- | --- | --- |
| 1 | [Estructura, permisos y operaciones](migrations/202611270001_operacion.sql) | Crea personal, productos, pedidos, comanda, destino, reparto, cobros, insumos, solicitudes de compra, recepciones, incidencias e historial. |
| 2 | [Carga de la carta](migrations/202611270002_carta.sql) | Carga 90 productos con sus identificadores de la web. Los precios por confirmar permanecen vacíos. |

La primera migración se ejecuta como una transacción. Cada archivo se aplica una vez. Utiliza migraciones nuevas para cambios posteriores. [Migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations)

Ejecuta esta comprobación en **SQL Editor**. Debe devolver **90 productos y 4 precios por confirmar**.

```sql
select count(*) as productos,
       count(*) filter (where precio is null) as precios_por_confirmar
from public.productos;
```

En **Table Editor → insumos**, la gerente puede cargar el conteo inicial, la unidad y el mínimo acordado por el negocio. La base empieza sin ventas, usuarios de muestra ni existencias inventadas. Un producto con precio vacío puede consultarse en la carta pública. Para venderlo en el sistema interno, la gerencia debe confirmar su precio.

## 3. Dar acceso al equipo

1. En **Authentication → Sign In / Providers**, habilita correo y contraseña. En la configuración de usuarios desactiva **Allow new users to sign up** para un portal de personal gestionado por la gerente. [Configuración de Auth](https://supabase.com/docs/guides/auth/general-configuration)
2. En **Authentication → Users → Add user**, crea una cuenta de prueba por rol. Guarda la contraseña en privado. Usa **Create new user** con correo confirmado para probar el acceso con contraseña. Las credenciales públicas del demo son independientes.
3. Copia el **User UID** de cada cuenta. En **SQL Editor** sustituye el marcador siguiente por un UID real y ejecuta la sentencia. Repite con los roles exactos `admin`, `mesero`, `cocina` y `delivery`.

```sql
insert into public.personal (usuario, nombre, rol)
values ('REEMPLAZA_POR_EL_UID', 'Gerencia del local', 'admin');
```

Un usuario autenticado sin un perfil activo no puede operar. Para retirar el acceso operativo, cambia `personal.activo` a `false`. El historial conserva el identificador del trabajador. La gerencia técnica asigna roles desde el SQL Editor.

## 4. Qué conecta cada operación

| Responsable | Operación | Qué ocurre después |
| --- | --- | --- |
| Atención o gerencia | `registrar_pedido` | Guarda cabecera, productos, precios vigentes por unidad, observaciones y destino en una transacción. Cocina recibe la comanda pendiente. |
| Cocina | `comandas_cocina`, `avanzar_pedido` | Consulta las cantidades y observaciones. Avanza de pendiente a preparando y luego a listo. |
| Gerencia | `asignar_reparto` | Vincula el pedido delivery con un trabajador activo. El repartidor ve el destino cuando el pedido está listo. |
| Delivery | `avanzar_pedido`, `cobrar_pedido` | Marca la salida. Al confirmar entrega y cobro, registra la venta y cierra el pedido. |
| Atención o gerencia | `cobrar_pedido` | Cierra salón o recojo cuando está listo. La clave única del pedido impide duplicar su venta. El importe se calcula en la base. |
| Cocina o delivery | `reportar_incidencia` | La observación queda asociada al pedido y al trabajador. Gerencia puede consultarla. |
| Gerencia | `solicitar_abastecimiento`, `recibir_insumo` | Una solicitud agrupa insumos. Una recepción conforme aumenta existencias. Una devolución registra lo ocurrido y deja la línea pendiente. Se admite compra directa y recepción parcial. |
| Gerencia | Consulta de ventas, historial y catálogo | Puede agrupar ventas por fecha y medio de pago. Los cambios de precio y disponibilidad conservan los valores anteriores y el responsable. |

Genera un UUID por alta de pedido o recepción y consérvalo en los reintentos. Una repetición puede devolver error de duplicado o de estado. Consulta la fila original antes de crear otra operación. La numeración de ventas es interna. La emisión electrónica requiere una integración fiscal adicional.

## 5. Verificar accesos y preparar la conexión web

El SQL Editor se ejecuta con permisos de administración. Para comprobar las restricciones reales, inicia sesión con una cuenta de prueba desde un cliente de Supabase. Obtén la **Project URL** y la **publishable key** en **Connect**. La clave publicable sirve para el navegador junto con Auth y las políticas RLS. La contraseña de PostgreSQL y las claves secretas se conservan fuera de GitHub Pages. [Claves de Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [Seguridad por fila](https://supabase.com/docs/guides/database/postgres/row-level-security)

Ejemplo de prueba en un cliente de JavaScript con el paquete `@supabase/supabase-js`. Suministra el correo y la contraseña desde el formulario de prueba. Reemplaza la URL y la clave por las de tu proyecto.

```js
import { createClient } from "@supabase/supabase-js";

const db = createClient("TU_PROJECT_URL", "TU_PUBLISHABLE_KEY");

async function verificarAcceso(email, password) {
  const { error: loginError } = await db.auth.signInWithPassword({ email, password });
  if (loginError) throw loginError;
  const { data: rol, error } = await db.rpc("mi_rol");
  if (error) throw error;
  return rol;
}
```

Prueba el circuito de extremo a extremo con las cuentas del paso 3.

1. Como mesero, crea un pedido de prueba. Guarda el identificador para seguir la operación.

```js
const pedido = crypto.randomUUID();
const { error } = await db.rpc("registrar_pedido", {
  p_id: pedido,
  p_canal: "recojo",
  p_items: [{ producto: "hamburguesas-hamburguesa-clasica", cantidad: 2, observacion: "Sin tomate" }],
  p_contacto: { cliente: "Cliente de prueba" }
});
if (error) throw error;
```

2. Como cocina, llama a `comandas_cocina`. Deben aparecer dos hamburguesas con la observación. Llama a `avanzar_pedido` con `p_pedido` y `p_destino` igual a `preparando`, luego `listo`. La consulta directa de ventas y contactos debe devolver cero filas para este rol.
3. Como mesero, llama a `cobrar_pedido` con `p_pedido` y `p_medio: "Yape"`. Como admin, verifica **una venta por S/ 15.80** con los precios iniciales. Si repites el cobro, la base debe rechazarlo.
4. Para salón, usa el canal `salon` y el campo `mesa` dentro de `p_contacto`. Para probar delivery, crea otro pedido con canal `delivery` y dirección o coordenadas. Asigna un repartidor con `asignar_reparto`. Solo ese repartidor puede pasar el pedido listo a `en_camino` y cobrarlo. Prueba con otro usuario delivery para comprobar el aislamiento.
5. Como admin, prueba dos recepciones del mismo insumo con identificadores diferentes. La primera, rechazada por calidad, deja el stock igual. La segunda, conforme, suma la cantidad recibida. Si completa ese insumo de una orden, envía `p_completa: true`.

**Para activar el portal con datos reales** hay que sustituir el acceso de demostración por Supabase Auth y las lecturas/escrituras de `model` en `assets/js/panel.js` por consultas y las funciones anteriores. El catálogo SQL es una carga inicial. Los cambios en la base y los mensajes enviados por WhatsApp aún no aparecen automáticamente en GitHub Pages. En producción, el precio confirmado de reparto, las recetas de consumo y los ajustes comerciales deben acordarse y modelarse antes de usarlos en caja.

## Documentación de Burger’s G&M que sustenta el diseño

| Fuente del equipo | Decisión aplicada |
| --- | --- |
| Documento de Visión, CUN01–05 y CUN10 | Atención captura el pedido. Cocina conserva las observaciones. Caja o el repartidor registra el cobro según el canal. |
| Documento de Visión, CUN06–09 y CUN12 | Gerencia relaciona existencias, abastecimiento, recepción, calidad y consulta de ventas. |
| Documento Glosario e Informe Final de MOANSO, equipo 2 | Se distinguen pedido, detalle, venta, comprobante, proveedor e insumo. El registro interno de cobro permite seguir el pedido. |
| Matriz de Actividades vs. Requerimientos y Matriz de Trazabilidad | Se mantienen roles separados, importes con dos decimales, medios de pago y trazabilidad. La matriz deja pendiente definir cuándo descontar el consumo de insumos. |

La visión también incluye higiene y fidelización (CUN11 y CUN13). Esos procesos quedan para una ampliación. La demo y las migraciones cubren el circuito operativo descrito arriba. Para relacionar documentos se usaron actividades y nombres de proceso, porque los códigos RF de las dos matrices difieren a partir de RF-05.
