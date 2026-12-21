import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { CalendarDays, Printer, ArrowRight } from "lucide-react";
import { pendingScheduleStores, nextMonthOf, monthLabel } from "@/lib/scheduleReminder";
import { zonedTodayStr } from "@/lib/timezone";

// Aviso ao gestor, no seu login: a escala do próximo mês ainda não está pronta.
export default function ScheduleReminderBanner() {
  const { user } = useAuth();
  const isManager = user?.role === "admin" || user?.data?.account_type === "manager";
  const [pending, setPending] = useState([]);

  useEffect(() => {
    if (!isManager) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const allStores = await base44.entities.Store.list("name", 500);
        const myStores =
          user?.role === "admin"
            ? allStores
            : allStores.filter((s) => (user?.data?.store_ids || []).includes(s.id));
        if (!myStores.length) return;
        const ids = myStores.map((s) => s.id);
        const [emps, sch] = await Promise.all([
          base44.entities.Employee.filter({ status: "active" }, { limit: 1000 }).catch(() => ({ items: [] })),
          base44.entities.WorkSchedule.filter({ store_id: { $in: ids } }, { limit: 2000 }).catch(() => ({ items: [] })),
        ]);
        if (cancelled) return;
        setPending(
          pendingScheduleStores({
            stores: myStores,
            employees: emps.items || [],
            schedules: sch.items || [],
            todayStr: zonedTodayStr(),
          })
        );
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [isManager, user?.id, user?.role]);

  if (!pending.length) return null;

  const target = monthLabel(nextMonthOf(zonedTodayStr()));

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15">
          <CalendarDays className="h-5 w-5 text-amber-400" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-amber-200">
            Falta montar a escala de {target}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[hsl(0_0%_70%)]">
            Revise a escala destas lojas antes do mês começar:
          </p>
          <ul className="mt-2 space-y-1">
            {pending.slice(0, 6).map(({ store, missing, reviewed }) => (
              <li key={store.id} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                <span className="font-medium text-[hsl(0_0%_92%)]">{store.name}</span>
                <span className="text-[hsl(0_0%_63.9%)]">
                  {missing.length > 0
                    ? `${missing.length} funcionário(s) sem escala`
                    : "escala do mês não revisada"}
                  {missing.length > 0 && !reviewed ? " · não revisada no mês" : ""}
                </span>
              </li>
            ))}
          </ul>
          {pending.length > 6 && (
            <p className="mt-1 text-[11px] text-[hsl(0_0%_55%)]">
              +{pending.length - 6} outra(s) loja(s)
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to="/escalas"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-amber-400 min-h-[40px]"
            >
              Montar escala <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/escala-folgas"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-[hsl(0_0%_80%)] transition-colors hover:bg-white/5 min-h-[40px]"
            >
              <Printer className="h-3.5 w-3.5" /> Imprimir folgas
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}