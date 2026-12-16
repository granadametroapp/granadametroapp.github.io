import type { Lang } from "./i18n";
import { absoluteUrl } from "./routes";

export interface Crumb { name: string; path: string }

export const breadcrumbList = (crumbs: readonly Crumb[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: absoluteUrl(crumb.path) })),
});

/** A page whose facts were last checked against the official site on `checkedOn` (YYYY-MM-DD). */
export const webPage = (page: { name: string; description: string; path: string; lang: Lang; checkedOn: string }) => ({
  "@type": "WebPage",
  name: page.name,
  description: page.description,
  url: absoluteUrl(page.path),
  inLanguage: page.lang,
  dateModified: page.checkedOn,
  isPartOf: { "@type": "WebSite", name: "Granada Metro App", url: absoluteUrl("/") },
});
