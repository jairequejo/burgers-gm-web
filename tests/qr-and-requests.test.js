import test from "node:test";
import assert from "node:assert/strict";
import { categories } from "../assets/js/catalog.js";
import { CATEGORY_META, getCategoryMeta } from "../assets/js/category-icons.js";
import { PUBLIC_CONFIG_CACHE_KEY, readCachedPublicConfig } from "../assets/js/database.js";
import { buildTableMenuUrl, generateQrMatrix, renderQrSvg } from "../assets/js/qr-generator.js";

function assertFinderPattern(modules, startRow, startCol) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const expected =
        r === 0 || r === 6 || c === 0 || c === 6 ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      assert.equal(
        modules[startRow + r][startCol + c],
        expected,
        `Finder mismatch at (${startRow + r}, ${startCol + c})`
      );
    }
  }
}

test("buildTableMenuUrl resuelve rutas de GitHub Pages y localhost", () => {
  assert.equal(
    buildTableMenuUrl(1, "https://jairequejo.github.io/burgers-gm-web/"),
    "https://jairequejo.github.io/burgers-gm-web/mesa/?m=1"
  );
  assert.equal(
    buildTableMenuUrl(7, "https://jairequejo.github.io/burgers-gm-web/equipo/"),
    "https://jairequejo.github.io/burgers-gm-web/mesa/?m=7"
  );
  assert.equal(
    buildTableMenuUrl(12, "https://jairequejo.github.io/burgers-gm-web/equipo/index.html"),
    "https://jairequejo.github.io/burgers-gm-web/mesa/?m=12"
  );
  assert.equal(
    buildTableMenuUrl(4, "https://jairequejo.github.io/burgers-gm-web/mesa/?m=2"),
    "https://jairequejo.github.io/burgers-gm-web/mesa/?m=4"
  );
  assert.equal(
    buildTableMenuUrl(3, "http://localhost:8000/"),
    "http://localhost:8000/mesa/?m=3"
  );
  assert.equal(
    buildTableMenuUrl(9, "http://localhost:8000/equipo/"),
    "http://localhost:8000/mesa/?m=9"
  );
  assert.throws(() => buildTableMenuUrl(0, "http://localhost:8000/"));
  assert.throws(() => buildTableMenuUrl(51, "http://localhost:8000/"));
});

test("generateQrMatrix genera matriz cuadrada válida con los 3 patrones finder ISO/IEC 18004", () => {
  const url = "https://jairequejo.github.io/burgers-gm-web/mesa/?m=5";
  const { size, modules } = generateQrMatrix(url);

  assert.ok(size >= 21);
  assert.equal((size - 17) % 4, 0);
  assert.equal(modules.length, size);
  for (const row of modules) {
    assert.equal(row.length, size);
    assert.ok(row.every((cell) => typeof cell === "boolean"));
  }

  assertFinderPattern(modules, 0, 0);
  assertFinderPattern(modules, 0, size - 7);
  assertFinderPattern(modules, size - 7, 0);
  assert.throws(() => generateQrMatrix(""));
});

test("renderQrSvg produce un SVG escaneable con dimensiones, margen y colores", () => {
  const { size: matrixSize } = generateQrMatrix("https://jairequejo.github.io/burgers-gm-web/mesa/?m=2");
  const svg = renderQrSvg("https://jairequejo.github.io/burgers-gm-web/mesa/?m=2", {
    size: 280,
    margin: 3,
    dark: "#111111",
    light: "#fffcf5"
  });
  const expectedViewBox = `0 0 ${matrixSize + 6} ${matrixSize + 6}`;

  assert.match(svg, /^<svg\b[^>]*>.*<\/svg>$/);
  assert.ok(svg.includes(`viewBox="${expectedViewBox}"`));
  assert.ok(svg.includes('width="280" height="280"'));
  assert.ok(svg.includes('fill="#fffcf5"'));
  assert.ok(svg.includes('fill="#111111"'));
  assert.ok(svg.includes("<path d=\"M"));
});

test("getCategoryMeta cubre las 12 categorías del catálogo, Todas y fallback seguro", () => {
  for (const category of categories) {
    assert.ok(Object.hasOwn(CATEGORY_META, category), `Falta categoría ${category}`);
    const meta = getCategoryMeta(category);
    assert.ok(meta.color && meta.accent && meta.tagline);
    assert.ok(meta.iconSvg.includes('viewBox="0 0 48 48"'));
    assert.doesNotMatch(meta.iconSvg, /<script|on[a-z]+=/i);
  }
  const fallback = getCategoryMeta("Categoría inventada");
  assert.ok(fallback.color && fallback.accent && fallback.tagline);
  assert.ok(fallback.iconSvg.includes('viewBox="0 0 48 48"'));
});

test("readCachedPublicConfig retorna valores por defecto y normaliza tableCount", () => {
  const originalLocalStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val))
  };

  try {
    assert.deepEqual(readCachedPublicConfig(), { showAccessibility: false, tableCount: 10 });

    store.set(PUBLIC_CONFIG_CACHE_KEY, JSON.stringify({ showAccessibility: true, tableCount: 18 }));
    assert.deepEqual(readCachedPublicConfig(), { showAccessibility: true, tableCount: 18 });

    store.set(PUBLIC_CONFIG_CACHE_KEY, JSON.stringify({ showAccessibility: true, tableCount: 99 }));
    assert.deepEqual(readCachedPublicConfig(), { showAccessibility: true, tableCount: 10 });

    store.set(PUBLIC_CONFIG_CACHE_KEY, "{invalid-json");
    assert.deepEqual(readCachedPublicConfig(), { showAccessibility: false, tableCount: 10 });
  } finally {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
  }
});
