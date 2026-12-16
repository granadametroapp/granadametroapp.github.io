// Replaces the timetable's general intro with today's answer, worked out in Granada time.
// Without JavaScript (and for crawlers) the general intro stays, so the page still answers the question.
import schedule from "../data/schedule.json";
import type { Lang } from "../lib/i18n";
import { serviceAt } from "../lib/timetable";
import { todayText, type TodayText } from "../lib/todayText";

const element = document.querySelector<HTMLElement>("[data-today]");
if (element?.dataset.text && element.dataset.lang) {
  try {
    const text = JSON.parse(element.dataset.text) as TodayText;
    element.textContent = todayText(serviceAt(new Date(), schedule), text, element.dataset.lang as Lang);
    element.dataset.today = "shown";
  } catch (error) {
    // Keep the general intro; it is correct, just not specific to today.
    console.error("Could not work out today's timetable", error);
  }
}
