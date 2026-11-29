"use client";

/** Overview tab: blood pressure, weight and SpO₂ over the patient's visits, as small line charts (one
 * measure and one axis each) with a hover read-out, and the same numbers as a table. */
import { format, parseISO } from "date-fns";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { useVitalsHistory } from "@/components/visits/use-visit";
import type { VitalsPoint } from "@/lib/visits/types";

type Key = "bp_systolic" | "bp_diastolic" | "weight_kg" | "spo2";

interface Series {
  key: Key;
  label: string;
  color: string;
  /** Second series of a chart: dashed, so the two differ by more than colour. */
  dashed?: boolean;
}

/** An axis from and to round numbers, so the ticks are clean and no edge line doubles a grid line. */
const rounded = (pad: number, step: number): [(min: number) => number, (max: number) => number] => [
  (min) => Math.floor((min - pad) / step) * step,
  (max) => Math.ceil((max + pad) / step) * step,
];

const CHARTS: {
  title: string;
  unit: string;
  series: Series[];
  domain: [(min: number) => number, ((max: number) => number) | number];
}[] = [
  {
    title: "Blood pressure",
    unit: "mmHg",
    series: [
      { key: "bp_systolic", label: "Systolic", color: "var(--chart-1)" },
      { key: "bp_diastolic", label: "Diastolic", color: "var(--chart-2)", dashed: true },
    ],
    domain: rounded(10, 20),
  },
  {
    title: "Weight",
    unit: "kg",
    series: [{ key: "weight_kg", label: "Weight", color: "var(--chart-1)" }],
    domain: rounded(2, 10),
  },
  {
    title: "SpO₂",
    unit: "%",
    series: [{ key: "spo2", label: "SpO₂", color: "var(--chart-1)" }],
    domain: [rounded(2, 2)[0], 100],
  },
];

const shortDate = (iso: string) => format(parseISO(iso), "d MMM");
const longDate = (iso: string) => format(parseISO(iso), "d MMM yyyy");

function Chart({ chart, points }: { chart: (typeof CHARTS)[number]; points: VitalsPoint[] }) {
  const data = points.filter((point) => chart.series.some((series) => point[series.key] != null));
  const latest = data[data.length - 1];
  const config: ChartConfig = Object.fromEntries(
    chart.series.map((series) => [series.key, { label: series.label, color: series.color }]),
  );

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2">
        <span className="text-sm text-ink-muted">{chart.title}</span>
        <span className="block font-mono text-lg text-ink-heading">
          {latest ? chart.series.map((series) => latest[series.key] ?? "–").join("/") : "–"}
          <span className="ml-1 text-xs text-ink-muted">{chart.unit}</span>
        </span>
        {chart.series.length > 1 ? (
          <span className="flex gap-3 text-xs text-ink-muted">
            {chart.series.map((series) => (
              <span key={series.key} className="flex items-center gap-1.5">
                <svg aria-hidden width="18" height="4">
                  <line
                    x1="0"
                    y1="2"
                    x2="18"
                    y2="2"
                    stroke={series.color}
                    strokeWidth="2"
                    strokeDasharray={series.dashed ? "5 3" : undefined}
                  />
                </svg>
                {series.label}
              </span>
            ))}
          </span>
        ) : (
          <span className="block text-xs text-ink-muted">latest reading</span>
        )}
      </figcaption>
      {data.length ? (
        <ChartContainer config={config} className="aspect-auto h-40 w-full">
          <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              tickLine={false}
              axisLine={false}
              minTickGap={24}
            />
            <YAxis
              width={34}
              tickLine={false}
              axisLine={false}
              domain={chart.domain}
              tickCount={4}
              allowDecimals={false}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_, payload) => {
                    const point = payload?.[0]?.payload as VitalsPoint | undefined;
                    return point ? longDate(point.date) : "";
                  }}
                />
              }
            />
            {chart.series.map((series) => (
              <Line
                key={series.key}
                dataKey={series.key}
                type="linear"
                stroke={series.color}
                strokeWidth={2}
                strokeDasharray={series.dashed ? "5 3" : undefined}
                dot={{
                  r: 4,
                  fill: series.color,
                  stroke: "var(--card)",
                  strokeWidth: 2,
                  strokeDasharray: "0",
                }}
                activeDot={{ r: 5 }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ChartContainer>
      ) : (
        <p className="text-sm text-ink-muted">No readings.</p>
      )}
    </figure>
  );
}

function Table({ points }: { points: VitalsPoint[] }) {
  return (
    <div className="max-h-64 overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-ink-muted">
          <tr>
            {["Date", "BP (mmHg)", "Pulse (/min)", "Weight (kg)", "SpO₂ (%)"].map((head) => (
              <th key={head} scope="col" className="py-1.5 pr-4 font-medium">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft font-mono text-ink-heading">
          {[...points].reverse().map((point) => (
            <tr key={point.visit}>
              <td className="py-1.5 pr-4">{longDate(point.date)}</td>
              <td className="py-1.5 pr-4">
                {point.bp_systolic ?? "–"}/{point.bp_diastolic ?? "–"}
              </td>
              <td className="py-1.5 pr-4">{point.pulse ?? "–"}</td>
              <td className="py-1.5 pr-4">{point.weight_kg ?? "–"}</td>
              <td className="py-1.5">{point.spo2 ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VitalsTrends({ patientId }: { patientId: number }) {
  const query = useVitalsHistory(patientId);
  const [asTable, setAsTable] = useState(false);
  const points = query.data ?? [];

  return (
    <Card className="lg:col-span-2">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl">Vitals trends</h3>
          {points.length ? (
            <Button size="sm" variant="ghost" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
              {asTable ? "Show charts" : "Show as table"}
            </Button>
          ) : null}
        </div>
        {query.isPending ? (
          <Skeleton className="h-52 w-full" />
        ) : query.isError ? (
          <p className="text-sm text-alert-foreground">Couldn&apos;t load the trends.</p>
        ) : !points.length ? (
          <p className="text-sm text-ink-muted">Trends appear once vitals have been recorded.</p>
        ) : asTable ? (
          <Table points={points} />
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {CHARTS.map((chart) => (
              <Chart key={chart.title} chart={chart} points={points} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
