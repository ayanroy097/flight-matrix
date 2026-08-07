import assert from "node:assert/strict";
import test from "node:test";
import { addDays, datesInMonth, daysBetween, monthBounds, stayPairs } from "../src/lib/date";

test("monthBounds handles November 2026", () => {
  assert.deepEqual(monthBounds("2026-11"), { first: "2026-11-01", last: "2026-11-30" });
});

test("datesInMonth enumerates every date", () => {
  const dates = datesInMonth("2026-11");
  assert.equal(dates.length, 30);
  assert.equal(dates[0], "2026-11-01");
  assert.equal(dates.at(-1), "2026-11-30");
});

test("return may fall in December", () => {
  assert.equal(addDays("2026-11-25", 10), "2026-12-05");
  assert.equal(daysBetween("2026-11-25", "2026-12-05"), 10);
});

test("stayPairs creates all 10-15 day combinations", () => {
  const pairs = stayPairs("2026-11", 10, 15);
  assert.equal(pairs.length, 30 * 6);
  assert.deepEqual(pairs[0], {
    outboundDate: "2026-11-01",
    returnDate: "2026-11-11",
    stayDays: 10,
  });
  assert.deepEqual(pairs.at(-1), {
    outboundDate: "2026-11-30",
    returnDate: "2026-12-15",
    stayDays: 15,
  });
});
