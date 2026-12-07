# Activar Burger’s G&M en Supabase

El portal usa Supabase Auth para identificar al trabajador, PostgreSQL para las operaciones y Storage para las fotos nuevas. El proyecto de esta web es `iydkuuvnvazxuvfrgjvx`. La URL y la clave publicable ya están en [la configuración web](../assets/js/supabase-config.js).

## 1. Instalar la base

En el [SQL Editor del proyecto](https://supabase.com/dashboard/project/iydkuuvnvazxuvfrgjvx/sql/new), abre una consulta por archivo. Copia el contenido de **Raw** y pulsa **Run**. Ejecuta solo los archivos pendientes, en este orden.

| Orden | SQL | Qué instala |
| --- | --- | --- |
| 1 | [Operación del local](migrations/202611270001_operacion.sql) | Personal, pedidos, detalles, reparto, cobros, compras, recepciones, inventario, incidencias, historial y permisos por rol. |
| 2 | [Productos de la carta](migrations/202611270002_carta.sql) | Los 90 productos de la carta del local. Cuatro precios quedan por confirmar. |
| 3 | [Portal, imágenes y reportes](migrations/202611270003_portal.sql) | Descripciones y rutas de las fotos existentes, el bucket público `carta`, permisos de subida para administración y reportes por intervalo. Conserva los precios y disponibilidades ya editados. |
| 4 | [Mejoras de operación y privacidad](migrations/202611280001_mejoras_operacion.sql) | Validación de nombres de cliente, edición segura de comandas con limpieza de canal y trazabilidad, visibilidad acotada a 24 horas para reparto, borrado de fotos por gerencia e índices por fecha. |
| 5 | [Configuración pública y ajuste de RLS](migrations/202612070001_config_y_rls.sql) | Tabla `configuracion_local` y funciones `configuracion_publica` / `actualizar_configuracion` para activar el widget de accesibilidad desde administración, restricción de `pedidos` para mesero (activos o últimas 24 h), parsing seguro de coordenadas en `registrar_pedido` y permisos de `nombre_cliente_valido`. |
| 6 | [Mesas QR, solicitudes y llamados](migrations/202612070002_mesas_qr_solicitudes.sql) | Columna `cantidad_mesas` configurable en `configuracion_local` (1–50), tablas `solicitudes_mesa` y `llamados_mesa` con RLS para `admin`/`mesero`, RPCs públicas (`enviar_solicitud_mesa`, `llamar_mesero`, `estado_solicitud_mesa`) con límites anti-spam, RPCs del equipo (`confirmar_solicitud_mesa`, `rechazar_solicitud_mesa`, `atender_llamado_mesa`) y publicación Realtime. |

Para identificar hasta dónde llegó una instalación, ejecuta:

```sql
select to_regclass('public.productos') as tabla_productos,
       to_regprocedure('public.carta_publica()') as carta_web;
```

Si existe la tabla, comprueba también `select count(*) from public.productos;` antes de repetir una carga. La instalación inicial deja la operación sin ventas ni inventario ficticio. Introduce las existencias, unidades y mínimos reales en **Table Editor → insumos**.

## 2. Crear los accesos por correo

1. Habilita el proveedor de correo y contraseña en **Authentication → Sign In / Providers**. Para un equipo administrado por el local, desactiva el registro abierto en la configuración de Auth.
2. Abre [Authentication → Users](https://supabase.com/dashboard/project/iydkuuvnvazxuvfrgjvx/auth/users). En **Add user → Create new user**, ingresa el correo real y una contraseña distinta para cada trabajador. Si eres quien verifica la identidad y el correo del trabajador, puedes marcar **Auto Confirm User**.
3. Para asignar las cuatro cuentas del equipo de una vez, actualiza los correos de ejemplo en [Asignar el equipo del local](asignar_equipo.sql) por los correos reales registrados y ejecútalo en SQL Editor. Al final verás sus correos, roles y estado. Para empezar con una sola cuenta o asignar otra lista, usa el bloque siguiente.

En el bloque siguiente cambia los cuatro correos y nombres por los que acabas de registrar. Ejecútalo en SQL Editor. Si solo tienes la cuenta de administración, conserva únicamente su fila dentro de `values`. Utiliza los roles tal como aparecen. El bloque revierte el lote si alguno de los correos aún no existe en Auth.

```sql
do $$
declare persona record; uid uuid;
begin
  for persona in select * from (values
    ('gerencia@example.com', 'Gerencia del local', 'admin'),
    ('salon@example.com',    'Atención en salón',  'mesero'),
    ('cocina@example.com',   'Responsable de cocina', 'cocina'),
    ('reparto@example.com',  'Reparto del local', 'delivery')
  ) as lista(correo, nombre, rol)
  loop
    select id into strict uid from auth.users where lower(email) = lower(trim(persona.correo));
    insert into public.personal(usuario, nombre, rol, activo)
    values (uid, persona.nombre, persona.rol::public.rol_equipo, true)
    on conflict (usuario) do update
      set nombre = excluded.nombre, rol = excluded.rol, activo = true;
  end loop;
end $$;
```

Comprueba la asignación antes de entregar los accesos.

```sql
select u.email, p.nombre, p.rol, p.activo
from public.personal p join auth.users u on u.id = p.usuario order by p.rol;
```

Para retirar acceso operativo, cambia **personal → activo** a `false`. La cuenta de Auth identifica a la persona y la fila de personal define sus permisos. Las contraseñas se gestionan en Auth. [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword)

## 3. Operar desde la web

Abre la carta y ve al pie a **Accesos → Portal del equipo**, o entra al [portal](https://jairequejo.github.io/burgers-gm-web/equipo/). Cada trabajador inicia sesión con su correo y contraseña. La sesión termina al recargar o cerrar la pestaña. Los pedidos y ventas guardados permanecen en la base. Usa el botón de actualizar junto a la cuenta para traer los cambios de otras estaciones.

| Perfil | Operaciones |
| --- | --- |
| Administración | Editar la carta, ingresar pedidos, cobrar en el local, asignar repartidor desde el detalle del pedido en Inicio, supervisar existencias y abastecimiento, consultar el equipo, descargar ventas. |
| Mesero | Registrar comandas, consultar pedidos, editar o cancelar los pendientes permitidos y cobrar los pedidos listos de salón y recojo. |
| Cocina | Ver productos, cantidades, tiempos y observaciones de la comanda, iniciar preparación, marcar listo y registrar incidencias. |
| Delivery | Ver los pedidos listos asignados, pasar a en camino, informar incidencias y confirmar entrega y cobro. |

**Cambiar un producto.** En **Carta → Editar producto** ajusta el precio en soles, la descripción y la disponibilidad. Puedes dejar el precio vacío si falta confirmarlo. Para reemplazar la foto, elige un JPG, PNG o WebP de hasta 5 MB, revisa la vista previa y pulsa **Guardar cambios**. Los productos agotados dejan de aparecer en la carta pública en la próxima carga. Las fotos iniciales se sirven desde el sitio y las nuevas se guardan en Storage. Dos ediciones simultáneas del mismo producto requieren recargar la versión más reciente. Los pedidos ya registrados conservan su precio unitario.

**Descargar ventas.** En **Reportes** o **Ventas**, selecciona inicio y fin y pulsa **Descargar Excel (.xlsx)**. La descarga usa esas dos fechas aunque todavía no hayas pulsado **Consultar**. Ambas fechas están incluidas según la hora de Perú. El archivo contiene **Resumen** con el total por medio de pago y **Ventas** con fecha, comprobante interno, pedido, cliente, canal, medio e importe numérico. Un intervalo sin cobros genera un libro con total cero y encabezados. La venta nace al registrar el cobro. Los mensajes de WhatsApp se atienden y registran desde el local.

## 4. Comprobación después de instalar

1. Entra con administración y compara un producto con la carta pública. Cambia su descripción, guarda y vuelve a abrir la carta para comprobar el resultado.
2. Como mesero, registra un pedido de recojo. Como cocina, actualiza los datos, abre el monitor y pásalo a preparando y luego a listo. Actualiza salón antes de cobrarlo.
3. Como administración, descarga el Excel de ese día y comprueba el medio de pago y el total. Las pruebas de cobro en el proyecto operativo se contabilizan como ventas. Usa un proyecto de pruebas si necesitas ensayar con importes ficticios.
4. En delivery, asigna primero el repartidor desde administración. Prueba la visibilidad con su cuenta. En una compra, una recepción conforme suma existencias y una devolución mantiene el stock.
5. Ante una interrupción de red durante una escritura, actualiza los datos y comprueba el pedido o la recepción antes de repetir. El identificador de la solicitud evita duplicar el alta al reintentar en la misma pantalla.

## Alcance documentado

El Documento de Visión, el Glosario, el Informe Final MOANSO del equipo 2 y las matrices de actividades y trazabilidad distinguen captura del pedido, comanda de cocina, despacho, cobro, abastecimiento, calidad y consulta de ventas. El portal conserva los medios efectivo, Yape, Plin, tarjeta y transferencia. El comprobante del portal es un registro interno. La emisión fiscal electrónica, el prepago de delivery, la fidelización y los controles de higiene necesitan una implementación adicional. La matriz deja pendiente definir cuándo descontar el consumo de ingredientes por receta.

El navegador recibe únicamente la clave publicable. PostgreSQL aplica RLS y las funciones validan el rol de quien escribe. Conserva la contraseña de PostgreSQL y las claves secretas en el entorno de administración. [Claves API](https://supabase.com/docs/guides/getting-started/api-keys) · [Permisos de Storage](https://supabase.com/docs/guides/storage/security/access-control)
