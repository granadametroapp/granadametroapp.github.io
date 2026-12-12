// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { isFreshStatus, parseArrivals, parseStatus, renderArrivals, selectDirections, type BoardText } from "../../src/lib/board";

const text: BoardText = {
  towards: { Albolote: "Dirección Albolote", Armilla: "Dirección Armilla" },
  arrivingAtTerminus: "Llegadas a esta parada",
  now: "Llegando",
  minutes: "{n} min",
  empty: "Sin trenes previstos",
};

const raw = [
  {
    parada: { linea: "1", id: "116", nombre: "Recogidas" },
    proximos: [
      { direccion: "Armilla", minutos: 16 },
      { direccion: "Albolote", minutos: 6 },
      { direccion: "Armilla", minutos: 0 },
    ],
  },
  { parada: { linea: "1", id: "101", nombre: "Albolote" }, proximos: [{ direccion: "Albolote", minutos: 12 }] },
];

describe("parseArrivals", () => {
  it("keeps valid stops and drops malformed trains", () => {
    const parsed = parseArrivals([
      { parada: { id: "116" }, proximos: [{ direccion: "Armilla", minutos: 2 }, { direccion: "Marte", minutos: 1 }, { direccion: "Armilla", minutos: "x" }, null] },
      { nope: true },
      null,
    ]);
    expect(parsed).toEqual([{ id: "116", trains: [{ direction: "Armilla", minutes: 2 }] }]);
  });

  it("returns null when the payload is not a list", () => {
    expect(parseArrivals({ error: "x" })).toBeNull();
  });
});

describe("selectDirections", () => {
  const arrivals = parseArrivals(raw)!;

  it("groups by direction and sorts by time", () => {
    expect(selectDirections(arrivals, "116")).toEqual([
      { direction: "Albolote", minutes: [6] },
      { direction: "Armilla", minutes: [0, 16] },
    ]);
  });

  it("returns only the direction that exists at the ends of the line", () => {
    expect(selectDirections(arrivals, "101").map((d) => d.direction)).toEqual(["Albolote"]);
    expect(selectDirections(arrivals, "126").map((d) => d.direction)).toEqual(["Albolote"]);
  });
});

describe("renderArrivals", () => {
  let list: HTMLElement;
  beforeEach(() => {
    list = document.createElement("div");
  });

  it("writes one group per direction with readable times", () => {
    renderArrivals(list, selectDirections(parseArrivals(raw)!, "116"), "116", text);
    const groups = [...list.querySelectorAll("[data-direction]")];
    expect(groups.map((g) => g.querySelector("h3")!.textContent)).toEqual(["Dirección Albolote", "Dirección Armilla"]);
    expect([...groups[1].querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Llegando", "16 min"]);
  });

  it("says so when a direction has no trains", () => {
    renderArrivals(list, [{ direction: "Armilla", minutes: [] }], "116", text);
    expect(list.textContent).toContain("Sin trenes previstos");
  });

  it("labels trains at the Albolote terminus as arrivals", () => {
    renderArrivals(list, selectDirections(parseArrivals(raw)!, "101"), "101", text);
    expect(list.querySelector("h3")!.textContent).toBe("Llegadas a esta parada");
  });

  it("replaces the previous content", () => {
    const directions = selectDirections(parseArrivals(raw)!, "116");
    renderArrivals(list, directions, "116", text);
    renderArrivals(list, directions, "116", text);
    expect(list.querySelectorAll("[data-direction]")).toHaveLength(2);
  });
});

describe("service status", () => {
  const now = Date.parse("2026-12-12T20:05:00Z");

  it("accepts a valid status and rejects anything else", () => {
    const status = { normal: false, texto: "Retrasos puntuales", actualizado: "2026-12-12T20:04:00Z" };
    expect(parseStatus(status)).toEqual({ normal: false, text: "Retrasos puntuales", updatedAt: Date.parse(status.actualizado) });
    expect(parseStatus({ normal: "yes" })).toBeNull();
    expect(parseStatus(null)).toBeNull();
  });

  it("ignores a status that is too old to trust", () => {
    expect(isFreshStatus({ normal: true, text: "", updatedAt: now - 60_000 }, now)).toBe(true);
    expect(isFreshStatus({ normal: true, text: "", updatedAt: now - 3_600_000 }, now)).toBe(false);
  });
});
