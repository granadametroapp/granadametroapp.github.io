import type { APIRoute } from "astro";
import fares from "../data/fares.json";
import schedule from "../data/schedule.json";
import { formatPrice, useText, type Lang } from "../lib/i18n";
import { absoluteUrl, routeFor } from "../lib/routes";
import { stations } from "../lib/stations";

// /llms.txt: a plain summary of the site for AI assistants (https://llmstxt.org).
// Built from the same data as the pages, so hours and prices can't drift.

const OFFICIAL_SITE = "https://metropolitanogranada.es";

const TEXT = {
  es: {
    heading: "En español",
    about: `Web y app gratuitas y no oficiales del Metro de Granada (España), hechas por un equipo independiente. La información oficial está en ${OFFICIAL_SITE}.`,
    hours: "Horario (salidas desde las cabeceras, Albolote y Armilla)",
    from: "de",
    to: "a",
    fares: "Precios",
    stops: `Las ${stations.length} paradas de la línea 1, de norte a sur`,
    pages: "Páginas",
    checked: "Horarios revisados el {schedule}; tarifas revisadas el {fares}, con la web oficial.",
  },
  en: {
    heading: "In English",
    about: `Free, unofficial website and app for the Granada metro (Spain), made by an independent team. Official information is at ${OFFICIAL_SITE}.`,
    hours: "Opening hours (departures from both ends of the line, Albolote and Armilla)",
    from: "from",
    to: "to",
    fares: "Fares",
    stops: `The ${stations.length} stops on line 1, north to south`,
    pages: "Pages",
    checked: "Timetable checked on {schedule}; fares checked on {fares}, against the official website.",
  },
} as const;

const link = (name: string, path: string) => `- [${name}](${absoluteUrl(path)})`;

function section(lang: Lang): string {
  const t = useText(lang);
  const x = TEXT[lang];
  const days: Record<string, string> = t.timetable.days;
  const items: Record<string, { name: string }> = t.fares.items;
  return [
    `## ${x.heading}`,
    "",
    x.about,
    "",
    `### ${x.hours}`,
    "",
    ...schedule.days.map((day) => `- ${days[day.id]}: ${x.from} ${day.first} ${x.to} ${day.last}`),
    "",
    `### ${x.fares}`,
    "",
    ...fares.fares.map((fare) => `- ${items[fare.id].name}: ${formatPrice(fare.price, lang)}`),
    "",
    `### ${x.stops}`,
    "",
    ...stations.map((s) => link(s.name, routeFor("station", lang, s.slug))),
    "",
    `### ${x.pages}`,
    "",
    link(t.timetable.heading, routeFor("timetable", lang)),
    link(t.fares.heading, routeFor("fares", lang)),
    link(t.stations.heading, routeFor("stations", lang)),
    link(t.download.heading, routeFor("download", lang)),
    "",
    x.checked.replace("{schedule}", schedule.checkedOn).replace("{fares}", fares.checkedOn),
  ].join("\n");
}

export const GET: APIRoute = () => {
  const body = [
    "# Granada Metro App",
    "",
    "> Próximos metros en tiempo real, horarios, tarifas y paradas del Metro de Granada. Live train times, timetable, fares and stops for the Granada metro.",
    "",
    section("es"),
    "",
    section("en"),
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
