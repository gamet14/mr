import { useState, type FormEvent } from 'react';
import { Download, MessageCircle, Plus, Printer, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import { exportToCSV, exportToExcelXML } from '../lib/export.ts';
import { formatCurrency, formatPanamaDate, formatPanamaDateTime, hasPermission, todayPanamaISO, type ExpenseRecord } from '../shared/types.ts';

interface ExpensesReportsPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function ExpensesReportsPage({ data, branchFilter, onRefresh }: ExpensesReportsPageProps) {
  const [tab, setTab] = useState<'profitability' | 'expenses' | 'whatsapp'>('profitability');
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState(data.branches[0]?.id || 'branch-pty');
  const [category, setCategory] = useState<ExpenseRecord['category']>('Combustible');
  const [supplier, setSupplier] = useState('');
  const [supplierRuc, setSupplierRuc] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('0');
  const [itbms, setItbms] = useState('0');
  const [equipmentId, setEquipmentId] = useState('');

  const sym = data.company.currencySymbol;
  const canManageExpenses = hasPermission(data.user, 'expenses.manage');

  const byBranch = <T extends { branchId: string }>(arr: T[]) =>
    branchFilter === 'ALL' ? arr : arr.filter((x) => x.branchId === branchFilter);

  const invoices = byBranch(data.invoices).filter((i) => i.status !== 'Anulada');
  const expenses = byBranch(data.expenses);
  const maintenance = byBranch(data.maintenance);

  const grossIncome = invoices.reduce((s, i) => s + i.subtotal - i.discountAmount, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const totalMaintenanceCost = maintenance.reduce((s, m) => s + m.totalCost, 0);
  const operatingProfit = grossIncome - totalExpenses - totalMaintenanceCost;

  // Equipment profitability breakdown
  const equipmentProfitability = byBranch(data.equipment).map((eq) => {
    const rentalRevenue = byBranch(data.contracts)
      .filter((c) => c.status !== 'Cancelado')
      .reduce((sum, con) => {
        const lineSum = con.items
          .filter((it) => it.equipmentId === eq.id)
          .reduce((ls, it) => ls + it.lineSubtotal, 0);
        return sum + lineSum;
      }, 0);
    const maintCost = maintenance
      .filter((m) => m.equipmentId === eq.id)
      .reduce((s, m) => s + m.totalCost, 0);
    const directExp = expenses
      .filter((e) => e.equipmentId === eq.id)
      .reduce((s, e) => s + e.amount, 0);
    const net = rentalRevenue - maintCost - directExp;
    const roiPct = eq.acquisitionCost > 0 ? Number(((net / eq.acquisitionCost) * 100).toFixed(1)) : 0;
    return { eq, rentalRevenue, maintCost, directExp, net, roiPct };
  });

  const handleSaveExpense = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          category,
          supplier,
          supplierRuc,
          invoiceRef,
          description,
          amount: Number(amount || 0),
          itbms: Number(itbms || 0),
          date: todayPanamaISO(),
          equipmentId: equipmentId || undefined,
        }),
      });
      setShowExpenseModal(false);
      setSupplier('');
      setDescription('');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar gasto.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportProfitability = (format: 'xls' | 'csv') => {
    const headers = ['Código', 'Equipo', 'Categoría', 'Ingresos Alquiler', 'Costo Mantenimiento', 'Gastos Directos', 'Rentabilidad Neta', 'ROI %'];
    const rows = equipmentProfitability.map((r) => [
      r.eq.code,
      r.eq.name,
      r.eq.category,
      r.rentalRevenue,
      r.maintCost,
      r.directExp,
      r.net,
      r.roiPct,
    ]);
    if (format === 'xls') exportToExcelXML('MULTI_RENT_Rentabilidad', 'Rentabilidad', headers, rows);
    else exportToCSV('MULTI_RENT_Rentabilidad', headers, rows);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Gastos, Rentabilidad y Reportes Financieros
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Análisis de ingresos vs costos operativos, rendimiento por equipo, exportación Excel y bitácora WhatsApp
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir PDF</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportProfitability('xls')}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.xls)</span>
          </button>
          {canManageExpenses && (
            <button
              type="button"
              onClick={() => {
                setBranchId(branchFilter !== 'ALL' ? branchFilter : data.branches[0]?.id || 'branch-pty');
                setShowExpenseModal(true);
              }}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Gasto / Compra</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Ingresos Netos (sin ITBMS)</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">{formatCurrency(grossIncome, sym)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Gastos y Compras</p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">{formatCurrency(totalExpenses, sym)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Costos de Taller / Mantenimiento</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">{formatCurrency(totalMaintenanceCost, sym)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Utilidad Operativa Estimada</p>
          <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${operatingProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
            {formatCurrency(operatingProfit, sym)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit no-print">
        <button type="button" onClick={() => setTab('profitability')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'profitability' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Rentabilidad por Equipo
        </button>
        <button type="button" onClick={() => setTab('expenses')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'expenses' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Registro de Gastos ({expenses.length})
        </button>
        <button type="button" onClick={() => setTab('whatsapp')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'whatsapp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Historial WhatsApp ({data.whatsappLogs.length})
        </button>
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {tab === 'profitability' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Equipo</th>
                  <th className="py-3 px-4 font-semibold">Categoría</th>
                  <th className="py-3 px-4 font-semibold text-right">Ingresos</th>
                  <th className="py-3 px-4 font-semibold text-right">Mantenimiento</th>
                  <th className="py-3 px-4 font-semibold text-right">Gastos Dir.</th>
                  <th className="py-3 px-4 font-semibold text-right">Margen Neto</th>
                  <th className="py-3 px-4 font-semibold text-right">Retorno / Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {equipmentProfitability.map((r) => (
                  <tr key={r.eq.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <span className="font-mono text-slate-500 mr-1.5">{r.eq.code}</span>
                      <span className="font-semibold text-slate-900">{r.eq.name}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{r.eq.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(r.rentalRevenue, sym)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{formatCurrency(r.maintCost, sym)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">{formatCurrency(r.directExp, sym)}</td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${r.net >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                      {formatCurrency(r.net, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{r.roiPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Código</th>
                  <th className="py-3 px-4 font-semibold">Fecha</th>
                  <th className="py-3 px-4 font-semibold">Categoría / Proveedor</th>
                  <th className="py-3 px-4 font-semibold">Descripción</th>
                  <th className="py-3 px-4 font-semibold text-right">Subtotal</th>
                  <th className="py-3 px-4 font-semibold text-right">ITBMS</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{ex.code}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{formatPanamaDate(ex.date)}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-800">{ex.category}</p>
                      <p className="text-slate-500">{ex.supplier} · Fac {ex.invoiceRef}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{ex.description}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(ex.amount, sym)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">{formatCurrency(ex.itbms, sym)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">{formatCurrency(ex.total, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'whatsapp' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <h2 className="font-display font-semibold text-sm text-slate-900">
                Registro de Envíos WhatsApp
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Modo: {data.whatsappCloudEnabled ? 'WhatsApp Business Cloud API Activa' : 'Enlace Directo wa.me + Registro'}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {data.whatsappLogs.map((w) => (
              <div key={w.id} className="py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {w.clientName} ({w.phone}) · {w.documentType} {w.documentNumber}
                  </p>
                  <p className="text-slate-600 mt-0.5">{w.message}</p>
                </div>
                <div className="sm:text-right text-slate-500 shrink-0">
                  <p className="font-medium text-emerald-700">{w.status}</p>
                  <p>{formatPanamaDateTime(w.sentAt)} · {w.sentBy}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showExpenseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">Registrar Gasto o Compra</h3>
              <button type="button" onClick={() => setShowExpenseModal(false)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveExpense} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sucursal</label>
                <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {data.branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Categoría</label>
                <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseRecord['category'])} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Combustible">Combustible</option>
                  <option value="Repuestos">Repuestos</option>
                  <option value="Mantenimiento Externo">Mantenimiento Externo</option>
                  <option value="Compra de Equipos">Compra de Equipos</option>
                  <option value="Subarrendamiento">Subarrendamiento</option>
                  <option value="Servicios Públicos">Servicios Públicos</option>
                  <option value="Planilla">Planilla</option>
                  <option value="Otros">Otros</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Proveedor *</label>
                <input required value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">No. Factura Proveedor</label>
                <input value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Equipo asociado (opcional, para rentabilidad)</label>
                <select value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Gasto general de sucursal</option>
                  {data.equipment.map((e) => <option key={e.id} value={e.id}>{e.code} — {e.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Descripción *</label>
                <input required value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Monto Neto (B/.)</label>
                <input type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">ITBMS (B/.)</label>
                <input type="number" step="0.01" value={itbms} onChange={(e) => setItbms(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowExpenseModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Guardando...' : 'Registrar Gasto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
