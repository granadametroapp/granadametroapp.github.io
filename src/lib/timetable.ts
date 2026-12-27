/** Weekdays covered by each day type in schedule.json. Holidays and their eves are not weekdays, so they are left out. */
const WEEKDAYS: Record<string, readonly string[]> = {
  monThu: ["Monday", "Tuesday", "Wednesday", "Thursday"],
  friEve: ["Friday"],
  sat: ["Saturday"],
  sunHol: ["Sunday"],
};

const TIME_ZONE = "Europe/Madrid";
const MINUTES_PER_DAY = 24 * 60;

export type DayTypeId = "monThu" | "friEve" | "sat" | "sunHol";
interface ScheduleDay { id: string; first: string; last: string }
interface ScheduleDayWithFrequencies extends ScheduleDay { frequencies: readonly (readonly (string | number)[])[] }
export interface NewYearService { first: string; every: number }
export interface Holidays {
  coversUntil: string;
  dates: readonly string[];
  /** 'MM-DD' days, every year, that close at a time of their own instead of the usual holiday-eve one. */
  specialEves: { dates: readonly string[]; last: string };
  /** Service on 1 January starts in the small hours, at its own frequency until the normal first train. */
  newYear: NewYearService;
}
export interface Schedule { days: readonly ScheduleDayWithFrequencies[]; holidays: Holidays }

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

/** Dates are 'YYYY-MM-DD' strings for the Granada calendar day. */
function addDays(isoDate: string, n: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
const weekday = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`).getUTCDay();

/**
 * Which timetable applies on a date. The official timetable only names the four day types, so where a day
 * fits two of them (a holiday on a Friday or Saturday, a holiday or Sunday that is also an eve) it takes the
 * earlier closing time and flags the answer as uncertain. Days past the holiday calendar are uncertain too.
 */
export function dayTypeFor(isoDate: string, holidays: Holidays): { id: DayTypeId; uncertain: boolean } {
  const isHoliday = holidays.dates.includes(isoDate);
  const isEve = holidays.dates.includes(addDays(isoDate, 1));
  const day = weekday(isoDate);
  const outsideCalendar = isoDate > holidays.coversUntil;
  if (isHoliday) return { id: "sunHol", uncertain: day === 5 || day === 6 || isEve };
  if (day === 6) return { id: "sat", uncertain: outsideCalendar };
  if (day === 0) return { id: "sunHol", uncertain: isEve || outsideCalendar };
  if (day === 5 || isEve) return { id: "friEve", uncertain: outsideCalendar };
  return { id: "monThu", uncertain: outsideCalendar };
}

const isSpecialEve = (isoDate: string, holidays: Holidays) => holidays.specialEves.dates.includes(isoDate.slice(5));

const isNewYear = (isoDate: string) => isoDate.endsWith("-01-01");

/** Granada's calendar date and minutes since midnight, whatever the visitor's time zone. */
function madridClock(now: Date): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** Minutes on the service day's own clock: times before the first train belong to the night after it. */
const serviceMinutes = (time: string, first: string) => {
  const minutes = toMinutes(time);
  return minutes < toMinutes(first) ? minutes + MINUTES_PER_DAY : minutes;
};

function frequencyAt(day: ScheduleDayWithFrequencies, minutes: number): number | undefined {
  const slot = day.frequencies.find(([from, to]) => {
    const start = serviceMinutes(String(from), day.first);
    const end = serviceMinutes(String(to), day.first);
    return minutes >= start && minutes < end;
  });
  return slot ? Number(slot[2]) : undefined;
}

export type ServiceState = "running" | "lateNight" | "before" | "after" | "specialEve" | "newYearNight";
export interface Service {
  state: ServiceState;
  /** The day type the answer is about: the service running now, about to start, or tomorrow's once today's is over. */
  dayType: DayTypeId;
  first: string;
  last: string;
  /** Minutes between trains, only while trains run. */
  every?: number;
  uncertain: boolean;
  /** Set when the answer should also say when trains come back on New Year's night. */
  newYear?: NewYearService;
}

/**
 * What the metro is doing at `now`: running (and how often), finishing last night's late service, or not yet/no longer
 * running. "specialEve" is Christmas Eve or New Year's Eve, or the night before one; "newYearNight" goes from the early
 * close on 31 December to the normal first train on 1 January.
 */
export function serviceAt(now: Date, schedule: Schedule): Service {
  const dayOf = (id: DayTypeId) => {
    const day = schedule.days.find((d) => d.id === id);
    if (!day) throw new Error(`schedule.json has no day type ${id}`);
    return day;
  };
  const describe = (state: ServiceState, type: { id: DayTypeId; uncertain: boolean }, every?: number): Service => {
    const day = dayOf(type.id);
    return { state, dayType: type.id, first: day.first, last: day.last, ...(every === undefined ? {} : { every }), uncertain: type.uncertain };
  };

  const { specialEves, newYear } = schedule.holidays;
  const specialEve = (isoDate: string): Service => ({
    ...describe("specialEve", { id: dayTypeFor(isoDate, schedule.holidays).id, uncertain: true }),
    last: specialEves.last,
    ...(isNewYear(addDays(isoDate, 1)) ? { newYear } : {}),
  });
  const newYearNight = (): Service => ({ ...describe("newYearNight", { id: "sunHol", uncertain: true }), first: newYear.first, newYear });

  const { date, minutes } = madridClock(now);
  const previousDate = addDays(date, -1);
  const nextDate = addDays(date, 1);
  const yesterday = dayTypeFor(previousDate, schedule.holidays);
  const yesterdayDay = dayOf(yesterday.id);
  const lateMinutes = minutes + MINUTES_PER_DAY;
  const closedEarly = isSpecialEve(previousDate, schedule.holidays);
  if (!closedEarly && lateMinutes < serviceMinutes(yesterdayDay.last, yesterdayDay.first)) {
    return describe("lateNight", yesterday, frequencyAt(yesterdayDay, lateMinutes));
  }

  const today = dayTypeFor(date, schedule.holidays);
  const todayDay = dayOf(today.id);
  const closesEarly = isSpecialEve(date, schedule.holidays);
  if (closesEarly && minutes < toMinutes(specialEves.last)) return specialEve(date);
  if (minutes < toMinutes(todayDay.first)) return isNewYear(date) ? newYearNight() : describe("before", today);
  if (closesEarly || minutes >= serviceMinutes(todayDay.last, todayDay.first)) {
    if (isNewYear(nextDate)) return newYearNight();
    if (isSpecialEve(nextDate, schedule.holidays)) return specialEve(nextDate);
    return describe("after", dayTypeFor(nextDate, schedule.holidays));
  }
  return describe("running", today, frequencyAt(todayDay, minutes));
}
