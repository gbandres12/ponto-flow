import React from "react";
import { Clock3, PartyPopper, Building2, CalendarClock, UserPlus, QrCode } from "lucide-react";
import { StepActions } from "@/components/setup/SetupUI";

export function StepWelcome({ onNext }) {
  const items = [[Building2, "Sua loja"], [CalendarClock, "Horário de trabalho"], [UserPlus, "Primeiro funcionário"], [QrCode, "QR Code do ponto"]];
  return (
    <div className="pt-4 sm:pt-10">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center mb-6 shadow-lg shadow-indigo-500/20"><Clock3 className="w-7 h-7 text-white" /></div>
      <h1 className="text-3xl font-display font-semibold tracking-tight leading-tight">Vamos deixar sua loja<br className="hidden sm:block" /> pronta para o ponto.</h1>
      <p className="text-sm text-[hsl(0_0%_63.9%)] mt-3">Leva cerca de 3 minutos. Você pode parar e continuar depois — salvamos tudo.</p>
      <div className="mt-8 space-y-2">
        {items.map(([I, t], k) => (
          <div key={t} className="flex items-center gap-3 text-sm text-[hsl(0_0%_80%)]">
            <span className="w-7 h-7 rounded-lg bg-[hsl(0_0%_9%)] border border-[hsl(0_0%_14.9%)] text-[11px] flex items-center justify-center text-[hsl(0_0%_63.9%)]">{k + 1}</span>
            <I className="w-4 h-4 text-indigo-300" /> {t}
          </div>
        ))}
      </div>
      <StepActions onNext={onNext} nextLabel="Começar" />
    </div>
  );
}

export function StepDone({ storeName, onFinish, busy }) {
  return (
    <div className="pt-4 sm:pt-10 text-center">
      <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto mb-6"><PartyPopper className="w-7 h-7 text-emerald-400" /></div>
      <h2 className="text-2xl font-display font-semibold tracking-tight">Tudo pronto!</h2>
      <p className="text-sm text-[hsl(0_0%_63.9%)] mt-2 max-w-sm mx-auto">{storeName} já pode registrar o primeiro ponto. No painel você encontra um checklist com os próximos passos.</p>
      <StepActions onNext={onFinish} nextLabel="Ir para o painel" busy={busy} />
    </div>
  );
}