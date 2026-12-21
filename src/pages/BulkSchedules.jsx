import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Users, Building2 } from "lucide-react";
import BulkEmployeeSchedules from "@/components/BulkEmployeeSchedules";
import BulkStoreJourneys from "@/components/BulkStoreJourneys";

const TABS = [
  { key: "employees", label: "Escalas (funcionários)", icon: Users },
  { key: "stores", label: "Jornada (lojas)", icon: Building2 },
];

export default function BulkSchedules() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get("aba") === "lojas" ? "stores" : "employees");

  return (
    <div className="space-y-6">
      <div>
        <Link to="/escalas" className="inline-flex items-center gap-1.5 text-xs text-[hsl(0_0%_63.9%)] hover:text-white mb-2">
          <ArrowLeft className="w-3.5 h-3.5" /> Escalas
        </Link>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Escalas e jornadas em massa</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
          Aplique a mesma escala para vários funcionários ou a mesma jornada para várias lojas.
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] w-full sm:w-auto sm:inline-flex">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                active ? "bg-indigo-500 text-white" : "text-[hsl(0_0%_63.9%)] hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "employees" ? <BulkEmployeeSchedules /> : <BulkStoreJourneys />}
    </div>
  );
}