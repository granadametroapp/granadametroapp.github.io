// Checks the built site: metadata, structured data, sitemap and internal links.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { INDEXNOW_KEY } from "./indexnow-key.mjs";

const DIST = fileURLToPath(new URL("../dist", import.meta.url));
const SITE = "https://granadametro.com";
const NOT_INDEXED = ["/404.html", "/marketing.html", "/descargar/", "/en/download/"];
const MAX_DESCRIPTION = 175;
const errors = [];
const fail = (page, message) => errors.push(`${page}: ${message}`);

const files = readdirSync(DIST, { recursive: true }).map(String).filter((file) => file.endsWith(".html"));
const pathOf = (file) => `/${file.replaceAll("\\", "/")}`.replace(/\/index\.html$/, "/");
const pages = new Map(files.map((file) => [pathOf(file), new JSDOM(readFileSync(join(DIST, file), "utf8")).window.document]));

const isServed = (path) => {
  const file = join(DIST, decodeURIComponent(path), path.endsWith("/") ? "index.html" : "");
  return existsSync(file) && statSync(file).isFile();
};
const content = (doc, selector, attribute) => doc.querySelector(selector)?.getAttribute(attribute) ?? "";
const alternatesOf = (doc) => new Map([...doc.querySelectorAll('link[rel="alternate"]')].map((l) => [l.hreflang, l.getAttribute("href")]));

function checkUnique(seen, page, kind, value) {
  if (!value) return fail(page, `missing ${kind}`);
  if (seen.has(value)) fail(page, `${kind} repeated from ${seen.get(value)}`);
  seen.set(value, page);
}

const titles = new Map();
const descriptions = new Map();
const canonicals = new Set();

for (const [path, doc] of pages) {
  for (const node of doc.querySelectorAll("a[href], link[href], img[src], script[src]")) {
    const url = new URL(node.getAttribute("href") ?? node.getAttribute("src"), SITE + path);
    if (url.origin !== SITE) continue;
    if (!isServed(url.pathname)) fail(path, `broken link ${url.pathname}`);
    else if (url.hash && !pages.get(url.pathname)?.getElementById(url.hash.slice(1))) fail(path, `broken anchor ${url.pathname}${url.hash}`);
  }
  if (NOT_INDEXED.includes(path)) continue;

  checkUnique(titles, path, "title", doc.title);
  const description = content(doc, 'meta[name="description"]', "content");
  checkUnique(descriptions, path, "description", description);
  if (description.length > MAX_DESCRIPTION) fail(path, `description has ${description.length} characters`);
  if (doc.querySelectorAll("h1").length !== 1) fail(path, "needs exactly one h1");
  if (doc.querySelector('meta[name="robots"]')) fail(path, "has a robots meta tag");

  const canonical = content(doc, 'link[rel="canonical"]', "href");
  if (canonical !== SITE + path) fail(path, `canonical is ${canonical}`);
  canonicals.add(canonical);

  for (const [lang, href] of alternatesOf(doc)) {
    const target = pages.get(new URL(href).pathname);
    if (!target) fail(path, `hreflang ${lang} points to missing ${href}`);
    else if (![...alternatesOf(target).values()].includes(canonical)) fail(path, `hreflang ${lang} is not reciprocal`);
  }
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      if (!JSON.parse(script.textContent)["@type"]) fail(path, "JSON-LD without @type");
    } catch {
      fail(path, "invalid JSON-LD");
    }
  }
}

// Structured data that specific pages must carry.
const jsonLdTypes = (doc) =>
  [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap((script) => {
    try {
      return [JSON.parse(script.textContent)];
    } catch {
      return [];
    }
  });
const FAQ_PAGES = ["/horarios/", "/en/timetable/", "/tarifas/", "/en/fares/"];
for (const path of FAQ_PAGES) {
  const doc = pages.get(path);
  const found = jsonLdTypes(doc).map((data) => data["@type"]);
  for (const type of ["BreadcrumbList", "WebPage", "FAQPage"]) if (!found.includes(type)) fail(path, `missing ${type} JSON-LD`);

  // Google requires the FAQ data to match what the page shows.
  const faq = jsonLdTypes(doc).find((data) => data["@type"] === "FAQPage");
  const shown = [...doc.querySelectorAll("[data-faq] h3")].map((h3) => h3.textContent.trim());
  const questions = faq?.mainEntity?.map((entry) => entry.name) ?? [];
  if (JSON.stringify(shown) !== JSON.stringify(questions)) fail(path, "FAQPage questions differ from the visible FAQ");
  for (const entry of faq?.mainEntity ?? []) {
    if (/\{\w+\}/.test(entry.acceptedAnswer.text)) fail(path, `unfilled placeholder in FAQ answer: ${entry.acceptedAnswer.text}`);
  }
}
for (const [path, doc] of pages) {
  if (!/^\/(en\/stations|estaciones)\/[^/]+\/$/.test(path)) continue;
  const station = jsonLdTypes(doc).find((data) => data["@type"] === "TrainStation");
  if (!station?.openingHoursSpecification?.length) fail(path, "TrainStation without opening hours");
}

// /llms.txt summarises the site for AI assistants; its links must work.
const llmsPath = join(DIST, "llms.txt");
if (!existsSync(llmsPath)) fail("/llms.txt", "missing");
else {
  for (const [, href] of readFileSync(llmsPath, "utf8").matchAll(/\]\((https:\/\/granadametro\.com[^)]*)\)/g)) {
    if (!isServed(new URL(href).pathname)) fail("/llms.txt", `broken link ${href}`);
  }
}

const indexNowKeyFile = join(DIST, `${INDEXNOW_KEY}.txt`);
if (!existsSync(indexNowKeyFile) || readFileSync(indexNowKeyFile, "utf8").trim() !== INDEXNOW_KEY) fail(`/${INDEXNOW_KEY}.txt`, "IndexNow key file missing or wrong");

const sitemapXml = readFileSync(join(DIST, "sitemap-0.xml"), "utf8");
for (const path of ["/horarios/", "/en/timetable/", "/tarifas/", "/en/fares/"]) {
  if (!new RegExp(`<loc>${SITE}${path}</loc><lastmod>`).test(sitemapXml)) fail(path, "no lastmod in the sitemap");
}

const sitemap = new Set([...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
for (const url of canonicals.difference(sitemap)) fail(url, "missing from the sitemap");
for (const url of sitemap.difference(canonicals)) fail(url, "in the sitemap but not a canonical page");
for (const path of ["/form.html", "/privacidad.html", "/marketing.html"]) if (!pages.has(path)) fail(path, "old URL no longer exists");

if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`${pages.size} pages checked, ${canonicals.size} indexable.`);
