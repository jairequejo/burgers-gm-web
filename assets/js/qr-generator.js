import qrcode from "../vendor/qrcodegen.js";

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function buildTableMenuUrl(tableNumber, baseOriginUrl) {
  const table = Number.parseInt(tableNumber, 10);
  if (!Number.isInteger(table) || table < 1 || table > 50) {
    throw new Error("Número de mesa inválido (1 a 50).");
  }
  const fallbackOrigin = typeof window !== "undefined" && window.location
    ? window.location.href
    : "http://localhost:8000/";
  const parsed = new URL(baseOriginUrl || fallbackOrigin);
  let path = parsed.pathname;
  path = path.replace(/\/(index\.html|panel\.html)$/i, "/");
  path = path.replace(/\/(equipo|mesa)(\/.*)?$/i, "/");
  if (!path.endsWith("/")) path += "/";
  const url = new URL(parsed.origin + path + "mesa/");
  url.searchParams.set("m", String(table));
  return url.toString();
}

export function generateQrMatrix(text) {
  const payload = String(text ?? "");
  if (!payload) {
    throw new Error("El contenido del QR no puede estar vacío.");
  }
  if (qrcode.stringToBytesFuncs?.["UTF-8"]) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  }
  const qr = qrcode(0, "M");
  qr.addData(payload);
  qr.make();
  const size = qr.getModuleCount();
  const modules = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => qr.isDark(row, col))
  );
  return { size, modules };
}

export function renderQrSvg(
  text,
  { size = 240, margin = 2, dark = "#231714", light = "#ffffff" } = {}
) {
  const { size: matrixSize, modules } = generateQrMatrix(text);
  const safeMargin = Math.max(0, Number.isFinite(margin) ? Math.floor(margin) : 2);
  const total = matrixSize + safeMargin * 2;
  const commands = [];
  for (let row = 0; row < matrixSize; row += 1) {
    for (let col = 0; col < matrixSize; col += 1) {
      if (modules[row][col]) {
        commands.push(`M${col + safeMargin} ${row + safeMargin}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="Código QR" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${escapeXml(light)}"/><path d="${commands.join("")}" fill="${escapeXml(dark)}"/></svg>`;
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === "undefined") {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function renderTableQrCardDataUrl({ tableNumber, url, logoSrc } = {}) {
  const table = Number.parseInt(tableNumber, 10);
  if (!Number.isInteger(table) || table < 1 || table > 50) {
    throw new Error("Número de mesa inválido (1 a 50).");
  }
  const targetUrl = url || buildTableMenuUrl(table);
  const { size: matrixSize, modules } = generateQrMatrix(targetUrl);

  const width = 900;
  const height = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Fondo crema cálido y marco exterior
  ctx.fillStyle = "#fffcf5";
  ctx.fillRect(0, 0, width, height);

  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 36);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#e8d5c4";
  ctx.stroke();

  // Cabecera espresso
  ctx.save();
  drawRoundedRect(ctx, 28, 28, width - 56, 236, 36);
  ctx.clip();
  ctx.fillStyle = "#231714";
  ctx.fillRect(28, 28, width - 56, 236);
  ctx.fillStyle = "#f5a623";
  ctx.fillRect(28, 254, width - 56, 10);
  ctx.restore();

  // Logo opcional en cabecera
  const logo = await loadImage(logoSrc);
  const titleX = logo ? 245 : width / 2;
  ctx.textBaseline = "middle";
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, 84, 72, 132, 132, 26);
    ctx.clip();
    ctx.drawImage(logo, 84, 72, 132, 132);
    ctx.restore();
    ctx.textAlign = "left";
  } else {
    ctx.textAlign = "center";
  }

  ctx.fillStyle = "#fffcf5";
  ctx.font = "800 50px 'Barlow Condensed', system-ui, -apple-system, sans-serif";
  ctx.fillText("BURGER'S G&M", titleX, 118);
  ctx.fillStyle = "#f5a623";
  ctx.font = "700 28px 'Manrope', system-ui, -apple-system, sans-serif";
  ctx.fillText("CARTA DIGITAL EN SALÓN", titleX, 174);

  // Badge MESA XX
  const tableLabel = `MESA ${String(table).padStart(2, "0")}`;
  const pillW = 340;
  const pillH = 82;
  const pillX = (width - pillW) / 2;
  const pillY = 304;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 41);
  ctx.fillStyle = "#c8232c";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "800 44px 'Barlow Condensed', system-ui, -apple-system, sans-serif";
  ctx.fillText(tableLabel, width / 2, pillY + pillH / 2 + 2);

  // Marco del QR
  const qrBoxSize = 576;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 420;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#231714";
  ctx.stroke();

  // Módulos del QR centrados y alineados a píxeles enteros
  const quietZone = 2;
  const totalModules = matrixSize + quietZone * 2;
  const innerSize = qrBoxSize - 48;
  const modulePx = Math.floor(innerSize / totalModules);
  const renderedSize = modulePx * totalModules;
  const originX = Math.floor(qrBoxX + (qrBoxSize - renderedSize) / 2);
  const originY = Math.floor(qrBoxY + (qrBoxSize - renderedSize) / 2);

  ctx.fillStyle = "#231714";
  for (let row = 0; row < matrixSize; row += 1) {
    for (let col = 0; col < matrixSize; col += 1) {
      if (modules[row][col]) {
        ctx.fillRect(
          originX + (col + quietZone) * modulePx,
          originY + (row + quietZone) * modulePx,
          modulePx,
          modulePx
        );
      }
    }
  }

  // Texto inferior
  ctx.fillStyle = "#231714";
  ctx.textAlign = "center";
  ctx.font = "700 32px 'Manrope', system-ui, -apple-system, sans-serif";
  ctx.fillText("Escanea para ver la carta y", width / 2, 1044);
  ctx.fillText("pedir desde tu mesa", width / 2, 1086);

  ctx.fillStyle = "#7c5c4e";
  ctx.font = "600 22px 'Manrope', system-ui, -apple-system, sans-serif";
  ctx.fillText("Burger's G&M · Cajamarca", width / 2, 1138);

  return canvas.toDataURL("image/png");
}
