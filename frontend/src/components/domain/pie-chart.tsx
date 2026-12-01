"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils/format";

export interface PieSlice {
  label: string;
  value: number;
  /** `accent` = the "achieved" slice, `muted` = the remainder. */
  tone: "accent" | "muted" | "over";
  /** Replaces the amount + share text in the legend (used for "Over plan by ₹X", where the slice itself is 0). */
  valueText?: string;
}

// Every var() carries a literal fallback so the slices and legend swatches never
// render black/invisible if a stale cached stylesheet doesn't define `--pie-*`
// yet (seen in a browser that had cached the pre-pie globals.css).
const TONE_VAR: Record<PieSlice["tone"], string> = {
  accent: "var(--pie-accent, #2a78d6)",
  muted: "var(--pie-muted, #d6cfc9)",
  over: "var(--pie-over, #eb6834)",
};
const PIE_SURFACE = "var(--pie-surface, #ffffff)";

/**
 * Dependency-free SVG pie (Final Query #11). Slices are separated by a 2px
 * surface-coloured gap, each slice's amount + share is printed in the legend
 * (so identity is never colour-only), hovering a slice or legend row shows its
 * figure, and the SVG carries an `aria-label` summary for screen readers.
 * Colours are CSS variables (`--pie-*`, defined in globals.css) so dark mode
 * swaps in one place.
 */
export function PieChart({ title, subtitle, slices, headline, compact = false }: { title: string; subtitle?: string; slices: PieSlice[]; headline?: { label: string; value: string }; compact?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + Math.max(x.value, 0), 0);
  const R = 70;
  const C = 80;

  const arcs = (() => {
    if (total <= 0) return [];
    let angle = -Math.PI / 2;
    return slices.map((s) => {
      const frac = Math.max(s.value, 0) / total;
      const start = angle;
      const end = angle + frac * Math.PI * 2;
      angle = end;
      return { frac, start, end };
    });
  })();

  const point = (a: number) => `${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`;
  const summary = slices.map((s) => `${s.label} ${formatINR(s.value)}`).join(", ");

  return (
    <Card className={compact ? "flex flex-col gap-3 p-4" : "flex flex-col gap-4 p-5"} data-testid="pie-card">
      <div>
        <h3 className="font-heading text-base font-semibold text-ink">{title}</h3>
        {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
        {headline && (
          <p className="mt-2 text-xs text-ink-muted">
            {headline.label} <span className="ml-1 text-lg font-semibold text-ink">{headline.value}</span>
          </p>
        )}
      </div>

      {total <= 0 ? (
        <p className={compact ? "py-6 text-center text-sm text-ink-muted" : "py-10 text-center text-sm text-ink-muted"}>No data yet for this selection.</p>
      ) : (
        <div className={compact ? "flex flex-col items-start gap-3" : "flex flex-wrap items-center gap-5"}>
          <svg viewBox="0 0 160 160" className={compact ? "h-32 w-32 shrink-0" : "h-40 w-40 shrink-0"} role="img" aria-label={`${title}: ${summary}`}>
            {arcs.map((a, i) => {
              const s = slices[i]!;
              if (a.frac <= 0) return null;
              const common = {
                fill: TONE_VAR[s.tone],
                stroke: PIE_SURFACE,
                strokeWidth: 2,
                opacity: hover === null || hover === i ? 1 : 0.55,
                onMouseEnter: () => setHover(i),
                onMouseLeave: () => setHover(null),
              };
              if (a.frac >= 0.9999) return <circle key={i} cx={C} cy={C} r={R} {...common} />;
              const large = a.end - a.start > Math.PI ? 1 : 0;
              return <path key={i} d={`M ${C} ${C} L ${point(a.start)} A ${R} ${R} 0 ${large} 1 ${point(a.end)} Z`} {...common} />;
            })}
          </svg>
          <ul className={compact ? "flex w-full flex-col gap-1.5 text-sm" : "flex min-w-[10rem] flex-1 flex-col gap-2 text-sm"}>
            {slices.map((s, i) => (
              <li
                key={s.label}
                className="flex items-start gap-2"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: TONE_VAR[s.tone] }} aria-hidden />
                <span className="flex flex-col">
                  <span className="text-ink-muted">{s.label}</span>
                  <span className="font-medium text-ink">
                    {s.valueText ?? (
                      <>
                        {formatINR(s.value)} <span className="text-xs font-normal text-ink-muted">({Math.round((Math.max(s.value, 0) / total) * 100)}%)</span>
                      </>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
