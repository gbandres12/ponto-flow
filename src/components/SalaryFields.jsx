import React from "react";
import { ArrowUpDown } from "lucide-react";
import { computeRates, effectiveSalary } from "@/lib/salaryCalc";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">{label}</span>
      {children}
    </label>
  );
}

const fmtMoney = (v) =>
  v ? Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : null;

// Bloco de campos remuneração: salário base, adicional (%), hora normal/extra,
// vale-transporte e vale-alimentação. Calcula automaticamente a hora normal/extra
// a partir do salário efetivo (base + adicional%), respeitando edições manuais.
export default function SalaryFields({ form, setForm, inputCls }) {
  const eff = effectiveSalary(form.base_salary, form.additional_percent);

  function recompute(prev, force = false) {
    const r = computeRates(prev.base_salary, prev.additional_percent);
    return {
      ...prev,
      hourly_rate: force || !prev.hourly_rate ? r.hourly_rate : prev.hourly_rate,
      overtime_rate: force || !prev.overtime_rate ? r.overtime_rate : prev.overtime_rate,
    };
  }

  return (
    <>
      <Field label="Salário base (R$)">
        <input
          type="number"
          step="0.01"
          value={form.base_salary}
          onChange={(e) => setForm((prev) => recompute({ ...prev, base_salary: e.target.value }))}
          placeholder="2500.00"
          className={inputCls}
        />
      </Field>
      <Field label="Adicional (%)">
        <input
          type="number"
          step="1"
          value={form.additional_percent}
          onChange={(e) => setForm((prev) => recompute({ ...prev, additional_percent: e.target.value }))}
          placeholder="0"
          className={inputCls}
        />
      </Field>
      <Field label="Valor hora normal (R$)">
        <input
          type="number"
          step="0.01"
          value={form.hourly_rate}
          onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}
          placeholder="Auto"
          className={inputCls}
        />
      </Field>
      <Field label="Valor hora extra (R$)">
        <input
          type="number"
          step="0.01"
          value={form.overtime_rate}
          onChange={(e) => setForm({ ...form, overtime_rate: e.target.value })}
          placeholder="Auto"
          className={inputCls}
        />
      </Field>
      <Field label="Vale-transporte (R$/mês)">
        <input
          type="number"
          step="0.01"
          value={form.transport_allowance}
          onChange={(e) => setForm({ ...form, transport_allowance: e.target.value })}
          placeholder="0.00"
          className={inputCls}
        />
      </Field>
      <Field label="Vale-alimentação (R$/mês)">
        <input
          type="number"
          step="0.01"
          value={form.meal_allowance}
          onChange={(e) => setForm({ ...form, meal_allowance: e.target.value })}
          placeholder="0.00"
          className={inputCls}
        />
      </Field>
      <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] px-3 py-2">
        <span className="text-[11px] text-[hsl(0_0%_63.9%)]">
          {eff > 0 ? (
            <>
              Salário efetivo:{" "}
              <span className="text-white font-medium tabular-nums">{fmtMoney(eff)}</span>
              {form.additional_percent ? ` (base + ${form.additional_percent}%)` : ""} · hora ÷
              220h · extra × 1,5
            </>
          ) : (
            <>Padrão CLT: salário ÷ 220h = hora normal · extra = hora × 1,5</>
          )}
        </span>
        <button
          type="button"
          onClick={() => setForm((prev) => recompute(prev, true))}
          disabled={!form.base_salary}
          className="flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-40 px-2.5 py-2 rounded-lg hover:bg-indigo-500/10 transition-colors min-h-[40px]"
        >
          <ArrowUpDown className="w-3.5 h-3.5" /> Recalcular
        </button>
      </div>
    </>
  );
}