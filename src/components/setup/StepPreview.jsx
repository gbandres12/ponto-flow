import React, { useState } from "react";
import { Smartphone, QrCode, UserCircle, Camera, CheckCircle2 } from "lucide-react";
import { StepHead, StepActions } from "@/components/setup/SetupUI";

const SCREENS = [
  { icon: QrCode, title: "1. Escaneia o QR Code", text: "Abre Registrar Ponto e aponta a câmera para o QR da loja." },
  { icon: UserCircle, title: "2. Toca no próprio nome", text: "O sistema já mostra qual é a próxima marcação: entrada, almoço ou saída." },
  { icon: Camera, title: "3. Tira a foto", text: "Uma selfie rápida e toca em Registrar." },
  { icon: CheckCircle2, title: "Pronto!", text: "A marcação aparece no Histórico para você na hora." },
];

export default function StepPreview({ store, employeeName, onBack, onNext }) {
  const [i, setI] = useState(0);
  const s = SCREENS[i];
  return (
    <div>
      <StepHead icon={Smartphone} title="O que o funcionário vê" text="Uma prévia do registro — nada é gravado aqui. Toque nas etapas para navegar." />
      <div className="mx-auto max-w-[280px] rounded-[2rem] border border-[hsl(0_0%_18%)] bg-[hsl(0_0%_6%)] p-5 shadow-2xl shadow-indigo-500/5">
        <div className="text-[10px] text-center text-[hsl(0_0%_50%)] mb-4 truncate">{store?.name}</div>
        <div key={i} className="text-center py-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 flex items-center justify-center mx-auto mb-4"><s.icon className="w-6 h-6 text-indigo-300" /></div>
          <div className="text-sm font-medium">{s.title}</div>
          <p className="text-xs text-[hsl(0_0%_63.9%)] mt-1.5 leading-relaxed">{i === 1 && employeeName ? `Ex: ${employeeName} → Entrada. ` : ""}{s.text}</p>
        </div>
        <div className="flex justify-center gap-1.5 mt-2">
          {SCREENS.map((_, k) => (
            <button key={k} onClick={() => setI(k)} aria-label={`Etapa ${k + 1}`} className="p-2">
              <span className={`block h-1.5 rounded-full transition-all ${k === i ? "w-5 bg-indigo-400" : "w-1.5 bg-[hsl(0_0%_25%)]"}`} />
            </button>
          ))}
        </div>
      </div>
      <StepActions onBack={onBack} onNext={i < SCREENS.length - 1 ? () => setI(i + 1) : onNext} nextLabel={i < SCREENS.length - 1 ? "Próxima tela" : "Entendi, concluir"} />
    </div>
  );
}