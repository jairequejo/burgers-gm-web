# Imágenes de Burger's G&M

La portada alterna tres imágenes ilustrativas optimizadas. La galería incluye la fotografía real de hamburguesas entregada por el usuario (`hero-burgers-real.png`). `local-burgers-gm.png`, `local-2.png` y `local-3.png` muestran el local. El logo original está en `logo-burgers-gm.png`.

Las imágenes de productos de la carta son ilustraciones generadas con IA. La carpeta `web/` incluye sus versiones WebP y las versiones optimizadas de las fotos del local y del logo. La carta usa 88 imágenes para 90 opciones. Cada receta y presentación tiene su imagen. Los dos precios de papas extras comparten una foto y los dos precios de chaufa extra también, porque la carta impresa no especifica tamaños.

## Sustituir una imagen por una foto real

1. Guarda la foto en `assets/images/web/` con un nombre descriptivo, preferiblemente cuadrada y optimizada para web.
2. En `assets/js/catalog.js`, añade la ruta como quinto dato de la fila del producto. Esa ruta tiene prioridad sobre la imagen ilustrativa. Ejemplo:

```js
["Hamburguesas", "Hamburguesa clásica", 7.90, "Hamburguesa, lechuga, tomate y papas fritas o al hilo.", "assets/images/web/clasica-real.webp"]
```

3. Comprueba que la fotografía coincida con el producto y que el negocio autorice su publicación. Si reemplazas todas las imágenes generadas, actualiza también el aviso de la carta y el README principal.

Las fuentes originales de los precios y descripciones están en `assets/references/`.
