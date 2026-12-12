import en from "../i18n/en.json";
import es from "../i18n/es.json";

export type Lang = "es" | "en";
export const LANGS: readonly Lang[] = ["es", "en"];

const dictionaries: Record<Lang, typeof es> = { es, en };

export const useText = (lang: Lang) => dictionaries[lang];

/** Replace `{name}` placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));
}

export const locale = (lang: Lang) => (lang === "es" ? "es-ES" : "en-GB");

export const formatPrice = (amount: number, lang: Lang) =>
  new Intl.NumberFormat(locale(lang), { style: "currency", currency: "EUR" }).format(amount);

export const formatDate = (isoDate: string, lang: Lang) =>
  new Intl.DateTimeFormat(locale(lang), { dateStyle: "long", timeZone: "UTC" }).format(new Date(isoDate));
