import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import es from "../../src/i18n/es.json";
import { todayText } from "../../src/lib/todayText";

const esText = { today: es.timetable.today, days: es.timetable.todayDays };
const enText = { today: en.timetable.today, days: en.timetable.todayDays };

describe("todayText", () => {
  it("says the last train and the current frequency while trains run", () => {
    const service = { state: "running", dayType: "sat", first: "06:30", last: "02:00", every: 15, uncertain: false } as const;
    expect(todayText(service, esText, "es")).toBe(
      "Hoy rige el horario de sábados: el último metro sale de Albolote y Armilla a las 02:00. Ahora pasa cada 15 minutos.",
    );
    expect(todayText(service, enText, "en")).toBe(
      "Today the Saturday timetable applies: the last train leaves Albolote and Armilla at 02:00. Right now trains run every 15 minutes.",
    );
  });

  it("writes fractional frequencies the local way", () => {
    const service = { state: "running", dayType: "monThu", first: "06:30", last: "23:00", every: 8.5, uncertain: false } as const;
    expect(todayText(service, esText, "es")).toContain("cada 8,5 minutos");
    expect(todayText(service, enText, "en")).toContain("every 8.5 minutes");
  });

  it("covers the night after midnight, the early morning and the end of service", () => {
    expect(todayText({ state: "lateNight", dayType: "friEve", first: "06:30", last: "02:00", every: 15, uncertain: false }, esText, "es")).toBe(
      "Esta noche sigue el horario de viernes y vísperas de festivo: el último metro sale de Albolote y Armilla a las 02:00. Ahora pasa cada 15 minutos.",
    );
    expect(todayText({ state: "before", dayType: "monThu", first: "06:30", last: "23:00", uncertain: false }, esText, "es")).toBe(
      "Hoy rige el horario de lunes a jueves: el primer metro sale a las 06:30 y el último a las 23:00.",
    );
    expect(todayText({ state: "after", dayType: "friEve", first: "06:30", last: "02:00", uncertain: false }, enText, "en")).toBe(
      "Today's service has finished. Tomorrow the Friday and holiday eve timetable applies: the first train leaves at 06:30.",
    );
  });

  it("adds a warning when the official timetable doesn't settle the day", () => {
    const text = todayText({ state: "running", dayType: "sunHol", first: "06:30", last: "23:00", every: 11, uncertain: true }, esText, "es");
    expect(text.endsWith(es.timetable.today.uncertain)).toBe(true);
  });

  it("only asks people to check on Christmas Eve and New Year's Eve, without the normal hours", () => {
    const service = { state: "specialEve", dayType: "friEve", first: "06:30", last: "02:00", uncertain: true } as const;
    expect(todayText(service, esText, "es")).toBe(es.timetable.today.specialEve);
    expect(todayText(service, enText, "en")).toBe(en.timetable.today.specialEve);
    expect(todayText(service, esText, "es")).not.toContain("02:00");
  });
});
