import React, { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { ShieldAlert, Loader2, LogOut, RefreshCw } from "lucide-react";

export default function UserNotRegisteredError() {
  const { checkAppState, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  function retry() {
    setChecking(true);
    checkAppState().finally(() => setChecking(false));
  }

  return (
    <div className="dark min-h-screen bg-[hsl(0_0%_3.9%)] text-[hsl(0_0%_98%)] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 mb-6 rounded-2xl bg-amber-500/10">
          <ShieldAlert className="w-8 h-8 text-amber-400" />
        </div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Acesso ainda não liberado</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-3">
          Sua conta ainda não está autorizada no VibePunch. Peça ao administrador para enviar o convite e vincular seu perfil de funcionário a uma loja.
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            onClick={retry}
            disabled={checking}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 min-h-[44px]"
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {checking ? "Verificando..." : "Verificar acesso novamente"}
          </button>
          <button
            onClick={() => logout()}
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] min-h-[44px]"
          >
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </div>
    </div>
  );
}