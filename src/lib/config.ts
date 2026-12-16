export const SITE_URL = "https://granadametro.com";
export const API_BASE = "https://api.granadametro.com";
export const ARRIVALS_URL = `${API_BASE}/metro/llegadas`;
export const STATUS_URL = `${API_BASE}/metro/estado`;
export const WS_URL = "wss://api.granadametro.com/ws/metro";

export const APP_STORE_ID = "6757682003";
export const APP_STORE_URL = `https://apps.apple.com/es/app/granadametro/id${APP_STORE_ID}`;
export const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.josedelosrios.MetroGranadaApp";

export const TEAM = ["José de los Ríos", "Marcos Baena Solar", "Adolfo Martínez Olmedo", "Pablo Delgado Galera"] as const;

/** Dark-mode iOS screenshot shown in the home hero. Drop the file in public/images/app/. */
export const HERO_SCREENSHOT = { src: "/images/app/screenshot-ios-dark.webp", width: 828, height: 1792 } as const;

/**
 * GoatCounter endpoint for cookieless visit counts, e.g. "https://<code>.goatcounter.com/count".
 * Empty means no analytics script is added to the pages.
 */
export const GOATCOUNTER_URL = "https://granadametro.goatcounter.com/count";
