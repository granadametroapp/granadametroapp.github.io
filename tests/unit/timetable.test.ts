import { describe, expect, it } from "vitest";
import schedule from "../../src/data/schedule.json";
import { openingHours } from "../../src/lib/timetable";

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
