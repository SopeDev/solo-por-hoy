import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calendarStatus } from "./check-ins";
import type { DayKey } from "./days";
import { periods, rateOf, summary, tally } from "./stats";

const statusFor = (entries: Record<string, boolean>, startDay: DayKey, today: DayKey, isMe = true) => {
  const answers = new Map(Object.entries(entries));
  return (day: DayKey) => calendarStatus(day, { answers, startDay, isMe }, today);
};

describe("stats", () => {
  it("counts unanswered days against the clean rate, and today only once answered", () => {
    const status = statusFor({ "2026-10-01": false, "2026-10-02": true, "2026-10-04": false }, "2026-10-01", "2026-10-05");
    const counts = tally("2026-10-01", "2026-10-05", status);
    assert.deepEqual(counts, { clean: 2, relapsed: 1, silent: 1, days: 4 });
    assert.equal(rateOf(counts), 0.5);
    assert.equal(rateOf(tally("2026-10-05", "2026-10-05", status)), null);
  });

  it("leaves others' today out while it's hidden", () => {
    const status = statusFor({ "2026-10-04": false, "2026-10-05": true }, "2026-10-04", "2026-10-05", false);
    assert.deepEqual(tally("2026-10-04", "2026-10-05", status), { clean: 1, relapsed: 0, silent: 0, days: 1 });
  });

  it("compares this week and month with the ones before", () => {
    // Thursday 2026-10-15; the week started Monday the 12th.
    const status = statusFor({ "2026-09-29": true, "2026-09-30": false, "2026-10-08": false, "2026-10-12": false, "2026-10-13": false, "2026-10-14": true }, "2026-09-29", "2026-10-15");
    const result = summary("2026-09-29", "2026-10-15", status);
    assert.deepEqual(result.week, { clean: 2, relapsed: 1, silent: 0, days: 3 });
    assert.deepEqual(result.previousWeek, { clean: 1, relapsed: 0, silent: 6, days: 7 });
    assert.deepEqual(result.previousMonth, { clean: 1, relapsed: 1, silent: 0, days: 2 });
    assert.equal(result.month.days, 14);
    assert.equal(result.allTime.days, 16);
  });

  it("splits history into weeks and months with a running total", () => {
    const status = statusFor({ "2026-10-29": false, "2026-10-30": true, "2026-11-02": false }, "2026-10-29", "2026-11-02");
    const weeks = periods("semana", "2026-10-29", "2026-11-02", status);
    assert.deepEqual(weeks.map((week) => [week.start, week.counts.clean, week.counts.days, week.cumulative.days]), [
      ["2026-10-26", 1, 4, 4],
      ["2026-11-02", 1, 1, 5],
    ]);
    assert.equal(weeks[1].current, true);
    const months = periods("mes", "2026-10-29", "2026-11-02", status);
    assert.deepEqual(months.map((month) => [month.short, month.counts.days, month.cumulative.clean]), [
      ["oct", 3, 1],
      ["nov", 2, 2],
    ]);
  });

  it("skips a period with nothing counted yet", () => {
    // Monday, unanswered.
    const status = statusFor({ "2026-11-01": false }, "2026-11-01", "2026-11-02");
    assert.deepEqual(periods("semana", "2026-11-01", "2026-11-02", status).map((week) => week.start), ["2026-10-26"]);
  });
});
