import React from "react";
import { Clock, QrCode, Hourglass, Send, ShieldCheck } from "lucide-react";

const points = [
  { icon: QrCode, title: "Ponto com QR, foto e GPS", text: "Comprova presença no local, sem fraude." },
  { icon: Hourglass, title: "Banco de horas automático", text: "Escalas, feriados, férias e atestados já calculados." },
  { icon: Send, title: "Alertas no Telegram", text: "Faltas e atrasos chegam ao gestor todo dia." },
  { icon: ShieldCheck, title: "Várias lojas, um painel", text: "Cada gestor vê só o que é dele." },
];

export default function AuthBrandPanel() {
  return (
    <div className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden border-r border-border bg-gradient-to-br from-indigo-950 via-background to-violet-950">
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-indigo-500/20 blur-3xl" />
      <div className="absolute -bottom-40 -right-20 w-96 h-96 rounded-full bg-violet-500/20 blur-3xl" />
      <div className="relative flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
          <Clock className="w-5 h-5 text-white" />
        </div>
        <span className="font-display font-semibold text-lg tracking-tight">VibePunch</span>
      </div>
      <div className="relative space-y-8">
        <h2 className="text-4xl font-display font-semibold tracking-tight leading-tight">
          Controle de ponto que<br />
          <span className="bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">fecha a folha sozinho.</span>
        </h2>
        <div className="grid gap-5">
          {points.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <div className="w-10 h-10 shrink-0 rounded-xl bg-muted/60 border border-border flex items-center justify-center">
                <Icon className="w-5 h-5 text-indigo-300" />
              </div>
              <div>
                <div className="text-sm font-medium">{title}</div>
                <div className="text-sm text-muted-foreground">{text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="relative text-xs text-muted-foreground">Dados protegidos e isolados por loja.</p>
    </div>
  );
}