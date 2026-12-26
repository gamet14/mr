import { useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Wrench, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import { formatCurrency, formatPanamaDate, hasPermission, todayPanamaISO, type MaintenanceRecord } from '../shared/types.ts';

interface MaintenancePageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function MaintenancePage({ data, branchFilter, onRefresh }: MaintenancePageProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Programado' | 'En Proceso' | 'Completado'>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [equipmentId, setEquipmentId] = useState(data.equipment[0]?.id || '');
  const [type, setType] = useState<MaintenanceRecord['type']>('Preventivo');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [provider, setProvider] = useState('Taller Interno MULTI RENT');
  const [partsCost, setPartsCost] = useState('0');
  const [laborCost, setLaborCost] = useState('0');

  const sym = data.company.currencySymbol;
  const canManage = hasPermission(data.user, 'maintenance.manage');

  const filtered = data.maintenance.filter((m) => {
    if (branchFilter !== 'ALL' && m.branchId !== branchFilter) return false;
    if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
    return true;
  });

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          equipmentId,
          type,
          title,
          description,
          provider,
          partsCost: Number(partsCost || 0),
          laborCost: Number(laborCost || 0),
          startDate: todayPanamaISO(),
          status: 'En Proceso',
        }),
      });
      setShowModal(false);
      setTitle('');
      setDescription('');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar mantenimiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/maintenance/${id}/complete`, { method: 'PUT' });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al completar mantenimiento.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Mantenimientos, Daños y Pérdidas
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Órdenes de taller preventivo/correctivo, reparaciones por daños y control de costos de flota
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEquipmentId(data.equipment[0]?.id || '');
              setShowModal(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start"
            style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Orden de Mantenimiento</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {(['ALL', 'Programado', 'En Proceso', 'Completado'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === s ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {s === 'ALL' ? 'Todos' : s}
          </button>
        ))}
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Orden</th>
                <th className="py-3 px-4 font-semibold">Equipo</th>
                <th className="py-3 px-4 font-semibold">Tipo / Descripción</th>
                <th className="py-3 px-4 font-semibold">Fechas</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Costo Total</th>
                <th className="py-3 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((m) => {
                const eq = data.equipment.find((e) => e.id === m.equipmentId);
                return (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">{m.code}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{eq?.name || 'Equipo'}</p>
                      <p className="text-slate-500 font-mono">{eq?.code}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800">{m.type} · {m.title}</p>
                      <p className="text-slate-500 truncate max-w-xs">{m.description}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {formatPanamaDate(m.startDate)} {m.endDate ? `→ ${formatPanamaDate(m.endDate)}` : ''}
                    </td>
                    <td className={`py-3 px-4 font-semibold ${m.status === 'Completado' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {m.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatCurrency(m.totalCost, sym)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManage && m.status !== 'Completado' && (
                        <button
                          type="button"
                          onClick={() => handleComplete(m.id)}
                          className="px-2.5 py-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Completar y Habilitar</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-xl w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-700" />
                <h3 className="font-display font-bold text-base text-slate-900">Registrar Mantenimiento</h3>
              </div>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Equipo *</label>
                  <select value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {data.equipment.map((e) => (
                      <option key={e.id} value={e.id}>{e.code} — {e.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tipo</label>
                  <select value={type} onChange={(e) => setType(e.target.value as MaintenanceRecord['type'])} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="Preventivo">Preventivo</option>
                    <option value="Correctivo">Correctivo</option>
                    <option value="Daño de Cliente">Daño de Cliente</option>
                    <option value="Pérdida">Pérdida</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Título del trabajo *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Cambio de aceite y filtros 500 hrs" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Descripción técnica</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Taller / Proveedor</label>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Repuestos (B/.)</label>
                  <input type="number" step="0.01" value={partsCost} onChange={(e) => setPartsCost(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mano de Obra (B/.)</label>
                  <input type="number" step="0.01" value={laborCost} onChange={(e) => setLaborCost(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Guardando...' : 'Abrir Orden'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
