import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, Download, Plus, Search, FolderLock, X, Pencil } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest, fetchAuthorizedBlobUrl } from '../lib/api.ts';
import { exportToExcelXML } from '../lib/export.ts';
import { formatCurrency, formatPanamaDateTime, hasPermission, type Client } from '../shared/types.ts';

interface ClientsPageProps {
  data: WorkspaceData;
  branchFilter: string;
  onRefresh: () => Promise<void>;
}

export function ClientsPage({ data, branchFilter, onRefresh }: ClientsPageProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'Empresa' | 'Persona Natural'>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [selectedClientForDocs, setSelectedClientForDocs] = useState<Client | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Client form fields
  const [clientType, setClientType] = useState<'Empresa' | 'Persona Natural'>('Empresa');
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [dv, setDv] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [province, setProvince] = useState('Panamá');
  const [creditLimit, setCreditLimit] = useState('5000');
  const [branchId, setBranchId] = useState(data.branches[0]?.id || 'branch-pty');
  const [notes, setNotes] = useState('');

  // Document upload fields
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<'Cédula / Pasaporte' | 'RUC / Aviso de Operación' | 'Licencia de Conducir' | 'Contrato Firmado' | 'Otro'>('RUC / Aviso de Operación');
  const [docFile, setDocFile] = useState<{ filename: string; mimeType: string; dataBase64: string } | null>(null);

  const canManage = hasPermission(data.user, 'clients.manage');
  const canDocs = hasPermission(data.user, 'clients.docs');

  const filtered = data.clients.filter((c) => {
    if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
    if (typeFilter !== 'ALL' && c.clientType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openCreate = () => {
    setEditingClient(null);
    setClientType('Empresa');
    setName('');
    setLegalName('');
    setTaxId('');
    setDv('');
    setPhone('');
    setWhatsapp('');
    setEmail('');
    setAddress('');
    setProvince('Panamá');
    setCreditLimit('5000');
    setBranchId(branchFilter !== 'ALL' ? branchFilter : data.branches[0]?.id || 'branch-pty');
    setNotes('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (c: Client) => {
    setEditingClient(c);
    setClientType(c.clientType);
    setName(c.name);
    setLegalName(c.legalName);
    setTaxId(c.taxId);
    setDv(c.dv);
    setPhone(c.phone);
    setWhatsapp(c.whatsapp);
    setEmail(c.email);
    setAddress(c.address);
    setProvince(c.province);
    setCreditLimit(String(c.creditLimit));
    setBranchId(c.branchId);
    setNotes(c.notes);
    setError(null);
    setShowForm(true);
  };

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        clientType,
        name,
        legalName: legalName || name,
        taxId,
        dv,
        phone,
        whatsapp: whatsapp || phone,
        email,
        address,
        province,
        creditLimit: Number(creditLimit || 0),
        branchId,
        notes,
      };
      if (editingClient) {
        await apiRequest(`/api/clients/${editingClient.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/clients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowForm(false);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar cliente.');
    } finally {
      setSaving(false);
    }
  };

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setDocFile({
        filename: file.name,
        mimeType: file.type,
        dataBase64: String(reader.result || ''),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedClientForDocs || !docFile) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest(`/api/clients/${selectedClientForDocs.id}/documents`, {
        method: 'POST',
        body: JSON.stringify({
          title: docTitle,
          category: docCategory,
          filename: docFile.filename,
          mimeType: docFile.mimeType,
          dataBase64: docFile.dataBase64,
        }),
      });
      setDocTitle('');
      setDocFile(null);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al subir documento privado.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPrivateDoc = async (docId: string, filename: string) => {
    try {
      const url = await fetchAuthorizedBlobUrl(`/api/client-documents/${docId}/download`);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el documento.');
    }
  };

  const handleExportClients = () => {
    exportToExcelXML(
      'MULTI_RENT_Clientes',
      'Clientes',
      ['Código', 'Tipo', 'Nombre / Razón Social', 'RUC / Cédula', 'DV', 'Teléfono', 'Correo', 'Provincia', 'Límite Crédito'],
      filtered.map((c) => [c.code, c.clientType, c.name, c.taxId, c.dv, c.phone, c.email, c.province, c.creditLimit])
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">Directorio de Clientes</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Empresas y contratistas · Expediente privado de cédulas, RUC y contratos firmados
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportClients}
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
              <span>Registrar Cliente</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, RUC, cédula o código..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['ALL', 'Empresa', 'Persona Natural'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                typeFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'ALL' ? 'Todos' : t}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-3 px-4 font-semibold">Código</th>
                <th className="py-3 px-4 font-semibold">Cliente / Razón Social</th>
                <th className="py-3 px-4 font-semibold">RUC / Cédula</th>
                <th className="py-3 px-4 font-semibold">Contacto</th>
                <th className="py-3 px-4 font-semibold">Sucursal</th>
                <th className="py-3 px-4 font-semibold text-right">Límite Crédito</th>
                <th className="py-3 px-4 font-semibold text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No se encontraron clientes con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const branch = data.branches.find((b) => b.id === c.branchId);
                  const docsCount = data.clientDocuments.filter((d) => d.clientId === c.id).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{c.code}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        <p className="text-slate-500">{c.clientType} · {c.province}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {c.taxId}{c.clientType === 'Empresa' ? ` DV ${c.dv}` : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <p>{c.phone}</p>
                        <p className="text-slate-400">{c.email}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{branch?.code || c.branchId}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(c.creditLimit, data.company.currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canDocs && (
                            <button
                              type="button"
                              onClick={() => setSelectedClientForDocs(c)}
                              className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <FolderLock className="w-3.5 h-3.5" />
                              <span>Docs ({docsCount})</span>
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Editar cliente"
                            >
                              <Pencil className="w-3.5 h-3.5" />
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

      {/* Create/Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-base text-slate-900">
                {editingClient ? `Editar Cliente ${editingClient.code}` : 'Registrar Nuevo Cliente'}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClient} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Tipo de Cliente</label>
                <select
                  value={clientType}
                  onChange={(e) => setClientType(e.target.value as 'Empresa' | 'Persona Natural')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Empresa">Empresa (Persona Jurídica)</option>
                  <option value="Persona Natural">Persona Natural</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Sucursal Asignada</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {data.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Nombre Comercial / Completo *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">RUC o Cédula *</label>
                <input
                  required
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder="Ej. 155701994-2-2023 o 8-812-1450"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Dígito Verificador (DV)</label>
                <input
                  value={dv}
                  onChange={(e) => setDv(e.target.value)}
                  placeholder="Ej. 47"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Teléfono</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+507 6000-0000"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">WhatsApp (solo dígitos, con 507)</label>
                <input
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="50760000000"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Límite de Crédito (B/.)</label>
                <input
                  type="number"
                  step="0.01"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Provincia</label>
                <input
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Dirección Fiscal / Obra</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Notas</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer"
                  style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
                >
                  {saving ? 'Guardando...' : 'Guardar Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Private Documents Vault Modal */}
      {selectedClientForDocs && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  Documentos Privados — {selectedClientForDocs.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Almacenamiento privado autenticado (PDF, JPG, PNG hasta 5 MB)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClientForDocs(null)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadDocument} className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Título del Documento *</label>
                <input
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Ej. Aviso de Operación 2026"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Categoría</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as typeof docCategory)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Cédula / Pasaporte">Cédula / Pasaporte</option>
                  <option value="RUC / Aviso de Operación">RUC / Aviso de Operación</option>
                  <option value="Licencia de Conducir">Licencia de Conducir</option>
                  <option value="Contrato Firmado">Contrato Firmado</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  required
                  onChange={handleFilePick}
                  className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:text-xs file:font-medium"
                />
                <button
                  type="submit"
                  disabled={saving || !docFile}
                  className="px-4 py-2 rounded-lg text-white font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Subir a Bóveda</span>
                </button>
              </div>
            </form>

            <div className="mt-4 divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {data.clientDocuments.filter((d) => d.clientId === selectedClientForDocs.id).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No hay documentos privados cargados para este cliente.
                </p>
              ) : (
                data.clientDocuments
                  .filter((d) => d.clientId === selectedClientForDocs.id)
                  .map((doc) => (
                    <div key={doc.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{doc.title}</p>
                        <p className="text-slate-500">
                          {doc.category} · {doc.originalFilename} · {(doc.sizeBytes / 1024).toFixed(1)} KB · {formatPanamaDateTime(doc.uploadedAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadPrivateDoc(doc.id, doc.originalFilename)}
                        className="px-3 py-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar</span>
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
