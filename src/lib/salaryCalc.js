// Padrão CLT: 220 horas mensais; hora extra com adicional de 50%.
export const MONTHLY_HOURS = 220;
export const OVERTIME_MULTIPLIER = 1.5;

// Salário efetivo = salário base × (1 + adicional%). Gerentes, por exemplo,
// podem receber 20% ou 40% de adicional sobre o salário base.
export function effectiveSalary(salary, additionalPercent = 0) {
  const s = Number(salary);
  if (!s || s <= 0) return 0;
  const pct = Number(additionalPercent) || 0;
  return s * (1 + pct / 100);
}

// Calcula hora normal e hora extra a partir do salário efetivo (base + adicional).
export function computeRates(salary, additionalPercent = 0) {
  const eff = effectiveSalary(salary, additionalPercent);
  if (!eff || eff <= 0) return { hourly_rate: "", overtime_rate: "" };
  const hourly = eff / MONTHLY_HOURS;
  const overtime = hourly * OVERTIME_MULTIPLIER;
  return {
    hourly_rate: Number(hourly.toFixed(2)),
    overtime_rate: Number(overtime.toFixed(2)),
  };
}

// Aplica o cálculo a um formulário, preenchendo apenas os campos vazios
// (respeita edições manuais). Use `force=true` para sobrescrever.
export function applyRatesToForm(form, force = false) {
  const { hourly_rate, overtime_rate } = computeRates(form.base_salary, form.additional_percent);
  return {
    ...form,
    hourly_rate: force || !form.hourly_rate ? hourly_rate : form.hourly_rate,
    overtime_rate: force || !form.overtime_rate ? overtime_rate : form.overtime_rate,
  };
}