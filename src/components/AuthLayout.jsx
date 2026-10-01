import React from "react";
import { Clock } from "lucide-react";
import AuthBrandPanel from "@/components/AuthBrandPanel";

export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className="dark min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-background text-foreground font-body">
      <AuthBrandPanel />
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2.5 mb-10">
            <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center">
              <Clock className="w-5 h-5 text-black" />
            </div>
            <span className="font-display font-semibold text-lg tracking-tight">VibePunch</span>
          </div>
          <h1 className="text-3xl font-display font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted-foreground mt-2 mb-8">{subtitle}</p>}
          {children}
          {footer && <p className="text-sm text-muted-foreground mt-8">{footer}</p>}
        </div>
      </div>
    </div>
  );
}