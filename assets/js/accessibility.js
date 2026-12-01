(() => {
  var STORAGE_KEY = "burgers_gm_a11y_v11";

  var LEVELS = {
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
      { label: "Cursor Grande", cssClass: "bgm-a11y-cursor-1" },
      { label: "Gran Cursor", cssClass: "bgm-a11y-cursor-2" },
      { label: "Mascara de lectura", cssClass: "bgm-a11y-cursor-3" },
      { label: "Guia de Lectura", cssClass: "bgm-a11y-cursor-4" }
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

  var TILES_META = [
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

  var CHEF_HAT_SVG =
    '<svg width="42" height="42" viewBox="0 0 36 36" fill="none" aria-hidden="true">' +
    '<path d="M10.2 9.2C10.2 7.2 11.8 5.6 13.8 5.6c.8 0 1.6.3 2.2.8.5-1.2 1.7-2 3.1-2 1.9 0 3.4 1.5 3.4 3.4 0 .6-.1 1.1-.4 1.6 1.3.4 2.2 1.6 2.2 3.1 0 1.6-1.2 2.9-2.8 3.1v.9h-11v-.9c-1.5-.3-2.5-1.6-2.5-3.1 0-1.3.8-2.4 2-2.8v-.4z" fill="#fffbeb" stroke="#291b17" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<rect x="11.4" y="14.4" width="11.2" height="2.3" rx="1" fill="#dc2626"/>' +
    '<circle cx="17" cy="19.6" r="2.2" fill="#fbbf24"/>' +
    '<path d="M7.5 23h19v2.3h-7.4v8.2h-2.3v-5.4h-1.1v5.4h-2.3v-8.2H7.5z" fill="#fffbeb"/>' +
    "</svg>";

  var defaultLevels = {};
  Object.keys(LEVELS).forEach(function (k) { defaultLevels[k] = 0; });

  var state = { open: false, largeWidget: false, levels: Object.assign({}, defaultLevels), pos: null };
  var lastMouseY = Math.round(window.innerHeight / 2);

  try {
    var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.largeWidget = Boolean(saved.largeWidget);
    state.pos = saved.pos || null;
    if (saved.levels && typeof saved.levels === "object") {
      Object.keys(defaultLevels).forEach(function (k) {
        if (typeof saved.levels[k] === "number") state.levels[k] = saved.levels[k];
      });
    }
  } catch (_) {}

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ largeWidget: state.largeWidget, levels: state.levels, pos: state.pos }));
    } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById("bgm-a11y-styles")) return;
    var style = document.createElement("style");
    style.id = "bgm-a11y-styles";
    style.textContent = [
      ".bgm-a11y-fab{position:fixed!important;left:20px;bottom:92px;z-index:2147483640!important;width:62px;height:62px;border-radius:50%;border:2px solid #fbbf24;outline:3px solid #b91c1c;background:linear-gradient(155deg,#3a2219,#24140e);color:#fffbeb;box-shadow:0 10px 24px rgba(41,27,23,.42);display:flex!important;align-items:center;justify-content:center;cursor:grab;user-select:none;touch-action:none;opacity:1!important;visibility:visible!important;transition:transform .15s ease}",
      ".bgm-a11y-fab:hover{transform:scale(1.05)}",
      ".bgm-a11y-fab.is-dragging{cursor:grabbing;transform:scale(1.07)}",
      ".bgm-a11y-panel{position:fixed!important;top:18px;left:18px;bottom:18px;width:356px;max-width:calc(100vw - 36px);z-index:2147483645!important;background:#f8f1e5;color:#291b17;border:1.5px solid #e6d6c1;border-radius:18px;box-shadow:0 18px 42px rgba(41,27,23,.32);display:none;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,sans-serif}",
      ".bgm-a11y-panel.is-open{display:flex!important}",
      ".bgm-a11y-panel.is-large{width:420px}",
      ".bgm-a11y-header{background:linear-gradient(135deg,#291b17,#3d241c);color:#fffbeb;padding:14px 16px;border-bottom:2px solid #b91c1c;display:flex;align-items:center;justify-content:space-between;gap:10px}",
      ".bgm-a11y-title{font-weight:700;font-size:.96rem;margin:0;color:#fffbeb}",
      ".bgm-a11y-subtitle{display:block;font-size:.75rem;color:#fbbf24;margin-top:2px;font-weight:600}",
      ".bgm-a11y-close{width:34px;height:34px;border-radius:50%;border:1px solid rgba(251,191,36,.45);background:#b91c1c;color:#fffbeb;font-size:1.35rem;font-weight:700;line-height:1;padding:0;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer}",
      ".bgm-a11y-body{padding:14px;overflow-y:auto;flex:1}",
      ".bgm-a11y-switch-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-bottom:12px;background:#fffdf9;border:1px solid #e6d6c1;border-radius:12px;font-weight:600;font-size:.88rem;color:#291b17}",
      ".bgm-a11y-toggle{width:46px;height:25px;border-radius:999px;border:none;background:#d6c5b0;position:relative;cursor:pointer}",
      ".bgm-a11y-toggle::after{content:'';position:absolute;top:3px;left:3px;width:19px;height:19px;border-radius:50%;background:#fffdf9;transition:transform .15s ease}",
      ".bgm-a11y-toggle[aria-pressed='true']{background:#b91c1c}",
      ".bgm-a11y-toggle[aria-pressed='true']::after{transform:translateX(21px)}",
      ".bgm-a11y-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
      ".bgm-a11y-tile{position:relative;background:#fffdf9;border:1.5px solid #e6d6c1;border-radius:12px;padding:13px 10px 15px;min-height:104px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;color:#291b17;cursor:pointer}",
      ".bgm-a11y-tile.is-active{border-color:#b91c1c;background:#fef2f2}",
      ".bgm-a11y-check{display:none;position:absolute;top:7px;right:7px;width:18px;height:18px;border-radius:50%;background:#b91c1c;color:#fffbeb;font-size:11px;font-weight:700;align-items:center;justify-content:center}",
      ".bgm-a11y-tile.is-active .bgm-a11y-check{display:flex}",
      ".bgm-a11y-tile-icon{font-size:1.15rem;font-weight:800;color:#b91c1c}",
      ".bgm-a11y-tile-label{font-size:.8rem;line-height:1.22;font-weight:600;color:#291b17}",
      ".bgm-a11y-steps{width:82%;display:grid;gap:4px;margin-top:3px}",
      ".bgm-a11y-step{height:3px;border-radius:999px;background:#e6d6c1}",
      ".bgm-a11y-step.is-filled{background:#b91c1c}",
      ".bgm-a11y-reset{margin-top:12px;width:100%;border:1.5px solid #291b17;border-radius:11px;padding:11px 12px;background:#291b17;color:#fffbeb;font-weight:700;font-size:.85rem;cursor:pointer}",
      "html.bgm-a11y-scale-1{font-size:112.5%}",
      "html.bgm-a11y-scale-2{font-size:125%}",
      "html.bgm-a11y-scale-3{font-size:140%}",
      "html.bgm-a11y-contrast-invert{filter:invert(1) hue-rotate(180deg)!important}",
      "html.bgm-a11y-contrast-invert .bgm-a11y-panel,html.bgm-a11y-contrast-invert .bgm-a11y-fab{filter:invert(1) hue-rotate(180deg)!important}",
      "body.bgm-a11y-contrast-dark :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){background-color:#090b10!important;color:#f8fafc!important;border-color:#52525b!important}",
      "body.bgm-a11y-contrast-light :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){background-color:#ffffff!important;color:#111827!important;border-color:#cbd5e1!important}",
      "body.bgm-a11y-links-1 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab){text-decoration:underline!important;outline:2px solid #f59e0b!important}",
      "body.bgm-a11y-links-2 a:not(.bgm-a11y-panel a):not(.bgm-a11y-fab){text-decoration:underline!important;background-color:#fef08a!important;color:#291b17!important;outline:3px solid #b91c1c!important}",
      "body.bgm-a11y-spacing-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){letter-spacing:.04em!important;word-spacing:.1em!important}",
      "body.bgm-a11y-spacing-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){letter-spacing:.08em!important;word-spacing:.2em!important}",
      "body.bgm-a11y-spacing-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){letter-spacing:.13em!important;word-spacing:.32em!important}",
      "body.bgm-a11y-lh-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){line-height:1.5!important}",
      "body.bgm-a11y-lh-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){line-height:1.8!important}",
      "body.bgm-a11y-lh-3 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){line-height:2.15!important}",
      "body.bgm-a11y-align-left :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){text-align:left!important}",
      "body.bgm-a11y-align-center :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){text-align:center!important}",
      "body.bgm-a11y-align-right :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){text-align:right!important}",
      "body.bgm-a11y-no-anim *,body.bgm-a11y-no-anim *::before,body.bgm-a11y-no-anim *::after{animation:none!important;transition:none!important}",
      "body.bgm-a11y-hide-img img:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),body.bgm-a11y-hide-img picture:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),body.bgm-a11y-hide-img canvas:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),body.bgm-a11y-hide-img video:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *),body.bgm-a11y-hide-img svg:not(.bgm-a11y-panel *):not(.bgm-a11y-fab *){display:none!important}",
      "body.bgm-a11y-hide-img :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){background-image:none!important}",
      "body.bgm-a11y-dyslexia-1 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){font-family:'Comic Sans MS',sans-serif!important}",
      "body.bgm-a11y-dyslexia-2 :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){font-family:'Comic Sans MS',sans-serif!important;letter-spacing:.05em!important;line-height:1.75!important}",
      "body.bgm-a11y-cursor-1,body.bgm-a11y-cursor-1 *{cursor:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36' viewBox='0 0 24 24'%3E%3Cpath fill='%23291b17' stroke='%23ffffff' stroke-width='1.5' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E\") 4 2,auto!important}",
      "body.bgm-a11y-cursor-2,body.bgm-a11y-cursor-2 *{cursor:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 24 24'%3E%3Cpath fill='%23b91c1c' stroke='%23ffffff' stroke-width='1.6' d='M4 2l14 10-6 2 3 7-3 1-3-7-5 4z'/%3E%3C/svg%3E\") 4 2,auto!important}",
      ".bgm-a11y-mask-top,.bgm-a11y-mask-bottom{position:fixed!important;left:0!important;right:0!important;background:rgba(15,23,42,.52)!important;pointer-events:none!important;z-index:2147483632!important;display:none}",
      ".bgm-a11y-mask-top.is-visible,.bgm-a11y-mask-bottom.is-visible{display:block!important}",
      ".bgm-a11y-mask-top{top:0!important;border-bottom:4px solid #1d4ed8!important}",
      ".bgm-a11y-mask-bottom{bottom:0!important;border-top:4px solid #10b981!important}",
      ".bgm-a11y-guide-bar{position:fixed!important;left:0!important;right:0!important;height:12px;background:rgba(251,191,36,.38);border-top:2px solid #b91c1c;border-bottom:2px solid #b91c1c;pointer-events:none!important;z-index:2147483635!important;display:none}",
      ".bgm-a11y-guide-bar.is-visible{display:block!important}",
      "body.bgm-a11y-sat-low :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){filter:saturate(.75)!important}",
      "body.bgm-a11y-sat-high :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){filter:saturate(2.1)!important}",
      "body.bgm-a11y-sat-gray :not(.bgm-a11y-panel):not(.bgm-a11y-panel *):not(.bgm-a11y-fab):not(.bgm-a11y-fab *){filter:grayscale(100%)!important}"
    ].join("");
    document.head.appendChild(style);
  }

  function updateReadingAids(clientY) {
    if (typeof clientY === "number") lastMouseY = clientY;
    var maskTop = document.getElementById("bgm-a11y-mask-top");
    var maskBottom = document.getElementById("bgm-a11y-mask-bottom");
    var guideBar = document.getElementById("bgm-a11y-guide-bar");
    var windowHalf = 46;
    var topHeight = Math.max(0, lastMouseY - windowHalf);
    var bottomTop = Math.min(window.innerHeight, lastMouseY + windowHalf);

    if (maskTop && maskBottom) {
      maskTop.style.height = topHeight + "px";
      maskBottom.style.top = bottomTop + "px";
      maskBottom.style.height = Math.max(0, window.innerHeight - bottomTop) + "px";
    }
    if (guideBar) {
      guideBar.style.top = (lastMouseY - 6) + "px";
    }
  }

  function ensureReadingAids() {
    if (!document.body) return;
    if (!document.getElementById("bgm-a11y-mask-top")) {
      var topEl = document.createElement("div");
      topEl.id = "bgm-a11y-mask-top";
      topEl.className = "bgm-a11y-mask-top";
      document.body.appendChild(topEl);
    }
    if (!document.getElementById("bgm-a11y-mask-bottom")) {
      var bottomEl = document.createElement("div");
      bottomEl.id = "bgm-a11y-mask-bottom";
      bottomEl.className = "bgm-a11y-mask-bottom";
      document.body.appendChild(bottomEl);
    }
    if (!document.getElementById("bgm-a11y-guide-bar")) {
      var guideEl = document.createElement("div");
      guideEl.id = "bgm-a11y-guide-bar";
      guideEl.className = "bgm-a11y-guide-bar";
      document.body.appendChild(guideEl);
    }
    if (!document.__bgmA11yMouseBound) {
      document.__bgmA11yMouseBound = true;
      document.addEventListener("mousemove", function (e) {
        updateReadingAids(e.clientY);
      });
    }
    updateReadingAids(lastMouseY);
  }

  function clampPosition(left, top) {
    var pad = 10, size = 62;
    return {
      left: Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - size - pad)),
      top: Math.min(Math.max(pad, top), Math.max(pad, window.innerHeight - size - pad))
    };
  }

  function applyPosition(fab) {
    if (!fab) return;
    if (state.pos && typeof state.pos.left === "number" && typeof state.pos.top === "number") {
      var c = clampPosition(state.pos.left, state.pos.top);
      fab.style.left = c.left + "px";
      fab.style.top = c.top + "px";
      fab.style.bottom = "auto";
    } else {
      fab.style.left = "20px";
      fab.style.top = "auto";
      fab.style.bottom = "92px";
    }
  }

  function enableDrag(fab) {
    var dragging = false, moved = false, startX = 0, startY = 0, originLeft = 0, originTop = 0;
    fab.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      var r = fab.getBoundingClientRect();
      dragging = true; moved = false; startX = e.clientX; startY = e.clientY;
      originLeft = r.left; originTop = r.top;
      fab.setPointerCapture(e.pointerId);
      fab.classList.add("is-dragging");
    });
    fab.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      var next = clampPosition(originLeft + dx, originTop + dy);
      fab.style.left = next.left + "px"; fab.style.top = next.top + "px"; fab.style.bottom = "auto";
    });
    function finish(e) {
      if (!dragging) return;
      dragging = false; fab.classList.remove("is-dragging");
      if (fab.hasPointerCapture(e.pointerId)) fab.releasePointerCapture(e.pointerId);
      if (moved) {
        var r = fab.getBoundingClientRect();
        state.pos = clampPosition(r.left, r.top);
        saveState();
        fab.dataset.ignoreNextClick = "1";
      }
    }
    fab.addEventListener("pointerup", finish);
    fab.addEventListener("pointercancel", finish);
  }

  function buildUI() {
    if (!document.body || document.getElementById("bgm-a11y-fab")) return;

    var fab = document.createElement("button");
    fab.id = "bgm-a11y-fab";
    fab.type = "button";
    fab.className = "bgm-a11y-fab";
    fab.setAttribute("aria-label", "Abrir menu de accesibilidad");
    fab.innerHTML = CHEF_HAT_SVG;

    var panel = document.createElement("aside");
    panel.id = "bgm-a11y-panel";
    panel.className = "bgm-a11y-panel";
    panel.innerHTML =
      '<div class="bgm-a11y-header">' +
      '<div><h2 class="bgm-a11y-title">Menu de accesibilidad</h2><span class="bgm-a11y-subtitle">BURGER\'S G&amp;M · Niveles escalables</span></div>' +
      '<button type="button" class="bgm-a11y-close" id="bgm-a11y-close">x</button>' +
      "</div>" +
      '<div class="bgm-a11y-body">' +
      '<div class="bgm-a11y-switch-row"><span>Widget de gran tamano</span><button type="button" class="bgm-a11y-toggle" id="bgm-a11y-large-widget" aria-pressed="false"></button></div>' +
      '<div class="bgm-a11y-grid" id="bgm-a11y-grid"></div>' +
      '<button type="button" class="bgm-a11y-close" id="bgm-a11y-close" aria-label="Cerrar menu">&times;</button>' +
      "</div>";

    document.body.appendChild(fab);
    document.body.appendChild(panel);
    ensureReadingAids();

    var grid = panel.querySelector("#bgm-a11y-grid");
    grid.innerHTML = TILES_META.map(function (t) {
      var stepsCount = LEVELS[t.key].length - 1;
      var bars = "";
      for (var i = 1; i <= stepsCount; i++) bars += '<span class="bgm-a11y-step" data-step-index="' + i + '"></span>';
      return '<button type="button" class="bgm-a11y-tile" data-a11y-key="' + t.key + '" aria-pressed="false"><span class="bgm-a11y-check">v</span><span class="bgm-a11y-tile-icon">' + t.icon + '</span><span class="bgm-a11y-tile-label">' + LEVELS[t.key][0].label + '</span><span class="bgm-a11y-steps" style="grid-template-columns:repeat(' + stepsCount + ',minmax(0,1fr));">' + bars + "</span></button>";
    }).join("");

    enableDrag(fab);

    fab.addEventListener("click", function () {
      if (fab.dataset.ignoreNextClick === "1") { delete fab.dataset.ignoreNextClick; return; }
      state.open = !state.open;
      applyState();
    });
    panel.querySelector("#bgm-a11y-close").addEventListener("click", function () { state.open = false; applyState(); });
    panel.querySelector("#bgm-a11y-large-widget").addEventListener("click", function () { state.largeWidget = !state.largeWidget; saveState(); applyState(); });
    grid.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-a11y-key]");
      if (!btn) return;
      var key = btn.getAttribute("data-a11y-key");
      state.levels[key] = ((state.levels[key] || 0) + 1) % LEVELS[key].length;
      saveState(); applyState();
    });
    panel.querySelector("#bgm-a11y-reset").addEventListener("click", function () {
      state.levels = Object.assign({}, defaultLevels);
      saveState(); applyState();
    });
  }

  function applyState() {
    var html = document.documentElement, body = document.body;
    var panel = document.getElementById("bgm-a11y-panel"), fab = document.getElementById("bgm-a11y-fab");
    if (!panel || !fab || !body) return;
    applyPosition(fab);
    panel.classList.toggle("is-open", Boolean(state.open));
    panel.classList.toggle("is-large", Boolean(state.largeWidget));
    var largeBtn = document.getElementById("bgm-a11y-large-widget");
    if (largeBtn) largeBtn.setAttribute("aria-pressed", String(Boolean(state.largeWidget)));

    var allClasses = [];
    Object.keys(LEVELS).forEach(function (k) { LEVELS[k].forEach(function (s) { if (s.cssClass) allClasses.push(s.cssClass); }); });
    allClasses.forEach(function (cls) { html.classList.remove(cls); body.classList.remove(cls); });

    Object.keys(LEVELS).forEach(function (key) {
      var lvl = state.levels[key] || 0;
      var stepObj = LEVELS[key][lvl] || LEVELS[key][0];
      if (stepObj.cssClass) {
        if (key === "textScale" || key === "contrast") html.classList.add(stepObj.cssClass);
        else body.classList.add(stepObj.cssClass);
      }
    });

    ensureReadingAids();
    var cursorLvl = state.levels.bigCursor || 0;
    var maskTop = document.getElementById("bgm-a11y-mask-top");
    var maskBottom = document.getElementById("bgm-a11y-mask-bottom");
    var guideBar = document.getElementById("bgm-a11y-guide-bar");
    if (maskTop && maskBottom) {
      maskTop.classList.toggle("is-visible", cursorLvl === 3);
      maskBottom.classList.toggle("is-visible", cursorLvl === 3);
    }
    if (guideBar) {
      guideBar.classList.toggle("is-visible", cursorLvl === 4);
    }

    var tiles = panel.querySelectorAll("[data-a11y-key]");
    for (var i = 0; i < tiles.length; i++) {
      var btn = tiles[i], key = btn.getAttribute("data-a11y-key"), lvl = state.levels[key] || 0;
      var stepObj = LEVELS[key][lvl] || LEVELS[key][0];
      btn.classList.toggle("is-active", lvl > 0);
      btn.setAttribute("aria-pressed", String(lvl > 0));
      var labelEl = btn.querySelector(".bgm-a11y-tile-label");
      if (labelEl) labelEl.textContent = stepObj.label;
      var bars = btn.querySelectorAll(".bgm-a11y-step");
      for (var b = 0; b < bars.length; b++) bars[b].classList.toggle("is-filled", Number(bars[b].getAttribute("data-step-index")) <= lvl);
    }
  }

  function init() { injectStyles(); buildUI(); applyState(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.addEventListener("load", init);
  setInterval(function () { if (!document.getElementById("bgm-a11y-fab")) init(); }, 1500);
})();
