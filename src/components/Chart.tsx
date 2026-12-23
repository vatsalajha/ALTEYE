"use client";

import { useState } from "react";

export type Bar = { key: string; label: string; value: number; say: string; tone?: "quiet" | "hot" };
type Props = { bars: Bar[]; caption: string; unit: string; height?: number; limits?: { after: number; label: string }[]; labelEvery?: number; direct?: number[] };

/** Columns on one axis, with a value on hover, focus or tap, and the same numbers as a table below. */
export function Chart({ bars, caption, unit, height = 230, limits = [], labelEvery = 1, direct = [] }: Props) {
  const [at, setAt] = useState<number | null>(null);
  const W = 1000;
  const top = limits.length ? 48 : 24;
  const max = Math.max(...bars.map((b) => b.value), 1);
  const slot = W / bars.length;
  const y = (v: number) => top + (height - top) * (1 - v / max);
  const w = Math.min(slot - 2, 46);
  const shown = at === null ? null : bars[at]!;
  return (
    <figure className="chart">
      <figcaption className="sr">{caption}</figcaption>
      <div style={{ position: "relative" }} onPointerLeave={() => setAt(null)}>
        <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ height }} role="group" aria-label={caption}>
          {bars.map((b, i) => {
            const h = Math.max(height - y(b.value), b.value > 0 ? 2 : 0);
            const x = i * slot + (slot - w) / 2;
            return h > 0 && <rect key={b.key} className={`bar ${b.tone ?? ""}`} x={x} y={height - h} width={w} height={h} rx={h > 6 ? 3 : 0} />;
          })}
          {limits.map((l) => <line key={l.label} className="limit" x1={l.after * slot} x2={l.after * slot} y1={24} y2={height} vectorEffect="non-scaling-stroke" />)}
          <line className="axis" x1="0" x2={W} y1={height} y2={height} vectorEffect="non-scaling-stroke" />
          {bars.map((b, i) => <rect key={b.key} className="hit" x={i * slot} y="0" width={slot} height={height} tabIndex={0} role="img" aria-label={b.say} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} />)}
        </svg>
        {/* Text sits outside the stretched drawing, so letters keep their shape at any width. */}
        <div aria-hidden="true">
          {limits.map((l) => <span key={l.label} className="small" style={{ position: "absolute", top: 0, left: `${(l.after / bars.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap", fontWeight: 600 }}>{l.label}</span>)}
          {direct.map((i) => bars[i] && <span key={i} className="small num" style={{ position: "absolute", top: y(bars[i].value) - 22, left: `${((i + 1) / bars.length) * 100}%`, transform: "translateX(calc(-100% - 3px))", fontWeight: 650 }}>{bars[i].value.toLocaleString("en-US")}</span>)}
          {shown && <div className="tip" style={{ left: `clamp(80px, ${((at! + 0.5) / bars.length) * 100}%, calc(100% - 80px))`, top: Math.max(y(shown.value) - 8, 40) }}>{shown.say}</div>}
        </div>
      </div>
      <div aria-hidden="true" className="small soft num" style={{ position: "relative", height: 22 }}>
        {bars.map((b, i) => i % labelEvery === 0 && <span key={b.key} style={{ position: "absolute", top: 4, left: `${((i + 0.5) / bars.length) * 100}%`, transform: "translateX(-50%)", whiteSpace: "nowrap" }}>{b.label}</span>)}
      </div>
      <details className="small"><summary>Show as a table</summary>
        <div className="scroll"><table><thead><tr><th>{unit}</th><th className="r">Contracts and value</th></tr></thead><tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{b.label || b.key}</th><td className="r">{b.say}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
