// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver...) that the site's pages changed.
// Run after a deploy: node scripts/indexnow.mjs [sitemap URL]
// It never fails the deploy: problems are reported as GitHub Actions warnings.
import { INDEXNOW_KEY } from "./indexnow-key.mjs";

const HOST = "granadametro.com";
const SITEMAP = process.argv[2] ?? `https://${HOST}/sitemap-0.xml`;
const ENDPOINT = "https://api.indexnow.org/indexnow";

const warn = (message) => console.log(`::warning title=IndexNow::${message}`);

async function sitemapUrls() {
  const response = await fetch(SITEMAP);
  if (!response.ok) throw new Error(`sitemap returned ${response.status}`);
  const xml = await response.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
}

async function main() {
  const urlList = await sitemapUrls();
  if (urlList.length === 0) throw new Error(`no URLs in ${SITEMAP}`);
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList }),
  });
  // 200 and 202 both mean accepted; anything else is worth a look but not a failed deploy.
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow returned ${response.status}: ${await response.text()}`);
  }
  console.log(`IndexNow accepted ${urlList.length} URLs (HTTP ${response.status}).`);
}

main().catch((error) => warn(error.message));
