import { describe, expect, it } from "vitest";
import { absoluteUrl, alternates, routeFor } from "../../src/lib/routes";

describe("routes", () => {
  it("builds localized paths", () => {
    expect(routeFor("home", "es")).toBe("/");
    expect(routeFor("home", "en")).toBe("/en/");
    expect(routeFor("stations", "es")).toBe("/estaciones/");
    expect(routeFor("station", "en", "recogidas")).toBe("/en/stations/recogidas/");
    expect(routeFor("download", "es")).toBe("/descargar/");
    expect(routeFor("download", "en")).toBe("/en/download/");
  });

  it("lists both languages plus x-default as alternates", () => {
    expect(alternates("timetable")).toEqual([
      { hreflang: "es", href: "https://granadametro.com/horarios/" },
      { hreflang: "en", href: "https://granadametro.com/en/timetable/" },
      { hreflang: "x-default", href: "https://granadametro.com/horarios/" },
    ]);
  });

  it("makes absolute urls", () => {
    expect(absoluteUrl("/form.html")).toBe("https://granadametro.com/form.html");
  });
});
