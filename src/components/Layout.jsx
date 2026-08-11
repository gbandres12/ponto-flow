import React, { useState, useEffect } from "react";
import { Outlet, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Clock, LayoutDashboard, History, Hourglass, FileCheck, CalendarDays, Users, Building2, Menu, X, ShieldCheck, KeyRound, Plane, Stethoscope, Wallet } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, managerOnly: true },
  { to: "/painel-gerente", label: "Painel do Gerente", icon: ShieldCheck, managerOnly: true },
  { to: "/acessos", label: "Acessos", icon: KeyRound, adminOnly: true },
  { to: "/ponto", label: "Registrar Ponto", icon: Clock },
  { to: "/historico", label: "Histórico", icon: History, managerOnly: true },
  { to: "/banco-horas", label: "Banco de Horas", icon: Hourglass, managerOnly: true },
  { to: "/ajustes", label: "Ajustes", icon: FileCheck, managerOnly: true },
  { to: "/ferias", label: "Férias", icon: Plane, managerOnly: true },
  { to: "/atestados", label: "Atestados", icon: Stethoscope, managerOnly: true },
  { to: "/folha", label: "Folha & Custos", icon: Wallet, managerOnly: true },
  { to: "/escalas", label: "Escalas", icon: CalendarDays, managerOnly: true },
  { to: "/funcionarios", label: "Funcionários", icon: Users, managerOnly: true },
  { to: "/lojas", label: "Lojas", icon: Building2, managerOnly: true },
];

export default function Layout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isManager = user?.role === "admin" || user?.data?.account_type === "manager";
  const isAdmin = user?.role === "admin";
  const isEmployee = !!user && !isManager && !isAdmin;
  const visibleNav = navItems.filter((i) => (!i.managerOnly || isManager) && (!i.adminOnly || isAdmin));

  // Funcionários comuns veem apenas a tela de bater ponto
  useEffect(() => {
    if (isEmployee && location.pathname !== "/ponto") {
      navigate("/ponto", { replace: true });
    }
  }, [isEmployee, location.pathname, navigate]);

  // Fecha o menu mobile automaticamente ao trocar de rota
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <div className="dark flex flex-col lg:flex-row min-h-screen bg-[hsl(0_0%_3.9%)] text-[hsl(0_0%_98%)] font-body">
      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between px-4 h-14 border-b border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_3.9%)]/80 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center">
            <Clock className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-semibold tracking-tight">VibePunch</span>
        </div>
        <button
          onClick={() => setOpen(!open)}
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          className="p-2.5 -mr-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)] active:scale-95 transition-transform min-w-[44px] min-h-[44px] flex items-center justify-center"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-30 h-screen w-64 shrink-0 border-r border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] transition-transform duration-300 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="hidden lg:flex items-center gap-2.5 px-6 h-16 border-b border-[hsl(0_0%_14.9%)]">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Clock className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-display font-semibold tracking-tight text-[15px]">VibePunch</div>
            <div className="text-[11px] text-[hsl(0_0%_63.9%)] -mt-0.5">Ponto inteligente</div>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-all duration-150 min-h-[44px] ${
                    isActive
                      ? "bg-[hsl(0_0%_14.9%)] text-white"
                      : "text-[hsl(0_0%_63.9%)] hover:text-white hover:bg-[hsl(0_0%_10%)]"
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={2} />
                <span className="font-medium">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-[hsl(0_0%_14.9%)]">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-sm font-semibold">
              VP
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">Funcionário</div>
              <div className="text-[11px] text-[hsl(0_0%_63.9%)] truncate">usuario@vibepunch.com</div>
            </div>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-12">
          <Outlet />
        </div>
      </main>
    </div>
  );
}