import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
  Boxes,
  FileText,
  FileSignature,
  Wrench,
  Receipt,
  TrendingUp,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  Building2,
} from 'lucide-react';
import type { Branch, CompanySettings, UserAccount } from '../shared/types.ts';
import { hasPermission } from '../shared/types.ts';

export type NavSectionId =
  | 'dashboard'
  | 'clients'
  | 'inventory'
  | 'quotes'
  | 'contracts'
  | 'maintenance'
  | 'billing'
  | 'reports'
  | 'admin';

interface LayoutProps {
  company: CompanySettings;
  user: UserAccount;
  branches: Branch[];
  activeBranchId: string;
  onBranchChange: (branchId: string) => void;
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  alertsCount: number;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({
  company,
  user,
  branches,
  activeBranchId,
  onBranchChange,
  activeSection,
  onSelectSection,
  alertsCount,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const navItems: {
    id: NavSectionId;
    label: string;
    icon: typeof LayoutDashboard;
    visible: boolean;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, visible: hasPermission(user, 'dashboard.view') },
    { id: 'clients', label: 'Clientes', icon: Users, visible: hasPermission(user, 'clients.view') },
    { id: 'inventory', label: 'Inventario y Flota', icon: Boxes, visible: hasPermission(user, 'inventory.view') },
    { id: 'quotes', label: 'Cotizaciones', icon: FileText, visible: hasPermission(user, 'quotes.view') },
    { id: 'contracts', label: 'Contratos y Entregas', icon: FileSignature, visible: hasPermission(user, 'contracts.view') },
    { id: 'maintenance', label: 'Mantenimiento y Daños', icon: Wrench, visible: hasPermission(user, 'maintenance.view') },
    { id: 'billing', label: 'Facturas y Cobros', icon: Receipt, visible: hasPermission(user, 'billing.view') },
    { id: 'reports', label: 'Gastos y Rentabilidad', icon: TrendingUp, visible: hasPermission(user, 'expenses.view') || hasPermission(user, 'reports.view') },
    {
      id: 'admin',
      label: 'Empresa y Seguridad',
      icon: Settings,
      visible:
        hasPermission(user, 'company.manage') ||
        hasPermission(user, 'branches.manage') ||
        hasPermission(user, 'users.manage') ||
        hasPermission(user, 'audit.view'),
    },
  ];

  const visibleItems = navItems.filter((item) => item.visible);
  const activeNav = visibleItems.find((i) => i.id === activeSection) || visibleItems[0];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {!logoError && company.logoUrl ? (
            <img
              src={company.logoUrl}
              alt={company.commercialName}
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
            />
          ) : (
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center font-display font-bold text-white text-sm shrink-0"
              style={{ backgroundColor: company.primaryColor || '#0F172A' }}
            >
              {company.documentPrefix || 'MR'}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-slate-900 truncate">
              {company.commercialName}
            </p>
            <p className="text-xs text-slate-500 truncate">RUC {company.ruc}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              style={active ? { backgroundColor: company.primaryColor || '#0F172A' } : undefined}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 truncate">
              {user.role} · {user.allBranches ? 'Todas las sucursales' : `${user.branchIds.length} sucursal(es)`}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Abrir navegación"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">MULTI RENT</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-slate-900 truncate">
                {activeNav?.label || 'Panel'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                value={activeBranchId}
                onChange={(e) => onBranchChange(e.target.value)}
                aria-label="Filtrar por sucursal"
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer max-w-[180px]"
              >
                {branches.length > 1 && <option value="ALL">Todas las sucursales</option>}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.city}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => onSelectSection('contracts')}
              className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              title="Alertas de vencimientos de contratos"
            >
              <Bell className="w-4 h-4" />
              {alertsCount > 0 && (
                <span className="ml-1 text-xs font-mono font-semibold text-amber-700">
                  {alertsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
