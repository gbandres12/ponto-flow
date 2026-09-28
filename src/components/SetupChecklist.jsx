import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, ChevronDown, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

const ud = (u, k) => u?.data?.[k] ?? u?.[k];

// Checklist de primeiros passos, baseado no estado real dos dados.
export default function SetupChecklist() {
  const { user } = useAuth();
  const isManager = user?.role === "admin" || ud(user, "account_type") === "manager";
  const [items, setItems] = useState(null);
  const [open, setOpen] = useState(true);
  const [hidden, setHidden] = useState(!!ud(user, "setup_checklist_dismissed"));

  useEffect(() => {
    if (!isManager || hidden) return;
    (async () => {
      const [stores, emps] = await Promise.all([
        base44.entities.Store.list("-created_date", 50).catch(() => []),
        base44.entities.Employee.list("-created_date", 1).catch(() => []),
      ]);
      const hasStore = stores.length > 0;
      setItems([
        { label: "Criar a loja", done: hasStore, to: "/configuracao-inicial" },
        { label: "Definir o horário de trabalho", done: stores.some((s) => s.weekly_schedule), to: "/jornada" },
        { label: "Cadastrar um funcionário", done: emps.length > 0, to: "/funcionarios" },
        { label: "Imprimir o QR Code da loja", done: !!ud(user, "setup_qr_seen"), to: "/lojas" },
      ]);
    })();
  }, [isManager, hidden]);

  if (!isManager || hidden || !items || items.every((i) => i.done)) return null;
  const done = items.filter((i) => i.done).length;

  function dismiss() {
    setHidden(true);
    base44.auth.updateMe({ setup_checklist_dismissed: true }).catch(() => {});
  }

  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_6%)] overflow-hidden">
      <div className="flex items-center gap-3 px-4 sm:px-5 py-3">
        <button onClick={() => setOpen(!open)} className="flex-1 flex items-center gap-3 text-left min-h-[44px] min-w-0">
          <div className="relative w-9 h-9 shrink-0">
            <svg viewBox="0 0 36 36" className="w-9 h-9 -rotate-90"><circle cx="18" cy="18" r="15" fill="none" stroke="hsl(0 0% 16%)" strokeWidth="3" /><circle cx="18" cy="18" r="15" fill="none" stroke="rgb(99 102 241)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(done / items.length) * 94.2} 94.2`} /></svg>
            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold tabular-nums">{done}/{items.length}</span>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium">Primeiros passos</div>
            <div className="text-xs text-[hsl(0_0%_55%)] truncate">Faltam {items.length - done} para deixar tudo pronto</div>
          </div>
          <ChevronDown className={`w-4 h-4 ml-auto shrink-0 text-[hsl(0_0%_55%)] transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <button onClick={dismiss} title="Dispensar" className="w-10 h-10 shrink-0 rounded-lg flex items-center justify-center text-[hsl(0_0%_50%)] hover:text-white hover:bg-[hsl(0_0%_10%)]"><X className="w-4 h-4" /></button>
      </div>
      {open && (
        <div className="border-t border-[hsl(0_0%_10%)] divide-y divide-[hsl(0_0%_10%)]">
          {items.map((i) => (
            <Link key={i.label} to={i.to} className="flex items-center gap-3 px-4 sm:px-5 py-3 min-h-[48px] hover:bg-[hsl(0_0%_8%)] transition-colors">
              {i.done ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Circle className="w-4 h-4 text-[hsl(0_0%_35%)] shrink-0" />}
              <span className={`text-sm ${i.done ? "text-[hsl(0_0%_50%)] line-through" : ""}`}>{i.label}</span>
              {!i.done && <span className="ml-auto text-xs text-indigo-300">Fazer →</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}