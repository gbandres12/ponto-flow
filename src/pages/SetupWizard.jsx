import React, { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { storeScheduleFields } from "@/lib/scheduleBuild";
import SetupStepper from "@/components/setup/SetupStepper";
import StepCompany from "@/components/setup/StepCompany";
import StepSchedule from "@/components/setup/StepSchedule";
import StepEmployee from "@/components/setup/StepEmployee";
import StepRegister from "@/components/setup/StepRegister";
import StepPreview from "@/components/setup/StepPreview";
import { StepWelcome, StepDone } from "@/components/setup/StepWelcomeDone";

const ud = (u, k) => u?.data?.[k] ?? u?.[k];

export default function SetupWizard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(0);
  const [store, setStore] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Retomada: reabre na etapa salva, com a loja e o funcionário já criados.
  useEffect(() => {
    if (!user) return;
    (async () => {
      const saved = Number(ud(user, "setup_step")) || 0;
      const sid = ud(user, "setup_store_id");
      const eid = ud(user, "setup_employee_id");
      const [s, e] = await Promise.all([
        sid ? base44.entities.Store.get(sid).catch(() => null) : null,
        eid ? base44.entities.Employee.get(eid).catch(() => null) : null,
      ]);
      setStore(s); setEmployee(e);
      setStep(s ? Math.min(saved, 6) : Math.min(saved, 1));
      setReady(true);
    })();
  }, [user?.id]);

  if (user && ud(user, "account_type") === "employee") return <Navigate to="/ponto" replace />;

  async function go(n, extra = {}) {
    setError("");
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
    await base44.auth.updateMe({ setup_step: n, ...extra }).catch(() => {});
  }

  async function run(fn) {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(e?.message || "Não foi possível salvar. Tente novamente."); }
    setBusy(false);
  }

  const saveCompany = (form) => run(async () => {
    const data = { name: form.name.trim(), address: form.address, cnpj: form.cnpj };
    if (store) { setStore(await base44.entities.Store.update(store.id, data)); return go(2); }
    const created = await base44.entities.Store.create({ ...data, manager_name: user.full_name || user.email });
    const fresh = await base44.auth.me();
    const ids = Array.from(new Set([...(fresh.store_ids || fresh.data?.store_ids || []), created.id]));
    await base44.auth.updateMe({ account_type: ud(fresh, "account_type") || "manager", store_ids: ids });
    setStore(created);
    await go(2, { setup_store_id: created.id });
  });

  const saveSchedule = (sched) => run(async () => {
    setStore(await base44.entities.Store.update(store.id, storeScheduleFields(sched)));
    await go(3);
  });

  const saveEmployee = (form) => run(async () => {
    const emp = await base44.entities.Employee.create({
      full_name: form.full_name.trim(), role: form.role.trim(),
      store_id: store.id, store_name: store.name, status: "active",
    });
    setEmployee(emp);
    await go(4, { setup_employee_id: emp.id });
  });

  const finish = () => run(async () => {
    await base44.auth.updateMe({ setup_step: 7, setup_done: true });
    window.location.href = "/";
  });

  const back = () => go(step - 1);

  return (
    <div className="min-h-[100dvh] bg-[hsl(0_0%_3.9%)] text-[hsl(0_0%_98%)]">
      <div className="mx-auto w-full max-w-xl px-5 pt-8 sm:pt-16 pb-6">
        <div className="flex items-center justify-between mb-8">
          <span className="text-xs font-medium tracking-wider uppercase text-[hsl(0_0%_50%)]">Configuração inicial</span>
          {step > 0 && step < 6 && (
            <button onClick={() => navigate("/")} className="text-xs text-[hsl(0_0%_63.9%)] hover:text-white min-h-[44px] px-2">Continuar depois</button>
          )}
        </div>
        {!ready ? (
          <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-[hsl(0_0%_50%)]" /></div>
        ) : (
          <>
            <SetupStepper step={step} />
            <div key={step} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
              {step === 0 && <StepWelcome onNext={() => go(1)} />}
              {step === 1 && <StepCompany store={store} onBack={back} onSave={saveCompany} busy={busy} error={error} />}
              {step === 2 && <StepSchedule store={store} onBack={back} onSave={saveSchedule} busy={busy} />}
              {step === 3 && <StepEmployee existing={employee} onBack={back} onSave={saveEmployee} onSkip={() => go(4)} busy={busy} error={error} />}
              {step === 4 && <StepRegister store={store} onBack={back} onNext={() => go(5, { setup_qr_seen: true })} />}
              {step === 5 && <StepPreview store={store} employeeName={employee?.full_name} onBack={back} onNext={() => go(6)} />}
              {step === 6 && <StepDone storeName={store?.name} onFinish={finish} busy={busy} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}