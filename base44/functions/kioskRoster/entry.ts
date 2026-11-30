import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// Quadro de funcionários do quiosque de uma loja.
//
// Por que existe: a lista de nomes no quiosque depende das permissões (RLS) de
// quem abriu o aparelho. Quando um funcionário é cadastrado/movido para uma
// loja que o usuário do quiosque não enxerga, o nome dele desaparecia da lista
// de ponto. Esta consulta lê o quadro da LOJA (funcionários ativos + marcações
// do dia da loja, no fuso dela) com privilégio de serviço, então quem está
// cadastrado na loja sempre aparece para bater o ponto.

const NIGHT_MORNING_CUTOFF_MIN = 6 * 60;
const DEFAULT_TZ = 'America/Sao_Paulo';

function validTz(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function zonedParts(date, tz) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const o = {};
  parts.forEach((p) => { if (p.type !== 'literal') o[p.type] = p.value; });
  if (o.hour === '24') o.hour = '00';
  return o;
}

function addDaysStr(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function punchFields(r) {
  return {
    id: r.id,
    employee_id: r.employee_id,
    employee_name: r.employee_name,
    punch_type: r.punch_type,
    timestamp: r.timestamp,
    work_date: r.work_date,
    store_id: r.store_id,
    store_name: r.store_name,
    status: r.status,
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const storeId = body.store_id;
    const employeeId = body.employee_id || null;
    if (!storeId || typeof storeId !== 'string') {
      return Response.json({ error: 'store_id é obrigatório' }, { status: 400 });
    }

    const store = await base44.asServiceRole.entities.Store
      .get(storeId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!store) return Response.json({ error: 'Loja não encontrada' }, { status: 404 });

    const tzRecs = await base44.asServiceRole.entities.AppSetting
      .filter({ key: 'timezone' })
      .catch(() => []);
    const appTz = tzRecs?.[0]?.value && validTz(tzRecs[0].value) ? tzRecs[0].value : DEFAULT_TZ;
    const tz = store.timezone && validTz(store.timezone) ? store.timezone : appTz;

    const p = zonedParts(new Date(), tz);
    const today = `${p.year}-${p.month}-${p.day}`;
    const minutes = Number(p.hour) * 60 + Number(p.minute);
    // Turno noturno: de madrugada a jornada aberta de ontem continua valendo.
    const inNightWindow = !!store.night_shift_enabled && minutes < NIGHT_MORNING_CUTOFF_MIN;
    const yesterday = addDaysStr(today, -1);
    const dates = inNightWindow ? [today, yesterday] : [today];

    const storeInfo = {
      id: store.id,
      name: store.name,
      timezone: store.timezone || null,
      night_shift_enabled: !!store.night_shift_enabled,
      require_epi: !!store.require_epi,
    };
    const window = { today, yesterday, inNightWindow, timezone: tz };

    // Contexto de UM funcionário: marcações do dia (e de ontem na madrugada),
    // em qualquer loja — é o que define a próxima marcação e a trava de loja.
    if (employeeId) {
      const { items } = await base44.asServiceRole.entities.PunchRecord.filter(
        { employee_id: employeeId, work_date: { $in: dates } },
        { sort: 'timestamp', limit: 50 }
      );
      return Response.json({ store: storeInfo, window, employees: [], punches: items.map(punchFields) });
    }

    const rotatingSince = addDaysStr(today, -90);
    const [employeesRes, punchesRes, recentRes] = await Promise.all([
      base44.asServiceRole.entities.Employee.filter(
        { store_id: storeId, status: 'active' },
        { sort: 'full_name', limit: 200 }
      ),
      base44.asServiceRole.entities.PunchRecord.filter(
        { store_id: storeId, work_date: { $in: dates } },
        { sort: 'timestamp', limit: 1000 }
      ),
      // Funcionários que revezam entre lojas do grupo: quem já bateu ponto
      // nesta unidade nos últimos 90 dias entra na lista mesmo com o cadastro
      // em outra loja. Antes a lista vinha só do cadastro, e o nome sumia
      // justamente para quem trabalha em mais de uma loja.
      base44.asServiceRole.entities.PunchRecord.filter(
        { store_id: storeId, work_date: { $gte: rotatingSince } },
        { sort: '-timestamp', limit: 2000 }
      ),
    ]);

    const roster = employeesRes.items || [];
    const known = new Set(roster.map((e) => e.id));
    const extraIds = [...new Set((recentRes.items || []).map((p) => p.employee_id))]
      .filter((id) => id && !known.has(id));
    let rotating = [];
    if (extraIds.length) {
      const extraRes = await base44.asServiceRole.entities.Employee
        .filter({ id: { $in: extraIds }, status: 'active' }, { limit: 200 })
        .catch(() => ({ items: [] }));
      rotating = extraRes.items || [];
    }
    const allEmployees = [...roster, ...rotating]
      .sort((a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'pt-BR'));

    return Response.json({
      store: storeInfo,
      window,
      employees: allEmployees.map((e) => ({
        id: e.id,
        full_name: e.full_name,
        role: e.role,
        store_id: e.store_id,
        store_name: e.store_name,
        status: e.status,
        two_punch: !!e.two_punch,
        shift_start: e.shift_start || null,
      })),
      punches: (punchesRes.items || []).map(punchFields),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}