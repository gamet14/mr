import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, Check, Plus, Shield, Store, Upload, Users, History, X } from 'lucide-react';
import type { WorkspaceData } from '../lib/api.ts';
import { apiRequest } from '../lib/api.ts';
import {
  PERMISSION_CATALOG,
  ROLE_DEFAULT_PERMISSIONS,
  formatPanamaDateTime,
  hasPermission,
  type PermissionKey,
  type RoleName,
  type UserAccount,
} from '../shared/types.ts';

interface AdminConfigPageProps {
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export function AdminConfigPage({ data, onRefresh }: AdminConfigPageProps) {
  const canCompany = hasPermission(data.user, 'company.manage');
  const canBranches = hasPermission(data.user, 'branches.manage');
  const canUsers = hasPermission(data.user, 'users.manage');
  const canAudit = hasPermission(data.user, 'audit.view');

  const [tab, setTab] = useState<'company' | 'branches' | 'users' | 'audit'>(
    canCompany ? 'company' : canBranches ? 'branches' : canUsers ? 'users' : 'audit'
  );

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Company form
  const [comp, setComp] = useState(data.company);

  // Branch & Warehouse forms
  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brCity, setBrCity] = useState('');
  const [brProvince, setBrProvince] = useState('Panamá');
  const [brAddress, setBrAddress] = useState('');

  const [whBranchId, setWhBranchId] = useState(data.allBranchesList[0]?.id || 'branch-pty');
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whType, setWhType] = useState<'Principal' | 'Patio de Maquinaria' | 'Taller' | 'Bodega Secundaria'>('Principal');

  // User modal
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<RoleName>('Vendedor');
  const [uPerms, setUPerms] = useState<PermissionKey[]>([...ROLE_DEFAULT_PERMISSIONS.Vendedor]);
  const [uAllBranches, setUAllBranches] = useState(false);
  const [uBranchIds, setUBranchIds] = useState<string[]>(['branch-pty']);
  const [uActive, setUActive] = useState(true);

  const handleLogoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setComp((prev) => ({ ...prev, logoUrl: String(reader.result || prev.logoUrl) }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/company', { method: 'PUT', body: JSON.stringify(comp) });
      setNotice('Configuración corporativa, logo y colores actualizados.');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar empresa.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBranch = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/branches', {
        method: 'POST',
        body: JSON.stringify({ code: brCode, name: brName, city: brCity, province: brProvince, address: brAddress }),
      });
      setBrCode('');
      setBrName('');
      setBrCity('');
      setBrAddress('');
      setNotice('Sucursal creada correctamente.');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear sucursal.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWarehouse = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/warehouses', {
        method: 'POST',
        body: JSON.stringify({ branchId: whBranchId, code: whCode, name: whName, type: whType }),
      });
      setWhCode('');
      setWhName('');
      setNotice('Bodega creada correctamente.');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al crear bodega.');
    } finally {
      setSaving(false);
    }
  };

  const openNewUser = () => {
    setEditingUser(null);
    setUName('');
    setUEmail('');
    setUPhone('');
    setUPassword('');
    setURole('Vendedor');
    setUPerms([...ROLE_DEFAULT_PERMISSIONS.Vendedor]);
    setUAllBranches(false);
    setUBranchIds([data.allBranchesList[0]?.id || 'branch-pty']);
    setUActive(true);
    setShowUserModal(true);
  };

  const openEditUser = (u: UserAccount) => {
    setEditingUser(u);
    setUName(u.name);
    setUEmail(u.email);
    setUPhone(u.phone);
    setUPassword('');
    setURole(u.role);
    setUPerms([...u.permissions]);
    setUAllBranches(u.allBranches);
    setUBranchIds([...u.branchIds]);
    setUActive(u.active);
    setShowUserModal(true);
  };

  const handleRoleSelectChange = (role: RoleName) => {
    setURole(role);
    setUPerms([...ROLE_DEFAULT_PERMISSIONS[role]]);
    if (role === 'Administrador') setUAllBranches(true);
  };

  const togglePerm = (key: PermissionKey) => {
    setUPerms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  };

  const toggleBranch = (id: string) => {
    setUBranchIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]));
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingUser) {
        await apiRequest(`/api/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: uName,
            phone: uPhone,
            role: uRole,
            permissions: uPerms,
            allBranches: uAllBranches,
            branchIds: uBranchIds,
            active: uActive,
            newPassword: uPassword || undefined,
          }),
        });
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          body: JSON.stringify({
            name: uName,
            email: uEmail,
            phone: uPhone,
            password: uPassword,
            role: uRole,
            permissions: uPerms,
            allBranches: uAllBranches,
            branchIds: uBranchIds,
          }),
        });
      }
      setShowUserModal(false);
      setNotice('Usuario, rol y permisos granulares guardados.');
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al guardar usuario.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="font-display text-xl font-bold text-slate-900">
          Configuración Corporativa, Sucursales, Roles y Auditoría
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Personaliza logotipo, colores, consecutivos MR, bodegas, permisos individuales y bitácora del sistema
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {canCompany && (
          <button type="button" onClick={() => setTab('company')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${tab === 'company' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            <Building2 className="w-3.5 h-3.5" />
            <span>Empresa y Marca</span>
          </button>
        )}
        {canBranches && (
          <button type="button" onClick={() => setTab('branches')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${tab === 'branches' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            <Store className="w-3.5 h-3.5" />
            <span>Sucursales y Bodegas</span>
          </button>
        )}
        {canUsers && (
          <button type="button" onClick={() => setTab('users')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${tab === 'users' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            <Users className="w-3.5 h-3.5" />
            <span>Usuarios y Permisos</span>
          </button>
        )}
        {canAudit && (
          <button type="button" onClick={() => setTab('audit')} className={`px-3.5 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer ${tab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            <History className="w-3.5 h-3.5" />
            <span>Auditoría ({data.auditLogs.length})</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}

      {/* Company & Branding Tab */}
      {tab === 'company' && canCompany && (
        <form onSubmit={handleSaveCompany} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-200">
            <img
              src={comp.logoUrl}
              alt={comp.commercialName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
            <div className="space-y-2">
              <p className="font-semibold text-sm text-slate-900">Logotipo Oficial en Documentos y Sistema</p>
              <p className="text-slate-500">Aparece en inicio de sesión, dashboard, menús, cotizaciones, contratos, facturas, recibos y PDFs.</p>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer font-medium text-slate-700">
                <Upload className="w-3.5 h-3.5" />
                <span>Subir nuevo logotipo (PNG/JPG)</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nombre Comercial</label>
              <input value={comp.commercialName} onChange={(e) => setComp({ ...comp, commercialName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Razón Social</label>
              <input value={comp.legalName} onChange={(e) => setComp({ ...comp, legalName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">RUC</label>
              <input value={comp.ruc} onChange={(e) => setComp({ ...comp, ruc: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Dígito Verificador (DV)</label>
              <input value={comp.dv} onChange={(e) => setComp({ ...comp, dv: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">ITBMS Panamá (%)</label>
              <input type="number" step="0.5" value={comp.itbmsRate} onChange={(e) => setComp({ ...comp, itbmsRate: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-medium text-slate-700 mb-1">Dirección Fiscal</label>
              <input value={comp.fiscalAddress} onChange={(e) => setComp({ ...comp, fiscalAddress: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Teléfono</label>
              <input value={comp.phone} onChange={(e) => setComp({ ...comp, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Correo Corporativo</label>
              <input value={comp.email} onChange={(e) => setComp({ ...comp, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Prefijo de Documentos</label>
              <input value={comp.documentPrefix} onChange={(e) => setComp({ ...comp, documentPrefix: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Color Corporativo Primario</label>
              <div className="flex items-center gap-2">
                <input type="color" value={comp.primaryColor} onChange={(e) => setComp({ ...comp, primaryColor: e.target.value })} className="h-9 w-12 rounded border border-slate-300 cursor-pointer" />
                <span className="font-mono text-slate-600">{comp.primaryColor}</span>
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Color Acento Industrial</label>
              <div className="flex items-center gap-2">
                <input type="color" value={comp.accentColor} onChange={(e) => setComp({ ...comp, accentColor: e.target.value })} className="h-9 w-12 rounded border border-slate-300 cursor-pointer" />
                <span className="font-mono text-slate-600">{comp.accentColor}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-200">
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: comp.primaryColor || '#0F172A' }}>
              {saving ? 'Guardando...' : 'Guardar Configuración de Empresa'}
            </button>
          </div>
        </form>
      )}

      {/* Branches & Warehouses Tab */}
      {tab === 'branches' && canBranches && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-bold text-sm text-slate-900">Sucursales ({data.allBranchesList.length})</h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {data.allBranchesList.map((b) => (
                <div key={b.id} className="p-3">
                  <p className="font-semibold text-slate-900"><span className="font-mono text-slate-500 mr-1.5">{b.code}</span>{b.name}</p>
                  <p className="text-slate-500">{b.city}, {b.province} · {b.address}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateBranch} className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2.5">
              <input required value={brCode} onChange={(e) => setBrCode(e.target.value)} placeholder="Código (SUC-VER)" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              <input required value={brName} onChange={(e) => setBrName(e.target.value)} placeholder="Nombre sucursal" className="px-3 py-2 border border-slate-300 rounded-lg" />
              <input value={brCity} onChange={(e) => setBrCity(e.target.value)} placeholder="Ciudad (Santiago)" className="px-3 py-2 border border-slate-300 rounded-lg" />
              <input value={brProvince} onChange={(e) => setBrProvince(e.target.value)} placeholder="Provincia" className="px-3 py-2 border border-slate-300 rounded-lg" />
              <input value={brAddress} onChange={(e) => setBrAddress(e.target.value)} placeholder="Dirección física" className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg" />
              <button type="submit" disabled={saving} className="col-span-2 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                Agregar Sucursal
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-bold text-sm text-slate-900">Bodegas y Patios ({data.warehouses.length})</h2>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {data.warehouses.map((w) => {
                const br = data.allBranchesList.find((b) => b.id === w.branchId);
                return (
                  <div key={w.id} className="p-3">
                    <p className="font-semibold text-slate-900"><span className="font-mono text-slate-500 mr-1.5">{w.code}</span>{w.name}</p>
                    <p className="text-slate-500">{br?.code} · {w.type}</p>
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleCreateWarehouse} className="pt-3 border-t border-slate-200 grid grid-cols-2 gap-2.5">
              <select value={whBranchId} onChange={(e) => setWhBranchId(e.target.value)} className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {data.allBranchesList.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
              </select>
              <input required value={whCode} onChange={(e) => setWhCode(e.target.value)} placeholder="Código (BOD-01)" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              <input required value={whName} onChange={(e) => setWhName(e.target.value)} placeholder="Nombre bodega" className="px-3 py-2 border border-slate-300 rounded-lg" />
              <select value={whType} onChange={(e) => setWhType(e.target.value as typeof whType)} className="col-span-2 px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Principal">Principal</option>
                <option value="Patio de Maquinaria">Patio de Maquinaria</option>
                <option value="Taller">Taller</option>
                <option value="Bodega Secundaria">Bodega Secundaria</option>
              </select>
              <button type="submit" disabled={saving} className="col-span-2 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                Agregar Bodega
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Users, Roles & Permissions Tab */}
      {tab === 'users' && canUsers && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-sm text-slate-900">Usuarios, Roles y Permisos Granulares</h2>
              <p className="text-xs text-slate-500">4 roles base (Administrador, Gerente, Supervisor, Vendedor) con permisos individuales y restricción por sucursal</p>
            </div>
            <button type="button" onClick={openNewUser} className="px-3.5 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
              <Plus className="w-4 h-4" />
              <span>Crear Usuario</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Usuario</th>
                  <th className="py-2.5 px-4 font-semibold">Rol</th>
                  <th className="py-2.5 px-4 font-semibold">Sucursales</th>
                  <th className="py-2.5 px-4 font-semibold">Permisos Activos</th>
                  <th className="py-2.5 px-4 font-semibold">Estado</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{u.role}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {u.allBranches ? 'Todas las sucursales' : u.branchIds.map((bid) => data.allBranchesList.find((b) => b.id === bid)?.code || bid).join(', ')}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{u.permissions.length} permisos</td>
                    <td className={`py-2.5 px-4 font-medium ${u.active ? 'text-emerald-700' : 'text-red-700'}`}>{u.active ? 'Activo' : 'Inactivo'}</td>
                    <td className="py-2.5 px-4 text-right">
                      <button type="button" onClick={() => openEditUser(u)} className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer">
                        Editar Permisos
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Log Tab */}
      {tab === 'audit' && canAudit && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Fecha / Hora</th>
                  <th className="py-3 px-4 font-semibold">Usuario / Rol</th>
                  <th className="py-3 px-4 font-semibold">Módulo</th>
                  <th className="py-3 px-4 font-semibold">Acción</th>
                  <th className="py-3 px-4 font-semibold">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.auditLogs.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{formatPanamaDateTime(a.timestamp)}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-800">{a.userName} ({a.userRole})</td>
                    <td className="py-2.5 px-4 text-slate-600">{a.module}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">{a.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Role & Granular Permissions Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-slate-700" />
                <h3 className="font-display font-bold text-base text-slate-900">
                  {editingUser ? `Editar Usuario: ${editingUser.name}` : 'Crear Nuevo Usuario'}
                </h3>
              </div>
              <button type="button" onClick={() => setShowUserModal(false)} className="p-1 text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveUser} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nombre *</label>
                  <input required value={uName} onChange={(e) => setUName(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Correo *</label>
                  <input type="email" required disabled={Boolean(editingUser)} value={uEmail} onChange={(e) => setUEmail(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg disabled:bg-slate-100" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">{editingUser ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}</label>
                  <input type="password" required={!editingUser} minLength={6} value={uPassword} onChange={(e) => setUPassword(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Rol Base</label>
                  <select value={uRole} onChange={(e) => handleRoleSelectChange(e.target.value as RoleName)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="Administrador">Administrador</option>
                    <option value="Gerente">Gerente</option>
                    <option value="Supervisor">Supervisor</option>
                    <option value="Vendedor">Vendedor</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Teléfono</label>
                  <input value={uPhone} onChange={(e) => setUPhone(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                {editingUser && (
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                      <input type="checkbox" checked={uActive} onChange={(e) => setUActive(e.target.checked)} />
                      <span>Usuario activo</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-semibold text-slate-800">Restricción de Sucursales</p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={uAllBranches} onChange={(e) => setUAllBranches(e.target.checked)} />
                  <span>Acceso a todas las sucursales</span>
                </label>
                {!uAllBranches && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {data.allBranchesList.map((b) => (
                      <label key={b.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={uBranchIds.includes(b.id)} onChange={() => toggleBranch(b.id)} />
                        <span>{b.code} — {b.city}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2 max-h-60 overflow-y-auto">
                <p className="font-semibold text-slate-800">Permisos Individuales Granulares ({uPerms.length} seleccionados)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERMISSION_CATALOG.map((p) => (
                    <label key={p.key} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={uPerms.includes(p.key)} onChange={() => togglePerm(p.key)} />
                      <span className="text-slate-700">{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 cursor-pointer">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg text-white font-medium cursor-pointer" style={{ backgroundColor: data.company.primaryColor || '#0F172A' }}>
                  {saving ? 'Guardando...' : 'Guardar Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
