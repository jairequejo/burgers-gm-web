(() => {
  const STORAGE_KEY = "burgers_gm_a11y_v7";

  const LEVELS = {
    contrast: [
      { label: "Contraste +", cssClass: null },
      { label: "Inver", cssClass: "bgm-a11y-contrast-invert" },
      { label: "Contraste oscuro", cssClass: "bgm-a11y-contrast-dark" },
      { label: "Contraste de luz", cssClass: "bgm-a11y-contrast-light" }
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
      { label: "Ocultar imagenes", cssClass: null },
      { label: "Ocultar imagenes", cssClass: "bgm-a11y-hide-img" }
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
      { label: "Cursor con guia", cssClass: "bgm-a11y-cursor-3" }
    ],
    lineHeight: [
      { label: "Altura de la linea", cssClass: null },
      { label: "Altura de la linea (1.5x)", cssClass: "bgm-a11y-lh-1" },
      { label: "Altura de la linea (1.75x)", cssClass: "bgm-a11y-lh-2" },
      { label: "Altura de la linea (2x)", cssClass: "bgm-a11y-lh-3" }
    ],
    alignedText: [
      { label: "Texto alineado", cssClass: null },
      { label: "Alinear a la izquierda", cssClass: "bgm-a11y-align-left" },
      { label: "Alinear al centro", cssClass: "bgm-a11y-align-center" },
      { label: "Alinear a la derecha", cssClass: "bgm-a11y-align-right" }
    ],
    saturation: [
      { label: "Saturacion", cssClass: null },
      { label: "Baja saturacion", cssClass: "bgm-a11y-sat-low" },
      { label: "Alta saturacion", cssClass: "bgm-a11y-sat-high" },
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
    { key: "dyslexiaFont", icon: "Df" },
    { key: "bigCursor", icon: "^" },
    { key: "lineHeight", icon: "H" },
    { key: "alignedText", icon: "=" },
    { key: "saturation", icon: "SAT" }
  ];

  const CHEF_SVG = `<svg width="28" height="28" viewBox="0 0 28 28" fill="none"><path d="M9.5 7.5C9.5 6.1 10.6 5 12 5c.6 0 1.2.2 1.6.6.4-.9 1.3-1.6 2.4-1.6 1.4 0 2.5 1.1 2.5 2.5 0 .4-.1.8-.3 1.1.9.3 1.7 1.2 1.7 2.3 0 1.2-.9 2.2-2.1 2.4v.7H9.9v-.7C8.8 12 8 11 8 9.9c0-.9.6-1.8 1.5-2.1V7.5z" fill="#fffbeb" stroke="#291b17" stroke-width="1.2"/><rect x="10.2" y="12.2" width="7.6" height="1.8" rx="0.8" fill="#b91c1c"/><circle cx="14" cy="16.2" r="1.7" fill="#fffbeb"/><path d="M7 18.8h14v1.8h-5.4v6.4h-1.8v-4.2h-.8v4.2h-1.8v-6.4H7z" fill="#fffbeb"/></svg>`;

  const defaultLevels = Object.fromEntries(Object.keys(LEVELS).map((k) => [k, 0]));
  const defaultState = { open: false, largeWidget: false, levels: { ...defaultLevels }, pos: null };
  let state = { ...defaultState, levels: { ...defaultLevels } };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state = { ...defaultState, ...saved, levels: { ...defaultLevels, ...(saved.levels || {}) }, open: false };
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
        position: fixed !important;
        left: 20px;
        bottom: 92px;
        z-index: 2147483640 !important;
        width: 56px;
        height: 56px;
        border-radius: 50%;
        border: 2px solid #fbbf24;
        outline: 3px solid #b91c1c;
        background: linear-gradient(155deg, #3a2219, #24140e);
        color: #fffbeb;
        box-shadow: 0 10px 24px rgba(41, 27, 23, 0.38);
        display: flex !important;
        align-items: center;
        justify-content: center;
        cursor: grab;
        user-select: none;
        touch-action: none;
        opacity: 1 !important;
        visibility: visible !important;
      }
      .bgm-a11y-fab.is-dragging { cursor: grabbing; }
      .bgm-a11y-panel {
        position: fixed !important;
        top: 18px;
        left: 18px;
        bottom: 18px;
        width: 356px;
        max-width: calc(100vw - 36px);
        z-index: 2147483645 !important;
        background: #f8f1e5;
        color: #291b17;
        border: 1.5px solid #e6d6c1;
        border-radius: 18px;
        box-shadow: 0 18px 42px rgba(41, 27, 23, 0.32);
        display: none;
        flex-direction: column;
        overflow: hidden;
        font-family: system-ui, -apple-system, sans-serif;
      }
      .bgm-a11y-panel.is-open { display: flex !important; }
      .bgm-a11y-panel.is-large { width: 420px; }
      .bgm-a11y-header {
        background: linear-gradient(135deg, #291b17, #3d241c);
        color: #fffbeb;
        padding: 14px 16px;
        border-bottom: 2px solid #b91c1c;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .bgm-a11y-title { font-weight: 700; font-size: 0.96rem; margin: 0; color: #fffbeb; }
      .bgm-a11y-subtitle { display: block; font-size: 0.75rem; color: #fbbf24; margin-top: 2px; font-weight: 600; }
      .bgm-a11y-close {
        width: 32px; height: 32px; border-radius: 50%;
        border: 1px solid rgba(251, 191, 36, 0.45);
        background: #b91c1c; color: #fffbeb; font-size: 1.15rem; cursor: pointer;
      }
      .bgm-a11y-body { padding: 14px; overflow-y: auto; flex: 1; }
      .bgm-a11y-switch-row {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 10px 12px; margin-bottom: 12px;
        background: #fffdf9; border: 1px solid #e6d6c1; border-radius: 12px;
        font-weight: 600; font-size: 0.88rem; color: #291b17;
      }
      .bgm-a11y-toggle {
        width: 46px; height: 25px; border-radius: 999px; border: none;
        background: #d6c5b0; position: relative; cursor: pointer;
      }
      .bgm-a11y-toggle::after {
        content: ""; position: absolute; top: 3px; left: 3px;
        width: 19px; height: 19px; border-radius: 50%; background: #fffdf9;
        transition: transform 0.15s ease;
      }
      .bgm-a11y-toggle[aria-pressed="true"] { background: #b91c1c; }
      .bgm-a11y-toggle[aria-pressed="true"]::after { transform: translateX(21px); }
      .bgm-a11y-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .bgm-a11y-tile {
        position: relative; background: #fffdf9; border: 1.5px solid #e6d6c1;
        border-radius: 12px; padding: 13px 10px 15px; min-height: 104px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 6px; text-align: center; color: #291b17; cursor: pointer;
      }
      .bgm-a11y-tile.is-active { border-color: #b91c1c; background: #fef2f2; }
      .bgm-a11y-check {
        display: none; position: absolute; top: 7px; right: 7px;
        width: 18px; height: 18px; border-radius: 50%; background: #b91c1c;
        color: #fffbeb; font-size: 11px; font-weight: 700; align-items: center; justify-content: center;
      }
      .bgm-a11y-tile.is-active .bgm-a11y-check { display: flex; }
      .bgm-a11y-tile-icon { font-size: 1.15rem; font-weight: 800; color: #b91c1c; }
      .bgm-a11y-tile-label { font-size: 0.8rem; line-height: 1.22; font-weight: 600; color: #291b17; }
      .bgm-a11y-steps { width: 82%; display: grid; gap: 4px; margin-top: 3px; }
      .bgm-a11y-step { height: 3px; border-radius: 999px; background: #e6d6c1; }
      .bgm-a11y-step.is-filled { background: #b91c1c; }
      .bgm-a11y-reset {
        margin-top: 12px; width: 100%; border: 1.5px solid #291b17; border-radius: 11px;
        padding: 11px 12px; background: #291b17; color: #fffbeb; font-weight: 700;
        font-size: 0.85rem; cursor: pointer;
      }
      html.bgm-a11y-scale-1 { font-size: 112.5%; }
      html.bgm-a11y-scale-2 { font-size: 125%; }
      html.bgm-a11y-scale-3 { font-size: 140%; }
      html.bgm-a11y-contrast-invert { filter: invert(1) hue-rotate(180deg) !important; }
      html.bgm-a11y-contrast-invert .bgm-a11y-panel,
      html.bgm-a11y-contrast-invert .bgm-a11y-fab { filter: invert(1) hue-rotate(180deg) !important; }
      body.bgm-a11y-contrast-dark :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-color: #090b10 !important; color: #f8fafc !important; border-color: #52525b !important;
      }
      body.bgm-a11y-contrast-light :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) {
        background-color: #ffffff !important; color: #111827 !important; border-color: #cbd5e1 !important;
      }
      body.bgm-a11y-links-1 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab) { text-decoration: underline !important; outline: 2px solid #f59e0b !important; }
      body.bgm-a11y-links-2 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab) { text-decoration: underline !important; background-color: #fef08a !important; color: #291b17 !important; outline: 3px solid #b91c1c !important; }
      body.bgm-a11y-spacing-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { letter-spacing: 0.04em !important; word-spacing: 0.1em !important; }
      body.bgm-a11y-spacing-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { letter-spacing: 0.08em !important; word-spacing: 0.2em !important; }
      body.bgm-a11y-spacing-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { letter-spacing: 0.13em !important; word-spacing: 0.32em !important; }
      body.bgm-a11y-lh-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { line-height: 1.5 !important; }
      body.bgm-a11y-lh-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { line-height: 1.8 !important; }
      body.bgm-a11y-lh-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { line-height: 2.15 !important; }
      body.bgm-a11y-align-left :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { text-align: left !important; }
      body.bgm-a11y-align-center :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { text-align: center !important; }
      body.bgm-a11y-align-right :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { text-align: right !important; }
      body.bgm-a11y-no-anim *, body.bgm-a11y-no-anim *::before, body.bgm-a11y-no-anim *::after { animation: none !important; transition: none !important; }
      body.bgm-a11y-hide-img img:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img picture:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img canvas:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img video:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),
      body.bgm-a11y-hide-img svg:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *) { display: none !important; }
      body.bgm-a11y-hide-img :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { background-image: none !important; }
      body.bgm-a11y-dyslexia-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { font-family: "Comic Sans MS", sans-serif !important; }
      body.bgm-a11y-dyslexia-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { font-family: "Comic Sans MS", sans-serif !important; letter-spacing: 0.05em !important; line-height: 1.75 !important; }
      body.bgm-a11y-sat-low :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { filter: saturate(0.75) !important; }
      body.bgm-a11y-sat-high :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { filter: saturate(2.1) !important; }
      body.bgm-a11y-sat-gray :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *) { filter: grayscale(100%) !important; }
    `;
    document.head.appendChild(style);
  }

  function clampPosition(left, top, size = 56) {
    const pad = 10;
    return {
      left: Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - size - pad)),
      top: Math.min(Math.max(pad, top), Math.max(pad, window.innerHeight - size - pad))
    };
  }

  function applyPosition(fab) {
    if (!fab) return;
    if (state.pos && typeof state.pos.left === "number" && typeof state.pos.top === "number") {
      const c = clampPosition(state.pos.left, state.pos.top, 56);
      fab.style.left = `${c.left}px`;
      fab.style.top = `${c.top}px`;
      fab.style.bottom = "auto";
    } else {
      fab.style.left = "20px";
      fab.style.top = "auto";
      fab.style.bottom = "92px";
    }
  }

  function enableDrag(fab) {
    let dragging = false, moved = false, startX = 0, startY = 0, originLeft = 0, originTop = 0;
    fab.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const r = fab.getBoundingClientRect();
      dragging = true; moved = false; startX = e.clientX; startY = e.clientY;
      originLeft = r.left; originTop = r.top;
      fab.setPointerCapture(e.pointerId);
      fab.classList.add("is-dragging");
    });
    fab.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      const next = clampPosition(originLeft + dx, originTop + dy, 56);
      fab.style.left = `${next.left}px`; fab.style.top = `${next.top}px`; fab.style.bottom = "auto";
    });
    function finish(e) {
      if (!dragging) return;
      dragging = false; fab.classList.remove("is-dragging");
      if (fab.hasPointerCapture(e.pointerId)) fab.releasePointerCapture(e.pointerId);
      if (moved) {
        const r = fab.getBoundingClientRect();
        state.pos = clampPosition(r.left, r.top, 56);
        saveState();
        fab.dataset.ignoreNextClick = "1";
      }
    }
    fab.addEventListener("pointerup", finish);
    fab.addEventListener("pointercancel", finish);
  }

  function buildUI() {
    if (document.getElementById("bgm-a11y-fab")) return;

    const fab = document.createElement("button");
    fab.id = "bgm-a11y-fab";
    fab.type = "button";
    fab.className = "bgm-a11y-fab";
    fab.setAttribute("aria-label", "Abrir menu de accesibilidad");
    fab.innerHTML = CHEF_SVG;

    const panel = document.createElement("aside");
    panel.id = "bgm-
