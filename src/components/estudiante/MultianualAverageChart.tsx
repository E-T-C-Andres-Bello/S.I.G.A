"use client";

import * as React from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "cn";
import {
  formatPromedioDisplay,
  type MultianualTrendSeries,
} from "@/features/estudiante/academic-history";

export interface MultianualAverageChartProps {
  series: MultianualTrendSeries;
}

type ChartMode = "period" | "moment";

export function MultianualAverageChart({
  series,
}: MultianualAverageChartProps) {
  const defaultMode: ChartMode =
    series.byPeriod.length >= 2 || series.byMoment.length === 0
      ? "period"
      : "moment";
  const [mode, setMode] = React.useState<ChartMode>(defaultMode);
  const points = mode === "period" ? series.byPeriod : series.byMoment;
  const [activeIndex, setActiveIndex] = React.useState<number>(
    Math.max(0, points.length - 1)
  );
  const gradId = React.useId().replace(/:/g, "");

  React.useEffect(() => {
    setActiveIndex(Math.max(0, points.length - 1));
  }, [mode, points.length]);

  const activePoint = points[activeIndex] ?? points[points.length - 1] ?? null;

  const width = 680;
  const height = 220;
  const padL = 38;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const mapY = (val: number) => {
    const clamped = Math.max(1, Math.min(20, val));
    return padT + plotH - ((clamped - 1) / 19) * plotH;
  };

  const mapX = (index: number, total: number) => {
    if (total <= 1) return padL + plotW / 2;
    return padL + (index / (total - 1)) * plotW;
  };

  const coords = points.map((pt, idx) => ({
    x: mapX(idx, points.length),
    y: mapY(pt.average),
    pt,
    idx,
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    coords.length >= 2
      ? `${linePath} L${coords[coords.length - 1]!.x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0]!.x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : "";

  const passingY = mapY(10);
  const yTicks = [20, 15, 10, 5];

  return (
    <section
      aria-label="Evolución del promedio multianual"
      className="siga-glass-surface space-y-4 rounded-[24px] border p-5 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold tracking-[-0.02em] text-foreground">
            Evolución del Promedio Multianual
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Desempeño real en escala 1–20 a lo largo de tus períodos cursados.
          </p>
        </div>

        <div
          role="group"
          aria-label="Agrupación de la evolución"
          className="siga-glass-inner inline-flex w-fit rounded-xl border p-1 text-xs"
        >
          <button
            type="button"
            onClick={() => setMode("period")}
            aria-pressed={mode === "period"}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 font-medium transition-colors",
              mode === "period"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Por Año ({series.byPeriod.length})
          </button>
          <button
            type="button"
            onClick={() => setMode("moment")}
            aria-pressed={mode === "moment"}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 font-medium transition-colors",
              mode === "moment"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Por Momento ({series.byMoment.length})
          </button>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="siga-glass-inner rounded-2xl border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
          Aún no existen calificaciones numéricas cerradas suficientes para
          trazar la evolución histórica de tu promedio.
        </div>
      ) : (
        <>
          {activePoint ? (
            <div className="siga-glass-inner flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {activePoint.label}
                </span>
                <span className="text-muted-foreground">
                  · {activePoint.subtitle}
                </span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-semibold text-primary dark:text-sky-300">
                  {formatPromedioDisplay(activePoint.average)} / 20
                </span>
                {activePoint.deltaFromPrevious !== null ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-medium",
                      activePoint.deltaFromPrevious >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {activePoint.deltaFromPrevious >= 0 ? (
                      <TrendingUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="size-3.5" aria-hidden="true" />
                    )}
                    {activePoint.deltaFromPrevious >= 0 ? "+" : ""}
                    {activePoint.deltaFromPrevious.toFixed(2)} pts
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="w-full overflow-x-auto text-primary dark:text-sky-400">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Gráfica de evolución de promedio académico (${mode === "period" ? "por año escolar" : "por momento pedagógico"})`}
              className="h-auto min-w-[440px] w-full select-none"
            >
              <defs>
                <linearGradient
                  id={`trend-fill-${gradId}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = mapY(tick);
                const isPassingLine = tick === 10;
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      x2={width - padR}
                      y1={y}
                      y2={y}
                      stroke={isPassingLine ? "#f59e0b" : "currentColor"}
                      strokeOpacity={isPassingLine ? 0.6 : 0.12}
                      strokeWidth={isPassingLine ? 1.2 : 1}
                      strokeDasharray={isPassingLine ? "4 4" : undefined}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-muted-foreground text-[10px] tabular-nums"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              <text
                x={width - padR}
                y={passingY - 5}
                textAnchor="end"
                className="fill-amber-600 text-[9.5px] font-medium dark:fill-amber-400"
              >
                Mínimo aprobatorio (10)
              </text>

              {areaPath ? (
                <path d={areaPath} fill={`url(#trend-fill-${gradId})`} />
              ) : null}

              {coords.length >= 2 ? (
                <path
                  d={linePath}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {coords.map(({ x, y, pt, idx }) => {
                const isSelected = idx === activeIndex;
                return (
                  <g
                    key={pt.key}
                    tabIndex={0}
                    role="button"
                    aria-label={`${pt.label}: promedio ${formatPromedioDisplay(pt.average)} sobre 20`}
                    onClick={() => setActiveIndex(idx)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onFocus={() => setActiveIndex(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveIndex(idx);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {isSelected ? (
                      <circle
                        cx={x}
                        cy={y}
                        r={10}
                        fill="currentColor"
                        fillOpacity={0.14}
                      />
                    ) : null}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 5.5 : 4}
                      fill="currentColor"
                      stroke="var(--background)"
                      strokeWidth={2}
                    />
                    <text
                      x={x}
                      y={y - 11}
                      textAnchor="middle"
                      className="fill-foreground text-[10.5px] font-semibold tabular-nums"
                    >
                      {formatPromedioDisplay(pt.average)}
                    </text>
                    <text
                      x={x}
                      y={height - 12}
                      textAnchor="middle"
                      className="fill-muted-foreground text-[10px]"
                    >
                      {pt.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <table className="sr-only">
            <caption>Evolución del promedio académico</caption>
            <thead>
              <tr>
                <th>Período</th>
                <th>Promedio</th>
                <th>Áreas evaluadas</th>
              </tr>
            </thead>
            <tbody>
              {points.map((pt) => (
                <tr key={pt.key}>
                  <td>{pt.label}</td>
                  <td>{formatPromedioDisplay(pt.average)} / 20</td>
                  <td>{pt.evaluatedCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
