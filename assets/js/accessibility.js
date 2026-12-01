(() => {
  const STORAGE_KEY = "burgers_gm_a11y_v1";

  const defaultState = {
    open: false,
    largeWidget: false,
    contrast: false,
    highlightLinks: false,
    textScale: 0, // 0 = normal, 1 = grande, 2 = extra grande
    textSpacing: false,
    stopAnimations: false,
    hideImages: false,
    dyslexiaFont: false,
    bigCursor: false,
    lineHeight: false,
    alignedText: false,
    saturation: false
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
        left: 16px;
        bottom: 16px;
        z-index: 1080;
        width: 54px;
        height: 54px;
        border-radius: 50%;
        border: 3px solid #1d4ed8;
        background: #e5e7eb;
        color: #111827;
        box-shadow: 0 0 0 4px rgba(147, 197, 253, 0.65), 0 8px 20px rgba(0, 0, 0, 0.22);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .bgm-a11y-fab:hover {
        transform: scale(1.04);
      }
      .bgm-a11y-panel {
        position: fixed;
        top: 16px;
        left: 16px;
        bottom: 16px;
        width: 340px;
        max-width: calc(100vw - 32px);
        z-index: 1090;
        background: #f3f4f6;
        color: #111827;
        border-radius: 16px;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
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
        font-size: 1.08rem;
      }
      .bgm-a11y-header {
        background: #e5e7eb;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid #d1d5db;
      }
      .bgm-a11y-title {
        font-weight: 700;
        font-size: 0.98rem;
        margin: 0;
      }
      .bgm-a11y-close {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 2px solid #6b7280;
        background: #d1d5db;
        color: #111827;
        font-size: 1.2rem;
        line-height: 1;
        cursor: pointer;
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
        padding: 8px 4px 14px;
        font-weight: 600;
        font-size: 0.92rem;
      }
      .bgm-a11y-toggle {
        width: 48px;
        height: 26px;
        border-radius: 999px;
        border: none;
        background: #1e293b;
        color: #fff;
        position: relative;
        cursor: pointer;
        flex-shrink: 0;
      }
      .bgm-a11y-toggle::after {
        content: "×";
        position: absolute;
        top: 3px;
        right: 4px;
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: #fff;
        color: #1e293b;
        font-size: 12px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.15s ease;
      }
      .bgm-a11y-toggle[aria-pressed="true"] {
        background: #1d4ed8;
      }
      .bgm-a11y-toggle[aria-pressed="true"]::after {
        content: "✓";
        color: #1d4ed8;
        transform: translateX(-22px);
      }
      .bgm-a11y-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .bgm-a11y-tile {
        background: #ffffff;
        border: 2px solid transparent;
        border-radius: 12px;
        padding: 14px 10px;
        min-height: 102px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        text-align: center;
        color: #111827;
        cursor: pointer;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
      }
      .bgm-a11y-tile:hover {
        border-color: #93c5fd;
      }
      .bgm-a11y-tile[aria-pressed="true"] {
        border-color: #111827;
        background: #eff6ff;
        font-weight: 700;
      }
      .bgm-a11y-tile-icon {
        font-size: 1.4rem;
        line-height: 1;
        font-weight: 700;
      }
      .bgm-a11y-tile-label {
        font-size: 0.85rem;
        line-height: 1.2;
      }
      .bgm-a11y-reset {
        margin-top: 14px;
        width: 100%;
        border: none;
        border-radius: 10px;
        padding: 12px;
        background: #d1d5db;
        color: #111827;
        font-weight: 700;
        font-size: 0.9rem;
        cursor: pointer;
      }
      .bgm-a11y-reset:hover {
        background: #cbd5e1;
      }

      /* Efectos aplicados a la página (excluyendo el propio widget) */
      html.bgm-a11y-scale-1 { font-size: 112.5%; }
      html.bgm-a11y-scale-2 { font-size: 125%; }

      body.bgm-a11y-contrast :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-color: #0b0f19 !important;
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
    { key: "contrast", icon: "◐", label: "Contraste +", isBool: true },
    { key: "highlightLinks", icon: "🔗", label: "Resaltar enlaces", isBool: true },
    { key: "textScale", icon: "TT", label: "Agrandar texto", isBool: false },
    { key: "textSpacing", icon: "↔", label: "Espaciado de texto", isBool: true },
    { key: "stopAnimations", icon: "⏸", label: "Detener animaciones", isBool: true },
    { key: "hideImages", icon: "🖼", label: "Ocultar imágenes", isBool: true },
    { key: "dyslexiaFont", icon: "Df", label: "Apto para dislexia", isBool: true },
    { key: "bigCursor", icon: "➤", label: "Cursor", isBool: true },
    { key: "lineHeight", icon: "↕", label: "Altura de la línea", isBool: true },
    { key: "alignedText", icon: "≡", label: "Texto alineado", isBool: true },
    { key: "saturation", icon: "💧", label: "Saturación", isBool: true }
  ];

  function buildUI() {
    if (document.getElementById("bgm-a11y-fab")) return;

    const fab = document.createElement("button");
    fab.id = "bgm-a11y-fab";
    fab.type = "button";
    fab.className = "bgm-a11y-fab";
    fab.setAttribute("aria-label", "Abrir menú de accesibilidad (CTRL+U)");
    fab.title = "Menú de accesibilidad (CTRL+U)";
    fab.innerHTML = `<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5h16v2h-5.5V21h-2v-6h-1v6h-2V10.5H4z"/></svg>`;

    const panel = document.createElement("aside");
    panel.id = "bgm-a11y-panel";
    panel.className = "bgm-a11y-panel";
    panel.setAttribute("aria-label", "Menú de accesibilidad");
    panel.innerHTML = `
      <div class="bgm-a11y-header">
        <h2 class="bgm-a11y-title">Menú De Accesibilidad (CTRL+U)</h2>
        <button type="button" class="bgm-a11y-close" id="bgm-a11y-close" aria-label="Cerrar menú">×</button>
      </div>
      <div class="bgm-a11y-body">
        <div class="bgm-a11y-switch-row">
          <span>Widget de gran tamaño</span>
          <button type="button" class="bgm-a11y-toggle" id="bgm-a11y-large-widget" aria-pressed="false" aria-label="Widget de gran tamaño"></button>
        </div>
        <div class="bgm-a11y-grid" id="bgm-a11y-grid"></div>
        <button type="button" class="bgm-a11y-reset" id="bgm-a11y-reset">↻ Restablecer todas las configuraciones de accesibilidad</button>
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

    fab.addEventListener("click", () => {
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
      state = { ...defaultState, open: keepOpen };
      saveState();
      applyState();
    });

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u") {
        e.preventDefault();
        state.open = !state.open;
        applyState();
      } else if (e.key === "Escape" && state.open) {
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
