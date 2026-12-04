import { countStatuses, type CalendarStatus } from "./check-ins";
import { addDays, addMonths, formatMonth, formatWeek, monthOf, weekStart, type DayKey, type MonthKey } from "./days";

/** Clean, relapsed and unanswered days in a stretch of time, and how many days counted. */
export type Tally = { clean: number; relapsed: number; silent: number; days: number };

export const EMPTY_TALLY: Tally = { clean: 0, relapsed: 0, silent: 0, days: 0 };

/**
 * The days from `from` through `to` that count, as the history shows them: nothing before the person started, today
 * only once it's answered, and others' today not at all while it stays hidden.
 */
export function tally(from: DayKey, to: DayKey, status: (day: DayKey) => CalendarStatus): Tally {
  const statuses: CalendarStatus[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) statuses.push(status(day));
  const counts = countStatuses(statuses);
  return { ...counts, days: counts.clean + counts.relapsed + counts.silent };
}

export function addTallies(a: Tally, b: Tally): Tally {
  return { clean: a.clean + b.clean, relapsed: a.relapsed + b.relapsed, silent: a.silent + b.silent, days: a.days + b.days };
}

/** Share of counted days that were clean, or null when no day counted yet. */
export function rateOf(counts: Tally) {
  return counts.days > 0 ? counts.clean / counts.days : null;
}

export type Grouping = "semana" | "mes";

export type Period = {
  start: DayKey;
  /** "13 – 19 oct" or "Octubre de 2026" */
  label: string;
  /** "13 oct" or "oct", for the chart's axis. */
  short: string;
  current: boolean;
  counts: Tally;
  /** Everything from the first day through the end of this period. */
  cumulative: Tally;
};

const shortMonth = (day: DayKey) => new Intl.DateTimeFormat("es-MX", { month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(".", "");

/**
 * Every week (Monday first) or calendar month from the one holding `firstDay` through the one holding `today`,
 * oldest first, with that period's counts and the running total up to its end. Periods with no counted day (such as
 * a week whose only day so far is an unanswered today) are left out.
 */
export function periods(grouping: Grouping, firstDay: DayKey, today: DayKey, status: (day: DayKey) => CalendarStatus): Period[] {
  const result: Period[] = [];
  let cumulative = EMPTY_TALLY;
  const startOf = grouping === "semana" ? weekStart : (day: DayKey) => `${monthOf(day)}-01`;
  const next = grouping === "semana" ? (start: DayKey) => addDays(start, 7) : (start: DayKey) => `${addMonths(monthOf(start), 1)}-01`;
  const current = startOf(today);

  for (let start = startOf(firstDay); start <= current; start = next(start)) {
    const end = addDays(next(start), -1);
    const counts = tally(start < firstDay ? firstDay : start, end > today ? today : end, status);
    cumulative = addTallies(cumulative, counts);
    if (counts.days === 0) continue;
    result.push({
      start,
      label: grouping === "semana" ? formatWeek(start) : formatMonth(monthOf(start) as MonthKey),
      short: grouping === "semana" ? `${Number(start.slice(8))} ${shortMonth(start)}` : shortMonth(start),
      current: start === current,
      counts,
      cumulative,
    });
  }
  return result;
}

/** This week, this month and all time, each beside the period before it. */
export function summary(firstDay: DayKey, today: DayKey, status: (day: DayKey) => CalendarStatus) {
  const clamp = (from: DayKey, to: DayKey) => (to < firstDay ? EMPTY_TALLY : tally(from < firstDay ? firstDay : from, to, status));
  const week = weekStart(today);
  const month = `${monthOf(today)}-01`;
  const previousMonth = `${addMonths(monthOf(today), -1)}-01`;
  return {
    week: clamp(week, today),
    previousWeek: clamp(addDays(week, -7), addDays(week, -1)),
    month: clamp(month, today),
    previousMonth: clamp(previousMonth, addDays(month, -1)),
    allTime: clamp(firstDay, today),
  };
}
