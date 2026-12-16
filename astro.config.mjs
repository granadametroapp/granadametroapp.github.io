import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// /descargar/ and /en/download/ only send phones to their store, so they are not indexed.
const NOT_IN_SITEMAP = /\/(404|marketing|descargar|download)(\.html)?\/?$/;

const HTML_FILES = /\/(form|privacidad)$/;

/** The plugin drops ".html" and trailing slashes; the URLs must match each page's canonical. */
function withServedUrl(item) {
  if (HTML_FILES.test(item.url)) return { ...item, url: `${item.url}.html` };
  return { ...item, url: item.url.endsWith("/") ? item.url : `${item.url}/` };
}

export default defineConfig({
  site: "https://granadametro.com",
  // Keeps /form.html and /privacidad.html at the URLs the mobile app links to.
  build: { format: "preserve" },
  integrations: [
    sitemap({ filter: (page) => !NOT_IN_SITEMAP.test(page), serialize: withServedUrl }),
  ],
});
