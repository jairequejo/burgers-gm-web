(() => {
  const STORAGE_KEY = "burgers_gm_a11y_v3";

  // Niveles escalables de cada función (0 = apagado, 1..max = pasos activos)
  const LEVELS = {
    contrast: [
      { label: "Contraste +", cssClass: null },
      { label: "Contraste alto", cssClass: "bgm-a11y-contrast-1" },
      { label: "Contraste invertido", cssClass: "bgm-a11y-contrast-2" }
    ],
    highlightLinks: [
      { label: "Resaltar enlaces", cssClass: null },
      { label: "Resaltar enlaces", cssClass: "bgm-a11y-links-1" },
      { label: "Resaltar enlaces+", cssClass: "bgm-a11y-links-2" }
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
      { label: "Apto para dislexia", cssClass: null },
      { label: "Apto para dislexia", cssClass: "bgm-a11y-dyslexia-1" },
      { label: "Apto para dislexia+", cssClass: "bgm-a11y-dyslexia-2" }
    ],
    bigCursor: [
      { label: "Cursor", cssClass: null },
      { label: "Gran cursor", cssClass: "bgm-a11y-cursor-1" },
      { label: "Cursor extra grande", cssClass: "bgm-a11y-cursor-2" },
      { label: "Cursor con guía", cssClass: "bgm-a11y-cursor-3" }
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
    { key: "contrast", icon: "◐" },
    { key: "highlightLinks", icon: "🔗" },
    { key: "textScale", icon: "TT" },
    { key: "textSpacing", icon: "↔" },
    { key: "stopAnimations", icon: "⏸" },
    { key: "hideImages", icon: "🖼" },
    { key: "dyslexiaFont", icon: "Df" },
    { key: "bigCursor", icon: "➤" },
    { key: "lineHeight", icon: "↕" },
    { key: "alignedText", icon: "≡" },
    { key: "saturation", icon: "💧" }
  ];

  const defaultLevels = Object.fromEntries(
    Object.keys(LEVELS).map((k) => [k, 0])
  );

  const defaultState = {
    open: false,
    largeWidget: false,
    levels: { ...defaultLevels },
    pos: null
  };

  let state = {
    ...defaultState,
    levels: { ...defaultLevels }
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state = {
      ...defaultState,
      ...saved,
      levels: { ...defaultLevels, ...(saved.levels || {}) },
      open: false
    };
  } catch (_) {}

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
        width: 356px;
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
        width: 420px;
        font-size: 1.05rem;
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
        position: relative;
        background: #ffffff;
        border: 1.5px solid #e5e7eb;
        border-radius: 12px;
        padding: 13px 10px 15px;
        min-height: 104px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        text-align: center;
        color: #1f2937;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .bgm-a11y-tile:hover {
        border-color: #d97706;
        transform: translateY(-1px);
      }
      .bgm-a11y-tile.is-active {
        border-color: #111827;
        background: #fefefe;
        box-shadow: 0 0 0 2px rgba(185, 28, 28, 0.16);
      }
      .bgm-a11y-check {
        display: none;
        position: absolute;
        top: 7px;
        right: 7px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #6b7280;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        align-items: center;
        justify-content: center;
      }
      .bgm-a11y-tile.is-active .bgm-a11y-check {
        display: flex;
      }
      .bgm-a11y-tile-icon {
        font-size: 1.28rem;
        line-height: 1;
        font-weight: 700;
      }
      .bgm-a11y-tile-label {
        font-size: 0.8rem;
        line-height: 1.22;
        font-weight: 600;
      }
      .bgm-a11y-steps {
        width: 82%;
        display: grid;
        gap: 4px;
        margin-top: 3px;
      }
      .bgm-a11y-step {
        height: 3px;
        border-radius: 999px;
        background: #d1d5db;
      }
      .bgm-a11y-step.is-filled {
        background: #111827;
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

      /* Escalado de texto (4 niveles: 100% -> 125% -> 150% -> 175%) */
      html.bgm-a11y-scale-1 { font-size: 112.5%; }
      html.bgm-a11y-scale-2 { font-size: 125%; }
      html.bgm-a11y-scale-3 { font-size: 140%; }

      /* Contraste escalable */
      body.bgm-a11y-contrast-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-color: #0b0f19 !important;
        color: #f8fafc !important;
        border-color: #facc15 !important;
      }
      body.bgm-a11y-contrast-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        filter: invert(1) hue-rotate(180deg) !important;
      }
      body.bgm-a11y-contrast-2 .bgm-a11y-panel,
      body.bgm-a11y-contrast-2 .bgm-a11y-fab {
        filter: invert(1) hue-rotate(180deg) !important;
      }

      /* Resaltar enlaces escalable */
      body.bgm-a11y-links-1 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab) {
        text-decoration: underline !important;
        font-weight: 700 !important;
        outline: 2px solid #f59e0b !important;
        outline-offset: 2px !important;
      }
      body.bgm-a11y-links-2 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab) {
        text-decoration: underline !important;
        font-weight: 800 !important;
        background-color: #fef08a !important;
        color: #111827 !important;
        outline: 3px solid #dc2626 !important;
        outline-offset: 2px !important;
        padding: 1px 3px !important;
      }

      /* Espaciado de texto escalable (3 niveles) */
      body.bgm-a11y-spacing-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        letter-spacing: 0.04em !important;
        word-spacing: 0.1em !important;
      }
      body.bgm-a11y-spacing-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        letter-spacing: 0.08em !important;
        word-spacing: 0.2em !important;
      }
      body.bgm-a11y-spacing-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        letter-spacing: 0.13em !important;
        word-spacing: 0.32em !important;
      }

      /* Altura de la línea escalable (3 niveles) */
      body.bgm-a11y-lh-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        line-height: 1.5 !important;
      }
      body.bgm-a11y-lh-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        line-height: 1.8 !important;
      }
      body.bgm-a11y-lh-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        line-height: 2.15 !important;
      }

      /* Alineación de texto escalable */
      body.bgm-a11y-align-left :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        text-align: left !important;
      }
      body.bgm-a11y-align-center :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        text-align: center !important;
      }
      body.bgm-a11y-align-right :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        text-align: right !important;
      }

      /* Detener animaciones */
      body.bgm-a11y-no-anim *,
      body.bgm-a11y-no-anim *::before,
      body.bgm-a11y-no-anim *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }

      /* Ocultar TODAS las imágenes (img, picture, svg externos/decorativos, canvas, video y fondos) */
      body.bgm-a11y-hide-img img:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img picture:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img canvas:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img video:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img svg:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *) {
        display: none !important;
      }
      body.bgm-a11y-hide-img :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-image: none !important;
      }

      /* Fuente apta para dislexia escalable */
      body.bgm-a11y-dyslexia-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        font-family: "OpenDyslexic", "Comic Sans MS", "Trebuchet MS", sans-serif !important;
      }
      body.bgm-a11y-dyslexia-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        font-family: "OpenDyslexic", "Comic Sans MS", "Trebuchet MS", sans-serif !important;
        letter-spacing: 0.05em !important;
        word-spacing: 0.15em !important;
        line-height: 1.75 !important;
      }

      /* Cursor escalable (3 niveles) */
      body.bgm-a11y-cursor-1,
      body.bgm-a11y-cursor-1 * {
        cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='34' height='34' viewBox='0 0 24 24'%3E%3Cpath fill='%23111827' stroke='%23ffffff' stroke-width='1.5' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E") 4 2, auto !important;
      }
      body.bgm-a11y-cursor-2,
      body.bgm-a11y-cursor-2 * {
        cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='52' height='52' viewBox='0 0 24 24'%3E%3Cpath fill='%23b91c1c' stroke='%23ffffff' stroke-width='1.6' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E") 4 2, auto !important;
      }
      body.bgm-a11y-cursor-3,
      body.bgm-a11y-cursor-3 * {
        cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='68' height='68' viewBox='0 0 24 24'%3E%3Cpath fill='%231d4ed8' stroke='%23fef08a' stroke-width='1.8' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E") 4 2, auto !important;
      }

      /* Saturación escalable (3 niveles) */
      body.bgm-a11y-sat-low :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        filter: saturate(0.45) !important;
      }
      body.bgm-a11y-sat-high :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        filter: saturate(2.1) !important;
      }
      body.bgm-a11y-sat-gray :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        filter: grayscale(100%) !important;
      }
    `;
    document.head.appendChild(style);
  }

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
    fab.setAttribute("aria-label", "Abrir menú de accesibilidad");
    fab.title = "Accesibilidad (arrastra o haz clic)";
    fab.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="4.5" r="2"/><path d="M4 8.5h16v2h-5.5V21h-2v-6h-1v6h-2V10.5H4z"/></svg>`;

    const panel = document.createElement("aside");
    panel.id = "bgm-a11y-panel";
    panel.className = "bgm-a11y-panel";
    panel.setAttribute("aria-label", "Menú de accesibilidad");
    panel.innerHTML = `
      <div class="bgm-a11y-header">
        <div>
          <h2 class="bgm-a11y-title">Menú de accesibilidad</h2>
          <span class="bgm-a11y-subtitle">BURGER'S G&amp;M · Niveles escalables</span>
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
    grid.innerHTML = TILES_META.map((t) => {
      const stepsCount = LEVELS[t.key].length - 1;
      const barsHtml = Array.from({ length: stepsCount }, (_, idx) =>
        `<span class="bgm-a11y-step" data-step-index="${idx + 1}"></span>`
      ).join("");

      return `
        <button type="button" class="bgm-a11y-tile" data-a11y-key="${t.key}" aria-pressed="false">
          <span class="bgm-a11y-check" aria-hidden="true">✓</span>
          <span class="bgm-a11y-tile-icon" aria-hidden="true">${t.icon}</span>
          <span class="bgm-a11y-tile-label">${LEVELS[t.key][0].label}</span>
          <span class="bgm-a11y-steps" style="grid-template-columns: repeat(${stepsCount}, minmax(0, 1fr));">${barsHtml}</span>
        </button>
      `;
    }).join("");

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
      const totalOptions = LEVELS[key].length;
      const current = state.levels[key] || 0;
      state.levels[key] = (current + 1) % totalOptions;
      saveState();
      applyState();
    });

    panel.querySelector("#bgm-a11y-reset").addEventListener("click", () => {
      state = {
        ...defaultState,
        levels: { ...defaultLevels },
        open: state.open,
        pos: state.pos
      };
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

    // Limpia clases previas de todos los niveles en html y body
    const allClasses = [];
    Object.values(LEVELS).forEach((arr) => {
      arr.forEach((step) => {
        if (step.cssClass) allClasses.push(step.cssClass);
      });
    });
    html.classList.remove(...allClasses);
    body.classList.remove(...allClasses);

    // Aplica las clases correspondientes al nivel actual de cada función
    Object.keys(LEVELS).forEach((key) => {
      const lvl = state.levels[key] || 0;
      const stepObj = LEVELS[key][lvl] || LEVELS[key][0];
      if (stepObj.cssClass) {
        if (key === "textScale") {
          html.classList.add(stepObj.cssClass);
        } else {
          body.classList.add(stepObj.cssClass);
        }
      }
    });

    // Actualiza tarjetas, etiquetas y barritas inferiores
    panel.querySelectorAll("[data-a11y-key]").forEach((btn) => {
      const key = btn.dataset.a11yKey;
      const lvl = state.levels[key] || 0;
      const active = lvl > 0;
      const stepObj = LEVELS[key][lvl] || LEVELS[key][0];

      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));

      const labelEl = btn.querySelector(".bgm-a11y-tile-label");
      if (labelEl) labelEl.textContent = stepObj.label;

      btn.querySelectorAll(".bgm-a11y-step").forEach((bar) => {
        const barIdx = Number(bar.dataset.stepIndex);
        bar.classList.toggle("is-filled", barIdx <= lvl);
      });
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
