import React from "react";
import { minToHHmm } from "@/lib/hourFormat";
import { rowWorkedMinutes } from "@/lib/sheetImport";

const WEEKDAY = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const TIME_COLS = [
  { key: "entry", label: "Entrada" },
  { key: "lunch_out", label: "Saída almoço" },
  { key: "lunch_in", label: "Volta almoço" },
  { key: "exit", label: "Saída final" },
];

// Grade de conferência da folha importada: 1 linha por dia do mês, horários editáveis.
export default function SheetReviewTable({ rows, onRowChange }) {
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-hidden">
      <div className="overflow-x-auto max-h-[65vh] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-[hsl(0_0%_10%)] z-10">
            <tr className="text-[11px] text-[hsl(0_0%_63.9%)]">
              <th className="px-3 py-2.5 text-left font-medium">Dia</th>
              {TIME_COLS.map((c) => (
                <th key={c.key} className="px-2 py-2.5 text-left font-medium">{c.label}</th>
              ))}
              <th className="px-3 py-2.5 text-right font-medium">Total</th>
              <th className="px-3 py-2.5 text-center font-medium">Importar</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const hasTimes = !!(r.entry || r.lunch_out || r.lunch_in || r.exit);
              const isSunday = r.weekday === 0;
              return (
                <tr
                  key={r.date}
                  className={`border-t border-[hsl(0_0%_10%)] ${isSunday ? "bg-[hsl(0_0%_10%)]" : ""} ${!r.included ? "opacity-40" : ""}`}
                >
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <span className="tabular-nums font-medium">{String(r.day).padStart(2, "0")}</span>
                    <span className="text-[11px] text-[hsl(0_0%_45%)] ml-1.5">{WEEKDAY[r.weekday]}</span>
                  </td>
                  {TIME_COLS.map((c) => (
                    <td key={c.key} className="px-2 py-1.5">
                      <input
                        type="time"
                        value={r[c.key]}
                        onChange={(e) => onRowChange(i, c.key, e.target.value)}
                        className="w-[92px] px-1.5 py-1 rounded-md bg-[hsl(0_0%_5%)] border border-[hsl(0_0%_14.9%)] text-xs tabular-nums focus:outline-none focus:border-indigo-500"
                      />
                    </td>
                  ))}
                  <td className="px-3 py-1.5 text-right text-xs tabular-nums text-[hsl(0_0%_63.9%)]">
                    {hasTimes ? minToHHmm(rowWorkedMinutes(r)) : "—"}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={r.included}
                      disabled={!hasTimes}
                      onChange={(e) => onRowChange(i, "included", e.target.checked)}
                      className="w-4 h-4 accent-indigo-500 cursor-pointer"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}