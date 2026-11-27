# Burger's G&M: carta y prototipo del equipo

Sitio estático para explorar la carta, armar un carrito de delivery y abrir un mensaje de pedido dirigido al WhatsApp de Burger's G&M. Incluye el panel de roles del ZIP original como **prototipo académico**.

## Ejecutar

Desde esta carpeta:

```bash
python -m http.server 8000
```

Abrir `http://localhost:8000/` para la carta pública y `http://localhost:8000/panel.html` para el panel de demostración. No hay dependencias que instalar. Para comprobar la lógica del carrito: `npm test`.

## Flujo de pedido

1. El cliente filtra la carta y agrega productos al carrito.
2. Ingresa nombre, celular, dirección, referencia opcional, forma de pago e indicaciones.
3. El botón **Enviar pedido por WhatsApp** abre un chat con el número de pedidos **931 652 410** y el texto precargado. El cliente debe revisar y enviar el mensaje en WhatsApp; el sitio no lo envía automáticamente.

El carrito se conserva en el almacenamiento local del navegador. Los datos personales del formulario no se guardan. El subtotal es **referencial**: el costo de delivery, la disponibilidad y el precio final los confirma el local. La promoción 2×1 de martes y jueves se presenta para consulta; no se calcula un descuento automático.

## Datos y fuentes

- El número de pedidos, el número opcional y la promoción se transcribieron de la imagen proporcionada por el usuario.
- Productos y precios referenciales: [carta de Burger's G&M en Rappi](https://www.rappi.com.pe/restaurantes/100952-burgers-gym). La foto antigua compartida muestra otros importes. Antes de usar el sitio para ventas reales, el negocio debe confirmar y actualizar `assets/js/catalog.js`.
- La organización de categorías y el carrito se inspiraron en las experiencias de [Bembos](https://www.bembos.com.pe/menu), [Al Paso](https://prueba.polloyhamburguesa.com/) y [Big Jack](https://bigjack.vercel.app/). La carta, el código y el diseño de este repositorio son propios.
- El enlace de pedido sigue el [formato oficial de WhatsApp](https://faq.whatsapp.com/5913398998672934/) `wa.me/<número>?text=<mensaje codificado>`.
- El logo fue entregado por el usuario y está en `assets/images/logo-burgers-gm.png`.

## Alcance del panel

`panel.html` conserva y mejora el demo de roles **Administrador**, **Mesero**, **Cocinero** y **Delivery**. El rol Delivery ve las entregas asignadas que están listas, puede marcar **En camino**, confirmar **Entregado y cobrado** y reportar una incidencia. El acceso con `demo123` es **solo una simulación en el navegador**: no hay autenticación real, servidor, base de datos ni sincronización con el carrito o WhatsApp. Los cambios del panel se pierden al recargar.

Este repositorio no incluye los documentos académicos del equipo ni la configuración local `.vscode/launch.json` del ZIP original, que contenía una ruta de otra computadora.
