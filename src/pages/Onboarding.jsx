import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Building2, UserCog, Briefcase, Loader2, ArrowRight, Store as StoreIcon, CheckCircle2 } from "lucide-react";

export default function Onboarding() {
  const { user, isLoadingAuth } = useAuth();
  const [accountType, setAccountType] = useState(null);
  const [stores, setStores] = useState(null);
  const [form, setForm] = useState({ name: "", code: "", address: "", cnpj: "", manager_name: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    setAccountType(user.data?.account_type || null);
    if (user.data?.account_type === "manager" || user.role === "admin") {
      base44.entities.Store.list("-created_date").then(setStores).catch(() => setStores([]));
    } else {
      setStores([]);
    }
  }, [user]);

  if (isLoadingAuth || !user) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-[hsl(0_0%_63.9%)]" />
      </div>
    );
  }
  if (user.role === "admin") return <Navigate to="/" replace />;
  if (accountType === "employee") return <Navigate to="/ponto" replace />;

  async function pickRole(type) {
    try {
      await base44.auth.updateMe({ account_type: type });
      setAccountType(type);
    } catch {
      setError("Não foi possível salvar o tipo de conta.");
    }
  }

  async function createStore(e) {
    e.preventDefault();
    if (!form.name) return;
    setSaving(true);
    setError("");
    try {
      const store = await base44.entities.Store.create({
        name: form.name,
        address: form.address,
        cnpj: form.cnpj,
        manager_name: form.manager_name || user.full_name || user.email,
      });
      // Busca o store_ids atual do servidor (evita sobrescrever com lista em cache/incompleta)
      const fresh = await base44.auth.me();
      const existing = Array.from(new Set(fresh.store_ids || fresh.data?.store_ids || []));
      const nextIds = Array.from(new Set([...existing, store.id]));
      await base44.auth.updateMe({ account_type: accountType || "manager", store_ids: nextIds });
      window.location.href = "/lojas";
    } catch (err) {
      setError(err.message || "Falha ao criar loja.");
    }
    setSaving(false);
  }

  if (!accountType) {
    return (
      <div className="min-h-screen bg-[hsl(0_0%_3.9%)] text-[hsl(0_0%_98%)] flex items-center justify-center p-6">
        <div className="w-full max-w-2xl">
          <div className="text-center mb-8">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-500/20">
              <StoreIcon className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl font-display font-semibold tracking-tight">Bem-vindo ao VibePunch</h1>
            <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Como você vai usar o app?</p>
          </div>
          {error && <div className="mb-4 text-sm text-rose-400 text-center">{error}</div>}
          <div className="grid sm:grid-cols-2 gap-4">
            <button onClick={() => pickRole("manager")} className="group text-left rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 hover:border-indigo-500/50 hover:bg-indigo-500/5 transition-all">
              <div className="w-11 h-11 rounded-xl bg-indigo-500/15 flex items-center justify-center mb-4">
                <UserCog className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="font-display font-semibold text-lg">Sou Dono / Gerente</div>
              <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Cadastro da sua loja, funcionários, escalas e geração de QR Codes. Cada dono gerencia só suas lojas.</p>
              <div className="flex items-center gap-1.5 text-xs text-indigo-400 mt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                Selecionar <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
            <button onClick={() => pickRole("employee")} className="group text-left rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-all">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 flex items-center justify-center mb-4">
                <Briefcase className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="font-display font-semibold text-lg">Sou Funcionário</div>
              <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Bater ponto com QR Code, verificação facial e acompanhar meu banco de horas.</p>
              <div className="flex items-center gap-1.5 text-xs text-emerald-400 mt-4 opacity-0 group-hover:opacity-100 transition-opacity">
                Selecionar <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[hsl(0_0%_3.9%)] text-[hsl(0_0%_98%)] flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center mx-auto mb-4">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-display font-semibold tracking-tight">{stores && stores.length > 0 ? "Adicionar outra loja" : "Crie sua primeira loja"}</h1>
          <p className="text-sm text-[hsl(0_0%_63.9%)] mt-1">Cadastre a empresa que você vai gerenciar. Cada dono só vê suas próprias lojas.</p>
        </div>
        {stores && stores.length === 0 && (
          <a href="/configuracao-inicial" className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-indigo-500/40 bg-indigo-500/10 p-4 min-h-[56px] hover:bg-indigo-500/15 transition-colors">
            <div>
              <div className="text-sm font-medium text-indigo-200">Configuração guiada (recomendado)</div>
              <div className="text-xs text-[hsl(0_0%_63.9%)] mt-0.5">Loja, horário, funcionário e QR Code em ~3 minutos.</div>
            </div>
            <ArrowRight className="w-4 h-4 text-indigo-300 shrink-0" />
          </a>
        )}
        {stores && stores.length > 0 && (
          <div className="mb-5 rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-4">
            <div className="text-xs font-medium text-[hsl(0_0%_63.9%)] uppercase tracking-wider mb-2">Suas lojas</div>
            <div className="space-y-1.5">
              {stores.map((s) => (
                <div key={s.id} className="flex items-center gap-2 text-sm">
                  <StoreIcon className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="truncate">{s.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {error && <div className="mb-4 p-3 rounded-lg bg-rose-500/10 text-rose-400 text-sm text-center">{error}</div>}
        <form onSubmit={createStore} className="rounded-2xl border border-[hsl(0_0%_14.9%)] bg-[hsl(0_0%_7%)] p-6 space-y-4">
          <Field label="Nome da loja *">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="Ex: Padaria São João" />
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
          <Field label="Gerente responsável">
            <input value={form.manager_name} onChange={(e) => setForm({ ...form, manager_name: e.target.value })} className={inputCls} placeholder={user.full_name || user.email || ""} />
          </Field>
          <button type="submit" disabled={saving} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 disabled:opacity-60">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            {saving ? "Criando..." : "Criar loja e continuar"}
          </button>
        </form>
      </div>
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