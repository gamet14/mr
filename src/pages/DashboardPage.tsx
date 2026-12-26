import { AlertTriangle, ArrowUpRight, Boxes, DollarSign, FileSignature, Wrench } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import type { NavSectionId } from '../components/Layout.tsx';
import { addDaysISO, formatCurrency, formatPanamaDate, todayPanamaISO } from '../shared/types.ts';

interface DashboardPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onNavigate: (section: NavSectionId) => void;
}

export function DashboardPage({ data, branchFilter, onNavigate }: DashboardPageProps) {
  const today = todayPanamaISO();
  const in3Days = addDaysISO(today, 3);
  const sym = data.company.currencySymbol;

  const byBranch = <T extends { branchId: string }>(arr: T[]) =>
    branchFilter === 'ALL' ? arr : arr.filter((x) => x.branchId === branchFilter);

  const contracts = byBranch(data.contracts);
  const invoices = byBranch(data.invoices);
  const equipment = byBranch(data.equipment);
  const expenses = byBranch(data.expenses);
  const maintenance = byBranch(data.maintenance);

  const totalBilled = invoices.filter((i) => i.status !== 'Anulada').reduce((s, i) => s + i.total, 0);
  const totalCollected = invoices.filter((i) => i.status !== 'Anulada').reduce((s, i) => s + i.paidAmount, 0);
  const totalReceivable = invoices.filter((i) => i.status !== 'Anulada').reduce((s, i) => s + i.balance, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.total, 0);
  const netProfit = totalBilled - totalExpenses;

  const activeContracts = contracts.filter((c) => ['Activo', 'Entregado', 'Vencido'].includes(c.status));
  const expiringOrOverdue = contracts.filter(
    (c) => ['Activo', 'Entregado', 'Vencido'].includes(c.status) && c.endDate <= in3Days
  );
  const depositsHeld = contracts.reduce((s, c) => s + Math.max(0, c.depositCollected - c.depositReturned - c.depositRetained), 0);

  const totalUnits = equipment.reduce((s, e) => s + e.totalQty, 0);
  const rentedUnits = equipment.reduce((s, e) => s + e.rentedQty, 0);
  const occupancyPct = totalUnits > 0 ? Math.round((rentedUnits / totalUnits) * 100) : 0;
  const openMaintenance = maintenance.filter((m) => m.status !== 'Completado');

  const categories = ['Maquinarias', 'Equipos', 'Vehículos', 'Herramientas'] as const;
  const categoryStats = categories.map((cat) => {
    const items = equipment.filter((e) => e.category === cat);
    const total = items.reduce((s, i) => s + i.totalQty, 0);
    const rented = items.reduce((s, i) => s + i.rentedQty, 0);
    const available = items.reduce((s, i) => s + i.availableQty, 0);
    return { cat, total, rented, available };
  });

  const getClientName = (id: string) => data.clients.find((c) => c.id === id)?.name || 'Cliente';

  return (
    <div className="space-y-6">
      {/* Corporate Banner Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {data.company.legalName} · RUC {data.company.ruc} DV {data.company.dv}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Resumen Ejecutivo Operativo
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('quotes')}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            Nueva Cotización
          </button>
          <button
            type="button"
            onClick={() => onNavigate('contracts')}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
          >
            Nuevo Contrato / Alquiler
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Facturación y Cobros</span>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(totalBilled, sym)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            Cobrado: <span className="font-mono font-semibold text-emerald-700">{formatCurrency(totalCollected, sym)}</span>
            {' · '}Por cobrar: <span className="font-mono font-semibold text-amber-700">{formatCurrency(totalReceivable, sym)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Contratos Activos</span>
            <FileSignature className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {activeContracts.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            Garantías retenidas: <span className="font-mono font-semibold text-slate-900">{formatCurrency(depositsHeld, sym)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ocupación de Flota</span>
            <Boxes className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {occupancyPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {rentedUnits} unidades alquiladas de {totalUnits} totales
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Rentabilidad Neta</span>
            <Wrench className="w-4 h-4 text-slate-400" />
          </div>
          <p className={`mt-2 font-mono text-2xl font-bold tabular-nums ${netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {formatCurrency(netProfit, sym)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            Gastos: {formatCurrency(totalExpenses, sym)} · Taller abierto: {openMaintenance.length}
          </p>
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Expiration Alerts & Active Contracts */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="font-display font-semibold text-base text-slate-900">
                Alertas de Vencimiento y Retorno
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contracts')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
            >
              <span>Ver contratos</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {expiringOrOverdue.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No hay contratos vencidos ni próximos a vencer en los siguientes 3 días.
            </p>
          ) : (
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-medium">Contrato</th>
                    <th className="py-2.5 pr-3 font-medium">Cliente</th>
                    <th className="py-2.5 pr-3 font-medium">Retorno</th>
                    <th className="py-2.5 pr-3 font-medium">Estado</th>
                    <th className="py-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expiringOrOverdue.map((c) => {
                    const isOverdue = c.endDate < today || c.status === 'Vencido';
                    return (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">{c.number}</td>
                        <td className="py-2.5 pr-3 text-slate-700">{getClientName(c.clientId)}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600">
                          {formatPanamaDate(c.endDate)}
                        </td>
                        <td className={`py-2.5 pr-3 font-medium ${isOverdue ? 'text-red-700' : 'text-amber-700'}`}>
                          {isOverdue ? 'Vencido' : 'Por vencer'}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                          {formatCurrency(c.total, sym)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Disponibilidad por Categoría
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
            >
              <span>Inventario</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {categoryStats.map((s) => {
              const pct = s.total > 0 ? Math.round((s.rented / s.total) * 100) : 0;
              return (
                <div key={s.cat} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{s.cat}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {s.rented} alq. · {s.available} disp. / {s.total} total ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: data.company.accentColor || '#D97706',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Mantenimientos Activos ({openMaintenance.length})
            </h3>
            {openMaintenance.length === 0 ? (
              <p className="text-xs text-slate-500">Todos los equipos operativos.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {openMaintenance.slice(0, 4).map((m) => {
                  const eq = data.equipment.find((e) => e.id === m.equipmentId);
                  return (
                    <li key={m.id} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 truncate">
                        <span className="font-mono text-slate-500">{m.code}</span> · {eq?.name || m.title}
                      </span>
                      <span className="font-medium text-amber-700 shrink-0">{m.status}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
