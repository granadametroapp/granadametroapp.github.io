import sitemap from "@astrojs/sitemap";
import { readFileSync } from "node:fs";
import { defineConfig } from "astro/config";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const schedule = readJson("./src/data/schedule.json");
const fares = readJson("./src/data/fares.json");

/** Pages whose content comes from data checked by hand on a known date. Others get no lastmod: a build date would be false. */
const LAST_CHECKED = [
  { pattern: /\/(horarios|en\/timetable)\/$/, date: schedule.checkedOn },
  { pattern: /\/(tarifas|en\/fares)\/$/, date: fares.checkedOn },
];

// /descargar/ and /en/download/ only send phones to their store, so they are not indexed.
const NOT_IN_SITEMAP = /\/(404|marketing|descargar|download)(\.html)?\/?$/;

const HTML_FILES = /\/(form|privacidad)$/;

/** The plugin drops ".html" and trailing slashes; the URLs must match each page's canonical. Adds lastmod where known. */
function withServedUrl(item) {
  if (HTML_FILES.test(item.url)) return { ...item, url: `${item.url}.html` };
  const url = item.url.endsWith("/") ? item.url : `${item.url}/`;
  const checked = LAST_CHECKED.find(({ pattern }) => pattern.test(url));
  return checked ? { ...item, url, lastmod: checked.date } : { ...item, url };
}

export default defineConfig({
  site: "https://granadametro.com",
  // Keeps /form.html and /privacidad.html at the URLs the mobile app links to.
  build: { format: "preserve" },
  integrations: [
    sitemap({ filter: (page) => !NOT_IN_SITEMAP.test(page), serialize: withServedUrl }),
  ],
});
