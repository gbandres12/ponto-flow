import React from "react";
import { Check } from "lucide-react";

// Etapas visíveis: Empresa(1) Jornada(2) Funcionários(3) Registro(4-5) Pronto(6)
const ITEMS = [
  { label: "Empresa", steps: [1] },
  { label: "Jornada", steps: [2] },
  { label: "Funcionários", steps: [3] },
  { label: "Registro", steps: [4, 5] },
  { label: "Pronto", steps: [6] },
];

export default function SetupStepper({ step }) {
  if (step === 0) return null;
  return (
    <div className="flex items-center gap-1.5 sm:gap-2 mb-8">
      {ITEMS.map((it, i) => {
        const active = it.steps.includes(step);
        const done = step > Math.max(...it.steps);
        return (
          <div key={it.label} className="flex-1 min-w-0">
            <div className={`h-1 rounded-full transition-colors duration-500 ${done ? "bg-emerald-500/70" : active ? "bg-indigo-500" : "bg-[hsl(0_0%_14.9%)]"}`} />
            <div className={`mt-2 text-[10px] sm:text-xs font-medium truncate flex items-center gap-1 ${active ? "text-white" : done ? "text-emerald-400" : "text-[hsl(0_0%_45%)]"}`}>
              {done && <Check className="w-3 h-3 shrink-0" />}
              <span className="truncate">{it.label}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}