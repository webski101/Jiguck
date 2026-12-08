/** A plain SVG line of daily closes. Decorative; the numbers beside it carry the meaning. */
export function Sparkline({ series, label }: { series: [number, number][]; label: string }) {
  if (series.length < 2) return null;
  const w = 320;
  const h = 70;
  const vals = series.map((p) => p[1]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const pts = series
    .map((p, i) => `${((i / (series.length - 1)) * w).toFixed(1)},${(h - 4 - ((p[1] - lo) / span) * (h - 8)).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="spark" role="img" aria-label={label} preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
