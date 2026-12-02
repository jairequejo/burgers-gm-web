(() => {
  const banner = document.getElementById("menuInstall");
  const action = document.getElementById("menuInstallAction");
  const help = document.getElementById("menuInstallHelp");
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const mobile = ios || /Android/i.test(navigator.userAgent);
  if (!mobile || navigator.standalone || window.matchMedia("(display-mode: standalone)").matches) return;

  const dismissalKey = "burgers-gm-menu-install-dismissed";
  try {
    if (sessionStorage.getItem(dismissalKey)) return;
  } catch {
    // The banner is still usable when storage is blocked.
  }

  let installPrompt;
  function dismiss() {
    banner.hidden = true;
    try {
      sessionStorage.setItem(dismissalKey, "1");
    } catch {
      // The banner stays hidden on this page even when storage is blocked.
    }
  }

  window.addEventListener("beforeinstallprompt", event => {
    if (banner.hidden) return;
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener("appinstalled", dismiss);

  action.addEventListener("click", async () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      action.disabled = true;
      try {
        const { outcome } = await prompt.prompt();
        if (outcome === "accepted") dismiss();
        return;
      } catch {
        // Fall back to the browser menu if the native prompt is unavailable.
      } finally {
        action.disabled = false;
      }
    }

    help.textContent = ios
      ? "En Safari, toca Compartir y elige «Agregar a pantalla de inicio»."
      : "Abre el menú del navegador y elige «Instalar aplicación» o «Agregar a la pantalla principal».";
    help.hidden = false;
    action.setAttribute("aria-expanded", "true");
  });

  document.getElementById("menuInstallClose").addEventListener("click", dismiss);
  banner.hidden = false;
})();
