import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Retorna os funcionarios ativos da loja escaneada no QR + das lojas do grupo
// do quiosque (user.store_ids), alem das marcacoes de hoje — via service-role,
// de forma independente do RLS do usuario. O QR Code fisico autoriza o quiosque
// a listar os funcionarios da loja onde ele esta.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const scannedStoreId = body.store_id;
    if (!scannedStoreId) return Response.json({ error: 'store_id obrigatorio' }, { status: 400 });

    const myStoreIds = user.store_ids || (user.data && user.data.store_ids) || [];
    const allowedIds = new Set([scannedStoreId, ...myStoreIds]);

    const [all, todayPunches] = await Promise.all([
      base44.asServiceRole.entities.Employee.filter({ status: 'active' }),
      base44.asServiceRole.entities.PunchRecord.filter({
        work_date: new Date().toISOString().slice(0, 10),
      }).catch(() => []),
    ]);

    const employees = all
      .filter((e) => e.store_id && allowedIds.has(e.store_id))
      .map((e) => ({
        id: e.id,
        full_name: e.full_name,
        role: e.role,
        store_id: e.store_id,
        store_name: e.store_name,
      }))
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'pt-BR'));

    const empIds = new Set(employees.map((e) => e.id));
    const punches = (todayPunches || [])
      .filter((p) => p.employee_id && empIds.has(p.employee_id))
      .map((p) => ({
        id: p.id,
        employee_id: p.employee_id,
        punch_type: p.punch_type,
        timestamp: p.timestamp,
        work_date: p.work_date,
      }));

    return Response.json({ employees, punches });
  } catch (error) {
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 });
  }
}