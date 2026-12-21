import { dayFactsForEmployee } from "./pontoFacts.ts";

// Composição das mensagens do Telegram (resumo do dia e fechamento do mês),
// compartilhada entre o disparo agendado (telegramDaily) e as perguntas que
// o gestor faz ao robô (telegramWebhook). Formato fixo, sem IA. Os fatos
// (faltas, atrasos, batidas incompletas) vêm de pontoFacts.ts, que espelha as
// regras do motor de banco de horas. Tudo no fuso fixo da operação.

const DEFAULT_TZ = "America/Sao_Paulo";

export function fmtDate(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

export function greeting(hour) {
  return hour >= 18 ? "Boa noite" : hour >= 12 ? "Boa tarde" : "Bom dia";
}

export async function loadTimezone(svc) {
  try {
    const recs = await svc.entities.AppSetting.filter({ key: "timezone" });
    const v = recs && recs[0] && recs[0].value;
    if (v) return v;
  } catch {}
  return DEFAULT_TZ;
}

// Fuso efetivo de uma loja: o fuso próprio da loja ou o padrão da operação.
export function storeTzOf(store, fallbackTz) {
  const tz = store && store.timezone;
  if (!tz) return fallbackTz;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return fallbackTz;
  }
}

export async function loadDayData(svc, dateStr) {
  const [stores, employees, punches, absences, adjustments, vacations, holidays] = await Promise.all([
    svc.entities.Store.list("name", 500),
    svc.entities.Employee.list("-created_date", 500),
    svc.entities.PunchRecord.list("-timestamp", 3000),
    // Atestados e ajustes carregados sem filtro de data: servem tanto ao aviso
    // do dia quanto ao aviso de fechamento do mês (dia 21+).
    svc.entities.Absence.list("-created_date", 1000),
    svc.entities.DayAdjustment.list("-created_date", 2000),
    svc.entities.Vacation.list("-created_date", 1000),
    svc.entities.Holiday.list("date", 1000),
  ]);
  return { stores, employees, punches, absences, adjustments, vacations, holidays };
}

// Pendências do dia, agrupadas por loja, já filtradas pelos avisos que o
// gestor escolheu receber. storeIds = null significa todas as lojas (dono).
// O parâmetro tz é o fuso padrão da operação — cada loja usa seu fuso próprio.
export function collectAlerts(cfg, data, dateStr, tz, storeIds) {
  const byStore = {};
  data.employees.forEach((emp) => {
    if (emp.status === "terminated") return;
    if (storeIds && !storeIds.includes(emp.store_id)) return;
    const store = data.stores.find((s) => s.id === emp.store_id);
    if (!store) return;
    const f = dayFactsForEmployee({
      employee: emp, store,
      punches: data.punches, absences: data.absences, vacations: data.vacations,
      adjustments: data.adjustments, holidays: data.holidays,
      dateStr, tz: storeTzOf(store, tz),
    });
    if (!f || f.skip) return;

    // EPI incompleto no dia (unidades que exigem EPI).
    const epiMiss = new Set<string>();
    if (cfg.alert_epi !== false) {
      data.punches.forEach((p) => {
        if (p.employee_id === emp.id && p.work_date === dateStr && p.epi_checked) {
          (p.epi_missing || []).forEach((m) => epiMiss.add(m));
        }
      });
    }
    const epiFaltando = [...epiMiss];

    let entry;
    if (f.falta) {
      if (!cfg.alert_faltas) return;
      entry = { nome: emp.full_name, pendencia: "nao_bateu_ponto" };
    } else {
      const lateMin = cfg.alert_atrasos ? f.lateMin : 0;
      const missing = cfg.alert_incompletas ? f.missing : [];
      if (lateMin <= 0 && missing.length === 0 && epiFaltando.length === 0) return;
      entry = { nome: emp.full_name, entrada: f.entryTime, atraso_min: lateMin, batidas_faltantes: missing, epi_faltando: epiFaltando };
    }
    const key = store.name || store.id;
    (byStore[key] = byStore[key] || []).push(entry);
  });
  return Object.entries(byStore).map(([loja, funcionarios]) => ({ loja, funcionarios }));
}

// Mensagem em formato fixo: saudação + total, um bloco por loja (📍), uma linha
// por pendência (•). Sem IA — o gestor escaneia loja a loja, todo dia igual.
export function composeStructuredText(alerts, hour, dateLabel) {
  const greet = greeting(hour);
  if (!alerts || alerts.length === 0) {
    return `${greet}! Resumo de ${dateLabel}: dia tranquilo — nenhuma pendência nas suas lojas. Bom descanso!`;
  }
  const total = alerts.reduce((s, l) => s + l.funcionarios.length, 0);
  const blocks = alerts.map((l) => {
    const lines = l.funcionarios.map((f) => {
      if (f.pendencia === "nao_bateu_ponto") return `• ${f.nome}: não bateu o ponto`;
      const bits = [];
      if (f.atraso_min > 0) bits.push(`${f.atraso_min} min de atraso (entrou às ${f.entrada})`);
      if (f.batidas_faltantes && f.batidas_faltantes.length > 0) {
        bits.push(`sem registrar ${f.batidas_faltantes.join(", ")}`);
      }
      if (f.epi_faltando && f.epi_faltando.length > 0) {
        bits.push(`⛑️ EPI incompleto (sem ${f.epi_faltando.join(", ")})`);
      }
      return `• ${f.nome}: ${bits.join(" e ")}`;
    });
    return `📍 ${l.loja}\n${lines.join("\n")}`;
  });
  return `${greet}! Resumo de ${dateLabel} — ${total} pendência(s) em ${alerts.length} loja(s):\n\n${blocks.join("\n\n")}`;
}

export function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function groupByEmployee(list) {
  const m = {};
  (list || []).forEach((r) => {
    (m[r.employee_id] = m[r.employee_id] || []).push(r);
  });
  return m;
}

// Aviso de fechamento (dia 21+): por funcionário, dias do mês (até ontem) com
// batidas incompletas ou faltas sem justificar — o que precisa de ajuste antes
// de fechar a folha. storeIds = null significa todas as lojas (dono).
export function collectMonthReview(data, dateStr, tz, storeIds) {
  const ym = dateStr.slice(0, 7);
  const start = `${ym}-01`;
  const end = addDaysStr(dateStr, -1);
  const punchesByEmp = groupByEmployee(data.punches);
  const absByEmp = groupByEmployee(data.absences);
  const vacByEmp = groupByEmployee(data.vacations);
  const adjByEmp = groupByEmployee(data.adjustments);
  const byStore = {};
  data.employees.forEach((emp) => {
    if (emp.status === "terminated") return;
    if (storeIds && !storeIds.includes(emp.store_id)) return;
    const store = data.stores.find((s) => s.id === emp.store_id);
    if (!store) return;
    let incomplete = 0;
    let faltas = 0;
    for (let ds = start; ds <= end; ds = addDaysStr(ds, 1)) {
      const f = dayFactsForEmployee({
        employee: emp, store,
        punches: punchesByEmp[emp.id] || [],
        absences: absByEmp[emp.id] || [],
        vacations: vacByEmp[emp.id] || [],
        adjustments: adjByEmp[emp.id] || [],
        holidays: data.holidays,
        dateStr: ds, tz: storeTzOf(store, tz),
      });
      if (!f || f.skip) continue;
      if (f.falta) faltas += 1;
      else if (f.missing && f.missing.length > 0) incomplete += 1;
    }
    if (incomplete + faltas === 0) return;
    const key = store.name || store.id;
    (byStore[key] = byStore[key] || []).push({ nome: emp.full_name, incomplete, faltas });
  });
  return Object.entries(byStore).map(([loja, funcionarios]) => ({ loja, funcionarios }));
}

export function composeReviewText(alerts, dateStr) {
  const [y, m] = dateStr.split("-");
  const lastDay = addDaysStr(dateStr, -1).slice(8, 10);
  if (!alerts || alerts.length === 0) {
    return `📌 Fechamento do mês (01/${m} a ${lastDay}/${m}): nenhum funcionário com horas em aberto — folha pronta para fechar!`;
  }
  const total = alerts.reduce((s, l) => s + l.funcionarios.length, 0);
  const blocks = alerts.map((l) => {
    const lines = l.funcionarios.map((f) => {
      const bits = [];
      if (f.incomplete > 0) bits.push(`${f.incomplete} dia(s) com batidas incompletas`);
      if (f.faltas > 0) bits.push(`${f.faltas} falta(s) sem justificar`);
      return `• ${f.nome}: ${bits.join(" e ")}`;
    });
    return `📍 ${l.loja}\n${lines.join("\n")}`;
  });
  return `📌 Fechamento do mês — ${total} funcionário(s) com horas em aberto (01/${m} a ${lastDay}/${m}/${y}):\n\n${blocks.join("\n\n")}`;
}

// Escopo do gestor: as lojas dele ou, quando é admin, todas as lojas. O
// horário do aviso é interpretado no fuso das lojas do escopo: a primeira
// loja com fuso próprio define o fuso do gestor; sem fuso próprio, vale o
// fuso padrão da operação (globalTz). Retorna { skipped } quando o usuário
// não pode receber/consultar avisos.
export async function resolveManagerScope(svc, cfg, globalTz = "America/Sao_Paulo", stores = null) {
  const user = await svc.entities.User.get(cfg.user_id);
  if (!user) return { skipped: "usuario_inexistente" };
  const accountType = user.account_type || (user.data && user.data.account_type);
  if (accountType !== "manager" && user.role !== "admin") return { skipped: "sem_permissao" };
  let storeIds = user.store_ids || (user.data && user.data.store_ids) || [];
  if (!Array.isArray(storeIds)) storeIds = [];
  if (storeIds.length === 0 && user.role !== "admin") return { skipped: "sem_lojas" };
  const scopeIds = storeIds.length > 0 ? storeIds : null;
  if (!scopeIds) return { storeIds: null, tz: globalTz };
  if (!stores) {
    try { stores = await svc.entities.Store.list("name", 500); } catch { stores = []; }
  }
  const withTz = (stores || []).find((s) => scopeIds.includes(s.id) && s.timezone);
  return { storeIds: scopeIds, tz: withTz ? storeTzOf(withTz, globalTz) : globalTz };
}

// ---------- Aviso de escala do próximo mês ----------

const MONTHS_PT = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function monthLabel(ym) {
  const [y, m] = String(ym || "").split("-").map(Number);
  if (!y || !m) return "";
  return `${MONTHS_PT[m - 1]} de ${y}`;
}

function nextMonthYm(dateStr) {
  const [y, m] = String(dateStr).split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

// Lojas com escala pendente: funcionário ativo sem escala semanal cadastrada ou
// escala da loja não revisada no mês corrente. storeIds = null → todas as lojas.
export function collectSchedulePending(stores, employees, schedules, storeIds, todayStr) {
  const ym = String(todayStr).slice(0, 7);
  const out = [];
  (stores || []).forEach((store) => {
    if (storeIds && !storeIds.includes(store.id)) return;
    const active = (employees || []).filter(
      (e) => e.store_id === store.id && (e.status || "active") === "active"
    );
    if (active.length === 0) return;
    const missing = active.filter(
      (e) => !(schedules || []).some((s) => s.employee_id === e.id && s.start_time && s.end_time)
    );
    const storeSchedules = (schedules || []).filter((s) => s.store_id === store.id);
    const reviewed = storeSchedules.some(
      (s) => String(s.updated_date || s.created_date || "").slice(0, 7) === ym
    );
    if (missing.length === 0 && reviewed) return;
    out.push({ loja: store.name || store.id, sem_escala: missing.length, revisada: reviewed });
  });
  return out;
}

export function composeScheduleText(pending, dateStr) {
  const target = monthLabel(nextMonthYm(dateStr));
  if (!pending || pending.length === 0) {
    return `📅 Escala de ${target}: tudo certo — todas as suas lojas com escala definida.`;
  }
  const blocks = pending.map((p) => {
    const bits = [];
    if (p.sem_escala > 0) bits.push(`${p.sem_escala} funcionário(s) sem escala definida`);
    if (!p.revisada) bits.push("escala do mês ainda não revisada");
    return `📍 ${p.loja}\n• ${bits.join(" e ")}`;
  });
  return `📅 Escala de ${target} pendente — ${pending.length} loja(s) para ajustar:\n\n${blocks.join("\n\n")}\n\nMonte a escala em Escalas, no Ponto Flow.`;
}