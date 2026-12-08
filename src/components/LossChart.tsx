"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export interface ChartPoint {
  /** Sale size in USD. */
  x: number;
  /** Lowest and highest loss across samples, as fractions. null: no route or not measured. */
  lo: number | null;
  hi: number | null;
  noRoute: boolean;
}

export interface ChartSeries {
  id: string;
  name: string;
  tone: "s1" | "s2";
  points: ChartPoint[];
}

const GREEN_MAX = 0.05;
const YELLOW_MAX = 0.15;
const TICKS = [0, 0.01, 0.05, 0.15, 0.5, 1];
const M = { l: 44, r: 14, t: 26, b: 30 };

/** Stretches the scale near zero so small losses stay readable. The ticks say exactly where each value sits. */
const yv = (loss: number) => Math.log10(1 + Math.max(0, Math.min(1, loss)) * 100) / Math.log10(101);

function usd(n: number): string {
  if (n >= 1e6) return `$${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}k`;
  return `$${Math.round(n)}`;
}
function pct(f: number): string {
  const v = f * 100;
  return v < 10 ? `${v.toFixed(1)}%` : `${Math.round(v)}%`;
}

export function LossChart({ series, stressUsd }: { series: ChartSeries[]; stressUsd: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const h = w < 520 ? 230 : 280;
  const xs = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b), [series]);
  if (xs.length < 2) return <p className="muted small">Not enough measured sizes to draw a curve.</p>;

  const lo = Math.log10(xs[0]);
  const hi = Math.log10(xs[xs.length - 1]);
  const pw = w - M.l - M.r;
  const ph = h - M.t - M.b;
  const X = (x: number) => M.l + ((Math.log10(x) - lo) / (hi - lo || 1)) * pw;
  const Y = (l: number) => M.t + (1 - yv(l)) * ph;

  const decades: number[] = [];
  for (let d = Math.ceil(lo); d <= Math.floor(hi); d++) decades.push(10 ** d);

  const at = (s: ChartSeries, x: number) => s.points.find((p) => p.x === x);
  const hx = hover === null ? null : xs[hover];

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    let best = 0;
    let bd = Infinity;
    xs.forEach((x, i) => {
      const d = Math.abs(X(x) - px);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHover(best);
  }

  const tipLeft = hx === null ? 0 : Math.min(Math.max(X(hx), 105), w - 105);

  return (
    <div className="chart" ref={box}>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`Loss against sale size. ${series.map((s) => s.name).join(" and ")}. The table below has the same numbers.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        style={{ touchAction: "pan-y" }}
      >
        {/* label zones */}
        <rect className="band-g" x={M.l} y={Y(GREEN_MAX)} width={pw} height={Y(0) - Y(GREEN_MAX)} />
        <rect className="band-y" x={M.l} y={Y(YELLOW_MAX)} width={pw} height={Y(GREEN_MAX) - Y(YELLOW_MAX)} />

        {TICKS.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={M.l} x2={w - M.r} y1={Y(t)} y2={Y(t)} />
            <text x={M.l - 8} y={Y(t) + 4} textAnchor="end">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {decades.map((d) => (
          <text key={d} x={X(d)} y={h - 8} textAnchor="middle">{usd(d)}</text>
        ))}
        <line className="axis" x1={M.l} x2={w - M.r} y1={Y(0)} y2={Y(0)} />

        {stressUsd !== null && stressUsd >= xs[0] && stressUsd <= xs[xs.length - 1] && (
          <g>
            <line className="stress-line" x1={X(stressUsd)} x2={X(stressUsd)} y1={M.t} y2={Y(0)} />
            <text x={X(stressUsd)} y={12} textAnchor={X(stressUsd) > w - 80 ? "end" : "middle"} dx={X(stressUsd) > w - 80 ? -6 : 0}>
              Stress {usd(stressUsd)}
            </text>
          </g>
        )}

        {series.map((s) => {
          const pts = s.points.filter((p) => p.hi !== null && p.lo !== null).sort((a, b) => a.x - b.x);
          const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.hi!).toFixed(1)}`).join("");
          const range =
            pts.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.hi!).toFixed(1)}`).join("") +
            [...pts].reverse().map((p) => `L${X(p.x).toFixed(1)},${Y(p.lo!).toFixed(1)}`).join("") +
            "Z";
          return (
            <g key={s.id} className={s.tone}>
              {pts.length > 1 && <path className="rng" d={range} />}
              {pts.length > 1 && <path className="ln" d={line} />}
              {s.points.map((p) =>
                p.hi !== null ? (
                  <circle key={p.x} className="dot" cx={X(p.x)} cy={Y(p.hi)} r={4.5} />
                ) : p.noRoute ? (
                  <g key={p.x} transform={`translate(${X(p.x)},${M.t + 4})`} strokeWidth={2} strokeLinecap="round">
                    <path d="M-4 -4 4 4M4 -4-4 4" fill="none" />
                  </g>
                ) : null,
              )}
            </g>
          );
        })}

        {hx !== null && <line className="cross" x1={X(hx)} x2={X(hx)} y1={M.t} y2={Y(0)} />}
      </svg>

      {hx !== null && (
        <div className="tip" style={{ left: tipLeft, top: 8 }} role="status">
          <b>Sale of {usd(hx)}</b>
          {series.map((s) => {
            const p = at(s, hx);
            const text = !p ? "not measured" : p.hi === null ? (p.noRoute ? "no route" : "not measured") : p.lo === p.hi || Math.abs((p.hi ?? 0) - (p.lo ?? 0)) < 0.005 ? pct(p.hi) : `${pct(p.lo!)}-${pct(p.hi)}`;
            return (
              <div key={s.id}>
                <span><i className={s.tone === "s1" ? "bg1" : "bg2"} />{s.name}</span>
                <span className="num">{text}</span>
              </div>
            );
          })}
        </div>
      )}

      <div className="chart-legend" style={{ marginTop: 10 }}>
        {series.map((s) => (
          <span key={s.id}><i className={s.tone === "s1" ? "bg1" : "bg2"} />{s.name}</span>
        ))}
        <span className="muted tiny">The shaded band is the range across samples. An × means no route at that size.</span>
      </div>
      <div className="zone-legend" style={{ marginTop: 6 }}>
        <span><i style={{ background: "var(--green-bg)", border: "1px solid var(--green-line)" }} />GREEN zone: loss up to 5%</span>
        <span><i style={{ background: "var(--yellow-bg)", border: "1px solid var(--yellow-line)" }} />YELLOW zone: up to 15%</span>
        <span>The vertical scale is stretched near zero so small losses are visible.</span>
      </div>
    </div>
  );
}
