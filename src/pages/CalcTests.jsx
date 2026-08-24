import React, { useEffect, useState } from "react";
import { runAllTests } from "@/lib/hourBankCalc.test";
import { CheckCircle2, XCircle, FlaskConical, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export default function CalcTests() {
  const [res, setRes] = useState(null);

  useEffect(() => {
    try {
      setRes(runAllTests());
    } catch (e) {
      setRes({ error: String(e) });
    }
  }, []);

  return (
    <div className="space-y-6">
      <Link to="/banco-horas" className="flex items-center gap-1.5 text-sm text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
        <ArrowLeft className="w-4 h-4" /> Voltar
      </Link>
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight flex items-center gap-2">
          <FlaskConical className="w-6 h-6 text-indigo-400" /> Testes do Cálculo
        </h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
          Verifica jornada, minutos trabalhados, conversão HH:mm e compensação de sábado.
        </p>
      </div>

      {!res ? (
        <div className="text-sm text-[hsl(0_0%_63.9%)]">Executando...</div>
      ) : res.error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          Erro ao executar: {res.error}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
              <div className="text-2xl font-display font-semibold text-emerald-400">{res.passed}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Passaram</div>
            </div>
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
              <div className={`text-2xl font-display font-semibold ${res.failed > 0 ? "text-rose-400" : "text-[hsl(0_0%_63.9%)]"}`}>{res.failed}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Falharam</div>
            </div>
            <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
              <div className="text-2xl font-display font-semibold">{res.passed + res.failed}</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)]">Total</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] divide-y divide-[hsl(0_0%_10%)] overflow-hidden">
            {res.results.map((r, i) => (
              <div key={i} className="flex items-start gap-3 p-3.5">
                {r.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{r.name}</div>
                  {!r.ok && (
                    <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1 tabular-nums">
                      esperado: <span className="text-emerald-400">{JSON.stringify(r.expected)}</span> · obtido:{" "}
                      <span className="text-rose-400">{JSON.stringify(r.actual)}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}