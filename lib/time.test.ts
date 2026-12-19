import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIST, toISTInput, istDay, monthGrid, weekDays, nextSlotIST } from "./time.ts";

test("a datetime-local value is read as India time and stored as UTC", () => {
  assert.equal(parseIST("2026-12-20T10:00").toISOString(), "2026-12-20T04:30:00.000Z");
});

test("round-trips back to the picker value", () => {
  assert.equal(toISTInput(new Date("2026-12-20T04:30:00Z")), "2026-12-20T10:00");
});

test("a post at 1 am IST belongs to that IST day, not the previous UTC day", () => {
  assert.equal(istDay(new Date("2026-12-19T19:30:00Z")), "2026-12-20");
});

test("month grid starts on Monday and covers the whole month", () => {
  const g = monthGrid("2026-12-19");
  assert.equal(g[0], "2026-11-30"); // Monday before 1 Dec
  assert.ok(g.includes("2026-12-31"));
  assert.equal(g.length % 7, 0);
});

test("week is Monday to Sunday", () => {
  assert.deepEqual(weekDays("2026-12-19"), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
});

test("auto-approved posts go out at the next 10 am India time that is at least 2 hours away", () => {
  assert.equal(toISTInput(nextSlotIST(parseIST("2026-12-20T07:00"))), "2026-12-20T10:00");
  assert.equal(toISTInput(nextSlotIST(parseIST("2026-12-20T08:30"))), "2026-12-21T10:00");
  assert.equal(toISTInput(nextSlotIST(parseIST("2026-12-20T23:00"))), "2026-12-21T10:00");
});
