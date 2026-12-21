import React from "react";
import { Link } from "react-router-dom";
import {
  BarChart3, CalendarDays, Clock, FileSignature, Hourglass, ShieldCheck, Smile, Users,
} from "lucide-react";

const LINKS = [
  { to: "/ponto", label: "Registrar Ponto", icon: Clock },
  { to: "/painel-gerente", label: "Painel do Gerente", icon: ShieldCheck },
  { to: "/banco-horas", label: "Banco de Horas", icon: Hourglass },
  { to: "/escalas", label: "Escalas", icon: CalendarDays },
  { to: "/documentos", label: "Documentos", icon: FileSignature },
  { to: "/funcionarios", label: "Funcionários", icon: Users },
  { to: "/indicadores", label: "Indicadores", icon: BarChart3 },
  { to: "/clima", label: "Clima da Equipe", icon: Smile },
];

// Atalhos para as áreas que o gestor mais abre no dia a dia.
export default function QuickAccess() {
  return (
    <section>
      <div className="text-[10px] font-medium text-[hsl(0_0%_45%)] uppercase tracking-wider mb-2">Acesso rápido</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex items-center gap-2 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] px-3 py-3 min-h-[52px] text-sm text-[hsl(0_0%_80%)] hover:text-white hover:border-indigo-500/60 hover:bg-indigo-500/5 transition-colors min-w-0"
          >
            <Icon className="w-4 h-4 shrink-0 text-indigo-400" />
            <span className="truncate">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}