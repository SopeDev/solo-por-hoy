"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

export type ChartPeriod = {
  start: string;
  label: string;
  short: string;
  current: boolean;
  clean: number;
  days: number;
  cumulativeClean: number;
  cumulativeDays: number;
};

const WIDTH = 320;
const HEIGHT = 168;
const PLOT = { top: 10, right: 6, bottom: 140, left: 32 };
const TICKS = [0, 50, 100];

const percent = (clean: number, days: number) => Math.round((clean / days) * 100);

/**
 * Each week's or month's share of clean days as columns, and the running all-time share as a line. Tapping a column
 * shows its numbers above the chart (the newest is shown first), since phones have no hover.
 */
export function RateChart({ periods, unit }: { periods: ChartPeriod[]; unit: "semana" | "mes" }) {
  const [selected, setSelected] = useState(periods.length - 1);
  const active = periods[selected] ?? periods.at(-1);
  if (!active) return null;

  const plotWidth = WIDTH - PLOT.left - PLOT.right;
  const plotHeight = PLOT.bottom - PLOT.top;
  const slot = plotWidth / Math.max(periods.length, 1);
  const barWidth = Math.min(24, Math.max(6, slot * 0.62));
  const x = (index: number) => PLOT.left + slot * index + slot / 2;
  const y = (value: number) => PLOT.bottom - (value / 100) * plotHeight;
  const labelEvery = Math.ceil(periods.length / 6);
  const line = periods.map((period, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(percent(period.cumulativeClean, period.cumulativeDays)).toFixed(1)}`).join(" ");

  return (
    <div>
      <div aria-live="polite" className="min-h-16">
        <p className="text-sm text-muted-foreground">
          {unit === "semana" ? "Semana " : ""}
          {active.label}
          {active.current ? " · en curso" : ""}
        </p>
        <p className="mt-0.5">
          <span className="font-display text-2xl">{percent(active.clean, active.days)}%</span>{" "}
          <span className="text-sm text-muted-foreground">
            {active.clean} de {active.days} {active.days === 1 ? "día limpio" : "días limpios"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">Acumulado hasta entonces: {percent(active.cumulativeClean, active.cumulativeDays)}%</p>
      </div>

      <svg aria-hidden className="mt-2 block w-full touch-manipulation select-none" role="presentation" viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {TICKS.map((tick) => (
          <g key={tick}>
            <line stroke="var(--line)" strokeWidth={1} x1={PLOT.left} x2={WIDTH - PLOT.right} y1={y(tick)} y2={y(tick)} />
            <text fill="var(--muted)" fontSize={10} textAnchor="end" x={PLOT.left - 6} y={y(tick) + 3.5}>
              {tick}%
            </text>
          </g>
        ))}

        {periods.map((period, index) => {
          const value = percent(period.clean, period.days);
          const top = y(value);
          const left = x(index) - barWidth / 2;
          const radius = Math.min(4, (PLOT.bottom - top) / 2, barWidth / 2);
          const isActive = index === selected;
          return (
            <g className="cursor-pointer" key={period.start} onClick={() => setSelected(index)}>
              {/* The whole column is the tap target, not just the bar. */}
              <rect fill="transparent" height={HEIGHT} width={slot} x={PLOT.left + slot * index} y={0} />
              {value > 0 ? (
                <path
                  d={`M${left},${PLOT.bottom} V${top + radius} Q${left},${top} ${left + radius},${top} H${left + barWidth - radius} Q${left + barWidth},${top} ${left + barWidth},${top + radius} V${PLOT.bottom} Z`}
                  fill="var(--clean)"
                  opacity={isActive ? 1 : 0.45}
                />
              ) : (
                <rect fill="var(--silent)" height={2} opacity={isActive ? 1 : 0.6} width={barWidth} x={left} y={PLOT.bottom - 2} />
              )}
              {index % labelEvery === (periods.length - 1) % labelEvery ? (
                <text fill={isActive ? "var(--text)" : "var(--muted)"} fontSize={10} textAnchor="middle" x={x(index)} y={HEIGHT - 12}>
                  {period.short}
                </text>
              ) : null}
            </g>
          );
        })}

        <path className="pointer-events-none" d={line} fill="none" stroke="var(--dawn)" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
        <circle
          className="pointer-events-none"
          cx={x(selected)}
          cy={y(percent(active.cumulativeClean, active.cumulativeDays))}
          fill="var(--dawn)"
          r={4.5}
          stroke="var(--surface)"
          strokeWidth={2}
        />
      </svg>

      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-clean" /> % limpio {unit === "semana" ? "de cada semana" : "de cada mes"}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full bg-primary" /> % acumulado
        </span>
      </p>

      <table className="sr-only">
        <caption>Porcentaje de días limpios {unit === "semana" ? "por semana" : "por mes"}</caption>
        <thead>
          <tr>
            <th scope="col">{unit === "semana" ? "Semana" : "Mes"}</th>
            <th scope="col">Días limpios</th>
            <th scope="col">Porcentaje</th>
            <th scope="col">Acumulado</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((period) => (
            <tr className={cn(period.current && "font-medium")} key={period.start}>
              <th scope="row">{period.label}</th>
              <td>
                {period.clean} de {period.days}
              </td>
              <td>{percent(period.clean, period.days)}%</td>
              <td>{percent(period.cumulativeClean, period.cumulativeDays)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
