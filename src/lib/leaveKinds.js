// Tipos de afastamento por período (férias e licenças).
// O cálculo do banco de horas trata qualquer registro de Vacation como
// "justificado" (excluído do saldo), cobrindo todos os dias do intervalo
// start_date -> end_date. O `kind` apenas controla o rótulo exibido.
export const VACATION_KINDS = [
  { value: "ferias", label: "Férias" },
  { value: "licenca_maternidade", label: "Licença maternidade" },
  { value: "licenca_paternidade", label: "Licença paternidade" },
];

export const KIND_LABEL = {
  ferias: "Férias",
  licenca_maternidade: "Licença maternidade",
  licenca_paternidade: "Licença paternidade",
};

export function kindLabel(k) {
  return KIND_LABEL[k] || "Férias";
}