import React from "react";
import { QrCode, Camera, MapPin } from "lucide-react";
import { StepHead, StepActions } from "@/components/setup/SetupUI";
import StoreQR from "@/components/StoreQR";

const METHODS = [
  { icon: QrCode, title: "QR Code da loja", text: "Confirma que a pessoa está na loja certa." },
  { icon: Camera, title: "Foto do rosto", text: "Uma selfie no momento da marcação evita ponto por outra pessoa." },
  { icon: MapPin, title: "Localização", text: "O GPS do aparelho é salvo junto com cada marcação." },
];

export default function StepRegister({ store, onBack, onNext }) {
  return (
    <div>
      <StepHead icon={QrCode} title="Como o ponto é registrado" text="Tudo já vem ativado. Imprima o QR Code abaixo e deixe-o visível na loja, perto do aparelho de ponto." />
      <div className="grid sm:grid-cols-[1fr_auto] gap-5 items-start">
        <div className="space-y-2.5">
          {METHODS.map((m) => (
            <div key={m.title} className="flex gap-3 rounded-xl border border-[hsl(0_0%_12%)] bg-[hsl(0_0%_6%)] p-3.5">
              <m.icon className="w-4 h-4 text-indigo-300 mt-0.5 shrink-0" />
              <div><div className="text-sm font-medium">{m.title}</div><div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{m.text}</div></div>
            </div>
          ))}
        </div>
        <div className="mx-auto"><StoreQR store={store} /></div>
      </div>
      <StepActions onBack={onBack} onNext={onNext} nextLabel="Ver como o funcionário usa" />
    </div>
  );
}