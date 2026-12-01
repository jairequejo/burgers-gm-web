(() => {
  const STORAGE_KEY = "burgers_gm_a11y_v2";

  const defaultState = {
    open: false,
    largeWidget: false,
    contrast: false,
    highlightLinks: false,
    textScale: 0, // 0 = normal, 1 = grande (125%), 2 = extra grande (150%)
    textSpacing: false,
    stopAnimations: false,
    hideImages: false,
    dyslexiaFont: false,
    bigCursor: false,
    lineHeight: false,
    alignedText: false,
    saturation: false,
    pos: null // { left: number, top: number } en píxeles
  };

  let state = { ...defaultState };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state = { ...defaultState, ...saved, open: false };
  } catch (_) {
    state = { ...defaultState };
  }

  function saveState() {
    try {
      const { open, ...toSave } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById("bgm-a11y-styles")) return;
    const style = document.createElement("style");
    style.id = "bgm-a11y-styles";
    style.textContent = `
      .bgm-a11y-fab {
        position: fixed;
        left: 20px;
        bottom: 92px;
        z-index: 1085;
        width: 52px;
        height: 52px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.9);
        outline: 3px solid #2563eb;
        background: linear-gradient(145deg, #ffffff, #e5e7eb);
        color: #1f2937;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.28);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: grab;
        user-select: none;
        touch-action: none;
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .bgm-a11y-fab:hover {
        transform: scale(1.06);
        box-shadow: 0 12px 28px rgba(37, 99, 235, 0.35);
      }
      .bgm-a11y-fab.is-dragging {
        cursor: grabbing;
        transform: scale(1.08);
        transition: none;
      }

      .bgm-a11y-panel {
        position: fixed;
        top: 18px;
        left: 18px;
        bottom: 18px;
        width: 348px;
        max-width: calc(100vw - 36px);
        z-index: 1095;
        background: #faf8f5;
        color: #1f2937;
        border: 1px solid #e5e7eb;
        border-radius: 18px;
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.26);
        display: none;
        flex-direction: column;
        overflow: hidden;
        font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      }
      .bgm-a11y-panel.is-open {
        display: flex;
      }
      .bgm-a11y-panel.is-large {
        width: 410px;
        font-size: 1.06rem;
      }
      .bgm-a11y-header {
        background: #2b1810;
        color: #fffbeb;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .bgm-a11y-title {
        font-weight: 700;
        font-size: 0.96rem;
        margin: 0;
        letter-spacing: 0.01em;
      }
      .bgm-a11y-subtitle {
        display: block;
        font-size: 0.75rem;
        color: #fcd34d;
        margin-top: 2px;
      }
      .bgm-a11y-close {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(255, 255, 255, 0.12);
        color: #fff;
        font-size: 1.15rem;
        line-height: 1;
        cursor: pointer;
        flex-shrink: 0;
      }
      .bgm-a11y-close:hover {
        background: rgba(255, 255, 255, 0.24);
      }
      .bgm-a11y-body {
        padding: 14px;
        overflow-y: auto;
        flex: 1;
      }
      .bgm-a11y-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        margin-bottom: 12px;
        background: #ffffff;
        border: 1px solid #e5e7eb;
        border-radius: 12px;
        font-weight: 600;
        font-size: 0.88rem;
      }
      .bgm-a11y-toggle {
        width: 46px;
        height: 25px;
        border-radius: 999px;
        border: none;
        background: #cbd5e1;
        position: relative;
        cursor: pointer;
        flex-shrink: 0;
        transition: background 0.15s ease;
      }
      .bgm-a11y-toggle::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: 19px;
        height: 19px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
        transition: transform 0.15s ease;
      }
      .bgm-a11y-toggle[aria-pressed="true"] {
        background: #b91c1c;
      }
      .bgm-a11y-toggle[aria-pressed="true"]::after {
        transform: translateX(21px);
      }
      .bgm-a11y-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .bgm-a11y-tile {
        background: #ffffff;
        border: 1.5px solid #e5e7eb;
        border-radius: 12px;
        padding: 13px 10px;
        min-height: 96px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
        text-align: center;
        color: #1f2937;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .bgm-a11y-tile:hover {
        border-color: #d97706;
        transform: translateY(-1px);
      }
      .bgm-a11y-tile[aria-pressed="true"] {
        border-color: #b91c1c;
        background: #fef2f2;
        color: #7f1d1d;
        font-weight: 700;
      }
      .bgm-a11y-tile-icon {
        font-size: 1.3rem;
        line-height: 1;
        font-weight: 700;
      }
      .bgm-a11y-tile-label {
        font-size: 0.82rem;
        line-height: 1.25;
      }
      .bgm-a11y-reset {
        margin-top: 12px;
        width: 100%;
        border: 1px solid #d1d5db;
        border-radius: 11px;
        padding: 11px 12px;
        background: #f3f4f6;
        color: #1f2937;
        font-weight: 700;
        font-size: 0.85rem;
        cursor: pointer;
      }
      .bgm-a11y-reset:hover {
        background: #e5e7eb;
      }

      /* Efectos en la página sin alterar el widget */
      html.bgm-a11y-scale-1 { font-size: 112.5%; }
      html.bgm-a11y-scale-2 { font-size: 125%; }

      body.bgm-a11y-contrast :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-color: #090d16 !important;
        color: #f8fafc !important;
        border-color: #facc15 !important;
      }
      body.bgm-a11y-links a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab) {
        text-decoration: underline !important;
        font-weight: 700 !important;
        background-color: #fef08a !important;
        color: #111827 !important;
      }
      body.bgm-a11y-spacing :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        letter-spacing: 0.06em !important;
        word-spacing: 0.14em !important;
      }
      body.bgm-a11y-line-height :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        line-height: 1.85 !important;
      }
      body.bgm-a11y-aligned :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        text-align: left !important;
      }
      body.bgm-a11y-no-anim *,
      body.bgm-a11y-no-anim *::before,
      body.bgm-a11y-no-anim *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
      body.bgm-a11y-hide-img img:not(.bgm-a11y-panel img):not(.bgm-a11y-fab img) {
        opacity: 0 !important;
      }
      body.bgm-a11y-dyslexia :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        font-family: "OpenDyslexic", "Comic Sans MS", "Trebuchet MS", sans-serif !important;
      }
      body.bgm-a11y-big-cursor,
      body.bgm-a11y-big-cursor * {
        cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 24 24'%3E%3Cpath fill='%23111827' stroke='%23ffffff' stroke-width='1.5' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E") 4 2, auto !important;
      }
      body.bgm-a11y-saturation main,
      body.bgm-a11y-saturation header,
      body.bgm-a11y-saturation section,
      body.bgm-a11y-saturation .container,
      body.bgm-a11y-saturation .container-fluid {
        filter: saturate(2) !important;
      }
    `;
    document.head.appendChild(style);
  }

  const tiles = [
    { key: "contrast", icon: "◐", label: "Contraste +" },
    { key: "highlightLinks", icon: "🔗", label: "Resaltar enlaces" },
    { key: "textScale", icon: "TT", label: "Agrandar texto" },
    { key: "textSpacing", icon: "↔", label: "Espaciado de texto" },
    { key: "stopAnimations", icon: "⏸", label: "Detener animaciones" },
    { key: "hideImages", icon: "🖼", label: "Ocultar imágenes" },
    { key: "dyslexiaFont", icon: "Df", label: "Apto para dislexia" },
    { key: "bigCursor", icon: "➤", label: "Cursor" },
    { key: "lineHeight", icon: "↕", label: "Altura de la línea" },
    { key: "alignedText", icon: "≡", label: "Texto alineado" },
    { key: "saturation", icon: "💧", label: "Saturación" }
  ];

  function clampPosition(left, top, size = 52) {
    const pad = 10;
    const maxLeft = Math.max(pad, window.innerWidth - size - pad);
    const maxTop = Math.max(pad, window.innerHeight - size - pad);
    return {
      left: Math.min(Math.max(pad, left), maxLeft),
      top: Math.min(Math.max(pad, top), maxTop)
    };
  }

  function applyPosition(fab) {
    if (!fab) return;
    if (state.pos && typeof state.pos.left === "number" && typeof state.pos.top === "number") {
      const clamped = clampPosition(state.pos.left, state.pos.top, fab.offsetWidth || 52);
      fab.style.left = `${clamped.left}px`;
      fab.style.top = `${clamped.top}px`;
      fab.style.bottom = "auto";
    } else {
      fab.style.left = "20px";
      fab.style.top = "auto";
      fab.style.bottom = "92px";
    }
  }

  function enableDrag(fab) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let originLeft = 0;
    let originTop = 0;

    fab.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const rect = fab.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      originLeft = rect.left;
      originTop = rect.top;
      fab.setPointerCapture(e.pointerId);
      fab.classList.add("is-dragging");
    });

    fab.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        moved = true;
      }
      if (!moved) return;
      const next = clampPosition(originLeft + dx, originTop + dy, fab.offsetWidth || 52);
      fab.style.left = `${next.left}px`;
      fab.style.top = `${next.top}px`;
      fab.style.bottom = "auto";
    });

    function finishDrag(e) {
      if (!dragging) return;
      dragging = false;
      fab.classList.remove("is-dragging");
      if (fab.hasPointerCapture(e.pointerId)) {
        fab.releasePointerCapture(e.pointerId);
      }
      if (moved) {
        const rect = fab.getBoundingClientRect();
        state.pos = clampPosition(rect.left, rect.top, fab.offsetWidth || 52);
        saveState();
        fab.dataset.ignoreNextClick = "1";
      }
    }

    fab.addEventListener("pointerup", finishDrag);
    fab.addEventListener("pointercancel", finishDrag);

    window.addEventListener("resize", () => {
      if (state.pos) {
        state.pos = clampPosition(state.pos.left, state.pos.top, fab.offsetWidth || 52);
        saveState();
        applyPosition(fab);
      }
    });
  }

  function buildUI() {
    if (document.getElementById("bgm-a11y-fab")) return;

    const fab = document.createElement("button");
    fab.id = "bgm-a11y-fab";
    fab.type = "button";
    fab.className = "bgm-a11y-fab";
    fab.setAttribute("aria-label", "Abrir menú de accesibilidad (arrastrable)");
    fab.title = "Accesibilidad (arrastra para mover o haz clic)";
    fab.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5h16v2h-5.5V21h-2v-6h-1v6h-2V10.5H4z"/></svg>`;

    const panel = document.createElement("aside");
    panel.id = "bgm-a11y-panel";
    panel.className = "bgm-a11y-panel";
    panel.setAttribute("aria-label", "Menú de accesibilidad");
    panel.innerHTML = `
      <div class="bgm-a11y-header">
        <div>
          <h2 class="bgm-a11y-title">Menú de accesibilidad</h2>
          <span class="bgm-a11y-subtitle">BURGER'S G&amp;M · Arrastra el botón libremente</span>
        </div>
        <button type="button" class="bgm-a11y-close" id="bgm-a11y-close" aria-label="Cerrar menú">×</button>
      </div>
      <div class="bgm-a11y-body">
        <div class="bgm-a11y-switch-row">
          <span>Widget de gran tamaño</span>
          <button type="button" class="bgm-a11y-toggle" id="bgm-a11y-large-widget" aria-pressed="false" aria-label="Widget de gran tamaño"></button>
        </div>
        <div class="bgm-a11y-grid" id="bgm-a11y-grid"></div>
        <button type="button" class="bgm-a11y-reset" id="bgm-a11y-reset">↻ Restablecer todas las configuraciones</button>
      </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    const grid = panel.querySelector("#bgm-a11y-grid");
    grid.innerHTML = tiles.map((t) => `
      <button type="button" class="bgm-a11y-tile" data-a11y-key="${t.key}" aria-pressed="false">
        <span class="bgm-a11y-tile-icon" aria-hidden="true">${t.icon}</span>
        <span class="bgm-a11y-tile-label">${t.label}</span>
      </button>
    `).join("");

    enableDrag(fab);

    fab.addEventListener("click", () => {
      if (fab.dataset.ignoreNextClick === "1") {
        delete fab.dataset.ignoreNextClick;
        return;
      }
      state.open = !state.open;
      applyState();
    });

    panel.querySelector("#bgm-a11y-close").addEventListener("click", () => {
      state.open = false;
      applyState();
    });

    panel.querySelector("#bgm-a11y-large-widget").addEventListener("click", () => {
      state.largeWidget = !state.largeWidget;
      saveState();
      applyState();
    });

    grid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-a11y-key]");
      if (!btn) return;
      const key = btn.dataset.a11yKey;
      if (key === "textScale") {
        state.textScale = (state.textScale + 1) % 3;
      } else {
        state[key] = !state[key];
      }
      saveState();
      applyState();
    });

    panel.querySelector("#bgm-a11y-reset").addEventListener("click", () => {
      const keepOpen = state.open;
      const keepPos = state.pos;
      state = { ...defaultState, open: keepOpen, pos: keepPos };
      saveState();
      applyState();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && state.open) {
        state.open = false;
        applyState();
      }
    });
  }

  function applyState() {
    const html = document.documentElement;
    const body = document.body;
    const panel = document.getElementById("bgm-a11y-panel");
    const fab = document.getElementById("bgm-a11y-fab");
    if (!panel || !fab) return;

    applyPosition(fab);
    panel.classList.toggle("is-open", Boolean(state.open));
    panel.classList.toggle("is-large", Boolean(state.largeWidget));
    fab.setAttribute("aria-expanded", String(Boolean(state.open)));

    const largeBtn = document.getElementById("bgm-a11y-large-widget");
    if (largeBtn) largeBtn.setAttribute("aria-pressed", String(Boolean(state.largeWidget)));

    html.classList.toggle("bgm-a11y-scale-1", state.textScale === 1);
    html.classList.toggle("bgm-a11y-scale-2", state.textScale === 2);

    body.classList.toggle("bgm-a11y-contrast", Boolean(state.contrast));
    body.classList.toggle("bgm-a11y-links", Boolean(state.highlightLinks));
    body.classList.toggle("bgm-a11y-spacing", Boolean(state.textSpacing));
    body.classList.toggle("bgm-a11y-line-height", Boolean(state.lineHeight));
    body.classList.toggle("bgm-a11y-aligned", Boolean(state.alignedText));
    body.classList.toggle("bgm-a11y-no-anim", Boolean(state.stopAnimations));
    body.classList.toggle("bgm-a11y-hide-img", Boolean(state.hideImages));
    body.classList.toggle("bgm-a11y-dyslexia", Boolean(state.dyslexiaFont));
    body.classList.toggle("bgm-a11y-big-cursor", Boolean(state.bigCursor));
    body.classList.toggle("bgm-a11y-saturation", Boolean(state.saturation));

    panel.querySelectorAll("[data-a11y-key]").forEach((btn) => {
      const key = btn.dataset.a11yKey;
      const active = key === "textScale" ? state.textScale > 0 : Boolean(state[key]);
      btn.setAttribute("aria-pressed", String(active));
      const labelEl = btn.querySelector(".bgm-a11y-tile-label");
      if (key === "textScale" && labelEl) {
        labelEl.textContent =
          state.textScale === 0
            ? "Agrandar texto"
            : state.textScale === 1
            ? "Agrandar texto (125%)"
            : "Agrandar texto (150%)";
      }
    });
  }

  function init() {
    injectStyles();
    buildUI();
    applyState();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
