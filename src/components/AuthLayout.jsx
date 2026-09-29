import React from "react";
import AuthBrandPanel from "@/components/AuthBrandPanel";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="dark min-h-screen grid lg:grid-cols-2 bg-background text-foreground font-body">
      <AuthBrandPanel />
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 mb-5 shadow-lg shadow-indigo-500/20">
              <Icon className="w-6 h-6 text-white" aria-hidden="true" />
            </div>
            <h1 className="text-3xl font-display font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="text-muted-foreground mt-2">{subtitle}</p>}
          </div>
          <div className="bg-card rounded-2xl border border-border p-6 sm:p-8">
            {children}
          </div>
          {footer && (
            <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>
          )}
        </div>
      </div>
    </div>
  );
}