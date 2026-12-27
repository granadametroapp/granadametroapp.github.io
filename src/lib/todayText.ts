import { fill, locale, type Lang } from "./i18n";
import type { DayTypeId, Service } from "./timetable";

/** The strings under timetable.today and timetable.todayDays in src/i18n. */
export interface TodayText {
  today: { running: string; lateNight: string; before: string; after: string; every: string; uncertain: string; specialEve: string; newYear: string; specialCheck: string };
  days: Record<DayTypeId, string>;
}

/** The early close on Christmas Eve and New Year's Eve, and the trains on New Year's night. */
function specialText(service: Service, text: TodayText, lang: Lang): string {
  const sentences: string[] = [];
  if (service.state === "specialEve") sentences.push(fill(text.today.specialEve, { last: service.last }));
  if (service.newYear) {
    const every = new Intl.NumberFormat(locale(lang)).format(service.newYear.every);
    sentences.push(fill(text.today.newYear, { first: service.newYear.first, every }));
  }
  return [...sentences, text.today.specialCheck].join(" ");
}

/** One or two sentences answering "is the metro running today, and until when?". */
export function todayText(service: Service, text: TodayText, lang: Lang): string {
  if (service.state === "specialEve" || service.state === "newYearNight") return specialText(service, text, lang);
  const values = { day: text.days[service.dayType], first: service.first, last: service.last };
  const sentences = [fill(text.today[service.state], values)];
  if (service.every !== undefined) {
    sentences.push(fill(text.today.every, { every: new Intl.NumberFormat(locale(lang)).format(service.every) }));
  }
  if (service.uncertain) sentences.push(text.today.uncertain);
  return sentences.join(" ");
}
