import React from "react";
import { ShieldCheck } from "lucide-react";
import { Image } from "@/components/ui/image";
import AuthBrandPanel from "@/components/AuthBrandPanel";
import { BRAND_NAME, BRAND_LOGO } from "@/lib/brand";

// Moldura das telas de acesso (login, cadastro, recuperar senha).
// No celular: marca no topo, título e cartão do formulário.
// No desktop: painel de marca à esquerda e formulário à direita.
export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="dark relative min-h-[100svh] w-full overflow-hidden bg-[hsl(0_0%_3.9%)] font-body text-[hsl(0_0%_98%)]">
      {/* Fundo: brilhos suaves + grade fina */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-24 -top-32 h-[380px] w-[380px] rounded-full bg-indigo-600/25 blur-[110px]" />
        <div className="absolute -right-28 top-1/3 h-[340px] w-[340px] rounded-full bg-violet-600/20 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
      </div>

      <div className="relative mx-auto grid min-h-[100svh] w-full max-w-6xl lg:grid-cols-[1.1fr_minmax(0,420px)] lg:items-center lg:gap-16 lg:px-10">
        <AuthBrandPanel />

        <div className="flex min-h-[100svh] flex-col justify-center px-5 pb-10 pt-8 sm:px-8 lg:min-h-0 lg:py-16">
          <div className="mx-auto w-full max-w-[420px]">
            {/* Marca — no celular o painel lateral não aparece */}
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <Image
                src={BRAND_LOGO}
                alt=""
                className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10"
                fittingType="fill"
              />
              <div className="leading-tight">
                <div className="font-display text-[15px] font-semibold tracking-tight">{BRAND_NAME}</div>
                <div className="text-[11px] uppercase tracking-[0.16em] text-[hsl(0_0%_50%)]">
                  Ponto e jornada
                </div>
              </div>
            </div>

            <div className="mb-6">
              {Icon && (
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 shadow-lg shadow-indigo-500/25">
                  <Icon className="h-5 w-5 text-white" aria-hidden="true" />
                </div>
              )}
              <h1 className="font-display text-[27px] font-semibold leading-tight tracking-tight sm:text-[32px]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 text-sm leading-relaxed text-[hsl(0_0%_63.9%)]">{subtitle}</p>
              )}
            </div>

            <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-7">
              {children}
            </div>

            {footer && <p className="mt-6 text-center text-sm text-[hsl(0_0%_63.9%)]">{footer}</p>}

            <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed text-[hsl(0_0%_45%)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Acesso isolado por loja
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}