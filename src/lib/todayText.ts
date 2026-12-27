import { fill, locale, type Lang } from "./i18n";
import type { DayTypeId, Service } from "./timetable";

/** The strings under timetable.today and timetable.todayDays in src/i18n. */
export interface TodayText {
  today: { running: string; lateNight: string; before: string; after: string; every: string; uncertain: string; specialEve: string };
  days: Record<DayTypeId, string>;
}

/** One or two sentences answering "is the metro running today, and until when?". */
export function todayText(service: Service, text: TodayText, lang: Lang): string {
  if (service.state === "specialEve") return text.today.specialEve;
  const values = { day: text.days[service.dayType], first: service.first, last: service.last };
  const sentences = [fill(text.today[service.state], values)];
  if (service.every !== undefined) {
    sentences.push(fill(text.today.every, { every: new Intl.NumberFormat(locale(lang)).format(service.every) }));
  }
  if (service.uncertain) sentences.push(text.today.uncertain);
  return sentences.join(" ");
}
