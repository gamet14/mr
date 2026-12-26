import { useState } from 'react';
import { Printer, X, MessageCircle, Check } from 'lucide-react';
import type { Branch, Client, CompanySettings } from '../shared/types.ts';
import { formatCurrency, formatPanamaDate } from '../shared/types.ts';
import { apiRequest } from '../lib/api.ts';

export interface PrintableDocumentPayload {
  kind: 'Cotización' | 'Contrato' | 'Factura' | 'Recibo' | 'Acta de Entrega' | 'Acta de Devolución';
  number: string;
  issueDate: string;
  dueDate?: string;
  branch?: Branch;
  client?: Client;
  status: string;
  lines: { description: string; qty: number; unitPrice: number; total: number }[];
  subtotal: number;
  discountAmount?: number;
  itbmsAmount?: number;
  total: number;
  depositAmount?: number;
  paidAmount?: number;
  balance?: number;
  extraMeta?: { label: string; value: string }[];
  notes?: string;
}

interface DocumentPreviewModalProps {
  company: CompanySettings;
  doc: PrintableDocumentPayload;
  canSendWhatsApp: boolean;
  onClose: () => void;
  onWhatsAppSent?: () => void;
}

export function DocumentPreviewModal({
  company,
  doc,
  canSendWhatsApp,
  onClose,
  onWhatsAppSent,
}: DocumentPreviewModalProps) {
  const [sendingWa, setSendingWa] = useState(false);
  const [waResult, setWaResult] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleSendWhatsApp = async () => {
    if (!doc.client?.whatsapp && !doc.client?.phone) {
      setWaResult('El cliente no tiene número de WhatsApp registrado.');
      return;
    }
    setSendingWa(true);
    setWaResult(null);
    const phone = (doc.client.whatsapp || doc.client.phone).replace(/[^\d]/g, '');
    const message = `Estimado(a) ${doc.client.name}, desde ${company.commercialName} (${doc.branch?.name || 'Panamá'}) le enviamos el resumen de su ${doc.kind} ${doc.number} con fecha ${formatPanamaDate(doc.issueDate)} por un total de ${formatCurrency(doc.total, company.currencySymbol)}. Estado: ${doc.status}.`;
    try {
      const res = await apiRequest<{ waUrl: string; log: { mode: string } }>('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          clientId: doc.client.id,
          phone,
          documentType: doc.kind,
          documentNumber: doc.number,
          message,
        }),
      });
      setWaResult(
        res.log.mode === 'cloud_api'
          ? 'Enviado automáticamente vía WhatsApp Business API.'
          : 'Registrado en historial y listo para abrir WhatsApp.'
      );
      if (res.log.mode === 'wa_me' && res.waUrl) {
        const a = document.createElement('a');
        a.href = res.waUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.click();
      }
      onWhatsAppSent?.();
    } catch (err: unknown) {
      setWaResult(err instanceof Error ? err.message : 'Error al enviar WhatsApp.');
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-start justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-xl border border-slate-200 max-w-4xl w-full overflow-hidden my-4 print-sheet">
        {/* Toolbar (hidden on print) */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Vista de Documento PDF — {doc.kind} {doc.number}
            </h3>
            <p className="text-xs text-slate-500">
              Formato corporativo oficial {company.commercialName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canSendWhatsApp && doc.client && (
              <button
                type="button"
                onClick={handleSendWhatsApp}
                disabled={sendingWa}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{sendingWa ? 'Enviando...' : 'Enviar WhatsApp'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: company.primaryColor || '#0F172A' }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Guardar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {waResult && (
          <div className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 no-print">
            <Check className="w-4 h-4 shrink-0" />
            <span>{waResult}</span>
          </div>
        )}

        {/* Printable Document Body */}
        <div className="p-8 sm:p-10 space-y-8 text-slate-900">
          {/* Header with MULTI RENT Logo */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-slate-200">
            <div className="flex items-start gap-4">
              {!logoFailed && company.logoUrl ? (
                <img
                  src={company.logoUrl}
                  alt={company.commercialName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-16 h-16 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-lg flex items-center justify-center font-display font-bold text-white text-xl shrink-0"
                  style={{ backgroundColor: company.primaryColor || '#0F172A' }}
                >
                  {company.documentPrefix}
                </div>
              )}
              <div>
                <h2 className="font-display font-bold text-xl text-slate-900">
                  {company.commercialName}
                </h2>
                <p className="text-xs font-medium text-slate-700">{company.legalName}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  RUC {company.ruc} · DV {company.dv}
                </p>
                <p className="text-xs text-slate-500 max-w-md">{company.fiscalAddress}</p>
                <p className="text-xs text-slate-500">
                  Tel: {company.phone} · {company.email}
                </p>
              </div>
            </div>

            <div className="sm:text-right">
              <p
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: company.accentColor || '#D97706' }}
              >
                {doc.kind}
              </p>
              <p className="font-mono font-bold text-xl text-slate-900 mt-0.5">{doc.number}</p>
              <p className="text-xs text-slate-500 mt-1">
                Fecha: <span className="font-mono text-slate-700">{formatPanamaDate(doc.issueDate)}</span>
              </p>
              {doc.dueDate && (
                <p className="text-xs text-slate-500">
                  Vence / Retorno: <span className="font-mono text-slate-700">{formatPanamaDate(doc.dueDate)}</span>
                </p>
              )}
              <p className="text-xs font-medium text-slate-700 mt-1">Estado: {doc.status}</p>
            </div>
          </div>

          {/* Client & Branch Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
              <p className="font-semibold text-slate-700 mb-1.5">Datos del Cliente</p>
              {doc.client ? (
                <div className="space-y-1 text-slate-600">
                  <p className="font-semibold text-sm text-slate-900">{doc.client.name}</p>
                  <p>
                    {doc.client.clientType === 'Empresa' ? 'RUC' : 'Cédula'}: {doc.client.taxId}
                    {doc.client.clientType === 'Empresa' ? ` DV ${doc.client.dv}` : ''}
                  </p>
                  <p>{doc.client.address}, {doc.client.province}</p>
                  <p>Tel: {doc.client.phone} · {doc.client.email}</p>
                </div>
              ) : (
                <p className="text-slate-500">Cliente general</p>
              )}
            </div>
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
              <p className="font-semibold text-slate-700 mb-1.5">Sucursal y Referencias</p>
              <div className="space-y-1 text-slate-600">
                <p className="font-semibold text-sm text-slate-900">
                  {doc.branch ? `${doc.branch.code} — ${doc.branch.name}` : 'Casa Matriz Panamá'}
                </p>
                {doc.branch && <p>{doc.branch.address}</p>}
                {doc.extraMeta?.map((m) => (
                  <p key={m.label}>
                    <span className="text-slate-500">{m.label}:</span>{' '}
                    <span className="font-medium text-slate-800">{m.value}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-semibold">Descripción</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Cant.</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Tarifa / Unit.</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {doc.lines.map((line, i) => (
                  <tr key={i}>
                    <td className="py-2.5 px-3 text-slate-800">{line.description}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{line.qty}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatCurrency(line.unitPrice, company.currencySymbol)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                      {formatCurrency(line.total, company.currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-col sm:flex-row justify-between gap-6 items-start">
            <div className="text-xs text-slate-600 max-w-md space-y-2">
              {doc.notes && (
                <div>
                  <p className="font-semibold text-slate-800">Observaciones / Condiciones:</p>
                  <p className="mt-0.5">{doc.notes}</p>
                </div>
              )}
              <p className="text-[11px] text-slate-400 pt-2">
                Documento generado por {company.commercialName} ERP · Zona horaria {company.timezone}
              </p>
            </div>

            <div className="w-full sm:w-72 border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal:</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(doc.subtotal, company.currencySymbol)}
                </span>
              </div>
              {Boolean(doc.discountAmount && doc.discountAmount > 0) && (
                <div className="flex justify-between text-amber-700">
                  <span>Descuento:</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(doc.discountAmount || 0, company.currencySymbol)}
                  </span>
                </div>
              )}
              {doc.itbmsAmount !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-600">ITBMS ({company.itbmsRate}%):</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(doc.itbmsAmount, company.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                <span>Total (USD):</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(doc.total, company.currencySymbol)}
                </span>
              </div>
              {Boolean(doc.depositAmount && doc.depositAmount > 0) && (
                <div className="flex justify-between pt-1 text-slate-700">
                  <span>Depósito de garantía:</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatCurrency(doc.depositAmount || 0, company.currencySymbol)}
                  </span>
                </div>
              )}
              {doc.paidAmount !== undefined && (
                <div className="flex justify-between text-emerald-700">
                  <span>Abonado:</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(doc.paidAmount, company.currencySymbol)}
                  </span>
                </div>
              )}
              {doc.balance !== undefined && (
                <div className="flex justify-between font-semibold text-slate-900">
                  <span>Saldo pendiente:</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(doc.balance, company.currencySymbol)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Signature lines */}
          <div className="grid grid-cols-2 gap-10 pt-10 text-xs text-center text-slate-500">
            <div className="border-t border-slate-300 pt-2">
              Por {company.commercialName} ({doc.branch?.code || 'MR'})
            </div>
            <div className="border-t border-slate-300 pt-2">
              Firma Autorizada del Cliente / Recibido Conforme
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
