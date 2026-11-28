# Burger's G&M: carta y prototipo del equipo

Sitio estático para explorar la carta, armar un pedido de recojo o delivery y abrir un mensaje de pedido dirigido al WhatsApp de Burger's G&M. Incluye el panel de roles del ZIP original como **prototipo académico**.

[Carta pública para compartir por WhatsApp](https://jairequejo.github.io/burgers-gm-web/#carta) · [Código QR del menú](assets/images/menu-qr.png). La rama `gh-pages` contiene la copia publicada. La tarjeta de WhatsApp usa los metadatos Open Graph de `index.html` y la imagen `assets/images/carta-whatsapp.jpg`.

## Ejecutar

Desde esta carpeta:

```bash
python -m http.server 8000
```

Abrir `http://localhost:8000/` para la carta pública y `http://localhost:8000/equipo/` para el panel de demostración. No hay dependencias que instalar. Para comprobar la lógica del carrito: `npm test`.

## Flujo de pedido

1. El cliente filtra la carta y agrega productos al carrito.
2. Pulsa **Confirmar**, elige **Recoger en el local** o **Delivery** e ingresa nombre y celular. Para delivery, puede escribir una dirección o usar su ubicación actual. Si elige la ubicación, el navegador solicita permiso y el mensaje incluye un enlace al punto en Google Maps. También puede añadir una referencia, la forma de pago e indicaciones.
3. El botón **Continuar a WhatsApp** abre un chat con el número de pedidos **931 652 410** y el texto precargado. El cliente debe revisar y enviar el mensaje en WhatsApp; el sitio no lo envía automáticamente.

El carrito se conserva en el almacenamiento local del navegador. Los datos personales del formulario no se guardan. El subtotal es **referencial**: el costo de delivery, la disponibilidad y el precio final los confirma el local. La promoción 2×1 de martes y jueves se presenta para consulta; no se calcula un descuento automático.

## Datos y fuentes

- El número de pedidos, el número opcional y la promoción se transcribieron de la imagen proporcionada por el usuario.
- Los 90 productos, categorías, detalles y precios legibles provienen de las dos imágenes del menú entregadas por el usuario, conservadas en `assets/references/`. Cuatro artículos tienen precio «Por confirmar» porque el importe no se puede leer o no aparece. El negocio debe confirmar vigencia, disponibilidad y total antes de preparar el pedido.
- La organización de categorías y el carrito se inspiraron en las experiencias de [Bembos](https://www.bembos.com.pe/menu), [Al Paso](https://prueba.polloyhamburguesa.com/) y [Big Jack](https://bigjack.vercel.app/). La carta, el código y el diseño de este repositorio son propios.
- El enlace de pedido sigue el [formato oficial de WhatsApp](https://faq.whatsapp.com/5913398998672934/) `wa.me/<número>?text=<mensaje codificado>`.
- El logo y las fotografías reales del local y de las hamburguesas fueron entregados por el usuario. Las imágenes de los productos son ilustraciones generadas con IA y no fotografías de los platos servidos por el negocio.

## Añadir fotografías

La portada permite comparar y agregar tres hamburguesas destacadas. La galería muestra fotos reales del local y de las hamburguesas servidas. La carta usa 88 imágenes para 90 opciones. Cada receta y presentación tiene su imagen. Los dos precios de papas extras comparten una foto y los dos precios de chaufa extra también, porque la carta impresa no especifica tamaños. Consulta [la guía de imágenes](assets/images/README.md) para sustituirlas.

## Alcance del panel

El [portal del equipo](https://jairequejo.github.io/burgers-gm-web/equipo/) se abre desde **Accesos → Portal del equipo** al pie de la carta pública o mediante su enlace directo. La ruta anterior `panel.html` redirige a `equipo/`. El portal conserva y mejora el demo de roles **Administrador**, **Mesero**, **Cocinero** y **Delivery**. El rol Delivery ve las entregas asignadas que están listas, puede marcar **En camino**, confirmar **Entregado y cobrado** y reportar una incidencia. El acceso con `demo123` es **solo una simulación en el navegador**: no hay autenticación real, servidor, base de datos ni sincronización con el carrito o WhatsApp. Los cambios del panel se pierden al recargar.

Este repositorio no incluye los documentos académicos del equipo ni la configuración local `.vscode/launch.json` del ZIP original, que contenía una ruta de otra computadora.

## Turno de administración y Supabase

El panel organiza pedidos por etapa, muestra incidencias de cocina y reparto, usa los productos de la carta pública y relaciona cada nuevo cobro con su pedido. El módulo de compras permite recibir insumos contra una orden o registrar una compra directa.

Consulta la [guía para crear Supabase](supabase/README.md) para instalar el esquema, cargar la carta, asignar roles y probar las operaciones. El portal de GitHub Pages usa datos de demostración en la pestaña hasta integrar Supabase Auth y las operaciones de la base.
