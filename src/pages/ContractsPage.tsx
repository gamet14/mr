import { useState, type FormEvent } from 'react';
import { ClipboardCheck, PackageCheck, Plus, Printer, ShieldAlert, Trash2, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import {
  addDaysISO,
  formatCurrency,
  formatPanamaDate,
  hasPermission,
  todayPanamaISO,
  type Contract,
  type DamageItem,
  type RentalLineItem,
} from '../shared/types.ts';
import { DocumentPreviewModal, type PrintableDocumentPayload } from '../components/DocumentPreviewModal.tsx';

interface ContractsPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function ContractsPage({ data, branchFilter, onRefresh }: ContractsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Activos' | 'Vencidos' | 'Devueltos'>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [deliveryModal, setDeliveryModal] = useState<{ contract: Contract; mode: 'Entrega' | 'Devolución' } | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PrintableDocumentPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create Contract state
  const today = todayPanamaISO();
  const [contractType, setContractType] = useState<'Alquiler' | 'Reserva'>('Alquiler');
  const [branchId, setBranchId] = useState(data.branches[0]?.id || 'branch-pty');
  const [clientId, setClientId] = useState(data.clients[0]?.id || '');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDaysISO(today, 5));
  const [projectLocation, setProjectLocation] = useState('');
  const [depositCollected, setDepositCollected] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<RentalLineItem[]>([]);
  const [selEqId, setSelEqId] = useState('');
  const [selQty, setSelQty] = useState('1');
  const [selDays, setSelDays] = useState('5');

  // Delivery / Return state
  const [responsibleName, setResponsibleName] = useState('');
  const [responsibleDoc, setResponsibleDoc] = useState('');
  const [meterReading, setMeterReading] = useState('0');
  const [conditionSummary, setConditionSummary] = useState('');
  const [lateFee, setLateFee] = useState('0');
  const [damages, setDamages] = useState<DamageItem[]>([]);
  const [sendDamagedToMaintenance, setSendDamagedToMaintenance] = useState(true);
  const [dmgEqId, setDmgEqId] = useState('');
  const [dmgKind, setDmgKind] = useState<'Daño' | 'Pérdida' | 'Faltante'>('Daño');
  const [dmgDesc, setDmgDesc] = useState('');
  const [dmgCost, setDmgCost] = useState('0');

  const sym = data.company.currencySymbol;
  const canManage = hasPermission(data.user, 'contracts.manage');
  const canDeliveries = hasPermission(data.user, 'deliveries.manage');
  const canWhatsApp = hasPermission(data.user, 'whatsapp.send');

  const filtered = data.contracts.filter((c) => {
    if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
    if (statusFilter === 'Activos') return ['Activo', 'Entregado', 'Reservado'].includes(c.status);
    if (statusFilter === 'Vencidos') return c.status === 'Vencido' || (c.endDate < today && ['Activo', 'Entregado'].includes(c.status));
    if (statusFilter === 'Devueltos') return ['Devuelto', 'Cerrado'].includes(c.status);
    return true;
  });

  const addContractLine = () => {
    const eq = data.equipment.find((e) => e.id === selEqId);
    if (!eq) return;
    const qty = Math.max(1, Number(selQty || 1));
    const days = Math.max(1, Number(selDays || 1));
    const lineSubtotal = Number((qty * days * eq.dailyRate).toFixed(2));
    setItems((prev) => [
      ...prev,
      {
        equipmentId: eq.id,
        equipmentCode: eq.code,
        equipmentName: eq.name,
        trackingMode: eq.trackingMode,
        quantity: qty,
        ratePeriod: 'día',
        unitRate: eq.dailyRate,
        unitsCount: days,
        lineSubtotal,
        depositUnit: eq.depositAmount,
      },
    ]);
    const totalDep = [...items, { depositUnit: eq.depositAmount, quantity: qty }].reduce(
      (s, x) => s + x.depositUnit * x.quantity,
      0
    );
    setDepositCollected(String(totalDep));
    setSelEqId('');
  };

  const handleCreateContract = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Selecciona al menos un equipo para generar el contrato.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/contracts', {
        method: 'POST',
        body: JSON.stringify({
          type: contractType,
          branchId,
          clientId,
          startDate,
          endDate,
          days: Number(selDays || 5),
          items,
          depositCollected: Number(depositCollected || 0),
          projectLocation,
          notes,
          autoCreateInvoice: true,
        }),
      });
      setShowCreate(false);
      setItems([]);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear contrato.');
    } finally {
      setSaving(false);
    }
  };

  const openDeliveryReturn = (contract: Contract, mode: 'Entrega' | 'Devolución') => {
    const client = data.clients.find((c) => c.id === contract.clientId);
    setDeliveryModal({ contract, mode });
    setResponsibleName(client?.name || '');
    setResponsibleDoc(client?.taxId || '');
    setMeterReading('0');
    setConditionSummary(
      mode === 'Entrega'
        ? 'Equipo entregado operativo, niveles verificados y accesorios completos.'
        : 'Equipo retornado e inspeccionado en patio.'
    );
    setLateFee('0');
    setDamages([]);
    setDmgEqId(contract.items[0]?.equipmentId || '');
    setError(null);
  };

  const handleAddDamage = () => {
    if (!deliveryModal || !dmgEqId || !dmgDesc.trim()) return;
    const eqItem = deliveryModal.contract.items.find((i) => i.equipmentId === dmgEqId);
    setDamages((prev) => [
      ...prev,
      {
        equipmentId: dmgEqId,
        equipmentName: eqItem?.equipmentName || 'Equipo',
        kind: dmgKind,
        description: dmgDesc.trim(),
        estimatedCost: Math.max(0, Number(dmgCost || 0)),
      },
    ]);
    setDmgDesc('');
    setDmgCost('0');
  };

  const handleSubmitDelivery = async (e: FormEvent) => {
    e.preventDefault();
    if (!deliveryModal) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/deliveries', {
        method: 'POST',
        body: JSON.stringify({
          type: deliveryModal.mode,
          contractId: deliveryModal.contract.id,
          date: todayPanamaISO(),
          responsibleName,
          responsibleDoc,
          meterReading: Number(meterReading || 0),
          conditionSummary,
          lateFee: Number(lateFee || 0),
          damages,
          sendDamagedToMaintenance,
        }),
      });
      setDeliveryModal(null);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar operación.');
    } finally {
      setSaving(false);
    }
  };

  const openContractPdf = (c: Contract) => {
    const client = data.clients.find((x) => x.id === c.clientId);
    const branch = data.branches.find((b) => b.id === c.branchId);
    setPreviewDoc({
      kind: 'Contrato',
      number: c.number,
      issueDate: c.startDate,
      dueDate: c.endDate,
      branch,
      client,
      status: c.status,
      lines: c.items.map((it) => ({
        description: `${it.equipmentCode} · ${it.equipmentName} (${it.unitsCount} ${it.ratePeriod})`,
        qty: it.quantity,
        unitPrice: Number((it.lineSubtotal / Math.max(1, it.quantity)).toFixed(2)),
        total: it.lineSubtotal,
      })),
      subtotal: c.subtotal,
      discountAmount: c.discountAmount,
      itbmsAmount: c.itbmsAmount,
      total: c.total,
      depositAmount: c.depositAmount,
      extraMeta: [
        { label: 'Modalidad', value: c.type },
        { label: 'Ubicación de Obra', value: c.projectLocation },
        { label: 'Depósito Estado', value: `${c.depositStatus} (${formatCurrency(c.depositCollected, sym)})` },
      ],
      notes: c.notes,
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Contratos, Reservas, Entregas y Devoluciones
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Control de despachos, actas de inspección, horas/km, daños, pérdidas y garantías
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              const b = branchFilter !== 'ALL' ? branchFilter : data.branches[0]?.id || 'branch-pty';
              setBranchId(b);
              setClientId(data.clients[0]?.id || '');
              setItems([]);
              setError(null);
              setShowCreate(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start"
            style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Contrato / Reserva</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start w-fit">
        {(['ALL', 'Activos', 'Vencidos', 'Devueltos'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              statusFilter === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {tab === 'ALL' ? 'Todos' : tab}
          </button>
        ))}
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {/* Contracts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Contrato</th>
                <th className="py-3 px-4 font-semibold">Cliente y Obra</th>
                <th className="py-3 px-4 font-semibold">Periodo</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Depósito</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Operación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => {
                const client = data.clients.find((x) => x.id === c.clientId);
                const isOverdue = c.status === 'Vencido' || (c.endDate < today && ['Activo', 'Entregado'].includes(c.status));
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-mono font-semibold text-slate-900">{c.number}</p>
                      <p className="text-slate-500">{c.type} · {c.items.length} ítem(s)</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{client?.name || 'Cliente'}</p>
                      <p className="text-slate-500 truncate max-w-xs">{c.projectLocation}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {formatPanamaDate(c.startDate)} → {formatPanamaDate(c.endDate)}
                    </td>
                    <td className={`py-3 px-4 font-semibold ${isOverdue ? 'text-red-700' : c.status === 'Devuelto' || c.status === 'Cerrado' ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {isOverdue && c.status !== 'Vencido' ? 'Vencido' : c.status}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <p>{formatCurrency(c.depositCollected, sym)}</p>
                      <p className="text-slate-500">{c.depositStatus}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatCurrency(c.total, sym)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openContractPdf(c)}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {canDeliveries && (c.status === 'Activo' || c.status === 'Reservado') && (
                          <button
                            type="button"
                            onClick={() => openDeliveryReturn(c, 'Entrega')}
                            className="px-2.5 py-1.5 rounded-md bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>Entregar</span>
                          </button>
                        )}
                        {canDeliveries && (c.status === 'Entregado' || c.status === 'Vencido') && (
                          <button
                            type="button"
                            onClick={() => openDeliveryReturn(c, 'Devolución')}
                            className="px-2.5 py-1.5 rounded-md bg-amber-600 text-white hover:bg-amber-700 flex items-center gap-1 cursor-pointer"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Devolución</span>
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

      {/* Delivery / Return History */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-display font-semibold text-sm text-slate-900 mb-3">
          Actas Recientes de Entrega y Devolución
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Acta</th>
                <th className="py-2 pr-4 font-medium">Contrato</th>
                <th className="py-2 pr-4 font-medium">Fecha</th>
                <th className="py-2 pr-4 font-medium">Responsable</th>
                <th className="py-2 pr-4 font-medium">Condición / Daños</th>
                <th className="py-2 text-right font-medium">Cargos Extra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.deliveries.slice(0, 10).map((d) => {
                const con = data.contracts.find((c) => c.id === d.contractId);
                return (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">
                      {d.number} · {d.type}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-700">{con?.number || d.contractId}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600">{formatPanamaDate(d.date)}</td>
                    <td className="py-2.5 pr-4 text-slate-700">{d.responsibleName} ({d.responsibleDoc})</td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {d.conditionSummary}
                      {d.damages.length > 0 && (
                        <span className="ml-1.5 font-semibold text-red-700">
                          [{d.damages.length} daño/pérdida]
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {formatCurrency(d.lateFee + d.damageFee, sym)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Contract Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">
                Nuevo Contrato de Alquiler o Reserva
              </h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateContract} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Modalidad</label>
                  <select value={contractType} onChange={(e) => setContractType(e.target.value as 'Alquiler' | 'Reserva')} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="Alquiler">Alquiler Inmediato</option>
                    <option value="Reserva">Reserva Futura</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sucursal</label>
                  <select value={branchId} onChange={(e) => { setBranchId(e.target.value); setItems([]); }} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {data.branches.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Cliente *</label>
                  <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fecha Inicio</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fecha Retorno Pactada</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Depósito Recibido (B/.)</label>
                  <input type="number" step="0.01" value={depositCollected} onChange={(e) => setDepositCollected(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Dirección de Obra / Proyecto</label>
                <input required value={projectLocation} onChange={(e) => setProjectLocation(e.target.value)} placeholder="Ej. Proyecto Amador, Lote 4, Panamá" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <p className="font-semibold text-slate-800">Equipos a Asignar</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-6">
                    <select value={selEqId} onChange={(e) => setSelEqId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="">Seleccionar equipo disponible...</option>
                      {data.equipment.filter((e) => e.branchId === branchId && e.availableQty > 0).map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.code} — {e.name} (Disp: {e.availableQty} · {formatCurrency(e.dailyRate, sym)}/día)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">Cant.</label>
                    <input type="number" min={1} value={selQty} onChange={(e) => setSelQty(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono bg-white" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">Días</label>
                    <input type="number" min={1} value={selDays} onChange={(e) => setSelDays(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono bg-white" />
                  </div>
                  <div className="sm:col-span-2">
                    <button type="button" onClick={addContractLine} disabled={!selEqId} className="w-full py-2 px-3 rounded-lg bg-slate-900 text-white font-medium cursor-pointer disabled:opacity-40">
                      Agregar
                    </button>
                  </div>
                </div>
                {items.map((it, idx) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between">
                    <span>{it.equipmentCode} · {it.equipmentName} ({it.quantity} ud × {it.unitsCount} días)</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold">{formatCurrency(it.lineSubtotal, sym)}</span>
                      <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-red-600 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Notas del Contrato</label>
                <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Procesando...' : 'Generar Contrato y Factura'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delivery / Return Modal */}
      {deliveryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">
                Registrar {deliveryModal.mode} — {deliveryModal.contract.number}
              </h3>
              <button type="button" onClick={() => setDeliveryModal(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitDelivery} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Persona que recibe / entrega *</label>
                  <input required value={responsibleName} onChange={(e) => setResponsibleName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Cédula / Licencia</label>
                  <input required value={responsibleDoc} onChange={(e) => setResponsibleDoc(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Horómetro / Km</label>
                  <input type="number" value={meterReading} onChange={(e) => setMeterReading(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Inspección física y observaciones</label>
                <textarea rows={2} required value={conditionSummary} onChange={(e) => setConditionSummary(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>

              {deliveryModal.mode === 'Devolución' && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      Mora, Daños o Pérdidas en Devolución
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600">Recargo Mora (B/.):</span>
                      <input type="number" step="0.01" value={lateFee} onChange={(e) => setLateFee(e.target.value)} className="w-24 px-2 py-1 border border-slate-300 rounded bg-white font-mono" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4">
                      <select value={dmgEqId} onChange={(e) => setDmgEqId(e.target.value)} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white">
                        {deliveryModal.contract.items.map((i) => (
                          <option key={i.equipmentId} value={i.equipmentId}>{i.equipmentName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <select value={dmgKind} onChange={(e) => setDmgKind(e.target.value as typeof dmgKind)} className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white">
                        <option value="Daño">Daño</option>
                        <option value="Pérdida">Pérdida</option>
                        <option value="Faltante">Faltante</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input value={dmgDesc} onChange={(e) => setDmgDesc(e.target.value)} placeholder="Descripción..." className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white" />
                    </div>
                    <div className="sm:col-span-2">
                      <input type="number" step="0.01" value={dmgCost} onChange={(e) => setDmgCost(e.target.value)} placeholder="B/." className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono" />
                    </div>
                    <div className="sm:col-span-1">
                      <button type="button" onClick={handleAddDamage} className="w-full py-1.5 rounded bg-slate-900 text-white font-medium cursor-pointer">+</button>
                    </div>
                  </div>

                  {damages.length > 0 && (
                    <div className="space-y-1.5">
                      {damages.map((d, idx) => (
                        <div key={idx} className="p-2 rounded bg-white border border-slate-200 flex justify-between">
                          <span>{d.kind}: {d.equipmentName} — {d.description}</span>
                          <span className="font-mono font-semibold text-red-700">{formatCurrency(d.estimatedCost, sym)}</span>
                        </div>
                      ))}
                      <label className="flex items-center gap-2 pt-1 text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={sendDamagedToMaintenance} onChange={(e) => setSendDamagedToMaintenance(e.target.checked)} />
                        <span>Enviar equipo(s) con daño automáticamente a En Mantenimiento</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setDeliveryModal(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Registrando...' : `Confirmar ${deliveryModal.mode}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc && (
        <DocumentPreviewModal
          company={data.company}
          doc={previewDoc}
          canSendWhatsApp={canWhatsApp}
          onClose={() => setPreviewDoc(null)}
          onWhatsAppSent={onRefresh}
        />
      )}
    </div>
  );
}
