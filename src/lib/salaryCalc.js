// Padrão CLT: 220 horas mensais; hora extra com adicional de 50%.
export const MONTHLY_HOURS = 220;
export const OVERTIME_MULTIPLIER = 1.5;

// Calcula hora normal e hora extra a partir do salário base mensal.
export function computeRates(salary) {
  const s = Number(salary);
  if (!s || s <= 0) return { hourly_rate: "", overtime_rate: "" };
  const hourly = s / MONTHLY_HOURS;
  const overtime = hourly * OVERTIME_MULTIPLIER;
  return {
    hourly_rate: Number(hourly.toFixed(2)),
    overtime_rate: Number(overtime.toFixed(2)),
  };
}

// Aplica o cálculo a um formulário, preenchendo apenas os campos vazios
// (respeita edições manuais). Use `force=true` para sobrescrever.
export function applyRatesToForm(form, force = false) {
  const { hourly_rate, overtime_rate } = computeRates(form.base_salary);
  return {
    ...form,
    hourly_rate: force || !form.hourly_rate ? hourly_rate : form.hourly_rate,
    overtime_rate: force || !form.overtime_rate ? overtime_rate : form.overtime_rate,
  };
}