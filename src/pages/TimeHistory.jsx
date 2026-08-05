import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { LogIn, LogOut, MapPin, CheckCircle2, Search, Clock } from "lucide-react";

export default function TimeHistory() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    (async () => {
      try {
        const recs = await base44.entities.PunchRecord.list("-timestamp", 100);
        setRecords(recs);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const filtered = records.filter((r) => {
    if (filter !== "all" && r.punch_type !== filter) return false;
    if (search) {
      const d = new Date(r.timestamp).toLocaleString("pt-BR");
      return d.includes(search) || (r.employee_name || "").toLowerCase().includes(search.toLowerCase());
    }
    return true;
  });

  function groupByDate(items) {
    const groups = {};
    items.forEach((r) => {
      const key = r.work_date || r.timestamp.slice(0, 10);
      if (!groups[key]) groups[key] = [];
      groups[key].push(r);
    });
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
  }

  const groups = groupByDate(filtered);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Histórico</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Todas as marcações de ponto.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por data ou nome..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex gap-2">
          {["all", "in", "out"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                filter === f ? "bg-indigo-500 text-white" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"
              }`}
            >
              {f === "all" ? "Todos" : f === "in" ? "Entradas" : "Saídas"}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Carregando...</div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Clock className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma marcação encontrada.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([date, recs]) => (
            <div key={date}>
              <div className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2 px-1">
                {new Date(date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
              </div>
              <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
                {recs.map((r) => (
                  <div key={r.id} className="flex items-center gap-4 p-4 hover:bg-[hsl(0_0%_10%)] transition-colors">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${r.punch_type === "in" ? "bg-emerald-500/10 text-emerald-400" : "bg-rose-500/10 text-rose-400"}`}>
                      {r.punch_type === "in" ? <LogIn className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{r.punch_type === "in" ? "Entrada" : "Saída"}</span>
                        {r.face_verified && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" /> facial
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[hsl(0_0%_63.9%)] mt-0.5">
                        <MapPin className="w-3 h-3" /> {r.latitude?.toFixed(4)}, {r.longitude?.toFixed(4)} {r.location_accuracy ? `· ±${Math.round(r.location_accuracy)}m` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-medium tabular-nums">{new Date(r.timestamp).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}