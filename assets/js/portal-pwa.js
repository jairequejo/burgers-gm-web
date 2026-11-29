/* El enlace identifica el icono instalable. Supabase determina el puesto al ingresar. */
(() => {
  const stations = new Set(["gerencia", "mesas", "cocina", "reparto"]);
  const requested = new URLSearchParams(location.search).get("app");
  const station = stations.has(requested) ? requested : "equipo";
  const label = station.charAt(0).toUpperCase() + station.slice(1);
  const icon = "../assets/icons/pwa/" + (station === "equipo" ? "carta" : station);
  function addLink(rel, href, sizes) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    if (sizes) link.sizes = sizes;
    document.head.append(link);
  }
  addLink("manifest", "apps/" + station + ".webmanifest");
  addLink("icon", icon + "-192.png", "192x192");
  addLink("apple-touch-icon", icon + "-180.png", "180x180");
  const appleTitle = document.createElement("meta");
  appleTitle.name = "apple-mobile-web-app-title";
  appleTitle.content = "G&M " + label;
  document.head.append(appleTitle);

  if (station === "equipo") return;
  document.title = "G&M " + label + " · Portal del equipo";
  let installPrompt;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    document.getElementById("stationInstall").hidden = true;
  });
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("loginTitle").textContent = "Acceso a " + label;
    const logo = document.querySelector(".login-brand-logo");
    logo.src = icon + "-192.png";
    logo.alt = "G&M " + label;
    logo.classList.add("station-app-logo");
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) return;
    document.getElementById("stationInstall").hidden = false;
    const button = document.getElementById("installStation");
    button.textContent = "Instalar app de " + label;
    button.addEventListener("click", async () => {
      const help = document.getElementById("installHelp");
      if (installPrompt) {
        const prompt = installPrompt;
        installPrompt = null;
        try {
          await prompt.prompt();
          await prompt.userChoice;
          return;
        } catch { /* El navegador puede retirar el aviso de instalación. */ }
      }
      const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      help.textContent = appleMobile
        ? "En Safari, toca Compartir y luego Agregar a inicio."
        : "Abre el menú del navegador y elige Instalar aplicación o Agregar a la pantalla principal, si aparece.";
    });
  });
})();
