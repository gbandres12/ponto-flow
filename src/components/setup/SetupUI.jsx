import React from "react";
import { Loader2, ArrowLeft } from "lucide-react";

export const inputCls = "w-full px-4 py-3 rounded-xl bg-[hsl(0_0%_5%)] border border-[hsl(0_0%_14.9%)] text-base sm:text-sm placeholder:text-[hsl(0_0%_40%)] focus:outline-none focus:border-indigo-500 min-h-[48px] transition-colors";

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[hsl(0_0%_70%)] mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-[hsl(0_0%_50%)] mt-1.5 leading-relaxed">{hint}</span>}
    </label>
  );
}

export function StepHead({ icon: Icon, title, text }) {
  return (
    <div className="mb-6">
      <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center mb-4">
        <Icon className="w-5 h-5 text-indigo-300" />
      </div>
      <h2 className="text-xl sm:text-2xl font-display font-semibold tracking-tight">{title}</h2>
      <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1.5 leading-relaxed">{text}</p>
    </div>
  );
}

export function StepActions({ onBack, onNext, nextLabel = "Continuar", busy, disabled, secondary }) {
  return (
    <div className="sticky bottom-0 -mx-5 sm:mx-0 mt-8 px-5 sm:px-0 py-4 bg-[hsl(0_0%_3.9%)]/95 backdrop-blur sm:bg-transparent border-t border-[hsl(0_0%_10%)] sm:border-0 flex items-center gap-3">
      {onBack && (
        <button type="button" onClick={onBack} className="w-12 h-12 shrink-0 rounded-xl border border-[hsl(0_0%_14.9%)] flex items-center justify-center text-[hsl(0_0%_70%)] hover:text-white hover:bg-[hsl(0_0%_9%)] transition-colors" aria-label="Voltar">
          <ArrowLeft className="w-4 h-4" />
        </button>
      )}
      {secondary}
      <button type="button" onClick={onNext} disabled={busy || disabled} className="flex-1 h-12 rounded-xl bg-indigo-500 text-white text-sm font-semibold hover:bg-indigo-400 disabled:opacity-50 transition-colors flex items-center justify-center gap-2">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {nextLabel}
      </button>
    </div>
  );
}