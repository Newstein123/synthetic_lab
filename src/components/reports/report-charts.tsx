"use client";

import { SENTIMENT_COLORS, SERIES_1 } from "./chart-colors";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const AXIS = { fontSize: 12, fill: "#52514e" };
const GRID = "#e8e7e3";

function TableView({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-xs print:hidden">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">View as table</summary>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} className="border-b py-1 pr-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="border-b py-1 pr-2 tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Horizontal bars for a single measure (findings by type, concerns per participant). */
export function SingleBarChart({ data, valueLabel, max }: { data: { label: string; value: number }[]; valueLabel: string; max?: number }) {
  const height = Math.max(120, data.length * 34 + 30);
  return (
    <div>
      <div style={{ height }} role="img" aria-label={`${valueLabel} chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={6}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} domain={max ? [0, max] : undefined} tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={150} tick={AXIS} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: "rgba(0,0,0,0.04)" }} formatter={(v) => [v, valueLabel]} />
            <Bar dataKey="value" name={valueLabel} fill={SERIES_1} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView headers={["", valueLabel]} rows={data.map((d) => [d.label, d.value])} />
    </div>
  );
}

export type SentimentRow = { question: string; text: string; negative: number; mixed: number; neutral: number; positive: number };

/** Stacked bars of response sentiment per question, as expressed by synthetic participants. */
export function SentimentChart({ data }: { data: SentimentRow[] }) {
  const keys = ["negative", "mixed", "neutral", "positive"] as const;
  return (
    <div>
      <div style={{ height: Math.max(160, data.length * 40 + 60) }} role="img" aria-label="Sentiment by question chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="question" width={40} tick={AXIS} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: "rgba(0,0,0,0.04)" }}
              labelFormatter={(label, payload) => `${label}: ${(payload?.[0]?.payload as SentimentRow | undefined)?.text ?? ""}`}
            />
            <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span style={{ color: AXIS.fill }}>{value}</span>} />
            {keys.map((k, i) => (
              <Bar
                key={k}
                dataKey={k}
                name={k[0].toUpperCase() + k.slice(1)}
                stackId="s"
                fill={SENTIMENT_COLORS[k]}
                stroke="#ffffff"
                strokeWidth={2}
                maxBarSize={20}
                radius={i === keys.length - 1 ? [0, 4, 4, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <TableView headers={["Question", "Negative", "Mixed", "Neutral", "Positive"]} rows={data.map((d) => [d.question, d.negative, d.mixed, d.neutral, d.positive])} />
    </div>
  );
}
