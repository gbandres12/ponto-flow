import React from "react";

export default function StatCard({ icon: Icon, label, value, sub, accent = "indigo" }) {
  const accentMap = {
    indigo: "text-indigo-400 bg-indigo-500/10",
    emerald: "text-emerald-400 bg-emerald-500/10",
    amber: "text-amber-400 bg-amber-500/10",
    rose: "text-rose-400 bg-rose-500/10",
  };
  return (
    <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5 hover:border-[hsl(0_0%_22%)] transition-colors">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider">{label}</span>
        {Icon && (
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accentMap[accent]}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <div className="text-2xl font-display font-semibold tracking-tight">{value}</div>
      {sub && <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">{sub}</div>}
    </div>
  );
}