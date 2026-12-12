import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import es from "../../src/i18n/es.json";
import fares from "../../src/data/fares.json";
import schedule from "../../src/data/schedule.json";
import { nearestSellPoints, neighbours, sellPoints, stations } from "../../src/lib/stations";

function keys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, `${prefix}.${key}`));
}

describe("stations", () => {
  it("has the 26 stops of the line, in order, with unique ids and slugs", () => {
    expect(stations.map((s) => s.id)).toEqual(Array.from({ length: 26 }, (_, i) => String(101 + i)));
    expect(new Set(stations.map((s) => s.slug)).size).toBe(26);
    for (const s of stations) expect(s.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("has coordinates inside the Granada area", () => {
    for (const s of stations) {
      expect(s.lat).toBeGreaterThan(37.1);
      expect(s.lat).toBeLessThan(37.25);
      expect(s.lon).toBeGreaterThan(-3.7);
      expect(s.lon).toBeLessThan(-3.55);
    }
  });

  it("translates every point of interest", () => {
    for (const s of stations) expect(s.pointsOfInterest.en).toHaveLength(s.pointsOfInterest.es.length);
  });

  it("knows the neighbours, with none past either end of the line", () => {
    expect(neighbours(stations[0])).toEqual({ previous: null, next: stations[1] });
    expect(neighbours(stations[25])).toEqual({ previous: stations[24], next: null });
    expect(neighbours(stations[5])).toEqual({ previous: stations[4], next: stations[6] });
  });
});

describe("nearestSellPoints", () => {
  it("returns the closest shops first, within the radius", () => {
    const found = nearestSellPoints(stations[15], 3, 1000);
    expect(found.length).toBe(3);
    const distances = found.map((f) => f.distance);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(Math.max(...distances)).toBeLessThanOrEqual(1000);
  });

  it("returns nothing when no shop is close enough", () => {
    expect(nearestSellPoints(stations[15], 3, 0)).toEqual([]);
  });

  it("loads every sell point", () => {
    expect(sellPoints).toHaveLength(166);
  });
});

describe("translations", () => {
  it("has the same keys in Spanish and English", () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });

  it("has text for every timetable day, card and fare", () => {
    for (const day of schedule.days) expect(es.timetable.days).toHaveProperty(day.id);
    for (const card of fares.cards) expect(es.fares.cards).toHaveProperty(card.id);
    for (const fare of fares.fares) expect(es.fares.items).toHaveProperty(fare.id);
  });
});
