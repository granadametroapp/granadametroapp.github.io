import { describe, expect, it } from "vitest";
import schedule from "../../src/data/schedule.json";
import { dayTypeFor, openingHours, serviceAt } from "../../src/lib/timetable";

const holidays = schedule.holidays;
/** A moment in Granada: "2027-01-09T23:30" is read as Europe/Madrid local time (UTC+1 in winter, +2 in summer). */
const madrid = (local: string) => {
  const summer = Number(local.slice(5, 7)) >= 4 && Number(local.slice(5, 7)) <= 10;
  return new Date(`${local}:00${summer ? "+02:00" : "+01:00"}`);
};

describe("openingHours", () => {
  it("maps each day type to its weekdays, with the late nights closing after midnight", () => {
    expect(openingHours(schedule)).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday"], opens: "06:30", closes: "23:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Friday"], opens: "06:30", closes: "02:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday"], opens: "06:30", closes: "02:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Sunday"], opens: "06:30", closes: "23:00" },
    ]);
  });

  it("fails loudly on a day type it does not know", () => {
    expect(() => openingHours({ days: [{ id: "someday", first: "06:30", last: "23:00" }] })).toThrow("someday");
  });
});

describe("dayTypeFor", () => {
  it("follows the weekday on ordinary days", () => {
    expect(dayTypeFor("2027-01-11", holidays)).toEqual({ id: "monThu", uncertain: false }); // Monday
    expect(dayTypeFor("2027-01-14", holidays)).toEqual({ id: "monThu", uncertain: false }); // Thursday
    expect(dayTypeFor("2027-01-15", holidays)).toEqual({ id: "friEve", uncertain: false }); // Friday
    expect(dayTypeFor("2027-01-16", holidays)).toEqual({ id: "sat", uncertain: false });
    expect(dayTypeFor("2027-01-17", holidays)).toEqual({ id: "sunHol", uncertain: false });
  });

  it("uses Sunday hours on a holiday and late hours on a weekday holiday eve", () => {
    expect(dayTypeFor("2027-01-06", holidays)).toEqual({ id: "sunHol", uncertain: false }); // Epiphany, Wednesday
    expect(dayTypeFor("2027-01-05", holidays)).toEqual({ id: "friEve", uncertain: false }); // its eve, Tuesday
    expect(dayTypeFor("2027-05-26", holidays)).toEqual({ id: "friEve", uncertain: false }); // eve of Corpus
  });

  it("flags the cases the official timetable does not settle, choosing the earlier closing time", () => {
    expect(dayTypeFor("2027-01-01", holidays)).toEqual({ id: "sunHol", uncertain: true }); // holiday on a Friday
    expect(dayTypeFor("2027-05-01", holidays)).toEqual({ id: "sunHol", uncertain: true }); // holiday on a Saturday
    expect(dayTypeFor("2027-03-25", holidays)).toEqual({ id: "sunHol", uncertain: true }); // holiday that is also an eve
    expect(dayTypeFor("2027-02-28", holidays)).toEqual({ id: "sunHol", uncertain: true }); // Sunday before a Monday holiday
  });

  it("flags days past the end of the holiday calendar", () => {
    expect(dayTypeFor("2028-01-03", holidays)).toEqual({ id: "monThu", uncertain: true });
  });
});

describe("serviceAt", () => {
  it("gives today's last train and the current frequency while trains run", () => {
    expect(serviceAt(madrid("2027-01-16T23:30"), schedule)).toEqual({
      state: "running", dayType: "sat", first: "06:30", last: "02:00", every: 15, uncertain: false,
    });
    expect(serviceAt(madrid("2027-01-11T08:00"), schedule)).toMatchObject({ state: "running", dayType: "monThu", last: "23:00", every: 6.5 });
  });

  it("keeps the night service of the day before until it ends after midnight", () => {
    expect(serviceAt(madrid("2027-01-16T01:15"), schedule)).toEqual({
      state: "lateNight", dayType: "friEve", first: "06:30", last: "02:00", every: 15, uncertain: false,
    });
  });

  it("says when service starts in the early morning", () => {
    expect(serviceAt(madrid("2027-01-11T05:00"), schedule)).toEqual({
      state: "before", dayType: "monThu", first: "06:30", last: "23:00", uncertain: false,
    });
    expect(serviceAt(madrid("2027-01-17T03:00"), schedule)).toMatchObject({ state: "before", dayType: "sunHol" });
  });

  it("points to tomorrow once today's service is over", () => {
    expect(serviceAt(madrid("2027-01-14T23:30"), schedule)).toEqual({
      state: "after", dayType: "friEve", first: "06:30", last: "02:00", uncertain: false,
    });
  });

  it("works in Madrid time whatever the visitor's clock says, also in summer time", () => {
    // 21:30 UTC on a Saturday in July is 23:30 in Granada.
    expect(serviceAt(new Date("2027-07-10T21:30:00Z"), schedule)).toMatchObject({ state: "running", dayType: "sat", every: 15 });
  });
});

describe("Christmas Eve and New Year's Eve", () => {
  const newYear = { first: "01:00", every: 15 };

  it("closes at 21:15 every year, not at the normal holiday-eve time", () => {
    for (const time of ["2026-12-31T05:00", "2026-12-31T12:00", "2026-12-31T21:14", "2029-12-31T12:00"]) {
      expect(serviceAt(madrid(time), schedule)).toMatchObject({ state: "specialEve", last: "21:15", newYear });
    }
    const christmasEve = serviceAt(madrid("2027-12-24T12:00"), schedule);
    expect(christmasEve).toMatchObject({ state: "specialEve", last: "21:15" });
    expect(christmasEve.newYear).toBeUndefined();
  });

  it("gives New Year's night service from the early close to the normal first train", () => {
    for (const time of ["2026-12-31T21:15", "2026-12-31T23:30", "2027-01-01T00:30", "2027-01-01T03:00", "2027-01-01T06:29"]) {
      expect(serviceAt(madrid(time), schedule)).toMatchObject({ state: "newYearNight", newYear });
    }
    expect(serviceAt(madrid("2027-01-01T06:30"), schedule)).toMatchObject({ state: "running", dayType: "sunHol", last: "23:00" });
  });

  it("has no night service after Christmas Eve", () => {
    expect(serviceAt(madrid("2027-12-24T21:15"), schedule)).toMatchObject({ state: "after", dayType: "sunHol" });
    expect(serviceAt(madrid("2027-12-25T01:00"), schedule)).toMatchObject({ state: "before", dayType: "sunHol" });
  });

  it("announces the early close the night before, once that day's service is over", () => {
    expect(serviceAt(madrid("2026-12-30T22:00"), schedule)).toMatchObject({ state: "running", dayType: "monThu" });
    expect(serviceAt(madrid("2026-12-30T23:30"), schedule)).toMatchObject({ state: "specialEve", last: "21:15" });
  });

  it("still reports the late service of the night before when that night has one", () => {
    // 30 December 2028 is a Saturday, so its trains run until 02:00 on the 31st.
    expect(serviceAt(madrid("2028-12-31T01:00"), schedule)).toMatchObject({ state: "lateNight", dayType: "sat" });
  });
});

describe("holiday calendar", () => {
  it("lists real dates in order, inside the period it covers", () => {
    const dates = holidays.dates;
    for (const date of dates) expect(new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10)).toBe(date);
    expect([...dates].sort()).toEqual(dates);
    expect(dates.every((date) => date <= holidays.coversUntil)).toBe(true);
  });

  it("still covers today: add next year's holidays to schedule.json when this fails", () => {
    expect(new Date().toISOString().slice(0, 10) <= holidays.coversUntil).toBe(true);
  });
});
