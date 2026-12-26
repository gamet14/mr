import { useState, type FormEvent } from 'react';
import { ArrowRightLeft, FileText, Plus, Printer, Trash2, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import {
  addDaysISO,
  formatCurrency,
  formatPanamaDate,
  hasPermission,
  todayPanamaISO,
  type Quote,
  type RentalLineItem,
} from '../shared/types.ts';
import { DocumentPreviewModal, type PrintableDocumentPayload } from '../components/DocumentPreviewModal.tsx';

interface QuotesPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function QuotesPage({ data, branchFilter, onRefresh }: QuotesPageProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PrintableDocumentPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const today = todayPanamaISO();
  const [branchId, setBranchId] = useState(data.branches[0]?.id || 'branch-pty');
  const [clientId, setClientId] = useState(data.clients[0]?.id || '');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDaysISO(today, 5));
  const [discountPercent, setDiscountPercent] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<RentalLineItem[]>([]);

  // Line adder
  const [selEqId, setSelEqId] = useState('');
  const [selQty, setSelQty] = useState('1');
  const [selPeriod, setSelPeriod] = useState<'hora' | 'día' | 'semana' | 'mes'>('día');
  const [selUnitsCount, setSelUnitsCount] = useState('5');

  const sym = data.company.currencySymbol;
  const canManage = hasPermission(data.user, 'quotes.manage');
  const canConvert = hasPermission(data.user, 'contracts.manage');
  const canApproveDiscount = hasPermission(data.user, 'discounts.approve');
  const canWhatsApp = hasPermission(data.user, 'whatsapp.send');

  const filtered = data.quotes.filter((q) => branchFilter === 'ALL' || q.branchId === branchFilter);
  const availableEq = data.equipment.filter((e) => e.branchId === branchId && e.availableQty > 0);

  const addLineItem = () => {
    const eq = data.equipment.find((e) => e.id === selEqId);
    if (!eq) return;
    const qty = Math.max(1, Number(selQty || 1));
    const unitsCount = Math.max(1, Number(selUnitsCount || 1));
    const unitRate =
      selPeriod === 'hora'
        ? eq.hourlyRate
        : selPeriod === 'semana'
          ? eq.weeklyRate
          : selPeriod === 'mes'
            ? eq.monthlyRate
            : eq.dailyRate;
    const lineSubtotal = Number((qty * unitsCount * unitRate).toFixed(2));
    setItems((prev) => [
      ...prev,
      {
        equipmentId: eq.id,
        equipmentCode: eq.code,
        equipmentName: eq.name,
        trackingMode: eq.trackingMode,
        quantity: qty,
        ratePeriod: selPeriod,
        unitRate,
        unitsCount,
        lineSubtotal,
        depositUnit: eq.depositAmount,
      },
    ]);
    setSelEqId('');
  };

  const subtotal = items.reduce((s, i) => s + i.lineSubtotal, 0);
  const discPct = Math.max(0, Math.min(100, Number(discountPercent || 0)));
  const discountAmount = Number(((subtotal * discPct) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discountAmount);
  const itbmsAmount = Number(((taxable * data.company.itbmsRate) / 100).toFixed(2));
  const total = Number((taxable + itbmsAmount).toFixed(2));

  const handleCreateQuote = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Agrega al menos un equipo o herramienta a la cotización.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/quotes', {
        method: 'POST',
        body: JSON.stringify({
          branchId,
          clientId,
          issueDate: today,
          validUntil: addDaysISO(today, 7),
          startDate,
          endDate,
          days: Number(selUnitsCount || 5),
          items,
          discountPercent: discPct,
          notes,
        }),
      });
      setShowCreate(false);
      setItems([]);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear cotización.');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertToContract = async (q: Quote) => {
    setError(null);
    try {
      await apiRequest('/api/contracts', {
        method: 'POST',
        body: JSON.stringify({
          type: 'Alquiler',
          quoteId: q.id,
          branchId: q.branchId,
          clientId: q.clientId,
          startDate: q.startDate,
          endDate: q.endDate,
          days: q.days,
          items: q.items,
          discountPercent: q.discountPercent,
          depositAmount: q.depositTotal,
          notes: `Convertido desde cotización ${q.number}. ${q.notes}`,
          autoCreateInvoice: true,
        }),
      });
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo convertir la cotización.');
    }
  };

  const openQuotePdf = (q: Quote) => {
    const client = data.clients.find((c) => c.id === q.clientId);
    const branch = data.branches.find((b) => b.id === q.branchId);
    setPreviewDoc({
      kind: 'Cotización',
      number: q.number,
      issueDate: q.issueDate,
      dueDate: q.validUntil,
      branch,
      client,
      status: q.status,
      lines: q.items.map((it) => ({
        description: `${it.equipmentCode} · ${it.equipmentName} (${it.unitsCount} ${it.ratePeriod})`,
        qty: it.quantity,
        unitPrice: Number((it.lineSubtotal / Math.max(1, it.quantity)).toFixed(2)),
        total: it.lineSubtotal,
      })),
      subtotal: q.subtotal,
      discountAmount: q.discountAmount,
      itbmsAmount: q.itbmsAmount,
      total: q.total,
      depositAmount: q.depositTotal,
      extraMeta: [
        { label: 'Periodo estimado', value: `${formatPanamaDate(q.startDate)} al ${formatPanamaDate(q.endDate)}` },
      ],
      notes: q.notes,
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Cotizaciones Comerciales</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Cálculo automático de tarifas, ITBMS ({data.company.itbmsRate}%), depósitos y conversión directa a contrato
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              const b = branchFilter !== 'ALL' ? branchFilter : data.branches[0]?.id || 'branch-pty';
              setBranchId(b);
              setClientId(data.clients.find((c) => c.branchId === b)?.id || data.clients[0]?.id || '');
              setItems([]);
              setError(null);
              setShowCreate(true);
            }}
            className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start"
            style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Cotización</span>
          </button>
        )}
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Número</th>
                <th className="py-3 px-4 font-semibold">Cliente</th>
                <th className="py-3 px-4 font-semibold">Emisión / Vigencia</th>
                <th className="py-3 px-4 font-semibold">Estado</th>
                <th className="py-3 px-4 font-semibold text-right">Descuento</th>
                <th className="py-3 px-4 font-semibold text-right">Total (USD)</th>
                <th className="py-3 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No hay cotizaciones registradas en esta sucursal.
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const client = data.clients.find((c) => c.id === q.clientId);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{q.number}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{client?.name || 'Cliente'}</p>
                        <p className="text-slate-500">{q.items.length} línea(s) de alquiler</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                        {formatPanamaDate(q.issueDate)} → {formatPanamaDate(q.validUntil)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{q.status}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {q.discountPercent}% ({formatCurrency(q.discountAmount, sym)})
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(q.total, sym)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openQuotePdf(q)}
                            className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>PDF / WA</span>
                          </button>
                          {canConvert && q.status !== 'Convertida' && q.status !== 'Rechazada' && (
                            <button
                              type="button"
                              onClick={() => handleConvertToContract(q)}
                              className="px-2.5 py-1.5 rounded-md text-white flex items-center gap-1 cursor-pointer"
                              style={{ backgroundColor: data.company.accentColor || '#D97706' }}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Convertir a Contrato</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Quote Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-700" />
                <h3 className="font-display font-bold text-base text-slate-900">Nueva Cotización {data.company.documentPrefix}-COT</h3>
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateQuote} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sucursal</label>
                  <select
                    value={branchId}
                    onChange={(e) => {
                      setBranchId(e.target.value);
                      setItems([]);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {data.branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Cliente *</label>
                  <select
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {data.clients.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.taxId})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fecha Inicio Alquiler</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fecha Fin Estimada</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>

              {/* Line builder */}
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <p className="font-semibold text-slate-800">Agregar Equipos o Herramientas</p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-slate-600 mb-1">Equipo disponible</label>
                    <select value={selEqId} onChange={(e) => setSelEqId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="">Seleccionar equipo...</option>
                      {availableEq.map((e) => (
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
                    <label className="block text-slate-600 mb-1">Tarifa</label>
                    <select value={selPeriod} onChange={(e) => setSelPeriod(e.target.value as typeof selPeriod)} className="w-full px-2 py-2 border border-slate-300 rounded-lg bg-white">
                      <option value="día">Día</option>
                      <option value="semana">Semana</option>
                      <option value="mes">Mes</option>
                      <option value="hora">Hora</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-600 mb-1">Duración</label>
                    <input type="number" min={1} value={selUnitsCount} onChange={(e) => setSelUnitsCount(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono bg-white" />
                  </div>
                  <div className="sm:col-span-1">
                    <button
                      type="button"
                      onClick={addLineItem}
                      disabled={!selEqId}
                      className="w-full py-2 px-2 rounded-lg bg-slate-900 text-white font-medium cursor-pointer disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                    {items.map((it, idx) => (
                      <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-slate-500 mr-1.5">{it.equipmentCode}</span>
                          <span className="font-medium text-slate-900">{it.equipmentName}</span>
                          <span className="text-slate-500 ml-2">
                            ({it.quantity} ud × {it.unitsCount} {it.ratePeriod} @ {formatCurrency(it.unitRate, sym)})
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold tabular-nums">{formatCurrency(it.lineSubtotal, sym)}</span>
                          <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-red-600 hover:text-red-800 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Descuento (%) {!canApproveDiscount && <span className="text-amber-700">(máx. 10% sin autorización)</span>}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={canApproveDiscount ? 100 : 10}
                      step="0.5"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Observaciones</label>
                    <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal:</span>
                    <span className="font-mono tabular-nums">{formatCurrency(subtotal, sym)}</span>
                  </div>
                  <div className="flex justify-between text-amber-700">
                    <span>Descuento ({discPct}%):</span>
                    <span className="font-mono tabular-nums">-{formatCurrency(discountAmount, sym)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ITBMS ({data.company.itbmsRate}%):</span>
                    <span className="font-mono tabular-nums">{formatCurrency(itbmsAmount, sym)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>Total Cotizado:</span>
                    <span className="font-mono tabular-nums">{formatCurrency(total, sym)}</span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer"
                  style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
                >
                  {saving ? 'Emitiendo...' : 'Emitir Cotización'}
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
