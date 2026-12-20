// Small server-rendered charts for Analytics. One series each, so no legend: the heading names it.
// Marks per the dataviz method: columns at most 12px wide with a 4px rounded top and square base,
// a hairline baseline, one number label (the peak), a tooltip on every column, and a table view nearby.
import type { Day } from "@/lib/analytics";

const W = 300, H = 132, TOP = 16, BOTTOM = 18;
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** A column whose top corners are rounded (r) and whose base sits square on the baseline. */
function column(x: number, w: number, base: number, h: number, r = 4) {
  if (h <= 0) return "";
  const k = Math.min(r, h, w / 2);
  return `M${x},${base} V${base - h + k} Q${x},${base - h} ${x + k},${base - h} H${x + w - k} Q${x + w},${base - h} ${x + w},${base - h + k} V${base} Z`;
}

export function DailyColumns({ title, days, value, noun }: { title: string; days: Day[]; value: (d: Day) => number; noun: string }) {
  const vals = days.map(value), max = Math.max(1, ...vals), total = vals.reduce((a, b) => a + b, 0);
  const peak = vals.indexOf(Math.max(...vals));
  const slot = W / days.length, bw = Math.min(12, slot * 0.6), base = H - BOTTOM, plot = base - TOP;
  return (
    <figure className="card p-4">
      <figcaption>
        <span className="text-sm font-medium">{title}</span>
        <span className="mt-1 block font-display text-3xl leading-none font-extrabold text-deep">{total.toLocaleString("en-IN")}</span>
        <span className="text-sm text-muted">in {days.length} days</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 block w-full" role="img" aria-label={`${title}, daily, ${shortDay(days[0].day)} to ${shortDay(days.at(-1)!.day)}. Peak ${vals[peak]} on ${shortDay(days[peak].day)}.`}>
        <line x1="0" x2={W} y1={base + 0.5} y2={base + 0.5} className="stroke-line" strokeWidth="1" />
        {days.map((d, i) => {
          const h = (vals[i] / max) * plot, x = i * slot + (slot - bw) / 2;
          return (
            <g key={d.day} className="group">
              <title>{`${shortDay(d.day)}: ${vals[i]} ${noun}`}</title>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              <path d={column(x, bw, base, h)} className="fill-bajra transition-colors group-hover:fill-deep" />
              {i === peak && vals[i] > 0 && (
                <text x={x + bw / 2} y={base - h - 5} textAnchor="middle" className="fill-ink text-[10px] font-semibold">{vals[i]}</text>
              )}
            </g>
          );
        })}
        <text x="0" y={H - 4} className="fill-muted text-[10px]">{shortDay(days[0].day)}</text>
        <text x={W} y={H - 4} textAnchor="end" className="fill-muted text-[10px]">{shortDay(days.at(-1)!.day)}</text>
      </svg>
    </figure>
  );
}

/** Horizontal bar inside a table cell; the number sits at the tip. */
export function InlineBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-3 rounded-r-[4px] bg-bajra" style={{ width: `${max ? Math.max(value ? 2 : 0, (100 * value) / max) * 0.7 : 0}%` }} aria-hidden />
      <span className="font-medium">{value}</span>
    </span>
  );
}

export { shortDay };
