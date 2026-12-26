import { useState, type FormEvent } from 'react';
import { Download, Plus, Search, SlidersHorizontal, X, Boxes } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import { exportToExcelXML } from '../lib/export.ts';
import {
  formatCurrency,
  hasPermission,
  type EquipmentCategory,
  type EquipmentItem,
  type EquipmentStatus,
} from '../shared/types.ts';

interface InventoryPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function InventoryPage({ data, branchFilter, onRefresh }: InventoryPageProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | EquipmentCategory>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'individual' | 'quantity'>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<EquipmentItem | null>(null);
  const [isAdjustment, setIsAdjustment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<EquipmentCategory>('Maquinarias');
  const [trackingMode, setTrackingMode] = useState<'individual' | 'quantity'>('individual');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialOrPlate, setSerialOrPlate] = useState('');
  const [branchId, setBranchId] = useState(data.branches[0]?.id || 'branch-pty');
  const [warehouseId, setWarehouseId] = useState(data.warehouses[0]?.id || 'wh-pty-1');
  const [locationZone, setLocationZone] = useState('');
  const [status, setStatus] = useState<EquipmentStatus>('Disponible');
  const [totalQty, setTotalQty] = useState('1');
  const [availableQty, setAvailableQty] = useState('1');
  const [hourlyRate, setHourlyRate] = useState('0');
  const [dailyRate, setDailyRate] = useState('0');
  const [weeklyRate, setWeeklyRate] = useState('0');
  const [monthlyRate, setMonthlyRate] = useState('0');
  const [depositAmount, setDepositAmount] = useState('0');
  const [acquisitionCost, setAcquisitionCost] = useState('0');
  const [hourMeterOrKm, setHourMeterOrKm] = useState('0');
  const [notes, setNotes] = useState('');

  const canManage = hasPermission(data.user, 'inventory.manage');
  const canAdjust = hasPermission(data.user, 'inventory.adjust');
  const sym = data.company.currencySymbol;

  const filtered = data.equipment.filter((e) => {
    if (branchFilter !== 'ALL' && e.branchId !== branchFilter) return false;
    if (catFilter !== 'ALL' && e.category !== catFilter) return false;
    if (modeFilter !== 'ALL' && e.trackingMode !== modeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.name.toLowerCase().includes(q) ||
        e.code.toLowerCase().includes(q) ||
        e.serialOrPlate.toLowerCase().includes(q) ||
        e.brand.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    setIsAdjustment(false);
    setCode('');
    setName('');
    setCategory('Maquinarias');
    setTrackingMode('individual');
    setBrand('');
    setModel('');
    setSerialOrPlate('');
    const defBranch = branchFilter !== 'ALL' ? branchFilter : data.branches[0]?.id || 'branch-pty';
    setBranchId(defBranch);
    setWarehouseId(data.warehouses.find((w) => w.branchId === defBranch)?.id || data.warehouses[0]?.id || '');
    setLocationZone('');
    setStatus('Disponible');
    setTotalQty('1');
    setAvailableQty('1');
    setHourlyRate('0');
    setDailyRate('50');
    setWeeklyRate('280');
    setMonthlyRate('950');
    setDepositAmount('200');
    setAcquisitionCost('1500');
    setHourMeterOrKm('0');
    setNotes('');
    setError(null);
    setShowModal(true);
  };

  const openEdit = (item: EquipmentItem, adjustMode = false) => {
    setEditing(item);
    setIsAdjustment(adjustMode);
    setCode(item.code);
    setName(item.name);
    setCategory(item.category);
    setTrackingMode(item.trackingMode);
    setBrand(item.brand);
    setModel(item.model);
    setSerialOrPlate(item.serialOrPlate);
    setBranchId(item.branchId);
    setWarehouseId(item.warehouseId);
    setLocationZone(item.locationZone);
    setStatus(item.status);
    setTotalQty(String(item.totalQty));
    setAvailableQty(String(item.availableQty));
    setHourlyRate(String(item.hourlyRate));
    setDailyRate(String(item.dailyRate));
    setWeeklyRate(String(item.weeklyRate));
    setMonthlyRate(String(item.monthlyRate));
    setDepositAmount(String(item.depositAmount));
    setAcquisitionCost(String(item.acquisitionCost));
    setHourMeterOrKm(String(item.hourMeterOrKm));
    setNotes(item.notes);
    setError(null);
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        code,
        name,
        category,
        trackingMode,
        brand,
        model,
        serialOrPlate,
        branchId,
        warehouseId,
        locationZone,
        status,
        totalQty: trackingMode === 'individual' ? 1 : Number(totalQty || 1),
        availableQty: trackingMode === 'individual' ? (status === 'Disponible' ? 1 : 0) : Number(availableQty || 0),
        hourlyRate: Number(hourlyRate || 0),
        dailyRate: Number(dailyRate || 0),
        weeklyRate: Number(weeklyRate || 0),
        monthlyRate: Number(monthlyRate || 0),
        depositAmount: Number(depositAmount || 0),
        acquisitionCost: Number(acquisitionCost || 0),
        hourMeterOrKm: Number(hourMeterOrKm || 0),
        notes,
        isInventoryAdjustment: isAdjustment,
      };
      if (editing) {
        await apiRequest(`/api/equipment/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/equipment', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowModal(false);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar equipo.');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToExcelXML(
      'MULTI_RENT_Inventario',
      'Inventario',
      ['Código', 'Nombre', 'Categoría', 'Control', 'Serie/Placa', 'Sucursal', 'Bodega', 'Estado', 'Disp.', 'Total', 'Tarifa Día', 'Depósito'],
      filtered.map((e) => [
        e.code,
        e.name,
        e.category,
        e.trackingMode === 'individual' ? 'Individual' : 'Cantidades',
        e.serialOrPlate,
        data.branches.find((b) => b.id === e.branchId)?.code || '',
        data.warehouses.find((w) => w.id === e.warehouseId)?.name || '',
        e.status,
        e.availableQty,
        e.totalQty,
        e.dailyRate,
        e.depositAmount,
      ])
    );
  };

  const branchWarehouses = data.warehouses.filter((w) => w.branchId === branchId);

  const statusColor = (st: EquipmentStatus) => {
    if (st === 'Disponible') return 'text-emerald-700';
    if (st === 'Alquilado' || st === 'Reservado') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Inventario de Herramientas, Equipos, Maquinarias y Vehículos
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Control dual: unidades individuales serializadas y lotes por cantidad con ubicación por bodega
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Equipo / Lote</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar código, nombre, serie, placa o marca..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'Maquinarias', 'Equipos', 'Vehículos', 'Herramientas'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  catFilter === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {c === 'ALL' ? 'Todas' : c}
              </button>
            ))}
          </div>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="ALL">Control: Todos</option>
            <option value="individual">Solo Individual (Serie/Placa)</option>
            <option value="quantity">Solo Por Cantidades (Lote)</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Equipo / Artículo</th>
                <th className="py-3 px-4 font-semibold">Categoría y Control</th>
                <th className="py-3 px-4 font-semibold">Ubicación</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Disp. / Total</th>
                <th className="py-3 px-4 font-semibold text-right">Tarifa Día</th>
                <th className="py-3 px-4 font-semibold text-right">Garantía</th>
                <th className="py-3 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => {
                const br = data.branches.find((b) => b.id === item.branchId);
                const wh = data.warehouses.find((w) => w.id === item.warehouseId);
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-9 rounded-md object-cover border border-slate-200 shrink-0 bg-slate-100"
                          />
                        ) : (
                          <div className="w-12 h-9 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                            <Boxes className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            <span className="font-mono text-slate-500 mr-1.5">{item.code}</span>
                            {item.name}
                          </p>
                          <p className="text-slate-500">
                            {item.brand} {item.model} · Serie/Placa: <span className="font-mono">{item.serialOrPlate}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <p className="font-medium">{item.category}</p>
                      <p className="text-slate-500">
                        {item.trackingMode === 'individual' ? 'Individual' : 'Por cantidades'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <p className="font-medium text-slate-800">{br?.code} · {wh?.name || 'Bodega'}</p>
                      <p className="text-slate-500">{item.locationZone}</p>
                    </td>
                    <td className={`py-3 px-4 font-semibold ${statusColor(item.status)}`}>
                      {item.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {item.availableQty} / {item.totalQty}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(item.dailyRate, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(item.depositAmount, sym)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEdit(item, false)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Editar
                          </button>
                        )}
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => openEdit(item, true)}
                            title="Aprobar ajuste de inventario"
                            className="p-1.5 rounded-md border border-slate-200 text-amber-700 hover:bg-amber-50 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">
                {isAdjustment
                  ? `Ajuste de Inventario Autorizado — ${editing?.code}`
                  : editing
                    ? `Editar Equipo ${editing.code}`
                    : 'Registrar Equipo, Maquinaria, Vehículo o Herramienta'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Nombre del Equipo / Artículo *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Código Interno</label>
                <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Auto MR-EQ-..." className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Categoría</label>
                <select value={category} onChange={(e) => setCategory(e.target.value as EquipmentCategory)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Maquinarias">Maquinarias</option>
                  <option value="Equipos">Equipos</option>
                  <option value="Vehículos">Vehículos</option>
                  <option value="Herramientas">Herramientas</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Modo de Control</label>
                <select value={trackingMode} onChange={(e) => setTrackingMode(e.target.value as 'individual' | 'quantity')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="individual">Individual (Serie / Placa)</option>
                  <option value="quantity">Por Cantidades (Lote)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Estado</label>
                <select value={status} onChange={(e) => setStatus(e.target.value as EquipmentStatus)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Disponible">Disponible</option>
                  <option value="Alquilado">Alquilado</option>
                  <option value="Reservado">Reservado</option>
                  <option value="En Mantenimiento">En Mantenimiento</option>
                  <option value="Dañado">Dañado</option>
                  <option value="Perdido">Perdido</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Marca</label>
                <input value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Modelo</label>
                <input value={model} onChange={(e) => setModel(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Serie / Placa / Lote</label>
                <input value={serialOrPlate} onChange={(e) => setSerialOrPlate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sucursal</label>
                <select
                  value={branchId}
                  onChange={(e) => {
                    const nb = e.target.value;
                    setBranchId(nb);
                    setWarehouseId(data.warehouses.find((w) => w.branchId === nb)?.id || '');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {data.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bodega</label>
                <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {branchWarehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Zona / Estantería</label>
                <input value={locationZone} onChange={(e) => setLocationZone(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              {trackingMode === 'quantity' && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Cantidad Total</label>
                    <input type="number" min={1} value={totalQty} onChange={(e) => setTotalQty(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Cantidad Disponible</label>
                    <input type="number" min={0} value={availableQty} onChange={(e) => setAvailableQty(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                  </div>
                </>
              )}
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tarifa Hora (B/.)</label>
                <input type="number" step="0.01" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tarifa Día (B/.)</label>
                <input type="number" step="0.01" value={dailyRate} onChange={(e) => setDailyRate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tarifa Semana (B/.)</label>
                <input type="number" step="0.01" value={weeklyRate} onChange={(e) => setWeeklyRate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tarifa Mes (B/.)</label>
                <input type="number" step="0.01" value={monthlyRate} onChange={(e) => setMonthlyRate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Depósito Garantía (B/.)</label>
                <input type="number" step="0.01" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Costo Adquisición (B/.)</label>
                <input type="number" step="0.01" value={acquisitionCost} onChange={(e) => setAcquisitionCost(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Horómetro / Kilometraje</label>
                <input type="number" value={hourMeterOrKm} onChange={(e) => setHourMeterOrKm(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-slate-700 mb-1">Notas técnicas</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="sm:col-span-3 flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer"
                  style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
                >
                  {saving ? 'Guardando...' : isAdjustment ? 'Aprobar Ajuste' : 'Guardar Equipo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
