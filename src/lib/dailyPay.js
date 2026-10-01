// Remuneração por diária (lojas com daily_pay_mode). Usa os dias já apurados pelo banco de horas.
export function computeDailyPay(employee, days) {
  const fee = Number(employee.absence_fee) || 0;
  const mondayFee = Number(employee.monday_absence_fee) || fee * 3;
  const rate = Number(employee.special_day_rate) || 0;
  const faltas = days.filter((d) => d.status === "falta");
  const mondayFaltas = faltas.filter((d) => d.weekday === 1).length;
  const otherFaltas = faltas.length - mondayFaltas;
  // Feriado em fim de semana conta uma vez só (um dia = um registro).
  const specialDays = days.filter(
    (d) => (d.status === "trabalhado" || d.status === "ajustado") && d.workedMin > 0 &&
      (d.isHoliday || d.weekday === 0 || d.weekday === 6)
  ).length;
  const discount = otherFaltas * fee + mondayFaltas * mondayFee;
  const extra = specialDays * rate;
  return { otherFaltas, mondayFaltas, discount, specialDays, extra, net: extra - discount };
}