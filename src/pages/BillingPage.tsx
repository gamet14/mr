import { useState, type FormEvent } from 'react';
import { CreditCard, Printer, ShieldCheck, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import { exportToExcelXML } from '../lib/export.ts';
import {
  formatCurrency,
  formatPanamaDate,
  hasPermission,
  todayPanamaISO,
  type Invoice,
  type PaymentMethod,
  type PaymentReceipt,
} from '../shared/types.ts';
import { DocumentPreviewModal, type PrintableDocumentPayload } from '../components/DocumentPreviewModal.tsx';

interface BillingPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function BillingPage({ data, branchFilter, onRefresh }: BillingPageProps) {
  const [tab, setTab] = useState<'invoices' | 'receipts' | 'deposits'>('invoices');
  const [payModalInvoice, setPayModalInvoice] = useState<Invoice | null>(null);
  const [depositContractId, setDepositContractId] = useState<string | null>(null);
  const [depositAction, setDepositAction] = useState<'Devolución Depósito' | 'Retención Depósito'>('Devolución Depósito');
  const [depositAmount, setDepositAmount] = useState('0');
  const [depositNote, setDepositNote] = useState('');

  const [payAmount, setPayAmount] = useState('0');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('ACH / Transferencia');
  const [payRef, setPayRef] = useState('');
  const [payConcept, setPayConcept] = useState('');

  const [previewDoc, setPreviewDoc] = useState<PrintableDocumentPayload | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sym = data.company.currencySymbol;
  const canPay = hasPermission(data.user, 'payments.record');
  const canApproveDeposits = hasPermission(data.user, 'deposits.approve');
  const canWhatsApp = hasPermission(data.user, 'whatsapp.send');

  const byBranch = <T extends { branchId: string }>(arr: T[]) =>
    branchFilter === 'ALL' ? arr : arr.filter((x) => x.branchId === branchFilter);

  const invoices = byBranch(data.invoices);
  const payments = byBranch(data.payments);
  const contractsWithDeposits = byBranch(data.contracts).filter((c) => c.depositAmount > 0 || c.depositCollected > 0);

  const totalReceivable = invoices.filter((i) => i.status !== 'Anulada').reduce((s, i) => s + i.balance, 0);
  const overdueTotal = invoices.filter((i) => i.status === 'Vencida').reduce((s, i) => s + i.balance, 0);

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payModalInvoice) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payModalInvoice.id,
          contractId: payModalInvoice.contractId,
          branchId: payModalInvoice.branchId,
          clientId: payModalInvoice.clientId,
          date: todayPanamaISO(),
          amount: Number(payAmount),
          method: payMethod,
          reference: payRef,
          concept: payConcept || `Abono a factura ${payModalInvoice.number}`,
          movementType: 'Pago Factura',
        }),
      });
      setPayModalInvoice(null);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar pago.');
    } finally {
      setSaving(false);
    }
  };

  const handleDepositMovement = async (e: FormEvent) => {
    e.preventDefault();
    const con = data.contracts.find((c) => c.id === depositContractId);
    if (!con) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          contractId: con.id,
          branchId: con.branchId,
          clientId: con.clientId,
          date: todayPanamaISO(),
          amount: Number(depositAmount),
          method: 'ACH / Transferencia',
          reference: `DEP-${con.number}`,
          concept: depositNote || `${depositAction} — ${con.number}`,
          movementType: depositAction,
        }),
      });
      setDepositContractId(null);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al procesar garantía.');
    } finally {
      setSaving(false);
    }
  };

  const openInvoicePdf = (inv: Invoice) => {
    const client = data.clients.find((c) => c.id === inv.clientId);
    const branch = data.branches.find((b) => b.id === inv.branchId);
    setPreviewDoc({
      kind: 'Factura',
      number: inv.number,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      branch,
      client,
      status: inv.status,
      lines: inv.items.map((it) => ({
        description: it.description,
        qty: it.quantity,
        unitPrice: it.unitPrice,
        total: it.total,
      })),
      subtotal: inv.subtotal,
      discountAmount: inv.discountAmount,
      itbmsAmount: inv.itbmsAmount,
      total: inv.total,
      paidAmount: inv.paidAmount,
      balance: inv.balance,
      notes: inv.notes,
    });
  };

  const openReceiptPdf = (rec: PaymentReceipt) => {
    const client = data.clients.find((c) => c.id === rec.clientId);
    const branch = data.branches.find((b) => b.id === rec.branchId);
    setPreviewDoc({
      kind: 'Recibo',
      number: rec.number,
      issueDate: rec.date,
      branch,
      client,
      status: rec.movementType,
      lines: [
        {
          description: `${rec.concept} (Método: ${rec.method} · Ref: ${rec.reference})`,
          qty: 1,
          unitPrice: rec.amount,
          total: rec.amount,
        },
      ],
      subtotal: rec.amount,
      total: rec.amount,
      extraMeta: [{ label: 'Movimiento', value: rec.movementType }],
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Facturación, Recibos, Cuentas por Cobrar y Garantías
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Saldo por cobrar: <span className="font-mono font-semibold text-slate-900">{formatCurrency(totalReceivable, sym)}</span>
            {' · '}Vencido: <span className="font-mono font-semibold text-red-700">{formatCurrency(overdueTotal, sym)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportToExcelXML(
              'MULTI_RENT_Cuentas_Por_Cobrar',
              'Facturas',
              ['Factura', 'Cliente', 'Emisión', 'Vencimiento', 'Estado', 'Total', 'Pagado', 'Saldo'],
              invoices.map((i) => [
                i.number,
                data.clients.find((c) => c.id === i.clientId)?.name || '',
                i.issueDate,
                i.dueDate,
                i.status,
                i.total,
                i.paidAmount,
                i.balance,
              ])
            )
          }
          className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer self-start"
        >
          Exportar Facturas Excel
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button type="button" onClick={() => setTab('invoices')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'invoices' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Facturas y CxC ({invoices.length})
        </button>
        <button type="button" onClick={() => setTab('receipts')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'receipts' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Recibos de Caja ({payments.length})
        </button>
        <button type="button" onClick={() => setTab('deposits')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tab === 'deposits' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
          Depósitos y Retenciones ({contractsWithDeposits.length})
        </button>
      </div>

      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {tab === 'invoices' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Factura</th>
                  <th className="py-3 px-4 font-semibold">Cliente</th>
                  <th className="py-3 px-4 font-semibold">Emisión / Vence</th>
                  <th className="py-3 px-4 font-semibold">Estado</th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold text-right">Saldo</th>
                  <th className="py-3 px-4 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const client = data.clients.find((c) => c.id === inv.clientId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{inv.number}</td>
                      <td className="py-3 px-4 text-slate-800 font-medium">{client?.name || 'Cliente'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                        {formatPanamaDate(inv.issueDate)} · {formatPanamaDate(inv.dueDate)}
                      </td>
                      <td className={`py-3 px-4 font-semibold ${inv.status === 'Pagada' ? 'text-emerald-700' : inv.status === 'Vencida' ? 'text-red-700' : 'text-amber-700'}`}>
                        {inv.status}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(inv.total, sym)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">{formatCurrency(inv.balance, sym)}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => openInvoicePdf(inv)} className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1 cursor-pointer">
                            <Printer className="w-3.5 h-3.5" />
                            <span>PDF / WA</span>
                          </button>
                          {canPay && inv.balance > 0 && inv.status !== 'Anulada' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalInvoice(inv);
                                setPayAmount(String(inv.balance));
                                setPayRef('');
                                setPayConcept(`Pago factura ${inv.number}`);
                              }}
                              className="px-2.5 py-1.5 rounded-md text-white flex items-center gap-1 cursor-pointer"
                              style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Cobrar</span>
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
      )}

      {tab === 'receipts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Recibo</th>
                  <th className="py-3 px-4 font-semibold">Cliente</th>
                  <th className="py-3 px-4 font-semibold">Fecha</th>
                  <th className="py-3 px-4 font-semibold">Movimiento / Método</th>
                  <th className="py-3 px-4 font-semibold text-right">Monto</th>
                  <th className="py-3 px-4 font-semibold text-right">Documento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const client = data.clients.find((c) => c.id === p.clientId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{p.number}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{client?.name || 'Cliente'}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{formatPanamaDate(p.date)}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{p.movementType} · {p.method}</p>
                        <p className="text-slate-500">Ref: {p.reference} · {p.concept}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(p.amount, sym)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => openReceiptPdf(p)} className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer">
                          <Printer className="w-3.5 h-3.5" />
                          <span>Recibo PDF</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'deposits' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Contrato</th>
                  <th className="py-3 px-4 font-semibold">Cliente</th>
                  <th className="py-3 px-4 font-semibold">Estado Garantía</th>
                  <th className="py-3 px-4 font-semibold text-right">Recibido</th>
                  <th className="py-3 px-4 font-semibold text-right">Retenido</th>
                  <th className="py-3 px-4 font-semibold text-right">Devuelto</th>
                  <th className="py-3 px-4 font-semibold text-right">Aprobación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contractsWithDeposits.map((c) => {
                  const client = data.clients.find((x) => x.id === c.clientId);
                  const remaining = Math.max(0, c.depositCollected - c.depositRetained - c.depositReturned);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{c.number}</td>
                      <td className="py-3 px-4 font-medium text-slate-800">{client?.name || 'Cliente'}</td>
                      <td className="py-3 px-4 font-medium text-slate-700">{c.depositStatus}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(c.depositCollected, sym)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{formatCurrency(c.depositRetained, sym)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{formatCurrency(c.depositReturned, sym)}</td>
                      <td className="py-3 px-4 text-right">
                        {canApproveDeposits && remaining > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDepositContractId(c.id);
                              setDepositAmount(String(remaining));
                              setDepositAction('Devolución Depósito');
                              setDepositNote(`Liquidación garantía ${c.number}`);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Aprobar Liquidación</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">{c.depositApprovedBy ? `Por ${c.depositApprovedBy}` : '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payModalInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">
                Registrar Cobro — {payModalInvoice.number}
              </h3>
              <button type="button" onClick={() => setPayModalInvoice(null)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Monto a cobrar (B/.) — Saldo: {formatCurrency(payModalInvoice.balance, sym)}</label>
                <input type="number" step="0.01" max={payModalInvoice.balance} min={0.01} required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Método de Pago</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="ACH / Transferencia">ACH / Transferencia Bancaria</option>
                  <option value="Yappy">Yappy</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="Tarjeta">Tarjeta de Crédito / Clave</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Referencia / Comprobante</label>
                <input required value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Ej. ACH-90812 / Yappy" className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Concepto</label>
                <input value={payConcept} onChange={(e) => setPayConcept(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setPayModalInvoice(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Emitiendo Recibo...' : 'Registrar Pago y Recibo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deposit Settlement Modal */}
      {depositContractId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">Aprobar Liquidación de Garantía</h3>
              <button type="button" onClick={() => setDepositContractId(null)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleDepositMovement} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Acción Autorizada</label>
                <select value={depositAction} onChange={(e) => setDepositAction(e.target.value as typeof depositAction)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Devolución Depósito">Devolución de Depósito al Cliente</option>
                  <option value="Retención Depósito">Retención por Daños / Mora</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Monto (B/.)</label>
                <input type="number" step="0.01" min={0.01} required value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Justificación</label>
                <input required value={depositNote} onChange={(e) => setDepositNote(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setDepositContractId(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Aprobando...' : 'Confirmar y Generar Recibo'}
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
