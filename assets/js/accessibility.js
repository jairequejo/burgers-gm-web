const STORAGE_KEY = "burgers_gm_a11y_v11";
const ROOT_ID = "bgm-a11y-root";
const STYLES_ID = "bgm-a11y-styles";
const TOGGLE_ID = "bgm-a11y-toggle";
const PANEL_ID = "bgm-a11y-panel";
const FAB_SIZE = 48;

const LEVELS = {
  contrast: [
    { label: "Contraste +", cssClass: null },
    { label: "Invertir colores", cssClass: "bgm-a11y-contrast-invert" },
    { label: "Contraste oscuro", cssClass: "bgm-a11y-contrast-dark" },
    { label: "Contraste claro", cssClass: "bgm-a11y-contrast-light" }
  ],
  highlightLinks: [
    { label: "Resaltar enlaces", cssClass: null },
    { label: "Resaltar enlaces", cssClass: "bgm-a11y-links-1" },
    { label: "Resaltar enlaces +", cssClass: "bgm-a11y-links-2" }
  ],
  textScale: [
    { label: "Agrandar texto", cssClass: null },
    { label: "Agrandar texto (125%)", cssClass: "bgm-a11y-scale-1" },
    { label: "Agrandar texto (150%)", cssClass: "bgm-a11y-scale-2" },
    { label: "Agrandar texto (175%)", cssClass: "bgm-a11y-scale-3" }
  ],
  textSpacing: [
    { label: "Espaciado de texto", cssClass: null },
    { label: "Espaciado moderado", cssClass: "bgm-a11y-spacing-1" },
    { label: "Espaciado amplio", cssClass: "bgm-a11y-spacing-2" },
    { label: "Espaciado extra", cssClass: "bgm-a11y-spacing-3" }
  ],
  stopAnimations: [
    { label: "Detener animaciones", cssClass: null },
    { label: "Detener animaciones", cssClass: "bgm-a11y-no-anim" }
  ],
  hideImages: [
    { label: "Ocultar imágenes", cssClass: null },
    { label: "Ocultar imágenes", cssClass: "bgm-a11y-hide-img" }
  ],
  dyslexiaFont: [
    { label: "Fuente legible", cssClass: null },
    { label: "Lectura amigable", cssClass: "bgm-a11y-dyslexia-1" },
    { label: "Lectura amigable +", cssClass: "bgm-a11y-dyslexia-2" }
  ],
  bigCursor: [
    { label: "Cursor", cssClass: null },
    { label: "Cursor grande", cssClass: "bgm-a11y-cursor-1" },
    { label: "Gran cursor", cssClass: "bgm-a11y-cursor-2" },
    { label: "Máscara de lectura", cssClass: "bgm-a11y-cursor-3" },
    { label: "Guía de lectura", cssClass: "bgm-a11y-cursor-4" }
  ],
  lineHeight: [
    { label: "Altura de la línea", cssClass: null },
    { label: "Altura de la línea (1.5x)", cssClass: "bgm-a11y-lh-1" },
    { label: "Altura de la línea (1.75x)", cssClass: "bgm-a11y-lh-2" },
    { label: "Altura de la línea (2x)", cssClass: "bgm-a11y-lh-3" }
  ],
  alignedText: [
    { label: "Texto alineado", cssClass: null },
    { label: "Alinear a la izquierda", cssClass: "bgm-a11y-align-left" },
    { label: "Alinear al centro", cssClass: "bgm-a11y-align-center" },
    { label: "Alinear a la derecha", cssClass: "bgm-a11y-align-right" }
  ],
  saturation: [
    { label: "Saturación", cssClass: null },
    { label: "Baja saturación", cssClass: "bgm-a11y-sat-low" },
    { label: "Alta saturación", cssClass: "bgm-a11y-sat-high" },
    { label: "Escala de grises", cssClass: "bgm-a11y-sat-gray" }
  ]
};

const TILES_META = [
  { key: "contrast", icon: "C" },
  { key: "highlightLinks", icon: "L" },
  { key: "textScale", icon: "TT" },
  { key: "textSpacing", icon: "S" },
  { key: "stopAnimations", icon: "||" },
  { key: "hideImages", icon: "IMG" },
  { key: "dyslexiaFont", icon: "Aa" },
  { key: "bigCursor", icon: "^" },
  { key: "lineHeight", icon: "H" },
  { key: "alignedText", icon: "=" },
  { key: "saturation", icon: "SAT" }
];

const CHEF_HAT_SVG =
  '<svg width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
  '<path d="M10.2 9.2C10.2 7.2 11.8 5.6 13.8 5.6c.8 0 1.6.3 2.2.8.5-1.2 1.7-2 3.1-2 1.9 0 3.4 1.5 3.4 3.4 0 .6-.1 1.1-.4 1.6 1.3.4 2.2 1.6 2.2 3.1 0 1.6-1.2 2.9-2.8 3.1v.9h-11v-.9c-1.5-.3-2.5-1.6-2.5-3.1 0-1.3.8-2.4 2-2.8v-.4z" fill="#fffbeb" stroke="#291b17" stroke-width="1.4" stroke-linejoin="round"/>' +
  '<rect x="11.4" y="14.4" width="11.2" height="2.3" rx="1" fill="#dc2626"/>' +
  '<circle cx="17" cy="19.6" r="2.2" fill="#fbbf24"/>' +
  '<path d="M7.5 23h19v2.3h-7.4v8.2h-2.3v-5.4h-1.1v5.4h-2.3v-8.2H7.5z" fill="#fffbeb"/>' +
  "</svg>";

const defaultLevels = Object.fromEntries(Object.keys(LEVELS).map((key) => [key, 0]));

const state = {
  open: false,
  largeWidget: false,
  levels: { ...defaultLevels },
  pos: null
};

let lastMouseY = 300;
let listenersBound = false;
let escapeHandler = null;
let mouseMoveHandler = null;
let resizeHandler = null;

function loadState() {
  if (typeof localStorage === "undefined") return;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.largeWidget = Boolean(saved.largeWidget);
    state.pos = saved.pos && typeof saved.pos.left === "number" && typeof saved.pos.top === "number" ? saved.pos : null;
    if (saved.levels && typeof saved.levels === "object") {
      for (const key of Object.keys(defaultLevels)) {
        if (typeof saved.levels[key] === "number" && saved.levels[key] >= 0 && saved.levels[key] < LEVELS[key].length) {
          state.levels[key] = saved.levels[key];
        }
      }
    }
  } catch {
    // Ignora almacenamiento bloqueado o corrupto.
  }
}

function saveState() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      largeWidget: state.largeWidget,
      levels: state.levels,
      pos: state.pos
    }));
  } catch {
    // Ignora almacenamiento bloqueado.
  }
}

function clearA11yClasses() {
  if (typeof document === "undefined") return;
  for (const el of [document.documentElement, document.body]) {
    if (!el || !el.classList) continue;
    const classes = [...el.classList];
    for (const cls of classes) {
      if (cls.startsWith("bgm-a11y-")) el.classList.remove(cls);
    }
  }
}

function injectStyles() {
  if (document.getElementById(STYLES_ID) || !document.head) return;
  const style = document.createElement("style");
  style.id = STYLES_ID;
  style.textContent = [
    ".bgm-a11y-fab{position:fixed!important;left:16px;bottom:16px;z-index:2147483640!important;width:48px;height:48px;border-radius:50%;border:2px solid #fbbf24;outline:2px solid #b91c1c;background:linear-gradient(155deg,#3a2219,#24140e);color:#fffbeb;box-shadow:0 8px 20px rgba(41,27,23,.38);display:flex!important;align-items:center;justify-content:center;cursor:grab;user-select:none;touch-action:none;padding:0;opacity:1!important;visibility:visible!important;transition:transform .15s ease}",
    ".bgm-a11y-fab:hover{transform:scale(1.06)}",
    ".bgm-a11y-fab.is-dragging{cursor:grabbing;transform:scale(1.08)}",
    "@media (max-width:680px){.bgm-a11y-fab{left:14px;bottom:calc(84px + env(safe-area-inset-bottom))}}",
    ".bgm-a11y-panel{position:fixed!important;top:16px;left:16px;bottom:16px;width:352px;max-width:calc(100vw - 32px);z-index:2147483645!important;background:#f8f1e5;color:#291b17;border:1.5px solid #e6d6c1;border-radius:18px;box-shadow:0 18px 42px rgba(41,27,23,.32);display:none;flex-direction:column;overflow:hidden;font-family:\"Manrope\",system-ui,-apple-system,sans-serif}",
    ".bgm-a11y-panel.is-open{display:flex!important}",
    ".bgm-a11y-panel.is-large{width:416px}",
    ".bgm-a11y-header{background:linear-gradient(135deg,#291b17,#3d241c);color:#fffbeb;padding:14px 16px;border-bottom:2px solid #b91c1c;display:flex;align-items:center;justify-content:space-between;gap:10px}",
    ".bgm-a11y-title{font-weight:700;font-size:.96rem;margin:0;color:#fffbeb}",
    ".bgm-a11y-subtitle{display:block;font-size:.75rem;color:#fbbf24;margin-top:2px;font-weight:600}",
    ".bgm-a11y-close{width:34px;height:34px;border-radius:50%;border:1px solid rgba(251,191,36,.45);background:#b91c1c;color:#fffbeb;font-size:1.35rem;font-weight:700;line-height:1;padding:0;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer}",
    ".bgm-a11y-body{padding:14px;overflow-y:auto;flex:1}",
    ".bgm-a11y-switch-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-bottom:12px;background:#fffdf9;border:1px solid #e6d6c1;border-radius:12px;font-weight:600;font-size:.88rem;color:#291b17}",
    ".bgm-a11y-toggle{width:46px;height:25px;border-radius:999px;border:none;background:#d6c5b0;position:relative;cursor:pointer;flex-shrink:0}",
    ".bgm-a11y-toggle::after{content:'';position:absolute;top:3px;left:3px;width:19px;height:19px;border-radius:50%;background:#fffdf9;transition:transform .15s ease}",
    ".bgm-a11y-toggle[aria-pressed='true']{background:#b91c1c}",
    ".bgm-a11y-toggle[aria-pressed='true']::after{transform:translateX(21px)}",
    ".bgm-a11y-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
    ".bgm-a11y-tile{position:relative;background:#fffdf9;border:1.5px solid #e6d6c1;border-radius:12px;padding:13px 10px 15px;min-height:102px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;color:#291b17;cursor:pointer}",
    ".bgm-a11y-tile.is-active{border-color:#b91c1c;background:#fef2f2}",
    ".bgm-a11y-check{display:none;position:absolute;top:7px;right:7px;width:18px;height:18px;border-radius:50%;background:#b91c1c;color:#fffbeb;font-size:11px;font-weight:700;align-items:center;justify-content:center}",
    ".bgm-a11y-tile.is-active .bgm-a11y-check{display:flex}",
    ".bgm-a11y-tile-icon{font-size:1.1rem;font-weight:800;color:#b91c1c}",
    ".bgm-a11y-tile-label{font-size:.8rem;line-height:1.25;font-weight:600;color:#291b17}",
    ".bgm-a11y-steps{width:82%;display:grid;gap:4px;margin-top:3px}",
    ".bgm-a11y-step{height:3px;border-radius:999px;background:#e6d6c1}",
    ".bgm-a11y-step.is-filled{background:#b91c1c}",
    ".bgm-a11y-reset{margin-top:12px;width:100%;border:1.5px solid #291b17;border-radius:11px;padding:11px 12px;background:#291b17;color:#fffbeb;font-weight:700;font-size:.85rem;cursor:pointer}",
    "html.bgm-a11y-scale-1{font-size:112.5%}",
    "html.bgm-a11y-scale-2{font-size:125%}",
    "html.bgm-a11y-scale-3{font-size:140%}",
    "html.bgm-a11y-contrast-invert{filter:invert(1) hue-rotate(180deg)!important}",
    "html.bgm-a11y-contrast-invert .bgm-a11y-panel,html.bgm-a11y-contrast-invert .bgm-a11y-fab{filter:invert(1) hue-rotate(180deg)!important}",
    "html.bgm-a11y-contrast-dark,html.bgm-a11y-contrast-dark body,html.bgm-a11y-contrast-dark body :not(#bgm-a11y-root):not(#bgm-a11y-root *){background-color:#090b10!important;color:#f8fafc!important;border-color:#52525b!important}",
    "html.bgm-a11y-contrast-light,html.bgm-a11y-contrast-light body,html.bgm-a11y-contrast-light body :not(#bgm-a11y-root):not(#bgm-a11y-root *){background-color:#ffffff!important;color:#111827!important;border-color:#cbd5e1!important}",
    "body.bgm-a11y-links-1 a:not(#bgm-a11y-root a){text-decoration:underline!important;outline:2px solid #f59e0b!important}",
    "body.bgm-a11y-links-2 a:not(#bgm-a11y-root a){text-decoration:underline!important;background-color:#fef08a!important;color:#291b17!important;outline:3px solid #b91c1c!important}",
    "body.bgm-a11y-spacing-1 :not(#bgm-a11y-root):not(#bgm-a11y-root *){letter-spacing:.04em!important;word-spacing:.1em!important}",
    "body.bgm-a11y-spacing-2 :not(#bgm-a11y-root):not(#bgm-a11y-root *){letter-spacing:.08em!important;word-spacing:.2em!important}",
    "body.bgm-a11y-spacing-3 :not(#bgm-a11y-root):not(#bgm-a11y-root *){letter-spacing:.13em!important;word-spacing:.32em!important}",
    "body.bgm-a11y-lh-1 :not(#bgm-a11y-root):not(#bgm-a11y-root *){line-height:1.5!important}",
    "body.bgm-a11y-lh-2 :not(#bgm-a11y-root):not(#bgm-a11y-root *){line-height:1.8!important}",
    "body.bgm-a11y-lh-3 :not(#bgm-a11y-root):not(#bgm-a11y-root *){line-height:2.15!important}",
    "body.bgm-a11y-align-left :not(#bgm-a11y-root):not(#bgm-a11y-root *){text-align:left!important}",
    "body.bgm-a11y-align-center :not(#bgm-a11y-root):not(#bgm-a11y-root *){text-align:center!important}",
    "body.bgm-a11y-align-right :not(#bgm-a11y-root):not(#bgm-a11y-root *){text-align:right!important}",
    "body.bgm-a11y-no-anim *,body.bgm-a11y-no-anim *::before,body.bgm-a11y-no-anim *::after{animation:none!important;transition:none!important}",
    "body.bgm-a11y-hide-img img:not(#bgm-a11y-root *),body.bgm-a11y-hide-img picture:not(#bgm-a11y-root *),body.bgm-a11y-hide-img canvas:not(#bgm-a11y-root *),body.bgm-a11y-hide-img video:not(#bgm-a11y-root *),body.bgm-a11y-hide-img svg:not(#bgm-a11y-root *){display:none!important}",
    "body.bgm-a11y-hide-img :not(#bgm-a11y-root):not(#bgm-a11y-root *){background-image:none!important}",
    "body.bgm-a11y-dyslexia-1 :not(#bgm-a11y-root):not(#bgm-a11y-root *){font-family:\"Manrope\",system-ui,-apple-system,sans-serif!important;letter-spacing:.03em!important;line-height:1.65!important}",
    "body.bgm-a11y-dyslexia-2 :not(#bgm-a11y-root):not(#bgm-a11y-root *){font-family:\"Manrope\",system-ui,-apple-system,sans-serif!important;letter-spacing:.06em!important;word-spacing:.14em!important;line-height:1.85!important}",
    "body.bgm-a11y-cursor-1,body.bgm-a11y-cursor-1 *{cursor:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 24 24'%3E%3Cpath fill='%23291b17' stroke='%23ffffff' stroke-width='1.5' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E\") 4 2,auto!important}",
    "body.bgm-a11y-cursor-2,body.bgm-a11y-cursor-2 *{cursor:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 24 24'%3E%3Cpath fill='%23b91c1c' stroke='%23ffffff' stroke-width='1.6' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E\") 4 2,auto!important}",
    ".bgm-a11y-mask-top,.bgm-a11y-mask-bottom{position:fixed!important;left:0!important;right:0!important;background:rgba(15,23,42,.52)!important;pointer-events:none!important;z-index:2147483632!important;display:none}",
    ".bgm-a11y-mask-top.is-visible,.bgm-a11y-mask-bottom.is-visible{display:block!important}",
    ".bgm-a11y-mask-top{top:0!important;border-bottom:4px solid #1d4ed8!important}",
    ".bgm-a11y-mask-bottom{bottom:0!important;border-top:4px solid #10b981!important}",
    ".bgm-a11y-guide-bar{position:fixed!important;left:0!important;right:0!important;height:12px;background:rgba(251,191,36,.38);border-top:2px solid #b91c1c;border-bottom:2px solid #b91c1c;pointer-events:none!important;z-index:2147483635!important;display:none}",
    ".bgm-a11y-guide-bar.is-visible{display:block!important}",
    "body.bgm-a11y-sat-low :not(#bgm-a11y-root):not(#bgm-a11y-root *){filter:saturate(.75)!important}",
    "body.bgm-a11y-sat-high :not(#bgm-a11y-root):not(#bgm-a11y-root *){filter:saturate(2.1)!important}",
    "body.bgm-a11y-sat-gray :not(#bgm-a11y-root):not(#bgm-a11y-root *){filter:grayscale(100%)!important}"
  ].join("");
  document.head.appendChild(style);
}

function clampPosition(left, top) {
  const pad = 10;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  return {
    left: Math.min(Math.max(pad, left), Math.max(pad, vw - FAB_SIZE - pad)),
    top: Math.min(Math.max(pad, top), Math.max(pad, vh - FAB_SIZE - pad))
  };
}

function applyPosition(fab) {
  if (!fab) return;
  if (state.pos && typeof state.pos.left === "number" && typeof state.pos.top === "number") {
    const clamped = clampPosition(state.pos.left, state.pos.top);
    fab.style.left = `${clamped.left}px`;
    fab.style.top = `${clamped.top}px`;
    fab.style.bottom = "auto";
  } else {
    fab.style.left = "";
    fab.style.top = "";
    fab.style.bottom = "";
  }
}

function updateReadingAids(clientY) {
  if (typeof clientY === "number") lastMouseY = clientY;
  const maskTop = document.getElementById("bgm-a11y-mask-top");
  const maskBottom = document.getElementById("bgm-a11y-mask-bottom");
  const guideBar = document.getElementById("bgm-a11y-guide-bar");
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  const windowHalf = 46;
  const topHeight = Math.max(0, lastMouseY - windowHalf);
  const bottomTop = Math.min(vh, lastMouseY + windowHalf);

  if (maskTop && maskBottom) {
    maskTop.style.height = `${topHeight}px`;
    maskBottom.style.top = `${bottomTop}px`;
    maskBottom.style.height = `${Math.max(0, vh - bottomTop)}px`;
  }
  if (guideBar) {
    guideBar.style.top = `${lastMouseY - 6}px`;
  }
}

function enableDrag(fab) {
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let originLeft = 0;
  let originTop = 0;

  fab.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const rect = fab.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = event.clientX;
    startY = event.clientY;
    originLeft = rect.left;
    originTop = rect.top;
    fab.setPointerCapture?.(event.pointerId);
    fab.classList.add("is-dragging");
  });

  fab.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    const next = clampPosition(originLeft + dx, originTop + dy);
    fab.style.left = `${next.left}px`;
    fab.style.top = `${next.top}px`;
    fab.style.bottom = "auto";
  });

  const finish = (event) => {
    if (!dragging) return;
    dragging = false;
    fab.classList.remove("is-dragging");
    if (fab.hasPointerCapture?.(event.pointerId)) fab.releasePointerCapture(event.pointerId);
    if (moved) {
      const rect = fab.getBoundingClientRect();
      state.pos = clampPosition(rect.left, rect.top);
      saveState();
      fab.dataset.ignoreNextClick = "1";
    }
  };

  fab.addEventListener("pointerup", finish);
  fab.addEventListener("pointercancel", finish);
}

function applyState() {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  const body = document.body;
  const panel = document.getElementById(PANEL_ID);
  const toggleBtn = document.getElementById(TOGGLE_ID);
  if (!panel || !toggleBtn || !body || !html) return;

  applyPosition(toggleBtn);
  const isOpen = Boolean(state.open);
  panel.classList.toggle("is-open", isOpen);
  panel.classList.toggle("is-large", Boolean(state.largeWidget));
  panel.setAttribute("aria-hidden", String(!isOpen));
  toggleBtn.setAttribute("aria-expanded", String(isOpen));

  const largeBtn = document.getElementById("bgm-a11y-large-widget");
  if (largeBtn) largeBtn.setAttribute("aria-pressed", String(Boolean(state.largeWidget)));

  clearA11yClasses();

  for (const key of Object.keys(LEVELS)) {
    const lvl = state.levels[key] || 0;
    const stepObj = LEVELS[key][lvl] || LEVELS[key][0];
    if (stepObj.cssClass) {
      if (key === "textScale" || key === "contrast") html.classList.add(stepObj.cssClass);
      else body.classList.add(stepObj.cssClass);
    }
  }

  const cursorLvl = state.levels.bigCursor || 0;
  const maskTop = document.getElementById("bgm-a11y-mask-top");
  const maskBottom = document.getElementById("bgm-a11y-mask-bottom");
  const guideBar = document.getElementById("bgm-a11y-guide-bar");
  if (maskTop && maskBottom) {
    maskTop.classList.toggle("is-visible", cursorLvl === 3);
    maskBottom.classList.toggle("is-visible", cursorLvl === 3);
  }
  if (guideBar) {
    guideBar.classList.toggle("is-visible", cursorLvl === 4);
  }

  const tiles = panel.querySelectorAll("[data-a11y-key]");
  for (const btn of tiles) {
    const key = btn.getAttribute("data-a11y-key");
    const lvl = state.levels[key] || 0;
    const stepObj = LEVELS[key][lvl] || LEVELS[key][0];
    btn.classList.toggle("is-active", lvl > 0);
    btn.setAttribute("aria-pressed", String(lvl > 0));
    const labelEl = btn.querySelector(".bgm-a11y-tile-label");
    if (labelEl) labelEl.textContent = stepObj.label;
    const bars = btn.querySelectorAll(".bgm-a11y-step");
    for (const bar of bars) {
      bar.classList.toggle("is-filled", Number(bar.getAttribute("data-step-index")) <= lvl);
    }
  }
}

function bindGlobalListeners() {
  if (listenersBound || typeof document === "undefined") return;
  listenersBound = true;

  escapeHandler = (event) => {
    if (event.key === "Escape" && state.open) {
      state.open = false;
      applyState();
      document.getElementById(TOGGLE_ID)?.focus();
    }
  };
  mouseMoveHandler = (event) => {
    const cursorLvl = state.levels.bigCursor || 0;
    if (cursorLvl === 3 || cursorLvl === 4) updateReadingAids(event.clientY);
  };
  resizeHandler = () => {
    if (state.pos) applyPosition(document.getElementById(TOGGLE_ID));
    const cursorLvl = state.levels.bigCursor || 0;
    if (cursorLvl === 3 || cursorLvl === 4) updateReadingAids(lastMouseY);
  };

  document.addEventListener("keydown", escapeHandler);
  document.addEventListener("mousemove", mouseMoveHandler, { passive: true });
  if (typeof window !== "undefined") window.addEventListener("resize", resizeHandler, { passive: true });
}

function unbindGlobalListeners() {
  if (!listenersBound || typeof document === "undefined") return;
  listenersBound = false;
  if (escapeHandler) document.removeEventListener("keydown", escapeHandler);
  if (mouseMoveHandler) document.removeEventListener("mousemove", mouseMoveHandler);
  if (resizeHandler && typeof window !== "undefined") window.removeEventListener("resize", resizeHandler);
  escapeHandler = null;
  mouseMoveHandler = null;
  resizeHandler = null;
}

function buildUI() {
  if (!document.body || document.getElementById(ROOT_ID)) return;

  const root = document.createElement("div");
  root.id = ROOT_ID;

  const toggleBtn = document.createElement("button");
  toggleBtn.id = TOGGLE_ID;
  toggleBtn.type = "button";
  toggleBtn.className = "bgm-a11y-fab";
  toggleBtn.setAttribute("aria-label", "Abrir menú de accesibilidad");
  toggleBtn.setAttribute("aria-expanded", "false");
  toggleBtn.setAttribute("aria-controls", PANEL_ID);
  toggleBtn.innerHTML = CHEF_HAT_SVG;

  const panel = document.createElement("aside");
  panel.id = PANEL_ID;
  panel.className = "bgm-a11y-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Menú de accesibilidad");
  panel.setAttribute("aria-hidden", "true");
  panel.innerHTML =
    '<div class="bgm-a11y-header">' +
    '<div><h2 class="bgm-a11y-title">Menú de accesibilidad</h2><span class="bgm-a11y-subtitle">BURGER\'S G&amp;M · Niveles escalables</span></div>' +
    '<button type="button" class="bgm-a11y-close" id="bgm-a11y-close" aria-label="Cerrar menú de accesibilidad">&times;</button>' +
    "</div>" +
    '<div class="bgm-a11y-body">' +
    '<div class="bgm-a11y-switch-row"><span>Widget de gran tamaño</span><button type="button" class="bgm-a11y-toggle" id="bgm-a11y-large-widget" aria-pressed="false" aria-label="Activar widget de gran tamaño"></button></div>' +
    '<div class="bgm-a11y-grid" id="bgm-a11y-grid"></div>' +
    '<button type="button" class="bgm-a11y-reset" id="bgm-a11y-reset">Restablecer ajustes</button>' +
    "</div>";

  const maskTop = document.createElement("div");
  maskTop.id = "bgm-a11y-mask-top";
  maskTop.className = "bgm-a11y-mask-top";
  maskTop.setAttribute("aria-hidden", "true");

  const maskBottom = document.createElement("div");
  maskBottom.id = "bgm-a11y-mask-bottom";
  maskBottom.className = "bgm-a11y-mask-bottom";
  maskBottom.setAttribute("aria-hidden", "true");

  const guideBar = document.createElement("div");
  guideBar.id = "bgm-a11y-guide-bar";
  guideBar.className = "bgm-a11y-guide-bar";
  guideBar.setAttribute("aria-hidden", "true");

  root.append(toggleBtn, panel, maskTop, maskBottom, guideBar);
  document.body.appendChild(root);

  const grid = panel.querySelector("#bgm-a11y-grid");
  grid.innerHTML = TILES_META.map((tile) => {
    const stepsCount = LEVELS[tile.key].length - 1;
    let bars = "";
    for (let i = 1; i <= stepsCount; i++) {
      bars += `<span class="bgm-a11y-step" data-step-index="${i}"></span>`;
    }
    return `<button type="button" class="bgm-a11y-tile" data-a11y-key="${tile.key}" aria-pressed="false"><span class="bgm-a11y-check" aria-hidden="true">✓</span><span class="bgm-a11y-tile-icon" aria-hidden="true">${tile.icon}</span><span class="bgm-a11y-tile-label">${LEVELS[tile.key][0].label}</span><span class="bgm-a11y-steps" style="grid-template-columns:repeat(${stepsCount},minmax(0,1fr));">${bars}</span></button>`;
  }).join("");

  enableDrag(toggleBtn);

  toggleBtn.addEventListener("click", () => {
    if (toggleBtn.dataset.ignoreNextClick === "1") {
      delete toggleBtn.dataset.ignoreNextClick;
      return;
    }
    state.open = !state.open;
    applyState();
    if (state.open) panel.querySelector("#bgm-a11y-close")?.focus();
  });

  panel.querySelector("#bgm-a11y-close")?.addEventListener("click", () => {
    state.open = false;
    applyState();
    toggleBtn.focus();
  });

  panel.querySelector("#bgm-a11y-large-widget")?.addEventListener("click", () => {
    state.largeWidget = !state.largeWidget;
    saveState();
    applyState();
  });

  grid.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-a11y-key]");
    if (!btn) return;
    const key = btn.getAttribute("data-a11y-key");
    if (!LEVELS[key]) return;
    state.levels[key] = ((state.levels[key] || 0) + 1) % LEVELS[key].length;
    saveState();
    applyState();
    if (state.levels.bigCursor === 3 || state.levels.bigCursor === 4) {
      updateReadingAids(lastMouseY);
    }
  });

  panel.querySelector("#bgm-a11y-reset")?.addEventListener("click", () => {
    state.levels = { ...defaultLevels };
    state.largeWidget = false;
    state.pos = null;
    saveState();
    applyState();
  });
}

function unmount() {
  state.open = false;
  unbindGlobalListeners();
  clearA11yClasses();
  if (typeof document === "undefined") return;
  document.getElementById(ROOT_ID)?.remove();
  document.getElementById(STYLES_ID)?.remove();
}

export function syncAccessibilityWidget(enabled) {
  if (!enabled) {
    unmount();
    return;
  }
  if (typeof document === "undefined" || !document.head || !document.body) return;
  if (typeof window !== "undefined") lastMouseY = Math.round(window.innerHeight / 2);
  loadState();
  injectStyles();
  buildUI();
  bindGlobalListeners();
  applyState();
}
