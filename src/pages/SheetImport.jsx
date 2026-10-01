import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { FileUp, Loader2, CheckCircle2, AlertCircle, ScanLine, Hourglass, RotateCcw } from "lucide-react";
import { Image } from "@/components/ui/image";
import SheetReviewTable from "@/components/SheetReviewTable";
import { minToHHmm } from "@/lib/hourFormat";
import {
  EXTRACT_PROMPT, EXTRACT_SCHEMA, buildRows, monthFromExtract, rowWorkedMinutes, stripAccents,
} from "@/lib/sheetImport";

function isSpreadsheet(f) {
  return !!f && /\.(csv|xlsx)$/i.test(f.name || "");
}

// Importação de folhas de ponto em papel (antigas): foto -> leitura por IA -> conferência -> importação em lote.
export default function SheetImport() {
  const [phase, setPhase] = useState("upload"); // upload | reading | review | saving | done
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState("");
  const [localPreview, setLocalPreview] = useState("");
  const [extract, setExtract] = useState(null);
  const [rows, setRows] = useState([]);
  const [monthYm, setMonthYm] = useState("");
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = useState("");
  const [empSearch, setEmpSearch] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    base44.entities.Employee.list("-created_date", 500).then(setEmployees).catch(() => {});
  }, []);

  const employee = employees.find((e) => e.id === employeeId) || null;
  const includedRows = rows.filter((r) => r.included);
  const totalMin = includedRows.reduce((s, r) => s + rowWorkedMinutes(r), 0);

  function onPickFile(f) {
    if (f && /\.xls$/i.test(f.name)) { setError("Arquivo .xls antigo: salve como .xlsx ou .csv no Excel e envie de novo."); return; }
    setFile(f || null);
    setLocalPreview(f && !isSpreadsheet(f) ? URL.createObjectURL(f) : "");
    setError("");
  }

  async function handleRead() {
    if (!file) { setError("Escolha a foto da folha primeiro."); return; }
    setError("");
    setPhase("reading");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setFileUrl(file_url);
      let data;
      if (isSpreadsheet(file)) {
        // Planilha (CSV/XLSX): extração estruturada direto das células.
        const ex = await base44.integrations.Core.ExtractDataFromUploadedFile({ file_url, json_schema: EXTRACT_SCHEMA });
        data = ex?.status === "success" ? (Array.isArray(ex.output) ? ex.output[0] : ex.output) : null;
      } else {
        data = await base44.integrations.Core.InvokeLLM({
          prompt: EXTRACT_PROMPT,
          file_urls: [file_url],
          response_json_schema: EXTRACT_SCHEMA,
        });
      }
      if (typeof data === "string") { try { data = JSON.parse(data); } catch { data = null; } }
      if (!data || !Array.isArray(data.days) || data.days.length === 0) {
        setError(isSpreadsheet(file)
          ? "Não consegui ler a planilha. Confira se ela tem as colunas de dia, entrada, almoço e saída."
          : "Não consegui ler a folha. Tente uma foto mais nítida, reta e bem iluminada.");
        setPhase("upload");
        return;
      }
      setExtract(data);
      const ym = monthFromExtract(data);
      setMonthYm(ym);
      setRows(buildRows(ym, data.days));
      // Pré-seleciona o funcionário pelo nome lido da folha
      const norm = stripAccents(data.employee_name);
      if (norm) {
        const match = employees.find(
          (e) => stripAccents(e.full_name).includes(norm) || norm.includes(stripAccents(e.full_name))
        );
        if (match) setEmployeeId(match.id);
      }
      setPhase("review");
    } catch {
      setError("Falha ao ler a folha. Tente novamente em instantes.");
      setPhase("upload");
    }
  }

  function onRowChange(i, field, value) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));
  }

  function onMonthChange(ym) {
    if (!ym) return;
    setMonthYm(ym);
    setRows(buildRows(ym, extract?.days || []));
  }

  async function handleImport() {
    if (!employee) { setError("Selecione o funcionário desta folha."); return; }
    const payloadRows = rows.filter((r) => r.included && (r.entry || r.exit));
    if (payloadRows.length === 0) { setError("Nenhum dia com horários marcados para importar."); return; }
    setError("");
    setPhase("saving");
    try {
      const existing = await base44.entities.DayAdjustment.filter({ employee_id: employee.id }, "-created_date", 2000).catch(() => []);
      const byDate = {};
      existing.forEach((a) => { if (a.date && !byDate[a.date]) byDate[a.date] = a; });
      const toCreate = [];
      const toUpdate = [];
      payloadRows.forEach((r) => {
        const payload = {
          employee_id: employee.id,
          employee_name: employee.full_name,
          store_id: employee.store_id,
          store_name: employee.store_name || "",
          date: r.date,
          kind: "worked",
          hours: Number((rowWorkedMinutes(r) / 60).toFixed(2)),
          entry_time: r.entry || null,
          lunch_out_time: r.lunch_out || null,
          lunch_in_time: r.lunch_in || null,
          exit_time: r.exit || null,
          adjustment_reason: "legacy_sheet_import",
          reason: "Importado de folha de ponto em papel",
        };
        if (byDate[r.date]) toUpdate.push({ id: byDate[r.date].id, ...payload });
        else toCreate.push(payload);
      });
      if (toCreate.length) await base44.entities.DayAdjustment.bulkCreate(toCreate);
      if (toUpdate.length) await base44.entities.DayAdjustment.bulkUpdate(toUpdate);
      setResult({ created: toCreate.length, updated: toUpdate.length, totalMin });
      setPhase("done");
    } catch {
      setError("Não foi possível salvar. Verifique suas permissões.");
      setPhase("review");
    }
  }

  function reset() {
    setPhase("upload");
    setFile(null);
    setFileUrl("");
    setLocalPreview("");
    setExtract(null);
    setRows([]);
    setEmployeeId("");
    setEmpSearch("");
    setError("");
    setResult(null);
  }

  const filteredEmployees = employees
    .filter((e) => e.status !== "terminated")
    .filter((e) => !empSearch || stripAccents(e.full_name).includes(stripAccents(empSearch)))
    .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || "", "pt-BR"));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-semibold tracking-tight">Importar Folha Antiga</h1>
        <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">
          Fotografe uma folha de ponto em papel, confira os horários lidos e importe tudo de uma vez para o banco de horas.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2.5 text-xs text-rose-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {error}
        </div>
      )}

      {phase === "upload" && (
        <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <label className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[hsl(0_0%_20%)] hover:border-indigo-500/60 transition-colors px-6 py-10 cursor-pointer text-center">
            <ScanLine className="w-10 h-10 text-indigo-400" />
            <div>
              <div className="text-sm font-medium">Escolha a foto da folha ou uma planilha (CSV, Excel .xlsx)</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)] mt-1">Foto: folha plana e bem iluminada · Planilha: colunas de dia, entrada, saída almoço, volta almoço e saída</div>
            </div>
            {file && <div className="text-xs text-indigo-300">{file.name}</div>}
            <input
              type="file"
              accept="image/*,.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => onPickFile(e.target.files?.[0] || null)}
            />
          </label>
          {localPreview && (
            <div className="rounded-xl overflow-hidden border border-[hsl(0_0%_14.9%)] max-w-md mx-auto">
              <Image src={localPreview} fittingType="fit" className="w-full max-h-72 block bg-black/40" alt="Foto da folha" />
            </div>
          )}
          <button
            onClick={handleRead}
            disabled={!file}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-40 transition-colors min-h-[44px]"
          >
            <FileUp className="w-4 h-4" /> Ler a folha
          </button>
        </div>
      )}

      {phase === "reading" && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] px-6 py-16">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
          <div className="text-sm font-medium">Lendo os horários da folha…</div>
          <div className="text-xs text-[hsl(0_0%_63.9%)]">Pode levar alguns segundos</div>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1.5 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)]">
              Nome lido: <strong className="font-medium">{extract?.employee_name || "—"}</strong>
            </span>
            {extract?.employee_code && (
              <span className="px-2.5 py-1.5 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)]">
                Matrícula: <strong className="font-medium">{extract.employee_code}</strong>
              </span>
            )}
            {extract?.period_start && extract?.period_end && (
              <span className="px-2.5 py-1.5 rounded-lg bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)]">
                Período impresso: <strong className="font-medium">{extract.period_start.split("-").reverse().join("/")} a {extract.period_end.split("-").reverse().join("/")}</strong>
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)]">Funcionário *</label>
              <input
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Buscar funcionário…"
                className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
              />
              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
              >
                <option value="">Selecione o funcionário…</option>
                {filteredEmployees.map((e) => (
                  <option key={e.id} value={e.id}>{e.full_name} — {e.store_name || "—"}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[hsl(0_0%_63.9%)]">Mês da folha *</label>
              <input
                type="month"
                value={monthYm}
                onChange={(e) => onMonthChange(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-[hsl(0_0%_45%)]">
                Corrija na tabela qualquer horário lido errado antes de importar. Domingos ficam desmarcados.
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4 items-start">
            <SheetReviewTable rows={rows} onRowChange={onRowChange} />
            {fileUrl && !isSpreadsheet(file) && (
              <div className="lg:sticky lg:top-6 rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-3">
                <Image src={fileUrl} fittingType="fit" className="w-full rounded-xl block bg-black/40" alt="Foto da folha enviada" />
                <p className="text-[11px] text-[hsl(0_0%_45%)] mt-2 text-center">Foto enviada — confira os horários ao lado</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-xs text-[hsl(0_0%_63.9%)]">
              <Hourglass className="w-3.5 h-3.5 inline mr-1" />
              {includedRows.length} dia(s) marcados · total lido <strong className="tabular-nums">{minToHHmm(totalMin)}</strong>
            </div>
            <div className="flex-1" />
            <button onClick={reset} className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px]">
              <RotateCcw className="w-4 h-4" /> Começar de novo
            </button>
            <button
              onClick={handleImport}
              disabled={!employee || includedRows.length === 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-400 disabled:opacity-40 transition-colors min-h-[44px]"
            >
              Importar {includedRows.length} dia(s)
            </button>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 px-6 py-14 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-400" />
          <div className="text-base font-semibold">
            {result?.created || 0} dia(s) importado(s){result?.updated > 0 ? ` · ${result.updated} atualizado(s)` : ""}
          </div>
          <div className="text-sm text-[hsl(0_0%_63.9%)]">
            Total registrado: <strong className="tabular-nums">{minToHHmm(result?.totalMin || 0)}</strong> — cada dia entrou como ajuste com o motivo "Importação de folha de ponto antiga".
          </div>
          <div className="flex gap-2 mt-2">
            <Link to="/banco-horas" className="px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]">
              Ver no Banco de Horas
            </Link>
            <button onClick={reset} className="px-4 py-2.5 rounded-xl bg-[hsl(0_0%_10%)] border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_14.9%)] transition-colors min-h-[44px]">
              Importar outra folha
            </button>
          </div>
        </div>
      )}
    </div>
  );
}