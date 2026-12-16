import { SITE_URL } from "./config";
import { LANGS, type Lang } from "./i18n";

const paths = {
  home: { es: "/", en: "/en/" },
  stations: { es: "/estaciones/", en: "/en/stations/" },
  station: { es: "/estaciones/{slug}/", en: "/en/stations/{slug}/" },
  timetable: { es: "/horarios/", en: "/en/timetable/" },
  fares: { es: "/tarifas/", en: "/en/fares/" },
  download: { es: "/descargar/", en: "/en/download/" },
} as const;

export type Page = keyof typeof paths;

export const routeFor = (page: Page, lang: Lang, slug = ""): string => paths[page][lang].replace("{slug}", slug);

export const absoluteUrl = (path: string): string => new URL(path, SITE_URL).href;

export function alternates(page: Page, slug?: string): { hreflang: string; href: string }[] {
  const languages = LANGS.map((lang) => ({ hreflang: lang as string, href: absoluteUrl(routeFor(page, lang, slug)) }));
  return [...languages, { hreflang: "x-default", href: absoluteUrl(routeFor(page, "es", slug)) }];
}
