// RFC 4180 CSV. Text starting with = + - @ gets a leading ' so Excel/Sheets show it instead of running it
// (post bodies and topic titles are free text).
type Cell = string | number | null | undefined;

const cell = (v: Cell) => {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (rows: Cell[][]) => rows.map((r) => r.map(cell).join(",") + "\r\n").join("");
