// Carta fotografiada de Burger's G&M. Confirma precios y disponibilidad con el local.
// Los precios ilegibles o ausentes en la foto se representan con null.
export const ORDER_PHONE = "51931652410";

const rows = [
  // Hamburguesas: lechuga, tomate y papas fritas o al hilo en todas las opciones.
  ["Hamburguesas", "Hamburguesa clásica", 7.90, "Hamburguesa, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa urbana", 9.50, "Hamburguesa, huevo, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa cheese", 10.50, "Hamburguesa, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Choriburguer", 10.90, "Hamburguesa, chorizo, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa a lo pobre", 11.50, "Hamburguesa, huevo, plátano, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa royal", 11.90, "Hamburguesa, huevo, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa americana", 12.50, "Hamburguesa, queso, jamón, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa cajamarquina", 13.90, "Hamburguesa, huevo, jamón, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa extra", 14.50, "Hamburguesa, tocino, queso, huevo, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa suprema", 14.90, "Hamburguesa, tocino, plátano, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa hawaiana", 15.00, "Hamburguesa, piña, jamón, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa mixta", 17.50, "Hamburguesa, chorizo, tocino, huevo, queso, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa salvaje", 23.00, "Hamburguesa, queso, tocino, huevo, jamón, chorizo, piña, lechuga, tomate y papas fritas o al hilo."],
  ["Hamburguesas", "Hamburguesa G&M", 29.90, "Doble hamburguesa, queso, tocino, huevo, plátano, chorizo, piña, lechuga, tomate y papas fritas o al hilo."],

  ["Sándwiches", "Pan con queso", 3.00, "Pan con queso."],
  ["Sándwiches", "Pan con huevo", 3.00, "Pan con huevo."],
  ["Sándwiches", "Choripán", 5.00, "Pan con chorizo."],
  ["Sándwiches", "Jamón con queso", 5.90, "Pan con jamón y queso."],
  ["Sándwiches", "Hot dog con huevo", 5.90, "Pan con hot dog y huevo."],
  ["Sándwiches", "Pollo deshilachado", 7.90, "Sándwich de pollo deshilachado. Ingredientes adicionales por confirmar."],
  ["Filetes de pollo", "Filete de pollo", 9.90, "Con lechuga, tomate y papas fritas o al hilo."],
  ["Filetes de pollo", "Filete de pollo a lo pobre", 13.90, "Con plátano, huevo, lechuga, tomate y papas fritas o al hilo."],
  ["Filetes de pollo", "Filete de pollo royal", 14.00, "Con queso, huevo, lechuga, tomate y papas fritas o al hilo."],
  ["Filetes de pollo", "Filete de pollo hawaiano", 16.90, "Con piña, jamón, queso, huevo, lechuga, tomate y papas fritas o al hilo."],

  // Dos precios de papas y chaufa: la carta no distingue los tamaños.
  ["Extras", "Huevo", 2.00, "Extra para agregar a tu pedido."],
  ["Extras", "Plátano", 2.50, "Extra para agregar a tu pedido."],
  ["Extras", "Jamón", 2.50, "Extra para agregar a tu pedido."],
  ["Extras", "Queso", 3.00, "Extra para agregar a tu pedido."],
  ["Extras", "Tocino", 3.00, "Extra para agregar a tu pedido."],
  ["Extras", "Papas (opción de S/ 5.00)", 5.00, "Presentación por confirmar con el local."],
  ["Extras", "Papas (opción de S/ 10.00)", 10.00, "Presentación por confirmar con el local."],
  ["Extras", "Hot dog", 3.00, "Extra para agregar a tu pedido."],
  ["Extras", "Chorizo", 3.50, "Extra para agregar a tu pedido."],
  ["Extras", "Piña", 3.00, "Extra para agregar a tu pedido."],
  ["Extras", "Carne", 6.00, "Extra para agregar a tu pedido."],
  ["Extras", "Filete", 6.90, "Extra para agregar a tu pedido."],
  ["Extras", "Chaufa (opción de S/ 5.00)", 5.00, "Presentación por confirmar con el local."],
  ["Extras", "Chaufa (opción de S/ 10.00)", 10.00, "Presentación por confirmar con el local."],

  ["Pollo broaster", "Broaster con papas fritas", 9.00, "Pollo broaster con papas fritas."],
  ["Pollo broaster", "Broaster con chaufa", 9.00, "Pollo broaster con arroz chaufa."],
  ["Pollo broaster", "Broaster con chaufa y papas", 12.00, "Pollo broaster con chaufa y papas fritas."],
  ["Chaufa", "Chaufa de pollo", 9.00, "Arroz chaufa de pollo."],
  ["Chaufa", "Chaufa de pollo con hot dog", 11.00, "Arroz chaufa de pollo con hot dog."],
  ["Chaufa", "Chaufa de pollo con chorizo", 12.00, "Arroz chaufa de pollo con chorizo."],
  ["Chaufa", "Chaufa a lo pobre", 14.00, "Con huevo y plátano."],
  ["Chaufa", "Chaufa de pollo con chorizo y hot dog", 16.00, "Arroz chaufa de pollo con chorizo y hot dog."],

  ["Salchipapas", "Salchipapa clásica", 7.50, "Hot dog y ensalada."],
  ["Salchipapas", "Choripapa", 10.00, "Chorizo y ensalada."],
  ["Salchipapas", "Chorihuevo", 11.90, "Chorizo, huevo y ensalada."],
  ["Salchipapas", "Salchipapa a lo pobre", 11.50, "Huevo, plátano y ensalada."],
  ["Salchipapas", "Ranchera", 12.00, "Huevo, tocino y ensalada."],
  ["Salchipapas", "Salchipollo", 14.90, "Filete de pollo, hot dog y ensalada."],
  ["Salchipapas", "Salchipapa especial", 19.90, "Filete de pollo, chorizo, hot dog, huevo, tocino y ensalada."],
  ["Alitas", "Alitas BBQ (4 piezas)", 12.50, "Cuatro piezas con papas y ensalada."],
  ["Alitas", "Alitas de maracuyá (4 piezas)", 12.50, "Cuatro piezas con papas y ensalada."],
  ["Alitas", "Alitas picantes (4 piezas)", 12.50, "Cuatro piezas con papas y ensalada."],
  ["Ensaladas de frutas", "Ensalada de frutas simple", 8.00, "Ensalada de frutas simple."],
  ["Ensaladas de frutas", "Ensalada de frutas especial", null, "Precio ilegible en la carta. Solicita cotización al local."],

  ["Bebidas", "Chicha morada (vaso)", 3.00, "Chicha morada servida en vaso."],
  ["Bebidas", "Chicha morada (1/2 jarra)", 6.00, "Media jarra de chicha morada."],
  ["Bebidas", "Chicha morada (1 jarra)", 12.00, "Una jarra de chicha morada."],
  ["Bebidas", "Limonada (1/2 jarra)", 5.00, "Media jarra de limonada."],
  ["Bebidas", "Limonada (1 jarra)", 10.00, "Una jarra de limonada."],
  ["Bebidas", "Maracuyá (1/2 jarra)", 6.00, "Media jarra de refresco de maracuyá."],
  ["Bebidas", "Maracuyá (1 jarra)", 12.00, "Una jarra de refresco de maracuyá."],
  ["Bebidas", "Té", 2.50, "Bebida caliente."],
  ["Bebidas", "Anís", 2.50, "Bebida caliente."],
  ["Bebidas", "Manzanilla", 2.50, "Bebida caliente."],
  ["Bebidas", "Hierba luisa", 2.50, "Bebida caliente."],
  ["Bebidas", "Gaseosas", null, "Consulta marca, tamaño y precio con el local."],
  ["Bebidas", "Agua", null, "Consulta tamaño y precio con el local."],
  ["Bebidas", "Cerveza", null, "Consulta marca, tamaño y precio con el local."],

  ["Jugos", "Jugo de naranja", 5.00, "Jugo de naranja."],
  ["Jugos", "Jugo de papaya", 5.00, "Jugo de papaya."],
  ["Jugos", "Jugo de piña", 5.00, "Jugo de piña."],
  ["Jugos", "Jugo de sandía", 6.00, "Jugo de sandía."],
  ["Jugos", "Jugo de tuna", 6.50, "Jugo de tuna."],
  ["Jugos", "Jugo surtido", 7.50, "Jugo surtido."],
  ["Jugos", "Jugo de fresa", 8.00, "Jugo de fresa."],
  ["Jugos", "Jugo de arándano", 8.00, "Jugo de arándano."],
  ["Jugos", "Jugo de frambuesa", 8.50, "Jugo de frambuesa."],

  ["Batidos", "Batido de papaya con leche", 8.00, "Batido de papaya con leche."],
  ["Batidos", "Batido de plátano con leche", 8.00, "Batido de plátano con leche."],
  ["Batidos", "Batido de fresa con leche", 9.90, "Batido de fresa con leche."],
  ["Batidos", "Batido de guanábana con leche", 10.50, "Batido de guanábana con leche."],
  ["Batidos", "Batido de arándano con leche", 10.50, "Batido de arándano con leche."],
  ["Batidos", "Batido de mango con leche", 11.00, "Batido de mango con leche."],
  ["Batidos", "Batido de lúcuma con leche", 10.90, "Batido de lúcuma con leche."],
  ["Batidos", "Batido especial", 11.50, "Ingredientes por confirmar con el local."],
  ["Batidos", "Ponche", 14.50, "Ingredientes por confirmar con el local."]
];

const slug = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Las imágenes generadas son ilustrativas. Las hamburguesas tienen variantes propias;
// los demás artículos comparten una imagen de su familia hasta contar con fotos reales.
const burgerPhotos = Object.freeze({
  "Hamburguesa clásica": "hamburguesa-clasica.webp",
  "Hamburguesa urbana": "hamburguesa-urbana.webp",
  "Hamburguesa cheese": "hamburguesa-cheese.webp",
  "Choriburguer": "hamburguesa-choriburguer.webp",
  "Hamburguesa a lo pobre": "hamburguesa-a-lo-pobre.webp",
  "Hamburguesa royal": "hamburguesa-royal.webp",
  "Hamburguesa americana": "hamburguesa-americana.webp",
  "Hamburguesa cajamarquina": "hamburguesa-cajamarquina.webp",
  "Hamburguesa extra": "hamburguesa-extra.webp",
  "Hamburguesa suprema": "hamburguesa-suprema.webp",
  "Hamburguesa hawaiana": "hamburguesa-hawaiana.webp",
  "Hamburguesa mixta": "hamburguesa-mixta.webp",
  "Hamburguesa salvaje": "hamburguesa-salvaje.webp",
  "Hamburguesa G&M": "hamburguesa-gm.webp"
});
const familyPhotos = Object.freeze({
  "Salchipapas": "salchipapa.webp",
  "Pollo broaster": "broaster.webp",
  "Chaufa": "chaufa.webp",
  "Alitas": "alitas-bbq.webp",
  "Sándwiches": "sandwich-pollo.webp",
  "Filetes de pollo": "filete-pollo.webp",
  "Ensaladas de frutas": "ensalada-frutas.webp",
  "Bebidas": "bebidas-variadas.webp",
  "Jugos": "jugos-variados.webp",
  "Batidos": "batidos-variados.webp",
  "Extras": "extras-variados.webp"
});
const illustrativePhoto = (category, name) => {
  if (category === "Bebidas" && name.startsWith("Chicha morada")) return "assets/images/web/chicha.webp";
  const file = category === "Hamburguesas" ? burgerPhotos[name] : familyPhotos[category];
  return file ? `assets/images/web/${file}` : null;
};

export const catalog = Object.freeze(rows.map(([category, name, price, description, image]) => Object.freeze({
  id: `${slug(category)}-${slug(name)}`,
  category,
  name,
  price,
  description,
  image: image || illustrativePhoto(category, name)
})));

export const categories = Object.freeze([
  "Todas", "Hamburguesas", "Salchipapas", "Pollo broaster", "Chaufa", "Alitas",
  "Sándwiches", "Filetes de pollo", "Ensaladas de frutas", "Bebidas", "Jugos", "Batidos", "Extras"
]);
