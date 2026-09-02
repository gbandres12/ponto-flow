// Motivos predefinidos para ajustes de dia e edições/exclusões de marcação.
// O motivo é obrigatório em toda alteração; "Outro" libera texto livre.
export const ADJUSTMENT_REASONS = [
  { key: "system_test", label: "Sistema em teste" },
  { key: "employee_forgot", label: "Funcionário esqueceu de bater e pediu correção" },
  { key: "registry_error", label: "Erro de registro do sistema" },
  { key: "equipment_failure", label: "Falha no equipamento/câmera" },
  { key: "qr_not_read", label: "QR Code não leu" },
  { key: "manager_delay", label: "Atraso justificado pelo gestor" },
  { key: "health_absence", label: "Falta por problema de saúde justificada" },
  { key: "bank_compensation", label: "Banco de horas compensado" },
  { key: "training", label: "Treinamento" },
  { key: "external_meeting", label: "Reunião externa" },
  { key: "legacy_sheet_import", label: "Importação de folha de ponto antiga" },
  { key: "other", label: "Outro" },
];

export const REASON_OTHER = "other";

export function reasonLabel(key) {
  const r = ADJUSTMENT_REASONS.find((x) => x.key === key);
  return r ? r.label : key || "";
}

// Retorna o texto a exibir no extrato/PDF: rótulo do motivo, ou texto livre quando "Outro".
export function reasonDisplay(reasonKey, reasonText) {
  if (!reasonKey) return reasonText?.trim() || "—";
  if (reasonKey === REASON_OTHER) return reasonText?.trim() ? reasonText.trim() : "Outro";
  return reasonLabel(reasonKey);
}