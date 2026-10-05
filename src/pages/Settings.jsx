import React from "react";
import { useAuth } from "@/lib/AuthContext";
import { Settings as SettingsIcon } from "lucide-react";
import TimezoneSettings from "@/components/TimezoneSettings";
import HolidaySettings from "@/components/HolidaySettings";
import TimezoneReview from "@/components/TimezoneReview";
import TelegramSettings from "@/components/TelegramSettings";

export default function Settings() {
  const { user } = useAuth();
  const canView = user?.role === "admin" || user?.data?.account_type === "manager";
  if (!canView) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-indigo-400" /> Configurações
        </h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
          Fuso horário oficial, feriados do ano, notificações Telegram e revisão de registros existentes.
        </p>
      </div>
      {user?.role === "admin" && <TimezoneSettings />}
      <HolidaySettings />
      <TelegramSettings />
      <TimezoneReview />
    </div>
  );
}