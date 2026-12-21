import React, { useMemo } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addDaysStr, zonedTodayStr } from "@/lib/timezone";

// Evolução do humor médio por dia (escala de 1 a 5).
export default function MoodTrendChart({ records, days }) {
  const data = useMemo(() => {
    const today = zonedTodayStr();
    const out = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = addDaysStr(today, -i);
      const dayRecs = records.filter((r) => r.date === d);
      const avg = dayRecs.length
        ? dayRecs.reduce((s, r) => s + (Number(r.mood_score) || 0), 0) / dayRecs.length
        : null;
      out.push({
        date: d,
        label: `${d.slice(8, 10)}/${d.slice(5, 7)}`,
        humor: avg ? Math.round(avg * 10) / 10 : null,
      });
    }
    return out;
  }, [records, days]);

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <CartesianGrid stroke="hsl(0 0% 14.9%)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "hsl(0 0% 55%)", fontSize: 10 }}
            axisLine={{ stroke: "hsl(0 0% 14.9%)" }}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[1, 5]}
            ticks={[1, 2, 3, 4, 5]}
            tick={{ fill: "hsl(0 0% 55%)", fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "hsl(0 0% 7%)",
              border: "1px solid hsl(0 0% 14.9%)",
              borderRadius: 12,
              fontSize: 12,
            }}
            labelStyle={{ color: "hsl(0 0% 80%)" }}
            formatter={(v) => [`${v} de 5`, "Humor médio"]}
          />
          <Line
            type="monotone"
            dataKey="humor"
            stroke="#38bdf8"
            strokeWidth={2}
            connectNulls
            dot={{ r: 3, fill: "#38bdf8", strokeWidth: 0 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}