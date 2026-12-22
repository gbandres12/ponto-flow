import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Building2, Plus, X, Trash2, Loader2, FileText, MapPin, Clock, Pencil, Globe, CalendarDays, QrCode } from "lucide-react";
import { Link } from "react-router-dom";
import { COMMON_TIMEZONES, getAppTimezone } from "@/lib/timezone";
import StoreQR from "@/components/StoreQR";
import StoreEmployees from "@/components/StoreEmployees";

const empty = { name: "", code: "", address: "", cnpj: "", activity: "", manager_name: "", daily_hours: 8, works_saturday: false, timezone: "", require_epi: false, daily_pay_mode: false, qr_optional: false, journey_change_date: "", journey_previous_hours: "" };

export default function Stores() {
  const { user } = useAuth();
  const [stores, setStores] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [storeIds, setStoreIds] = useState([]);
  const [editing, setEditing] = useState(null);
  // Só o admin ou quem cadastrou a loja trava/destrava e altera um fuso travado.
  const canLockTz = user?.role === "admin" || !editing || editing.created_by_id === user?.id;
  const tzBlocked = !canLockTz && !!editing?.timezone_locked;

  useEffect(() => {
    if (user?.data?.store_ids) setStoreIds(user.data.store_ids);
  }, [user]);

  async function load() {
    setLoading(true);
    try {
      const [sts, emps] = await Promise.all([
        base44.entities.Store.list("-created_date"),
        base44.entities.Employee.list("-created_date", 500),
      ]);
      setStores(sts);
      setEmployees(emps);
    } catch {}
    setLoading(false);
  }
  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setForm(empty);
    setEditing(null);
    setShowForm(true);
  }

  function openEdit(s) {
    setForm({ ...empty, ...s, timezone: s.timezone || "" });
    setEditing(s);
    setShowForm(true);
  }

  async function save(e) {
    e.preventDefault();
    if (!form.name) return;
    setSaving(true);
    try {
      if (editing) {
        const patch = { ...form };
        if (!canLockTz) { delete patch.timezone_locked; if (editing.timezone_locked) delete patch.timezone; }
        await base44.entities.Store.update(editing.id, patch);
      } else {
        const s = await base44.entities.Store.create({
          ...form,
          timezone: form.timezone || getAppTimezone(),
          manager_name: form.manager_name || user?.full_name || "",
        });
        const fresh = await base44.auth.me();
        const existing = Array.from(new Set(fresh.store_ids || fresh.data?.store_ids || []));
        const next = Array.from(new Set([...existing, s.id]));
        setStoreIds(next);
        await base44.auth.updateMe({ store_ids: next });
      }
      setForm(empty);
      setEditing(null);
      setShowForm(false);
      await load();
    } catch (err) {
      alert("Não foi possível salvar a loja: " + (err?.message || "sem permissão."));
    }
    setSaving(false);
  }

  // Liga/desliga a exigência de QR Code desta loja direto no cartão —
  // é o que o quiosque lê para mostrar (ou não) a escolha da loja na tela.
  async function toggleQr(s) {
    const next = !s.qr_optional;
    try {
      await base44.entities.Store.update(s.id, { qr_optional: next });
      setStores((prev) => prev.map((x) => (x.id === s.id ? { ...x, qr_optional: next } : x)));
    } catch (err) {
      alert("Não foi possível alterar o QR Code: " + (err?.message || "sem permissão."));
    }
  }

  async function remove(s) {
    if (!confirm(`Excluir a loja "${s.name}"? Os funcionários vinculados permanecerão.`)) return;
    try {
      await base44.entities.Store.delete(s.id);
      const fresh = await base44.auth.me();
      const existing = Array.from(new Set(fresh.store_ids || fresh.data?.store_ids || []));
      const next = existing.filter((id) => id !== s.id);
      setStoreIds(next);
      await base44.auth.updateMe({ store_ids: next });
      await load();
    } catch {}
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">Lojas</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Cadastre suas empresas e gere o QR Code de cada loja para o ponto.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/escalas-em-massa?aba=lojas"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)] transition-colors min-h-[44px]"
          >
            <CalendarDays className="w-4 h-4" /> Jornadas em massa
          </Link>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" /> Nova loja
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[hsl(0_0%_63.9%)]">
          <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
        </div>
      ) : stores.length === 0 ? (
        <div className="text-center py-16 text-[hsl(0_0%_63.9%)]">
          <Building2 className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">Nenhuma loja cadastrada. Crie a primeira para gerar o QR Code.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {stores.map((s) => (
            <div key={s.id} className="space-y-3">
              <div className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/15 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium truncate flex items-center gap-2">
                        {s.name}
                        {s.code && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300">{s.code}</span>}
                      </div>
                      <div className="text-xs text-[hsl(0_0%_63.9%)] truncate flex items-center gap-1">
                        <MapPin className="w-3 h-3 shrink-0" /> {s.address || "—"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(s)}
                      title="Editar loja"
                      className="p-2 rounded-lg hover:bg-indigo-500/10 text-[hsl(0_0%_63.9%)] hover:text-indigo-400 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => remove(s)}
                      title="Excluir loja"
                      className="p-2 rounded-lg hover:bg-rose-500/10 text-[hsl(0_0%_63.9%)] hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-[hsl(0_0%_10%)] text-xs space-y-1.5 text-[hsl(0_0%_63.9%)]">
                  {s.cnpj && (
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3 h-3" /> CNPJ: {s.cnpj}
                    </div>
                  )}
                  {s.manager_name && <div>Gerente: {s.manager_name}</div>}
                  {s.require_epi && <div className="text-amber-300">Exige EPI na batida</div>}
                  <button
                    onClick={() => toggleQr(s)}
                    title="Ligar/desligar a exigência de QR Code nesta loja"
                    className={`w-full flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-[11px] font-medium transition-colors min-h-[36px] ${s.qr_optional ? "bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/15" : "bg-[hsl(0_0%_7%)] border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)] hover:text-white"}`}
                  >
                    <QrCode className="w-3.5 h-3.5 shrink-0" />
                    {s.qr_optional ? "Ponto sem QR Code (liberado)" : "QR Code obrigatório — liberar"}
                  </button>
                  {s.journey_change_date && (
                    <div className="flex items-center gap-1.5 text-emerald-300">
                      <CalendarDays className="w-3 h-3" /> Nova jornada desde {s.journey_change_date.split("-").reverse().join("/")}
                    </div>
                  )}
                  {s.timezone && (
                    <div className="flex items-center gap-1.5 text-indigo-300">
                      <Globe className="w-3 h-3" /> Fuso próprio: {s.timezone}
                    </div>
                  )}
                </div>
              </div>
              <StoreQR store={s} />
              <Link
                to={`/jornada?loja=${s.id}`}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-xs font-medium text-indigo-300 hover:bg-indigo-500/10 hover:border-indigo-500/30 transition-colors min-h-[44px]"
              >
                <Clock className="w-3.5 h-3.5" /> Configurar jornada semanal
              </Link>
              <StoreEmployees store={s} employees={employees} onAdded={load} />
            </div>
          ))}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowForm(false)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_5%)] p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-display font-semibold">{editing ? "Editar loja" : "Nova loja"}</h2>
              <button onClick={() => setShowForm(false)} className="p-2 rounded-lg hover:bg-[hsl(0_0%_14.9%)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={save} className="space-y-4">
              <Field label="Nome da loja *">
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="Ex: Loja Centro" />
              </Field>
              <Field label="Código / ID da loja">
                <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={inputCls} placeholder="Ex: 001" />
              </Field>
              <Field label="Endereço">
                <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputCls} placeholder="Rua, número, cidade" />
              </Field>
              <Field label="CNPJ">
                <input value={form.cnpj} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className={inputCls} placeholder="00.000.000/0000-00" />
              </Field>
              <Field label="Atividade">
                <input value={form.activity} onChange={(e) => setForm({ ...form, activity: e.target.value })} className={inputCls} placeholder="Ex: Comércio de confecções" />
              </Field>
              <Field label="Gerente responsável">
                <input value={form.manager_name} onChange={(e) => setForm({ ...form, manager_name: e.target.value })} className={inputCls} placeholder={user?.full_name || user?.email || ""} />
              </Field>
              <Field label="Fuso horário da loja">
                <select
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  disabled={tzBlocked}
                  className={`${inputCls} disabled:opacity-60`}
                >
                  <option value="">Fuso padrão da operação</option>
                  {COMMON_TIMEZONES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
                <span className="block text-[11px] text-[hsl(0_0%_45%)] mt-1">
                  {tzBlocked ? "Fuso travado pelo responsável da loja." : "Só para lojas em fuso diferente do padrão. Ao alterar o fuso de uma loja com histórico, revise as datas em Configurações → Registros."}
                </span>
                {canLockTz && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, timezone_locked: !form.timezone_locked })}
                    className={`mt-2 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors min-h-[44px] ${form.timezone_locked ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
                  >
                    {form.timezone_locked ? "🔒 Fuso travado (outros gerentes não alteram)" : "Travar fuso desta loja"}
                  </button>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Horas/dia útil">
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="12"
                    value={form.daily_hours}
                    onChange={(e) => setForm({ ...form, daily_hours: Number(e.target.value) || 8 })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Trabalha sábado">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, works_saturday: !form.works_saturday })}
                    className={`w-full px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px] ${form.works_saturday ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
                  >
                    {form.works_saturday ? "Sim (compensa)" : "Não"}
                  </button>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nova jornada desde">
                  <input
                    type="date"
                    value={form.journey_change_date || ""}
                    onChange={(e) => setForm({ ...form, journey_change_date: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <Field label="Jornada anterior (h/semana)">
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="60"
                    value={form.journey_previous_hours ?? ""}
                    onChange={(e) => setForm({ ...form, journey_previous_hours: e.target.value === "" ? "" : Number(e.target.value) })}
                    className={inputCls}
                    placeholder="44"
                  />
                </Field>
              </div>
              <span className="block text-[11px] text-[hsl(0_0%_45%)] -mt-2">
                A partir dessa data vale a jornada atual da loja. O relatório de frequência marca o dia da mudança e a jornada anterior.
              </span>
              {/cba/i.test(form.name || "") && <button
                type="button"
                onClick={() => setForm({ ...form, require_epi: !form.require_epi })}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors min-h-[44px] ${form.require_epi ? "bg-amber-500/15 text-amber-300 border border-amber-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
              >
                {form.require_epi ? "✓ Exige EPI na batida (capacete, colete e bota)" : "Não exige EPI na batida"}
              </button>}
              <button
                type="button"
                onClick={() => setForm({ ...form, daily_pay_mode: !form.daily_pay_mode })}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors min-h-[44px] ${form.daily_pay_mode ? "bg-amber-500/15 text-amber-300 border border-amber-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
              >
                {form.daily_pay_mode ? "✓ Remuneração por diária (falta, segunda, dias especiais)" : "Remuneração por diária desligada"}
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, qr_optional: !form.qr_optional })}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-medium text-left transition-colors min-h-[44px] ${form.qr_optional ? "bg-amber-500/15 text-amber-300 border border-amber-500/30" : "bg-[hsl(0_0%_7%)] border border-[hsl(0_0%_14.9%)] text-[hsl(0_0%_63.9%)]"}`}
              >
                {form.qr_optional ? "✓ Ponto sem QR Code (escolhe a loja na tela)" : "QR Code obrigatório no ponto"}
              </button>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2.5 rounded-xl border border-[hsl(0_0%_14.9%)] text-sm font-medium hover:bg-[hsl(0_0%_10%)]">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} {editing ? "Salvar alterações" : "Criar loja"}
                </button>
              </div>
            </form>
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