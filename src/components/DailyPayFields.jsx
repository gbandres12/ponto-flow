import React from "react";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">{label}</span>
      {children}
    </label>
  );
}

// Campos de diária — só exibidos para lojas com "Remuneração por diária" ligada.
export default function DailyPayFields({ form, setForm, inputCls }) {
  return (
    <>
      <div className="sm:col-span-2 text-xs font-medium text-amber-300 pt-2">Remuneração por diária</div>
      <Field label="Desconto por falta (R$)">
        <input type="number" step="0.01" value={form.absence_fee}
          onChange={(e) => {
            const v = e.target.value;
            setForm((p) => ({ ...p, absence_fee: v, monday_absence_fee: v ? String(Number(v) * 3) : "" }));
          }}
          placeholder="80.00" className={inputCls} />
      </Field>
      <Field label="Falta na segunda-feira (R$)">
        <input type="number" step="0.01" value={form.monday_absence_fee}
          onChange={(e) => setForm({ ...form, monday_absence_fee: e.target.value })}
          placeholder="3x a falta" className={inputCls} />
      </Field>
      <Field label="Dia em feriado/sábado/domingo (R$)">
        <input type="number" step="0.01" value={form.special_day_rate}
          onChange={(e) => setForm({ ...form, special_day_rate: e.target.value })}
          placeholder="100.00" className={inputCls} />
      </Field>
      <Field label="Dias de pagamento">
        <input value={form.pay_days} onChange={(e) => setForm({ ...form, pay_days: e.target.value })}
          placeholder="05 e 20 ou Semanal - sábado" className={inputCls} />
      </Field>
    </>
  );
}