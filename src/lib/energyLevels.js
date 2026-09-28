import { Zap, Smile, BatteryLow, BatteryWarning } from "lucide-react";

export const ENERGY_LEVELS = [
  { key: "high", label: "Cheio de energia", score: 4, icon: Zap, chip: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  { key: "calm", label: "Tranquilo", score: 3, icon: Smile, chip: "bg-sky-500/10 text-sky-400 border-sky-500/20" },
  { key: "tired", label: "Cansado", score: 2, icon: BatteryLow, chip: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  { key: "drained", label: "Esgotado", score: 1, icon: BatteryWarning, chip: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
];

export function energyMeta(key) {
  return ENERGY_LEVELS.find((l) => l.key === key) || ENERGY_LEVELS[1];
}

export function scoreColor(avg) {
  if (avg >= 3) return "text-emerald-400";
  if (avg >= 2.5) return "text-sky-400";
  if (avg >= 2) return "text-amber-400";
  return "text-rose-400";
}