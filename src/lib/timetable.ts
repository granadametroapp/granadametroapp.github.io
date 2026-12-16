/** Weekdays covered by each day type in schedule.json. Holidays and their eves are not weekdays, so they are left out. */
const WEEKDAYS: Record<string, readonly string[]> = {
  monThu: ["Monday", "Tuesday", "Wednesday", "Thursday"],
  friEve: ["Friday"],
  sat: ["Saturday"],
  sunHol: ["Sunday"],
};

interface ScheduleDay { id: string; first: string; last: string }

/**
 * schema.org opening hours for a station. A closing time earlier than the opening time
 * means the service runs past midnight, which is how schema.org expects it.
 */
export function openingHours(schedule: { days: readonly ScheduleDay[] }) {
  return schedule.days.map((day) => {
    const dayOfWeek = WEEKDAYS[day.id];
    if (!dayOfWeek) throw new Error(`Unknown day type in schedule.json: ${day.id}`);
    return { "@type": "OpeningHoursSpecification", dayOfWeek: [...dayOfWeek], opens: day.first, closes: day.last };
  });
}
