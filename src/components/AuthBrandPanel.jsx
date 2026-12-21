import React from "react";
import { QrCode, Hourglass, Send, Building2, ShieldCheck } from "lucide-react";
import { Image } from "@/components/ui/image";
import { BRAND_NAME, BRAND_LOGO } from "@/lib/brand";

const points = [
  { icon: QrCode, title: "Ponto com QR, foto e GPS", text: "Comprova a presença na loja, sem batida de outra pessoa." },
  { icon: Hourglass, title: "Banco de horas automático", text: "Escala, feriado, férias e atestado já entram na conta." },
  { icon: Send, title: "Resumo diário no Telegram", text: "Faltas e atrasos chegam ao gestor sem ele pedir." },
  { icon: Building2, title: "Várias lojas, um acesso", text: "Cada gerente enxerga só as unidades dele." },
];

// Painel de marca do desktop: some no celular (o login ocupa a tela toda).
export default function AuthBrandPanel() {
  return (
    <div className="relative hidden min-h-[100svh] flex-col justify-between border-r border-white/[0.07] py-14 pl-2 pr-10 lg:flex">
      <div className="flex items-center gap-3">
        <Image
          src={BRAND_LOGO}
          alt=""
          className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10"
          fittingType="fill"
        />
        <div className="leading-tight">
          <div className="font-display text-base font-semibold tracking-tight">{BRAND_NAME}</div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-[hsl(0_0%_50%)]">
            Ponto e jornada
          </div>
        </div>
      </div>

      <div className="max-w-[430px] space-y-9">
        <h2 className="font-display text-[38px] font-semibold leading-[1.08] tracking-tight">
          Ponto, escala e{" "}
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-indigo-200 bg-clip-text text-transparent">
            banco de horas
          </span>{" "}
          no mesmo lugar.
        </h2>
        <div className="grid gap-4">
          {points.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3.5">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                <Icon className="h-4 w-4 text-indigo-300" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-medium text-[hsl(0_0%_92%)]">{title}</div>
                <div className="mt-0.5 text-[13px] leading-relaxed text-[hsl(0_0%_55%)]">{text}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-[hsl(0_0%_45%)]">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Dados isolados por loja · gestores e funcionários
      </div>
    </div>
  );
}