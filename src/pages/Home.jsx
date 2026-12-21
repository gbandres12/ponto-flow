import React from "react";
import { useAuth } from "@/lib/AuthContext";
import ManagerDashboard from "@/components/dashboard/ManagerDashboard";
import EmployeeDashboard from "@/components/dashboard/EmployeeDashboard";

// O dashboard muda conforme quem entra: gestor vê a operação e as pendências
// de aprovação; funcionário vê o próprio dia (marcações, horas, escala, documentos).
export default function Home() {
  const { user } = useAuth();
  const isManager = user?.role === "admin" || user?.data?.account_type === "manager";
  if (!user) return null;
  return isManager ? <ManagerDashboard /> : <EmployeeDashboard user={user} />;
}