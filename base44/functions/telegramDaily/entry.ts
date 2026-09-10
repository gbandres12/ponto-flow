import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { secrets } from "base44:runtime";
import { sendTelegramMessage, callTelegram } from "../../shared/telegram.ts";
import { zonedToday, dayFactsForEmployee } from "../../shared/pontoFacts.ts";

// Avisos diários do Telegram.
//
// Ações:
//  - bot_info: dados do robô (para o painel de configuração)
//  - setup_webhook: registra o webhook no Telegram (admin)
//  - test: envia agora o resumo do dia ao gestor logado (não marca o dia como enviado)
//  - digest: disparado pelo workflow a cada 15 min — processa os gestores que
//    chegaram ao horário do aviso deles, no fuso da operação, sem repetir no mesmo dia
//    A partir do dia 21, junto do aviso diário, envia também o aviso de fechamento:
//    funcionários com batidas incompletas ou faltas sem justificar no mês (1x/mês)
//
// Os fatos (faltas, atrasos, batidas incompletas) vêm de pontoFacts.ts, que
// espelha as regras do motor de banco de horas. A mensagem é montada em formato
// fixo (bloco por loja, linha por pendência) — sempre igual e fácil de ler.
// O envio usa o fuso fixo da operação.

const DEFAULT_TZ = "America/Sao_Paulo";

function fmtDate(dateStr) {
  const [y, m, d] = String(dateStr || "").split("-");
  return `${d}/${m}/${y}`;
}

async function loadTimezone(svc) {
  try {
    const recs = await svc.entities.AppSetting.filter({ key: "timezone" });
    const v = recs && recs[0] && recs[0].value;
    if (v) return v;
  } catch {}
  return DEFAULT_TZ;
}

async function loadDayData(svc, dateStr) {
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
function collectAlerts(cfg, data, dateStr, tz, storeIds) {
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
      dateStr, tz,
    });
    if (!f || f.skip) return;

    let entry;
    if (f.falta) {
      if (!cfg.alert_faltas) return;
      entry = { nome: emp.full_name, pendencia: "nao_bateu_ponto" };
    } else {
      const lateMin = cfg.alert_atrasos ? f.lateMin : 0;
      const missing = cfg.alert_incompletas ? f.missing : [];
      if (lateMin <= 0 && missing.length === 0) return;
      entry = { nome: emp.full_name, entrada: f.entryTime, atraso_min: lateMin, batidas_faltantes: missing };
    }
    const key = store.name || store.id;
    (byStore[key] = byStore[key] || []).push(entry);
  });
  return Object.entries(byStore).map(([loja, funcionarios]) => ({ loja, funcionarios }));
}

function greeting(hour) {
  return hour >= 18 ? "Boa noite" : hour >= 12 ? "Boa tarde" : "Bom dia";
}

// Mensagem em formato fixo: saudação + total, um bloco por loja (📍), uma linha
// por pendência (•). Sem IA — o gestor escaneia loja a loja, todo dia igual.
function composeStructuredText(alerts, hour, dateLabel) {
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
      return `• ${f.nome}: ${bits.join(" e ")}`;
    });
    return `📍 ${l.loja}\n${lines.join("\n")}`;
  });
  return `${greet}! Resumo de ${dateLabel} — ${total} pendência(s) em ${alerts.length} loja(s):\n\n${blocks.join("\n\n")}`;
}

function addDaysStr(dateStr, n) {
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
function collectMonthReview(data, dateStr, tz, storeIds) {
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
        dateStr: ds, tz,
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

function composeReviewText(alerts, dateStr) {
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

// Apura e envia o resumo de um gestor. Multi-tenant: sem lojas vinculadas e
// sem ser admin, o gestor não recebe nada; com lojas, só as dele.
async function runDigestForConfig(svc, cfg, data, tz, dateStr, hour, token, force) {
  const user = await svc.entities.User.get(cfg.user_id);
  if (!user) return { skipped: "usuario_inexistente" };

  const accountType = user.account_type || (user.data && user.data.account_type);
  if (accountType !== "manager" && user.role !== "admin") return { skipped: "sem_permissao" };

  let storeIds = user.store_ids || (user.data && user.data.store_ids) || [];
  if (!Array.isArray(storeIds)) storeIds = [];
  let scoped = null;
  if (storeIds.length > 0) {
    scoped = storeIds;
  } else if (user.role !== "admin") {
    return { skipped: "sem_lojas" };
  }

  const alerts = collectAlerts(cfg, data, dateStr, tz, scoped);
  const text = composeStructuredText(alerts, hour, fmtDate(dateStr));
  const sent = await sendTelegramMessage(token, cfg.chat_id, text);

  if (!force) {
    await svc.entities.TelegramAlert.update(cfg.id, { last_sent_date: dateStr });
  }

  // Aviso de fechamento: a partir do dia 21, uma vez por mês, junto do aviso
  // diário — lista quem ainda precisa de ajuste antes de fechar a folha.
  let review = null;
  const day = Number(dateStr.slice(8, 10));
  const ym = dateStr.slice(0, 7);
  if (day >= 21 || force) {
    if (force || cfg.review_sent_month !== ym) {
      const reviewAlerts = collectMonthReview(data, dateStr, tz, scoped);
      if (reviewAlerts.length > 0 || force) {
        review = composeReviewText(reviewAlerts, dateStr);
        if (!force) {
          await sendTelegramMessage(token, cfg.chat_id, review);
          await svc.entities.TelegramAlert.update(cfg.id, { review_sent_month: ym });
        }
      }
    }
  }
  return { sent: !!(sent && sent.ok), error: sent && !sent.ok ? sent.description || "falha no envio" : null, text, review };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const token = secrets.get("TELEGRAM_BOT_TOKEN");

    let args = {};
    try { args = (await req.json()) || {}; } catch {}
    const action = args.action || "digest";

    if (!token) {
      return Response.json({ error: "Robô do Telegram não configurado (token ausente)." }, { status: 500 });
    }

    if (action === "bot_info") {
      const me = await callTelegram(token, "getMe", {});
      return Response.json({
        configured: !!(me && me.ok),
        username: (me && me.result && me.result.username) || null,
        name: (me && me.result && me.result.first_name) || null,
        error: (me && !me.ok && me.description) || null,
      });
    }

    if (action === "setup_webhook") {
      const user = await base44.auth.me();
      if (!user || user.role !== "admin") {
        return Response.json({ error: "Apenas administradores podem ativar o robô." }, { status: 403 });
      }
      const webhookSecret = secrets.get("TELEGRAM_WEBHOOK_SECRET");
      const payload = {
        url: "https://pontolojas.base44.app/functions/telegramWebhook",
        allowed_updates: ["message"],
      };
      if (webhookSecret) payload.secret_token = webhookSecret;
      const r = await callTelegram(token, "setWebhook", payload);
      return Response.json({ ok: !!(r && r.ok), description: (r && r.description) || null });
    }

    if (action === "test") {
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Não autenticado." }, { status: 401 });
      const cfgs = await base44.entities.TelegramAlert.filter({ user_id: user.id });
      const cfg = cfgs && cfgs[0];
      if (!cfg || !cfg.chat_id) {
        return Response.json({ error: "Vincule o Telegram antes de testar." }, { status: 400 });
      }
      const tz = await loadTimezone(svc);
      const now = zonedToday(tz);
      const data = await loadDayData(svc, now.date);
      const r = await runDigestForConfig(svc, cfg, data, tz, now.date, now.hour, token, true);
      if (r.sent) return Response.json({ ok: true, message: r.text, review: r.review || null });
      return Response.json({ ok: false, error: r.error || r.skipped || "Falha no envio.", message: r.text, review: r.review || null });
    }

    // ---- digest: disparo agendado (workflow) ou manual de admin/gerente ----
    try {
      const u = await base44.auth.me();
      if (u && u.role !== "admin" && (u.data && u.data.account_type) !== "manager") {
        return Response.json({ error: "Sem permissão." }, { status: 403 });
      }
    } catch {}

    const tz = await loadTimezone(svc);
    const now = zonedToday(tz);
    const cfgs = await svc.entities.TelegramAlert.filter({ enabled: true }, "-created_date", 500);
    const due = (cfgs || []).filter(
      (c) => c.chat_id && c.notify_hour === now.hour && c.last_sent_date !== now.date
    );
    const data = due.length > 0 ? await loadDayData(svc, now.date) : null;

    const results = [];
    for (const cfg of due) {
      try {
        results.push(await runDigestForConfig(svc, cfg, data, tz, now.date, now.hour, token, false));
      } catch (e) {
        results.push({ error: e.message });
      }
    }
    return Response.json({ ok: true, date: now.date, hour: now.hour, due: due.length, results });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}