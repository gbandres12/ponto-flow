import React, { useEffect, useState } from "react";
import { Clock, MapPin, CheckCircle2, Store } from "lucide-react";

const punches = [
  { label: "Entrada", time: "08:02", ok: true },
  { label: "Saída almoço", time: "12:00", ok: true },
  { label: "Volta almoço", time: "13:01", ok: true },
  { label: "Saída", time: "—", ok: false },
];

export default function AuthBrandPanel() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const time = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden bg-[hsl(240_10%_5%)] border-r border-border">
      <div className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(hsl(0_0%_100%)_1px,transparent_1px),linear-gradient(90deg,hsl(0_0%_100%)_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-[120px]" />

      <div className="relative flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center">
          <Clock className="w-5 h-5 text-black" />
        </div>
        <span className="font-display font-semibold text-lg tracking-tight">VibePunch</span>
      </div>

      <div className="relative">
        <div className="text-7xl font-display font-semibold tracking-tighter tabular-nums">{time}</div>
        <div className="text-sm text-muted-foreground capitalize mt-1">{date}</div>

        <div className="mt-10 max-w-sm rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur p-5 shadow-2xl">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-sm font-medium"><Store className="w-4 h-4 text-indigo-300" /> Loja Centro</div>
            <span className="flex items-center gap-1 text-[11px] text-emerald-400"><MapPin className="w-3 h-3" /> no local</span>
          </div>
          <div className="space-y-2">
            {punches.map((p) => (
              <div key={p.label} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className={`w-4 h-4 ${p.ok ? "text-emerald-400" : "text-white/20"}`} /> {p.label}
                </span>
                <span className="tabular-nums font-medium">{p.time}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-white/10 flex justify-between text-xs">
            <span className="text-muted-foreground">Saldo do mês</span>
            <span className="text-emerald-400 font-medium tabular-nums">+04:35</span>
          </div>
        </div>
      </div>

      <div className="relative">
        <p className="text-2xl font-display font-medium tracking-tight leading-snug max-w-md">
          O ponto das suas lojas, do registro ao fechamento da folha.
        </p>
        <p className="text-xs text-muted-foreground mt-3">QR, foto e GPS · Banco de horas · Alertas no Telegram</p>
      </div>
    </div>
  );
}