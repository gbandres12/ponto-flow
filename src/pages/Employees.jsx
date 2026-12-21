import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { Users, Plus, X, Trash2, Pencil, Loader2, Building2, Search, FileText, Wallet } from "lucide-react";
import { exportFrequencySheet } from "@/lib/timesheetExport";
import SalaryFields from "@/components/SalaryFields";
import DailyPayFields from "@/components/DailyPayFields";
import ShiftModeFields from "@/components/ShiftModeFields";

const emptyForm = {
  full_name: "",
  user_id: "",
  cpf: "",
  employee_code: "",
  ctps: "",
  role: "",
  department: "",
  store_id: "",
  hire_date: "",
  base_salary: "",
  additional_percent: "",
  hourly_rate: "",
  overtime_rate: "",
  transport_allowance: "",
  meal_allowance: "",
  absence_fee: "",
  monday_absence_fee: "",
  special_day_rate: "",
  pay_days: "",
  status: "active",
};

const statusMap = {
  active: { label: "Ativo", cls: "bg-emerald-500/10 text-emerald-400" },
  on_leave: { label: "Afastado", cls: "bg-amber-500/10 text-amber-400" },
  terminated: { label: "Demitido", cls: "bg-rose-500/10 text-rose-400" },
};

const fmtMoney = (v) =>
  v ? Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—";

export default function Employees() {
  const [employees, setEmployees] = useState([]);
  const [stores, setStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [storeFilter, setStoreFilter] = useState("all");
  const [exportEmp, setExportEmp] = useState(null);
  const [exportMonth, setExportMonth] = useState("");
  const [exporting, setExporting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [emps, sts, usrs] = await Promise.all([
        base44.entities.Employee.list("-created_date", 200),
        base44.entities.Store.list("name"),
        base44.entities.User.list("-created_date", 200).catch(() => []),
      ]);
      setEmployees(emps);
      setStores(sts);
      setUsers(usrs);
    } catch {}
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const storeName = (id) => stores.find((s) => s.id === id)?.name || "—";

  const filtered = employees.filter((e) => {
    if (storeFilter !== "all" && e.store_id !== storeFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (e.full_name || "").toLowerCase().includes(q) || (e.role || "").toLowerCase().includes(q);
    }
    return true;
  });

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  function openEdit(emp) {
    setEditing(emp);
    setError("");
    setForm({
      full_name: emp.full_name || "",
      user_id: emp.user_id || "",
      cpf: emp.cpf || "",
      employee_code: emp.employee_code || "",
      ctps: emp.ctps || "",
      role: emp.role || "",
      department: emp.department || "",
      store_id: emp.store_id || "",
      hire_date: emp.hire_date || "",
      base_salary: emp.base_salary ?? "",
      additional_percent: emp.additional_percent ?? "",
      hourly_rate: emp.hourly_rate ?? "",
      overtime_rate: emp.overtime_rate ?? "",
      transport_allowance: emp.transport_allowance ?? "",
      meal_allowance: emp.meal_allowance ?? "",
      absence_fee: emp.absence_fee ?? "",
      monday_absence_fee: emp.monday_absence_fee ?? "",
      special_day_rate: emp.special_day_rate ?? "",
      pay_days: emp.pay_days || "",
      status: emp.status || "active",
      two_punch: !!emp.two_punch,
      shift_start: emp.shift_start || "",
    });
    setShowForm(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.full_name || !form.role || !form.store_id) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        user_id: form.user_id || null,
        base_salary: form.base_salary ? Number(form.base_salary) : null,
        additional_percent: form.additional_percent ? Number(form.additional_percent) : null,
        hourly_rate: form.hourly_rate ? Number(form.hourly_rate) : null,
        overtime_rate: form.overtime_rate ? Number(form.overtime_rate) : null,
        transport_allowance: form.transport_allowance ? Number(form.transport_allowance) : null,
        meal_allowance: form.meal_allowance ? Number(form.meal_allowance) : null,
        absence_fee: form.absence_fee ? Number(form.absence_fee) : null,
        monday_absence_fee: form.monday_absence_fee ? Number(form.monday_absence_fee) : null,
        special_day_rate: form.special_day_rate ? Number(form.special_day_rate) : null,
        store_name: storeName(form.store_id),
      };
      if (editing) {
        await base44.entities.Employee.update(editing.id, payload);
      } else {
        await base44.entities.Employee.create(payload);
      }
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err?.message || "Não foi possível salvar. Verifique se a loja selecionada pertence à sua conta.");
    }
    setSaving(false);
  }

  async function handleDelete(emp) {
    if (!confirm(`Excluir o funcionário "${emp.full_name}"?`)) return;
    try {
      await base44.entities.Employee.delete(emp.id);
      await load();
    } catch (err) {
      alert("Não foi possível excluir: " + (err?.message || "sem permissão para esta loja."));
    }
  }

  function openExport(emp) {
    const now = new Date();
    setExportMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    setExportEmp(emp);
  }

  async function doExport() {
    if (!exportEmp || !exportMonth) return;
    setExporting(true);
    try {
      const [y, mo] = exportMonth.split("-").map(Number);
      const [all, allAdj, allVac, allAbs, allSch] = await Promise.all([
        base44.entities.PunchRecord.list("-timestamp", 1000),
        base44.entities.DayAdjustment.list("-created_date", 2000).catch(() => []),
        base44.entities.Vacation.list("-created_date", 1000).catch(() => []),
        base44.entities.Absence.list("-created_date", 1000).catch(() => []),
        base44.entities.WorkSchedule.list("-created_date", 3000).catch(() => []),
      ]);
      const punches = all.filter((r) => {
        const d = r.work_date || (r.timestamp || "").slice(0, 10);
        return d.startsWith(exportMonth) && (r.employee_id === exportEmp.user_id || r.created_by_id === exportEmp.user_id || r.employee_id === exportEmp.id);
      });
      const adjustments = allAdj.filter((a) => a.date && a.date.startsWith(exportMonth) && a.employee_id === exportEmp.id);
      const vacations = allVac.filter((v) => v.employee_id === exportEmp.id);
      const absences = allAbs.filter((a) => a.date && a.date.startsWith(exportMonth) && a.employee_id === exportEmp.id);
      const store = stores.find((s) => s.id === exportEmp.store_id) || null;
      exportFrequencySheet({
        employee: exportEmp, store, year: y, month: mo - 1, punches, adjustments, vacations, absences,
        schedules: allSch.filter((s) => s.employee_id === exportEmp.id),
      });
      setExportEmp(null);
    } catch {}
    setExporting(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Funcionários</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Cadastro de colaboradores, salário e valor de horas.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/salarios-em-massa"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors"
          >
            <Wallet className="w-4 h-4" /> Salários em massa
          </Link>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors"
          >
            <Plus className="w-4 h-4" /> Novo funcionário
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(0_0%_63.9%)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou cargo..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm placeholder:text-[hsl(0_0%_45%)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <select
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Todas as lojas</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Users className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhum funcionário cadastrado.</p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((emp) => {
            const st = statusMap[emp.status] || statusMap.active;
            return (
              <div key={emp.id} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4 hover:border-[hsl(0_0%_22%)] transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500/20 to-violet-500/10 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{emp.full_name}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5 flex items-center gap-1.5">
                        <Building2 className="w-3 h-3" /> {storeName(emp.store_id)} · {emp.role || "—"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openExport(emp)} title="Exportar ficha de ponto" className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-indigo-400 transition-colors">
                      <FileText className="w-4 h-4" />
                    </button>
                    <button onClick={() => openEdit(emp)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white transition-colors">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(emp)} className="p-2 rounded-lg hover:bg-rose-500/10 text-[hsl(0_0%_63.9%)] hover:text-rose-400 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-[hsl(0_0%_10%)]">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Salário base</div>
                    <div className="text-sm font-medium tabular-nums mt-0.5">
                      {fmtMoney(emp.base_salary)}
                      {emp.additional_percent ? <span className="text-[10px] text-indigo-400 ml-1">+{emp.additional_percent}%</span> : null}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Hora normal</div>
                    <div className="text-sm font-medium tabular-nums mt-0.5">{fmtMoney(emp.hourly_rate)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Hora extra</div>
                    <div className="text-sm font-medium tabular-nums mt-0.5 text-amber-400">{fmtMoney(emp.overtime_rate)}</div>
                  </div>
                </div>
                {(emp.transport_allowance || emp.meal_allowance) ? (
                  <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-[hsl(0_0%_10%)]">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Salário efetivo</div>
                      <div className="text-sm font-medium tabular-nums mt-0.5 text-emerald-400">
                        {fmtMoney(Number(emp.base_salary || 0) * (1 + (Number(emp.additional_percent) || 0) / 100))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Vale-transporte</div>
                      <div className="text-sm font-medium tabular-nums mt-0.5">{fmtMoney(emp.transport_allowance)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[hsl(0_0%_45%)]">Vale-alimentação</div>
                      <div className="text-sm font-medium tabular-nums mt-0.5">{fmtMoney(emp.meal_allowance)}</div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-display font-semibold">{editing ? "Editar funcionário" : "Novo funcionário"}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">{error}</div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Nome completo *">
                  <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} />
                </Field>
                <Field label="CPF">
                  <input value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} placeholder="000.000.000-00" className={inputCls} />
                </Field>
                <Field label="Matrícula">
                  <input value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} placeholder="000045" className={inputCls} />
                </Field>
                <Field label="CTPS">
                  <input value={form.ctps} onChange={(e) => setForm({ ...form, ctps: e.target.value })} placeholder="00000562562/02221" className={inputCls} />
                </Field>
                <Field label="Cargo *">
                  <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Ex: Vendedor" className={inputCls} />
                </Field>
                <Field label="Lotação">
                  <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="001 Vendas" className={inputCls} />
                </Field>
                <Field label="Loja *">
                  <select required value={form.store_id} onChange={(e) => setForm({ ...form, store_id: e.target.value })} className={inputCls}>
                    <option value="">Selecione...</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>{s.code ? `${s.code} — ` : ""}{s.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Data de admissão">
                  <input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} className={inputCls} />
                </Field>
                <Field label="Status">
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={inputCls}>
                    <option value="active">Ativo</option>
                    <option value="on_leave">Afastado</option>
                    <option value="terminated">Demitido</option>
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Conta de usuário (login)">
                    <select value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })} className={inputCls}>
                      <option value="">Sem vínculo</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>{u.full_name ? `${u.full_name} · ` : ""}{u.email}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <ShiftModeFields form={form} setForm={setForm} inputCls={inputCls} />
                <SalaryFields form={form} setForm={setForm} inputCls={inputCls} />
                {stores.find((s) => s.id === form.store_id)?.daily_pay_mode && (
                  <DailyPayFields form={form} setForm={setForm} inputCls={inputCls} />
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editing ? "Salvar" : "Cadastrar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {exportEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setExportEmp(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-lg font-display font-semibold">Ficha de ponto</h2>
                <p className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">{exportEmp.full_name}</p>
              </div>
              <button onClick={() => setExportEmp(null)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">Mês de referência</label>
            <input type="month" value={exportMonth} onChange={(e) => setExportMonth(e.target.value)} className={inputCls} />
            <p className="text-[11px] text-[hsl(0_0%_45%)] mt-2">Exporta no formato Controle de Frequência (A4 paisagem).</p>
            <div className="flex gap-3 pt-4">
              <button type="button" onClick={() => setExportEmp(null)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors">
                Cancelar
              </button>
              <button type="button" onClick={doExport} disabled={exporting} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60 transition-colors">
                {exporting && <Loader2 className="w-4 h-4 animate-spin" />} Exportar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = "w-full px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-sm focus:outline-none focus:border-indigo-500";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-[hsl(0_0%_63.9%)] mb-1.5">{label}</span>
      {children}
    </label>
  );
}