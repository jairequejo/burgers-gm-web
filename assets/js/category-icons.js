const DEFAULT_CATEGORY_META = Object.freeze({
  color: "#c8232c",
  accent: "#f5a623",
  tagline: "Preparado al momento en nuestra cocina",
  iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="24" cy="26" r="14" stroke="currentColor" stroke-width="2.6"/>
    <circle cx="24" cy="26" r="9" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 3"/>
    <path d="M16 11v6M24 9v8M32 11v6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`
});

export const CATEGORY_META = Object.freeze({
  "Todas": Object.freeze({
    color: "#231714",
    accent: "#f5a623",
    tagline: "Toda la carta del local",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="7" y="8" width="14" height="14" rx="3.5" stroke="currentColor" stroke-width="2.6"/>
      <rect x="27" y="8" width="14" height="14" rx="3.5" stroke="currentColor" stroke-width="2.6"/>
      <rect x="7" y="26" width="14" height="14" rx="3.5" stroke="currentColor" stroke-width="2.6"/>
      <rect x="27" y="26" width="14" height="14" rx="3.5" stroke="currentColor" stroke-width="2.6"/>
    </svg>`
  }),
  "Hamburguesas": Object.freeze({
    color: "#c8232c",
    accent: "#f5a623",
    tagline: "Clásicas, especiales y la doble G&M con papas",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M9 21c0-7.5 6.7-12 15-12s15 4.5 15 12H9Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M18 14.5h.01M24 13h.01M30 15h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M7 25.5c2.2 0 2.2 2 4.3 2s2.2-2 4.3-2 2.2 2 4.3 2 2.2-2 4.3-2 2.2 2 4.3 2 2.2-2 4.3-2 2.2 2 4.3 2 2-2 4-2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="8" y="29.5" width="32" height="4.5" rx="2.2" stroke="currentColor" stroke-width="2.4"/>
      <path d="M10 34v3a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4v-3" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
    </svg>`
  }),
  "Salchipapas": Object.freeze({
    color: "#d97706",
    accent: "#fef3c7",
    tagline: "Crujientes papas, salchichas y salsas del local",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 24h24l-3 16H15l-3-16Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M15 24l-2-12h4l2 12M21 24l-.5-15h4l.5 15M27 24l1.5-14h4L31 24M33 24l2.5-10h3.5L36 24" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
      <ellipse cx="24" cy="32" rx="6" ry="2.6" stroke="currentColor" stroke-width="2"/>
    </svg>`
  }),
  "Pollo broaster": Object.freeze({
    color: "#b45309",
    accent: "#fde68a",
    tagline: "Crocante por fuera, jugoso con papas o chaufa",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M26 10c6 0 11 4.8 11 10.8 0 4.8-3.4 9.2-8.2 10.6l-3.4 1c-2.2.7-4.5-.2-5.7-2.1l-1.4-2.2c-1.1-1.7-1.1-3.9 0-5.7l1.8-2.9C21.8 14.3 23.5 10 26 10Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M18.8 29.5 12 36.3a2.6 2.6 0 1 0 3.7 3.7l6.8-6.8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="29" cy="18" r="1.5" fill="currentColor"/>
      <circle cx="32" cy="22" r="1.5" fill="currentColor"/>
    </svg>`
  }),
  "Chaufa": Object.freeze({
    color: "#9a3412",
    accent: "#fed7aa",
    tagline: "Al wok con pollo, chorizo o a lo pobre",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 23h32a16 16 0 0 1-32 0Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M18 39h12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M15 23c1.5-4 5-6 9-6s7.5 2 9 6" stroke="currentColor" stroke-width="2.2"/>
      <path d="M29 19l9-9M25 18l8-10" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>
    </svg>`
  }),
  "Alitas": Object.freeze({
    color: "#b91c1c",
    accent: "#fecaca",
    tagline: "BBQ, maracuyá o picantes con papas y ensalada",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M11 30c0-8 7-16 18-16 4.5 0 8 3 8 7.5 0 6.5-7 13.5-16.5 13.5-5.2 0-9.5-2.1-9.5-5Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M18 22c3-2 7-2.5 11-1.5M17 27c3-1 6-1 9-.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M14 14c1-2.5 3-4 5-4M20 11c1-2 2.5-3 4.5-3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`
  }),
  "Sándwiches": Object.freeze({
    color: "#c2410c",
    accent: "#ffedd5",
    tagline: "Panes calientes al paso, choripán y pollo",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M8 28 24 11l16 17H8Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M8 32h32v5a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3v-5Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="22" cy="22" r="1.6" fill="currentColor"/>
      <circle cx="27" cy="23" r="1.6" fill="currentColor"/>
    </svg>`
  }),
  "Filetes de pollo": Object.freeze({
    color: "#a16207",
    accent: "#fef08a",
    tagline: "A la plancha con papas, ensalada, royal o hawaiano",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <ellipse cx="24" cy="26" rx="16" ry="11" stroke="currentColor" stroke-width="2.6"/>
      <path d="M15 24c2.5-3 7-4 11-3.5 4 .5 7 3 7 5.5s-3.5 4.5-9 4.5c-5.5 0-9-2-9-6.5Z" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M20 22l4 5M25 21l4 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    </svg>`
  }),
  "Ensaladas de frutas": Object.freeze({
    color: "#15803d",
    accent: "#dcfce7",
    tagline: "Fruta fresca picada del día",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M9 24h30a15 15 0 0 1-30 0Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M17 39h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="18" cy="19" r="3.5" stroke="currentColor" stroke-width="2.2"/>
      <circle cx="27" cy="17" r="4" stroke="currentColor" stroke-width="2.2"/>
      <path d="M31 21c2-3 5-3 6-1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`
  }),
  "Bebidas": Object.freeze({
    color: "#6d28d9",
    accent: "#ede9fe",
    tagline: "Chicha morada, limonada, maracuyá e infusiones",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M15 16h18l-2.5 23h-13L15 16Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M24 16l4-8 5 1" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16.5 25h15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`
  }),
  "Jugos": Object.freeze({
    color: "#ea580c",
    accent: "#ffedd5",
    tagline: "Fruta natural recién licuada",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M16 17h16l-2 22H18l-2-22Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="32" cy="16" r="5" stroke="currentColor" stroke-width="2.2"/>
      <path d="M21 17V9l-4-1" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M17.5 27h13" stroke="currentColor" stroke-width="2.2"/>
    </svg>`
  }),
  "Batidos": Object.freeze({
    color: "#db2777",
    accent: "#fce7f3",
    tagline: "Cremosos con leche, fruta y ponche",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M15 19h18l-3 20H18l-3-20Z" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M15 19c0-4.5 4-8 9-8s9 3.5 9 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M26 11l3-4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M17 28h14" stroke="currentColor" stroke-width="2.2"/>
    </svg>`
  }),
  "Extras": Object.freeze({
    color: "#4d7c0f",
    accent: "#ecfccb",
    tagline: "Porciones de papas, chaufa y agregados",
    iconSvg: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="24" cy="24" r="14" stroke="currentColor" stroke-width="2.6"/>
      <path d="M24 16v16M16 24h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
    </svg>`
  })
});

export function getCategoryMeta(categoryName) {
  if (typeof categoryName === "string" && Object.hasOwn(CATEGORY_META, categoryName)) {
    return CATEGORY_META[categoryName];
  }
  return DEFAULT_CATEGORY_META;
}
