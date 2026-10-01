import React from "react";
import { CalendarDays } from "lucide-react";

const fmtMoney = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Bloco da Folha para lojas com remuneração por diária.
export default function DailyPaySection({ rows }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h2 className="text-base font-display font-semibold mb-3 flex items-center gap-2">
        <CalendarDays className="w-4 h-4 text-amber-400" /> Diárias — faltas e dias especiais
      </h2>
      <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[hsl(0_0%_14.9%)] text-left text-xs text-[hsl(0_0%_63.9%)] uppercase tracking-wider">
              <th className="p-3 font-medium">Funcionário</th>
              <th className="p-3 font-medium text-right">Faltas</th>
              <th className="p-3 font-medium text-right">Faltas seg.</th>
              <th className="p-3 font-medium text-right">Desconto</th>
              <th className="p-3 font-medium text-right">Dias especiais</th>
              <th className="p-3 font-medium text-right">A receber</th>
              <th className="p-3 font-medium text-right">Pagamento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[hsl(0_0%_10%)]">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-[hsl(0_0%_10%)]">
                <td className="p-3"><div className="font-medium">{r.name}</div><div className="text-[11px] text-[hsl(0_0%_63.9%)]">{r.store_name}</div></td>
                <td className="p-3 text-right tabular-nums">{r.daily.otherFaltas}</td>
                <td className="p-3 text-right tabular-nums">{r.daily.mondayFaltas}</td>
                <td className="p-3 text-right tabular-nums text-rose-400">{fmtMoney(r.daily.discount)}</td>
                <td className="p-3 text-right tabular-nums">{r.daily.specialDays}</td>
                <td className="p-3 text-right tabular-nums text-emerald-400">{fmtMoney(r.daily.extra)}</td>
                <td className="p-3 text-right text-[hsl(0_0%_80%)]">{r.pay_days || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}