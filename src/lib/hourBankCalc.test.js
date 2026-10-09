// Testes automatizados do cálculo de jornada/banco de horas/compensação.
// Rodar via página /testes-calculo ou importando runAllTests().
import {
  dayWorkedMinutes,
  expectedMinutesForDay,
  weeklyExpectedMinutes,
  computeEmployeeDays,
  incompletePunchDaysForEmployee,
} from "@/lib/hourBankCalc";
import { isAfternoonDay } from "@/lib/afternoonShift";
import { minToHHmm, parseHHmm, decimalToMin, fmtHoursHHmm } from "@/lib/hourFormat";
import { punchWorkDate } from "@/lib/nightShift";

function assert(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  return { name, ok, actual, expected };
}

function mkPunch(type, date, time, empId = "e1") {
  return { punch_type: type, timestamp: `${date}T${time}:00.000Z`, work_date: date, employee_id: empId };
}

// Jornada da loja estilo Ana Nina: seg-sex 8h, sábado 4h.
function store8h() {
  return {
    weekly_schedule: {
      sunday: { workday: false, expected_hours: 0 },
      monday: { workday: true, expected_hours: 8 },
      tuesday: { workday: true, expected_hours: 8 },
      wednesday: { workday: true, expected_hours: 8 },
      thursday: { workday: true, expected_hours: 8 },
      friday: { workday: true, expected_hours: 8 },
      saturday: { workday: true, expected_hours: 4 },
    },
  };
}

function store75() {
  return {
    weekly_schedule: {
      sunday: { workday: false, expected_hours: 0 },
      monday: { workday: true, expected_hours: 7.5 },
      tuesday: { workday: true, expected_hours: 7.5 },
      wednesday: { workday: true, expected_hours: 7.5 },
      thursday: { workday: true, expected_hours: 7.5 },
      friday: { workday: true, expected_hours: 7.5 },
      saturday: { workday: true, expected_hours: 4 },
    },
  };
}

function runAllTests() {
  const results = [];

  // 1. 08:30-17:00 com 1h de intervalo (12:00-13:00) = 450 min = 07:30
  const d1 = dayWorkedMinutes([
    mkPunch("entry", "2026-08-17", "08:30"),
    mkPunch("lunch_out", "2026-08-17", "12:00"),
    mkPunch("lunch_in", "2026-08-17", "13:00"),
    mkPunch("exit", "2026-08-17", "17:00"),
  ]);
  results.push(assert("08:30-17:00 c/ 1h intervalo = 450 min", d1, 450));

  // 2. 5 dias de 450 min = 2250 min = 37:30 semanais
  const weekPunches = [];
  for (let i = 17; i <= 21; i++) {
    const dd = String(i).padStart(2, "0");
    weekPunches.push(mkPunch("entry", `2026-08-${dd}`, "08:30"));
    weekPunches.push(mkPunch("lunch_out", `2026-08-${dd}`, "12:00"));
    weekPunches.push(mkPunch("lunch_in", `2026-08-${dd}`, "13:00"));
    weekPunches.push(mkPunch("exit", `2026-08-${dd}`, "17:00"));
  }
  let weekTotal = 0;
  for (let i = 17; i <= 21; i++) {
    const dd = String(i).padStart(2, "0");
    weekTotal += dayWorkedMinutes(weekPunches.filter((p) => p.work_date === `2026-08-${dd}`));
  }
  results.push(assert("5 × 450 = 2250 min (37:30)", weekTotal, 2250));

  // 3. Sábado 08:30-12:00 = 210 min = 03:30
  const sat = dayWorkedMinutes([
    mkPunch("entry", "2026-08-22", "08:30"),
    mkPunch("exit", "2026-08-22", "12:00"),
  ]);
  results.push(assert("Sábado 08:30-12:00 = 210 min", sat, 210));

  // 4. Intervalo de sábado 12:00-12:30 = 30 min (implícito: descontado do trabalhado)
  const satFull = dayWorkedMinutes([
    mkPunch("entry", "2026-08-22", "08:30"),
    mkPunch("lunch_out", "2026-08-22", "12:00"),
    mkPunch("lunch_in", "2026-08-22", "12:30"),
    mkPunch("exit", "2026-08-22", "17:00"),
  ]);
  results.push(assert("Sábado 08:30-17:00 c/ intervalo 12:00-12:30 = 480 min", satFull, 480));

  // 5. Compensação: semana com déficit de 150 min (5×-30) + sábado surplus 240 => excedente +90
  const emp = { id: "e1" };
  const punches = [...weekPunches,
    mkPunch("entry", "2026-08-22", "08:30"),
    mkPunch("lunch_out", "2026-08-22", "12:00"),
    mkPunch("lunch_in", "2026-08-22", "12:30"),
    mkPunch("exit", "2026-08-22", "17:00"),
  ];
  const res = computeEmployeeDays({
    employee: emp, store: store8h(),
    punches, absences: [], vacations: [], adjustments: [],
    start: "2026-08-17", end: "2026-08-23", today: new Date("2026-08-23T23:59:00Z"),
  });
  // saldo semanal em minutos: -150 + 240 = +90
  results.push(assert("Saldo semanal pós-compensação = 90 min", res.balanceMin, 90));
  const satDay = res.days.find((d) => d.date === "2026-08-22");
  results.push(assert("Sábado aplicou 150 min de compensação", satDay.compensationAppliedMin, 150));
  results.push(assert("Sábado excedente = 90 min", satDay.balanceMin, 90));
  // dias da semana ficam zerados (déficit abatido)
  const tue = res.days.find((d) => d.date === "2026-08-18");
  results.push(assert("Terça (déficit -30) abatida => 0 min", tue.balanceMin, 0));

  // 6. 7,5 horas decimais -> 450 min -> "07:30"
  results.push(assert("7.5h dec => 450 min", decimalToMin(7.5), 450));
  results.push(assert("450 min => 07:30", minToHHmm(450), "07:30"));
  results.push(assert("fmtHoursHHmm(7.5) => 07:30", fmtHoursHHmm(7.5), "07:30"));

  // 7. "07:50" -> 470 min
  results.push(assert('"07:50" => 470 min', parseHHmm("07:50"), 470));
  results.push(assert("470 min => 07:50", minToHHmm(470), "07:50"));

  // 8. Jornada da loja aplicada: loja 8h vs loja 7,5h produzem esperados diferentes
  const expA = expectedMinutesForDay(store8h(), 1); // segunda
  const expB = expectedMinutesForDay(store75(), 1);
  results.push(assert("Loja 8h: segunda = 480 min", expA, 480));
  results.push(assert("Loja 7,5h: segunda = 450 min", expB, 450));
  results.push(assert("Jornada semanal loja 8h = 2640 min (44h)", weeklyExpectedMinutes(store8h()), 2640));

  // 9. Sábado sem déficit na semana => surplus normal (sem compensação a abater)
  // Seg-sex 08:30-17:30 com 1h almoço = 8h (esperado 8h) => saldo 0 em todos os dias.
  const punchesNoDef = [];
  for (let i = 17; i <= 21; i++) {
    const dd = String(i).padStart(2, "0");
    punchesNoDef.push(mkPunch("entry", `2026-08-${dd}`, "08:30"));
    punchesNoDef.push(mkPunch("lunch_out", `2026-08-${dd}`, "12:00"));
    punchesNoDef.push(mkPunch("lunch_in", `2026-08-${dd}`, "13:00"));
    punchesNoDef.push(mkPunch("exit", `2026-08-${dd}`, "17:30"));
  }
  // semana 5×8h (saldo 0) + sábado 8h (esperado 4h => +240)
  const allP = [...punchesNoDef,
    mkPunch("entry", "2026-08-22", "08:30"),
    mkPunch("lunch_out", "2026-08-22", "12:00"),
    mkPunch("lunch_in", "2026-08-22", "12:30"),
    mkPunch("exit", "2026-08-22", "17:00"),
  ];
  const res2 = computeEmployeeDays({
    employee: { id: "e1" }, store: store8h(),
    punches: allP, absences: [], vacations: [], adjustments: [],
    start: "2026-08-17", end: "2026-08-23", today: new Date("2026-08-23T23:59:00Z"),
  });
  const sat2 = res2.days.find((d) => d.date === "2026-08-22");
  results.push(assert("Sábado sem déficit na semana => excedente 240 min", sat2.balanceMin, 240));

  // 10. Feriado: quem não trabalhou não é debitado; dia marcado como feriado.
  const holidays10 = [{ date: "2026-08-19", name: "Feriado teste" }];
  const resF = computeEmployeeDays({
    employee: { id: "e1" }, store: store8h(),
    punches: [], absences: [], vacations: [], adjustments: [],
    holidays: holidays10, start: "2026-08-17", end: "2026-08-23", today: new Date("2026-08-23T23:59:00Z"),
  });
  const wedF = resF.days.find((d) => d.date === "2026-08-19");
  results.push(assert("Feriado sem marcação => status feriado", wedF.status, "feriado"));
  // saldo da semana: 4 faltas de 480 (seg,ter,qui,sex) + falta de sábado 240 = -2160; feriado não debita.
  results.push(assert("Feriado sem marcação não debita (demais faltas somam)", resF.balanceMin, -2160));

  // 11. Trabalhou no feriado: horas fora do saldo, destacadas à parte.
  const resW = computeEmployeeDays({
    employee: { id: "e1" }, store: store8h(),
    punches: [
      mkPunch("entry", "2026-08-19", "08:30"),
      mkPunch("lunch_out", "2026-08-19", "12:00"),
      mkPunch("lunch_in", "2026-08-19", "13:00"),
      mkPunch("exit", "2026-08-19", "17:00"),
    ],
    absences: [], vacations: [], adjustments: [],
    holidays: holidays10, start: "2026-08-19", end: "2026-08-19", today: new Date("2026-08-23T23:59:00Z"),
  });
  results.push(assert("Trabalho no feriado => 450 min à parte", resW.holidayWorkedMin, 450));
  results.push(assert("Trabalho no feriado não entra no saldo do banco", resW.balanceMin, 0));
  results.push(assert("Trabalho no feriado não entra nas extras comuns", resW.overtimeWorkedMin, 0));

  // 12a. Turno noturno: saída de madrugada pertence à jornada de sexta e o
  // excedente é separado como extra noturno.
  const storeNight = {
    night_shift_enabled: true,
    weekly_schedule: {
      sunday: { workday: false, expected_hours: 0 },
      monday: { workday: true, expected_hours: 7.5 },
      tuesday: { workday: true, expected_hours: 7.5 },
      wednesday: { workday: true, expected_hours: 7.5 },
      thursday: { workday: true, expected_hours: 7.5 },
      friday: { workday: true, shifts: [{ start: "08:30", end: "17:00", break_start: "12:00", break_end: "13:00" }, { start: "22:00", end: "01:00" }] },
      saturday: { workday: false, expected_hours: 0 },
    },
  };
  const resNight = computeEmployeeDays({
    employee: { id: "e1" }, store: storeNight,
    punches: [
      mkPunch("entry", "2026-08-21", "08:30"),
      mkPunch("lunch_out", "2026-08-21", "12:00"),
      mkPunch("lunch_in", "2026-08-21", "13:00"),
      mkPunch("exit", "2026-08-21", "17:00"),
      mkPunch("entry", "2026-08-21", "22:00"),
      { punch_type: "exit", timestamp: "2026-08-22T01:30:00.000Z", work_date: "2026-08-21", employee_id: "e1" },
    ],
    absences: [], vacations: [], adjustments: [],
    holidays: [], start: "2026-08-21", end: "2026-08-21", today: new Date("2026-08-23T23:59:00Z"),
  });
  results.push(assert("Turno noturno: duas jornadas do dia somam em blocos (660 min)", resNight.days[0].workedMin, 660));
  results.push(assert("Turno noturno: excedente separado como extra noturno (30 min)", resNight.nightOvertimeMin, 30));

  // 12b. punchWorkDate: madrugada volta para o dia anterior; dia normal não.
  results.push(assert("punchWorkDate 01:30 => dia anterior", punchWorkDate("2026-08-22T01:30:00.000Z", storeNight, "UTC"), "2026-08-21"));
  results.push(assert("punchWorkDate 09:00 => mesmo dia", punchWorkDate("2026-08-22T09:00:00.000Z", storeNight, "UTC"), "2026-08-22"));
  results.push(assert("punchWorkDate sem turno noturno => mesmo dia", punchWorkDate("2026-08-22T01:30:00.000Z", store8h(), "UTC"), "2026-08-22"));

  // 12. Feriado recorrente casa pelo dia/mês em qualquer ano.
  const resR = computeEmployeeDays({
    employee: { id: "e1" }, store: store8h(),
    punches: [], absences: [], vacations: [], adjustments: [],
    holidays: [{ date: "2020-12-25", name: "Natal", recurring: true }],
    start: "2026-12-24", end: "2026-12-26", today: new Date("2026-12-26T23:59:00Z"),
  });
  const natal = resR.days.find((d) => d.date === "2026-12-25");
  results.push(assert("Feriado recorrente (2020-12-25) casa em 2026-12-25", natal.status, "feriado"));

  // 13. Meia falta: chegou somente à tarde — o turno da manhã vira falta
  // (déficit) e a tarde é contada normalmente, conforme os turnos da loja.
  const storeSplit = {
    weekly_schedule: {
      sunday: { workday: false, expected_hours: 0 },
      monday: { workday: true, shifts: [{ start: "08:30", end: "12:00" }, { start: "13:00", end: "17:00" }], expected_hours: 7.5 },
      tuesday: { workday: true, expected_hours: 7.5 },
      wednesday: { workday: true, expected_hours: 7.5 },
      thursday: { workday: true, expected_hours: 7.5 },
      friday: { workday: true, expected_hours: 7.5 },
      saturday: { workday: false, expected_hours: 0 },
    },
  };
  const resAF = computeEmployeeDays({
    employee: { id: "e1" }, store: storeSplit,
    punches: [
      mkPunch("entry", "2026-08-17", "13:10"),
      mkPunch("exit", "2026-08-17", "17:00"),
    ],
    absences: [], vacations: [], adjustments: [],
    holidays: [], start: "2026-08-17", end: "2026-08-17", today: new Date("2026-08-23T23:59:00Z"),
  });
  const dayAF = resAF.days[0];
  results.push(assert("Meia falta: tarde 13:10-17:00 = 230 min", dayAF.workedMin, 230));
  results.push(assert("Meia falta: saldo = -220 min (manhã como falta)", dayAF.balanceMin, -220));
  results.push(assert("Meia falta: dia conta como trabalhado", dayAF.status, "trabalhado"));
  // Chegada na manhã NÃO é dia de tarde (cut-off = fim do turno da manhã 12:00).
  results.push(assert("Chegada 08:31 não é dia só tarde", isAfternoonDay([mkPunch("entry", "2026-08-17", "08:31")], storeSplit, "2026-08-17", "UTC"), false));
  results.push(assert("Chegada 13:10 é dia só tarde", isAfternoonDay([mkPunch("entry", "2026-08-17", "13:10")], storeSplit, "2026-08-17", "UTC"), true));
  // Dia só tarde exige só entrada+saída: não conta como batida faltante.
  const inc = incompletePunchDaysForEmployee(
    [mkPunch("entry", "2026-08-17", "13:10"), mkPunch("exit", "2026-08-17", "17:00")],
    "e1", "2026-08-17", "2026-08-17", false,
    (recs, d) => isAfternoonDay(recs, storeSplit, d, "UTC")
  );
  results.push(assert("Meia falta com entrada+saída não é incompleta", inc, 0));

  // 13b. Turno único com almoço: cut-off = início do intervalo (12:00).
  const storeCont = {
    weekly_schedule: {
      sunday: { workday: false, expected_hours: 0 },
      monday: { workday: true, shifts: [{ start: "08:30", end: "17:00", break_start: "12:00", break_end: "13:00" }], expected_hours: 7.5 },
      tuesday: { workday: true, expected_hours: 7.5 },
      wednesday: { workday: true, expected_hours: 7.5 },
      thursday: { workday: true, expected_hours: 7.5 },
      friday: { workday: true, expected_hours: 7.5 },
      saturday: { workday: false, expected_hours: 0 },
    },
  };
  const resC = computeEmployeeDays({
    employee: { id: "e1" }, store: storeCont,
    punches: [
      mkPunch("entry", "2026-08-18", "14:00"),
      mkPunch("exit", "2026-08-18", "17:30"),
    ],
    absences: [], vacations: [], adjustments: [],
    holidays: [], start: "2026-08-18", end: "2026-08-18", today: new Date("2026-08-23T23:59:00Z"),
  });
  results.push(assert("Turno único: tarde 14:00-17:30 = 210 min", resC.days[0].workedMin, 210));
  results.push(assert("Turno único: saldo = -240 min (meia falta)", resC.days[0].balanceMin, -240));

  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  return { passed, failed, results };
}

export { runAllTests };