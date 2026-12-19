// DB stores UTC. Everything the founder sees or types is Asia/Kolkata (UTC+5:30, no DST).
const IST_MS = 5.5 * 3600_000;
const DAY_MS = 86400_000;

/** "2026-12-20T10:00" typed in a datetime-local input (India time) -> real instant */
export const parseIST = (local: string) => new Date(`${local}:00+05:30`);

/** instant -> "2026-12-20T10:00" for a datetime-local input */
export const toISTInput = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 16);

/** instant -> "2026-12-20" (the India calendar day) */
export const istDay = (d: Date) => toISTInput(d).slice(0, 10);

/** instant -> "Sun 20 Dec, 10:00 am" */
export const fmtIST = (d: Date | null) =>
  d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "-";

export const istTime = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

// Calendar-day arithmetic on "YYYY-MM-DD" strings, done in UTC so the server's own timezone never matters.
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => fromMs(toMs(day) + n * DAY_MS);
const mondayOf = (day: string) => addDays(day, -((new Date(toMs(day)).getUTCDay() + 6) % 7));

export const weekDays = (day: string) => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i));

export function monthGrid(day: string): string[] {
  const first = day.slice(0, 8) + "01";
  const nextMonth = new Date(toMs(first));
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const last = addDays(fromMs(nextMonth.getTime()), -1);
  const days: string[] = [];
  for (let d = mondayOf(first); toMs(d) <= toMs(last) || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Default for the schedule picker: 10 minutes from now, rounded up to the minute. */
export const tenMinutesFromNow = () => new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 10 * 60_000);
export const daysAgo = (n: number) => Date.now() - n * DAY_MS;

/** Next 10:00 India time at least 2 hours away: auto-approved posts leave the founder time to unschedule. */
export function nextSlotIST(now: Date) {
  let d = parseIST(`${istDay(now)}T10:00`);
  while (d.getTime() < now.getTime() + 2 * 3600_000) d = new Date(d.getTime() + DAY_MS);
  return d;
}
